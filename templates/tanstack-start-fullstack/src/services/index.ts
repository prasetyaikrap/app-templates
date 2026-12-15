import { type ContainerRoutes, dispatch } from "./container";
import type { ServicesOf } from "./interfaces/route";

export type Services = ServicesOf<ContainerRoutes>;

// Typed service client, like RestClient's client.init(). Every call goes through the dispatch server fn
export function initServices(): Services {
	return new Proxy({} as Services, {
		get: (_, key) => {
			// Skip symbols and "then" so it's never treated as a promise
			if (typeof key !== "string" || key === "then") return undefined;
			return (request: Record<string, unknown> = {}) =>
				dispatch({ data: { key, ...request } as never });
		},
	});
}
