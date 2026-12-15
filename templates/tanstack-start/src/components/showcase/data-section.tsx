import { Button, HStack, Spinner, Stack, Text } from "@chakra-ui/react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toaster } from "@/components/ui/toaster";
import { useCreate } from "@/hooks/useCreate";
import { useDelete } from "@/hooks/useDelete";
import { useInfiniteList } from "@/hooks/useInfiniteList";
import { useList } from "@/hooks/useList";
import { useOne } from "@/hooks/useOne";
import { useRevealedText } from "@/hooks/useRevealedText";
import { useSSEventStream } from "@/hooks/useSSEventStream";
import { useUpdate } from "@/hooks/useUpdate";
import type {
	ShowcaseComment,
	ShowcaseItem,
} from "@/providers/data/showcase-provider";
import { invalidateResources } from "@/utils";
import { Demo, ShowcaseSection } from "./showcase-section";

const ITEMS = "showcaseItems";

// The data hooks, running against the in-memory showcase provider: reads, mutations, cursor and page-based infinite
// loading, and streaming
export function DataSection() {
	return (
		<ShowcaseSection
			anchor="data"
			title="Data hooks"
			description="Components never call fetch: a hook calls a data provider (src/providers/data). This page uses showcase-provider.ts, an in-memory provider, so everything works without a backend."
		>
			<Demo
				title="useList, useCreate, useUpdate, useDelete"
				description="Mutations return the provider's envelope; invalidateResources refetches every query of a resource."
				code={`const { queryResult } = useList<ShowcaseItem>({
  dataProviderName: "showcase", resource: "showcaseItems", pagination: { pageSize: 5 },
});
const create = useCreate({ dataProviderName: "showcase", resource: "showcaseItems",
  onSuccess: () => invalidateResources(queryClient, ["showcaseItems"]) });
create.mutate({ name: "Hello" });`}
			>
				<ListAndMutations />
			</Demo>

			<Demo
				title="useOne"
				description="Read one record by id."
				code={`const { queryResult } = useOne<ShowcaseItem>({ dataProviderName: "showcase", resource: "showcaseItems", id: "1" });`}
			>
				<OneItem />
			</Demo>

			<Demo
				title="useInfiniteList (page based)"
				code={`const { queryResult } = useInfiniteList<ShowcaseItem>({ …, pagination: { pageSize: 5 } });
queryResult.fetchNextPage(); queryResult.hasNextPage;`}
			>
				<InfiniteItems />
			</Demo>

			<Demo
				title="useInfiniteList (cursor based)"
				description='meta.paginationMode "cursor": the hook follows metadata.next_cursor and sends it to the data provider as meta.cursor.'
				code={`useInfiniteList<ShowcaseComment>({ dataProviderName: "showcase", resource: "showcaseComments",
  meta: { paginationMode: "cursor" } });`}
			>
				<InfiniteComments />
			</Demo>

			<Demo
				title="useSSEventStream + useRevealedText"
				description="A server-sent events stream: handlers per event name. useRevealedText paces the text like a typing reply."
				code={`const stream = useSSEventStream<{ prompt: string }, { token: { token: string } }>({
  dataProviderName: "showcase", resource: "showcaseReply",
  events: { token: ({ token }) => setText((text) => text + token) },
});
stream.mutate({ prompt: "Hello" }); stream.abort();`}
			>
				<StreamDemo />
			</Demo>
		</ShowcaseSection>
	);
}

function ListAndMutations() {
	const queryClient = useQueryClient();
	const { queryResult } = useList<ShowcaseItem>({
		dataProviderName: "showcase",
		resource: ITEMS,
		pagination: { pageSize: 5 },
		sorters: [{ field: "id", order: "desc" }],
	});
	const refresh = () => invalidateResources(queryClient, [ITEMS]);
	const create = useCreate({
		dataProviderName: "showcase",
		resource: ITEMS,
		onSuccess: refresh,
	});
	return (
		<Stack gap="2">
			<HStack>
				<Button
					size="sm"
					loading={create.isPending}
					onClick={() =>
						create.mutate(
							{ name: `Created ${new Date().toLocaleTimeString()}` },
							{
								onSuccess: () =>
									toaster.create({ title: "Created", type: "success" }),
							},
						)
					}
				>
					Create
				</Button>
				{queryResult.isFetching && <Spinner size="sm" />}
			</HStack>
			{queryResult.data?.data.map((item) => (
				<ItemRow key={item.id} item={item} onChanged={refresh} />
			))}
		</Stack>
	);
}

