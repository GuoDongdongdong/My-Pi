export function createQuestionView(headers) {
  const dialog = document.querySelector("#question-dialog");
  const title = document.querySelector("#question-title");
  const progress = document.querySelector("#question-progress");
  const form = document.querySelector("#question-form");
  const options = document.querySelector("#question-options");
  const legend = options.querySelector("legend");
  const custom = document.querySelector("#question-custom");
  const text = custom.querySelector("textarea");
  const feedback = document.querySelector("#question-feedback");
  const submit = document.querySelector("#submit-question");
  const cancel = document.querySelector("#cancel-question");
  let current;
  let sending = false;
  let settled = false;

  form.addEventListener("change", () => {
    const wantsText = !current?.question.options || form.elements.choice?.value === "other";
    custom.hidden = !current?.question.allowText || !wantsText;
    text.required = !custom.hidden;
    if (!custom.hidden) text.focus();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!current) return;
    const choice = form.elements.choice?.value;
    if (!current.question.options || choice === "other") {
      if (!text.value.trim()) {
        feedback.textContent = "请输入自定义回复。";
        text.focus();
        return;
      }
      void respond({ kind: "text", text: text.value });
    } else if (choice !== undefined && choice !== "") {
      void respond({ kind: "option", index: Number(choice) });
    } else {
      feedback.textContent = "请选择一个答案。";
    }
  });
  cancel.addEventListener("click", () => { void respond({ kind: "cancel" }); });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    void respond({ kind: "cancel" });
  });

  async function respond(answer) {
    if (!current || sending || settled) return;
    const request = current;
    sending = true;
    submit.disabled = cancel.disabled = true;
    feedback.textContent = "正在提交…";
    try {
      const response = await fetch(`/answer-question?session=${encodeURIComponent(request.session)}`, {
        method: "POST", headers, body: JSON.stringify({ id: request.question.id, ...answer }),
        signal: AbortSignal.timeout(5000),
      });
      if (current !== request) return;
      if (response.ok || response.status === 409) {
        settled = true;
        feedback.textContent = response.ok ? "已提交，等待 Pi 继续。" : "此问题已结束。";
      } else {
        feedback.textContent = "无法提交此答案，请检查选项或文字后重试。";
      }
    } catch {
      if (current === request) feedback.textContent = "连接中断，可重试或在 Pi 终端回答。";
    } finally {
      if (current === request) {
        sending = false;
        submit.disabled = cancel.disabled = settled;
      }
    }
  }

  function addChoice(label, value) {
    const row = document.createElement("label");
    row.className = "answer-option";
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "choice";
    radio.value = value;
    radio.required = true;
    row.append(radio, document.createTextNode(label));
    options.append(row);
  }

  return (question, session) => {
    if (current?.question.id === question?.id && current?.session === session && dialog.open) return;
    if (!question) {
      current = undefined;
      if (dialog.open) dialog.close();
      return;
    }
    current = { question, session };
    sending = settled = false;
    submit.disabled = cancel.disabled = false;
    title.textContent = question.question;
    progress.textContent = question.total > 1 ? `第 ${question.position} 题，共 ${question.total} 题` : "Pi 正在等待你的答复";
    options.replaceChildren(legend);
    options.hidden = !question.options;
    question.options?.forEach((choice, index) => addChoice(choice, String(index)));
    if (question.options && question.allowText) addChoice("自定义回复", "other");
    custom.hidden = !!question.options;
    text.required = !custom.hidden;
    text.value = question.prefill ?? "";
    feedback.textContent = "";
    if (!dialog.open) dialog.showModal();
    title.focus();
  };
}
