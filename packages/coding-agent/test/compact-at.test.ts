import { describe, expect, it } from "vitest";
import { parseCompactAtValue } from "../src/modes/interactive/compact-at.ts";

describe("parseCompactAtValue", () => {
	it.each([
		["500k", 500_000],
		["500000", 500_000],
		["500_000", 500_000],
		["500,000", 500_000],
		["0.5m", 500_000],
		["50%", 500_000],
		["1m", 1_000_000],
		["2m", 1_000_000],
		["100%", 1_000_000],
	])("parses and clamps %s for a 1M context window", (input, expected) => {
		expect(parseCompactAtValue(input, 1_000_000)).toBe(expected);
	});

	it("rounds percentages against the given context window", () => {
		expect(parseCompactAtValue("50%", 200_000)).toBe(100_000);
		expect(parseCompactAtValue("33.333%", 3_000)).toBe(1_000);
	});

	it.each(["", "0", "0%", "-1", "101%", "abc", "1x", "500k extra"])("rejects %j", (input) => {
		expect(parseCompactAtValue(input, 1_000_000)).toBeUndefined();
	});

	it("does not parse default and rejects invalid context windows", () => {
		expect(parseCompactAtValue("default", 1_000_000)).toBeUndefined();
		expect(parseCompactAtValue("500k", 0)).toBeUndefined();
	});
});
