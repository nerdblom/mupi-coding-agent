// Wire types for the Anthropic Messages API, covering the fields pi reads and writes.

export type AnthropicEffort = "low" | "medium" | "high" | "xhigh" | "max";
export type AnthropicThinkingDisplay = "summarized" | "omitted";

export interface CacheControlEphemeral {
	type: "ephemeral";
	ttl?: "1h";
}

export interface AnthropicTextBlock {
	type: "text";
	text: string;
	cache_control?: CacheControlEphemeral;
}

export interface AnthropicImageBlock {
	type: "image";
	source: {
		type: "base64";
		media_type: "image/jpeg" | "image/png" | "image/gif" | "image/webp";
		data: string;
	};
	cache_control?: CacheControlEphemeral;
}

export interface AnthropicToolUseBlock {
	type: "tool_use";
	id: string;
	name: string;
	input: Record<string, unknown>;
	cache_control?: CacheControlEphemeral;
}

export interface AnthropicToolResultBlock {
	type: "tool_result";
	tool_use_id: string;
	content: string | ContentBlockParam[];
	is_error?: boolean;
	cache_control?: CacheControlEphemeral;
}

export interface AnthropicThinkingBlock {
	type: "thinking";
	thinking: string;
	signature: string;
}

export interface AnthropicRedactedThinkingBlock {
	type: "redacted_thinking";
	data: string;
}

export interface AnthropicToolRemovalBlock {
	type: "tool_removal";
	tool: { type: "tool_reference"; name: string };
	cache_control?: CacheControlEphemeral;
}

export interface AnthropicToolAdditionBlock {
	type: "tool_addition";
	tool: { type: "tool_definition"; definition: BetaTool };
	cache_control?: CacheControlEphemeral;
}

export type ContentBlockParam =
	| AnthropicTextBlock
	| AnthropicImageBlock
	| AnthropicToolUseBlock
	| AnthropicToolResultBlock
	| AnthropicThinkingBlock
	| AnthropicRedactedThinkingBlock
	| AnthropicToolRemovalBlock
	| AnthropicToolAdditionBlock;

export interface MessageParam {
	role: "user" | "assistant" | "system";
	content: string | ContentBlockParam[];
	output_config?: { effort?: AnthropicEffort };
}

export interface BetaTool {
	type?: string;
	name: string;
	description?: string;
	input_schema: Record<string, unknown>;
	eager_input_streaming?: boolean;
	strict?: boolean;
	cache_control?: CacheControlEphemeral;
	defer_loading?: boolean;
}

export interface AnthropicThinkingConfig {
	type: "enabled" | "disabled" | "adaptive";
	budget_tokens?: number;
	display?: AnthropicThinkingDisplay;
	block_binding?: { prefix_mismatch_behavior: "drop_block" };
}

export interface MessageCreateParamsStreaming {
	model: string;
	messages: MessageParam[];
	max_tokens: number;
	stream: true;
	system?: AnthropicTextBlock[];
	tools?: BetaTool[];
	temperature?: number;
	thinking?: AnthropicThinkingConfig;
	output_config?: { effort?: AnthropicEffort };
	metadata?: { user_id?: string };
	tool_choice?: { type: "auto" | "any" | "none" } | { type: "tool"; name: string };
	fallbacks?: { model: string }[];
	betas?: string[];
}

export interface AnthropicUsage {
	input_tokens?: number | null;
	output_tokens?: number | null;
	cache_read_input_tokens?: number | null;
	cache_creation_input_tokens?: number | null;
	cache_creation?: { ephemeral_1h_input_tokens?: number | null };
	output_tokens_details?: { thinking_tokens?: number | null };
}

export interface InputTransformation {
	type?: string;
	path?: string;
	reason?: string;
}

export interface RefusalStopDetails {
	explanation?: string;
}

export type BetaStopReason = string;

export type RawMessageStreamEvent =
	| {
			type: "message_start";
			message: {
				id: string;
				model: string;
				usage: AnthropicUsage;
				input_transformations?: InputTransformation[];
			};
	  }
	| {
			type: "content_block_start";
			index: number;
			content_block:
				| { type: "text"; text?: string }
				| { type: "thinking"; thinking?: string; signature?: string }
				| { type: "redacted_thinking"; data: string }
				| { type: "tool_use"; id: string; name: string; input: Record<string, unknown> }
				| { type: "fallback" };
	  }
	| {
			type: "content_block_delta";
			index: number;
			delta:
				| { type: "text_delta"; text: string }
				| { type: "thinking_delta"; thinking: string }
				| { type: "input_json_delta"; partial_json: string }
				| { type: "signature_delta"; signature: string };
	  }
	| { type: "content_block_stop"; index: number }
	| {
			type: "message_delta";
			delta: { stop_reason?: BetaStopReason; stop_details?: RefusalStopDetails | null };
			usage?: AnthropicUsage;
			input_transformations?: InputTransformation[];
	  }
	| { type: "message_stop" };
