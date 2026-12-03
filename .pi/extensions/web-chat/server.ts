import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { CodexQuota } from "./codex-quota.ts";
import type { CommandResult, WebCommand } from "./slash-commands.ts";

const defaultPort = 3141;
const maxBodyBytes = 64 * 1024;

export type ChatRoutes = {
	sessionId: string;
	snapshot: (knownLeaf: string | null) => object | Promise<object>;
	subscribe: (listener: () => void) => () => void;
	listSessions: () => Promise<object[]>;
	switchSession: (id: string) => Promise<204 | 404 | 409 | 422>;
	answerQuestion: (body: string) => 204 | 400 | 409;
	abort?: () => Promise<boolean>;
	steer?: (prompt: string) => Promise<"queued" | "handled" | "busy">;
	codexQuota: () => Promise<CodexQuota>;
	listExtensions?: () => Promise<{ paths: string[]; complete: boolean }>;
	listCommands: () => WebCommand[] | Promise<WebCommand[]>;
	command: (input: string) => Promise<CommandResult>;
	submit: (prompt: string) => boolean | Promise<boolean>;
};

export type WorkspaceRoutes = {
	get: (id: string) => ChatRoutes | undefined;
	list: () => Promise<object[]>;
	open: (id?: string) => Promise<{ id: string }>;
	stop: (id: string) => Promise<204 | 404 | 409>;
	restart: () => (() => void) | undefined;
};

export type ChatServer = Awaited<ReturnType<typeof startServer>>;

