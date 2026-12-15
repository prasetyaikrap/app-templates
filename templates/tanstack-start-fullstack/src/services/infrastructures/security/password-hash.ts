import { compare, hash } from "bcrypt-ts";
import { PASSWORD_DUMMY } from "@/services/commons/models/authentications";

type PasswordHashProps = {
	cost: number; // PASSWORD_HASH_COST; tests pass 4 for speed
};

export type PasswordHash = ReturnType<typeof newPasswordHash>;

export function newPasswordHash({ cost }: PasswordHashProps) {
	let dummyHash: Promise<string> | undefined;

	return {
		hash: (password: string) => hash(password, cost),
		compare: (password: string, hashed: string) => compare(password, hashed),
		// Spends the same time as a real compare, for unknown emails. Always false.
		compareDummy: async (password: string): Promise<false> => {
			dummyHash ??= hash(PASSWORD_DUMMY, cost);
			await compare(password, await dummyHash);
			return false;
		},
	};
}
