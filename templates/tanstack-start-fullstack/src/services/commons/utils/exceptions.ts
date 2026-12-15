import { HTTPError } from "@/utils";

// Extend HTTPError so statusCode survives the server fn boundary
export class ClientError extends HTTPError {
	constructor(message: string) {
		super(message, 400);
		this.name = "ClientError";
	}
}

export class NotFoundError extends HTTPError {
	constructor(message: string) {
		super(message, 404);
		this.name = "NotFoundError";
	}
}

export class UnauthorizedError extends HTTPError {
	constructor(message: string) {
		super(message, 401);
		this.name = "UnauthorizedError";
	}
}

export class ForbiddenError extends HTTPError {
	constructor(message: string) {
		super(message, 403);
		this.name = "ForbiddenError";
	}
}

export class TooManyRequestsError extends HTTPError {
	constructor(message: string) {
		super(message, 429);
		this.name = "TooManyRequestsError";
	}
}
