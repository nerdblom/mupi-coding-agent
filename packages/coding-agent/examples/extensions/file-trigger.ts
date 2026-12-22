/**
 * File Trigger Extension
 *
 * Watches a trigger file and injects its contents into the conversation.
 * Useful for external systems to send messages to the agent.
 *
 * Usage:
 *   echo "Run the tests" > ~/.mupi/agent/agent-trigger.txt
 */

import * as fs from "node:fs";
import { join } from "node:path";
import { type ExtensionAPI, getAgentDir } from "@nerdblom/mupi-coding-agent";

export default function (pi: ExtensionAPI) {
	let watcher: fs.FSWatcher | undefined;

	pi.on("session_start", async (_event, ctx) => {
		const triggerFile = join(getAgentDir(), "agent-trigger.txt");
		fs.appendFileSync(triggerFile, ""); // fs.watch throws if the file does not exist

		watcher = fs.watch(triggerFile, () => {
			try {
				const content = fs.readFileSync(triggerFile, "utf-8").trim();
				if (content) {
					pi.sendMessage(
						{
							customType: "file-trigger",
							content: `External trigger: ${content}`,
							display: true,
						},
						{ triggerTurn: true }, // triggerTurn - get LLM to respond
					);
					fs.writeFileSync(triggerFile, ""); // Clear after reading
				}
			} catch {
				// File might have been removed
			}
		});

		if (ctx.hasUI) {
			ctx.ui.notify(`Watching ${triggerFile}`, "info");
		}
	});

	pi.on("session_shutdown", () => watcher?.close());
}
