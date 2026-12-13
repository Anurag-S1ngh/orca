import type { QueryGoal, ResearchInput } from "../types";

/**
 * Deterministic English searches used when the AI planner is unavailable or
 * returns too few queries for a goal. Ordered from most to least useful.
 */
export function templateQueries(
	input: ResearchInput
): Record<QueryGoal, string[]> {
	const idea = input.idea.trim();
	const region = input.region.trim();
	const customer = input.targetCustomer?.trim() || idea;

	return {
		paid_tool: [
			`${idea} pricing`,
			`${idea} software price per month ${region}`,
			`best ${idea} ${region} comparison`,
			`${idea} reviews`,
			`${customer} software alternatives`,
		],
		paid_person: [
			`${customer} job ad ${region}`,
			`hire freelancer ${idea} ${region}`,
			`${idea} agency rates ${region}`,
		],
		workaround: [
			`${idea} excel spreadsheet template`,
			`how do ${customer} manage this without software forum`,
			`${idea} free alternative reddit`,
		],
		against: [
			`${idea} not worth paying`,
			`${idea} too expensive reddit`,
			`why I cancelled ${idea} subscription`,
			`${idea} startup failed`,
			`do ${customer} really need ${idea}`,
			`${customer} prefer free tools`,
		],
		customers: [
			`number of ${customer} in ${region} statistics`,
			`${idea} market size ${region}`,
			`${customer} ${region} industry report`,
		],
	};
}
