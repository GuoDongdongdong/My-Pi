import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type ExtensionAPI, type ExtensionContext, SessionManager, type SessionInfo } from "@earendil-works/pi-coding-agent";
import { createCodexQuotaReader } from "./codex-quota.ts";
import { pairBrowser } from "./pairing.ts";
import { startServer, type WorkspaceRoutes } from "./server.ts";
import { createWorkspaceWorker } from "./workspace-worker.ts";

export default function workspaceExtension(pi: ExtensionAPI) {
	let stop: (() => Promise<void>) | undefined;
	pi.on("session_start", async (_event, ctx) => {
		try {
			const workbench = createWorkspace(ctx, () => ctx.ui.notify("PI_WORKSPACE_RESTART", "info"));
			const server = await startServer(await pairBrowser("web-workspace-token"), workbench.routes, 3142);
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

	async function list() {
		if (expires <= Date.now()) {
			discovering ??= SessionManager.list(cwd, dir, undefined, AbortSignal.timeout(5000)).then((sessions) => {
				cached = sessions;
				expires = Date.now() + 4000;
			}).finally(() => { discovering = undefined; });
			await discovering;
		}
		return [
			...Array.from(active.values(), (worker) => worker.info()),
			...cached.filter(({ id }) => !active.has(id)).map(({ id, name, firstMessage, messageCount, modified }) => ({
				id, name: name || firstMessage.replace(/\s+/g, " ").trim().slice(0, 120) || "未命名会话",
				messageCount, modified, state: "history",
			})),
		];
	}

	const routes: WorkspaceRoutes = {
		get: (id) => stopping.has(id) ? undefined : active.get(id)?.routes,
		list,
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
			if (id && !SessionManager.findById(cwd, id, dir)) return Promise.reject(new Error("当前项目没有这个历史会话。"));
			const worker = createWorkspaceWorker(key, cli, cwd, [
				"--session-dir", dir, "--session-id", key,
				"-e", fileURLToPath(new URL("workspace-input.ts", import.meta.url)),
			], () => {
				if (active.get(key) === worker) active.delete(key);
				expires = 0;
			}, { listSessions: list, codexQuota });
			active.set(key, worker);
			const ready = worker.ready().then(() => ({ id: key }), async () => {
				await worker.stop();
				throw new Error("Pi 无法启动这场会话，请确认该项目已受信任且 Pi 可正常启动。");
			}).finally(() => opening.delete(key));
			opening.set(key, ready);
			return ready;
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
	return { routes, async stop() { closing = true; await Promise.allSettled(Array.from(active.values(), (worker) => worker.stop())); } };
}
