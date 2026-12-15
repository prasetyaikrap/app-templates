import {
	Alert,
	Button,
	Link as ChakraLink,
	Spinner,
	Stack,
} from "@chakra-ui/react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AuthLayout } from "@/components/layouts/auth-layout";
import { useAuthProvider } from "@/hooks/useAuthProvider";
import { useTranslation } from "@/hooks/useTranslation";
import { getRedirectTarget, getSafeRedirect } from "@/utils";

export const Route = createFileRoute("/verify-email")({
	validateSearch: (search: Record<string, unknown>) => ({
		token: typeof search.token === "string" ? search.token : undefined,
		redirect: getSafeRedirect(search.redirect),
	}),
	component: RouteComponent,
});

function RouteComponent() {
	const { token, redirect } = Route.useSearch();
	const authProvider = useAuthProvider();
	const { translate } = useTranslation();
	const { data, isPending } = useQuery({
		queryKey: ["verify-email", token],
		queryFn: () => authProvider.verifyEmail({ token }),
		enabled: !!token,
		retry: false,
		staleTime: Number.POSITIVE_INFINITY,
		refetchOnWindowFocus: false,
	});

	return (
		<AuthLayout
			title={translate("auth.verifyEmail.title")}
			footer={
				<ChakraLink asChild>
					<Link to="/login" search={{ redirect }}>
						{translate("auth.verifyEmail.goToSignIn")}
					</Link>
				</ChakraLink>
			}
		>
			<Stack gap="4">
				{!token && (
					<Alert.Root status="error">
						<Alert.Indicator />
						<Alert.Title>
							{translate("auth.verifyEmail.missingToken")}
						</Alert.Title>
					</Alert.Root>
				)}
				{token && isPending && <Spinner alignSelf="center" />}
				{data?.success && (
					<>
						<Alert.Root status="success">
							<Alert.Indicator />
							<Alert.Title>
								{translate("auth.verifyEmail.verified")}
							</Alert.Title>
						</Alert.Root>
						<Button asChild>
							<a href={getRedirectTarget(redirect)}>
								{translate("auth.verifyEmail.continue")}
							</a>
						</Button>
					</>
				)}
				{data && !data.success && (
					<Alert.Root status="error">
						<Alert.Indicator />
						<Alert.Title>
							{data.error?.message ?? translate("auth.verifyEmail.invalidLink")}
						</Alert.Title>
					</Alert.Root>
				)}
			</Stack>
		</AuthLayout>
	);
}
