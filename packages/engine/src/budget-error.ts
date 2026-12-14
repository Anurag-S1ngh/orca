export type BudgetResource =
	| "searches"
	| "counterSearches"
	| "pages"
	| "counterPages"
	| "aiCalls";

export class BudgetExceededError extends Error {
	readonly resource: BudgetResource;

	constructor(resource: BudgetResource, limit: number) {
		super(`Budget limit reached: ${resource} (max ${limit} per run)`);
		this.name = "BudgetExceededError";
		this.resource = resource;
	}
}
