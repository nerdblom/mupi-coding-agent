import { type Component, Editor, getKeybindings, type TUI, wrapTextWithAnsi } from "@nerdblom/mupi-tui";
import { getEditorTheme, type Theme } from "../theme/theme.ts";
import { keyHint, rawKeyHint } from "./keybinding-hints.ts";

export interface Question {
	prompt: string;
	label?: string;
	options?: Array<{ label: string; description?: string }>;
	multiSelect?: boolean;
}

export interface Answer {
	selected: string[];
	text?: string;
}

/**
 * Asks one or more questions. Every question offers its options plus a free-text row.
 * `done` receives one answer per question, or undefined when the user cancels.
 */
export class QuestionnaireComponent implements Component {
	private readonly tui: TUI;
	private readonly theme: Theme;
	private readonly questions: Question[];
	private readonly done: (answers: Answer[] | undefined) => void;
	private readonly answers: Answer[];
	private readonly editor: Editor;
	/** Index of the shown question; `questions.length` is the submit page. */
	private page = 0;
	private row = 0;
	private typing = false;

	constructor(tui: TUI, theme: Theme, questions: Question[], done: (answers: Answer[] | undefined) => void) {
		this.tui = tui;
		this.theme = theme;
		this.questions = questions;
		this.done = done;
		this.answers = questions.map(() => ({ selected: [] }));
		this.editor = new Editor(tui, getEditorTheme());
		this.editor.onSubmit = (value) => this.submitText(value.trim());
	}

	invalidate(): void {
		this.editor.invalidate();
	}

	handleInput(data: string): void {
		const kb = getKeybindings();
		if (this.typing) {
			if (kb.matches(data, "tui.select.cancel")) this.typing = false;
			else this.editor.handleInput(data);
		} else if (kb.matches(data, "tui.select.cancel")) {
			this.done(undefined);
		} else if (kb.matches(data, "tui.input.tab") || kb.matches(data, "tui.editor.cursorRight")) {
			this.goTo(this.page + 1);
		} else if (kb.matches(data, "tui.editor.cursorLeft")) {
			this.goTo(this.page - 1);
		} else if (kb.matches(data, "tui.select.up")) {
			this.row = Math.max(0, this.row - 1);
		} else if (kb.matches(data, "tui.select.down")) {
			this.row = Math.min(this.rowCount() - 1, this.row + 1);
		} else if (kb.matches(data, "tui.select.confirm")) {
			this.confirm();
		}
		this.tui.requestRender();
	}

	render(width: number): string[] {
		const theme = this.theme;
		const lines: string[] = [theme.fg("borderMuted", "─".repeat(width))];
		const add = (text: string) => lines.push(...wrapTextWithAnsi(text, width));
		const question = this.questions[this.page];

		if (this.questions.length > 1) {
			const tabs = this.questions.map((q, i) => {
				const label = `${this.isAnswered(i) ? "■" : "□"} ${q.label || `Q${i + 1}`}`;
				return i === this.page ? theme.fg("accent", theme.bold(label)) : theme.fg("muted", label);
			});
			const submit = question ? theme.fg("muted", "Submit") : theme.fg("accent", theme.bold("Submit"));
			add(` ${[...tabs, submit].join("  ")}`);
			lines.push("");
		}

		if (!question) {
			for (const [i, q] of this.questions.entries()) {
				const answer = this.answers[i];
				const parts = answer.text ? [...answer.selected, answer.text] : answer.selected;
				const value = parts.length ? parts.join(", ") : theme.fg("warning", "unanswered");
				add(` ${theme.fg("muted", `${q.label || `Q${i + 1}`}:`)} ${value}`);
			}
		} else {
			add(` ${theme.fg("text", question.prompt)}`);
			lines.push("");
			const answer = this.answers[this.page];
			const options = question.options ?? [];
			const addRow = (index: number, label: string, checked: boolean, description?: string) => {
				const cursor = index === this.row ? theme.fg("accent", "→ ") : "  ";
				const box = question.multiSelect ? (checked ? "[x] " : "[ ] ") : "";
				const mark = !question.multiSelect && checked ? theme.fg("success", " ✓") : "";
				add(`${cursor}${theme.fg(index === this.row ? "accent" : "text", box + label)}${mark}`);
				if (description) add(`      ${theme.fg("muted", description)}`);
			};
			for (const [i, option] of options.entries()) {
				addRow(i, option.label, answer.selected.includes(option.label), option.description);
			}
			addRow(options.length, answer.text ? `Other: ${answer.text}` : "Type an answer...", !!answer.text);
			if (question.multiSelect) {
				const cursor = this.row === options.length + 1 ? theme.fg("accent", "→ ") : "  ";
				add(`${cursor}${theme.fg("accent", "Done")}`);
			}
		}

		if (this.typing) {
			lines.push(...this.editor.render(width));
			add(` ${keyHint("tui.input.submit", "save")}  ${keyHint("tui.select.cancel", "back")}`);
		} else {
			lines.push("");
			const hints = [
				rawKeyHint("↑↓", "navigate"),
				keyHint("tui.select.confirm", question?.multiSelect ? "toggle" : question ? "select" : "submit"),
				...(this.questions.length > 1 ? [rawKeyHint("←→", "question")] : []),
				keyHint("tui.select.cancel", "cancel"),
			];
			add(` ${hints.join("  ")}`);
		}
		lines.push(theme.fg("borderMuted", "─".repeat(width)));
		return lines;
	}

	private isAnswered(index: number): boolean {
		const answer = this.answers[index];
		return answer.selected.length > 0 || !!answer.text;
	}

	private rowCount(): number {
		const question = this.questions[this.page];
		if (!question) return 0;
		// Options, the free-text row, and "Done" for multi-select.
		return (question.options?.length ?? 0) + (question.multiSelect ? 2 : 1);
	}

	private goTo(page: number): void {
		if (this.questions.length === 1) return;
		const pages = this.questions.length + 1;
		this.page = (page + pages) % pages;
		this.row = 0;
	}

	private advance(): void {
		if (this.questions.length === 1) this.done(this.answers);
		else this.goTo(this.page + 1);
	}

	private confirm(): void {
		const question = this.questions[this.page];
		if (!question) {
			if (this.questions.every((_, i) => this.isAnswered(i))) this.done(this.answers);
			return;
		}
		const answer = this.answers[this.page];
		const options = question.options ?? [];
		if (this.row === options.length) {
			this.typing = true;
			this.editor.setText(answer.text ?? "");
		} else if (this.row > options.length) {
			if (this.isAnswered(this.page)) this.advance();
		} else if (question.multiSelect) {
			const chosen = new Set(answer.selected);
			const label = options[this.row].label;
			if (!chosen.delete(label)) chosen.add(label);
			answer.selected = options.map((o) => o.label).filter((l) => chosen.has(l));
		} else {
			answer.selected = [options[this.row].label];
			answer.text = undefined;
			this.advance();
		}
	}

	private submitText(text: string): void {
		const question = this.questions[this.page];
		const answer = this.answers[this.page];
		this.typing = false;
		answer.text = text || undefined;
		if (text && !question.multiSelect) {
			answer.selected = [];
			this.advance();
		}
		this.tui.requestRender();
	}
}
