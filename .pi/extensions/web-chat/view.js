import { createCommandMenu } from "./command-menu.js";
import { createExtensionsView } from "./extensions-view.js";
import { createLiveUpdates } from "./live-updates.js";
import { renderMarkdown } from "./markdown-view.js";
import { createQuestionView } from "./question-view.js";
import { createQuotaView } from "./quota-view.js";
import { createRestartView } from "./restart-view.js";
import { createWorkspaceView, workspaceStateLabel } from "./workspace-view.js";

const status = document.querySelector("#status");
const messages = document.querySelector("#messages");
const empty = document.querySelector("#empty");
const activity = document.querySelector("#activity");
const activityText = document.querySelector("#activity-text");
const activityElapsed = document.querySelector("#activity-elapsed");
const index = document.querySelector("#index");
const questions = document.querySelector("#questions");
const count = document.querySelector("#count");
const search = document.querySelector("#search");
const conversation = document.querySelector(".conversation");
const composer = document.querySelector("#composer");
const promptInput = document.querySelector("#prompt");
const stopRun = document.querySelector("#stop-run");
const stopQuestionRun = document.querySelector("#stop-question-run");
const questionDialog = document.querySelector("#question-dialog");
const questionFeedback = document.querySelector("#question-feedback");
const error = document.querySelector("#error");
const usage = document.querySelector("#usage");
const usageHeading = document.querySelector("#usage-heading");
const usageFields = [...usage.querySelectorAll("dd")];
const composerModel = document.querySelector("#composer-model");
const modelName = document.querySelector("#model-id");
const modelThinking = document.querySelector("#model-thinking");
const tools = document.querySelector("#toggle-tools");
const newSession = document.querySelector("#new-session");
const historyRail = document.querySelector("#history-rail");
const historyContent = document.querySelector("#history-content");
const closeSessions = document.querySelector("#close-sessions");
const picker = document.querySelector("#session-picker");
const sessionSearch = document.querySelector("#session-search");
const sessionFeedback = document.querySelector("#session-feedback");
const sessionList = document.querySelector("#sessions");
const tokenCount = new Intl.NumberFormat("zh-CN", { notation: "compact", maximumFractionDigits: 1 });
const thinkingLevel = { off: "关", minimal: "极低", low: "低", medium: "中", high: "高", xhigh: "极高", max: "最高" };
const cost = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 4 });
const date = new Intl.DateTimeFormat(undefined, { dateStyle: "short", timeStyle: "short" });
const mobile = matchMedia("(max-width: 700px)");
const tokenPattern = /^[a-f0-9]{64}$/;
const storageKey = "pi.web-chat-token";
const linkToken = location.hash.slice(1);
let rememberToken = tokenPattern.test(linkToken);
let token = rememberToken ? linkToken : "";
if (!token) {
  try { token = localStorage.getItem(storageKey) ?? ""; } catch { /* Browser storage may be disabled. */ }
}
const headers = { Authorization: `Bearer ${token}` };
const updateQuestion = createQuestionView(headers);
const confirmRestart = createRestartView(headers);
const updateExtensions = createExtensionsView(headers);
const updateQuota = createQuotaView({
  status: document.querySelector("#codex-quota"),
  refresh: document.querySelector("#refresh-quota"),
  headers,
});
// Pasting the pairing link into an already open tab may only change its fragment.
window.addEventListener("hashchange", () => {
  if (tokenPattern.test(location.hash.slice(1))) location.reload();
});
const rows = [];
const drafts = new Map();
let sessionId;
let leaf;
let liveRow;
let liveText;
let liveRound;
let selected;
let follow = true;
let canSend = false;
let canSteer = false;
let canAbort = false;
let stopping = false;
const sending = new Set();
const aborting = new Set();
let pollVersion = 0;
let pollTimer;
let polling = false;
let pollAgain = false;
const followUpdates = createLiveUpdates(headers, requestPoll);
let sentAt;
let switchingHere = false;
let openingWorkspace = false;
let lastNotice;
let connected = false;
let listing;
let sessions = [];
let historyLoaded = false;
let sessionListSignature;
const workspace = createWorkspaceView(headers, () => {
  canSend = canSteer = canAbort = stopping = false;
  updateQuestion(undefined, sessionId);
  updateExtensions(undefined, workspace.enabled);
  activity.hidden = true;
  followUpdates(workspace.selected);
  requestPoll();
  updateControls();
}, (message) => { error.textContent = message; }, (items) => {
  if (!connected || switchingHere || listing) return;
  if (items) {
    sessions = items;
    if (!historyLoaded || sessionFeedback.dataset.listError) {
      sessionFeedback.textContent = "";
      delete sessionFeedback.dataset.listError;
    }
    historyLoaded = true;
    renderSessions();
  } else if (!historyLoaded) {
    sessionFeedback.dataset.listError = "true";
    sessionFeedback.textContent = "暂时无法读取历史会话。";
  }
});
stopRun.addEventListener("click", abortRun);
stopQuestionRun.addEventListener("click", abortRun);

