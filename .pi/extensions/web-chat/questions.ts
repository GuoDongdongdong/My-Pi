import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export type QuestionResponse = { kind: "option"; index: number } | { kind: "text"; text: string } | { kind: "cancel" };

export type WebQuestion = {
	id: string;
	question: string;
	position: number;
	total: number;
	options?: readonly string[];
	allowText: boolean;
	prefill?: string;
};

export type QuestionNotice = {
	question: WebQuestion;
	signal: AbortSignal;
	respond: (answer: QuestionResponse) => void;
};

export function createQuestionBridge(pi: ExtensionAPI) {
	let pending: QuestionNotice | undefined;

	pi.events.on("ask-user-question:prompt", (data) => {
		// Private in-process event emitted by the ask-user-question extension.
		const notice = data as QuestionNotice;
		if (notice.signal.aborted) return;
		pending = notice;
		notice.signal.addEventListener("abort", () => {
			if (pending === notice) pending = undefined;
		}, { once: true });
	});

	return {
		getQuestion: () => pending?.question,
		respond(body: string): 204 | 400 | 409 {
			if (!pending) return 409;
			const answer = parseQuestionResponse(body, pending.question);
			if (typeof answer === "number") return answer;
			const notice = pending;
			pending = undefined;
			notice.respond(answer);
			return 204;
		},
	};
}

export function parseQuestionResponse(body: string, question: WebQuestion): QuestionResponse | 400 | 409 {
	let input: unknown;
	try {
		input = JSON.parse(body);
	} catch {
		return 400;
	}
	// A browser can only answer the pending question using its declared input modes.
	if (input === null || typeof input !== "object" || !("id" in input) || !("kind" in input)) return 400;
	if (input.id !== question.id) return 409;
	if (input.kind === "cancel") return { kind: "cancel" };
	if (input.kind === "option" && "index" in input && typeof input.index === "number" &&
		Number.isInteger(input.index) && input.index >= 0 && input.index < (question.options?.length ?? 0)) {
		return { kind: "option", index: input.index };
	}
	if (input.kind === "text" && "text" in input && typeof input.text === "string" && question.allowText && input.text.trim()) {
		return { kind: "text", text: input.text.trim() };
	}
	return 400;
}
