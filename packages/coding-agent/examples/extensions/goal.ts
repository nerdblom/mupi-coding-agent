/**
 * Goal Extension
 *
 * `/goal <objective>` keeps the agent working until it reports the objective complete or blocked.
 * `/goal` shows the current goal and `/goal clear` removes it. The goal is stored in the session, so it
 * follows resumes and branches. A resumed goal continues with your next message.
 */

import { StringEnum } from "@nerdblom/mupi-ai";
import type { ExtensionAPI, ExtensionContext } from "@nerdblom/mupi-coding-agent";
import { Type } from "typebox";

/** Automatic continuations per user message, so a goal that never completes cannot run forever. */
const MAX_CONTINUATIONS = 20;

export default function (pi: ExtensionAPI) {
	let goal: string | undefined;
	let continuations = 0;

	const show = (ctx: ExtensionContext) => ctx.ui.setStatus("goal", goal && `Goal: ${goal}`);
	const setGoal = (objective: string | undefined, ctx: ExtensionContext) => {
		goal = objective;
		pi.appendEntry("goal", { objective });
		show(ctx);
	};
	const restore = (ctx: ExtensionContext) => {
		goal = undefined;
		for (const entry of ctx.sessionManager.getBranch()) {
			if (entry.type === "custom" && entry.customType === "goal") {
				goal = (entry.data as { objective?: string }).objective;
			}
		}
		show(ctx);
	};

	pi.on("session_start", (_event, ctx) => restore(ctx));
	pi.on("session_tree", (_event, ctx) => restore(ctx));

	pi.registerCommand("goal", {
		description: "Work until an objective is complete: /goal <objective>, /goal, /goal clear",
		handler: async (args, ctx) => {
			const objective = args.trim();
			if (!objective) {
				ctx.ui.notify(goal ? `Goal: ${goal}` : "No goal set. Usage: /goal <objective>", "info");
			} else if (objective === "clear") {
				setGoal(undefined, ctx);
			} else {
				setGoal(objective, ctx);
				pi.sendUserMessage(`Work on this goal until it is complete, then call goal_done: ${objective}`, {
					deliverAs: "followUp",
				});
			}
		},
	});

	pi.registerTool({
		name: "goal_done",
		label: "Goal done",
		description:
			"End the current goal set by the user. Use complete only after verifying the result, and blocked only when you need the user.",
		parameters: Type.Object({
			status: StringEnum(["complete", "blocked"] as const),
			summary: Type.String({ description: "What was done, or what blocks the goal" }),
		}),
		async execute(_toolCallId, { status, summary }, _signal, _onUpdate, ctx) {
			if (!goal) throw new Error("No goal is set");
			setGoal(undefined, ctx);
			return { content: [{ type: "text", text: `Goal ${status}: ${summary}` }], details: undefined };
		},
	});

	pi.on("message_start", (event) => {
		if (event.message.role === "user") continuations = 0;
	});

	pi.on("agent_before_settle", (event, ctx) => {
		// Stop on Escape and on provider errors.
		if (!goal || event.outcome !== "completed") return;
		if (continuations >= MAX_CONTINUATIONS) {
			ctx.ui.notify(`Goal paused after ${MAX_CONTINUATIONS} continuations. Send a message to go on.`, "warning");
			return;
		}
		continuations++;
		return {
			entries: [
				...event.entries,
				{
					type: "custom_message",
					customType: "goal",
					content: `The goal is not finished: ${goal}\nContinue, or call goal_done if it is complete or blocked.`,
					display: false,
				},
			],
			continue: true,
		};
	});
}
