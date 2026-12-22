// Wire types for the OpenAI Chat Completions and Responses APIs. They cover the
// fields pi reads and writes, without depending on the vendor SDK.

export interface CacheControlEphemeral {
	type: "ephemeral";
	ttl?: string;
}

// =============================================================================
// Chat Completions
// =============================================================================

export interface ChatCompletionContentPartText {
	type: "text";
	text: string;
	cache_control?: CacheControlEphemeral;
}

export interface ChatCompletionContentPartImage {
	type: "image_url";
	image_url: { url: string };
}

export type ChatCompletionContentPart = ChatCompletionContentPartText | ChatCompletionContentPartImage;

export interface ChatCompletionSystemMessageParam {
	role: "system";
	content: string | ChatCompletionContentPart[];
	tools?: ChatCompletionTool[];
}

export interface ChatCompletionDeveloperMessageParam {
	role: "developer";
	content: string | ChatCompletionContentPart[];
}

export interface ChatCompletionAssistantMessageParam {
	role: "assistant";
	content?: string | ChatCompletionContentPart[] | null;
	tool_calls?: ChatCompletionMessageToolCall[];
}

export interface ChatCompletionToolMessageParam {
	role: "tool";
	content: string | ChatCompletionContentPart[];
	tool_call_id: string;
	name?: string;
}

export interface ChatCompletionUserMessageParam {
	role: "user";
	content: string | ChatCompletionContentPart[];
}

export type ChatCompletionMessageParam =
	| ChatCompletionSystemMessageParam
	| ChatCompletionDeveloperMessageParam
	| ChatCompletionAssistantMessageParam
	| ChatCompletionToolMessageParam
	| ChatCompletionUserMessageParam;

export interface ChatCompletionMessageToolCall {
	id: string;
	type: "function" | "custom";
	function?: { name: string; arguments: string };
	custom?: { name: string; input: string };
}

export interface ChatCompletionFunctionTool {
	type: "function";
	function: {
		name: string;
		description?: string;
		parameters?: Record<string, unknown>;
		strict?: boolean;
	};
	cache_control?: CacheControlEphemeral;
}

export interface ChatCompletionCustomTool {
	type: "custom";
	custom: {
		name: string;
		description?: string;
		format: Record<string, unknown>;
	};
	cache_control?: CacheControlEphemeral;
}

export type ChatCompletionTool = ChatCompletionFunctionTool | ChatCompletionCustomTool;

export type ChatCompletionToolChoiceOption =
	| "none"
	| "auto"
	| "required"
	| string
	| { type: "function"; function: { name: string } }
	| { type: string; [key: string]: unknown };

export interface ChatCompletionCreateParamsStreaming {
	model: string;
	messages: ChatCompletionMessageParam[];
	stream: true;
	stream_options?: { include_usage?: boolean };
	prompt_cache_key?: string;
	prompt_cache_retention?: string;
	store?: boolean;
	max_tokens?: number;
	max_completion_tokens?: number;
	temperature?: number;
	tools?: ChatCompletionTool[];
	tool_choice?: ChatCompletionToolChoiceOption;
}

export interface ChatCompletionUsage {
	prompt_tokens?: number;
	completion_tokens?: number;
	total_tokens?: number;
	cached_tokens?: number;
	prompt_cache_hit_tokens?: number;
	prompt_cache_miss_tokens?: number;
	prompt_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number };
	completion_tokens_details?: { reasoning_tokens?: number };
	reasoning_tokens?: number;
	[key: string]: unknown;
}

export interface ChatCompletionToolCallDelta {
	index?: number;
	id?: string;
	type?: string;
	function?: { name?: string; arguments?: string };
	custom?: { name?: string; input?: string };
}

export interface ChatCompletionDelta {
	role?: string;
	content?: string | null;
	tool_calls?: ChatCompletionToolCallDelta[];
	reasoning?: string;
	reasoning_content?: string;
	reasoning_details?: unknown[];
	reasoning_opaque?: string;
	[key: string]: unknown;
}

export interface ChatCompletionChunk {
	id?: string;
	model?: string;
	usage?: ChatCompletionUsage;
	choices?: Array<{
		index?: number;
		delta?: ChatCompletionDelta;
		finish_reason?: string | null;
		usage?: ChatCompletionUsage;
		[key: string]: unknown;
	}>;
	[key: string]: unknown;
}

// =============================================================================
// Responses
// =============================================================================

export type ResponseInputItem = Record<string, unknown> & {
	type?: string;
	role?: string;
	content?: unknown;
};

export type ResponseInput = ResponseInputItem[];

export interface ResponseInputText {
	type: "input_text";
	text: string;
}

export interface ResponseInputImage {
	type: "input_image";
	detail?: "auto" | "low" | "high";
	image_url: string;
}

export type ResponseInputContent = ResponseInputText | ResponseInputImage;

