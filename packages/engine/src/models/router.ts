import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";
import { APICallError, generateText, NoObjectGeneratedError, Output } from "ai";
import type { z } from "zod";
import type { Budget } from "../budget";
import type { RunLog } from "../run-log";

export interface ModelConfig {
	/** Local dev only (paid OpenCode Go). Never passed to the deployed Worker. */
	devOpencodeGoApiKey?: string;
	googleApiKey?: string;
	openrouterApiKey?: string;
}

/**
 * Local development only: DeepSeek V4.1 Flash on the paid OpenCode Go plan.
 * Paid runtime models break the hackathon's Equal Access rule, so the server
 * never passes this key; only the CLI and eval scripts use it.
 */
export const DEV_MODEL = "deepseek-v4.1-flash";
// Created on first use: Workers forbid random values at global scope.
let devSession: string | undefined;

/** Open-weight Gemma 4, free tier only (Equal Access AI Policy). */
export const GEMMA = {
	google: "gemma-4-31b-it",
	/** Smaller MoE on separate capacity; answers when 31B is overloaded. */
	googleFallback: "gemma-4-26b-a4b-it",
	openrouter: "google/gemma-4-31b-it:free",
} as const;

export interface ModelCandidate {
	model: LanguageModel;
	modelId: string;
	provider: "opencode-go" | "google" | "openrouter" | "test";
}

/**
 * Gemma 4 31B, then Gemma 4 26B, on Google AI Studio (the user's own free
 * quota), then Gemma 4 31B on OpenRouter's shared free pool.
 */
export function buildCandidates(config: ModelConfig): ModelCandidate[] {
	const candidates: ModelCandidate[] = [];
	if (config.devOpencodeGoApiKey) {
		devSession ??= `orca-dev-${crypto.randomUUID()}`;
		const go = createOpenAICompatible({
			name: "opencode-go",
			baseURL: "https://opencode.ai/inference/go/v1",
			apiKey: config.devOpencodeGoApiKey,
			supportsStructuredOutputs: true,
			// No thinking: copying and labelling quotes doesn't need it, and it doubles the time.
			transformRequestBody: (body) => ({ ...body, reasoning_effort: "none" }),
			// Go asks clients to identify themselves and send a stable session id.
			headers: {
				"User-Agent": "orca-dev/0.1",
				"x-opencode-session": devSession,
			},
		});
		candidates.push({
			provider: "opencode-go",
			modelId: DEV_MODEL,
			model: go(DEV_MODEL),
		});
	}
	if (config.googleApiKey) {
		const google = createOpenAICompatible({
			name: "google",
			baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
			apiKey: config.googleApiKey,
			// json_schema mode; plain JSON mode leaks Gemma's <thought> text into the answer.
			supportsStructuredOutputs: true,
		});
		candidates.push(
			{
				provider: "google",
				modelId: GEMMA.google,
				model: google(GEMMA.google),
			},
			{
				provider: "google",
				modelId: GEMMA.googleFallback,
				model: google(GEMMA.googleFallback),
			}
		);
	}
	if (config.openrouterApiKey) {
		const openrouter = createOpenAICompatible({
			name: "openrouter",
			baseURL: "https://openrouter.ai/api/v1",
			apiKey: config.openrouterApiKey,
		});
		candidates.push({
			provider: "openrouter",
			modelId: GEMMA.openrouter,
			model: openrouter(GEMMA.openrouter),
		});
	}
	return candidates;
}

export class AllModelsFailedError extends Error {
	readonly attempts: { provider: string; modelId: string; error: string }[];

	constructor(
		attempts: { provider: string; modelId: string; error: string }[]
	) {
		const detail =
			attempts.length === 0
				? "no model is configured (set GOOGLE_API_KEY or OPENROUTER_API_KEY)"
				: attempts
						.map((a) => `${a.provider}/${a.modelId}: ${a.error}`)
						.join("; ");
		super(`All models failed: ${detail}`);
		this.name = "AllModelsFailedError";
		this.attempts = attempts;
	}
}

export interface StructuredRequest<T> {
	budget: Budget;
	candidates: ModelCandidate[];
	instructions: string;
	log: RunLog;
	maxOutputTokens?: number;
	prompt: string;
	schema: z.ZodType<T>;
	/** Per-attempt timeout. */
	timeoutMs?: number;
}

