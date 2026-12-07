import { trackBrowserPage } from "./browser-presence.js";
import { createForkView } from "./fork-view.js";
import { createTreeView } from "./tree-view.js";
import { createCommandMenu } from "./command-menu.js";
import { createCompletionSound } from "./completion-sound.js";
import { createDeleteView } from "./delete-view.js";
import { createExtensionsView } from "./extensions-view.js";
import { createLiveUpdates } from "./live-updates.js";
import { readLocalAccessToken } from "./local-access.js";
import { renderMarkdown } from "./markdown-view.js";
import { createModelPicker } from "./model-picker.js";
import { createPromptHistory } from "./prompt-history.js";
import { createQuestionView } from "./question-view.js";
import { createQuotaView } from "./quota-view.js";
import { createRestartView } from "./restart-view.js";
import { createShareView } from "./share-view.js";
import { createWorkspaceView } from "./workspace-view.js";

const status = document.querySelector("#status");
const messages = document.querySelector("#messages");
const messageCopyActions = document.querySelector("#message-copy-actions");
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
const sessionRail = document.querySelector("#session-rail");
const sessionContent = document.querySelector("#session-content");
const sessionCount = document.querySelector("#session-count");
const closeSessions = document.querySelector("#close-sessions");
const picker = document.querySelector("#session-picker");
const sessionSearch = document.querySelector("#session-search");
const sessionFeedback = document.querySelector("#session-feedback");
const sessionList = document.querySelector("#sessions");
const tokenCount = new Intl.NumberFormat("zh-CN", { notation: "compact", maximumFractionDigits: 1 });
const thinkingLevel = { off: "关", minimal: "极低", low: "低", medium: "中", high: "高", xhigh: "极高", max: "最高" };
const DEFAULT_EDITOR_KEYBINDINGS = { thinkingLower: "ArrowLeft", thinkingHigher: "ArrowRight" };
const DEFAULT_APP_KEYBINDINGS = { jumpBack: "ArrowLeft", jumpForward: "ArrowRight" };
const cost = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 4 });
const date = new Intl.DateTimeFormat(undefined, { dateStyle: "short", timeStyle: "short" });
const mobile = matchMedia("(max-width: 700px)");
const tokenPattern = /^[a-f0-9]{64}$/;
const storageKey = "pi.web-chat-token";
const favoriteKey = "pi.web-chat.favorites:";
const favoriteIcon = document.querySelector("#favorite-star").content.firstElementChild;
const linkToken = location.hash.slice(1);
let rememberToken = tokenPattern.test(linkToken);
let token = rememberToken ? linkToken : await readLocalAccessToken();
if (!token) {
  try { token = localStorage.getItem(storageKey) ?? ""; } catch { /* Browser storage may be disabled. */ }
}
const headers = { Authorization: `Bearer ${token}` };
const updateQuestion = createQuestionView(headers);
const confirmRestart = createRestartView(headers);
const confirmShare = createShareView(headers);
const shareButton = document.querySelector("#share-session");
const modelPicker = createModelPicker(headers, requestPoll);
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
const promptHistory = createPromptHistory(promptInput, () => rows
  .filter(({ message }) => message.role === "user")
  .map(({ message }) => message.blocks.filter(({ type }) => type === "text").map(({ text }) => text).join("\n"))
  .filter((text) => text.trim()));
