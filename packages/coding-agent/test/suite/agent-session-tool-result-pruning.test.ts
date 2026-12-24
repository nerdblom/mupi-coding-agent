import { type AssistantMessage, fauxAssistantMessage, fauxToolCall } from "@nerdblom/mupi-ai";
import { afterEach, describe, expect, it } from "vitest";
import { createHarness, getMessageText, type Harness } from "./harness.ts";

type SessionInternals = { _checkCompaction: (message: AssistantMessage) => Promise<boolean> };

describe("tool result pruning", () => {
	let harness: Harness;
	afterEach(() => harness.cleanup());

	/** A session with one old and one recent tool result, whose last response reports `totalTokens`. */
	async function setup(totalTokens: number, oldResult: string): Promise<AssistantMessage> {
		harness = await createHarness({
			models: [{ id: "faux", contextWindow: 100_000 }],
			settings: { compaction: { keepRecentTokens: 4_000 } },
		});
		const model = harness.getModel();
		const { sessionManager } = harness;
		const assistant = (content: Parameters<typeof fauxAssistantMessage>[0], tokens: number): AssistantMessage => ({
			...fauxAssistantMessage(content),
			api: model.api,
			provider: model.provider,
			model: model.id,
			usage: {
				input: tokens,
				output: 0,
				cacheRead: 0,
				cacheWrite: 0,
				totalTokens: tokens,
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
			},
		});
		const addResult = (id: string, text: string) =>
			sessionManager.appendMessage({
				role: "toolResult",
				toolCallId: id,
				toolName: "read",
				content: [{ type: "text", text }],
				isError: false,
				timestamp: Date.now(),
			});
		sessionManager.appendMessage({ role: "user", content: "go", timestamp: Date.now() });
		sessionManager.appendMessage(assistant(fauxToolCall("read", { path: "old" }, { id: "old" }), 10));
		addResult("old", oldResult);
		sessionManager.appendMessage(assistant(fauxToolCall("read", { path: "new" }, { id: "new" }), 10));
		// Long enough to prune, but within keepRecentTokens.
		addResult("new", "n".repeat(12_000));
		const last = assistant("done", totalTokens);
		sessionManager.appendMessage(last);
		harness.session.agent.state.messages = sessionManager.buildSessionContext().messages;
		return last;
	}

	const check = (message: AssistantMessage) =>
		(harness.session as unknown as SessionInternals)._checkCompaction(message);
	const contextResults = () =>
		harness.session.messages.filter((message) => message.role === "toolResult").map(getMessageText);

	it("shortens old results instead of summarizing when that frees enough context", async () => {
		// The emoji straddles the cut after 4,096 UTF-16 units.
		const original = `${"a".repeat(4095)}😀${"b".repeat(200_000)}`;
		await check(await setup(90_000, original));

		const [old, recent] = contextResults();
		expect(old.length).toBeLessThan(6_000);
		expect(old).toContain("characters omitted to save context");
		expect(old.isWellFormed()).toBe(true);
		expect(recent).toHaveLength(12_000);
		expect(harness.eventsOfType("compaction_start")).toEqual([]);
		// The session keeps the original.
		const stored = harness.sessionManager
			.getEntries()
			.find((entry) => entry.type === "message" && entry.message.role === "toolResult");
		expect(stored?.type === "message" && getMessageText(stored.message)).toBe(original);
	});

	it("summarizes, and leaves results alone, when pruning would not free enough", async () => {
		const last = await setup(99_000, "a".repeat(20_000));
		harness.setResponses([fauxAssistantMessage("summary"), fauxAssistantMessage("summary")]);
		await check(last);
		expect(harness.eventsOfType("compaction_start")).toHaveLength(1);
		expect(harness.sessionManager.getEntries().some((entry) => entry.type === "context_edit")).toBe(false);
	});
});