async function abortRun() {
  const target = sessionId;
  if (!target || !canAbort || stopping || aborting.has(target)) return;
  aborting.add(target);
  updateControls();
  const showFeedback = (message) => {
    if (target !== sessionId) return;
    error.textContent = message;
    if (questionDialog.open) questionFeedback.textContent = message;
  };
  showFeedback("正在终止任务…");
  try {
    const response = await fetch(endpoint("abort", target), { method: "POST", headers, signal: AbortSignal.timeout(35_000) });
    if (response.status === 409) showFeedback("任务已经结束或正在终止。");
    else if (!response.ok) throw new Error();
    else showFeedback("任务已终止。尚未执行的引导消息已清除。");
  } catch {
    showFeedback("无法确认任务是否已终止，请检查会话状态。");
  } finally {
    aborting.delete(target);
    updateControls();
  }
}
document.querySelector("#question-switch").addEventListener("click", () => {
  if (!workspace.enabled || picker.open) return;
  picker.append(historyContent);
  sessionSearch.placeholder = "搜索会话";
  renderSessions();
  picker.showModal();
  sessionSearch.focus();
});
const commandMenu = createCommandMenu(promptInput, document.querySelector("#command-menu"), async () => {
  if (!sessionId) throw new Error();
  const response = await fetch(endpoint("commands", sessionId), { headers, signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error();
  return response.json();
});

new ResizeObserver(([{ target }]) => {
  document.documentElement.style.setProperty("--header-height", `${target.offsetHeight}px`);
}).observe(document.querySelector(".topbar"));
new ResizeObserver(([{ target }]) => {
  document.documentElement.style.setProperty("--composer-height", `${target.offsetHeight}px`);
}).observe(composer);

index.open = historyRail.open = !mobile.matches;
mobile.addEventListener("change", ({ matches }) => { index.open = historyRail.open = !matches; });

function messageLabel(message, round) {
  return message.role === "user" || message.role === "assistant"
    ? `第 ${Math.max(1, round)} 轮 · ${message.label}` : message.label;
}

function messageRow(message, round) {
  const row = document.createElement(message.role === "tool" ? "details" : "article");
  row.className = `message ${message.role}`;
  row.id = `message-${message.id}`;
  const label = document.createElement(message.role === "tool" ? "summary" : "div");
  label.className = "message-label";
  label.textContent = messageLabel(message, round);
  row.append(label);
  for (const block of message.blocks) {
    if (block.type === "image") {
      const image = document.createElement("img");
      image.src = block.src;
      image.alt = "会话图片";
      row.append(image);
    } else {
      const text = document.createElement("div");
      text.className = "block";
      if (message.role === "assistant") {
        text.classList.add("markdown");
        renderMarkdown(text, block.text);
      } else text.textContent = block.text;
      row.append(text);
    }
  }
  if (message.replyMetrics) updateReplyMetrics(row, message.replyMetrics);
  return row;
}

function updateReplyMetrics(row, text) {
  const existing = row.querySelector(".reply-metrics");
  if (!text) {
    existing?.remove();
    return;
  }
  if (existing) {
    existing.textContent = text;
  } else {
    const footer = document.createElement("footer");
    footer.className = "reply-metrics";
    footer.textContent = text;
    row.append(footer);
  }
}

function updateHistory(history) {
  // Keep the shared prefix mounted to preserve the scroll position and open tool output.
  let common = 0;
  let metricsChanged = false;
  while (common < rows.length && common < history.length && rows[common].message.id === history[common].id) {
    const row = rows[common];
    const message = history[common];
    if (row.message.replyMetrics !== message.replyMetrics) {
      updateReplyMetrics(row.node, message.replyMetrics);
      row.message = message;
      metricsChanged = true;
    }
    common++;
  }
  if (common === rows.length && common === history.length) return metricsChanged;
  let indexChanged = false;
  for (const row of rows.splice(common)) {
    row.node.remove();
    if (row.message.role === "user") indexChanged = true;
  }
  let round = rows.at(-1)?.round ?? 0;
  for (const message of history.slice(common)) {
    if (message.role === "user") {
      round++;
      indexChanged = true;
    }
    const node = messageRow(message, round);
    rows.push({ message, node, round });
    messages.insertBefore(node, liveRow ?? null);
  }
  if (selected && !selected.node.isConnected) selected = undefined;
  if (indexChanged) updateIndex();
  return true;
}

function updateIndex() {
  const filter = search.value.toLocaleLowerCase().trim();
  const items = document.createDocumentFragment();
  let matched = 0;
  const total = rows.at(-1)?.round ?? 0;
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    if (row.message.role !== "user") continue;
    const text = row.message.blocks.filter((block) => block.type === "text").map((block) => block.text).join(" ");
    const preview = text.replace(/\s+/g, " ").trim() || "[图片提问]";
    if (!preview.toLocaleLowerCase().includes(filter)) continue;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "question";
    button.dataset.message = row.message.id;
    const number = document.createElement("span");
    number.className = "question-number";
    number.textContent = `${String(row.round).padStart(2, "0")}.`;
    const excerpt = document.createElement("span");
    excerpt.className = "question-preview";
    excerpt.textContent = preview;
    button.append(number, excerpt);
    button.title = preview;
    if (row === selected) button.setAttribute("aria-current", "true");
    items.append(button);
    matched++;
  }
  count.textContent = filter ? `${matched} / ${total}` : String(total);
  if (!matched) {
    const hint = document.createElement("small");
    hint.textContent = filter ? "没有匹配的提问" : "暂无提问";
    items.append(hint);
  }
  questions.replaceChildren(items);
}

questions.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-message]");
  if (!button) return;
  const row = rows.find(({ message }) => message.id === button.dataset.message);
  if (!row) return;
  selected?.node.classList.remove("selected");
  questions.querySelector("[aria-current]")?.removeAttribute("aria-current");
  button.setAttribute("aria-current", "true");
  selected = row;
  row.node.classList.add("selected");
  if (mobile.matches) {
    index.open = false;
    document.querySelector("#workspace-rail").open = false;
  }
  row.node.tabIndex = -1;
  row.node.focus({ preventScroll: true });
  row.node.scrollIntoView({ block: "start" });
  follow = false;
});
search.addEventListener("input", () => {
  updateIndex();
  questions.scrollTop = 0;
});
updateIndex();

