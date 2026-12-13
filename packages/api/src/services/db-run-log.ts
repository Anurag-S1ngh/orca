import type { Database } from "@orca/db";
import { runEvents } from "@orca/db/schema/index";
import { MemoryRunLog } from "@orca/engine";

const INSERT_CHUNK = 50;

/** Collects events during a step, then writes them to the run log in one go. */
export class DbRunLog extends MemoryRunLog {
	async flush(db: Database, runId: string): Promise<void> {
		const rows = this.events.splice(0).map((e) => ({
			runId,
			at: e.at,
			step: e.step,
			level: e.level,
			message: e.message,
			data: e.data ?? null,
		}));
		for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
			// biome-ignore lint/performance/noAwaitInLoops: events are written in order so their ids follow the timeline
			await db.insert(runEvents).values(rows.slice(i, i + INSERT_CHUNK));
		}
	}
}
