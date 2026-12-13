import { z } from "zod";

/** How customers handle the problem today: the four Spend Map boxes. */
export const SPEND_BOXES = [
	"paid_tool",
	"paid_person",
	"free_workaround",
	"nothing",
] as const;
export const SOURCE_TYPES = [
	"pricing_page",
	"review",
	"job_ad",
	"public_tender",
	"forum",
	"news",
	"report",
	"other",
] as const;
export const STRENGTHS = ["strong", "medium", "weak"] as const;

export const evidenceSchema = z.object({
	id: z.string(),
	url: z.string(),
	/** The page's own wording, set by the quote check, never by the model. */
	quote: z.string(),
	sourceType: z.enum(SOURCE_TYPES),
	spendBox: z.enum(SPEND_BOXES),
	/** "for": supports "they already pay". "against": contradicts it. */
	stance: z.enum(["for", "against"]),
	/** True when the source is about the founder's target customer, not a neighbouring market. */
	aboutTargetCustomer: z.boolean(),
	segment: z.string().optional(),
	price: z
		.object({
			amount: z.number(),
			currency: z.string(),
			period: z.string(),
		})
		.optional(),
	/** Set by code rules, never by the model. */
	strength: z.enum(STRENGTHS),
	publishedDate: z.string().optional(),
	queryIds: z.array(z.string()),
});
export type Evidence = z.infer<typeof evidenceSchema>;
export type Strength = (typeof STRENGTHS)[number];
