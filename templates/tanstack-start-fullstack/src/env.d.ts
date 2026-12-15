/// <reference types="vite/client" />

interface ImportMetaEnv {
	// Client-side environment variables
	readonly VITE_APP_NAME: string;
}

interface ImportMeta {
	readonly env: ImportMetaEnv;
}

// Server-side environment variables
declare global {
	namespace NodeJS {
		interface ProcessEnv {
			readonly DATABASE_DSN: string;
			readonly DATABASE_POOL_MAX?: string;
			readonly CLIENT_IP_HEADER?: string;
			// Migrate / seed only
			readonly DATABASE_MIGRATION_DSN?: string;
			readonly ADMIN_EMAIL?: string;
			readonly ADMIN_PASSWORD?: string;
			readonly NODE_ENV: "development" | "production" | "test";
		}
	}
}

export {};
