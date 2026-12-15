import "dotenv/config";
import { newAuthenticationsUsecase } from "@/services/applications/usecases/authentications/usecase";
import {
	newAdminSeedSchema,
	PASSWORD_HASH_COST,
} from "@/services/commons/models/authentications";
import { newPostgresInstance } from "@/services/infrastructures/databases/postgres";
import { newAuthenticationsRepository } from "@/services/infrastructures/repositories/authentications/repository";
import { newPasswordHash } from "@/services/infrastructures/security/password-hash";
import { newSessionToken } from "@/services/infrastructures/security/session-token.server";

// Entry point of `bun run db:seed`. Standalone on purpose: it doesn't import the
// container, which pulls in server functions and the app env schema.
async function main() {
	const { DATABASE_MIGRATION_DSN, ADMIN_EMAIL, ADMIN_PASSWORD, NODE_ENV } =
		process.env;
	if (!DATABASE_MIGRATION_DSN) {
		throw new Error("DATABASE_MIGRATION_DSN is required");
	}

	// Validate and normalize the env before touching the database
	const input = newAdminSeedSchema({
		isProduction: NODE_ENV === "production",
	}).safeParse({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
	if (!input.success) {
		throw new Error(
			input.error.issues.map((issue) => issue.message).join("; "),
		);
	}

	const postgres = newPostgresInstance({
		connection: { connectionString: DATABASE_MIGRATION_DSN, max: 1 },
	});

	try {
		const result = await newAuthenticationsUsecase({
			authenticationsRepository: newAuthenticationsRepository({
				databases: { postgres },
			}),
			passwordHash: newPasswordHash({ cost: PASSWORD_HASH_COST }),
			sessionToken: newSessionToken(),
		}).seedAdmin(input.data);
		// Never log the password
		console.log(`[seed] admin: ${JSON.stringify(result)}`);
	} finally {
		await postgres.$client.end();
	}
}

main().catch((error: unknown) => {
	console.error(
		`[seed] failed: ${error instanceof Error ? error.message : String(error)}`,
	);
	process.exit(1);
});
