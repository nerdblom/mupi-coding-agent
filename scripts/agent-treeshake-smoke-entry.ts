import { Agent } from "@nerdblom/mupi-agent-core";
import { createModels } from "@nerdblom/mupi-ai";
import { minimaxProvider } from "@nerdblom/mupi-ai/providers/minimax";

const models = createModels();
models.setProvider(minimaxProvider());
const model = models.getModel("minimax", "MiniMax-M3");
if (!model) throw new Error("MiniMax smoke-test model not found");

export const agent = new Agent({
	initialState: { model },
	streamFn: models.streamSimple.bind(models),
});
