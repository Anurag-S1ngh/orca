export type RunStep = "plan" | "search" | "read" | "extract" | "model";
export type RunEventLevel = "info" | "warn" | "error";

export interface RunEvent {
	at: string;
	data?: Record<string, unknown>;
	level: RunEventLevel;
	message: string;
	step: RunStep;
}

/**
 * Append-only log of what the agent did in a run. Feeds the live progress UI,
 * debugging, replay and the AI Disclosure numbers.
 */
export interface RunLog {
	add: (event: Omit<RunEvent, "at">) => void;
}

export class MemoryRunLog implements RunLog {
	readonly events: RunEvent[] = [];

	add(event: Omit<RunEvent, "at">): void {
		this.events.push({ ...event, at: new Date().toISOString() });
	}
}

/** Log that drops everything; handy in tests. */
export const silentLog: RunLog = {
	add() {
		// intentionally empty
	},
};
