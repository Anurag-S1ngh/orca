import { z } from "zod";

/** What the founder types on the start screen. */
export const researchInputSchema = z.object({
	idea: z.string().trim().min(5).max(300),
	region: z.string().trim().min(2).max(80),
	targetCustomer: z.string().trim().max(120).optional(),
});
export type ResearchInput = z.infer<typeof researchInputSchema>;

/**
 * Why a search exists. Mirrors the Spend Map boxes plus market sizing.
 * `against` searches look for evidence that customers do NOT pay.
 */
export const QUERY_GOALS = [
	"paid_tool",
	"paid_person",
	"workaround",
	"against",
	"customers",
] as const;
export const queryGoalSchema = z.enum(QUERY_GOALS);
export type QueryGoal = z.infer<typeof queryGoalSchema>;

export const plannedQuerySchema = z.object({
	id: z.string(),
	goal: queryGoalSchema,
	query: z.string().min(3).max(200),
	/** ISO 639-1 code of the query text, e.g. "fr". */
	language: z.string().min(2).max(5),
	rationale: z.string().max(240),
	/** Added later by "Search harder against this idea"; uses the counter budgets. */
	counter: z.boolean().optional(),
});
export type PlannedQuery = z.infer<typeof plannedQuerySchema>;

export const queryPlanSchema = z.object({
	marketLanguage: z.string().min(2).max(5),
	queries: z.array(plannedQuerySchema),
	/** "model" when an AI wrote the plan, "template" when we fell back to fixed templates. */
	source: z.enum(["model", "template"]),
	modelId: z.string().optional(),
	warnings: z.array(z.string()),
});
export type QueryPlan = z.infer<typeof queryPlanSchema>;

export const searchResultSchema = z.object({
	url: z.string().url(),
	title: z.string(),
	snippet: z.string(),
	provider: z.string(),
	queryId: z.string(),
	rank: z.number().int().nonnegative(),
	/** Full page text when the provider returns it (Tavily does), saving a fetch. */
	rawContent: z.string().optional(),
	publishedDate: z.string().optional(),
});
export type SearchResult = z.infer<typeof searchResultSchema>;

export const pageTextSchema = z.object({
	url: z.string().url(),
	title: z.string(),
	text: z.string(),
	/** Where the text came from: the search provider, or our own fetch + HTML clean-up. */
	source: z.enum(["search_provider", "fetched"]),
	truncated: z.boolean(),
	queryIds: z.array(z.string()),
	publishedDate: z.string().optional(),
});
export type PageText = z.infer<typeof pageTextSchema>;

export const pageFailureSchema = z.object({
	url: z.string(),
	reason: z.string(),
});
export type PageFailure = z.infer<typeof pageFailureSchema>;