const drafts = new Map();
const sessionFavorites = new Map();
const jumpHistory = { entries: [null], cursor: 0 }; // null is the moving end of the conversation.
let favorites = new Set();
let sessionId;
let sessionName;
let leaf;
let liveRow;
let liveText;
let liveRound;
let compactionRow;
let selected;
let follow = true;
let canSend = false;
let canSteer = false;
let canAbort = false;
let stopping = false;
const sending = new Set();
const changingThinking = new Set();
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
let terminalSession;
let loadingDeletePreview;
const seenCompletions = new Map();
const playCompletion = createCompletionSound();
const workspace = createWorkspaceView(headers, () => {
  forkView.close();
  treeView.close();
  modelPicker.close();
  if (workspace.selected && mobile.matches) sessionRail.open = false;
  canSend = canSteer = canAbort = stopping = false;
  updateQuestion(undefined, sessionId);
  updateExtensions(undefined, workspace.enabled);
  activity.hidden = true;
  followUpdates(workspace.selected);
  renderSessions();
  requestPoll();
  updateControls();
}, (message) => { error.textContent = message; }, (items) => {
  if (!connected || listing) return;
  if (items) {
    for (const item of items) playCompletion(item);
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
const treeView = createTreeView(headers, endpoint,
  (id) => sessionId === id && (!workspace.enabled || workspace.selected === id), (draft) => {
    if (draft !== undefined) {
      promptHistory.reset();
      promptInput.value = draft;
      promptInput.focus({ preventScroll: true });
    }
    requestPoll();
  });
const forkView = createForkView(headers, endpoint,
  (id) => sessionId === id && (!workspace.enabled || workspace.selected === id), (source, { id, draft }) => {
    if (workspace.enabled && workspace.selected !== source) return;
    if (!workspace.enabled && sessionId !== source && sessionId !== id && sessionId !== undefined) return;
    if (sessionId === id) {
      if (!promptInput.value) promptInput.value = draft;
    } else {
      drafts.set(id, draft);
    }
    if (workspace.enabled) workspace.selectFork(id);
    canSend = false;
    updateControls();
    requestPoll();
  });
const confirmDelete = createDeleteView(headers, (target) => target.fromList || (canDelete() && target.id === sessionId && target.leaf === leaf),
  (id) => {
    if (sessionId === id) {
      changeSession(undefined);
      canSend = false;
      updateControls();
    }
    drafts.delete(id);
    seenCompletions.delete(id);
    if (workspace.enabled) workspace.forget(id);
    else {
      sessions = sessions.filter((session) => session.id !== id);
      if (terminalSession?.id === id) terminalSession = undefined;
      renderSessions();
    }
    sessionFeedback.textContent = "";
    requestPoll();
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
  picker.append(sessionContent);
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

index.open = sessionRail.open = !mobile.matches;
mobile.addEventListener("change", ({ matches }) => { index.open = sessionRail.open = !matches; });
document.addEventListener("visibilitychange", () => { if (!document.hidden && connected) requestPoll(); });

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
  if (message.role === "user") row.append(favoriteButton(message.id));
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
  if ((message.role === "user" || message.role === "assistant") && message.blocks.some((block) => block.type === "text" && block.text)) {
    const actions = messageCopyActions.content.firstElementChild.cloneNode(true);
    const button = actions.querySelector("button");
    const feedback = actions.querySelector("[role=status]");
    button.title = message.role === "user" ? "复制提问" : "复制回复";
    button.setAttribute("aria-label", button.title);
    let resetFeedback;
    button.addEventListener("click", async () => {
      const text = row === liveRow ? liveText : message.blocks.filter((block) => block.type === "text").map((block) => block.text).join("\n");
      try {
        await navigator.clipboard.writeText(text);
        feedback.textContent = "已复制";
      } catch {
        feedback.textContent = "复制失败，请手动选择正文复制";
      }
      clearTimeout(resetFeedback);
      resetFeedback = setTimeout(() => { feedback.textContent = ""; }, 2500);
    });
    row.append(actions);
  }
  return row;
}

function loadFavorites(id) {
  if (sessionFavorites.has(id)) return sessionFavorites.get(id);
  let saved;
  try { saved = JSON.parse(localStorage.getItem(favoriteKey + id) ?? "[]"); } catch { /* Storage is optional. */ }
  const entries = new Set(Array.isArray(saved) ? saved.filter((value) => typeof value === "string") : []);
  if (id !== undefined) sessionFavorites.set(id, entries);
  return entries;
}

function favoriteButton(id) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "message-favorite";
  button.setAttribute("aria-label", "收藏此提问");
  button.append(favoriteIcon.cloneNode(true));
  const render = () => {
    const active = favorites.has(id);
    button.setAttribute("aria-pressed", String(active));
    button.title = active ? "取消收藏" : "收藏提问";
  };
  render();
  button.addEventListener("click", () => {
    if (sessionId === undefined) return;
    if (!favorites.delete(id)) favorites.add(id);
    try {
      const key = favoriteKey + sessionId;
      if (favorites.size) localStorage.setItem(key, JSON.stringify([...favorites]));
      else localStorage.removeItem(key);
    } catch { /* Keep the in-memory favorites if browser storage is blocked. */ }
    render();
    updateIndex();
  });
  return button;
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
    row.insertBefore(footer, row.querySelector(".message-actions"));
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
    messages.insertBefore(node, compactionRow ?? liveRow ?? null);
  }
  if (selected && !selected.node.isConnected) selected = undefined;
  if (indexChanged) updateIndex();
  return true;
}

function updateIndex() {
  const filter = search.value.toLocaleLowerCase().trim();
  const scrollTop = questions.scrollTop;
  const wasAtLatest = questions.scrollHeight - scrollTop - questions.clientHeight <= 4;
  const items = document.createDocumentFragment();
  let matched = 0;
  const total = rows.at(-1)?.round ?? 0;
  for (const row of rows) {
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
    if (favorites.has(row.message.id)) {
      button.append(favoriteIcon.cloneNode(true));
      button.setAttribute("aria-label", `第 ${row.round} 轮，已收藏：${preview}`);
    }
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
  questions.scrollTop = !filter && wasAtLatest ? questions.scrollHeight : scrollTop;
}

index.addEventListener("toggle", () => {
  if (index.open && !search.value.trim()) questions.scrollTop = questions.scrollHeight;
});
function findJumpRow(id) {
  return rows.find(({ message }) => message.role === "user" && message.id === id);
}

function activeJumpSession() {
  return !workspace.enabled || workspace.selected === sessionId ? sessionId : undefined;
}

function recordJump(id) {
  if (activeJumpSession() === undefined || jumpHistory.entries[jumpHistory.cursor] === id) return;
  jumpHistory.entries.splice(jumpHistory.cursor + 1, Infinity, id);
  jumpHistory.cursor++;
}

function selectJumpRow(row) {
  selected?.node.classList.remove("selected");
  questions.querySelector("[aria-current]")?.removeAttribute("aria-current");
  selected = row;
  if (!row) return;
  questions.querySelector(`[data-message="${CSS.escape(row.message.id)}"]`)?.setAttribute("aria-current", "true");
  row.node.classList.add("selected");
  if (mobile.matches) {
    index.open = false;
    sessionRail.open = false;
  }
  row.node.tabIndex = -1;
  row.node.focus({ preventScroll: true });
  row.node.scrollIntoView({ block: "start" });
  follow = false;
}

questions.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-message]");
  if (!button || activeJumpSession() === undefined) return;
  const row = findJumpRow(button.dataset.message);
  if (!row) return;
  recordJump(row.message.id);
  selectJumpRow(row);
});
search.addEventListener("input", () => {
  updateIndex();
  questions.scrollTop = search.value.trim() ? 0 : questions.scrollHeight;
});
updateIndex();

