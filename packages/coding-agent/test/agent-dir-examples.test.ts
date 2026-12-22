import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fauxAssistantMessage } from "@nerdblom/mupi-ai/compat";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ENV_AGENT_DIR } from "../src/config.ts";
import { createHarness, getAssistantTexts, type Harness } from "./suite/harness.ts";

let agentDir: string;
let harness: Harness | undefined;

beforeEach(() => {
	agentDir = mkdtempSync(join(tmpdir(), "mupi-agent-dir-examples-"));
	vi.stubEnv(ENV_AGENT_DIR, agentDir);
	vi.resetModules();
});

afterEach(() => {
	harness?.cleanup();
	harness = undefined;
	rmSync(agentDir, { recursive: true, force: true });
});

test("file-trigger creates its file, reacts to it and stops on shutdown", async () => {
	const { default: fileTrigger } = await import("../examples/extensions/file-trigger.ts");
	harness = await createHarness({ extensionFactories: [fileTrigger] });
	const errors: string[] = [];
	await harness.session.bindExtensions({ onError: (error) => errors.push(error.error) });
	const triggerFile = join(agentDir, "agent-trigger.txt");
	expect(existsSync(triggerFile)).toBe(true);

	harness.setResponses([fauxAssistantMessage("triggered")]);
	writeFileSync(triggerFile, "Run the tests");
	await vi.waitFor(() => expect(getAssistantTexts(harness!)).toEqual(["triggered"]), 5000);

	await harness.session.extensionRunner.emit({ type: "session_shutdown", reason: "quit" });
	writeFileSync(triggerFile, "Ignored");
	await new Promise((resolve) => setTimeout(resolve, 100));
	expect(readFileSync(triggerFile, "utf8")).toBe("Ignored");
	expect(errors).toEqual([]);
});

test("provider-payload logs to an owner-only file in the agent directory", async () => {
	const { default: providerPayload } = await import("../examples/extensions/provider-payload.ts");
	harness = await createHarness({ extensionFactories: [providerPayload] });
	await harness.session.bindExtensions({});
	await harness.session.extensionRunner.emitBeforeProviderRequest({ prompt: "hello" });

	const logFile = join(agentDir, "provider-payload.log");
	expect(readFileSync(logFile, "utf8")).toContain('"prompt": "hello"');
	if (process.platform !== "win32") expect(statSync(logFile).mode & 0o777).toBe(0o600);
});
