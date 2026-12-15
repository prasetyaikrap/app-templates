import { Button, HStack, Stack, Switch, Text } from "@chakra-ui/react";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { CanAccess } from "@/components/layouts/can-access";
import { PageLayout } from "@/components/layouts/page-layout";
import { PageSection } from "@/components/layouts/page-section";
import { PageSkeleton } from "@/components/layouts/page-skeleton";
import { Demo, ShowcaseSection } from "./showcase-section";

// Page shells: PageLayout, PageSection, PageSkeleton, NavigationProgress, the admin layout and per-route layouts
export function LayoutsSection() {
	const [loading, setLoading] = useState(false);
	const [allowed, setAllowed] = useState(true);

	return (
		<ShowcaseSection
			anchor="layouts"
			title="Layouts"
			description="Page shells in src/components/layouts, and the per-route static data that picks them."
		>
			<Demo
				title="PageLayout + PageSection"
				description="A page header (title, subtitle, actions) with a content area. Toggle loading to see its skeleton."
				code={`<PageLayout title="Projects" subtitle="All projects" actions={<Button>New</Button>} loading={loading}>
  <PageSection title="Details" description="Section description">…</PageSection>
</PageLayout>`}
			>
				<Stack gap="3">
					<Switch.Root
						checked={loading}
						onCheckedChange={({ checked }) => setLoading(checked)}
					>
						<Switch.HiddenInput />
						<Switch.Control />
						<Switch.Label>loading</Switch.Label>
					</Switch.Root>
					<Stack borderWidth="1px" rounded="lg">
						<PageLayout
							title="Projects"
							subtitle="All projects of the organization"
							actions={<Button size="sm">New project</Button>}
							loading={loading}
						>
							<PageSection
								title="Details"
								description="A titled card for one block of a page"
								actions={
									<Button size="xs" variant="outline">
										Edit
									</Button>
								}
							>
								<Text>Section content</Text>
							</PageSection>
						</PageLayout>
					</Stack>
				</Stack>
			</Demo>

			<Demo
				title="PageSkeleton"
				description="The router's default pending component (defaultPendingComponent in router.tsx), shaped like PageLayout."
			>
				<Stack borderWidth="1px" rounded="lg">
					<PageSkeleton />
				</Stack>
			</Demo>

			<Demo
				title="CanAccess"
				description="A plain boolean gate. Use HasPermission (see Permissions) to check permissions."
				code={`<CanAccess can={allowed}>…</CanAccess>`}
			>
				<HStack>
					<Switch.Root
						checked={allowed}
						onCheckedChange={({ checked }) => setAllowed(checked)}
					>
						<Switch.HiddenInput />
						<Switch.Control />
						<Switch.Label>can</Switch.Label>
					</Switch.Root>
					<CanAccess can={allowed}>
						<Text>Visible while can is true</Text>
					</CanAccess>
				</HStack>
			</Demo>

			<Demo
				title="Route layouts, navigation progress and the admin layout"
				description="These demo routes sit under src/routes/_app (delete the folder to remove them). Opening one shows the thin NavigationProgress bar and PageSkeleton while it loads; /focus uses staticData: { layout: 'fullscreen' } to skip the admin layout, and /settings is denied to show the unauthorized page."
				code={`export const Route = createFileRoute("/_app/focus")({
  staticData: { layout: "fullscreen" }, // or appGroup: "…" to pick the menu group
  component: RouteComponent,
});`}
			>
				<HStack wrap="wrap">
					<Button asChild variant="outline" size="sm">
						<Link to="/dashboard">/dashboard (admin layout)</Link>
					</Button>
					<Button asChild variant="outline" size="sm">
						<Link to="/focus">/focus (fullscreen)</Link>
					</Button>
					<Button asChild variant="outline" size="sm">
						<Link to="/settings">/settings (unauthorized)</Link>
					</Button>
				</HStack>
			</Demo>
		</ShowcaseSection>
	);
}
