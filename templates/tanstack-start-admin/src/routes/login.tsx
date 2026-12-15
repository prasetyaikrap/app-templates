// biome-ignore-all lint/correctness/useUniqueElementIds: `id` of the form inputs is the field path, not a DOM id
import {
	Button,
	Link as ChakraLink,
	HStack,
	Stack,
	Text,
} from "@chakra-ui/react";
import { useQueryClient } from "@tanstack/react-query";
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
import { getRedirectTarget, getSafeRedirect, validateForm } from "@/utils";

function newSchema(translate: TFunction) {
	return z.object({
		email: z.email(translate("auth.shared.validEmail")),
		password: z.string().min(1, translate("auth.login.passwordRequired")),
	});
}

type FormValues = z.infer<ReturnType<typeof newSchema>>;

export const Route = createFileRoute("/login")({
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
	const router = useRouter();
	const queryClient = useQueryClient();
	const formProps = useForm<FormValues>({
		defaultValues: { email: "", password: "" },
	});

	const onSubmit = formProps.handleSubmit(async (values) => {
		const data = validateForm(schema, values, formProps);
		if (!data) return;

		const result = await authProvider.login({
			...data,
			redirectTo: getRedirectTarget(redirect),
		});
		if (!result.success) {
			toaster.create({
				type: "error",
				title: result.error?.message ?? translate("auth.login.failed"),
			});
			return;
		}
		queryClient.clear();
		await router.invalidate();
		await router.navigate({ href: result.redirectTo ?? "/dashboard" });
	});

	return (
		<AuthLayout
			title={translate("auth.login.title")}
			subtitle={translate("auth.login.subtitle")}
			footer={
				<HStack gap="1">
					<Text color="fg.muted">{translate("auth.login.noAccount")}</Text>
					<ChakraLink asChild>
						<Link to="/register" search={{ redirect }}>
							{translate("auth.login.createOne")}
						</Link>
					</ChakraLink>
				</HStack>
			}
		>
			<Stack as="form" gap="4" onSubmit={onSubmit}>
				<FormInput
					id="email"
					label={translate("auth.shared.email")}
					formProps={formProps}
					inputProps={{ type: "email", autoComplete: "email" }}
				/>
				<FormInput
					id="password"
					label={translate("auth.login.password")}
					formProps={formProps}
					inputProps={{ type: "password", autoComplete: "current-password" }}
				/>
				<ChakraLink asChild alignSelf="flex-end" fontSize="sm">
					<Link to="/forgot-password" search={{ redirect }}>
						{translate("auth.login.forgotPassword")}
					</Link>
				</ChakraLink>
				<Button type="submit" loading={formProps.formState.isSubmitting}>
					{translate("auth.login.submit")}
				</Button>
			</Stack>
		</AuthLayout>
	);
}
