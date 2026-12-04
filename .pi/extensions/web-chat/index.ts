import { randomUUID } from "node:crypto";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { AgentMessage } from "@earendil-works/pi-agent-core";
import { type ExtensionAPI, type ExtensionCommandContext, SessionManager } from "@earendil-works/pi-coding-agent";
import { createCodexQuotaReader } from "./codex-quota.ts";
import { createCompactionTask } from "./compaction.ts";
import { deleteConflict, unlinkSessionFile } from "./delete-session.ts";
import { forkConflict, forkQuestion } from "./fork-session.ts";
import { pairBrowser, readPairingToken } from "./pairing.ts";
import { createQuestionBridge } from "./questions.ts";
import { type ChatServer, startServer } from "./server.ts";
import { describeTree, switchTree } from "./session-tree.ts";
import { readShareRecord } from "./share-record.ts";
import { shareCurrentBranch } from "./share.ts";
import { runCommand, webCommands } from "./slash-commands.ts";
import { displayBranch, displayReply } from "./transcript.ts";
import { createUpdates } from "./updates.ts";
import { createUsageReader } from "./usage.ts";

// Pi reloads the extension factory on session replacement. Share the browser handoff, not a stale session context.
const handoffKey = Symbol.for("pi.web-chat.session-handoff");
type Destination = { reason: "new" } | { reason: "resume"; path: string } | { reason: "fork"; target: string };
type Handoff = {
	destination: Destination;
	server: ChatServer;
	detached: boolean;
	attach?: (ctx: ExtensionCommandContext) => void;
};
const runtime: typeof globalThis & { [handoffKey]?: Handoff } = globalThis;

