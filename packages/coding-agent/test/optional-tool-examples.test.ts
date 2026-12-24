import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";
import { type FauxResponseStep, fauxAssistantMessage, fauxToolCall } from "@nerdblom/mupi-ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import backgroundJobs from "../examples/extensions/background-jobs.ts";
import goal from "../examples/extensions/goal.ts";
import lsp from "../examples/extensions/lsp.ts";
import type { ExtensionFactory } from "../src/core/extensions/index.ts";
import { createHarness, getMessageText, type Harness } from "./suite/harness.ts";

describe("optional tool examples", () => {
	let harness: Harness;
	afterEach(async () => {
		await harness.session.extensionRunner.emit({ type: "session_shutdown", reason: "quit" });
		harness.cleanup();
	});

	async function setup(factory: ExtensionFactory): Promise<void> {
		harness = await createHarness({ extensionFactories: [factory] });
		await harness.session.bindExtensions({});
	}
	const call = (name: string, args: Parameters<typeof fauxToolCall>[1]): FauxResponseStep =>
		fauxAssistantMessage(fauxToolCall(name, args), { stopReason: "toolUse" });
	const results = () =>
		harness.session.messages.filter((message) => message.role === "toolResult").map(getMessageText);
	const customMessages = (type: string) =>
		harness.session.messages
			.filter((message) => message.role === "custom" && message.customType === type)
			.map(getMessageText);

	it("background-jobs reports the end of a job and shows its output", async () => {
		await setup(backgroundJobs);
		harness.setResponses([
			call("job", { action: "start", command: "echo hello; exit 3" }),
			fauxAssistantMessage("waiting"),
			call("job", { action: "output", id: "1" }),
			fauxAssistantMessage("done"),
		]);
		await harness.session.prompt("go");
		await vi.waitFor(() => expect(results()).toHaveLength(2), 10_000);
		await harness.session.agent.waitForIdle();
		expect(customMessages("background-job")).toEqual(["Job 1 (echo hello; exit 3) exited with code 3."]);
		expect(results()[1]).toContain("hello");
	});

	it("background-jobs stops a job without a message", async () => {
		await setup(backgroundJobs);
		harness.setResponses([
			call("job", { action: "start", command: "sleep 60" }),
			call("job", { action: "stop", id: "1" }),
			fauxAssistantMessage("done"),
		]);
		await harness.session.prompt("go");
		await vi.waitFor(async () => {
			harness.setResponses([call("job", { action: "list" }), fauxAssistantMessage("done")]);
			await harness.session.prompt("list");
			expect(results().at(-1)).toBe("1: sleep 60 (stopped)");
		}, 10_000);
		expect(customMessages("background-job")).toEqual([]);
	});

	it("goal continues until goal_done", async () => {
		await setup(goal);
		harness.setResponses([
			fauxAssistantMessage("first step"),
			fauxAssistantMessage("second step"),
			call("goal_done", { status: "complete", summary: "ok" }),
			fauxAssistantMessage("finished"),
		]);
		await harness.session.prompt("/goal ship it");
		await vi.waitFor(() => expect(harness.getPendingResponseCount()).toBe(0), 10_000);
		await harness.session.agent.waitForIdle();
		expect(customMessages("goal")).toHaveLength(2);
		expect(results()).toEqual(["Goal complete: ok"]);
	});

	it("goal stops after a provider error", async () => {
		await setup(goal);
		harness.setResponses([fauxAssistantMessage("", { stopReason: "error", errorMessage: "invalid api key" })]);
		await harness.session.prompt("/goal ship it");
		await vi.waitFor(() => expect(harness.getPendingResponseCount()).toBe(0), 10_000);
		await harness.session.agent.waitForIdle();
		expect(customMessages("goal")).toEqual([]);
	});

	// The TypeScript compiler of this repository is also a language server.
	it.skipIf(process.platform === "win32")("lsp answers from a real language server", async () => {
		await setup(lsp);
		const { tempDir } = harness;
		const bin = join(tempDir, "bin");
		mkdirSync(bin);
		const server = join(bin, "typescript-language-server");
		const tsc = resolve(import.meta.dirname, "../../../node_modules/.bin/tsc");
		writeFileSync(server, `#!/bin/sh\nexec "${tsc}" --lsp --stdio\n`);
		chmodSync(server, 0o755);
		vi.stubEnv("PATH", `${bin}${delimiter}${process.env.PATH}`);
		writeFileSync(join(tempDir, "tsconfig.json"), "{}");
		writeFileSync(join(tempDir, "a.ts"), "export const answer = 42;\n");
		writeFileSync(join(tempDir, "b.ts"), 'import { answer } from "./a";\nconsole.log(answer);\n');
		const at = { path: "b.ts", line: 2, symbol: "answer" };
		harness.setResponses([
			call("lsp", { operation: "definition", ...at }),
			call("lsp", { operation: "references", ...at }),
			call("lsp", { operation: "hover", ...at }),
			call("lsp", { operation: "hover", ...at, symbol: "missing" }),
			fauxAssistantMessage("done"),
		]);
		await harness.session.prompt("go");
		const [definition, references, hover, missing] = results();
		expect(definition).toContain("a.ts:1:14");
		expect(references).toContain("b.ts:2:13");
		expect(references).toContain("a.ts:1:14");
		expect(hover).toContain("answer");
		expect(missing).toContain('"missing" is not on line 2');
	});
});
