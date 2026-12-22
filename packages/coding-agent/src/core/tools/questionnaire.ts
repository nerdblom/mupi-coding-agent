import { type Static, Type } from "typebox";
import { type Answer, QuestionnaireComponent } from "../../modes/interactive/components/questionnaire.ts";
import type { ToolDefinition } from "../extensions/types.ts";
import { questionnaireRenderers } from "./renderers/questionnaire.ts";
import { type TypeBoxAgentTool, wrapToolDefinition } from "./tool-definition-wrapper.ts";

const questionnaireSchema = Type.Object({
	questions: Type.Array(
		Type.Object({
			prompt: Type.String({ description: "The full question text" }),
			label: Type.Optional(Type.String({ description: "Short tab label, e.g. 'Scope'" })),
			options: Type.Optional(
				Type.Array(
					Type.Object({
						label: Type.String({ description: "Option text" }),
						description: Type.Optional(Type.String({ description: "Explanation shown below the option" })),
					}),
					{ description: "Choices. Omit for a free-text question." },
				),
			),
			multiSelect: Type.Optional(Type.Boolean({ description: "Allow choosing several options" })),
		}),
		{ minItems: 1 },
	),
});

export const questionnaireToolSystemPromptContribution = {
	snippet: "Ask the user one or more questions",
	guidelines: [
		"Use questionnaire when a decision is the user's to make and the answer changes what you do; otherwise proceed",
	],
} as const;

export type QuestionnaireToolInput = Static<typeof questionnaireSchema>;

export interface QuestionnaireToolDetails {
	/** One entry per question; absent when the user cancelled. */
	answers?: Answer[];
}

export function createQuestionnaireToolDefinition(): ToolDefinition<
	typeof questionnaireSchema,
	QuestionnaireToolDetails
> {
	return {
		name: "questionnaire",
		label: "questionnaire",
		description:
			"Ask the user one or more questions and wait for the answers. Each question may offer options (single or multiple choice); the user can always type their own answer.",
		promptSnippet: questionnaireToolSystemPromptContribution.snippet,
		promptGuidelines: [...questionnaireToolSystemPromptContribution.guidelines],
		parameters: questionnaireSchema,
		executionMode: "sequential",
		async execute(_toolCallId, { questions }, signal, _onUpdate, ctx) {
			if (ctx?.mode !== "tui") {
				throw new Error("No interactive UI. Ask the user in your reply instead.");
			}
			let abort: (() => void) | undefined;
			const answers = await ctx.ui.custom<Answer[] | undefined>((tui, theme, _keybindings, done) => {
				abort = () => done(undefined);
				signal?.addEventListener("abort", abort, { once: true });
				return new QuestionnaireComponent(tui, theme, questions, done);
			});
			if (abort) signal?.removeEventListener("abort", abort);
			if (signal?.aborted) throw new Error("Operation aborted");

			const text = answers
				? answers
						.map((answer, i) => {
							const parts = [
								...(answer.selected.length ? [`selected ${answer.selected.join(", ")}`] : []),
								...(answer.text ? [`wrote: ${answer.text}`] : []),
							];
							return `${questions[i].prompt}\nUser ${parts.join("; ")}`;
						})
						.join("\n\n")
				: "The user cancelled without answering.";
			return { content: [{ type: "text", text }], details: { answers } };
		},
		...questionnaireRenderers,
	};
}

export function createQuestionnaireTool(): TypeBoxAgentTool<typeof questionnaireSchema> {
	return wrapToolDefinition(createQuestionnaireToolDefinition());
}
