import {
	HStack,
	Separator,
	Skeleton,
	SkeletonText,
	Stack,
	VStack,
} from "@chakra-ui/react";

// What a page shows while the router waits for its data (the router's pending component). Shaped like PageLayout: a
// title and subtitle with actions on the right, then a toolbar and rows of content. Only the part of the screen being
// navigated to is replaced; the layout around it (sidebar, header) stays
export function PageSkeleton() {
	return (
		<VStack
			gap="1rem"
			alignItems="stretch"
			p="24px"
			shadow="sm"
			flex={1}
			aria-busy="true"
			aria-label="Loading page"
		>
			<HStack justifyContent="space-between" alignItems="flex-start" gap="16px">
				<Stack gap="10px" flex="1" maxW="32rem">
					<Skeleton h="28px" w="60%" />
					<Skeleton h="14px" w="85%" />
				</Stack>
				<HStack gap="8px">
					<Skeleton h="32px" w="6rem" />
					<Skeleton h="32px" w="7rem" />
				</HStack>
			</HStack>

			<Separator />

			<HStack justifyContent="space-between" gap="12px">
				<HStack gap="8px">
					<Skeleton h="28px" w="4rem" rounded="full" />
					<Skeleton h="28px" w="7rem" rounded="full" />
					<Skeleton h="28px" w="6rem" rounded="full" />
				</HStack>
				<Skeleton h="36px" w={{ base: "8rem", md: "22rem" }} />
			</HStack>

			<Stack gap="0" borderWidth="1px" rounded="md" overflow="hidden">
				<Skeleton h="40px" rounded="0" />
				{Array.from({ length: 6 }, (_, index) => (
					<HStack
						// Placeholder rows, never reordered
						// biome-ignore lint/suspicious/noArrayIndexKey: static placeholder list
						key={index}
						px="16px"
						py="14px"
						gap="16px"
						borderTopWidth="1px"
					>
						<Skeleton h="14px" w="5rem" />
						<SkeletonText noOfLines={1} flex="1" />
						<Skeleton h="20px" w="6rem" rounded="full" />
						<Skeleton h="14px" w="5rem" />
					</HStack>
				))}
			</Stack>
		</VStack>
	);
}
