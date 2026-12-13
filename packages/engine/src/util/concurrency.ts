/** Runs `fn` over `items` with at most `limit` promises in flight, keeping input order. */
export async function mapWithConcurrency<T, R>(
	items: readonly T[],
	limit: number,
	fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
	const results = new Array<R>(items.length);
	let next = 0;
	const worker = async () => {
		while (next < items.length) {
			const index = next;
			next += 1;
			// biome-ignore lint/performance/noAwaitInLoops: each worker handles one item at a time; parallelism comes from running `limit` workers
			results[index] = await fn(items[index] as T, index);
		}
	};
	await Promise.all(
		Array.from({ length: Math.min(limit, items.length) }, worker)
	);
	return results;
}
