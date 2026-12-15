import { ENVS } from "@/configs/envs";
import {
	getAccessToken,
	refreshSession,
} from "@/providers/authentications/session";

export async function requestInterceptor(config: RequestInit) {
	const isFormData = config.body instanceof FormData;
	const adjustedConfig: RequestInit = {
		...config,
		headers: {
			"X-Client-Id": ENVS.APP_ID,
			"X-Client-Version": ENVS.APP_VERSION,
			...(!isFormData && { "Content-Type": "application/json" }),
			...config.headers,
		},
	};

	return adjustedConfig;
}

/**
 * RestClient request interceptor for calls made on behalf of the signed-in user: the client headers plus
 * `Authorization: Bearer <access token>` read from the httpOnly session cookie. When only the refresh token is
 * left the session is renewed first. A header already set on the request wins.
 * @param config The request init.
 * @returns The request init with the headers added.
 */
export async function authRequestInterceptor(config: RequestInit) {
	const accessToken = await getAccessToken();
	const adjustedConfig = await requestInterceptor(config);

	return {
		...adjustedConfig,
		headers: {
			...(accessToken && { Authorization: `Bearer ${accessToken}` }),
			...adjustedConfig.headers,
		},
	} satisfies RequestInit;
}

/**
 * RestClient response interceptor: on a 401 renews the session once and repeats the request with the new access
 * token. When the session cannot be renewed the 401 is returned as it is.
 * @param res The response.
 * @param originalRequest The request init that produced it.
 * @returns The retried response, or `res`.
 */
export async function authResponseInterceptor(
	res: Response,
	originalRequest: RequestInit,
) {
	if (res.status !== 401) return res;

	const accessToken = await refreshSession();
	if (!accessToken) return res;

	const headers = new Headers(originalRequest.headers);
	headers.set("Authorization", `Bearer ${accessToken}`);
	return fetch(res.url, { ...originalRequest, headers });
}
