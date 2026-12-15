import {
	Box,
	Link as ChakraLink,
	Container,
	Heading,
	HStack,
	Stack,
	Text,
} from "@chakra-ui/react";
import { ColorModeButton } from "@/components/ui/color-mode";
import { Z_INDEX_LEVEL } from "@/configs/constants";
import { DataSection } from "./data-section";
import { FormsSection } from "./forms-section";
import { HooksSection } from "./hooks-section";
import { LayoutsSection } from "./layouts-section";
import { PermissionsSection } from "./permissions-section";
import { TableSection } from "./table-section";
import { UiSection } from "./ui-section";

const SECTIONS = [
	{ anchor: "layouts", label: "Layouts" },
	{ anchor: "permissions", label: "Permissions" },
	{ anchor: "forms", label: "Forms" },
	{ anchor: "table", label: "Table" },
	{ anchor: "ui", label: "UI" },
	{ anchor: "data", label: "Data hooks" },
	{ anchor: "hooks", label: "Hooks & utils" },
];

// The showcase page: every component and feature of the boilerplate in a working example. Delete
// src/components/showcase (and its route, src/routes/index.tsx) when starting a real project
export function Showcase() {
	return (
		<Box>
			<Box
				as="nav"
				position="sticky"
				top="0"
				zIndex={Z_INDEX_LEVEL.LAYOUT}
				bg="bg"
				borderBottomWidth="1px"
			>
				<Container maxW="5xl" py="3">
					<HStack justify="space-between" wrap="wrap" gap="3">
						<HStack gap="4" wrap="wrap">
							{SECTIONS.map(({ anchor, label }) => (
								<ChakraLink key={anchor} href={`#${anchor}`} fontSize="sm">
									{label}
								</ChakraLink>
							))}
						</HStack>
						<ColorModeButton />
					</HStack>
				</Container>
			</Box>
			<Container maxW="5xl" py="10">
				<Stack gap="16">
					<Stack gap="2">
						<Heading as="h1" size="4xl">
							TanStack Start Vite Boilerplate
						</Heading>
						<Text color="fg.muted" maxW="3xl">
							A tour of what is included, each with a working example and the
							code that drives it. Everything runs locally: the data hooks use
							an in-memory provider (src/providers/data/showcase-provider.ts),
							and the page needs no sign-in. The source of this page is in
							src/components/showcase; read it next to the demos.
						</Text>
					</Stack>
					<LayoutsSection />
					<PermissionsSection />
					<FormsSection />
					<TableSection />
					<UiSection />
					<DataSection />
					<HooksSection />
				</Stack>
			</Container>
		</Box>
	);
}