function latest() {
  follow = true;
  window.scrollBy(0, conversation.getBoundingClientRect().bottom - window.innerHeight);
}

function followLatest() {
  if (follow && !(document.activeElement === promptInput && promptInput.value)) latest();
}

document.querySelector("#latest").addEventListener("click", latest);
window.addEventListener("scroll", () => {
  // The history list can extend below the conversation; browsing it should not follow new replies.
  const offset = conversation.getBoundingClientRect().bottom - window.innerHeight;
  follow = offset < 80 && (offset > -80 || window.scrollY === 0);
}, { passive: true });
messages.addEventListener("load", followLatest, true);
tools.addEventListener("click", () => {
  const hidden = messages.classList.toggle("hide-tools");
  tools.setAttribute("aria-pressed", String(!hidden));
  tools.title = hidden ? "显示工具调用" : "隐藏工具调用";
  if (follow) latest();
});

function updateUsage(snapshot) {
  const { model, thinking, context, totals } = snapshot ?? {};
  const modelId = model?.slice(model.indexOf("/") + 1) ?? "未选模型";
  const level = thinking ? `思考等级：${thinkingLevel[thinking] ?? thinking}` : "";
  if (modelName.textContent !== modelId) modelName.textContent = modelId;
  if (modelThinking.textContent !== level) modelThinking.textContent = level;
  modelThinking.hidden = !level;
  composerModel.title = level ? `${model ?? modelId} · ${level}` : model ?? modelId;
  composerModel.hidden = !snapshot;

  const values = totals ? [
    context?.tokens != null ? `${context.percent.toFixed(1)}%` : context ? "待估算" : "—",
    `${tokenCount.format(totals.input)}/${tokenCount.format(totals.output)}`,
    `${tokenCount.format(totals.cacheRead)}/${tokenCount.format(totals.cacheWrite)}`,
    cost.format(totals.cost),
  ] : ["—", "—", "—", "—"];
  usageFields[0].title = context?.tokens != null ? `${context.tokens.toLocaleString()} / ${context.contextWindow.toLocaleString()} Token` : "";
  for (const [index, field] of usageFields.entries()) {
    if (field.textContent !== values[index]) field.textContent = values[index];
  }
}

