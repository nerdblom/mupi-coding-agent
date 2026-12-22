import type { TUI } from "@nerdblom/mupi-tui";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createQuestionnaireToolDefinition } from "../src/core/tools/questionnaire.ts";
import {
	type Answer,
	type Question,
	QuestionnaireComponent,
} from "../src/modes/interactive/components/questionnaire.ts";
import { initTheme, theme } from "../src/modes/interactive/theme/theme.ts";

const UP_DOWN = { down: "\x1b[B" };
const ENTER = "\r";
const ESCAPE = "\x1b";

function ask(questions: Question[]) {
	const done = vi.fn<(answers: Answer[] | undefined) => void>();
	const tui = { requestRender: () => {}, terminal: { rows: 40, columns: 80 } } as unknown as TUI;
	const component = new QuestionnaireComponent(tui, theme, questions, done);
	const press = (...keys: string[]) => {
		for (const key of keys) component.handleInput(key);
	};
	return { component, done, press };
}

describe("questionnaire", () => {
	beforeAll(() => initTheme("dark"));

	it("collects multiple choices, free text and a single choice across questions", () => {
		const { component, done, press } = ask([
			{ prompt: "Which?", multiSelect: true, options: [{ label: "a" }, { label: "b" }] },
			{ prompt: "Why?" },
			{ prompt: "One?", options: [{ label: "x" }, { label: "y" }] },
		]);
		// Toggle b then a, type extra text, then Done.
		press(UP_DOWN.down, ENTER, "\x1b[A", ENTER);
		press(UP_DOWN.down, UP_DOWN.down, ENTER, "m", "e", ENTER);
		press(UP_DOWN.down, ENTER);
		press(ENTER, "w", "h", "y", ENTER);
		press(UP_DOWN.down, ENTER);
		expect(component.render(80).join("\n")).toContain("why");
		press(ENTER);
		expect(done).toHaveBeenCalledWith([
			{ selected: ["a", "b"], text: "me" },
			{ selected: [], text: "why" },
			{ selected: ["y"] },
		]);
	});

	it("does not submit unanswered questions and cancels on escape", () => {
		const { done, press } = ask([{ prompt: "1" }, { prompt: "2" }]);
		press("\t", "\t", ENTER);
		expect(done).not.toHaveBeenCalled();
		press(ESCAPE);
		expect(done).toHaveBeenCalledWith(undefined);
	});

	it("fails without an interactive UI", async () => {
		const tool = createQuestionnaireToolDefinition();
		await expect(
			tool.execute("id", { questions: [{ prompt: "?" }] }, undefined, undefined, { mode: "print" } as never),
		).rejects.toThrow("No interactive UI");
	});
});
