import { Text } from "@nerdblom/mupi-tui";
import type { ToolDefinition } from "../../extensions/types.ts";
import { getTextOutput } from "../render-utils.ts";

export const questionnaireRenderers: Pick<ToolDefinition<any, any>, "renderCall" | "renderResult"> = {
	renderCall(args, theme, context) {
		const text = (context.lastComponent as Text | undefined) ?? new Text("", 0, 0);
		// Arguments are partial while they stream in.
		const count = (args as { questions?: unknown[] } | undefined)?.questions?.length ?? 0;
		text.setText(
			`${theme.fg("toolTitle", theme.bold("questionnaire"))} ${theme.fg("muted", `${count} question${count === 1 ? "" : "s"}`)}`,
		);
		return text;
	},
	renderResult(result, _options, theme, context) {
		const text = (context.lastComponent as Text | undefined) ?? new Text("", 0, 0);
		text.setText(`\n${theme.fg("toolOutput", getTextOutput(result as any, context.showImages).trim())}`);
		return text;
	},
};