type ItemRowProps = {
	item: ShowcaseItem;
	onChanged: () => void;
};

// One row with its own update and delete mutations: the record's id is given to the hook
function ItemRow({ item, onChanged }: ItemRowProps) {
	const update = useUpdate({
		dataProviderName: "showcase",
		resource: ITEMS,
		id: item.id,
		onSuccess: onChanged,
	});
	const remove = useDelete({
		dataProviderName: "showcase",
		resource: ITEMS,
		id: item.id,
		onSuccess: onChanged,
	});

	return (
		<HStack justify="space-between" borderWidth="1px" p="2" rounded="md">
			<Text>
				{item.name} · {item.status}
			</Text>
			<HStack>
				<Button
					size="xs"
					variant="outline"
					loading={update.isPending}
					onClick={() =>
						update.mutate({
							status: item.status === "active" ? "paused" : "active",
						})
					}
				>
					Toggle status
				</Button>
				<Button
					size="xs"
					variant="outline"
					colorPalette="red"
					loading={remove.isPending}
					onClick={() => remove.mutate({})}
				>
					Delete
				</Button>
			</HStack>
		</HStack>
	);
}

function OneItem() {
	const { queryResult } = useOne<ShowcaseItem>({
		dataProviderName: "showcase",
		resource: ITEMS,
		id: "1",
	});

	if (queryResult.isLoading) return <Spinner size="sm" />;
	return (
		<Text>
			{queryResult.data?.data.name} owned by {queryResult.data?.data.owner}
		</Text>
	);
}

function InfiniteItems() {
	const { queryResult } = useInfiniteList<ShowcaseItem>({
		dataProviderName: "showcase",
		resource: ITEMS,
		pagination: { pageSize: 5 },
	});
	const rows = queryResult.data?.pages.flatMap((page) => page.data) ?? [];

	return (
		<Stack gap="2">
			<Text fontSize="sm">{rows.map((row) => row.name).join(", ")}</Text>
			<Button
				size="sm"
				alignSelf="start"
				variant="outline"
				disabled={!queryResult.hasNextPage}
				loading={queryResult.isFetchingNextPage}
				onClick={() => queryResult.fetchNextPage()}
			>
				{queryResult.hasNextPage ? "Load more" : "No more"}
			</Button>
		</Stack>
	);
}

function InfiniteComments() {
	const { queryResult } = useInfiniteList<ShowcaseComment>({
		dataProviderName: "showcase",
		resource: "showcaseComments",
		meta: { paginationMode: "cursor" },
	});
	const comments = queryResult.data?.pages.flatMap((page) => page.data) ?? [];

	return (
		<Stack gap="2">
			<Text fontSize="sm">
				{comments.map((comment) => comment.text).join(" · ")}
			</Text>
			<Button
				size="sm"
				alignSelf="start"
				variant="outline"
				disabled={!queryResult.hasNextPage}
				loading={queryResult.isFetchingNextPage}
				onClick={() => queryResult.fetchNextPage()}
			>
				{queryResult.hasNextPage ? "Load older comments" : "No more"}
			</Button>
		</Stack>
	);
}

function StreamDemo() {
	const [raw, setRaw] = useState("");
	const [flush, setFlush] = useState(0);
	const stream = useSSEventStream<
		{ prompt: string },
		{ token: { token: string }; complete: string }
	>({
		dataProviderName: "showcase",
		resource: "showcaseReply",
		events: { token: ({ token }) => setRaw((text) => text + token) },
		onMutate: () => setRaw(""),
	});
	const { text, revealing } = useRevealedText(raw, {
		animate: true,
		flushSignal: flush,
	});

	return (
		<Stack gap="2">
			<HStack>
				<Button
					size="sm"
					loading={stream.isPending}
					onClick={() => stream.mutate({ prompt: "What is a data provider?" })}
				>
					Stream a reply
				</Button>
				<Button
					size="sm"
					variant="outline"
					onClick={() => {
						stream.abort();
						setFlush((value) => value + 1);
					}}
				>
					Stop
				</Button>
			</HStack>
			<Text minH="6" fontSize="sm">
				{text}
				{revealing && "▍"}
			</Text>
		</Stack>
	);
}
