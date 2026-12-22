// Shared normalization for provider HTTP errors.

import { ownedSlice } from "./text.ts";

export const MAX_PROVIDER_ERROR_BODY_CHARS = 4000;

export interface NormalizedProviderError {
	/** HTTP status code, when one could be extracted. */
	status?: number;
	/** Raw HTTP body reason, already trimmed and truncated to the cap. */
	body?: string;
	/** `error.message`, or `safeJsonStringify(error)` for a non-`Error` throw. */
	message: string;
	/** True when `message` already contains the body (no separate body to add). */
	messageCarriesBody: boolean;
}

type ProviderErrorShape = Error & {
	status?: unknown;
	error?: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normalizeProviderError(error: unknown): NormalizedProviderError {
	if (!(error instanceof Error)) {
		return { message: safeJsonStringify(error), messageCarriesBody: false };
	}

	const providerError = error as ProviderErrorShape;
	const status = typeof providerError.status === "number" ? providerError.status : undefined;
	const body =
		isRecord(providerError.error) && Object.keys(providerError.error).length > 0
			? truncateErrorText(safeJsonStringify(providerError.error), MAX_PROVIDER_ERROR_BODY_CHARS)
			: undefined;
	const messageCarriesBody = body === undefined || error.message.includes(body);
	const message = status === undefined && body === undefined ? withCauseDetail(error) : error.message;

	return { status, body, message, messageCarriesBody } satisfies NormalizedProviderError;
}

const MAX_CAUSE_DEPTH = 5;

/**
 * Connection-level failures carry no status or body, and transports replace the
 * reason with a generic message. The real reason sits in the `cause` chain,
 * often two levels deep (fetch's "fetch failed" wraps `connect ECONNREFUSED`).
 * Append the deepest cause so callers that surface only the message keep the reason.
 */
export function withCauseDetail(error: Error): string {
	let deepest: Error | undefined;
	let current: unknown = error.cause;
	for (let depth = 0; depth < MAX_CAUSE_DEPTH && current instanceof Error; depth++) {
		deepest = current;
		current = current.cause;
	}
	if (!deepest) return error.message;
	let detail = (deepest.message || deepest.name).trim();
	const code = (deepest as Error & { code?: unknown }).code;
	if ((typeof code === "string" || typeof code === "number") && !detail.includes(String(code))) {
		detail = detail ? `${detail} (${code})` : String(code);
	}
	if (!detail || error.message.includes(detail)) return error.message;
	return error.message ? `${error.message}: ${detail}` : detail;
}

/**
 * Compose a display string from a normalized error. When the message already
 * carries the body or no body/status was extracted, the message is returned
 * unchanged; otherwise the status and body are surfaced.
 */
export function formatProviderError(norm: NormalizedProviderError, prefix?: string): string {
	if (norm.messageCarriesBody || norm.status === undefined || norm.body === undefined) {
		if (prefix !== undefined && norm.status !== undefined) {
			const statusPrefix = `${norm.status} `;
			const detail = norm.message.startsWith(statusPrefix) ? norm.message.slice(statusPrefix.length) : norm.message;
			return `${prefix} (${norm.status}): ${detail}`;
		}
		return norm.message;
	}
	return prefix !== undefined ? `${prefix} (${norm.status}): ${norm.body}` : `${norm.status}: ${norm.body}`;
}

export function truncateErrorText(text: string, maxChars: number): string {
	if (text.length <= maxChars) return text;
	return `${ownedSlice(text, 0, maxChars)}... [truncated ${text.length - maxChars} chars]`;
}

export function safeJsonStringify(value: unknown): string {
	try {
		const serialized = JSON.stringify(value);
		return serialized === undefined ? String(value) : serialized;
	} catch {
		return String(value);
	}
}