export interface StructuredResult<T> {
	modelId: string;
	object: T;
	provider: string;
}

const MAX_ERROR_CHARS = 300;

function describeError(error: unknown): string {
	if (NoObjectGeneratedError.isInstance(error)) {
		return `${error.message} Raw text: ${error.text ?? ""}`.slice(
			0,
			MAX_ERROR_CHARS
		);
	}
	if (APICallError.isInstance(error)) {
		return `${error.message}: ${error.responseBody ?? ""}`.slice(
			0,
			MAX_ERROR_CHARS
		);
	}
	const message = error instanceof Error ? error.message : String(error);
	return message.slice(0, MAX_ERROR_CHARS);
}

const MAX_ATTEMPTS_PER_MODEL = 2;
const DEFAULT_MAX_OUTPUT_TOKENS = 2000;
// Free Gemma takes 20-30 s per call under load; past 60 s it is usually overloaded, so fall back.
const DEFAULT_TIMEOUT_MS = 60_000;
const TEMPERATURE = 0.2;
/** Rate-limit retries with backoff are handled by the SDK. */
const SDK_RETRIES = 2;

type CandidateOutcome<T> =
	| { ok: true; result: StructuredResult<T> }
	| { ok: false; error: string };

/**
 * One model: one attempt, and if the output does not match the schema, one
 * repair attempt that includes the validation error.
 */
async function tryCandidate<T>(
	candidate: ModelCandidate,
	request: StructuredRequest<T>
): Promise<CandidateOutcome<T>> {
	const { schema, instructions, prompt, budget, log } = request;
	let repairNote = "";
	let lastError = "no attempt made";

	for (let attempt = 1; attempt <= MAX_ATTEMPTS_PER_MODEL; attempt += 1) {
		if (!budget.canUse("aiCalls")) {
			break;
		}
		budget.use("aiCalls");
		try {
			// biome-ignore lint/performance/noAwaitInLoops: the repair attempt depends on the first attempt's error
			const result = await generateText({
				model: candidate.model,
				instructions,
				prompt: repairNote ? `${prompt}\n\n${repairNote}` : prompt,
				output: Output.object({ schema }),
				maxOutputTokens: request.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
				temperature: TEMPERATURE,
				maxRetries: SDK_RETRIES,
				abortSignal: AbortSignal.timeout(
					request.timeoutMs ?? DEFAULT_TIMEOUT_MS
				),
			});
			// Tokens are spent even if the answer turns out unusable.
			budget.addTokens(result.usage.inputTokens, result.usage.outputTokens);
			// Reading the output throws when it was cut off or invalid, so read it before logging success.
			const object = result.output as T;
			log.add({
				step: "model",
				level: "info",
				message: `${candidate.provider}/${candidate.modelId} answered`,
				data: {
					inputTokens: result.usage.inputTokens,
					outputTokens: result.usage.outputTokens,
					attempt,
				},
			});
			return {
				ok: true,
				result: {
					object,
					provider: candidate.provider,
					modelId: candidate.modelId,
				},
			};
		} catch (error) {
			lastError = describeError(error);
			const isSchemaError = NoObjectGeneratedError.isInstance(error);
			log.add({
				step: "model",
				level: "warn",
				message: `${candidate.provider}/${candidate.modelId} failed (attempt ${attempt})`,
				data: { error: lastError, schemaError: isSchemaError },
			});
			if (!isSchemaError) {
				break;
			}
			repairNote = `Your previous answer was rejected: ${lastError}. Return only JSON that matches the schema exactly.`;
		}
	}
	return { ok: false, error: lastError };
}

/**
 * Asks for a Zod-validated object, walking the model chain in order.
 * Every attempt counts against the AI-call budget.
 */
export async function generateStructured<T>(
	request: StructuredRequest<T>
): Promise<StructuredResult<T>> {
	const attempts: { provider: string; modelId: string; error: string }[] = [];

	for (const candidate of request.candidates) {
		if (!request.budget.canUse("aiCalls")) {
			break;
		}
		// biome-ignore lint/performance/noAwaitInLoops: models form a fallback chain and are tried one after another
		const outcome = await tryCandidate(candidate, request);
		if (outcome.ok) {
			return outcome.result;
		}
		attempts.push({
			provider: candidate.provider,
			modelId: candidate.modelId,
			error: outcome.error,
		});
	}

	throw new AllModelsFailedError(attempts);
}
