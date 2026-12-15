import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toaster } from "@/components/ui/toaster";
import { useAuthProvider } from "./useAuthProvider";
import { useTranslation } from "./useTranslation";

/**
 * Logs the user out: the AuthProvider revokes the session and clears its cookies, the query cache is emptied so
 * the next user sees none of the data, and the app goes to `/login`. A failed logout keeps the user where they
 * are and shows an error toast.
 * @returns `logout` to call from a button and `isLoggingOut` for its loading state.
 */
export function useLogout() {
	const authProvider = useAuthProvider();
	const { translate } = useTranslation();
	const queryClient = useQueryClient();
	const router = useRouter();
	const [isLoggingOut, setIsLoggingOut] = useState(false);

	const logout = async () => {
		setIsLoggingOut(true);
		try {
			const result = await authProvider.logout();
			if (!result.success) {
				toaster.create({
					type: "error",
					title: result.error?.message ?? translate("auth.logout.failed"),
				});
				return;
			}
			queryClient.clear();
			await router.navigate({ to: result.redirectTo ?? "/login" });
		} finally {
			setIsLoggingOut(false);
		}
	};

	return { logout, isLoggingOut };
}
