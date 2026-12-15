// biome-ignore-all lint/correctness/useUniqueElementIds: `id` of the form inputs is the field path, not a DOM id
import { Alert, Button, Link as ChakraLink, Stack } from "@chakra-ui/react";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { TFunction } from "i18next";
import { useMemo, useState } from "react";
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
	return z.object({
		email: z.email(translate("auth.shared.validEmail")),
	});
}

type FormValues = z.infer<ReturnType<typeof newSchema>>;

export const Route = createFileRoute("/forgot-password")({
	validateSearch: (search: Record<string, unknown>) => ({
		redirect: getSafeRedirect(search.redirect),
	}),
	beforeLoad: ({ search }) => redirectIfAuthenticated(search.redirect),
	component: RouteComponent,
});

function RouteComponent() {
	const { redirect } = Route.useSearch();
	const authProvider = useAuthProvider();
	const { translate } = useTranslation();
	const schema = useMemo(() => newSchema(translate), [translate]);
	const [sent, setSent] = useState(false);
	const formProps = useForm<FormValues>({ defaultValues: { email: "" } });

	const onSubmit = formProps.handleSubmit(async (values) => {
		const data = validateForm(schema, values, formProps);
		if (!data) return;

		const result = await authProvider.forgotPassword(data);
		if (!result.success) {
			toaster.create({
				type: "error",
				title: result.error?.message ?? translate("auth.forgotPassword.failed"),
			});
			return;
		}
		setSent(true);
	});

	return (
		<AuthLayout
			title={translate("auth.forgotPassword.title")}
			subtitle={translate("auth.forgotPassword.subtitle")}
			footer={
				<ChakraLink asChild>
					<Link to="/login" search={{ redirect }}>
						{translate("auth.shared.backToSignIn")}
					</Link>
				</ChakraLink>
			}
		>
			{sent ? (
				<Alert.Root status="success">
					<Alert.Indicator />
					<Alert.Title>{translate("auth.forgotPassword.sent")}</Alert.Title>
				</Alert.Root>
			) : (
				<Stack as="form" gap="4" onSubmit={onSubmit}>
					<FormInput
						id="email"
						label={translate("auth.shared.email")}
						formProps={formProps}
						inputProps={{ type: "email", autoComplete: "email" }}
					/>
					<Button type="submit" loading={formProps.formState.isSubmitting}>
						{translate("auth.forgotPassword.submit")}
					</Button>
				</Stack>
			)}
		</AuthLayout>
	);
}
