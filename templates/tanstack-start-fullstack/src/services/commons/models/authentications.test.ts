import { describe, expect, it } from "vitest";
import {
	loginSchema,
	MAX_PASSWORD_BYTES,
	MIN_ADMIN_PASSWORD_LENGTH_PRODUCTION,
	newAdminSeedSchema,
} from "./authentications";
import {
	ERR_ADMIN_EMAIL_INVALID,
	ERR_ADMIN_SEED_NOT_PAIRED,
	errAdminPasswordTooLong,
	errAdminPasswordTooShort,
} from "./errors";

const parse = (input: object, isProduction = false) =>
	newAdminSeedSchema({ isProduction }).safeParse(input);

const messages = (input: object, isProduction = false) => {
	const result = parse(input, isProduction);
	return result.success ? [] : result.error.issues.map((i) => i.message);
};

describe("loginSchema", () => {
	it("trims and lowercases the email", () => {
		expect(
			loginSchema.parse({ email: "  Admin@Example.COM ", password: "x" }).email,
		).toBe("admin@example.com");
	});

	it("accepts exactly 72 bytes and rejects 73", () => {
		const login = (password: string) =>
			loginSchema.safeParse({ email: "a@b.co", password }).success;
		expect(login("a".repeat(72))).toBe(true);
		expect(login("a".repeat(73))).toBe(false);
	});
});

describe("newAdminSeedSchema", () => {
	it("returns an empty input when both are unset or empty", () => {
		expect(parse({}).data).toEqual({});
		expect(parse({ email: "", password: "" }).data).toEqual({});
	});

	it("rejects only one of email and password", () => {
		expect(messages({ email: "a@b.co" })).toEqual([ERR_ADMIN_SEED_NOT_PAIRED]);
		expect(messages({ password: "secret" })).toEqual([
			ERR_ADMIN_SEED_NOT_PAIRED,
		]);
	});

	it("normalizes the email", () => {
		expect(
			parse({ email: "  Admin@Example.COM ", password: "secret" }).data,
		).toEqual({ email: "admin@example.com", password: "secret" });
	});

	it("rejects an invalid email", () => {
		expect(messages({ email: "nope", password: "secret" })).toEqual([
			ERR_ADMIN_EMAIL_INVALID,
		]);
	});

	it("rejects an 11-character password in production only", () => {
		const input = { email: "a@b.co", password: "12345678901" };
		expect(messages(input, true)).toEqual([
			errAdminPasswordTooShort(MIN_ADMIN_PASSWORD_LENGTH_PRODUCTION),
		]);
		expect(messages(input, false)).toEqual([]);
	});

	it("rejects a password over 72 bytes (multi-byte characters)", () => {
		// 40 characters x 3 bytes = 120 bytes
		expect(messages({ email: "a@b.co", password: "あ".repeat(40) })).toEqual([
			errAdminPasswordTooLong(MAX_PASSWORD_BYTES),
		]);
	});
});
