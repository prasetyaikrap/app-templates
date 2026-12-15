import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/utils";

// Flips `inView` to true once the element scrolls into view (and stays true). Falls back to true when
// IntersectionObserver is missing or the user prefers reduced motion, so content is never left hidden
export function useInView<T extends HTMLElement>(rootMargin = "0px") {
	const ref = useRef<T>(null);
	const [inView, setInView] = useState(false);

	useEffect(() => {
		const node = ref.current;
		if (!node) return;
		if (prefersReducedMotion() || typeof IntersectionObserver === "undefined") {
			setInView(true);
			return;
		}
		const observer = new IntersectionObserver(
			([entry]) => {
				if (entry?.isIntersecting) {
					setInView(true);
					observer.disconnect();
				}
			},
			{ rootMargin },
		);
		observer.observe(node);
		return () => observer.disconnect();
	}, [rootMargin]);

	return { ref, inView };
}