function changeSession(next) {
  if (sessionId !== undefined) {
    drafts.set(sessionId, promptInput.value);
    updateHistory([]);
    updateLive(undefined);
    search.value = "";
    updateIndex();
    error.textContent = "";
    follow = true;
  }
  sessionId = next;
  leaf = undefined;
  sentAt = undefined;
  lastNotice = undefined;
  promptInput.value = drafts.get(next) ?? "";
  commandMenu.reset();
}

function updateLive(message) {
  const text = message?.blocks.map((block) => block.text).join("\n");
  if (!message) {
    if (!liveRow) return false;
    liveRow.remove();
    liveRow = liveText = liveRound = undefined;
    return true;
  }
  const round = rows.at(-1)?.round ?? 0;
  if (liveRow) {
    if (text === liveText && round === liveRound) return false;
    if (round !== liveRound) liveRow.firstElementChild.textContent = messageLabel(message, round);
    if (text !== liveText) renderMarkdown(liveRow.lastElementChild, text);
  } else {
    liveRow = messageRow({ ...message, blocks: [{ type: "text", text }] }, round);
    messages.append(liveRow);
  }
  liveText = text;
  liveRound = round;
  return true;
}

function isRestartCommand() {
  return workspace.enabled && connected && promptInput.value.trim() === "/reload";
}

promptInput.addEventListener("input", updateControls);

function updateControls() {
  const ending = stopping || aborting.has(sessionId);
  promptInput.placeholder = canSteer ? "给正在工作的 Pi 补充指示" : "给 Pi 发消息，或输入 / 查看命令";
  for (const button of [stopRun, stopQuestionRun]) {
    button.hidden = !connected || !(canAbort || ending);
    button.disabled = ending;
    const stopLabel = ending ? "正在终止…" : "终止任务";
    if (button.textContent !== stopLabel) button.textContent = stopLabel;
  }
  newSession.disabled = workspace.enabled ? !connected || openingWorkspace : !canSend || !canSubmit();

}

function canSubmit() {
  return isRestartCommand() || ((canSend || canSteer) && !stopping && !aborting.has(sessionId)
    && !sending.has(sessionId) && !switchingHere && sentAt === undefined);
}

function requestPoll() {
  if (polling) {
    pollAgain = true;
    return;
  }
  clearTimeout(pollTimer);
  void poll();
}

async function poll() {
  polling = true;
  try {
    const delay = await refreshState();
    if (pollAgain || delay !== undefined) pollTimer = setTimeout(requestPoll, pollAgain ? 0 : delay);
  } finally {
    polling = pollAgain = false;
  }
}