export default function webChat(pi: ExtensionAPI) {
	let active: ChatServer | undefined;
	let starting: Promise<ChatServer | undefined> | undefined;
	let autoToken: string | undefined;
	let live: Extract<AgentMessage, { role: "assistant" }> | undefined;
	let waitingForTerminal = false;
	let switching = false;
	let sharing = false;
	let completion: { completionId: string; completedAt: number } | undefined;
	let lastMessageAt: number | undefined;
	const questions = createQuestionBridge(pi);
	const updates = createUpdates();
	const compaction = createCompactionTask(updates.notify);
	const activeTools = new Map<string, string>();

	pi.on("agent_start", () => { compaction.clearResult(); updates.notify(); });
	pi.on("tool_execution_start", ({ toolCallId, toolName }) => {
		activeTools.set(toolCallId, toolName);
		updates.notify();
	});
	pi.on("tool_execution_end", ({ toolCallId }) => {
		activeTools.delete(toolCallId);
		updates.notify();
	});

	pi.on("message_update", ({ message }) => {
		if (active && message.role === "assistant") {
			live = message;
			updates.notify();
		}
	});
	pi.on("message_end", ({ message }) => {
		if (message.role === "assistant") live = undefined;
		if (message.role === "assistant" || message.role === "user") {
			lastMessageAt = Math.max(lastMessageAt ?? 0, message.timestamp);
		}
		updates.notify();
	});
	pi.on("agent_settled", ({ aborted }) => {
		if (active && !aborted) {
			const completedAt = Date.now();
			completion = { completionId: randomUUID(), completedAt };
		}
		live = undefined;
		activeTools.clear();
		updates.notify();
	});
	pi.on("ui_prompt_start", () => {
		waitingForTerminal = true;
	});
	pi.on("ui_prompt_end", () => {
		waitingForTerminal = false;
	});
	pi.on("session_shutdown", ({ reason, targetSessionFile }) => {
		const transfer = runtime[handoffKey];
		if (transfer && transfer.server === active && matches(transfer.destination, reason, targetSessionFile)) {
			transfer.detached = true;
			transfer.server.bind(undefined);
			active = undefined;
			live = undefined;
		} else {
			stop();
		}
	});
	pi.on("session_start", async ({ reason }, ctx) => {
		const transfer = runtime[handoffKey];
		const file = ctx.sessionManager.getSessionFile();
		if (transfer?.detached && matches(transfer.destination, reason, file)) {
			transfer.attach = (freshCtx) => bind(transfer.server, freshCtx);
			return;
		}
		if (process.env.PI_WEB_WORKSPACE || !ctx.hasUI || (reason !== "startup" && reason !== "reload")) return;
		const ownPath = fileURLToPath(import.meta.url);
		const command = pi.getCommands().find(({ source, sourceInfo }) => source === "extension" && sourceInfo.path === ownPath);
		if (!command) return;
		autoToken = await readPairingToken();
		if (autoToken) {
			// Start through the command so the server can later switch sessions using a command context.
			pi.sendUserMessage(`/${command.name} auto-start`, { expandPromptTemplates: true });
		}
	});

	pi.registerCommand("web-chat", {
		description: "在 http://localhost:3141 打开当前 Pi 会话",
		handler: async (args, ctx) => {
			const mode = args.trim();
			if (mode === "auto-start" && autoToken) {
				const token = autoToken;
				autoToken = undefined;
				await start(ctx, token);
				return;
			}
			if (mode === "stop") {
				stop();
				ctx.ui.notify("网页会话已关闭", "info");
				return;
			}
			if (mode && mode !== "link") {
				ctx.ui.notify("用法：/web-chat [link | stop]", "warning");
				return;
			}
			const server = active ?? await start(ctx, await pairBrowser());
			if (!server) return;
			const windows = process.platform === "win32" ? process.env.SystemRoot : undefined;
			const opener = windows ? join(windows, "System32", "rundll32.exe")
				: process.platform === "darwin" ? "open" : process.platform === "linux" ? "xdg-open" : undefined;
			if (opener && mode !== "link") {
				try {
					const args = windows ? ["url.dll,FileProtocolHandler", server.url] : [server.url];
					if ((await pi.exec(opener, args, { timeout: 3000 })).code === 0) return;
				} catch {
					// Fall back to the link when the system opener is unavailable.
				}
			}
			ctx.ui.notify(`请在本机浏览器打开：${server.url}`, "info");
		},
	});

	function start(ctx: ExtensionCommandContext, token: string): Promise<ChatServer | undefined> {
		if (active) return Promise.resolve(active);
		if (starting) return starting;
		const launch = startServer(token)
			.then((server) => {
				if (starting !== launch) {
					server.close();
					return undefined;
				}
				bind(server, ctx);
				return server;
			})
			.catch((error: unknown) => {
				if (starting !== launch) return undefined;
				if (error instanceof Error && "code" in error && error.code === "EADDRINUSE") {
					ctx.ui.notify("端口 3141 已被占用。请先关闭占用端口的程序或另一个 Pi 网页会话。", "warning");
					return undefined;
				}
				throw error;
			})
			.finally(() => {
				if (starting === launch) starting = undefined;
			});
		starting = launch;
		return launch;
	}

	function stop() {
		starting = undefined;
		active?.close();
		active = undefined;
		live = undefined;
	}

	function bind(server: ChatServer, ctx: ExtensionCommandContext) {
		active = server;
		compaction.clearResult();
		const { sessionManager, cwd } = ctx;
		const sessionId = sessionManager.getSessionId();
		const dir = sessionManager.getSessionDir();
		const readUsage = createUsageReader(ctx);
		server.bind({
			sessionId,
			subscribe: updates.subscribe,
			snapshot(knownLeaf) {
				const leaf = sessionManager.getLeafId() ?? "";
				const tool = [...activeTools.values()].at(-1);
				return {
					sessionId,
					...completion,
					modified: lastMessageAt ? new Date(lastMessageAt).toISOString() : undefined,
					leaf,
					name: sessionManager.getSessionName() || "Pi 网页会话",
					busy: sharing || compaction.running || !ctx.isIdle(),
					compaction: compaction.status,
					activity: sharing ? "正在分享会话" : compaction.running ? "正在压缩上下文" : tool ? `正在运行工具：${tool}` : !ctx.isIdle() ? "正在等待 Pi 输出…" : undefined,
					waitingForTerminal,
					question: questions.getQuestion(),
					switching,
					usage: readUsage(leaf),
					live: live ? displayReply(live, "live") : undefined,
					history: knownLeaf === leaf ? undefined : displayBranch(sessionManager.getBranch()),
				};
			},
			async listSessions() {
				const sessions = await SessionManager.list(cwd, dir, undefined, AbortSignal.timeout(15_000));
				return sessions.map(({ id, name, firstMessage, modified, messageCount }) => ({
					id,
					name: name || firstMessage.replace(/\s+/g, " ").trim().slice(0, 120) || "未命名会话",
					modified,
					messageCount,
				}));
			},
			async fork(leaf, target) {
				if (sharing || compaction.running || switching || waitingForTerminal || !ctx.isIdle() || ctx.hasPendingMessages()
					|| (sessionManager.getLeafId() ?? "") !== leaf) return forkConflict;
				const question = forkQuestion(sessionManager.getEntry(target));
				if (!question) return { kind: "failed", message: "找不到这条提问。" };
				let id: string | undefined;
				try {
					const status = await replaceSession(server, ctx, { reason: "fork", target }, (freshCtx) => {
						id = freshCtx.sessionManager.getSessionId();
					});
					if (status === 204 && id) return { kind: "forked", id, draft: question.draft };
					return { kind: "failed", message: "Pi 已取消分叉或未能打开新会话。" };
				} catch {
					return { kind: "failed", message: "Pi 未能创建分叉会话。" };
				}
			},
			tree: () => describeTree(sessionManager.getEntries(), sessionManager.getLeafId() ?? ""),
			async switchTree(navigation) {
				if (sharing || compaction.running || switching || waitingForTerminal) {
					return { kind: "conflict", message: "请等当前会话空闲后再切换分支。" };
				}
				switching = true;
				try {
					return await switchTree(ctx, navigation);
				} finally {
					switching = false;
					updates.notify();
				}
			},
			async switchSession(id) {
				if (sharing || compaction.running || switching || !ctx.isIdle() || waitingForTerminal || runtime[handoffKey]) return 409;
				if (id === sessionId) return 204;
				const path = SessionManager.findById(cwd, id, dir);
				if (!path) return 404;
				return replaceSession(server, ctx, { reason: "resume", path: resolve(path) });
			},
			answerQuestion: questions.respond,
			codexQuota: createCodexQuotaReader(ctx.modelRegistry),
			shareRecord: () => readShareRecord(sessionManager.getSessionFile()),
			async share(leaf, mode) {
				if (sharing || compaction.running || switching || waitingForTerminal || runtime[handoffKey]) {
					return { kind: "conflict", message: "请等当前会话空闲后再分享。" };
				}
				sharing = true;
				updates.notify();
				try {
					return await shareCurrentBranch(pi, ctx, leaf, mode);
				} finally {
					sharing = false;
					updates.notify();
				}
			},
			async deleteSession(expectedLeaf) {
				if (sharing || compaction.running || switching || !ctx.isIdle() || ctx.hasPendingMessages()
					|| waitingForTerminal || runtime[handoffKey] || (sessionManager.getLeafId() ?? "") !== expectedLeaf) return deleteConflict;
				const file = sessionManager.getSessionFile();
				// Detach the terminal before removing the file it was writing to.
				const status = await replaceSession(server, ctx, { reason: "new" });
				if (status !== 204) return { status, error: "无法离开当前会话，未删除。" };
				return unlinkSessionFile(file);
			},
			listCommands: () => webCommands(pi.getCommands()),
			command(input) {
				if (sharing || switching || waitingForTerminal || runtime[handoffKey]) {
					return Promise.resolve({ status: 409, message: "请等当前操作结束后再运行此命令。" });
				}
				return runCommand(input, pi, ctx, async () => {
					const status = await replaceSession(server, ctx, { reason: "new" });
					return status === 204
						? { status: 200, message: "已新建会话。" }
						: { status, message: "未能新建会话，当前会话未更改或连接已关闭。" };
				}, (customInstructions) => {
					if (compaction.running) return { status: 409, message: "会话已在压缩。" };
					return compaction.start(() => new Promise((resolve, reject) => {
						ctx.compact({ customInstructions, onComplete: resolve, onError: reject });
					}));
				});
			},
			submit(prompt) {
				if (sharing || compaction.running || switching || !ctx.isIdle() || waitingForTerminal) return false;
				pi.sendUserMessage(prompt);
				return true;
			},
		});
	}

	async function replaceSession(server: ChatServer, ctx: ExtensionCommandContext, destination: Destination, onAttach?: (ctx: ExtensionCommandContext) => void) {
		const transfer: Handoff = { destination, server, detached: false };
		runtime[handoffKey] = transfer;
		switching = true;
		let attached = false;
		try {
			const withSession = async (freshCtx: ExtensionCommandContext) => {
				if (!transfer.attach) return;
				transfer.attach(freshCtx);
				attached = true;
				onAttach?.(freshCtx);
			};
			const result = destination.reason === "new" ? await ctx.newSession({ withSession })
				: destination.reason === "fork" ? await ctx.fork(destination.target, { withSession })
				: await ctx.switchSession(destination.path, { withSession });
			return result.cancelled || !attached ? 422 : 204;
		} finally {
			delete runtime[handoffKey];
			switching = false;
			if (transfer.detached && !attached) server.close();
		}
	}
}

function matches(destination: Destination, reason: string, path: string | undefined) {
	return destination.reason === reason && (destination.reason !== "resume" || (path !== undefined && resolve(path) === destination.path));
}
