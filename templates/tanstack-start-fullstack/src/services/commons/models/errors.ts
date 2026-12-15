// Error messages, by module. Constants are static text; the ones with a number are functions
// so this file doesn't depend on the models that own the numbers.

// Routes
export const ERR_AUTHENTICATION_REQUIRED = "Authentication required";
export const ERR_ADMIN_REQUIRED = "Admin access required";
export const errServiceNotFound = (key: string) => `Service "${key}" not found`;
export const errInvalidPart = (part: string, details: string) =>
	`Invalid ${part}: ${details}`;

// Authentications. Every login failure shares one message, so a response reveals nothing
export const ERR_INVALID_CREDENTIALS = "Invalid email or password";
export const ERR_TOO_MANY_LOGIN_ATTEMPTS =
	"Too many login attempts, try again later";
export const ERR_PASSWORD_TOO_LONG = "Password is too long";

// Admin seed
export const ERR_ADMIN_SEED_NOT_PAIRED =
	"ADMIN_EMAIL and ADMIN_PASSWORD must be set together";
export const ERR_ADMIN_EMAIL_INVALID = "ADMIN_EMAIL is not a valid email";
export const ERR_ADMIN_EMAIL_TAKEN = "ADMIN_EMAIL belongs to another user";
export const errAdminPasswordTooLong = (maxBytes: number) =>
	`ADMIN_PASSWORD must be at most ${maxBytes} bytes`;
export const errAdminPasswordTooShort = (minLength: number) =>
	`ADMIN_PASSWORD must be at least ${minLength} characters in production`;

// Configurations
export const errConfigurationNotFound = (key: string) =>
	`Configuration "${key}" not found`;
export const errConfigurationExists = (key: string) =>
	`Configuration "${key}" already exists`;
