import { randomUUID } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type ExtensionAPI, type ExtensionContext, SessionManager, type SessionInfo } from "@earendil-works/pi-coding-agent";
import { createCodexQuotaReader } from "./codex-quota.ts";
import { deleteConflict, savedSessionVersion, unlinkSessionFile } from "./delete-session.ts";
import { createFileMentionSearch } from "./file-mentions.ts";
import { pairBrowser } from "./pairing.ts";
import { startServer, type WorkspaceRoutes } from "./server.ts";
import { createWorkspaceWorker } from "./workspace-worker.ts";

export default function workspaceExtension(pi: ExtensionAPI) {
	let stop: (() => Promise<void>) | undefined;
	pi.on("session_start", async (_event, ctx) => {
		try {
			const workbench = createWorkspace(ctx, () => ctx.ui.notify("PI_WORKSPACE_RESTART", "info"));
			const routes: WorkspaceRoutes = process.env.PI_WORKSPACE_EXIT_WITH_BROWSER === "1"
				? { ...workbench.routes, browserPresence: (open) => ctx.ui.notify(open ? "PI_WORKSPACE_BROWSER_OPEN" : "PI_WORKSPACE_BROWSER_CLOSED", "info") }
				: workbench.routes;
			const server = await startServer(await pairBrowser(), routes);
			stop = async () => { server.close(); await workbench.stop(); };
			ctx.ui.notify(`PI_WORKSPACE_URL:${server.url}`, "info");
		} catch (error) {
			ctx.ui.notify(`PI_WORKSPACE_ERROR:${error instanceof Error ? error.message : String(error)}`, "error");
			ctx.shutdown();
		}
	});
	pi.on("session_shutdown", async () => { await stop?.(); });
}

