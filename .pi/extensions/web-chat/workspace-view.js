const stateLabels = { idle: "空闲", running: "生成中", waiting: "待回答", history: "历史" };

export function createWorkspaceView(headers, onSelect, onFeedback, onSessions) {
  const rail = document.querySelector("#workspace-rail");
  const list = document.querySelector("#active-sessions");
  const count = document.querySelector("#workspace-count");
  const feedback = document.querySelector("#workspace-feedback");
  let enabled = false;
  let loading = false;
  let nextRefresh = 0;
  let selected;
  let sessions = [];
  let signature;

  list.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-workspace-session]");
    if (!button) return;
    const id = button.dataset.workspaceSession;
    if (button.dataset.close === "true") void close(id);
    else select(id);
  });

  function select(id) {
    if (selected === id) return;
    selected = id;
    if (matchMedia("(max-width: 700px)").matches) rail.open = false;
    try { sessionStorage.setItem("pi.workspace-session", id ?? ""); } catch { /* Optional tab-local restore. */ }
    render();
    onSelect();
  }

  function render() {
    const active = sessions.filter(({ state }) => state !== "history");
    const next = JSON.stringify([selected, active]);
    if (signature === next) return;
    signature = next;
    const focus = list.contains(document.activeElement) ? document.activeElement.dataset : undefined;
    count.textContent = String(active.length);
    const rows = document.createDocumentFragment();
    for (const session of active) {
      const row = document.createElement("div");
      row.className = "active-session";
      const open = document.createElement("button");
      open.type = "button";
      open.className = "active-session-open";
      open.dataset.workspaceSession = session.id;
      const name = document.createElement("span");
      name.className = "active-session-name";
      name.textContent = session.name;
      open.append(name);
      if (session.id === selected) open.setAttribute("aria-current", "true");
      row.append(open);
      if (session.state === "idle") {
        const stop = document.createElement("button");
        stop.type = "button";
        stop.textContent = "关闭";
        stop.dataset.workspaceSession = session.id;
        stop.dataset.close = "true";
        stop.setAttribute("aria-label", `关闭会话 ${session.name}`);
        row.append(stop);
      }
      rows.append(row);
    }
    if (!active.length) {
      const hint = document.createElement("small");
      hint.textContent = "新建会话，或从历史记录继续。";
      rows.append(hint);
    }
    list.replaceChildren(rows);
    if (focus) {
      const buttons = [...list.querySelectorAll("button")];
      const matching = buttons.filter((button) => button.dataset.workspaceSession === focus.workspaceSession);
      (matching.find((button) => button.dataset.close === focus.close) ?? matching[0] ?? rail.querySelector("summary")).focus({ preventScroll: true });
    }
  }

  async function request(method = "GET", id) {
    const query = id ? `?${new URLSearchParams({ session: id })}` : "";
    const response = await fetch(`/workspace${query}`, { method, headers, signal: AbortSignal.timeout(method === "GET" ? 8000 : 36_000) });
    if (!response.ok) {
      const body = await response.json().catch(() => undefined);
      throw new Error(body?.error || (response.status === 409 ? "等待会话空闲后再关闭。" : "无法操作会话，请重试。"));
    }
    return response.status === 204 ? undefined : response.json();
  }

  async function refresh() {
    const result = await request();
    sessions = result.sessions;
    render();
    onSessions(sessions);
  }

  async function close(id) {
    try {
      await request("DELETE", id);
      if (selected === id) select(undefined);
      await refresh();
      feedback.textContent = "";
    } catch (error) {
      feedback.textContent = error.message;
    }
  }

  return {
    get enabled() { return enabled; },
    get selected() { return selected; },
    enable() {
      if (enabled) return;
      enabled = true;
      rail.hidden = false;
      if (matchMedia("(max-width: 700px)").matches) rail.open = false;
      document.querySelector("#question-switch").hidden = false;
      try { select(sessionStorage.getItem("pi.workspace-session") || undefined); } catch { /* No remembered selection. */ }
      render();
    },
    clear: () => select(undefined),
    tick() {
      if (!enabled || loading || Date.now() < nextRefresh) return;
      loading = true;
      void refresh().catch(() => { onSessions(undefined); }).finally(() => { loading = false; nextRefresh = Date.now() + 1500; });
    },
    async open(id) {
      const existing = id && sessions.find((session) => session.id === id && session.state !== "history");
      if (existing) { select(id); return true; }
      try {
        const { id: opened } = await request("POST", id);
        select(opened);
        nextRefresh = 0;
        onFeedback("");
        return true;
      } catch (error) {
        onFeedback(error.message);
        return false;
      }
    },
  };
}

export function workspaceStateLabel(state) {
  return stateLabels[state];
}
