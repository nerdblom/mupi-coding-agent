import type { BranchSummaryMessage } from "../../../core/messages.ts";
import { SummaryMessageComponent } from "./summary-message.ts";

/** Component that renders a branch summary message with collapsed/expanded state. */
export class BranchSummaryMessageComponent extends SummaryMessageComponent<BranchSummaryMessage> {
	protected getText() {
		return { label: "branch", header: "Branch Summary", collapsed: "Branch summary" };
	}
}
