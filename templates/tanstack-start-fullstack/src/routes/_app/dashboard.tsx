import { Text } from "@chakra-ui/react";
import { createFileRoute } from "@tanstack/react-router";
import { PageLayout } from "@/components/layouts/page-layout";
import { PageSection } from "@/components/layouts/page-section";
import { useUserIdentity } from "@/hooks/useUserIdentity";

// Where you land after signing in. No permission check: permissions aren't implemented yet
export const Route = createFileRoute("/_app/dashboard")({
	component: RouteComponent,
});

function RouteComponent() {
	const { userIdentity } = useUserIdentity();

	return (
		<PageLayout title="Dashboard">
			<PageSection title="Signed in as">
				<Text fontWeight="medium">{userIdentity?.name}</Text>
				<Text color="fg.muted">{userIdentity?.email}</Text>
			</PageSection>
		</PageLayout>
	);
}
