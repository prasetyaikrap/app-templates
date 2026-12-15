// biome-ignore-all lint/correctness/useUniqueElementIds: `id` of the form inputs is the field path, not a DOM id
import { Alert, Button, Link as ChakraLink, Stack } from "@chakra-ui/react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import type { TFunction } from "i18next";
import { useMemo } from "react";
import { useForm } from "react-hook-form";
import z from "zod";
import { FormInput } from "@/components/forms/form-input";
import { AuthLayout } from "@/components/layouts/auth-layout";
import { toaster } from "@/components/ui/toaster";
import { useAuthProvider } from "@/hooks/useAuthProvider";
import { useTranslation } from "@/hooks/useTranslation";
import { redirectIfAuthenticated } from "@/providers/authentications/auth-guard";
import { getSafeRedirect, validateForm } from "@/utils";

function newSchema(translate: TFunction) {
	return z
		.object({
			password: z.string().min(8, translate("auth.shared.passwordMin")),
			confirmPassword: z.string(),
		})
		.refine((values) => values.password === values.confirmPassword, {
			path: ["confirmPassword"],
			message: translate("auth.shared.passwordMismatch"),
		});
}

type FormValues = z.infer<ReturnType<typeof newSchema>>;

export const Route = createFileRoute("/reset-password")({
	validateSearch: (search: Record<string, unknown>) => ({
		token: typeof search.token === "string" ? search.token : undefined,
		redirect: getSafeRedirect(search.redirect),
	}),
	beforeLoad: ({ search }) => redirectIfAuthenticated(search.redirect),
	component: RouteComponent,
});

function RouteComponent() {
	const { token, redirect } = Route.useSearch();
	const authProvider = useAuthProvider();
	const { translate } = useTranslation();
	const schema = useMemo(() => newSchema(translate), [translate]);
	const router = useRouter();
	const formProps = useForm<FormValues>({
		defaultValues: { password: "", confirmPassword: "" },
	});

	const onSubmit = formProps.handleSubmit(async (values) => {
		const data = validateForm(schema, values, formProps);
		if (!data) return;

		const result = await authProvider.updatePassword({ ...data, token });
		if (!result.success) {
			toaster.create({
				type: "error",
				title: result.error?.message ?? translate("auth.resetPassword.failed"),
			});
			return;
		}
		toaster.create({
			type: "success",
			title: translate("auth.resetPassword.successTitle"),
			description: translate("auth.resetPassword.successDescription"),
		});
		await router.navigate({ to: "/login", search: { redirect } });
	});

	return (
		<AuthLayout
			title={translate("auth.resetPassword.title")}
			subtitle={translate("auth.resetPassword.subtitle")}
			footer={
				<ChakraLink asChild>
					<Link to="/login" search={{ redirect }}>
						{translate("auth.shared.backToSignIn")}
					</Link>
				</ChakraLink>
			}
		>
			{token ? (
				<Stack as="form" gap="4" onSubmit={onSubmit}>
					<FormInput
						id="password"
						label={translate("auth.resetPassword.newPassword")}
						formProps={formProps}
						inputProps={{ type: "password", autoComplete: "new-password" }}
					/>
					<FormInput
						id="confirmPassword"
						label={translate("auth.resetPassword.confirmPassword")}
						formProps={formProps}
						inputProps={{ type: "password", autoComplete: "new-password" }}
					/>
					<Button type="submit" loading={formProps.formState.isSubmitting}>
						{translate("auth.resetPassword.submit")}
					</Button>
				</Stack>
			) : (
				<Alert.Root status="error">
					<Alert.Indicator />
					<Alert.Title>
						{translate("auth.resetPassword.missingToken")}
					</Alert.Title>
				</Alert.Root>
			)}
		</AuthLayout>
	);
}
