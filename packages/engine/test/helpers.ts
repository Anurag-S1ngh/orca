import { MockLanguageModelV4 } from "ai/test";
import type { ModelCandidate } from "../src/models/router";

type GenerateResult = Awaited<ReturnType<MockLanguageModelV4["doGenerate"]>>;

export function textResult(text: string): GenerateResult {
	return {
		content: [{ type: "text", text }],
		finishReason: { unified: "stop", raw: undefined },
		usage: {
			inputTokens: {
				total: 100,
				noCache: 100,
				cacheRead: undefined,
				cacheWrite: undefined,
			},
			outputTokens: { total: 50, text: 50, reasoning: undefined },
		},
		warnings: [],
	};
}

/** A model that answers with each text in turn (or throws when given an Error). */
export function scriptedCandidate(
	answers: (string | Error)[],
	modelId = "mock"
): ModelCandidate {
	let call = 0;
	const model = new MockLanguageModelV4({
		modelId,
		doGenerate: () => {
			const answer = answers[Math.min(call, answers.length - 1)];
			call += 1;
			if (answer instanceof Error) {
				return Promise.reject(answer);
			}
			return Promise.resolve(textResult(answer ?? ""));
		},
	});
	return { provider: "test", modelId, model };
}
