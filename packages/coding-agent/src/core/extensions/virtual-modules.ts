import * as bundledPiAgentCore from "@nerdblom/mupi-agent-core";
import * as bundledPiAiModels from "@nerdblom/mupi-ai/models";
import * as bundledPiAiOauth from "@nerdblom/mupi-ai/oauth";
import * as bundledPiAiProviders from "@nerdblom/mupi-ai/providers/all";
import * as bundledPiTui from "@nerdblom/mupi-tui";
import * as bundledTypebox from "typebox";
import * as bundledTypeboxCompile from "typebox/compile";
import * as bundledTypeboxValue from "typebox/value";
// This import is safe because loader.ts exports are not re-exported from index.ts.
// Extensions can therefore import from mupi.
import * as bundledPiCodingAgent from "../../index.ts";
import * as bundledPiAiExtensionView from "./pi-ai-extension-view.ts";

/** Modules available to extensions in source and compiled binary runtimes. */
export const VIRTUAL_MODULES: Record<string, unknown> = {
	typebox: bundledTypebox,
	"typebox/compile": bundledTypeboxCompile,
	"typebox/value": bundledTypeboxValue,
	"@sinclair/typebox": bundledTypebox,
	"@sinclair/typebox/compile": bundledTypeboxCompile,
	"@sinclair/typebox/value": bundledTypeboxValue,
	"@nerdblom/mupi-agent-core": bundledPiAgentCore,
	"@nerdblom/mupi-tui": bundledPiTui,
	// Extensions resolve the @nerdblom/mupi-ai root to the compat entrypoint (a strict
	// superset of the core entrypoint) plus TypeBox's Type, Static and TSchema:
	// existing extensions using the old global API and @nerdblom/mupi-ai's former TypeBox
	// re-exports keep working.
	"@nerdblom/mupi-ai": bundledPiAiExtensionView,
	"@nerdblom/mupi-ai/compat": bundledPiAiExtensionView,
	"@nerdblom/mupi-ai/models": bundledPiAiModels,
	"@nerdblom/mupi-ai/oauth": bundledPiAiOauth,
	"@nerdblom/mupi-ai/providers/all": bundledPiAiProviders,
	"@nerdblom/mupi-coding-agent": bundledPiCodingAgent,
};
