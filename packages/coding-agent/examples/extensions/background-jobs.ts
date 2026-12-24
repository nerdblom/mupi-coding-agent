/**
 * Background Jobs Extension
 *
 * Adds a `job` tool that runs a shell command without blocking the agent, for example a dev server or
 * a long test run. The agent is told when a job ends. Jobs stop when the session closes.
 */

import { StringEnum } from "@nerdblom/mupi-ai";
import { createLocalBashOperations, type ExtensionAPI, truncateTail } from "@nerdblom/mupi-coding-agent";
import { Type } from "typebox";

/** Output kept per job. Older output is dropped. */
const MAX_OUTPUT_CHARS = 200_000;

interface Job {
	command: string;
	status: string;
	output: string;
	abort: AbortController;
}

export default function (pi: ExtensionAPI) {
	const jobs = new Map<string, Job>();
	const shell = createLocalBashOperations();

	const start = (command: string, cwd: string): string => {
		const id = String(jobs.size + 1);
		const job: Job = { command, status: "running", output: "", abort: new AbortController() };
		jobs.set(id, job);
		const decoder = new TextDecoder();
		const onData = (data: Buffer) => {
			job.output = (job.output + decoder.decode(data, { stream: true })).slice(-MAX_OUTPUT_CHARS);
		};
		const finish = (status: string) => {
			job.status = status;
			// Stopped by the agent or by session shutdown: nobody waits for a message.
			if (job.abort.signal.aborted) return;
			pi.sendMessage(
				{ customType: "background-job", content: `Job ${id} (${command}) ${status}.`, display: true },
				{ triggerTurn: true, deliverAs: "followUp" },
			);
		};
		shell.exec(command, cwd, { onData, signal: job.abort.signal }).then(
			({ exitCode }) => finish(`exited with code ${exitCode}`),
			(error: Error) => finish(job.abort.signal.aborted ? "stopped" : `failed: ${error.message}`),
		);
		return id;
	};

	pi.registerTool({
		name: "job",
		label: "Job",
		description:
			"Run a shell command in the background. Actions: start (command) returns a job ID, output (id) shows the status and latest output, stop (id), list. You get a message when a job ends, so do not poll.",
		promptSnippet: "Run long shell commands, such as dev servers, in the background",
		parameters: Type.Object({
			action: StringEnum(["start", "output", "stop", "list"] as const),
			command: Type.Optional(Type.String({ description: "Shell command (for start)" })),
			id: Type.Optional(Type.String({ description: "Job ID (for output and stop)" })),
		}),
		async execute(_toolCallId, { action, command, id }, _signal, _onUpdate, ctx) {
			const reply = (text: string) => ({ content: [{ type: "text" as const, text }], details: undefined });
			if (action === "list") {
				const lines = [...jobs].map(([jobId, job]) => `${jobId}: ${job.command} (${job.status})`);
				return reply(lines.join("\n") || "No jobs.");
			}
			if (action === "start") {
				if (!command) throw new Error("start needs a command");
				return reply(`Started job ${start(command, ctx.cwd)}.`);
			}
			const job = jobs.get(id ?? "");
			if (!job) throw new Error(`No job with ID ${id}`);
			if (action === "stop") {
				if (job.status !== "running") return reply(`Job ${id} already ${job.status}.`);
				job.abort.abort();
				return reply(`Stopping job ${id}.`);
			}
			return reply(`Job ${id} ${job.status}.\n\n${truncateTail(job.output).content || "(no output)"}`);
		},
	});

	pi.on("session_shutdown", () => {
		for (const job of jobs.values()) job.abort.abort();
	});
}
