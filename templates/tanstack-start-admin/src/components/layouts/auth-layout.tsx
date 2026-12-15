import { Card, Center, Heading, Stack, Text } from "@chakra-ui/react";
import type { ReactNode } from "react";

type AuthLayoutProps = {
	title: string;
	subtitle?: string;
	children: ReactNode;
	footer?: ReactNode;
};

/**
 * Centered card shell shared by the account pages (login, register, forgot/reset password, verify email).
 * @param props The page title, an optional subtitle, the form as children and an optional footer (links to
 * the other account pages).
 */
export function AuthLayout({
	title,
	subtitle,
	children,
	footer,
}: AuthLayoutProps) {
	return (
		<Center minH="100vh" p="16px" bg="bg.subtle">
			<Card.Root width="full" maxW="md">
				<Card.Header>
					<Stack gap="1">
						<Heading as="h1" size="2xl">
							{title}
						</Heading>
						{subtitle && <Text color="fg.muted">{subtitle}</Text>}
					</Stack>
				</Card.Header>
				<Card.Body>{children}</Card.Body>
				{footer && <Card.Footer justifyContent="center">{footer}</Card.Footer>}
			</Card.Root>
		</Center>
	);
}
