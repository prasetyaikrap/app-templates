/// <reference types="vite/client" />

interface ImportMetaEnv {
	// Client-side environment variables
	readonly VITE_APP_ENV?: string;
	readonly VITE_APP_HOST?: string;
	readonly VITE_APP_ID?: string;
	readonly VITE_APP_VERSION?: string;
	readonly VITE_APP_SOCKET_HOST?: string;
	readonly VITE_APP_GOOGLE_ADSENSE_ACCOUNT?: string;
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