async function refreshState() {
  const version = ++pollVersion;
  let connectionStatus;
  let question;
  let controls;
  let retry = true;
  const requested = workspace.enabled ? workspace.selected : sessionId;
  try {
    const query = requested === undefined ? "" : `?${new URLSearchParams({ session: requested, ...(requested === sessionId && leaf !== undefined ? { leaf } : {}) })}`;
    const response = await fetch(`/state${query}`, { headers, signal: AbortSignal.timeout(8000) });
    if (workspace.enabled && requested !== workspace.selected) return 0;
    if (workspace.enabled && response.status === 404) {
      workspace.clear();
      return 0;
    }
    if (response.status === 403 || response.status === 503 || response.status === 409) {
      retry = response.status !== 403;
      connectionStatus = retry ? "正在切换会话" : "链接无效，请在 Pi 中运行 /web-chat";
      connected = false;
      canSend = false;
    } else {
      if (!response.ok) throw new Error();
      const state = await response.json();
      if (rememberToken) {
        rememberToken = false;
        try {
          localStorage.setItem(storageKey, token);
          history.replaceState(null, "", location.pathname + location.search);
        } catch {
          // Keep the fragment if this browser cannot remember the pairing.
        }
      }
      if (state.workspace) workspace.enable();
      if (workspace.enabled && workspace.selected !== state.sessionId) return 0;
      followUpdates(state.sessionId);
      updateExtensions(state.sessionId, workspace.enabled);
      const sessionChanged = sessionId !== state.sessionId;
      if (sessionChanged) {
        changeSession(state.sessionId);
        renderSessions();
        if (!workspace.enabled && historyRail.open) void loadLegacyHistory();
      }
      question = state.question;
      controls = state;
      connected = true;
      canSend = sessionId !== undefined && !question && !state.busy && !state.waitingForTerminal && !state.switching;
      updateUsage(state.usage);
      if (state.notice !== lastNotice) {
        lastNotice = state.notice;
        if (lastNotice) error.textContent = lastNotice;
      }
      const historyChanged = state.history && updateHistory(state.history);
      leaf = state.leaf;
      const liveChanged = updateLive(state.live);
      const progress = state.stopping ? "正在终止任务" : question ? "等待你的答复"
        : state.waitingForTerminal ? "等待终端确认" : state.switching ? "正在切换会话"
        : state.activity ?? (state.busy ? "Pi 正在工作" : "");
      if (activityText.textContent !== progress) activityText.textContent = progress;
      activity.hidden = !progress;
      activityElapsed.hidden = !state.activitySince;
      if (state.activitySince) {
        const seconds = Math.max(0, Math.floor((Date.now() - state.activitySince) / 1000));
        activityElapsed.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
      }
      empty.hidden = rows.length > 0 || !!liveRow || state.busy || !!progress;
      if (sessionChanged) latest();
      else if (historyChanged || liveChanged) followLatest();
    }
  } catch {
    connectionStatus = "连接断开；若会话已切换，请重新运行 /web-chat";
    connected = false;
    canSend = false;
  }
  canAbort = !!controls?.canAbort;
  canSteer = !!controls?.canSteer;
  stopping = !!controls?.stopping;
  workspace.tick();
  updateQuestion(connected ? question : undefined, sessionId);
  updateQuota(connected ? sessionId : undefined);
  if (status.textContent !== (connectionStatus ?? "")) status.textContent = connectionStatus ?? "";
  status.hidden = connected;
  if (sentAt !== undefined && version > sentAt) sentAt = undefined;
  updateControls();
  if (!connected) {
    followUpdates(undefined);
    updateExtensions(undefined, workspace.enabled);
    updateUsage(undefined);
    activity.hidden = true;
  }
  return retry ? 400 : undefined;
}

promptInput.addEventListener("keydown", (event) => {
  // Some browsers report 229 when Enter confirms an IME candidate, even if isComposing is false.
  if (event.isComposing || event.keyCode === 229) return;
  if (!event.repeat && commandMenu.handleKey(event)) {
    event.preventDefault();
    return;
  }
  if (event.key !== "Enter" || event.shiftKey) return;
  event.preventDefault();
  if (!event.repeat) void submitPrompt();
});

composer.addEventListener("submit", (event) => {
  event.preventDefault();
  void submitPrompt();
});

