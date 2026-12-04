export function createWorkspaceView(headers, onSelect, onFeedback, onSessions) {
  let enabled = false;
  let loading = false;
  let nextRefresh = 0;
  let listVersion = 0;
  let selected;
  let sessions = [];

  function showSelection(id) {
    if (selected === id) return;
    selected = id;
    onSelect();
  }

  function select(id) {
    try { sessionStorage.setItem("pi.workspace-session", id ?? ""); } catch { /* Optional tab-local restore. */ }
    showSelection(id);
  }

  async function request(method = "GET", id) {
    const query = id ? `?${new URLSearchParams({ session: id })}` : "";
    const response = await fetch(`/workspace${query}`, { method, headers, signal: AbortSignal.timeout(method === "GET" ? 8000 : 36_000) });
    if (!response.ok) {
      const body = await response.json().catch(() => undefined);
      throw Object.assign(new Error(body?.error || "无法操作会话，请重试。"), { status: response.status });
    }
    return response.json();
  }

  return {
    get enabled() { return enabled; },
    get selected() { return selected; },
    enable() {
      if (enabled) return;
      enabled = true;
      document.querySelector("#question-switch").hidden = false;
      try { select(sessionStorage.getItem("pi.workspace-session") || undefined); } catch { /* No remembered selection. */ }
    },
    async restore(id) {
      // The tab remembers the ID, but a restarted host has no worker for it yet.
      try {
        await request("POST", id);
        listVersion++;
        nextRefresh = 0;
      } catch (error) {
        if (selected !== id) return 0;
        if (error.status === 404) {
          select(undefined);
          return 0;
        }
        if (error.status === 422) {
          // Let the user pick another session without forgetting this one on reload.
          showSelection(undefined);
          onFeedback(error.message);
          return 0;
        }
        return 1000;
      }
      return 0;
    },
    forget(id) {
      listVersion++;
      nextRefresh = 0;
      sessions = sessions.filter((session) => session.id !== id);
      if (selected === id) select(undefined);
      onSessions(sessions);
    },
    tick() {
      if (!enabled || loading || Date.now() < nextRefresh) return;
      loading = true;
      const version = listVersion;
      void request().then((result) => {
        if (version !== listVersion) return;
        sessions = result.sessions;
        onSessions(sessions);
      }).catch(() => { onSessions(undefined); }).finally(() => {
        loading = false;
        nextRefresh = version === listVersion ? Date.now() + 1500 : 0;
      });
    },
    selectFork(id) {
      listVersion++;
      nextRefresh = 0;
      select(id);
    },
    async open(id) {
      const existing = id && sessions.find((session) => session.id === id && session.state !== "history");
      if (existing) { select(id); return true; }
      try {
        const { id: opened } = await request("POST", id);
        listVersion++;
        nextRefresh = 0;
        select(opened);
        onFeedback("");
        return true;
      } catch (error) {
        onFeedback(error.message);
        return false;
      }
    },
  };
}
