import {
	Box,
	Button,
	Code,
	HStack,
	Image,
	Stack,
	Text,
	Textarea,
} from "@chakra-ui/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toaster } from "@/components/ui/toaster";
import { useBlobUrl } from "@/hooks/useBlobUrl";
import { useClipboardEvents } from "@/hooks/useClipboardEvents";
import { useImage } from "@/hooks/useImage";
import { useInView } from "@/hooks/useInView";
import { useTranslation } from "@/hooks/useTranslation";
import { selectionStore } from "@/stores/selection-store";
import { useUIStore } from "@/stores/ui-store";
import {
	type AutosaveState,
	convertToSlug,
	copyText,
	createAutosave,
	diffText,
	formatFileSize,
	formatRelativeTime,
	getLinkMetadata,
	IntlNumberFormat,
	isPreviewableMimeType,
	prefersReducedMotion,
	summarizeDiff,
} from "@/utils";
import { Demo, ShowcaseSection } from "./showcase-section";

const SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="#805ad5"/></svg>';

// Local hooks, utilities and state: nothing here needs a backend
export function HooksSection() {
	return (
		<ShowcaseSection
			anchor="hooks"
			title="Hooks and utilities"
			description="Generic hooks in src/hooks and helpers in src/utils."
		>
			<Demo
				title="Clipboard: copyText and useClipboardEvents"
				description="copyText falls back to execCommand on insecure pages and never throws. useClipboardEvents listens to window copy/cut/paste and skips events from inputs (isTyping), so press Ctrl/Cmd+C or V on the page, not in a field."
				code={`const ok = await copyText("hello"); // true / false
useClipboardEvents({ onPaste: (event) => event.clipboardData?.getData("text/plain") });`}
			>
				<ClipboardDemo />
			</Demo>

			<Demo
				title="Formatting helpers"
				code={`formatRelativeTime(date) formatFileSize(bytes) isPreviewableMimeType(type)
IntlNumberFormat(value, { currency: "IDR" }) convertToSlug(text) prefersReducedMotion()`}
			>
				<Stack gap="1" fontSize="sm">
					<Text>
						formatRelativeTime(5 min ago):{" "}
						{formatRelativeTime(new Date(Date.now() - 5 * 60_000))}
					</Text>
					<Text>formatFileSize(1536): {formatFileSize(1536)}</Text>
					<Text>
						isPreviewableMimeType("application/pdf"):{" "}
						{String(isPreviewableMimeType("application/pdf"))}
					</Text>
					<Text>
						IntlNumberFormat(1234567.5): {IntlNumberFormat(1234567.5)}
					</Text>
					<Text>
						convertToSlug("Héllo Wörld!"): {convertToSlug("Héllo Wörld!")}
					</Text>
					<PrefersMotion />
				</Stack>
			</Demo>

			<Demo
				title="useInView"
				description="Flips to true once the element scrolls into view (and stays). Reduced motion makes it true at once."
				code={`const { ref, inView } = useInView<HTMLDivElement>("0px");`}
			>
				<InViewDemo />
			</Demo>

			<Demo
				title="useImage and useBlobUrl"
				description="useImage loads an image once per src and shares it. useBlobUrl turns a Blob (e.g. an authed file fetched through useOne) into an object URL that is revoked for you."
				code={`const image = useImage(src); // HTMLImageElement | null
const url = useBlobUrl(blob); // string | null`}
			>
				<ImageDemo />
			</Demo>

			<Demo
				title="Text diff"
				description="diffText compares two texts line by line; summarizeDiff counts the changes."
				code={`const rows = diffText(before, after); summarizeDiff(rows); // { added, removed, modified }`}
			>
				<DiffDemo />
			</Demo>

			<Demo
				title="createAutosave"
				description="A React-free autosave queue: saves the latest document a moment after the last change, one at a time, retries failures, stops on conflicts."
				code={`const autosave = createAutosave<string>({ version, save: (doc, version) => api.save(doc, version), onState: setState });
autosave.change(document); autosave.hasUnsavedChanges(); autosave.dispose();`}
			>
				<AutosaveDemo />
			</Demo>

			<Demo
				title="State: zustand stores"
				description="useUIStore is a persisted global store (also drives the sidebar); selectionStore is a context store, one instance per provider."
				code={`const collapsed = useUIStore((state) => state.sidebarCollapsed);
<selectionStore.StoreProvider><…/></selectionStore.StoreProvider>
const ids = selectionStore.useStore((state) => state.selectedIds);`}
			>
				<StoresDemo />
			</Demo>

			<Demo
				title="Link metadata (server function)"
				description="getLinkMetadata runs on the server (SSRF-guarded) and returns a page's title, description, image and icon. It needs no sign-in: it only reads public pages, and private or local addresses are blocked."
				code={`const { title, description, image, icon } = await getLinkMetadata({ data: { url } });`}
			>
				<LinkMetadataDemo />
			</Demo>

			<Demo
				title="Translation and sockets"
				code={`const { translate, changeLocale, getLocale } = useTranslation();
const { socket, isConnected } = useSocket(ENVS.APP_SOCKET_HOST); // needs a socket.io server
useSocketListener(socket, "event", handler);`}
			>
				<TranslationDemo />
			</Demo>
		</ShowcaseSection>
	);
}

