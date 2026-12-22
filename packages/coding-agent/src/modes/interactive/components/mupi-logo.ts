import { isAppleTerminalSession } from "@nerdblom/mupi-tui";
import { theme } from "../theme/theme.ts";

const MUPI_LOGO = ["██   ███████", "██   ██   ██", "██   ██   ██", "███████   ██", "██", "██"];
const LOGO_WIDTH = Math.max(...MUPI_LOGO.map((line) => line.length));

/**
 * The mupi logo: 12 cells wide and 6 lines tall.
 *
 *   ██   ███████
 *   ██   ██   ██
 *   ██   ██   ██
 *   ███████   ██
 *   ██
 *   ██
 *
 * Lines are padded to a common width so the version and key hints align on the
 * first and last logo lines.
 */
export function mupiLogoLines(): string[] {
	return MUPI_LOGO.map((line) => theme.fg("accent", line.padEnd(LOGO_WIDTH)));
}

/**
 * Whether the terminal renders the block logo correctly. Apple Terminal draws gaps between rows, so it
 * gets the text wordmark instead.
 */
export function supportsMupiLogo(): boolean {
	return !isAppleTerminalSession();
}

/** Text fallback for the logo. */
export function mupiWordmark(): string {
	return theme.fg("accent", "mupi");
}