function latest() {
  follow = true;
  window.scrollBy(0, conversation.getBoundingClientRect().bottom - window.innerHeight);
}

function followLatest() {
  if (follow && !(document.activeElement === promptInput && promptInput.value)) latest();
}

const latestButton = document.querySelector("#latest");
latestButton.addEventListener("click", () => {
  recordJump(null);
  selectJumpRow(undefined);
  latest();
});
window.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || event.isComposing || !event.metaKey || event.ctrlKey || event.altKey || event.shiftKey
    || document.querySelector("dialog[open]")) return;
  if (document.activeElement?.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])")) return;
  const { jumpBack, jumpForward } = DEFAULT_APP_KEYBINDINGS;
  const step = event.key === jumpBack ? -1 : event.key === jumpForward ? 1 : 0;
  if (!step || activeJumpSession() === undefined || jumpHistory.entries.length <= 1) return;
  event.preventDefault();
  for (let cursor = jumpHistory.cursor + step; cursor >= 0 && cursor < jumpHistory.entries.length; cursor += step) {
    const id = jumpHistory.entries[cursor];
    const row = id === null ? undefined : findJumpRow(id);
    if (id !== null && !row) continue; // A branch change can hide a previously visited question.
    jumpHistory.cursor = cursor;
    selectJumpRow(row);
    if (!row) {
      latestButton.focus({ preventScroll: true });
      latest();
    }
    break;
  }
});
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
  forkView.close();
  treeView.close();
  modelPicker.close();
  if (sessionId !== undefined) {
    drafts.set(sessionId, promptHistory.draft());
    updateHistory([]);
    updateLive(undefined);
    updateCompaction(undefined);
    search.value = "";
    updateIndex();
    error.textContent = "";
    follow = true;
  }
  sessionId = next;
  jumpHistory.entries.length = 1;
  jumpHistory.cursor = 0;
  favorites = loadFavorites(next);
  leaf = undefined;
  sentAt = undefined;
  lastNotice = undefined;
  promptHistory.reset();
  promptInput.value = drafts.get(next) ?? "";
  commandMenu.reset();
}

