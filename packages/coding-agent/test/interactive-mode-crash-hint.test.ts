import { type AssistantMessage, fauxAssistantMessage } from "@nerdblom/mupi-ai";
import { describe, expect, test, vi } from "vitest";
import { formatCrashExtensionHint, InteractiveMode } from "../src/modes/interactive/interactive-mode.ts";

type InstallWarningContext = {
	maybeShowInstallChangeWarning(): boolean;
};

const maybeWarnAboutInstallChange = Reflect.get(InteractiveMode.prototype, "maybeWarnAboutInstallChange") as (
	this: InstallWarningContext,
	message: AssistantMessage,
) => void;

function errorMessage(errorMessage: string): AssistantMessage {
	return fauxAssistantMessage("", { stopReason: "error", errorMessage });
}

describe("InteractiveMode crash and error hints", () => {
	test("identifies extensions with frames in a crash stack", () => {
		expect(formatCrashExtensionHint(["npm:pi-observational-memory"])).toBe(
			"A stack frame came from loaded extension `npm:pi-observational-memory`, which may be involved. Try disabling it in settings.json, or run `mupi -ne` to confirm.",
		);
		expect(formatCrashExtensionHint(undefined)).toBeUndefined();
	});

	test("does not check the install for retryable provider failures", () => {
		const context = { maybeShowInstallChangeWarning: vi.fn(() => false) };
		const failures = [
			"500 Internal Server Error",
			"502 Bad Gateway",
			"503 Service Unavailable",
			"504 Gateway Timeout",
			"429 Too Many Requests",
			"Provider overloaded",
			"Network connection lost",
			"Request timed out",
		];

		for (const failure of failures) maybeWarnAboutInstallChange.call(context, errorMessage(failure));

		expect(context.maybeShowInstallChangeWarning).not.toHaveBeenCalled();
	});

	test("does not check the install for cancellations", () => {
		const context = { maybeShowInstallChangeWarning: vi.fn(() => false) };

		maybeWarnAboutInstallChange.call(context, errorMessage("This operation was aborted"));
		maybeWarnAboutInstallChange.call(context, errorMessage("Request cancelled"));
		maybeWarnAboutInstallChange.call(context, fauxAssistantMessage("", { stopReason: "aborted" }));

		expect(context.maybeShowInstallChangeWarning).not.toHaveBeenCalled();
	});

	test("checks the install after unexpected errors", () => {
		const context = { maybeShowInstallChangeWarning: vi.fn(() => false) };

		maybeWarnAboutInstallChange.call(context, errorMessage("Unexpected internal state"));

		expect(context.maybeShowInstallChangeWarning).toHaveBeenCalledOnce();
	});
});
