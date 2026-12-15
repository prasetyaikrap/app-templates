import "dotenv/config";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  out: "./src/services/infrastructures/databases/postgres/migrations",
  schema: "./src/services/infrastructures/databases/postgres/schema.ts",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_MIGRATION_DSN!,
  },
});
