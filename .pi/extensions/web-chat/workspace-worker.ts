import { relative } from "node:path";
import type { JsonAgentSessionEvent, RpcExtensionUIRequest, SessionEntry, SessionStats } from "@earendil-works/pi-coding-agent";
import { parseQuestionResponse, type WebQuestion } from "./questions.ts";
import type { ChatRoutes } from "./server.ts";
import { type CommandResult, webCommands } from "./slash-commands.ts";
import { displayBranch, type DisplayMessage } from "./transcript.ts";
import { createUpdates } from "./updates.ts";
import { startRpcWorker } from "./workspace-rpc.ts";

type Dialog = Extract<RpcExtensionUIRequest, { method: "select" | "input" | "confirm" | "editor" }>;

export function createWorkspaceWorker(id: string, cli: string, cwd: string, args: string[], onClose: () => void, common: Pick<ChatRoutes, "codexQuota" | "listSessions">) {
	let running = false;
	let activitySince: number | undefined;
	let turn = 0;
	let phase = "等待 Pi 输出";
	let submitting = false;
	let compacting = false;
	let stopping = false;
	let steering: ReturnType<typeof sendSteering> | undefined;
	let dialog: Dialog | undefined;
	let dialogTimer: ReturnType<typeof setTimeout> | undefined;
	let question: WebQuestion | undefined;
	let name: string | undefined;
	let firstPrompt: string | undefined;
	let notice: string | undefined;
	let version = 0;
	let loadedVersion = -1;
	let cursor: string | undefined;
	let leaf = "";
	const entries = new Map<string, SessionEntry>();
	const live: string[] = [];
	const activeTools = new Map<string, string>();
	const updates = createUpdates();
	let history: DisplayMessage[] = [];
	let usage = { model: undefined as string | undefined, thinking: "", context: undefined as SessionStats["contextUsage"], totals: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0 } };
	let refreshing: Promise<void> | undefined;
	const client = startRpcWorker(cli, cwd, args, onEvent, () => { clearDialog(); onClose(); });
	const canAbort = () => running || submitting || compacting || !!dialog;
	const busy = () => canAbort() || stopping || !!steering;
	const canSteer = () => running && !compacting && !dialog && !stopping && !steering;
	const displayName = () => name || firstPrompt || "新会话";

	const routes: ChatRoutes = {
		...common,
		sessionId: id,
		subscribe: updates.subscribe,
		async snapshot(knownLeaf) {
			await refresh();
			const tool = [...activeTools.values()].at(-1);
			return {
				workspace: true, sessionId: id, name: displayName(), leaf, busy: busy(), question, usage, notice,
				activitySince: busy() ? activitySince : undefined,
				activity: compacting ? "正在压缩上下文" : tool ? `正在运行工具：${tool}`
					: running ? phase && `${turn ? `第 ${turn} 步 · ` : ""}${phase}` : submitting ? "正在提交消息" : undefined,
				canAbort: canAbort(), canSteer: canSteer(), stopping,
				live: live.some(Boolean) ? { id: "live", role: "assistant", label: "Pi", blocks: [{ type: "text", text: live.join("\n") }] } : undefined,
				history: knownLeaf === leaf ? undefined : history,
			};
		},
		switchSession: async () => 409,
		listCommands: async () => webCommands((await client.request({ type: "get_commands" })).data.commands.filter(({ name }) => name !== "web-chat"))
			.map((item) => item.name === "reload" ? { name: "reload", description: "确认后重启独立工作台" } : item),
		async listExtensions() {
			try {
				const { data } = await client.request({ type: "get_extensions" });
				return { paths: data.paths.map(displayExtensionPath), complete: true };
			} catch (error) {
				if (!(error instanceof Error) || !error.message.startsWith("Unknown command:")) throw error;
				const { data } = await client.request({ type: "get_commands" });
				const paths = new Set(data.commands.filter(({ source }) => source === "extension").map(({ sourceInfo }) => displayExtensionPath(sourceInfo.path)));
				return { paths: [...paths], complete: false };
			}
		},
		command,
		submit: async (prompt) => {
			if (busy()) return false;
			await sendPrompt(prompt.startsWith("/") ? `/${prompt}` : prompt);
			return true;
		},
		answerQuestion: answer,
		async steer(prompt) {
			if (!canSteer()) return "busy";
			steering = sendSteering(prompt);
			try {
				return await steering;
			} finally {
				steering = undefined;
			}
		},
		async abort() {
			if (!canAbort() || stopping) return false;
			stopping = true;
			try {
				await steering?.catch(() => {});
				// RPC abort alone can start queued messages in a new run.
				await client.request({ type: "clear_queue" });
				const aborted = client.request({ type: "abort" });
				if (dialog) {
					client.respond({ type: "extension_ui_response", id: dialog.id, cancelled: true });
					clearDialog();
				}
				await aborted;
				return true;
			} finally {
				stopping = false;
			}
		},
	};

	return {
		routes,
		ready: refresh,
		stop: client.stop,
		busy,
		info: () => ({ id, name: displayName(), state: question ? "waiting" : busy() ? "running" : "idle" }),
	};

	function displayExtensionPath(path: string) {
		if (!path.startsWith("/")) return path;
		const local = relative(cwd, path);
		return local.startsWith("../") ? path : local;
	}

	function onEvent(event: JsonAgentSessionEvent | RpcExtensionUIRequest) {
		switch (event.type) {
			case "agent_start": running = true; activitySince ??= Date.now(); break;
			case "turn_start": turn++; phase = "等待模型响应"; break;
			case "auto_retry_start": phase = `等待重试（${event.attempt}/${event.maxAttempts}）`; break;
			case "auto_retry_end": phase = "等待模型响应"; break;
			case "agent_settled": running = false; activitySince = undefined; turn = 0; phase = "等待 Pi 输出"; live.length = 0; activeTools.clear(); clearDialog(); version++; break;
			case "tool_execution_start": activeTools.set(event.toolCallId, event.toolName); break;
			case "tool_execution_end": activeTools.delete(event.toolCallId); break;
			case "compaction_start": compacting = true; break;
			case "compaction_end": compacting = false; version++; break;
			case "message_start": if (event.message.role === "assistant") live.length = 0; break;
			case "message_end": if (event.message.role === "assistant") live.length = 0; version++; break;
			case "entry_appended": case "session_info_changed": case "thinking_level_changed": version++; break;
			case "message_update": {
				const delta = event.assistantMessageEvent;
				if (delta.type === "text_delta") {
					live[delta.contentIndex] = (live[delta.contentIndex] ?? "") + delta.delta;
					phase = "正在生成回复";
				} else if (delta.type === "text_end") live[delta.contentIndex] = delta.content;
				else if (delta.type === "thinking_start") phase = "";
				else if (delta.type === "toolcall_start") phase = `正在准备工具：${delta.toolName}`;
				else return;
				break;
			}
			case "extension_ui_request": {
				if (event.method === "notify") {
					if (event.message === "Extension loaded!" && event.notifyType !== "warning" && event.notifyType !== "error") return;
					notice = event.message;
				}
				else if (event.method === "select" || event.method === "confirm" || event.method === "input" || event.method === "editor") {
					// Pi's RPC UI can issue overlapping dialogs. Don't leave an invisible prompt blocking this session.
					if (dialog || stopping) {
						client.respond({ type: "extension_ui_response", id: event.id, cancelled: true });
						break;
					}
					dialog = event;
					question = {
						id: event.id, question: event.method === "confirm" ? `${event.title}\n${event.message}` : event.title,
						position: 1, total: 1,
						options: event.method === "select" ? event.options : event.method === "confirm" ? ["确认", "拒绝"] : undefined,
						allowText: event.method === "input" || event.method === "editor",
						prefill: event.method === "editor" ? event.prefill : undefined,
					};
					if (event.method !== "editor" && event.timeout !== undefined) dialogTimer = setTimeout(clearDialog, event.timeout);
				}
				break;
			}
			default: return;
		}
		updates.notify();
	}

	function clearDialog() {
		clearTimeout(dialogTimer);
		dialogTimer = undefined;
		question = undefined;
		dialog = undefined;
	}

	function answer(body: string): 204 | 400 | 409 {
		if (!question || !dialog) return 409;
		const answer = parseQuestionResponse(body, question);
		if (typeof answer === "number") return answer;
		const { id, method } = dialog;
		const choice = answer.kind === "option" ? question.options?.[answer.index] : undefined;
		clearDialog();
		const type = "extension_ui_response";
		if (answer.kind === "cancel") client.respond({ type, id, cancelled: true });
		else if (method === "confirm" && answer.kind === "option") client.respond({ type, id, confirmed: answer.index === 0 });
		else if (answer.kind === "text") client.respond({ type, id, value: answer.text });
		else if (choice !== undefined) client.respond({ type, id, value: choice });
		return 204;
	}

	async function sendSteering(prompt: string) {
		const message = prompt.startsWith("/") ? `/${prompt}` : prompt;
		return (await client.request({ type: "steer", message })).data.disposition;
	}

	async function sendPrompt(message: string) {
		submitting = true;
		notice = undefined;
		updates.notify();
		try {
			await client.request({ type: "prompt", message });
		} finally {
			submitting = false;
			version++;
			updates.notify();
		}
	}

	async function command(input: string): Promise<CommandResult> {
		const match = /^\/([^\s]+)(?:\s+([\s\S]*))?$/.exec(input);
		if (!match) return { status: 400, message: "请输入命令名称。" };
		const [, key, args = ""] = match;
		if (key === "resume") return { status: 200, action: "sessions" };
		if (key === "session") return { status: 200, action: "usage" };
		if (key === "hotkeys") return { status: 200, message: "Enter 发送，Shift+Enter 换行；Tab 补全命令。" };
		if (busy()) return { status: 409, message: "这场会话正忙。你仍可以切换到其他会话。" };
		try {
			switch (key) {
				case "name":
					if (args) { await client.request({ type: "set_session_name", name: args }); name = args; }
					return { status: 200, message: `会话名称：${displayName()}` };
				case "model": {
					const split = args.indexOf("/");
					if (split <= 0) return { status: 400, message: "用法：/model <provider/model>" };
					await client.request({ type: "set_model", provider: args.slice(0, split), modelId: args.slice(split + 1) });
					return { status: 200, message: `模型已切换到 ${args}` };
				}
				case "thinking":
					if (!args) return { status: 200, message: `思考级别：${usage.thinking || "off"}` };
					if (args !== "off" && args !== "minimal" && args !== "low" && args !== "medium" && args !== "high" && args !== "xhigh" && args !== "max") {
						return { status: 400, message: "思考级别无效。" };
					}
					await client.request({ type: "set_thinking_level", level: args });
					return { status: 200, message: "思考级别已更新。" };
				case "compact":
					await client.request({ type: "compact", customInstructions: args || undefined });
					return { status: 200, message: "已压缩上下文。" };
			}
			const { commands } = (await client.request({ type: "get_commands" })).data;
			const item = webCommands(commands).find(({ name }) => name === key);
			if (item?.terminal || key === "web-chat") return { status: 400, message: `/${key} 不适用于独立工作台。` };
			if (!commands.some(({ name }) => name === key)) return { status: 404, message: `未找到命令 /${key}。` };
			// A command can open a blocking RPC dialog. Release the browser request so it can answer it.
			if (busy()) return { status: 409, message: "这场会话正忙。" };
			void sendPrompt(input).catch((error: unknown) => { notice = error instanceof Error ? error.message : "未能执行命令。"; });
			return { status: 202 };
		} catch (error) {
			return { status: 422, message: error instanceof Error ? error.message : "未能执行命令。" };
		} finally {
			version++;
		}
	}

	function refresh() {
		if (version === loadedVersion) return Promise.resolve();
		refreshing ??= refreshFromPi().finally(() => { refreshing = undefined; });
		return refreshing;
	}


	async function refreshFromPi() {
		const revision = version;
		const [{ data: state }, { data: snapshot }, { data: stats }] = await Promise.all([
			client.request({ type: "get_state" }), client.request({ type: "get_entries", since: cursor }), client.request({ type: "get_session_stats" }),
		]);
		if (state.sessionId !== id) throw new Error("Pi 返回了不同的会话 ID。");
		for (const entry of snapshot.entries) entries.set(entry.id, entry);
		cursor = snapshot.entries.at(-1)?.id ?? cursor;
		name = state.sessionName;
		const nextLeaf = snapshot.leafId ?? "";
		if (leaf !== nextLeaf) {
			const branch: SessionEntry[] = [];
			for (let node = entries.get(nextLeaf); node; node = node.parentId ? entries.get(node.parentId) : undefined) branch.push(node);
			history = displayBranch(branch.reverse());
			const first = history.find((row) => row.role === "user")?.blocks.find((block) => block.type === "text");
			firstPrompt = first?.text.replace(/\s+/g, " ").trim().slice(0, 120);
			leaf = nextLeaf;
		}
		usage = {
			model: state.model ? `${state.model.provider}/${state.model.id}` : undefined,
			thinking: state.thinkingLevel,
			context: stats.contextUsage,
			totals: { ...stats.tokens, cost: stats.cost },
		};
		loadedVersion = revision;
	}
}
