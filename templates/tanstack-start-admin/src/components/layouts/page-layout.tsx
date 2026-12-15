import {
	Heading,
	Separator,
	Skeleton,
	Stack,
	type StackProps,
	Text,
	VStack,
} from "@chakra-ui/react";
import { isUndefined } from "lodash";
import type { ReactNode } from "react";

type PageLayoutProps = {
	children?: React.ReactNode;
	title: ReactNode | string;
	subtitle?: ReactNode | string;
	actions?: ReactNode;
	containerStyle?: StackProps;
	contentContainerStyle?: StackProps;
	loading?: boolean;
};

export function PageLayout({
	children,
	title,
	subtitle,
	actions,
	containerStyle,
	contentContainerStyle,
	loading = false,
}: PageLayoutProps) {
	const renderTitle = () => {
		if (typeof title === "string") {
			return (
				<Heading as="h1" fontSize="2xl">
					{title}
				</Heading>
			);
		}
		return title;
	};

	const renderSubtitle = () => {
		if (isUndefined(subtitle)) return null;
		if (typeof subtitle === "string") {
			return (
				<Text color="gray.500" fontSize="sm">
					{subtitle}
				</Text>
			);
		}
		return subtitle;
	};

	return (
		<VStack
			gap="1rem"
			alignItems="stretch"
			p="24px"
			shadow="sm"
			flex={1}
			{...containerStyle}
		>
			<Stack
				direction={{ base: "column", md: "row" }}
				justifyContent="space-between"
				alignItems={{ base: "flex-start", md: "center" }}
				gap="16px"
			>
				<Stack gap="6px">
					<Skeleton loading={loading}>{renderTitle()}</Skeleton>
					<Skeleton loading={loading}>{renderSubtitle()}</Skeleton>
				</Stack>
				<Stack direction="row" gap="8px" flexShrink={0}>
					<Skeleton loading={loading}>{actions}</Skeleton>
				</Stack>
			</Stack>

			<Separator />

			<Skeleton
				display="flex"
				flexDirection="column"
				justifyContent="stretch"
				overflow="hidden"
				loading={loading}
				h="full"
			>
				<Stack gap="16px" flex={1} {...contentContainerStyle}>
					{children}
				</Stack>
			</Skeleton>
		</VStack>
	);
}
