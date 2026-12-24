/**
 * LSP Extension
 *
 * Adds an `lsp` tool that finds definitions and references and shows hover information through a
 * language server. Install the server for your language and adjust SERVERS below.
 */

import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { extname, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { StringEnum } from "@nerdblom/mupi-ai";
import { type ExtensionAPI, truncateHead } from "@nerdblom/mupi-coding-agent";
import { Type } from "typebox";

// shortcut: on Windows, spawn does not find npm's .cmd launchers; use `node <path to server script>` there.
const TYPESCRIPT = { languageId: "typescript", command: ["typescript-language-server", "--stdio"] };
const SERVERS: Record<string, { languageId: string; command: string[] }> = {
	".ts": TYPESCRIPT,
	".tsx": { ...TYPESCRIPT, languageId: "typescriptreact" },
	".js": { ...TYPESCRIPT, languageId: "javascript" },
	".py": { languageId: "python", command: ["pyright-langserver", "--stdio"] },
	".go": { languageId: "go", command: ["gopls"] },
	".rs": { languageId: "rust", command: ["rust-analyzer"] },
};
const REQUEST_TIMEOUT_MS = 60_000;

const METHODS = {
	definition: "textDocument/definition",
	references: "textDocument/references",
	hover: "textDocument/hover",
};

interface Location {
	uri: string;
	range: { start: { line: number; character: number } };
}
type LocationLink = { targetUri: string; targetSelectionRange: Location["range"] };
type HoverText = string | { value: string };
interface Message {
	id?: number | string;
	method?: string;
	params?: { items?: unknown[] };
	result?: unknown;
	error?: { message: string };
}

/** JSON-RPC over the server's stdin and stdout. */
class LanguageServer {
	private readonly process: ChildProcessWithoutNullStreams;
	private readonly pending = new Map<number, { resolve: (result: unknown) => void; reject: (error: Error) => void }>();
	private buffer = Buffer.alloc(0);
	private nextId = 1;
	private failure: Error | undefined;
	readonly ready: Promise<void>;

	constructor(command: string[], cwd: string, onExit: () => void) {
		this.process = spawn(command[0], command.slice(1), { cwd, windowsHide: true });
		const fail = (error: Error) => {
			this.failure ??= error;
			for (const { reject } of this.pending.values()) reject(this.failure);
			this.pending.clear();
			onExit();
		};
		this.process.on("error", (error) => fail(new Error(`Cannot run ${command[0]}: ${error.message}`)));
		this.process.on("exit", (code) => fail(new Error(`${command[0]} exited with code ${code}`)));
		this.process.stdin.on("error", () => {});
		this.process.stderr.resume();
		this.process.stdout.on("data", (chunk: Buffer) => this.receive(chunk));
		this.ready = this.request("initialize", {
			processId: process.pid,
			rootUri: pathToFileURL(cwd).href,
			workspaceFolders: [{ uri: pathToFileURL(cwd).href, name: "workspace" }],
			capabilities: { textDocument: { hover: { contentFormat: ["plaintext", "markdown"] } } },
		}).then(() => this.send({ method: "initialized", params: {} }));
	}

	send(message: object): void {
		const body = JSON.stringify({ jsonrpc: "2.0", ...message });
		this.process.stdin.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
	}

	request(method: string, params: object, signal?: AbortSignal): Promise<unknown> {
		if (this.failure) return Promise.reject(this.failure);
		const id = this.nextId++;
		const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
		const stop = signal ? AbortSignal.any([signal, timeout]) : timeout;
		return new Promise((resolve, reject) => {
			this.pending.set(id, { resolve, reject });
			stop.addEventListener("abort", () => {
				if (!this.pending.delete(id)) return;
				this.send({ method: "$/cancelRequest", params: { id } });
				reject(new Error(signal?.aborted ? "Operation aborted" : `${method} timed out`));
			});
			this.send({ id, method, params });
		});
	}

	kill(): void {
		this.process.kill();
	}

	private receive(chunk: Buffer): void {
		this.buffer = Buffer.concat([this.buffer, chunk]);
		while (true) {
			const headerEnd = this.buffer.indexOf("\r\n\r\n");
			if (headerEnd === -1) return;
			const length = Number(/Content-Length: *(\d+)/i.exec(this.buffer.toString("ascii", 0, headerEnd))?.[1]);
			if (Number.isNaN(length)) {
				// Not a language server. Its exit rejects the pending requests.
				this.kill();
				return;
			}
			const end = headerEnd + 4 + length;
			if (this.buffer.length < end) return;
			const message = JSON.parse(this.buffer.toString("utf-8", headerEnd + 4, end)) as Message;
			this.buffer = this.buffer.subarray(end);
			this.handle(message);
		}
	}

	private handle(message: Message): void {
		if (message.id === undefined) return;
		if (message.method) {
			// Servers wait for answers to their own requests. No settings and no edits: null fits all of them.
			const result = message.method === "workspace/configuration" ? message.params?.items?.map(() => null) : null;
			this.send({ id: message.id, result });
			return;
		}
		const request = this.pending.get(Number(message.id));
		this.pending.delete(Number(message.id));
		if (message.error) request?.reject(new Error(message.error.message));
		else request?.resolve(message.result);
	}
}

export default function (pi: ExtensionAPI) {
	const servers = new Map<string, LanguageServer>();

	const getServer = (command: string[], cwd: string): LanguageServer => {
		const key = command.join(" ");
		let server = servers.get(key);
		if (!server) {
			server = new LanguageServer(command, cwd, () => servers.delete(key));
			servers.set(key, server);
		}
		return server;
	};

	pi.registerTool({
		name: "lsp",
		label: "LSP",
		description:
			"Ask a language server about a symbol: definition, references or hover (type and documentation). Give a file and line where the symbol appears.",
		promptSnippet: "Find definitions and references of a symbol precisely",
		promptGuidelines: [
			"Use lsp instead of text search when a symbol name is ambiguous or before changing its signature.",
		],
		// One document may be open only once per server, so calls must not overlap.
		executionMode: "sequential",
		parameters: Type.Object({
			operation: StringEnum(["definition", "references", "hover"] as const),
			path: Type.String({ description: "File that contains the symbol" }),
			line: Type.Integer({ minimum: 1, description: "Line number (1-indexed)" }),
			symbol: Type.String({ minLength: 1, description: "The symbol as written on that line" }),
		}),
		async execute(_toolCallId, { operation, path, line, symbol }, signal, _onUpdate, ctx) {
			const file = resolve(ctx.cwd, path);
			const config = SERVERS[extname(file)];
			if (!config) throw new Error(`No language server configured for ${extname(file) || path}`);
			const text = await readFile(file, "utf-8");
			const character = text.split("\n")[line - 1]?.indexOf(symbol) ?? -1;
			if (character === -1) throw new Error(`"${symbol}" is not on line ${line} of ${path}`);

			const server = getServer(config.command, ctx.cwd);
			await server.ready;
			const uri = pathToFileURL(file).href;
			// Open and close per call, so the server always sees the file as it is on disk.
			server.send({
				method: "textDocument/didOpen",
				params: { textDocument: { uri, languageId: config.languageId, version: 1, text } },
			});
			let result: unknown;
			try {
				result = await server.request(
					METHODS[operation],
					{
						textDocument: { uri },
						position: { line: line - 1, character },
						...(operation === "references" ? { context: { includeDeclaration: true } } : {}),
					},
					signal,
				);
			} finally {
				server.send({ method: "textDocument/didClose", params: { textDocument: { uri } } });
			}

			let output: string;
			if (operation === "hover") {
				const contents = (result as { contents: HoverText | HoverText[] } | null)?.contents ?? [];
				output = [contents]
					.flat()
					.map((part) => (typeof part === "string" ? part : part.value))
					.join("\n");
			} else {
				const locations = [(result ?? []) as Location | (Location | LocationLink)[]].flat();
				output = locations
					.map((location) => {
						// Wire format: servers answer with either shape.
						const [target, range] =
							"targetUri" in location
								? [location.targetUri, location.targetSelectionRange]
								: [location.uri, location.range];
						const shown = target.startsWith("file:") ? relative(ctx.cwd, fileURLToPath(target)) : target;
						return `${shown}:${range.start.line + 1}:${range.start.character + 1}`;
					})
					.join("\n");
			}
			const { content, truncated } = truncateHead(output);
			const shownText = truncated ? `${content}\n\n[Output truncated]` : content;
			return { content: [{ type: "text", text: shownText || "No results." }], details: undefined };
		},
	});

	pi.on("session_shutdown", () => {
		for (const server of servers.values()) server.kill();
	});
}
