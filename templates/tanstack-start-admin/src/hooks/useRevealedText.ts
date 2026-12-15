import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/utils";

type UseRevealedTextOptions = {
	animate: boolean;
	flushSignal?: number;
	charsPerSecond?: number;
	catchUpSeconds?: number;
};

// The text as it should show now: revealed at a steady pace however fast it arrives (e.g. a streamed reply), and never
// trailing what arrived by much more than `catchUpSeconds`. `animate` false (history) or reduced motion shows it all at
// once, as does a change of `flushSignal` (e.g. when the user stops the reply). Text that shrinks (a new message)
// starts over. revealing: text that arrived isn't shown yet
export function useRevealedText(
	text: string,
	{
		animate,
		flushSignal,
		charsPerSecond = 100,
		catchUpSeconds = 1,
	}: UseRevealedTextOptions,
): { text: string; revealing: boolean } {
	const [enabled, setEnabled] = useState(
		() => animate && !prefersReducedMotion(),
	);
	const [revealed, setRevealed] = useState(0);
	const revealedRef = useRef(0);
	const total = text.length;
	const totalRef = useRef(total);
	totalRef.current = total;

	// Only a flush after this text started counts
	const initialFlushRef = useRef(flushSignal);
	useEffect(() => {
		if (flushSignal !== initialFlushRef.current) setEnabled(false);
	}, [flushSignal]);

	// Shorter text than what was revealed: a new message, reveal from the start
	if (total < revealedRef.current) {
		revealedRef.current = 0;
		if (revealed !== 0) setRevealed(0);
	}

	const behind = enabled && revealed < total;

	useEffect(() => {
		if (!behind) return;
		let frame = 0;
		let last = performance.now();
		let carry = 0;
		const tick = (now: number) => {
			const seconds = Math.min((now - last) / 1000, 0.1);
			last = now;
			const backlog = totalRef.current - revealedRef.current;
			if (backlog > 0) {
				carry += Math.max(charsPerSecond, backlog / catchUpSeconds) * seconds;
				const step = Math.floor(carry);
				if (step > 0) {
					carry -= step;
					revealedRef.current = Math.min(
						totalRef.current,
						revealedRef.current + step,
					);
					setRevealed(revealedRef.current);
				}
			}
			frame = requestAnimationFrame(tick);
		};
		frame = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(frame);
	}, [behind, charsPerSecond, catchUpSeconds]);

	if (!enabled) return { text, revealing: false };
	return { text: cutText(text, revealed), revealing: behind };
}

// The text's first `length` characters, without splitting an emoji or other surrogate pair
function cutText(text: string, length: number): string {
	if (length >= text.length) return text;
	const code = text.charCodeAt(length - 1);
	const splitsPair = code >= 0xd800 && code <= 0xdbff;
	return text.slice(0, splitsPair ? length + 1 : length);
}
