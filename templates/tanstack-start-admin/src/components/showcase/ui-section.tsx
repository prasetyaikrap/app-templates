import { Button, HStack, Stack, Text, useFileUpload } from "@chakra-ui/react";
import { Inbox } from "lucide-react";
import { useState } from "react";
import CustomImage from "@/components/custom-image";
import { FlagEnglish, FlagIndonesia, PdfIcon } from "@/components/icons/icons";
import { LoadingGridCard } from "@/components/loading-grid-card";
import { Avatar, AvatarGroup } from "@/components/ui/avatar";
import { ColorModeButton } from "@/components/ui/color-mode";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyStateComponent } from "@/components/ui/empty-state";
import { FileUploadBtn } from "@/components/ui/file-upload";
import {
	type FilterChipOption,
	FilterChips,
} from "@/components/ui/filter-chips";
import { LanguageSelector } from "@/components/ui/language-selector";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { MarkdownPreview } from "@/components/ui/markdown-preview";
import { NoImageFallback } from "@/components/ui/no-image-fallback";
import { Prose } from "@/components/ui/prose";
import { SearchInput } from "@/components/ui/search-input";
import { Tag } from "@/components/ui/tag";
import { toaster } from "@/components/ui/toaster";
import { Tooltip } from "@/components/ui/tooltip";
import { Demo, ShowcaseSection } from "./showcase-section";

type Filter = "all" | "open" | "done";

const CHIPS: FilterChipOption<Filter>[] = [
	{ value: "all", label: "All", count: 12 },
	{ value: "open", label: "Open", count: 7 },
	{ value: "done", label: "Done", count: 5 },
];

const MARKDOWN = `# Heading
A **markdown** description with a [link](https://tanstack.com) and a list:
- one
- two`;

const SAMPLE_IMAGE = `data:image/svg+xml;utf8,${encodeURIComponent(
	'<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#319795"/><text x="200" y="160" font-size="28" fill="white" text-anchor="middle">Click to preview</text></svg>',
)}`;

// The small UI pieces in src/components/ui and a few shared components
export function UiSection() {
	const [search, setSearch] = useState("");
	const [filter, setFilter] = useState<Filter>("all");
	const [confirmOpen, setConfirmOpen] = useState(false);
	const fileUpload = useFileUpload({ maxFiles: 1 });

	return (
		<ShowcaseSection
			anchor="ui"
			title="UI components"
			description="Small building blocks on top of Chakra UI v3."
		>
			<Demo
				title="SearchInput and FilterChips"
				description="onSearch fires once typing pauses (debounced); FilterChips is a one-of-many pill row."
				code={`<SearchInput onSearch={setSearch} placeholder="Search" />
<FilterChips options={[{ value: "all", label: "All", count: 12 }]} value={filter} onValueChange={setFilter} />`}
			>
				<Stack gap="3">
					<SearchInput maxW="22rem" onSearch={setSearch} />
					<Text fontSize="sm" color="fg.muted">
						Searched: "{search}"
					</Text>
					<FilterChips
						options={CHIPS}
						value={filter}
						onValueChange={setFilter}
					/>
				</Stack>
			</Demo>

			<Demo
				title="ConfirmDialog and toaster"
				code={`<ConfirmDialog open={open} title="Delete" onClose={…} onConfirm={…}>Delete this?</ConfirmDialog>
toaster.create({ title: "Saved", type: "success" });`}
			>
				<HStack>
					<Button variant="outline" onClick={() => setConfirmOpen(true)}>
						Open confirm dialog
					</Button>
					<Button
						variant="outline"
						onClick={() =>
							toaster.create({
								title: "Saved",
								description: "A toast from toaster.create",
								type: "success",
							})
						}
					>
						Show toast
					</Button>
				</HStack>
				<ConfirmDialog
					open={confirmOpen}
					title="Delete item"
					confirmLabel="Delete"
					onClose={() => setConfirmOpen(false)}
					onConfirm={() => setConfirmOpen(false)}
				>
					Delete this item? This can't be undone.
				</ConfirmDialog>
			</Demo>

			<Demo
				title="Tag, Avatar, Tooltip, icons"
				code={`<Tag closable onClose={…}>Chakra</Tag>
<Avatar name="Ada Lovelace" /> <Tooltip content="Hint"><Button>Hover</Button></Tooltip>`}
			>
				<HStack gap="6" wrap="wrap">
					<Tag closable onClose={() => undefined}>
						Closable tag
					</Tag>
					<AvatarGroup>
						<Avatar name="Ada Lovelace" />
						<Avatar name="Grace Hopper" />
						<Avatar name="Linus Torvalds" />
					</AvatarGroup>
					<Tooltip content="A tooltip">
						<Button variant="outline" size="sm">
							Hover me
						</Button>
					</Tooltip>
					<FlagEnglish width={28} />
					<FlagIndonesia width={28} />
					<PdfIcon width={28} />
				</HStack>
			</Demo>

			<Demo
				title="MarkdownPreview and Prose"
				description="MarkdownPreview flattens markdown into a clamped preview; Prose styles rendered rich text."
				code={`<MarkdownPreview lines={2}>{markdown}</MarkdownPreview>`}
			>
				<Stack gap="3">
					<MarkdownPreview lines={2}>{MARKDOWN}</MarkdownPreview>
					<Prose>
						<h4>Prose</h4>
						<p>
							Wrap rendered HTML in <code>Prose</code> for typography.
						</p>
					</Prose>
				</Stack>
			</Demo>

			<Demo
				title="EmptyState, NoImageFallback, CustomImage"
				code={`<EmptyStateComponent title="Nothing here" description="…" action={<Button>Add</Button>} />
<CustomImage imageProps={{ src }} /> // click to preview`}
			>
				<HStack gap="6" align="start" wrap="wrap">
					<EmptyStateComponent
						icon={<Inbox />}
						title="Nothing here"
						description="Add a record to get started"
						action={<Button size="sm">Add</Button>}
					/>
					<Stack w="200px" h="120px">
						<NoImageFallback message="No image" />
					</Stack>
					<CustomImage
						aspectRatioProps={{ width: "200px" }}
						imageProps={{ src: SAMPLE_IMAGE }}
					/>
				</HStack>
			</Demo>

			<Demo
				title="Loading states"
				code={`<LoadingScreen h="120px" /> <LoadingGridCard count={3} />`}
			>
				<Stack gap="3">
					<LoadingScreen position="relative" h="100px" />
					<LoadingGridCard count={3} />
				</Stack>
			</Demo>

			<Demo
				title="File upload, color mode, language"
				code={`const fileUpload = useFileUpload({ maxFiles: 1 });
<FileUploadBtn fileUploadProps={fileUpload}>Choose file</FileUploadBtn>`}
			>
				<HStack wrap="wrap" gap="4">
					<FileUploadBtn fileUploadProps={fileUpload} variant="outline">
						Choose file
					</FileUploadBtn>
					<Text fontSize="sm" color="fg.muted">
						{fileUpload.acceptedFiles[0]?.name ?? "No file chosen"}
					</Text>
					<ColorModeButton />
					<LanguageSelector />
				</HStack>
			</Demo>
		</ShowcaseSection>
	);
}
