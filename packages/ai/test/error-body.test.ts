// Unit tests for the shared provider error normalizer.

import { getHeapStatistics } from "node:v8";
import { describe, expect, it } from "vitest";
import { ProviderHttpError } from "../src/api/http-sse.ts";
import {
	formatProviderError,
	MAX_PROVIDER_ERROR_BODY_CHARS,
	normalizeProviderError,
	truncateErrorText,
	withCauseDetail,
} from "../src/utils/error-body.ts";
import { collectGarbage } from "./memory-helpers.ts";

describe("normalizeProviderError", () => {
	it("extracts status and parsed body from a provider HTTP error", () => {
		const error = new ProviderHttpError(403, new Headers(), '{"error":"blocked by gateway WAF"}', "Forbidden");

		const norm = normalizeProviderError(error);

		expect(norm.status).toBe(403);
		expect(norm.body).toBe('{"error":"blocked by gateway WAF"}');
		expect(norm.messageCarriesBody).toBe(true);
		expect(norm.message).toBe('403 {"error":"blocked by gateway WAF"}');
	});

	it("preserves the message when it already carries the body", () => {
		const body = JSON.stringify({ error: { code: 403, message: "Permission denied" } });
		const error = Object.assign(new Error(body), { status: 403 });

		const norm = normalizeProviderError(error);

		expect(norm.status).toBe(403);
		expect(norm.body).toBeUndefined();
		expect(norm.messageCarriesBody).toBe(true);
		expect(norm.message).toBe(body);
	});

	it("JSON-stringifies a non-Error thrown value", () => {
		const norm = normalizeProviderError({ reason: "boom" });

		expect(norm.status).toBeUndefined();
		expect(norm.body).toBeUndefined();
		expect(norm.message).toBe('{"reason":"boom"}');
		expect(norm.messageCarriesBody).toBe(false);
	});

	it("treats an empty parsed body object as no body", () => {
		const error = Object.assign(new Error("403 status code (no body)"), {
			status: 403,
			error: {},
		});

		const norm = normalizeProviderError(error);

		expect(norm.body).toBeUndefined();
		expect(norm.messageCarriesBody).toBe(true);
	});

	it("truncates the body at the cap", () => {
		const longBody = "x".repeat(MAX_PROVIDER_ERROR_BODY_CHARS + 50);
		const error = Object.assign(new Error("failed"), {
			status: 500,
			error: { detail: longBody },
		});

		const norm = normalizeProviderError(error);

		expect(norm.body).toContain("... [truncated");
		expect(norm.body?.length).toBeLessThan(longBody.length);
	});

	it("surfaces the parsed body when the message does not contain it", () => {
		const error = Object.assign(new Error("upstream exploded"), {
			status: 500,
			error: { reason: "upstream exploded" },
		});

		const norm = normalizeProviderError(error);

		expect(norm.messageCarriesBody).toBe(false);
		expect(formatProviderError(norm)).toContain('{"reason":"upstream exploded"}');
	});
});

describe("formatProviderError", () => {
	it("surfaces status and body without a prefix", () => {
		const norm = normalizeProviderError(
			new ProviderHttpError(403, new Headers(), '{"error":"blocked by gateway WAF"}', "Forbidden"),
		);

		const formatted = formatProviderError(norm);

		expect(formatted).toBe('403 {"error":"blocked by gateway WAF"}');
	});

	it("applies a provider prefix with status and body", () => {
		const norm = normalizeProviderError(
			new ProviderHttpError(403, new Headers(), '{"error":"blocked by gateway WAF"}', "Forbidden"),
		);

		expect(formatProviderError(norm, "OpenAI API error")).toBe(
			'OpenAI API error (403): {"error":"blocked by gateway WAF"}',
		);
	});

	it("preserves the message (with prefix + status) when it already carries the body", () => {
		const body = JSON.stringify({ error: { message: "Permission denied" } });
		const norm = normalizeProviderError(Object.assign(new Error(body), { status: 403 }));

		expect(formatProviderError(norm, "OpenAI API error")).toBe(`OpenAI API error (403): ${body}`);
	});

	it("returns the bare message for a non-Error value", () => {
		const norm = normalizeProviderError({ reason: "boom" });

		expect(formatProviderError(norm)).toBe('{"reason":"boom"}');
	});
});

// #9265
describe("truncateErrorText", () => {
	it("keeps an excerpt that does not hold the whole body alive", async () => {
		await collectGarbage();
		const before = getHeapStatistics().used_heap_size;
		const kept = (() => {
			const body = "<html>".repeat(1_000_000);
			return truncateErrorText(body, MAX_PROVIDER_ERROR_BODY_CHARS);
		})();
		await collectGarbage();
		expect(kept.startsWith("<html><html>")).toBe(true);
		expect(kept.endsWith(`[truncated ${6_000_000 - MAX_PROVIDER_ERROR_BODY_CHARS} chars]`)).toBe(true);
		// A slice would keep the 6 MB body alive with the excerpt.
		expect(getHeapStatistics().used_heap_size - before).toBeLessThan(1_000_000);
	});
});

describe("connection error cause detail", () => {
	it("appends the deepest cause of a connection error with no status or body", () => {
		const socketError = Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:8080"), { code: "ECONNREFUSED" });
		const fetchError = new TypeError("fetch failed", { cause: socketError });
		const error = new Error("Connection error.", { cause: fetchError });

		expect(formatProviderError(normalizeProviderError(error))).toBe(
			"Connection error.: connect ECONNREFUSED 127.0.0.1:8080",
		);
	});

	it("adds the error code when the cause message lacks it", () => {
		const cause = Object.assign(new Error("other side closed"), { code: "UND_ERR_SOCKET" });
		const error = new Error("Connection error.", { cause });

		expect(withCauseDetail(error)).toBe("Connection error.: other side closed (UND_ERR_SOCKET)");
	});

	it("leaves errors without a cause unchanged", () => {
		expect(withCauseDetail(new Error("Connection error."))).toBe("Connection error.");
	});
});
