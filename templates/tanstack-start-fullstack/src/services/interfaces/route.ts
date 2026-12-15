import { z } from "zod";
import type {
	AuthUser,
	RouteAccess,
} from "@/services/commons/models/authentications";
import {
	ERR_ADMIN_REQUIRED,
	ERR_AUTHENTICATION_REQUIRED,
	errInvalidPart,
	errServiceNotFound,
} from "@/services/commons/models/errors";
import {
	ClientError,
	ForbiddenError,
	NotFoundError,
	UnauthorizedError,
} from "@/services/commons/utils/exceptions";

// Same shape as a RestClient call
const PARTS = ["params", "query", "payload"] as const;
type Part = (typeof PARTS)[number];

// access defaults to "auth": routes are protected unless they opt into "public"
export type RouteSchemas = { [P in Part]?: z.ZodType } & {
	access?: RouteAccess;
};

type AuthInput<S> = S extends { access: "public" }
	? unknown
	: { auth: AuthUser };

// Input a handler receives, already validated (+ the signed-in user on non-public routes)
export type RouteInput<S> = {
	[P in keyof S & Part]: S[P] extends z.ZodType ? z.output<S[P]> : never;
} & AuthInput<S>;

// Input a caller sends
export type RouteRequest<S> = {
	[P in keyof S & Part]: S[P] extends z.ZodType ? z.input<S[P]> : never;
};

export type Route<S extends RouteSchemas, R> = S & {
	handle: (input: RouteInput<S>) => Promise<R>;
};

type AnyRoute = RouteSchemas & { handle: (input: never) => Promise<unknown> };
export type Routes = Record<string, AnyRoute>;

export type RouteResult<T extends Routes> = Awaited<
	ReturnType<T[keyof T]["handle"]>
>;

// One typed function per route key
export type ServicesOf<T extends Routes> = {
	[K in keyof T]: (request: RouteRequest<T[K]>) => ReturnType<T[K]["handle"]>;
};

// Declares a route: its schemas and the handler it calls
export function defineRoute<const S extends RouteSchemas, R>(
	schemas: S,
	handle: (input: RouteInput<S>) => Promise<R>,
): Route<S, R> {
	return { ...schemas, handle };
}

export const dispatchRequestSchema = z.object({
	key: z.string().min(1),
	params: z.json().optional(),
	query: z.json().optional(),
	payload: z.json().optional(),
});

export type DispatchRequest = z.infer<typeof dispatchRequestSchema>;

export type DispatchContext = {
	// null: no valid session
	resolveAuth: () => Promise<AuthUser | null>;
};

// Finds the route by key, checks access, validates each part with its schema and calls the handler
export async function dispatchRoute<T extends Routes>(
	routes: T,
	request: DispatchRequest,
	context: DispatchContext,
): Promise<RouteResult<T>> {
	// Own keys only, so "__proto__" and friends never resolve
	if (!Object.hasOwn(routes, request.key)) {
		throw new NotFoundError(errServiceNotFound(request.key));
	}
	const route = routes[request.key];

	// Auth runs before validation so anonymous callers learn nothing about the input shape
	const access = route.access ?? "auth";
	let user: AuthUser | null = null;
	if (access !== "public") {
		user = await context.resolveAuth();
		if (!user) throw new UnauthorizedError(ERR_AUTHENTICATION_REQUIRED);
		if (access === "admin" && user.role !== "admin") {
			throw new ForbiddenError(ERR_ADMIN_REQUIRED);
		}
	}

	const input: Partial<Record<Part, unknown>> = {};
	for (const part of PARTS) {
		const schema = route[part];
		if (!schema) continue;
		const result = schema.safeParse(request[part]);
		if (!result.success) {
			throw new ClientError(
				errInvalidPart(part, z.prettifyError(result.error)),
			);
		}
		input[part] = result.data;
	}

	return route.handle({
		...input,
		...(user && { auth: user }),
	} as never) as Promise<RouteResult<T>>;
}
