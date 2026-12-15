import type { ServerEnv } from "../configurations/env";
import { newPostgresInstance } from "./postgres";

export type DatabaseInstances = ReturnType<typeof newDatabaseInstances>;

export function newDatabaseInstances(env: ServerEnv) {
	return {
		postgres: newPostgresInstance({
			connection: {
				connectionString: env.DATABASE_DSN,
				max: env.DATABASE_POOL_MAX,
			},
		}),
	};
}
