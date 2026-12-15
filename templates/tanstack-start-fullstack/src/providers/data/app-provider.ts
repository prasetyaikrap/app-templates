import { match } from "ts-pattern";
import { initServices } from "@/services";
import type {
	CreateConfigurationPayload,
	UpdateConfigurationPayload,
} from "@/services/commons/models/configurations";
import {
	generateParams,
	resourceNotFoundError,
	responseError,
	responseServerFnError,
} from "./handler";
import type { BaseResourceKeys, DataProvider } from "./type";

type ResourceKeys =
	| BaseResourceKeys
	| "configurations"
	| "publicConfigurations";

// Data provider backed by the services entrypoint
export function appProvider(): DataProvider<ResourceKeys> {
	const service = initServices();

	return {
		getList: async ({ resource, filters, sorters, pagination, meta }) => {
			const query = generateParams(filters, sorters, pagination, {
				transformFilters: meta?.transformFilters,
				transformSorters: meta?.transformSorters,
				paginationMode: meta?.paginationMode,
				filterMode: meta?.filterMode,
				useQueryField: true,
			});
			return match({ resource })
				.with({ resource: "configurations" }, () =>
					service.getConfigurationList({ query }).catch(responseServerFnError),
				)
				.with({ resource: "publicConfigurations" }, () =>
					service
						.getPublicConfigurationList({ query })
						.catch(responseServerFnError),
				)
				.otherwise(() => Promise.reject(responseError(resourceNotFoundError)));
		},
		getOne: async ({ resource, id }) => {
			return match({ resource })
				.with({ resource: "configurations" }, () =>
					service
						.getConfiguration({ params: { key: String(id) } })
						.catch(responseServerFnError),
				)
				.with({ resource: "publicConfigurations" }, () =>
					service
						.getPublicConfiguration({ params: { key: String(id) } })
						.catch(responseServerFnError),
				)
				.otherwise(() => Promise.reject(responseError(resourceNotFoundError)));
		},
		create: async ({ resource, variables }) => {
			return match({ resource })
				.with({ resource: "configurations" }, () =>
					service
						.createConfiguration({
							payload: variables as CreateConfigurationPayload,
						})
						.catch(responseServerFnError),
				)
				.otherwise(() => Promise.reject(responseError(resourceNotFoundError)));
		},
		update: async ({ resource, id, variables }) => {
			return match({ resource })
				.with({ resource: "configurations" }, () =>
					service
						.updateConfiguration({
							params: { key: String(id) },
							payload: variables as UpdateConfigurationPayload,
						})
						.catch(responseServerFnError),
				)
				.otherwise(() => Promise.reject(responseError(resourceNotFoundError)));
		},
		delete: async ({ resource }) => {
			return match({ resource }).otherwise(() =>
				Promise.reject(responseError(resourceNotFoundError)),
			);
		},
	};
}