function createWorkspace(ctx: ExtensionContext, notifyRestart: () => void) {
	// In the Pi checkout, use the built worker so repository RPC changes are available to the workbench.
	const builtCli = fileURLToPath(new URL("../../../packages/coding-agent/dist/bundle/cli.js", import.meta.url));
	const cli = existsSync(builtCli) ? builtCli : process.argv[1];
	if (!cli) throw new Error("找不到 Pi CLI。请用 Node 版 Pi 启动工作台。");
	const { cwd } = ctx;
	const dir = ctx.sessionManager.getSessionDir();
	const codexQuota = createCodexQuotaReader(ctx.modelRegistry);
	const active = new Map<string, ReturnType<typeof createWorkspaceWorker>>();
	const opening = new Map<string, Promise<{ id: string }>>();
	const stopping = new Set<string>();
	let closing = false;
	let cached: SessionInfo[] = [];
	let expires = 0;
	let discovering: Promise<void> | undefined;

	const savedName = ({ name, firstMessage }: SessionInfo) => name || firstMessage.replace(/\s+/g, " ").trim().slice(0, 120) || "未命名会话";

	async function list() {
		if (expires <= Date.now()) {
			discovering ??= SessionManager.list(cwd, dir, undefined, AbortSignal.timeout(5000)).then((sessions) => {
				cached = sessions;
				expires = Date.now() + 4000;
			}).finally(() => { discovering = undefined; });
			await discovering;
		}
		const savedDates = new Map(cached.map(({ id, modified }) => [id, modified.toISOString()]));
		return [
			...Array.from(active.values(), (worker) => {
				const info = worker.info();
				return { ...info, modified: info.modified ?? savedDates.get(info.id) };
			}),
			...cached.filter(({ id }) => !active.has(id)).map((session) => ({
				id: session.id, name: savedName(session),
				messageCount: session.messageCount, modified: session.modified.toISOString(), state: "history",
			})),
		].sort((a, b) => (b.modified ?? "").localeCompare(a.modified ?? "") || a.id.localeCompare(b.id));
	}

	const routes: WorkspaceRoutes = {
		get: (id) => stopping.has(id) ? undefined : active.get(id)?.routes,
		list,
		fileMentions: createFileMentionSearch(cwd),
		restart() {
			if (closing || opening.size || stopping.size || Array.from(active.values()).some((worker) => worker.busy())) return;
			closing = true;
			return notifyRestart;
		},
		open(id) {
			if (closing) return Promise.reject(new Error("工作台正在关闭。"));
			const key = id ?? randomUUID();
			const pending = opening.get(key);
			if (pending) return pending;
			if (stopping.has(key)) return Promise.reject(new Error("这场会话正在关闭，请稍后再试。"));
			if (active.has(key)) return Promise.resolve({ id: key });
			if (id && !SessionManager.findById(cwd, id, dir)) return Promise.resolve(undefined);
			const worker = createWorkspaceWorker(key, cli, cwd, [
				"--session-dir", dir, "--session-id", key,
				"-e", fileURLToPath(new URL("workspace-input.ts", import.meta.url)),
			], () => {
				if (active.get(key) === worker) active.delete(key);
				expires = 0;
			}, codexQuota, forkSession);
			active.set(key, worker);
			const ready = worker.ready().then(() => ({ id: key }), async () => {
				await worker.stop();
				throw new Error("Pi 无法启动这场会话，请确认该项目已受信任且 Pi 可正常启动。");
			}).finally(() => opening.delete(key));
			opening.set(key, ready);
			return ready;
		},
		async renameSession(id, name) {
			// Finish any outstanding list read before invalidating its cache.
			await discovering?.catch(() => {});
			if (closing || stopping.has(id) || opening.has(id)) return { status: 409, message: "会话正在打开或关闭，请稍后重试。" };
			const worker = active.get(id);
			if (worker) return worker.routes.command(`/name ${name}`);
			const path = SessionManager.findById(cwd, id, dir);
			if (!path) return { status: 404, message: "会话已不存在。" };
			try {
				// No worker owns this file. Read and append without yielding to a concurrent open.
				SessionManager.open(path, dir).appendSessionInfo(name);
				expires = 0;
				return { status: 200 };
			} catch {
				return { status: 422, message: "无法保存会话标题，请检查会话文件是否可写。" };
			}
		},
		async previewDelete(id) {
			if (closing || stopping.has(id) || opening.has(id)) return deleteConflict;
			const worker = active.get(id);
			if (worker) {
				if (worker.busy()) return deleteConflict;
				const { leaf } = await worker.deletionTarget();
				if (closing || stopping.has(id) || active.get(id) !== worker || worker.busy()) return deleteConflict;
				return { status: 200, name: worker.info().name, leaf };
			}
			await list();
			const saved = cached.find((session) => session.id === id);
			if (!saved) return { status: 404, error: "会话已不存在。" };
			const leaf = await savedSessionVersion(saved.path);
			if (closing || active.has(id) || opening.has(id) || stopping.has(id)) return deleteConflict;
			if (leaf === undefined) return { status: 404, error: "会话已不存在。" };
			return { status: 200, name: savedName(saved), leaf };
		},
		async deleteSession(id, expectedLeaf) {
			if (closing || stopping.has(id) || opening.has(id)) return deleteConflict;
			const worker = active.get(id);
			if (worker?.busy()) return deleteConflict;
			stopping.add(id);
			try {
				let path: string | undefined;
				if (worker) {
					const target = await worker.deletionTarget();
					if (active.get(id) !== worker || worker.busy() || target.leaf !== expectedLeaf) return deleteConflict;
					await worker.stop();
					path = target.path;
				} else {
					if (!expectedLeaf.startsWith("saved:")) return deleteConflict;
					path = SessionManager.findById(cwd, id, dir);
					if (!path) return { status: 404, error: "会话已不存在。" };
					if (await savedSessionVersion(path) !== expectedLeaf) return deleteConflict;
				}
				const result = await unlinkSessionFile(path);
				await discovering?.catch(() => {});
				if (result.status === 204) cached = cached.filter((item) => item.id !== id);
				return result;
			} finally {
				expires = 0;
				stopping.delete(id);
			}
		},
		async stop(id) {
			const worker = active.get(id);
			if (!worker) return 404;
			if (stopping.has(id) || opening.has(id) || worker.busy()) return 409;
			stopping.add(id);
			try {
				await worker.stop();
			} finally {
				stopping.delete(id);
			}
			return 204;
		},
	};
	async function forkSession(source: string, parent: string | null) {
		// Use a separate manager so opening the fork never moves the source worker.
		const manager = parent ? SessionManager.open(source, dir) : SessionManager.create(cwd, dir);
		const file = parent ? manager.createBranchedSession(parent) : manager.newSession({ parentSession: source });
		if (!file) throw new Error("无法创建分叉会话文件。");
		// A fork before the first question has no conversation yet. Save its lineage explicitly.
		if (!existsSync(file)) {
			const entries = [manager.getHeader(), ...manager.getEntries()];
			writeFileSync(file, `${entries.map((entry) => JSON.stringify(entry)).join("\n")}\n`, { flag: "wx", mode: 0o600 });
		}
		const next = await routes.open(manager.getSessionId());
		if (!next) throw new Error("找不到分叉会话。");
		return next.id;
	}

	return { routes, async stop() { closing = true; await Promise.allSettled(Array.from(active.values(), (worker) => worker.stop())); } };
}