function updateCompaction(status) {
  if (!status) {
    if (!compactionRow) return false;
    compactionRow.remove();
    compactionRow = undefined;
    return true;
  }
  const text = status.kind === "running" ? "正在压缩上下文…" : status.message;
  if (!compactionRow) {
    compactionRow = messageRow({ id: "compaction-status", role: "note", label: "/compact", blocks: [{ type: "text", text }] });
    compactionRow.setAttribute("role", "status");
    messages.insertBefore(compactionRow, liveRow ?? null);
  } else {
    const block = compactionRow.lastElementChild;
    if (block.textContent === text) return false;
    block.textContent = text;
  }
  return true;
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
    if (text !== liveText) renderMarkdown(liveRow.querySelector(".block"), text);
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
  shareButton.disabled = !canSend || !canSubmit() || !leaf || rows.length === 0;
  renderSessions();
}

function openShare() {
  if (shareButton.disabled) {
    error.textContent = "有可分享的对话且当前会话空闲时才能分享。";
    return false;
  }
  commandMenu.close();
  confirmShare(sessionId, leaf);
  return true;
}

shareButton.addEventListener("click", openShare);

function canDelete() {
  return canSend && canSubmit() && sessionId !== undefined && leaf !== undefined;
}

function openDelete() {
  if (!canDelete()) {
    error.textContent = "请等当前会话空闲后再删除。";
    return false;
  }
  commandMenu.close();
  confirmDelete({ id: sessionId, leaf, name: sessionName });
  return true;
}

