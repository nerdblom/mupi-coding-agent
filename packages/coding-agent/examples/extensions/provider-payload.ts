import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { type ExtensionAPI, getAgentDir } from "@nerdblom/mupi-coding-agent";

// Contains full conversations. Kept out of the project so it is not committed by accident.
const logFile = join(getAgentDir(), "provider-payload.log");

export default function (pi: ExtensionAPI) {
	pi.on("before_provider_request", (event) => {
		appendFileSync(logFile, `${JSON.stringify(event.payload, null, 2)}\n\n`, { mode: 0o600 });

		// Optional: replace the payload instead of only logging it.
		// return { ...event.payload, temperature: 0 };
	});

	pi.on("after_provider_response", (event) => {
		appendFileSync(logFile, `[${event.status}] ${JSON.stringify(event.headers)}\n\n`, { mode: 0o600 });
	});
}
