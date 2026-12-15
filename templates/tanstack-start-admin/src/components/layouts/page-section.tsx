import {
	Card,
	type CardRootProps,
	Heading,
	HStack,
	Stack,
	Text,
} from "@chakra-ui/react";
import type { ReactNode } from "react";

type PageSectionProps = {
	title: string;
	description?: ReactNode;
	// Shown at the right of the title, e.g. the section's main button
	actions?: ReactNode;
	children?: ReactNode;
} & Omit<CardRootProps, "title" | "children">;

// One titled block of a page that has several, e.g. a settings page: a heading with an optional description and
// actions, and its content in a card below
export function PageSection({
	title,
	description,
	actions,
	children,
	...cardProps
}: PageSectionProps) {
	return (
		<Card.Root w="full" {...cardProps}>
			<Card.Header>
				<HStack
					justifyContent="space-between"
					alignItems="flex-start"
					gap="16px"
				>
					<Stack gap="2px">
						<Heading as="h2" size="md">
							{title}
						</Heading>
						{description &&
							(typeof description === "string" ? (
								<Text fontSize="sm" color="fg.muted">
									{description}
								</Text>
							) : (
								description
							))}
					</Stack>
					{actions && <HStack flexShrink={0}>{actions}</HStack>}
				</HStack>
			</Card.Header>
			{children && <Card.Body>{children}</Card.Body>}
		</Card.Root>
	);
}