function PrefersMotion() {
	const [reduced, setReduced] = useState(false);
	useEffect(() => setReduced(prefersReducedMotion()), []);
	return <Text>prefersReducedMotion(): {String(reduced)}</Text>;
}

function ClipboardDemo() {
	const [log, setLog] = useState("Nothing yet");
	useClipboardEvents({
		onCopy: () => setLog("copy event"),
		onCut: () => setLog("cut event"),
		onPaste: (event) =>
			setLog(`paste event: "${event.clipboardData?.getData("text/plain")}"`),
	});

	return (
		<Stack gap="2" alignItems="start">
			<Button
				size="sm"
				variant="outline"
				onClick={async () =>
					toaster.create({
						title: (await copyText("Copied from the showcase"))
							? "Copied"
							: "The browser refused",
					})
				}
			>
				copyText("Copied from the showcase")
			</Button>
			<Text fontSize="sm" color="fg.muted">
				Last window event: {log}
			</Text>
		</Stack>
	);
}

function InViewDemo() {
	const { ref, inView } = useInView<HTMLDivElement>();
	return (
		<Box
			ref={ref}
			p="4"
			rounded="md"
			bg={inView ? "teal.subtle" : "bg.muted"}
			transition="all .6s"
			opacity={inView ? 1 : 0.2}
		>
			{inView ? "In view" : "Not in view yet"}
		</Box>
	);
}

function ImageDemo() {
	const src = `data:image/svg+xml;utf8,${encodeURIComponent(SVG)}`;
	const image = useImage(src);
	const blob = useMemo(() => new Blob([SVG], { type: "image/svg+xml" }), []);
	const url = useBlobUrl(blob);

	return (
		<HStack gap="4">
			<Text fontSize="sm">
				useImage: {image ? `${image.width}×${image.height}` : "loading"}
			</Text>
			{url && <Image src={url} alt="From a blob" boxSize="60px" />}
		</HStack>
	);
}

function DiffDemo() {
	const [before, setBefore] = useState("one\ntwo\nthree");
	const [after, setAfter] = useState("one\n2\nthree\nfour");
	const rows = diffText(before, after);
	const summary = summarizeDiff(rows);

	return (
		<Stack gap="2">
			<HStack align="start">
				<Textarea
					rows={4}
					value={before}
					onChange={(event) => setBefore(event.target.value)}
				/>
				<Textarea
					rows={4}
					value={after}
					onChange={(event) => setAfter(event.target.value)}
				/>
			</HStack>
			<Text fontSize="sm">{JSON.stringify(summary)}</Text>
			<Stack gap="0" fontFamily="mono" fontSize="xs">
				{rows.map((row, index) => (
					<Text
						// biome-ignore lint/suspicious/noArrayIndexKey: rows have no identity
						key={index}
						color={
							row.type === "added"
								? "green.fg"
								: row.type === "removed"
									? "red.fg"
									: undefined
						}
					>
						{row.type === "modified"
							? `~ ${row.before} → ${row.after}`
							: `${{ same: " ", added: "+", removed: "-" }[row.type]} ${row.text}`}
					</Text>
				))}
			</Stack>
		</Stack>
	);
}

