import { drizzle } from "drizzle-orm/node-postgres";
import type { PoolConfig } from "pg";

export type DatabaseInstanceProps = {
	connection: PoolConfig;
};

export function newPostgresInstance({ connection }: DatabaseInstanceProps) {
	return drizzle({
		connection: {
			maxLifetimeSeconds: 60 * 30,
			idleTimeoutMillis: 10_000 * 3,
			...connection,
		},
	});
}
