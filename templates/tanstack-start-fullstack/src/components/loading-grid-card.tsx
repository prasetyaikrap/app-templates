import { Card, SimpleGrid, Skeleton, VStack } from "@chakra-ui/react";

type LoadingGridCardProps = {
	count?: number;
};

export function LoadingGridCard({ count = 6 }: LoadingGridCardProps) {
	return (
		<SimpleGrid
			columns={{ base: 1, sm: 2, lg: 3 }}
			pt="1rem"
			gap="1rem"
			w="full"
		>
			{Array.from({ length: count }, (_, index) => `placeholder-${index}`).map(
				(key) => (
					<Card.Root key={key} h="180px">
						<Card.Body>
							<VStack gap="12px" alignItems="stretch">
								<Skeleton h="20px" w="60%" />
								<Skeleton h="14px" />
								<Skeleton h="14px" w="80%" />
								<Skeleton h="14px" w="40%" mt="auto" />
							</VStack>
						</Card.Body>
					</Card.Root>
				),
			)}
		</SimpleGrid>
	);
}
