import type { CompactionSummaryMessage } from "../../../core/messages.ts";
import { SummaryMessageComponent } from "./summary-message.ts";

/** Component that renders a compaction summary message with collapsed/expanded state. */
export class CompactionSummaryMessageComponent extends SummaryMessageComponent<CompactionSummaryMessage> {
	protected getText() {
		const tokens = this.message.tokensBefore.toLocaleString();
		return {
			label: "compaction",
			header: `Compacted from ${tokens} tokens`,
			collapsed: `Compacted from ${tokens} tokens`,
		};
	}
}
