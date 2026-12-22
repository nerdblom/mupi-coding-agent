import { formatUserAgent } from "@nerdblom/mupi-ai";

/** pi's `User-Agent` for its own network requests; the same detailed form @nerdblom/mupi-ai sends to providers. */
export function getPiUserAgent(version: string): string {
	return formatUserAgent({ userAgent: "detailed", version });
}
