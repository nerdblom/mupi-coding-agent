export interface ChatCompletionsRequestContext {
	url: string;
	headers: Headers;
	body: unknown;
	attempt: number;
}

interface ChatCompletionsMockState {
	lastParams?: unknown;
	lastClientOptions?: unknown;
	chunks?: unknown;
	responseHeaders?: Record<string, string>;
	onRequest?: (context: ChatCompletionsRequestContext) => unknown[] | Response | undefined;
}

interface CapturedClientOptions {
	apiKey?: string;
	baseURL: string;
	defaultHeaders: Record<string, string>;
}

const DEFAULT_CHUNKS = [
	{
		choices: [{ delta: {}, finish_reason: "stop" }],
		usage: {
			prompt_tokens: 1,
			completion_tokens: 1,
			prompt_tokens_details: { cached_tokens: 0 },
			completion_tokens_details: { reasoning_tokens: 0 },
		},
	},
];

export function installChatCompletionsFetchMock(state: ChatCompletionsMockState): void {
	let attempts = 0;
	globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
		attempts++;
		const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
		const headers = new Headers(init?.headers);
		const defaultHeaders: Record<string, string> = {};
		headers.forEach((value, key) => {
			defaultHeaders[key] = value;
		});
		const body: unknown = JSON.parse(String(init?.body ?? "{}"));
		state.lastParams = body;
		const options: CapturedClientOptions = {
			apiKey: headers.get("authorization")?.replace(/^Bearer /, ""),
			baseURL: url.replace(/\/chat\/completions$/, ""),
			defaultHeaders,
		};
		state.lastClientOptions = options;
		const handled = state.onRequest?.({ url, headers, body, attempt: attempts });
		if (handled instanceof Response) return handled;
		const chunks = Array.isArray(handled) ? handled : Array.isArray(state.chunks) ? state.chunks : DEFAULT_CHUNKS;
		const sse = `${chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("")}data: [DONE]\n\n`;
		return new Response(sse, {
			status: 200,
			headers: { "content-type": "text/event-stream", ...state.responseHeaders },
		});
	}) as typeof globalThis.fetch;
}
