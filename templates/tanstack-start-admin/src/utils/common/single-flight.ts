/**
 * Creates a single-flight runner: concurrent calls with the same key share one running promise.
 * The key is released as soon as the promise settles, so a later call starts a new run.
 * @returns An object with `run(key, fn)`.
 */
export function newSingleFlight<T>() {
	const inflight = new Map<string, Promise<T>>();

	return {
		/**
		 * Runs `fn` unless a run for `key` is already in progress, in which case that run is shared.
		 * @param key Identifies the work (e.g. the refresh token being rotated).
		 * @param fn Starts the work.
		 * @returns The shared promise.
		 */
		run(key: string, fn: () => Promise<T>): Promise<T> {
			const running = inflight.get(key);
			if (running) return running;

			const promise = fn().finally(() => {
				inflight.delete(key);
			});
			inflight.set(key, promise);
			return promise;
		},
	};
}
