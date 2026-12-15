export const ENVS = {
	APP_ENV: import.meta.env.VITE_APP_ENV || "development",
	APP_HOST: import.meta.env.VITE_APP_HOST || "http://localhost:3000",
	APP_VERSION: import.meta.env.VITE_APP_VERSION ?? "dev-environment-v0.0.0",
	APP_ID: import.meta.env.VITE_APP_ID ?? "TANSTACK-START-FULLSTACK",

	APP_SOCKET_HOST:
		import.meta.env.VITE_APP_SOCKET_HOST ?? "http://localhost:4000",

	GOOGLE_ADSENSE_ACCOUNT: import.meta.env.VITE_APP_GOOGLE_ADSENSE_ACCOUNT ?? "",
};