async function openRowDelete(id) {
  if (!workspace.enabled) {
    if (id === sessionId) openDelete();
    return;
  }
  if (loadingDeletePreview) return;
  loadingDeletePreview = id;
  try {
    const response = await fetch(endpoint("session", id), { headers, signal: AbortSignal.timeout(8000) });
    const data = await response.json();
    if (response.ok) confirmDelete({ id, leaf: data.leaf, name: data.name, fromList: true });
    else sessionFeedback.textContent = data.error || "无法确认会话状态。";
  } catch {
    sessionFeedback.textContent = "无法确认会话状态，请稍后重试。";
  } finally {
    loadingDeletePreview = undefined;
  }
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
    if (workspace.enabled && requested && response.status === 404) {
      return await workspace.restore(requested);
    }
    if (response.status === 403 || response.status === 503 || response.status === 409) {
      retry = response.status !== 403;
      connectionStatus = retry ? "正在切换会话" : "无法连接本机工作台，请重新打开工作台地址";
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
        if (!workspace.enabled && sessionRail.open) void loadLegacyHistory();
      }
      sessionName = state.name;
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
      const compactionChanged = updateCompaction(state.compaction);
      playCompletion(state);
      if (workspace.enabled) {
        if (!document.hidden && !state.busy && state.completionId && seenCompletions.get(sessionId) !== state.completionId) {
          seenCompletions.set(sessionId, state.completionId);
          renderSessions();
        }
      } else {
        const activityState = question ? "waiting" : state.busy ? "running" : "idle";
        if (sessionChanged || terminalSession?.state !== activityState || terminalSession?.name !== state.name || terminalSession?.modified !== state.modified) {
          terminalSession = { id: sessionId, name: state.name, state: activityState, modified: state.modified };
          renderSessions();
        }
      }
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
      empty.hidden = rows.length > 0 || !!liveRow || !!compactionRow || state.busy || !!progress;
      if (sessionChanged) latest();
      else if (historyChanged || liveChanged || compactionChanged) followLatest();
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
  if (promptHistory.handleKey(event)) {
    event.preventDefault();
    commandMenu.close();
    return;
  }
  const { thinkingLower, thinkingHigher } = DEFAULT_EDITOR_KEYBINDINGS;
  if (!promptInput.value && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
      && (event.key === thinkingLower || event.key === thinkingHigher)) {
    if (canSend && canSubmit()) {
      event.preventDefault();
      if (!event.repeat) void changeThinking(event.key === thinkingLower ? "prev" : "next");
    }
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
  if (draft.trim() === "/hotkeys") {
    commandMenu.close();
    promptHistory.reset();
    promptInput.value = "";
    error.textContent = "";
    document.querySelector("#hotkeys-dialog").showModal();
    return;
  }
  if (draft.trim() === "/quit") {
    window.close();
    // A browser can refuse to close a tab it did not open by script.
    setTimeout(() => { if (!window.closed) location.replace("about:blank"); }, 0);
    return;
  }
  if (/^\/delete(?:\s|$)/.test(draft.trim())) {
    if (draft.trim() !== "/delete") error.textContent = "用法：/delete，只删除当前会话。";
    else if (openDelete()) promptInput.value = "";
    return;
  }
  const branchCommand = /^\/(tree|fork)(?:\s|$)/.exec(draft.trim())?.[1];
  if (branchCommand) {
    if (draft.trim() !== `/${branchCommand}`) error.textContent = `用法：/${branchCommand}`;
    else if (!connected || !sessionId || (workspace.enabled && workspace.selected !== sessionId)) {
      error.textContent = "请先打开一场会话。";
    } else {
      commandMenu.close();
      promptHistory.reset();
      promptInput.value = "";
      error.textContent = "";
      await (branchCommand === "fork" ? forkView : treeView).open(sessionId);
    }
    return;
  }
  if (draft.trim() === "/share") {
    if (openShare()) promptInput.value = "";
    return;
  }
  if (!draft.trim()) return;
  if (isRestartCommand()) {
    commandMenu.close();
    confirmRestart();
    return;
  }
  const trimmed = draft.trimStart();
  const literalSlash = trimmed.startsWith("//");
  const steer = canSteer;
  if (!literalSlash && trimmed.startsWith("/")) {
    await submitCommand(draft, draft);
    return;
  }
  if (!canSubmit()) return;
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
      if (promptInput.value === draft) {
        promptHistory.reset();
        promptInput.value = "";
      }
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

async function changeThinking(direction) {
  const target = sessionId;
  if (changingThinking.has(target)) return;
  changingThinking.add(target);
  try {
    const response = await fetch(endpoint("command", target), {
      method: "POST", headers, body: `/thinking ${direction}`, signal: AbortSignal.timeout(5000),
    });
    if (target !== sessionId || (workspace.enabled && workspace.selected !== target)) return;
    if (response.ok) requestPoll();
    else if (response.status !== 409) error.textContent = "未能调整思考等级。";
  } catch {
    if (target === sessionId && (!workspace.enabled || workspace.selected === target)) {
      error.textContent = "无法确认思考等级是否已调整。";
    }
  } finally {
    changingThinking.delete(target);
  }
}

async function submitCommand(text, draft) {
  if (!connected || switchingHere || sending.has(sessionId) || (workspace.enabled && workspace.selected !== sessionId)) return;
  if (workspace.enabled && text.trim() === "/new") {
    if (await openWorkspace() && promptInput.value === draft) promptInput.value = "";
    return;
  }
  const target = sessionId;
  if (target === undefined) return;
  sending.add(target);
  updateControls();
  commandMenu.close();
  error.textContent = "正在执行命令…";
  let result;
  try {
    const response = await fetch(endpoint("command", target), { method: "POST", headers, body: text });
    const data = response.headers.get("Content-Type")?.startsWith("application/json") ? await response.json() : {};
    if (response.ok) result = data;
    if (response.ok && draft !== undefined) {
      if (target === sessionId && promptInput.value === draft) {
        promptHistory.reset();
        promptInput.value = "";
      }
      if (target !== sessionId && drafts.get(target) === draft) drafts.delete(target);
    }
    if (response.ok && target === sessionId && data.action !== "models") {
      sentAt = pollVersion;
      requestPoll();
    }
    if (target === sessionId) error.textContent = data.message ?? (response.ok ? "" : "未能执行命令，请检查连接。");
  } catch {
    if (target === sessionId) error.textContent = "无法确认命令是否成功，请检查连接。";
  } finally {
    sending.delete(target);
    updateControls();
  }
  if (target !== sessionId || (workspace.enabled && workspace.selected !== target)) return;
  if (result?.action === "models") modelPicker.open(target, result);
  if (result?.action === "sessions") {
    sessionRail.open = true;
    sessionSearch.focus();
  }
  if (result?.action === "usage") {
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
  const currentId = workspace.enabled ? workspace.selected : sessionId;
  let items = sessions;
  if (!workspace.enabled && terminalSession) {
    items = sessions.some(({ id }) => id === terminalSession.id)
      ? sessions.map((item) => item.id === terminalSession.id
        ? { ...item, state: terminalSession.state, modified: terminalSession.modified ?? item.modified } : item)
      : [...sessions, terminalSession];
    items.sort((a, b) => (b.modified ?? "").localeCompare(a.modified ?? ""));
  }
  const visible = items.filter(({ name }) => name.toLocaleLowerCase().includes(filter)).map((item) => ({
    ...item, badge: item.state === "waiting" || item.state === "running" ? item.state
      : item.completionId && item.completionId !== seenCompletions.get(item.id) ? "finished" : undefined,
  }));
  const currentDeletable = canDelete();
  const listDeletable = connected && workspace.enabled && !switchingHere;
  const signature = JSON.stringify([visible, items.length, currentId, switchingHere, currentDeletable,
    listDeletable, !!filter, historyLoaded]);
  if (sessionListSignature === signature) return;
  sessionListSignature = signature;
  sessionCount.textContent = String(items.length);
  const focused = sessionList.contains(document.activeElement) ? document.activeElement : undefined;
  let restoreFocus;
  for (const session of visible) {
    const row = document.createElement("div");
    row.className = "session-row";
    const button = document.createElement("button");
    button.className = "session-option";
    button.type = "button";
    button.dataset.session = session.id;
    button.disabled = switchingHere;
    if (session.id === currentId) button.setAttribute("aria-current", "true");
    const summary = document.createElement("span");
    summary.className = "session-summary";
    const name = document.createElement("span");
    name.className = "session-name";
    name.textContent = name.title = session.name;
    if (session.badge === "running") {
      const title = document.createElement("span");
      title.className = "session-title";
      const indicator = document.createElement("span");
      indicator.className = "session-working";
      const description = document.createElement("span");
      description.className = "sr-only";
      description.textContent = "工作中";
      title.append(name, indicator, description);
      summary.append(title);
    } else summary.append(name);
    if (session.modified) {
      const detail = document.createElement("small");
      detail.className = "session-meta";
      detail.append(date.format(new Date(session.modified)));
      if (session.messageCount !== undefined) detail.append(` · ${session.messageCount} 条消息`);
      summary.append(detail);
    }
    button.append(summary);
    if (session.badge && session.badge !== "running") {
      const badge = document.createElement("span");
      badge.className = "session-badge";
      badge.dataset.state = session.badge;
      badge.textContent = session.badge === "waiting" ? "待回答" : "已结束";
      button.append(badge);
    }
    const remove = document.querySelector("#session-delete-button").content.firstElementChild.cloneNode(true);
    remove.dataset.deleteSession = session.id;
    remove.setAttribute("aria-label", `删除会话：${session.name}`);
    const busy = session.badge === "running" || session.badge === "waiting";
    const selected = session.id === currentId;
    remove.disabled = busy || (selected ? !currentDeletable : !listDeletable);
    remove.title = busy ? "会话空闲后可删除" : !workspace.enabled && !selected ? "终端联动模式只能删除当前会话" : "删除会话";
    if (focused?.dataset.session === session.id) restoreFocus = button;
    if (focused?.dataset.deleteSession === session.id) restoreFocus = remove.disabled ? button : remove;
    row.append(button, remove);
    list.append(row);
  }
  if (!list.childElementCount && historyLoaded) {
    const hint = document.createElement("small");
    hint.textContent = filter ? "没有匹配的会话" : "暂无会话，点击＋新建。";
    list.append(hint);
  }
  sessionList.replaceChildren(list);
  if (focused && !switchingHere) (restoreFocus ?? sessionSearch).focus({ preventScroll: true });
}

async function loadLegacyHistory() {
  listing?.abort();
  const request = new AbortController();
  listing = request;
  sessionFeedback.textContent = "";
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
sessionRail.addEventListener("toggle", () => {
  if (sessionRail.open && !workspace.enabled && connected) void loadLegacyHistory();
});
closeSessions.addEventListener("click", () => picker.close());
picker.addEventListener("close", () => sessionRail.append(sessionContent));
picker.addEventListener("cancel", (event) => { if (switchingHere) event.preventDefault(); });
sessionSearch.addEventListener("input", renderSessions);
sessionList.addEventListener("click", async (event) => {
  const remove = event.target.closest("button[data-delete-session]");
  if (remove) {
    if (!remove.disabled) await openRowDelete(remove.dataset.deleteSession);
    return;
  }
  const option = event.target.closest("button[data-session]");
  if (!option || option.disabled || switchingHere) return;
  const requested = option.dataset.session;
  if (requested === (workspace.enabled ? workspace.selected : sessionId)) return;
  switchingHere = true;
  closeSessions.disabled = true;
  updateControls();
  renderSessions();
  sessionFeedback.textContent = "";
  try {
    if (workspace.enabled) {
      if (await openWorkspace(requested)) {
        sessionFeedback.textContent = "";
        if (picker.open) picker.close();
        if (mobile.matches) sessionRail.open = false;
      } else sessionFeedback.textContent = error.textContent;
      return;
    }
    const response = await fetch(endpoint("switch", sessionId), { method: "POST", headers, body: requested });
    if (response.status === 204) {
      if (sessionId !== requested) canSend = false;
      sessionFeedback.textContent = "";
      if (mobile.matches) sessionRail.open = false;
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

if (tokenPattern.test(token)) {
  trackBrowserPage(token);
  requestPoll();
} else status.textContent = "无法连接本机工作台，请确认服务正在运行并刷新页面";
