import { Button, Center, VStack } from "@chakra-ui/react";
import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/focus")({
	staticData: { layout: "fullscreen" },
	component: RouteComponent,
});

function RouteComponent() {
	return (
		<Center minH="100vh">
			<VStack>
				<p>Fullscreen page: no sidebar or header</p>
				<Button asChild variant="outline">
					<Link to="/dashboard">Back to dashboard</Link>
				</Button>
			</VStack>
		</Center>
	);
}
