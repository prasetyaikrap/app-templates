import { Progress } from "@chakra-ui/react";
import { useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Z_INDEX_LEVEL } from "@/configs/constants";

// Navigations quicker than this (cached data, preloaded on hover) show no bar, so it doesn't flicker
const SHOW_AFTER_MS = 150;

// A thin bar across the top of the window while the router loads the next page, like GitHub or YouTube. It comes with
// the page skeleton (the router's pending component) for slower loads
export function NavigationProgress() {
	const isLoading = useRouterState({ select: (state) => state.isLoading });
	const [isVisible, setIsVisible] = useState(false);

	useEffect(() => {
		if (!isLoading) {
			setIsVisible(false);
			return;
		}
		const timer = setTimeout(() => setIsVisible(true), SHOW_AFTER_MS);
		return () => clearTimeout(timer);
	}, [isLoading]);

	if (!isVisible) return null;

	return (
		<Progress.Root
			// No value: an indeterminate bar, as how long the page takes isn't known
			value={null}
			size="xs"
			colorPalette="teal"
			position="fixed"
			top="0"
			left="0"
			right="0"
			zIndex={Z_INDEX_LEVEL.TOP}
			aria-label="Loading page"
		>
			<Progress.Track
				bg="transparent"
				rounded="0"
				boxShadow="none"
				height="3px"
			>
				<Progress.Range />
			</Progress.Track>
		</Progress.Root>
	);
}
