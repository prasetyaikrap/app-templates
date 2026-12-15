// Why a save failed: conflict = someone else saved first (nothing more is saved: the page has to reload), rejected =
// the server refused this document (dropped; the next change tries again; `detail` says why), failed = anything else
// (retried)
export class AutosaveError extends Error {
	constructor(
		readonly kind: "conflict" | "rejected" | "failed",
		message: string,
		readonly detail?: unknown,
	) {
		super(message);
	}
}

export type AutosaveState =
	| { status: "saved" }
	| { status: "pending" }
	| { status: "saving" }
	| { status: "error"; message: string }
	| { status: "conflict" }
	| { status: "rejected"; detail?: unknown };

// `version` is the version of the document that was opened; `save` saves the document made from `version`, resolving to
// the new version; `delayMs` is the wait after the last change before saving and `retryMs` the wait before trying a
// failed save again
export type AutosaveOptions<TDocument> = {
	version: number;
	save: (document: TDocument, version: number) => Promise<number>;
	onState: (state: AutosaveState) => void;
	delayMs?: number;
	retryMs?: number;
};

export const AUTOSAVE_DELAY_MS = 1000;
export const AUTOSAVE_RETRY_MS = 5000;

// The autosave queue, without React: the whole document is saved a moment after the last change, one save at a time,
// each from the version the save before returned. Edits made while a save is on its way are sent right after it, as
// one save of the latest document
export function createAutosave<TDocument>({
	version: openedVersion,
	save,
	onState,
	delayMs = AUTOSAVE_DELAY_MS,
	retryMs = AUTOSAVE_RETRY_MS,
}: AutosaveOptions<TDocument>) {
	let version = openedVersion;
	// the latest document not sent yet
	let pending: { document: TDocument } | null = null;
	let saving = false;
	// the last save was rejected: the editor's document isn't saved, though nothing is waiting
	let rejected = false;
	// after a conflict nothing more is saved
	let stopped = false;
	// after dispose, no more timers or states: what is pending is sent once
	let disposed = false;
	let timer: ReturnType<typeof setTimeout> | null = null;

	const emit = (state: AutosaveState) => {
		if (!disposed) onState(state);
	};

	const clearTimer = () => {
		if (timer) clearTimeout(timer);
		timer = null;
	};

	const schedule = (ms: number) => {
		clearTimer();
		if (!disposed) timer = setTimeout(flush, ms);
	};

	function flush() {
		clearTimer();
		if (stopped || saving || !pending) return;
		const { document } = pending;
		pending = null;
		saving = true;
		emit({ status: "saving" });

		save(document, version).then(
			(next) => {
				version = next;
				saving = false;
				rejected = false;
				if (pending) flush();
				else emit({ status: "saved" });
			},
			(error: unknown) => {
				saving = false;
				const failure =
					error instanceof AutosaveError
						? error
						: new AutosaveError("failed", String(error));

				if (failure.kind === "conflict") {
					stopped = true;
					pending = null;
					emit({ status: "conflict" });
				} else if (failure.kind === "rejected") {
					rejected = true;
					if (pending) flush();
					else emit({ status: "rejected", detail: failure.detail });
				} else {
					// keep the newest document to send: a change made meanwhile replaces the one that failed
					pending ??= { document };
					emit({ status: "error", message: failure.message });
					schedule(retryMs);
				}
			},
		);
	}

	return {
		// the document changed
		change(document: TDocument) {
			if (stopped || disposed) return;
			pending = { document };
			emit({ status: "pending" });
			schedule(delayMs);
		},
		// changes not saved yet: waiting, on their way, or rejected
		hasUnsavedChanges() {
			return !stopped && (pending !== null || saving || rejected);
		},
		// the owner closes: send what is waiting now, then stop
		dispose() {
			clearTimer();
			flush();
			disposed = true;
		},
	};
}

export type Autosave<TDocument> = ReturnType<typeof createAutosave<TDocument>>;
