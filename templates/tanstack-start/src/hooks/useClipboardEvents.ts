import { useEffect, useRef } from "react";
import { isTyping } from "@/utils";

type UseClipboardEventsOptions = {
	onCopy?: (event: ClipboardEvent) => void;
	onCut?: (event: ClipboardEvent) => void;
	onPaste?: (event: ClipboardEvent) => void;
	enabled?: boolean;
};

// Window copy, cut and paste events (⌘C ⌘X ⌘V) through the browser's clipboard events, so no permission is asked.
// Events coming from a field or another control that handles the keyboard itself are skipped. The handlers may change
// every render; the listeners are added once
export function useClipboardEvents({
	onCopy,
	onCut,
	onPaste,
	enabled = true,
}: UseClipboardEventsOptions) {
	const handlers = useRef({ onCopy, onCut, onPaste });
	handlers.current = { onCopy, onCut, onPaste };

	useEffect(() => {
		if (!enabled) return;
		const listen =
			(name: "onCopy" | "onCut" | "onPaste") => (event: ClipboardEvent) => {
				if (isTyping(event.target)) return;
				handlers.current[name]?.(event);
			};
		const copy = listen("onCopy");
		const cut = listen("onCut");
		const paste = listen("onPaste");
		window.addEventListener("copy", copy);
		window.addEventListener("cut", cut);
		window.addEventListener("paste", paste);
		return () => {
			window.removeEventListener("copy", copy);
			window.removeEventListener("cut", cut);
			window.removeEventListener("paste", paste);
		};
	}, [enabled]);
}
