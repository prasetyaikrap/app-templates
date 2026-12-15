import { Box, Code, Heading, Separator, Stack, Text } from "@chakra-ui/react";
import type { ReactNode } from "react";

type ShowcaseSectionProps = {
	anchor: string;
	title: string;
	description: string;
	children: ReactNode;
};

// One anchored section of the showcase page: a heading, what it covers, and its demos
export function ShowcaseSection({
	anchor,
	title,
	description,
	children,
}: ShowcaseSectionProps) {
	return (
		<Stack id={anchor} as="section" gap="6" scrollMarginTop="80px">
			<Stack gap="1">
				<Heading as="h2" size="2xl">
					{title}
				</Heading>
				<Text color="fg.muted">{description}</Text>
			</Stack>
			<Separator />
			{children}
		</Stack>
	);
}

type DemoProps = {
	title: string;
	description?: string;
	code?: string;
	children: ReactNode;
};

// A titled demo card with an optional code snippet underneath showing how it is used
export function Demo({ title, description, code, children }: DemoProps) {
	return (
		<Stack gap="3" borderWidth="1px" rounded="xl" p="5">
			<Stack gap="0">
				<Heading as="h3" size="md">
					{title}
				</Heading>
				{description && (
					<Text color="fg.muted" fontSize="sm">
						{description}
					</Text>
				)}
			</Stack>
			<Box>{children}</Box>
			{code && <CodeBlock code={code} />}
		</Stack>
	);
}

// A read-only snippet of code
export function CodeBlock({ code }: { code: string }) {
	return (
		<Code
			display="block"
			whiteSpace="pre"
			overflowX="auto"
			p="3"
			rounded="md"
			fontSize="xs"
		>
			{code}
		</Code>
	);
}
