import { fauxAssistantMessage } from "@nerdblom/mupi-ai/compat";
import { afterEach, expect, test } from "vitest";
import sshExtension from "../examples/extensions/ssh.ts";
import { initTheme } from "../src/modes/interactive/theme/theme.ts";
import { createHarness, createTestUiContext, type Harness } from "./suite/harness.ts";

let harness: Harness | undefined;

afterEach(() => {
	harness?.cleanup();
	harness = undefined;
});

test("--ssh replaces the cwd section of the system prompt", async () => {
	initTheme("dark");
	harness = await createHarness({ extensionFactories: [sshExtension] });
	harness.session.extensionRunner.setFlagValue("ssh", "user@host:/remote/dir");
	await harness.session.bindExtensions({ uiContext: createTestUiContext(), mode: "tui" });

	let request = "";
	harness.setResponses([
		(context) => {
			request = JSON.stringify(context);
			return fauxAssistantMessage("ok");
		},
	]);
	await harness.session.prompt("go");

	expect(request).toContain("/remote/dir (via SSH: user@host)");
	expect(request).not.toContain(harness.tempDir);
});