export async function startServer(token: string, workspace?: WorkspaceRoutes, port = defaultPort) {
	const address = `localhost:${port}`;
	const origin = `http://${address}`;
	const assets = new Map(
		await Promise.all(
			[
				["/", "view.html", "text/html"],
				["/view.js", "view.js", "text/javascript"],
				["/extensions-view.js", "extensions-view.js", "text/javascript"],
				["/live-updates.js", "live-updates.js", "text/javascript"],
				["/markdown-view.js", "markdown-view.js", "text/javascript"],
				["/marked.mjs", "vendor/marked.mjs", "text/javascript"],
				["/command-menu.js", "command-menu.js", "text/javascript"],
				["/quota-view.js", "quota-view.js", "text/javascript"],
				["/question-view.js", "question-view.js", "text/javascript"],
				["/workspace-view.js", "workspace-view.js", "text/javascript"],
				["/restart-view.js", "restart-view.js", "text/javascript"],
				["/view.css", "view.css", "text/css"],
			].map(async ([path, file, type]) => [path, { body: await readFile(new URL(file, import.meta.url)), type }] as const),
		),
	);
	const instance = workspace ? randomUUID() : undefined;
	let routes: ChatRoutes | undefined;
	let pendingWrites = 0;
	let restarting = false;
	const server = createServer({ requestTimeout: 15_000, headersTimeout: 10_000 }, (req, res) => {
		res.setHeader("Cache-Control", "no-store");
		res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
		res.setHeader("Referrer-Policy", "no-referrer");
		res.setHeader("X-Content-Type-Options", "nosniff");
		res.setHeader(
			"Content-Security-Policy",
			"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
		);
		void route(req, res).catch(() => res.writeHead(500).end());
	});
	await new Promise<void>((resolve, reject) => {
		server.once("error", reject);
		server.listen(port, "127.0.0.1", () => {
			server.off("error", reject);
			resolve();
		});
	});
	return {
		url: `${origin}/#${token}`,
		bind(next: ChatRoutes | undefined) {
			routes = next;
		},
		close() {
			routes = undefined;
			server.close();
			server.closeAllConnections();
		},
	};

	async function route(req: IncomingMessage, res: ServerResponse) {
		// The actual Host and a secret header protect private routes. The fragment is never sent as part of a URL request.
		if (req.headers.host !== address || !req.url?.startsWith("/")) return res.writeHead(403).end();
		const url = new URL(`${origin}${req.url}`);
		const asset = assets.get(url.pathname);
		if (req.method === "GET" && asset) {
			return res.writeHead(200, { "Content-Type": `${asset.type}; charset=utf-8` }).end(asset.body);
		}
		if (req.headers.authorization !== `Bearer ${token}`) return res.writeHead(403).end();
		if (workspace && req.method === "POST" && url.pathname === "/restart") {
			if (req.headers.origin !== origin) return res.writeHead(403).end();
			const restart = !restarting && pendingWrites === 0 ? workspace.restart() : undefined;
			if (!restart) return json(res, { error: "还有会话在工作或等待回答，请等全部空闲后再重启。" }, 409);
			restarting = true;
			// Let the browser receive the old instance ID before the host closes its sockets.
			res.once("close", restart);
			return json(res, { instance }, 202);
		}
		const write = workspace && (req.method === "POST" || req.method === "DELETE");
		if (!write) return sessionRoute(req, res, url);
		if (req.headers.origin !== origin) return res.writeHead(403).end();
		if (restarting) return res.writeHead(409).end();
		pendingWrites++;
		try {
			await sessionRoute(req, res, url);
		} finally {
			pendingWrites--;
		}
	}

	async function sessionRoute(req: IncomingMessage, res: ServerResponse, url: URL) {
		const id = url.searchParams.get("session");
		if (workspace && url.pathname === "/workspace") {
			if (req.method === "GET") return json(res, { sessions: await workspace.list() });
			if ((req.method !== "POST" && req.method !== "DELETE") || req.headers.origin !== origin) {
				return res.writeHead(403).end();
			}
			if (req.method === "DELETE") return res.writeHead(id ? await workspace.stop(id) : 400).end();
			try {
				return json(res, await workspace.open(id ?? undefined));
			} catch (error) {
				return json(res, { error: error instanceof Error ? error.message : "无法打开会话。" }, 422);
			}
		}
		const current = workspace ? (id ? workspace.get(id) : undefined) : routes;
		if (!current) {
			if (workspace && req.method === "GET" && url.pathname === "/state" && id === null) return json(res, { workspace: true, instance });
			return res.writeHead(workspace ? 404 : 503).end();
		}
		const isCurrent = () => workspace ? workspace.get(current.sessionId) === current : routes === current;
		const matchingSession = id === current.sessionId;
		if (req.method === "GET") {
			if (url.pathname === "/events") {
				if (!matchingSession) return res.writeHead(409).end();
				res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8" });
				const update = () => {
					if (!isCurrent()) return res.end();
					// Updates are only wakeups: the next snapshot always contains the latest text.
					if (res.writableLength === 0) res.write("data: update\n\n");
				};
				const unsubscribe = current.subscribe(update);
				const heartbeat = setInterval(update, 15_000);
				res.once("close", () => { clearInterval(heartbeat); unsubscribe(); });
				update();
				return;
			}
			if (url.pathname === "/state") {
				const state = await current.snapshot(matchingSession ? url.searchParams.get("leaf") : null);
				return isCurrent() ? json(res, state) : res.writeHead(409).end();
			}
			if (url.pathname === "/sessions") {
				const sessions = await current.listSessions();
				return isCurrent() ? json(res, sessions) : res.writeHead(409).end();
			}
			if (url.pathname === "/codex-quota") {
				if (!matchingSession) return res.writeHead(409).end();
				const quota = await current.codexQuota();
				return isCurrent() ? json(res, quota) : res.writeHead(409).end();
			}
			if (url.pathname === "/extensions" && current.listExtensions) {
				if (!matchingSession) return res.writeHead(409).end();
				const result = await current.listExtensions();
				return isCurrent() ? json(res, result) : res.writeHead(409).end();
			}
			if (url.pathname === "/commands") {
				return matchingSession ? json(res, await current.listCommands()) : res.writeHead(409).end();
			}
			return res.writeHead(404).end();
		}
		if (req.method !== "POST" || !["/prompt", "/steer", "/switch", "/command", "/answer-question", "/abort"].includes(url.pathname)) {
			return res.writeHead(405).end();
		}
		if (req.headers.origin !== origin) return res.writeHead(403).end();
		if (!matchingSession) return res.writeHead(409).end();
		if (url.pathname === "/abort") {
			if (!current.abort) return res.writeHead(404).end();
			return res.writeHead(await current.abort() ? 204 : 409).end();
		}
		const length = req.headers["content-length"];
		if (!length || !/^\d+$/.test(length)) return res.writeHead(411).end();
		if (Number(length) > maxBodyBytes) return res.writeHead(413, { Connection: "close" }).end();
		req.setEncoding("utf8");
		let body = "";
		for await (const chunk of req) body += chunk;
		body = body.trim();
		if (!body) return res.writeHead(400).end();
		// An in-flight request for the outgoing session cannot operate on the replacement session.
		if (!isCurrent()) return res.writeHead(409).end();
		if (url.pathname === "/answer-question") return res.writeHead(current.answerQuestion(body)).end();
		if (url.pathname === "/switch") return res.writeHead(await current.switchSession(body)).end();
		if (url.pathname === "/command") {
			const { status, ...result } = await current.command(body);
			return json(res, result, status);
		}
		try {
			if (url.pathname === "/steer") {
				if (!current.steer) return res.writeHead(404).end();
				const disposition = await current.steer(body);
				if (disposition === "busy") return res.writeHead(409).end();
				return json(res, { disposition }, 202);
			}
			return res.writeHead(await current.submit(body) ? 202 : 409).end();
		} catch (error) {
			return json(res, { error: error instanceof Error ? error.message : "未能发送。" }, 422);
		}
	}
}

function json(res: ServerResponse, body: object, status = 200) {
	return res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify(body));
}
