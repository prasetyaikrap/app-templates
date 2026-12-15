import { ENVS } from "@/configs/envs";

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
