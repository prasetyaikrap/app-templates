import { eq } from "drizzle-orm";
import { configurationsTable } from "@/services/infrastructures/databases/postgres/schema";

// undefined means both private and public
export const visibility = (is_private?: boolean) =>
	is_private === undefined
		? undefined
		: eq(configurationsTable.is_private, is_private);
