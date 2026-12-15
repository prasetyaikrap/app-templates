import { mockProvider } from "./mock-provider";
import { showcaseProvider } from "./showcase-provider";

export const dataProviders = {
	default: mockProvider(),
	showcase: showcaseProvider(),
};
