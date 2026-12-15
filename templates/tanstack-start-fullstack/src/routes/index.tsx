import { Center, Heading, Text, VStack } from "@chakra-ui/react";
import { createFileRoute } from "@tanstack/react-router";

// Public home. Placeholder until the real landing page is built
export const Route = createFileRoute("/")({
	component: RouteComponent,
});

function RouteComponent() {
	return (
		<Center minH="100vh" p="16px">
			<VStack gap="8px" textAlign="center">
				<Heading as="h1" size="2xl">
					Coming soon
				</Heading>
				<Text color="fg.muted">This site is under construction.</Text>
			</VStack>
		</Center>
	);
}
