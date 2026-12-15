import {
	deleteCookie,
	getCookie,
	getRequest,
	setCookie,
	setResponseHeader,
} from "@tanstack/react-start/server";
import type { CookieTypeServer } from "@/types";

const cookieChanges = new WeakMap<Request, Map<string, string | null>>();

/**
 * Gets the cookie changes made during the current request. A cookie written to the response is not in the
 * request's `Cookie` header, so later reads of the same request would see the old value (for example the refresh
 * token that was just rotated); these changes let them see the new one.
 * @returns A map of cookie name to its new value, or null when the cookie was removed.
 */
function currentRequestChanges() {
	const request = getRequest();
	let changes = cookieChanges.get(request);
	if (!changes) {
		changes = new Map();
		cookieChanges.set(request, changes);
	}
	return changes;
}

/**
 * Writes cookies to the response as httpOnly with `Path=/` (and `Secure` in production), and remembers them for
 * the rest of the request.
 * @param cookieItems The cookies to write.
 */
export async function setCookiesServerFn(cookieItems: CookieTypeServer[]) {
	const changes = currentRequestChanges();
	cookieItems.forEach(({ name, value, ...cookieOptions }) => {
		setCookie(name, value, {
			httpOnly: true,
			secure: process.env.NODE_ENV === "production",
			path: "/",
			...cookieOptions,
		});
		changes.set(name, value);
	});
}

/**
 * Reads cookies of the current request, seeing the changes made earlier in the same request. The answer holds
 * tokens, so it is marked as not cacheable.
 * @param keys The cookie names.
 * @returns Each name with its value, or undefined when it is not set.
 */
export async function getCookiesServerFn(keys: string[]) {
	setResponseHeader("Cache-Control", "no-store");
	const changes = currentRequestChanges();
	return keys.map((key) => ({
		name: key,
		value: changes.has(key) ? (changes.get(key) ?? undefined) : getCookie(key),
	}));
}

/**
 * Removes cookies and remembers it for the rest of the request.
 * @param cookies The cookies to remove.
 */
export async function deleteCookiesServerFn(
	cookies: Omit<CookieTypeServer, "value">[],
) {
	const changes = currentRequestChanges();
	cookies.forEach((c) => {
		deleteCookie(c.name, { path: "/", ...c });
		changes.set(c.name, null);
	});
}
