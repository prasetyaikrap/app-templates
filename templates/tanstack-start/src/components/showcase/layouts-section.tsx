import { Button, Stack, Switch, Text } from "@chakra-ui/react";
import { useState } from "react";
import { PageLayout } from "@/components/layouts/page-layout";
import { PageSection } from "@/components/layouts/page-section";
import { PageSkeleton } from "@/components/layouts/page-skeleton";
import { Demo, ShowcaseSection } from "./showcase-section";

// Page shells: PageLayout, PageSection, PageSkeleton, and NavigationProgress
export function LayoutsSection() {
	const [loading, setLoading] = useState(false);

	return (
		<ShowcaseSection
			anchor="layouts"
			title="Layouts"
			description="Page shells in src/components/layouts."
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
		</ShowcaseSection>
	);
}
