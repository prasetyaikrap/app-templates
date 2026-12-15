import { Box, Button, Card, Heading, Stack, Text } from "@chakra-ui/react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { type Resolver, useForm } from "react-hook-form";
import { z } from "zod";
import { FormInput } from "@/components/forms/form-input";
import { useAuthProvider } from "@/hooks/useAuthProvider";
import { AuthProvider } from "@/providers/authentications";
import { getSafeRedirect } from "@/utils";

const DEFAULT_REDIRECT = "/dashboard";

const loginFormSchema = z.object({
	email: z.string().trim().min(1, "Email is required"),
	password: z.string().min(1, "Password is required"),
});
type LoginFormValues = z.infer<typeof loginFormSchema>;

// Form field names, not DOM ids
const FIELD = { email: "email", password: "password" } as const;

const resolver: Resolver<LoginFormValues> = async (values) => {
	const result = loginFormSchema.safeParse(values);
	if (result.success) return { values: result.data, errors: {} };
	const errors: Record<string, { type: string; message: string }> = {};
	for (const issue of result.error.issues) {
		const field = String(issue.path[0]);
		errors[field] ??= { type: issue.code, message: issue.message };
	}
	return { values: {}, errors };
};

export const Route = createFileRoute("/login")({
	validateSearch: (search): { redirect?: string } => ({
		redirect: getSafeRedirect(search.redirect),
	}),
	beforeLoad: async ({ search }) => {
		const { authenticated } = await new AuthProvider().check();
		if (authenticated) {
			throw redirect({ to: search.redirect ?? DEFAULT_REDIRECT });
		}
	},
	component: LoginPage,
});

function LoginPage() {
	const authProvider = useAuthProvider();
	const router = useRouter();
	const queryClient = useQueryClient();
	const search = Route.useSearch();
	const [error, setError] = useState<string>();

	const formProps = useForm<LoginFormValues>({
		resolver,
		defaultValues: { email: "", password: "" },
	});
	const {
		handleSubmit,
		formState: { isSubmitting },
	} = formProps;

	const onSubmit = handleSubmit(async ({ email, password }) => {
		setError(undefined);
		const result = await authProvider.login({
			email,
			password,
			redirectTo: search.redirect,
		});
		if (!result.success) {
			setError(result.error?.message ?? "Something went wrong");
			return;
		}
		queryClient.clear();
		// _app re-runs its beforeLoad and sees the new session
		await router.invalidate();
		await router.navigate({ to: result.redirectTo ?? DEFAULT_REDIRECT });
	});

	return (
		<Box
			minH="100vh"
			display="flex"
			alignItems="center"
			justifyContent="center"
			p="16px"
			bg="bg.muted"
		>
			<Card.Root w="full" maxW="400px">
				<Card.Body>
					<form onSubmit={onSubmit} noValidate>
						<Stack gap="16px">
							<Heading as="h1" size="xl">
								Sign in
							</Heading>
							<FormInput
								id={FIELD.email}
								label="Email"
								formProps={formProps}
								inputProps={{ type: "email", autoComplete: "username" }}
							/>
							<FormInput
								id={FIELD.password}
								label="Password"
								formProps={formProps}
								inputProps={{
									type: "password",
									autoComplete: "current-password",
								}}
							/>
							{error && (
								<Text role="alert" color="fg.error" fontSize="sm">
									{error}
								</Text>
							)}
							<Button type="submit" colorPalette="teal" loading={isSubmitting}>
								Sign in
							</Button>
						</Stack>
					</form>
				</Card.Body>
			</Card.Root>
		</Box>
	);
}
