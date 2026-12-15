import {
	configurationKeySchema,
	createConfigurationSchema,
	listConfigurationsSchema,
	updateConfigurationSchema,
} from "@/services/commons/models/configurations";
import { defineRoute } from "../route";
import type { ConfigurationsHandler } from "./handler";

// Service keys of the configurations module
export function newConfigurationsRoutes(handler: ConfigurationsHandler) {
	return {
		getConfigurationList: defineRoute(
			{ access: "auth", query: listConfigurationsSchema },
			handler.list,
		),
		getConfiguration: defineRoute(
			{ access: "auth", params: configurationKeySchema },
			handler.getByKey,
		),
		createConfiguration: defineRoute(
			{ access: "admin", payload: createConfigurationSchema },
			handler.create,
		),
		updateConfiguration: defineRoute(
			{
				access: "admin",
				params: configurationKeySchema,
				payload: updateConfigurationSchema,
			},
			handler.update,
		),

		getPublicConfigurationList: defineRoute(
			{ access: "public", query: listConfigurationsSchema },
			handler.listPublic,
		),
		getPublicConfiguration: defineRoute(
			{ access: "public", params: configurationKeySchema },
			handler.getPublicByKey,
		),
	};
}