async function submitPrompt() {
  const draft = promptInput.value;
  if (!canSubmit() || !draft.trim()) return;
  if (isRestartCommand()) {
    commandMenu.close();
    confirmRestart();
    return;
  }
  const trimmed = draft.trimStart();
  const literalSlash = trimmed.startsWith("//");
  const steer = canSteer;
  if (!literalSlash && trimmed.startsWith("/")) {
    if (steer) error.textContent = "请等 Pi 空闲后再运行命令；要发送以 / 开头的引导，请用 //。";
    else await submitCommand(draft, draft);
    return;
  }
  const target = sessionId;
  sending.add(target);
  updateControls();
  error.textContent = "";
  try {
    const response = await fetch(endpoint(steer ? "steer" : "prompt", target), {
      method: "POST", headers, body: literalSlash ? trimmed.slice(1) : draft, signal: AbortSignal.timeout(5000),
    });
    if (target !== sessionId) {
      if (response.status === 202 && drafts.get(target) === draft) drafts.delete(target);
      return;
    }
    if (response.status === 202) {
      if (promptInput.value === draft) promptInput.value = "";
      if (steer) {
        const { disposition } = await response.json().catch(() => ({}));
        if (target !== sessionId) return;
        error.textContent = disposition === "queued" ? "引导已排队，Pi 会在当前步骤结束后读取。" : "引导已提交。";
      }
      sentAt = pollVersion;
      latest();
    } else {
      const failure = response.status === 422 ? await response.json().catch(() => undefined) : undefined;
      if (target !== sessionId) return;
      error.textContent = failure?.error || (response.status === 409 ? "会话状态已变化，草稿已保留。"
        : response.status === 413 ? "提问超过 64 KiB，草稿已保留。" : "未能发送，草稿已保留。");
    }
  } catch {
    if (target === sessionId) error.textContent = "无法确认是否发送成功，请先检查会话再重试。";
  } finally {
    sending.delete(target);
    updateControls();
  }
}

newSession.addEventListener("click", () => { void (workspace.enabled ? openWorkspace() : submitCommand("/new")); });

async function openWorkspace(id) {
  if (openingWorkspace) return false;
  openingWorkspace = true;
  updateControls();
  try { return await workspace.open(id); }
  finally { openingWorkspace = false; updateControls(); }
}

async function submitCommand(text, draft) {
  if (!canSend || !canSubmit()) return;
  if (workspace.enabled && text.trim() === "/new") {
    await openWorkspace();
    if (promptInput.value === draft) promptInput.value = "";
    return;
  }
  const target = sessionId;
  sending.add(target);
  updateControls();
  commandMenu.close();
  error.textContent = "正在执行命令…";
  let action;
  try {
    const response = await fetch(endpoint("command", target), { method: "POST", headers, body: text });
    const result = response.headers.get("Content-Type")?.startsWith("application/json") ? await response.json() : {};
    if (response.ok && draft !== undefined) {
      if (target === sessionId && promptInput.value === draft) promptInput.value = "";
      if (target !== sessionId && drafts.get(target) === draft) drafts.delete(target);
    }
    if (response.ok && target === sessionId) sentAt = pollVersion;
    if (target === sessionId) error.textContent = result.message ?? (response.ok ? "" : "未能执行命令，请检查连接。");
    action = result.action;
  } catch {
    if (target === sessionId) error.textContent = "无法确认命令是否成功，请检查连接。";
  } finally {
    sending.delete(target);
    updateControls();
  }
  if (target !== sessionId) return;
  if (action === "sessions") {
    historyRail.open = true;
    sessionSearch.focus();
  }
  if (action === "usage") {
    usageHeading.scrollIntoView({ block: "nearest" });
    usageHeading.focus({ preventScroll: true });
  }
}

function endpoint(action, target) {
  return `/${action}?session=${encodeURIComponent(target)}`;
}

