// biome-ignore-all lint/correctness/useUniqueElementIds: `id` of the form inputs is the field path, not a DOM id
import {
	Button,
	Link as ChakraLink,
	HStack,
	Stack,
	Text,
} from "@chakra-ui/react";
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
			name: z.string().trim().min(1, translate("auth.register.nameRequired")),
			email: z.email(translate("auth.shared.validEmail")),
			password: z.string().min(8, translate("auth.shared.passwordMin")),
			confirmPassword: z.string(),
		})
		.refine((values) => values.password === values.confirmPassword, {
			path: ["confirmPassword"],
			message: translate("auth.shared.passwordMismatch"),
		});
}

type FormValues = z.infer<ReturnType<typeof newSchema>>;

export const Route = createFileRoute("/register")({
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
	const formProps = useForm<FormValues>({
		defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
	});

	const onSubmit = formProps.handleSubmit(async (values) => {
		const data = validateForm(schema, values, formProps);
		if (!data) return;

		const result = await authProvider.register(data);
		if (!result.success) {
			toaster.create({
				type: "error",
				title: result.error?.message ?? translate("auth.register.failed"),
			});
			return;
		}
		toaster.create({
			type: "success",
			title: translate("auth.register.successTitle"),
			description: translate("auth.register.successDescription"),
		});
		await router.navigate({ to: "/login", search: { redirect } });
	});

	return (
		<AuthLayout
			title={translate("auth.register.title")}
			footer={
				<HStack gap="1">
					<Text color="fg.muted">{translate("auth.register.haveAccount")}</Text>
					<ChakraLink asChild>
						<Link to="/login" search={{ redirect }}>
							{translate("auth.register.signIn")}
						</Link>
					</ChakraLink>
				</HStack>
			}
		>
			<Stack as="form" gap="4" onSubmit={onSubmit}>
				<FormInput
					id="name"
					label={translate("auth.register.name")}
					formProps={formProps}
					inputProps={{ autoComplete: "name" }}
				/>
				<FormInput
					id="email"
					label={translate("auth.shared.email")}
					formProps={formProps}
					inputProps={{ type: "email", autoComplete: "email" }}
				/>
				<FormInput
					id="password"
					label={translate("auth.register.password")}
					formProps={formProps}
					inputProps={{ type: "password", autoComplete: "new-password" }}
				/>
				<FormInput
					id="confirmPassword"
					label={translate("auth.register.confirmPassword")}
					formProps={formProps}
					inputProps={{ type: "password", autoComplete: "new-password" }}
				/>
				<Button type="submit" loading={formProps.formState.isSubmitting}>
					{translate("auth.register.submit")}
				</Button>
			</Stack>
		</AuthLayout>
	);
}