export type ResponseReasoningItem = Record<string, unknown> & {
	type: "reasoning";
	id?: string;
	summary?: Array<{ text?: string }>;
	content?: Array<{ text?: string }>;
	encrypted_content?: string;
};

export interface ResponseFunctionTool {
	type: "function";
	name: string;
	description?: string;
	parameters?: Record<string, unknown>;
	strict?: boolean | null;
	defer_loading?: boolean;
}

export interface ResponseCustomTool {
	type: "custom";
	name: string;
	description?: string;
	format?: Record<string, unknown>;
	defer_loading?: boolean;
}

export type ResponseTool = ResponseFunctionTool | ResponseCustomTool;
export type OpenAITool = ResponseTool;

export type ResponseServiceTier = "auto" | "default" | "flex" | "priority" | "fast";
export type ResponseToolChoice = string | Record<string, unknown>;

export type ResponseReasoningEffort = "none" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max";

export interface ResponseCreateParamsStreaming {
	model: string;
	input: ResponseInput;
	stream: true;
	prompt_cache_key?: string;
	prompt_cache_retention?: "24h";
	prompt_cache_options?: { mode?: "explicit"; ttl?: string };
	store?: boolean;
	max_output_tokens?: number;
	temperature?: number;
	service_tier?: ResponseServiceTier;
	tools?: ResponseTool[];
	tool_choice?: ResponseToolChoice;
	reasoning?: { effort?: ResponseReasoningEffort; summary?: string | null };
	include?: string[];
}

export type ResponseStatus = "completed" | "failed" | "in_progress" | "cancelled" | "queued" | "incomplete";

export interface ResponseOutputMessage {
	type: "message";
	id: string;
	role?: string;
	status?: string;
	phase?: "commentary" | "final_answer" | null;
	content?: Array<{ type?: string; text?: string; refusal?: string; annotations?: unknown[] }>;
}

export interface ResponseOutputContentPart {
	type?: string;
	text?: string;
	refusal?: string;
	annotations?: unknown[];
}

export type ResponseOutputItem =
	| {
			type: "message";
			id: string;
			role?: string;
			status?: string;
			phase?: "commentary" | "final_answer" | null;
			content?: ResponseOutputContentPart[];
	  }
	| {
			type: "reasoning";
			id: string;
			summary?: Array<{ text?: string }>;
			content?: Array<{ text?: string }>;
			encrypted_content?: string;
	  }
	| {
			type: "function_call";
			id: string;
			call_id: string;
			name: string;
			arguments?: string;
			namespace?: string;
	  }
	| {
			type: "custom_tool_call";
			id: string;
			call_id: string;
			name: string;
			input?: string;
			namespace?: string;
	  };

export interface ResponseInputTransformation {
	type?: string;
	id?: string;
	action?: string;
	reason?: string;
}

export interface Response {
	id?: string;
	status?: ResponseStatus;
	output?: ResponseOutputItem[];
	service_tier?: ResponseServiceTier;
	error?: { code?: string | null; message?: string | null } | null;
	incomplete_details?: { reason?: string | null } | null;
	input_transformations?: ResponseInputTransformation[];
	usage?: {
		input_tokens?: number;
		output_tokens?: number;
		total_tokens?: number;
		input_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number };
		output_tokens_details?: { reasoning_tokens?: number };
	};
}

export type ResponseStreamEvent =
	| { type: "response.created"; response: Response & { id: string } }
	| { type: "response.output_item.added"; output_index: number; item: ResponseOutputItem }
	| { type: "response.reasoning_summary_text.delta"; output_index: number; delta: string }
	| { type: "response.reasoning_summary_part.done"; output_index: number }
	| { type: "response.reasoning_text.delta"; output_index: number; delta: string }
	| { type: "response.output_text.delta"; output_index: number; delta: string }
	| { type: "response.refusal.delta"; output_index: number; delta: string }
	| { type: "response.function_call_arguments.delta"; output_index: number; delta: string }
	| { type: "response.function_call_arguments.done"; output_index: number; arguments: string }
	| { type: "response.custom_tool_call_input.delta"; output_index: number; delta: string }
	| { type: "response.custom_tool_call_input.done"; output_index: number; input: string }
	| { type: "response.output_item.done"; output_index: number; item: ResponseOutputItem }
	| { type: "response.completed"; response: Response }
	| { type: "response.incomplete"; response: Response }
	| {
			type: "response.failed";
			response?: {
				status?: ResponseStatus;
				error?: { code?: string | null; message?: string | null } | null;
				incomplete_details?: { reason?: string | null } | null;
			};
	  }
	| { type: "error"; code?: string | null; message?: string };

export type ResponseConfigurationUpdateItemParam = Record<string, unknown> & {
	type: "configuration_update";
	reasoning: { effort: ResponseReasoningEffort };
};
