import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { newAuthenticationsUsecase } from "./applications/usecases/authentications/usecase";
import { newConfigurationsUsecase } from "./applications/usecases/configurations/usecase";
import { PASSWORD_HASH_COST } from "./commons/models/authentications";
import { loadServerEnv } from "./infrastructures/configurations/env";
import { newDatabaseInstances } from "./infrastructures/databases";
import { newRequestContext } from "./infrastructures/http/request.server";
import { newAuthenticationsRepository } from "./infrastructures/repositories/authentications/repository";
import { newConfigurationsRepository } from "./infrastructures/repositories/configurations/repository";
import { newPasswordHash } from "./infrastructures/security/password-hash";
import { newSessionToken } from "./infrastructures/security/session-token.server";
import { newAuthenticationsHandler } from "./interfaces/authentications/handler";
import { newAuthenticationsRoutes } from "./interfaces/authentications/route";
import { newConfigurationsHandler } from "./interfaces/configurations/handler";
import { newConfigurationsRoutes } from "./interfaces/configurations/route";
import { newAuthMiddlewareHandler } from "./interfaces/middlewares/authentications/handler";
import {
	dispatchRequestSchema,
	dispatchRoute,
	type RouteResult,
} from "./interfaces/route";

// Composition root: config -> databases -> repositories -> usecases -> handlers -> routes
function newContainer() {
	const env = loadServerEnv();
	const databases = newDatabaseInstances(env);

	const requestContext = newRequestContext({ env });
	const passwordHash = newPasswordHash({ cost: PASSWORD_HASH_COST });
	const sessionToken = newSessionToken();

	const configurationsRepository = newConfigurationsRepository({ databases });
	const authenticationsRepository = newAuthenticationsRepository({ databases });

	const usecases = {
		configurations: newConfigurationsUsecase({ configurationsRepository }),
		authentications: newAuthenticationsUsecase({
			authenticationsRepository,
			passwordHash,
			sessionToken,
		}),
	};

	const handlers = {
		configurations: newConfigurationsHandler({
			configurationsUsecase: usecases.configurations,
		}),
		authentications: newAuthenticationsHandler({
			authenticationsUsecase: usecases.authentications,
			requestContext,
		}),
	};

	const middlewares = {
		authentications: newAuthMiddlewareHandler({
			authenticationsUsecase: usecases.authentications,
			requestContext,
		}),
	};

	// Keys from all modules share one object: keep them unique
	const routes = {
		...newConfigurationsRoutes(handlers.configurations),
		...newAuthenticationsRoutes(handlers.authentications),
	};

	return { env, databases, usecases, handlers, middlewares, routes };
}

export type Container = ReturnType<typeof newContainer>;
export type ContainerRoutes = Container["routes"];

// Cached on globalThis so dev HMR doesn't open a new pg pool on every reload
const globalForContainer = globalThis as unknown as { container?: Container };

export const getContainer = createServerOnlyFn((): Container => {
	globalForContainer.container ??= newContainer();
	return globalForContainer.container;
});

// Single server fn that dispatches a service key to its route
export const dispatch = createServerFn({ method: "POST" })
	.validator(dispatchRequestSchema)
	.handler(
		({ data }): Promise<RouteResult<ContainerRoutes>> =>
			dispatchRoute(getContainer().routes, data, {
				resolveAuth:
					getContainer().middlewares.authentications.verifyAuthentication,
			}),
	);
