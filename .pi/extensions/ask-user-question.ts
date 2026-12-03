import { randomUUID } from "node:crypto";
import { type ExtensionAPI, type ExtensionToolContext, truncateHead } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import type { QuestionNotice, QuestionResponse, WebQuestion } from "./web-chat/questions.ts";

const parameters = Type.Object({
	questions: Type.Array(
		Type.Object({
			question: Type.String({ minLength: 1, maxLength: 300, description: "Question in the user's language" }),
			options: Type.Optional(
				Type.Array(Type.String({ minLength: 1, maxLength: 80 }), {
					minItems: 1,
					maxItems: 6,
					description: "Short single-choice options. Omit for a free-text question.",
				}),
			),
			allowOther: Type.Optional(Type.Boolean({ default: true, description: "Offer a custom answer alongside options (default true)" })),
		}),
		{ minItems: 1, maxItems: 4, description: "Questions to ask in order" },
	),
});

interface Answer {
	question: string;
	answer: string;
	source: "option" | "text";
	truncated?: true;
}

type QuestionResult =
	| { status: "answered"; answers: Answer[] }
	| { status: "cancelled"; answers: Answer[]; unanswered: string[] }
	| { status: "unavailable"; unanswered: string[] };

function result(details: QuestionResult) {
	return { content: [{ type: "text" as const, text: JSON.stringify(details, null, 2) }], details };
}

export default function askUserQuestion(pi: ExtensionAPI) {
	pi.registerTool({
		name: "ask_user_question",
		label: "Ask User Question",
		description:
			"Pause to ask the user up to four questions, with single-choice options or free text. Free-text answers are limited to 4 KiB or 50 lines in the result.",
		promptSnippet: "Ask the user for a decision or clarification and wait for their answer",
		promptGuidelines: [
			"Use ask_user_question when a missing requirement or meaningful choice needs the user's input. Call it before doing work that depends on the answer, not in the same batch.",
			"If ask_user_question is cancelled, do not assume answers to unanswered questions or immediately reopen the dialog. If unavailable, ask in chat instead.",
		],
		exposure: "model-only",
		executionMode: "sequential",
		parameters,
		async execute(_id, { questions }, signal, _onUpdate, ctx) {
			if (!ctx.hasUI) {
				return result({ status: "unavailable", unanswered: questions.map(({ question }) => question) });
			}

			const answers: Answer[] = [];
			for (const [index, { question, options, allowOther = true }] of questions.entries()) {
				if (signal?.aborted) break;
				const reply = await ask(pi, ctx, signal, {
					id: randomUUID(), question, position: index + 1, total: questions.length, options,
					allowText: !options || allowOther,
				});
				if (signal?.aborted || reply.kind === "cancel") break;
				if (reply.kind === "option") {
					const option = options?.[reply.index];
					if (option === undefined) throw new Error("Unknown option returned by the UI");
					answers.push({ question, answer: option, source: "option" });
					continue;
				}
				const { content, truncated } = truncateHead(reply.text, { maxBytes: 4096, maxLines: 50 });
				answers.push({ question, answer: content, source: "text", ...(truncated ? { truncated: true } : {}) });
			}

			if (answers.length === questions.length) return result({ status: "answered", answers });
			return result({
				status: "cancelled",
				answers,
				unanswered: questions.slice(answers.length).map(({ question }) => question),
			});
		},
	});
}

async function ask(pi: ExtensionAPI, ctx: ExtensionToolContext, signal: AbortSignal | undefined, question: WebQuestion) {
	const controller = new AbortController();
	const promptSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
	const web = Promise.withResolvers<QuestionResponse>();
	const notice: QuestionNotice = { question, signal: promptSignal, respond: web.resolve };
	pi.events.emit("ask-user-question:prompt", notice);
	try {
		return await Promise.race([askTerminal(ctx, promptSignal, question), web.promise]);
	} finally {
		// Close the terminal dialog after a web answer, or expire the web question after a terminal answer.
		controller.abort();
	}
}

async function askTerminal(ctx: ExtensionToolContext, signal: AbortSignal, question: WebQuestion): Promise<QuestionResponse> {
	const { options, allowText, position, total } = question;
	const title = total === 1 ? question.question : `(${position}/${total}) ${question.question}`;
	if (options) {
		const labels = options.map((option, index) => `${index + 1}. ${option}`);
		const other = `${options.length + 1}. Other (type an answer)`;
		if (allowText) labels.push(other);
		const selected = await ctx.ui.select(title, labels, { signal });
		if (signal.aborted || selected === undefined) return { kind: "cancel" };
		const index = labels.indexOf(selected);
		if (index >= 0 && index < options.length) return { kind: "option", index };
		if (!allowText || selected !== other) throw new Error("Unknown option returned by the UI");
	}
	const text = (await ctx.ui.input(title, undefined, { signal }))?.trim();
	return signal.aborted || !text ? { kind: "cancel" } : { kind: "text", text };
}
