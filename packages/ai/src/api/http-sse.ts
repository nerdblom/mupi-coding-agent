import type { FetchFunction, ProviderHeaders } from "../types.ts";
import { headersToRecord } from "../utils/headers.ts";
import { type ServerSentEvent, SseDecoder } from "../utils/sse.ts";

export type HttpErrorStyle = "openai" | "anthropic";

/** HTTP error shape shared by the retry helper and `normalizeProviderError`. */
export class ProviderHttpError extends Error {
	status: number;
	statusText: string;
	headers: Headers;
	body: string;
	error: unknown;
	type: string | undefined;

	constructor(status: number, headers: Headers, body: string, statusText: string, style: HttpErrorStyle = "openai") {
		const parsed = parseJsonObject(body);
		const nested = parsed && isRecord(parsed.error) ? parsed.error : parsed;
		const msgBase =
			style === "anthropic"
				? parsed?.message !== undefined
					? typeof parsed.message === "string"
						? parsed.message
						: JSON.stringify(parsed.message)
					: parsed
						? JSON.stringify(parsed)
						: statusText
				: nested && typeof nested.message === "string"
					? nested.message
					: nested
						? JSON.stringify(nested)
						: statusText;
		const message = status && msgBase ? `${status} ${msgBase}` : status ? `${status} status code (no body)` : msgBase;
		super(message);
		this.name = "ProviderHttpError";
		this.status = status;
		this.statusText = statusText;
		this.headers = headers;
		this.body = body;
		this.error = style === "anthropic" ? parsed : (nested ?? parsed);
		this.type =
			nested && typeof nested.type === "string"
				? nested.type
				: parsed && typeof parsed.type === "string"
					? parsed.type
					: undefined;
	}
}

function parseJsonObject(text: string): Record<string, unknown> | undefined {
	if (!text) return undefined;
	try {
		const parsed: unknown = JSON.parse(text);
		return isRecord(parsed) ? parsed : undefined;
	} catch {
		return undefined;
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Apply provider headers in order; a null value removes the header. */
export function applyProviderHeaders(headers: Headers, ...sources: (ProviderHeaders | undefined)[]): void {
	for (const source of sources) {
		if (!source) continue;
		for (const [name, value] of Object.entries(source)) {
			if (value === null) headers.delete(name);
			else headers.set(name, value);
		}
	}
}

export interface PostSseOptions {
	headers: Headers;
	body: unknown;
	fetch?: FetchFunction;
	signal?: AbortSignal;
	timeoutMs?: number;
	apiLabel: string;
	style?: HttpErrorStyle;
}

/** POST a JSON request and return the response once headers arrive; non-2xx responses throw ProviderHttpError. */
export async function postSseRequest(url: string, options: PostSseOptions): Promise<Response> {
	const controller = new AbortController();
	const onAbort = () => controller.abort(options.signal?.reason);
	let timeout: ReturnType<typeof setTimeout> | undefined;
	let timedOut = false;
	if (options.signal) {
		if (options.signal.aborted) controller.abort(options.signal.reason);
		else options.signal.addEventListener("abort", onAbort, { once: true });
	}
	if (options.timeoutMs !== undefined) {
		timeout = setTimeout(() => {
			timedOut = true;
			controller.abort();
		}, options.timeoutMs);
	}
	let response: Response;
	try {
		response = await (options.fetch ?? globalThis.fetch)(url, {
			method: "POST",
			headers: options.headers,
			body: JSON.stringify(options.body),
			signal: controller.signal,
		});
	} catch (error) {
		options.signal?.removeEventListener("abort", onAbort);
		if (timedOut && !options.signal?.aborted) {
			const timeoutError = new Error(`${options.apiLabel} response headers timed out after ${options.timeoutMs}ms`);
			Object.assign(timeoutError, { status: undefined, headers: undefined });
			throw timeoutError;
		}
		if (error instanceof Error && !("status" in error)) {
			const wrapped = new Error(error.message, { cause: error });
			Object.assign(wrapped, { status: undefined, headers: undefined });
			throw wrapped;
		}
		throw error;
	} finally {
		if (timeout !== undefined) clearTimeout(timeout);
	}
	if (!response.ok) {
		let body: string;
		try {
			body = await response.text();
		} finally {
			options.signal?.removeEventListener("abort", onAbort);
		}
		throw new ProviderHttpError(response.status, response.headers, body, response.statusText, options.style);
	}
	return response;
}

/** Iterate server-sent events, cancelling the body reader on abort or early exit. */
export async function* iterateSseEvents(response: Response, signal?: AbortSignal): AsyncGenerator<ServerSentEvent> {
	if (!response.body) throw new Error("Response has no body");
	const reader = response.body.getReader();
	const decoder = new SseDecoder();
	const onAbort = () => {
		void reader.cancel().catch(() => {});
	};
	signal?.addEventListener("abort", onAbort, { once: true });
	try {
		while (true) {
			if (signal?.aborted) throw new Error("Request was aborted");
			const { value, done } = await reader.read();
			if (signal?.aborted) throw new Error("Request was aborted");
			if (done) {
				for (const event of decoder.end()) yield event;
				return;
			}
			for (const event of decoder.push(value)) yield event;
		}
	} finally {
		signal?.removeEventListener("abort", onAbort);
		try {
			await reader.cancel();
		} catch {}
		try {
			reader.releaseLock();
		} catch {}
	}
}

/** Parse `data:` payloads of an SSE response as JSON, stopping at `[DONE]`. */
export async function* iterateJsonSse<T>(response: Response, signal?: AbortSignal): AsyncGenerator<T> {
	for await (const event of iterateSseEvents(response, signal)) {
		if (event.data === "[DONE]") return;
		if (event.data.length > 0) yield JSON.parse(event.data) as T;
	}
}

/** Request and response metadata passed to `onResponse`. */
export function providerResponse(response: Response): { status: number; headers: Record<string, string> } {
	return { status: response.status, headers: headersToRecord(response.headers) };
}
