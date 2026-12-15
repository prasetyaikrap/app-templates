import { and, count, eq } from "drizzle-orm";
import type {
	CreateConfigurationPayload,
	UpdateConfigurationPayload,
} from "@/services/commons/models/configurations";
import type { Queries } from "@/services/commons/models/queries";
import type { DatabaseInstances } from "@/services/infrastructures/databases";
import { configurationsTable } from "@/services/infrastructures/databases/postgres/schema";
import { applyQueries, type ColumnMap, newQueryListMetadata } from "../queries";
import { visibility } from "./helpers";

type ConfigurationsRepositoryProps = {
	databases: DatabaseInstances;
};

export type ConfigurationsRepository = ReturnType<
	typeof newConfigurationsRepository
>;

// Columns usecases may filter and sort by
const configurationColumns: ColumnMap = {
	key: configurationsTable.key,
	app_group: configurationsTable.app_group,
	is_private: configurationsTable.is_private,
	created_at: configurationsTable.created_at,
	updated_at: configurationsTable.updated_at,
};

export function newConfigurationsRepository({
	databases,
}: ConfigurationsRepositoryProps) {
	const db = databases.postgres;

	return {
		list: async (queries: Queries, is_private?: boolean) => {
			const { where, orderBy, limit, offset, page } = applyQueries(
				configurationColumns,
				queries,
			);

			const condition = and(where, visibility(is_private));

			const query = db
				.select()
				.from(configurationsTable)
				.where(condition)
				.orderBy(...orderBy)
				.$dynamic();
			const [rows, [total]] = await Promise.all([
				limit === undefined ? query : query.limit(limit).offset(offset ?? 0),
				db
					.select({ value: count() })
					.from(configurationsTable)
					.where(condition),
			]);

			return { rows, metadata: newQueryListMetadata(total.value, limit, page) };
		},

		findByKey: async (key: string, is_private?: boolean) => {
			const [row] = await db
				.select()
				.from(configurationsTable)
				.where(and(eq(configurationsTable.key, key), visibility(is_private)))
				.limit(1);
			return row;
		},

		create: async (payload: CreateConfigurationPayload) => {
			const [row] = await db
				.insert(configurationsTable)
				.values(payload)
				.returning();
			return row;
		},

		updateByKey: async (key: string, payload: UpdateConfigurationPayload) => {
			const [row] = await db
				.update(configurationsTable)
				.set({ ...payload, updated_at: new Date() })
				.where(eq(configurationsTable.key, key))
				.returning();
			return row;
		},
	};
}
