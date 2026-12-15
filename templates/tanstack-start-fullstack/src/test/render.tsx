import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { type RenderOptions, render } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

// A wrapper that provides the Chakra UI system, for components that read its theme
export function ChakraWrapper({ children }: { children: ReactNode }) {
	return <ChakraProvider value={defaultSystem}>{children}</ChakraProvider>;
}

// Testing Library's render inside ChakraWrapper; also usable as the `wrapper` of renderHook
export function renderWithChakra(
	ui: ReactElement,
	options?: Omit<RenderOptions, "wrapper">,
) {
	return render(ui, { wrapper: ChakraWrapper, ...options });
}
