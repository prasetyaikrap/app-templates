import {
	CodeChallengeMethod,
	generateCodeVerifier,
	OAuth2Client,
	OAuth2RequestError,
	type OAuth2Tokens,
} from "arctic";
import { COOKIES } from "@/configs/cookies";
import { ENVS } from "@/configs/envs";
import {
	deleteCookies,
	getCookies,
	newSingleFlight,
	setCookies,
} from "@/utils";

export type SessionTokens = {
	accessToken: string;
	refreshToken: string;
	expiresIn: number;
};

const TOKEN_ENDPOINT = `${ENVS.APP_AUTH_SERVICE_HOST}/oauth/token`;
const REVOKE_ENDPOINT = `${ENVS.APP_AUTH_SERVICE_HOST}/oauth/revoke`;
const PKCE_DUMMY_ENDPOINT = "http://localhost/";

const oauth = new OAuth2Client(ENVS.APP_OAUTH_CLIENT_ID, null, null);
const refreshFlight = newSingleFlight<SessionTokens | undefined>();

/**
 * Creates the PKCE pair of one login: a random verifier from arctic and its S256 challenge. arctic does not export
 * its challenge helper, so the challenge is read from the authorization URL it builds (pure JS, so it also works
 * where `crypto.subtle` does not, such as plain http).
 * @returns The code verifier and the S256 code challenge.
 */
export function createPkcePair() {
	const verifier = generateCodeVerifier();
	const challenge = oauth
		.createAuthorizationURLWithPKCE(
			PKCE_DUMMY_ENDPOINT,
			"state",
			CodeChallengeMethod.S256,
			verifier,
			[],
		)
		.searchParams.get("code_challenge");
	return { verifier, challenge: challenge ?? "" };
}

/**
 * Converts the tokens of an arctic token request to SessionTokens.
 * @param tokens The tokens returned by arctic.
 * @returns The access token, refresh token and the access token lifetime in seconds.
 */
export function toSessionTokens(tokens: OAuth2Tokens): SessionTokens {
	return {
		accessToken: tokens.accessToken(),
		refreshToken: tokens.refreshToken(),
		expiresIn: tokens.accessTokenExpiresInSeconds(),
	};
}

/**
 * Writes the session as httpOnly cookies. The one place that stores tokens, so any login path (password now, an SSO
 * provider later) ends here.
 * @param tokens The tokens to store.
 */
export async function storeTokens(tokens: SessionTokens) {
	await setCookies({
		data: [
			{
				name: COOKIES.accessToken,
				value: tokens.accessToken,
				sameSite: "lax",
				maxAge: tokens.expiresIn,
			},
			{
				name: COOKIES.refreshToken,
				value: tokens.refreshToken,
				sameSite: "lax",
				maxAge: ENVS.APP_REFRESH_TOKEN_TTL_SECONDS,
			},
		],
	});
}

/**
 * Removes the session cookies.
 */
export async function clearTokens() {
	await deleteCookies({
		data: [{ name: COOKIES.accessToken }, { name: COOKIES.refreshToken }],
	});
}

/**
 * Exchanges the authorization code of a login for tokens and stores them.
 * @param code The authorization code.
 * @param codeVerifier The PKCE verifier created with the code challenge.
 * @throws OAuth2RequestError when the auth service rejects the code.
 */
export async function exchangeCode(code: string, codeVerifier: string) {
	const tokens = await oauth.validateAuthorizationCode(
		TOKEN_ENDPOINT,
		code,
		codeVerifier,
	);
	await storeTokens(toSessionTokens(tokens));
}

/**
 * Renews the session with the refresh token cookie, read right before the call because refresh tokens rotate.
 * Calls made at the same time share one token request, but each caller stores the new tokens in its own cookies, so
 * every response (for example of parallel server requests) carries them. When the auth service rejects the refresh
 * token the cookies are cleared; a network or server error keeps them so a retry can work.
 * @returns The new access token, or undefined when there is no session or it could not be renewed.
 */
export async function refreshSession(): Promise<string | undefined> {
	const [refreshCookie] = await getCookies({ data: [COOKIES.refreshToken] });
	const refreshToken = refreshCookie?.value;
	if (!refreshToken) return undefined;

	const tokens = await refreshFlight.run(refreshToken, async () => {
		try {
			return toSessionTokens(
				await oauth.refreshAccessToken(TOKEN_ENDPOINT, refreshToken, []),
			);
		} catch (error) {
			if (error instanceof OAuth2RequestError) await clearTokens();
			return undefined;
		}
	});
	if (!tokens) return undefined;

	await storeTokens(tokens);
	return tokens.accessToken;
}

/**
 * Gets the access token of the session. When the access cookie has expired but a refresh token remains, the
 * session is refreshed first.
 * @returns The access token, or undefined when there is no session.
 */
export async function getAccessToken(): Promise<string | undefined> {
	const [accessCookie] = await getCookies({ data: [COOKIES.accessToken] });
	return accessCookie?.value || refreshSession();
}

/**
 * Ends the session: revokes the refresh token at the auth service (best effort) and removes the cookies.
 */
export async function revokeSession() {
	const [refreshCookie] = await getCookies({ data: [COOKIES.refreshToken] });
	if (refreshCookie?.value) {
		await oauth
			.revokeToken(REVOKE_ENDPOINT, refreshCookie.value)
			.catch(() => undefined);
	}
	await clearTokens();
}
