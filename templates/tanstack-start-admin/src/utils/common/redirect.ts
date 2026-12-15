const PROBE_ORIGIN = "http://redirect.invalid";

/**
 * Tells whether a string holds a control character (tab, newline, ...) or a backslash. Browsers drop tabs and
 * newlines and treat a backslash like a slash when they parse a URL, so `/<tab>/evil.example` would become
 * `//evil.example`.
 * @param value The string to check.
 * @returns True when it holds one.
 */
function hasUnsafeCharacter(value: string): boolean {
	for (const char of value) {
		const code = char.charCodeAt(0);
		if (code <= 0x1f || code === 0x7f || char === "\\") return true;
	}
	return false;
}

/**
 * Accepts only same-site paths, so a redirect can never leave the site: "/x" is ok; "//evil.example", paths with
 * a backslash, a tab or a newline, and absolute URLs are not.
 * @param value A `redirect` search param or any unknown value.
 * @returns The path when it is a same-site path, otherwise undefined.
 */
export function getSafeRedirect(value: unknown): string | undefined {
	if (typeof value !== "string") return undefined;
	if (!value.startsWith("/") || value.startsWith("//")) return undefined;
	if (hasUnsafeCharacter(value)) return undefined;

	try {
		return new URL(value, PROBE_ORIGIN).origin === PROBE_ORIGIN
			? value
			: undefined;
	} catch {
		return undefined;
	}
}

/**
 * Where to go after signing in: the safe `redirect` target, or the dashboard.
 * @param value A `redirect` search param or any unknown value.
 * @returns A same-site path.
 */
export function getRedirectTarget(value: unknown): string {
	return getSafeRedirect(value) ?? "/dashboard";
}