function AutosaveDemo() {
	const [state, setState] = useState<AutosaveState>({ status: "saved" });
	const [saves, setSaves] = useState(0);
	const autosave = useMemo(
		() =>
			createAutosave<string>({
				version: 1,
				save: async (_document, version) => {
					await new Promise((resolve) => setTimeout(resolve, 600));
					setSaves((count) => count + 1);
					return version + 1;
				},
				onState: setState,
			}),
		[],
	);
	useEffect(() => () => autosave.dispose(), [autosave]);

	return (
		<Stack gap="2">
			<Textarea
				rows={2}
				placeholder="Type: saves 1 s after the last change"
				onChange={(event) => autosave.change(event.target.value)}
			/>
			<Text fontSize="sm">
				status: <Code>{state.status}</Code> · saves: {saves}
			</Text>
		</Stack>
	);
}

function StoresDemo() {
	const collapsed = useUIStore((state) => state.sidebarCollapsed);
	const toggleSidebar = useUIStore((state) => state.toggleSidebar);

	return (
		<Stack gap="3">
			<HStack>
				<Button size="sm" variant="outline" onClick={() => toggleSidebar()}>
					Toggle sidebar preference
				</Button>
				<Text fontSize="sm">sidebarCollapsed: {String(collapsed)}</Text>
			</HStack>
			<HStack gap="6" align="start">
				<selectionStore.StoreProvider initialState={{ selectedIds: ["1"] }}>
					<Selection />
				</selectionStore.StoreProvider>
				<selectionStore.StoreProvider initialState={{}}>
					<Selection />
				</selectionStore.StoreProvider>
			</HStack>
		</Stack>
	);
}

function Selection() {
	const selectedIds = selectionStore.useStore((state) => state.selectedIds);
	const toggle = selectionStore.useStore((state) => state.toggle);
	return (
		<Stack gap="1">
			<HStack>
				{["1", "2", "3"].map((id) => (
					<Button
						key={id}
						size="xs"
						variant={selectedIds.includes(id) ? "solid" : "outline"}
						onClick={() => toggle(id)}
					>
						{id}
					</Button>
				))}
			</HStack>
			<Text fontSize="xs">selected: {selectedIds.join(", ") || "none"}</Text>
		</Stack>
	);
}

function LinkMetadataDemo() {
	const [result, setResult] = useState<string>("");
	const [loading, setLoading] = useState(false);
	const run = useRef(async () => {
		setLoading(true);
		try {
			setResult(
				JSON.stringify(
					await getLinkMetadata({ data: { url: "https://tanstack.com" } }),
					null,
					2,
				),
			);
		} finally {
			setLoading(false);
		}
	});

	return (
		<Stack gap="2" alignItems="start">
			<Button
				size="sm"
				variant="outline"
				loading={loading}
				onClick={() => run.current()}
			>
				Fetch metadata of tanstack.com
			</Button>
			{result && (
				<Code display="block" whiteSpace="pre" p="2">
					{result}
				</Code>
			)}
		</Stack>
	);
}

function TranslationDemo() {
	const { getLocale, changeLocale } = useTranslation();
	return (
		<HStack>
			<Text fontSize="sm">locale: {getLocale()}</Text>
			<Button size="xs" variant="outline" onClick={() => changeLocale("en")}>
				en
			</Button>
			<Button size="xs" variant="outline" onClick={() => changeLocale("id")}>
				id
			</Button>
		</HStack>
	);
}
