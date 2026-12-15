import type { ResponseBody, ResponsesBody } from "@/providers/data/type";
import type { ConfigurationsUsecase } from "@/services/applications/usecases/configurations/usecase";
import type {
	Configuration,
	ConfigurationKeyParams,
	CreateConfigurationPayload,
	ListConfigurationsQuery,
	UpdateConfigurationPayload,
} from "@/services/commons/models/configurations";

type ConfigurationsHandlerProps = {
	configurationsUsecase: ConfigurationsUsecase;
};

export type ConfigurationsHandler = ReturnType<typeof newConfigurationsHandler>;

// Maps requests to the usecase and results to the response envelope
export function newConfigurationsHandler({
	configurationsUsecase,
}: ConfigurationsHandlerProps) {
	return {
		list: async ({
			query,
		}: {
			query: ListConfigurationsQuery;
		}): Promise<ResponsesBody<Configuration>> => {
			const { rows, metadata } = await configurationsUsecase.list(query);
			return { code: 200, message: "Success", data: rows, metadata };
		},

		listPublic: async ({
			query,
		}: {
			query: ListConfigurationsQuery;
		}): Promise<ResponsesBody<Configuration>> => {
			const { rows, metadata } = await configurationsUsecase.listPublic(query);
			return { code: 200, message: "Success", data: rows, metadata };
		},

		getByKey: async ({
			params,
		}: {
			params: ConfigurationKeyParams;
		}): Promise<ResponseBody<Configuration>> => {
			const row = await configurationsUsecase.getByKey(params);
			return { code: 200, message: "Success", data: row };
		},

		getPublicByKey: async ({
			params,
		}: {
			params: ConfigurationKeyParams;
		}): Promise<ResponseBody<Configuration>> => {
			const row = await configurationsUsecase.getPublicByKey(params);
			return { code: 200, message: "Success", data: row };
		},

		create: async ({
			payload,
		}: {
			payload: CreateConfigurationPayload;
		}): Promise<ResponseBody<Configuration>> => {
			const row = await configurationsUsecase.create(payload);
			return { code: 201, message: "Configuration created", data: row };
		},

		update: async ({
			params,
			payload,
		}: {
			params: ConfigurationKeyParams;
			payload: UpdateConfigurationPayload;
		}): Promise<ResponseBody<Configuration>> => {
			const row = await configurationsUsecase.updateByKey(params, payload);
			return { code: 200, message: "Configuration updated", data: row };
		},
	};
}
