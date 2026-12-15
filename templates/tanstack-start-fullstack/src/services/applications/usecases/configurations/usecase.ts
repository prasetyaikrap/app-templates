import type {
	ConfigurationKeyParams,
	CreateConfigurationPayload,
	ListConfigurationsQuery,
	UpdateConfigurationPayload,
} from "@/services/commons/models/configurations";
import {
	errConfigurationExists,
	errConfigurationNotFound,
} from "@/services/commons/models/errors";
import {
	ClientError,
	NotFoundError,
} from "@/services/commons/utils/exceptions";
import {
	defineQueries,
	generateFilterQueries,
} from "@/services/commons/utils/queries";
import type { ConfigurationsRepository } from "@/services/infrastructures/repositories/configurations/repository";
import { findConfiguration } from "./helpers";

type ConfigurationsUsecaseProps = {
	configurationsRepository: ConfigurationsRepository;
};

export type ConfigurationsUsecase = ReturnType<typeof newConfigurationsUsecase>;

export function newConfigurationsUsecase({
	configurationsRepository,
}: ConfigurationsUsecaseProps) {
	return {
		// is_private is left out on purpose: visibility is decided by the method, not the client
		list: (payload: ListConfigurationsQuery) => {
			const queries = defineQueries({
				filters: {
					key: { operator: "slice-in" },
					app_group: { operator: "equal" },
				},
				sorts: {
					key: { default: true },
					app_group: {},
					created_at: {},
					updated_at: {},
				},
			});
			// undefined: both private and public keys
			return configurationsRepository.list(
				generateFilterQueries(payload, queries),
				undefined,
			);
		},
		getByKey: (payload: ConfigurationKeyParams) =>
			findConfiguration(configurationsRepository, payload),

		// Public keys only. Its filters and sorts are its own, so they can change apart from list's
		listPublic: (payload: ListConfigurationsQuery) => {
			const queries = defineQueries({
				filters: {
					key: { operator: "slice-in" },
					app_group: { operator: "equal" },
				},
				sorts: {
					key: { default: true },
					app_group: {},
					created_at: {},
					updated_at: {},
				},
			});
			return configurationsRepository.list(
				generateFilterQueries(payload, queries),
				false,
			);
		},
		getPublicByKey: (payload: ConfigurationKeyParams) =>
			findConfiguration(configurationsRepository, payload, false),

		create: async (payload: CreateConfigurationPayload) => {
			const existing = await configurationsRepository.findByKey(payload.key);
			if (existing) {
				throw new ClientError(errConfigurationExists(payload.key));
			}
			return configurationsRepository.create(payload);
		},

		updateByKey: async (
			{ key }: ConfigurationKeyParams,
			payload: UpdateConfigurationPayload,
		) => {
			const updated = await configurationsRepository.updateByKey(key, payload);
			if (!updated) {
				throw new NotFoundError(errConfigurationNotFound(key));
			}
			return updated;
		},
	};
}
