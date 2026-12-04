export function createShareView(headers) {
  const dialog = document.querySelector("#share-dialog");
  const confirm = document.querySelector("#confirm-share");
  const cancel = document.querySelector("#cancel-share");
  const feedback = document.querySelector("#share-feedback");
  const result = document.querySelector("#share-result");
  const url = document.querySelector("#share-url");
  const openLink = document.querySelector("#open-share-link");
  const openGist = document.querySelector("#open-share-gist");
  let target;
  let uploading = false;

  cancel.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", (event) => { if (uploading) event.preventDefault(); });
  document.querySelector("#copy-share-link").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(url.value);
      feedback.textContent = "已复制分享链接。";
    } catch {
      url.select();
      feedback.textContent = "请手动复制已选中的链接。";
    }
  });

  dialog.querySelector("form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (uploading || confirm.disabled || confirm.hidden) return;
    uploading = cancel.disabled = confirm.disabled = true;
    feedback.textContent = "正在上传当前会话分支…";
    try {
      const { session, leaf } = target;
      const response = await fetch(`/share?${new URLSearchParams({ session })}`, {
        method: "POST", headers, body: leaf, signal: AbortSignal.timeout(90_000),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.kind !== "shared") {
        feedback.textContent = data.message ?? "无法确认分享结果，请先检查分享服务。";
        return;
      }
      const link = new URL(data.url);
      if (link.protocol !== "https:" || link.username || link.password) throw new Error("Invalid share URL");
      url.value = openLink.href = link.href;
      const gist = URL.canParse(data.gistUrl) ? new URL(data.gistUrl) : undefined;
      if (gist?.origin === "https://gist.github.com" && !gist.username && !gist.password && gist.href !== link.href) {
        openGist.href = gist.href;
        openGist.hidden = false;
      }
      result.hidden = false;
      feedback.textContent = openGist.hidden ? "分享链接已生成。" : "分享链接已生成。预览打不开时，可以直接打开原始 Gist。";
      url.focus({ preventScroll: true });
      url.select();
    } catch {
      feedback.textContent = "无法确认分享是否成功。请先检查分享服务，再决定是否重试。";
    } finally {
      uploading = cancel.disabled = false;
      // Require a fresh confirmation to retry; an interrupted request may already have uploaded.
      confirm.hidden = true;
      cancel.textContent = "关闭";
    }
  });

  return (session, leaf) => {
    if (dialog.open) return;
    target = { session, leaf };
    feedback.textContent = "";
    url.value = "";
    openLink.removeAttribute("href");
    openGist.removeAttribute("href");
    openGist.hidden = true;
    result.hidden = true;
    confirm.hidden = confirm.disabled = false;
    cancel.textContent = "取消";
    dialog.showModal();
  };
}
