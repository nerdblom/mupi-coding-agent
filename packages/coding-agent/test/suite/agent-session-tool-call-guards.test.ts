import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type FauxResponseStep, fauxAssistantMessage, fauxToolCall } from "@nerdblom/mupi-ai";
import { afterEach, describe, expect, it } from "vitest";
import { createHarness, getMessageText, type Harness } from "./harness.ts";

describe("tool call guards", () => {
	const harnesses: Harness[] = [];
	afterEach(() => {
		while (harnesses.length > 0) harnesses.pop()?.cleanup();
	});

	async function setup(
		options: Parameters<typeof createHarness>[0] = {},
	): Promise<{ harness: Harness; file: string }> {
		const harness = await createHarness(options);
		harnesses.push(harness);
		return { harness, file: join(harness.tempDir, "a.txt") };
	}

	const call = (name: string, args: Parameters<typeof fauxToolCall>[1]): FauxResponseStep =>
		fauxAssistantMessage(fauxToolCall(name, args), { stopReason: "toolUse" });
	const results = (harness: Harness) =>
		harness.session.messages
			.filter((message) => message.role === "toolResult")
			.map((message) => ({ text: getMessageText(message), isError: message.isError }));

	it("rejects overwriting an unread file, then allows it after a read", async () => {
		const { harness, file } = await setup();
		writeFileSync(file, "user content");
		harness.setResponses([
			call("write", { path: file, content: "new" }),
			call("read", { path: file }),
			call("write", { path: file, content: "new" }),
			fauxAssistantMessage("done"),
		]);
		await harness.session.prompt("go");
		const [first, , third] = results(harness);
		expect(first.isError).toBe(true);
		expect(first.text).toContain("have not read it");
		expect(third.isError).toBe(false);
		expect(readFileSync(file, "utf-8")).toBe("new");
	});

	it("keeps a change the user made after the read, also when an edit came between", async () => {
		const { harness, file } = await setup();
		writeFileSync(file, "one\ntwo\n");
		harness.setResponses([call("read", { path: file }), fauxAssistantMessage("ok")]);
		await harness.session.prompt("read");
		writeFileSync(file, "one\ntwo\nadded by user\n");
		harness.setResponses([
			call("edit", { path: file, edits: [{ oldText: "one", newText: "ONE" }] }),
			call("write", { path: file, content: "ONE\ntwo\n" }),
			fauxAssistantMessage("ok"),
		]);
		await harness.session.prompt("write");
		const last = results(harness).at(-1);
		expect(last?.isError).toBe(true);
		expect(last?.text).toContain("changed since");
		expect(readFileSync(file, "utf-8")).toBe("ONE\ntwo\nadded by user\n");
	});

	it("allows new and empty files, and rewriting the agent's own writes and edits", async () => {
		const { harness, file } = await setup();
		writeFileSync(file, "");
		harness.setResponses([
			call("write", { path: file, content: "a" }),
			call("write", { path: file, content: "bb" }),
			call("edit", { path: file, edits: [{ oldText: "bb", newText: "ccc" }] }),
			call("write", { path: file, content: "dddd" }),
			call("write", { path: `${file}.new`, content: "x" }),
			fauxAssistantMessage("done"),
		]);
		await harness.session.prompt("go");
		expect(results(harness).map((result) => result.isError)).toEqual([false, false, false, false, false]);
	});

	it("does not guard writes when the read tool is off", async () => {
		const { harness, file } = await setup({ initialActiveToolNames: ["write"] });
		writeFileSync(file, "old");
		harness.setResponses([call("write", { path: file, content: "new" }), fauxAssistantMessage("done")]);
		await harness.session.prompt("go");
		expect(readFileSync(file, "utf-8")).toBe("new");
	});

	it("reminds on the third identical call and starts over on a user message", async () => {
		const { harness, file } = await setup();
		writeFileSync(file, "content");
		const read = call("read", { path: file });
		harness.setResponses([read, read, read, read, fauxAssistantMessage("done")]);
		await harness.session.prompt("go");
		harness.setResponses([read, call("read", { path: file, limit: 1 }), read, fauxAssistantMessage("done")]);
		await harness.session.prompt("again");
		expect(results(harness).map((result) => result.text.includes("call 3 in a row to read"))).toEqual([
			false,
			false,
			true,
			false,
			false,
			false,
			false,
		]);
	});

	it("keeps reminding while the model goes on", async () => {
		const { harness, file } = await setup();
		writeFileSync(file, "content");
		harness.setResponses([
			...Array.from({ length: 17 }, () => call("read", { path: file })),
			fauxAssistantMessage("done"),
		]);
		await harness.session.prompt("go");
		const reminded = results(harness).flatMap((result, index) =>
			result.text.includes("in a row") ? [index + 1] : [],
		);
		expect(reminded).toEqual([3, 5, 8, 16]);
	});

	it("reminds when a blocked call is repeated", async () => {
		const { harness, file } = await setup();
		writeFileSync(file, "content");
		const write = call("write", { path: file, content: "new" });
		harness.setResponses([write, write, write, fauxAssistantMessage("done")]);
		await harness.session.prompt("go");
		expect(results(harness)[2].text).toMatch(/have not read it[\s\S]*call 3 in a row to write/);
	});
});
