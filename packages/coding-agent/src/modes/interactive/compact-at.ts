/** Parse a compaction trigger value such as `500k`, `500000`, `50%`, or `default`. */
export function parseCompactAtValue(value: string, contextWindow: number): number | undefined {
	const normalized = value.trim().replace(/[,_\s]/g, "");
	if (!normalized || normalized.toLowerCase() === "default") return undefined;
	if (contextWindow <= 0) return undefined;
	const percentMatch = /^(\d+(?:\.\d+)?)%$/.exec(normalized);
	if (percentMatch) {
		const percent = Number(percentMatch[1]);
		if (!Number.isFinite(percent) || percent <= 0 || percent > 100) return undefined;
		const tokens = Math.round((percent / 100) * contextWindow);
		return Number.isSafeInteger(tokens) && tokens > 0 ? Math.min(tokens, contextWindow) : undefined;
	}
	const tokensMatch = /^(\d+(?:\.\d+)?)([km]?)$/i.exec(normalized);
	if (!tokensMatch) return undefined;
	const unit = tokensMatch[2].toLowerCase();
	const multiplier = unit === "k" ? 1_000 : unit === "m" ? 1_000_000 : 1;
	const tokens = Math.round(Number(tokensMatch[1]) * multiplier);
	return Number.isSafeInteger(tokens) && tokens > 0 ? Math.min(tokens, contextWindow) : undefined;
}