function renderSessions() {
  const filter = sessionSearch.value.trim().toLocaleLowerCase();
  const list = document.createDocumentFragment();
  const inPicker = historyContent.parentElement === picker;
  const visible = sessions.filter((session) => (!workspace.enabled || inPicker || session.state === "history")
    && session.name.toLocaleLowerCase().includes(filter));
  const signature = JSON.stringify([visible, sessionId, switchingHere, inPicker, !!filter, historyLoaded]);
  if (sessionListSignature === signature) return;
  sessionListSignature = signature;
  let group;
  for (const session of visible) {
    const nextGroup = session.state === "history" ? "历史会话" : "活跃会话";
    if (inPicker && group !== nextGroup) {
      const heading = document.createElement("h3");
      heading.className = "session-group";
      heading.textContent = nextGroup;
      list.append(heading);
      group = nextGroup;
    }
    const current = session.id === sessionId;
    const button = document.createElement("button");
    button.className = "session-option";
    button.type = "button";
    button.dataset.session = session.id;
    button.disabled = current || switchingHere;
    const name = document.createElement("span");
    name.textContent = session.name;
    const detail = document.createElement("small");
    const metadata = session.modified
      ? `${date.format(new Date(session.modified))} · ${session.messageCount} 条消息`
      : workspaceStateLabel(session.state);
    detail.textContent = `${metadata}${current ? " · 当前会话" : ""}`;
    button.append(name, detail);
    list.append(button);
  }
  if (!list.childElementCount && historyLoaded) {
    const hint = document.createElement("small");
    hint.textContent = filter ? "没有匹配的会话" : "没有已保存的会话";
    list.append(hint);
  }
  sessionList.replaceChildren(list);
}

async function loadLegacyHistory() {
  listing?.abort();
  const request = new AbortController();
  listing = request;
  sessionFeedback.textContent = "正在读取会话…";
  try {
    const response = await fetch("/sessions", {
      headers, signal: AbortSignal.any([request.signal, AbortSignal.timeout(17_000)]),
    });
    if (!response.ok) throw new Error();
    const result = await response.json();
    if (listing !== request) return;
    listing = undefined;
    sessions = result;
    historyLoaded = true;
    sessionFeedback.textContent = "";
    renderSessions();
  } catch {
    if (listing !== request) return;
    listing = undefined;
    sessionFeedback.textContent = "未能读取历史会话，请折叠后重新展开。";
  }
}
historyRail.addEventListener("toggle", () => {
  if (historyRail.open && !workspace.enabled && connected) void loadLegacyHistory();
});
closeSessions.addEventListener("click", () => picker.close());
picker.addEventListener("close", () => {
  historyRail.append(historyContent);
  sessionSearch.placeholder = "搜索历史会话";
  renderSessions();
});
picker.addEventListener("cancel", (event) => { if (switchingHere) event.preventDefault(); });
sessionSearch.addEventListener("input", renderSessions);
sessionList.addEventListener("click", async (event) => {
  const option = event.target.closest("button[data-session]");
  if (!option || option.disabled || switchingHere) return;
  switchingHere = true;
  closeSessions.disabled = true;
  updateControls();
  renderSessions();
  sessionFeedback.textContent = workspace.enabled ? "正在打开会话…" : "正在切换。如果 Pi 要求确认，请看终端。";
  const requested = option.dataset.session;
  try {
    if (workspace.enabled) {
      if (await openWorkspace(requested)) {
        sessionFeedback.textContent = "";
        if (picker.open) picker.close();
        if (mobile.matches) historyRail.open = false;
      } else sessionFeedback.textContent = error.textContent;
      return;
    }
    const response = await fetch(endpoint("switch", sessionId), { method: "POST", headers, body: requested });
    if (response.status === 204) {
      if (sessionId !== requested) canSend = false;
      sessionFeedback.textContent = "";
      if (mobile.matches) historyRail.open = false;
    } else {
      sessionFeedback.textContent = response.status === 409 ? "Pi 正忙或会话已切换，请稍后再试。"
        : response.status === 404 ? "会话已不存在，请重新打开列表。"
        : response.status === 422 ? "切换已取消，或新会话未加载本插件。" : "无法切换会话。";
    }
  } catch {
    sessionFeedback.textContent = "连接中断，请检查终端中的当前会话。";
  } finally {
    switchingHere = false;
    closeSessions.disabled = false;
    updateControls();
    renderSessions();
  }
});

if (tokenPattern.test(token)) requestPoll();
else status.textContent = "首次访问请在 Pi 中运行 /web-chat，授权此浏览器";
