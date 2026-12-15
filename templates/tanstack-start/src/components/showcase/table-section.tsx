// biome-ignore-all lint/correctness/useUniqueElementIds: `id` of <Table> names the table in its test IDs, not a DOM id
import { Stack } from "@chakra-ui/react";
import { useTable as useReactTable } from "@tanstack/react-table";
import { Plus } from "lucide-react";
import { ActionsCell } from "@/components/cell/actions-cell";
import { BadgeCell } from "@/components/cell/badge-cell";
import { DateCell } from "@/components/cell/date-cell";
import { NumberCell } from "@/components/cell/text-cell";
import { UserCell } from "@/components/cell/user-cell";
import Table from "@/components/table";
import { TableFilterChips } from "@/components/table/filter-chips";
import { tableFeaturesConfig, useTable } from "@/hooks/useTable";
import type { ShowcaseItem } from "@/providers/data/showcase-provider";
import type { BaseSelectOptions, ExtendedColumnDef } from "@/types";
import { Demo, ShowcaseSection } from "./showcase-section";

const STATUS_OPTIONS: BaseSelectOptions[] = [
	{ label: "Active", value: "active" },
	{ label: "Paused", value: "paused" },
	{ label: "Archived", value: "archived" },
];

const STATUS_BADGES = {
	active: { label: "Active", colorPalette: "green" },
	paused: { label: "Paused", colorPalette: "orange" },
	archived: { label: "Archived", colorPalette: "gray" },
} as const;

const COLUMNS: ExtendedColumnDef<ShowcaseItem>[] = [
	{ accessorKey: "id", header: "ID", size: 70 },
	{ accessorKey: "name", header: "Name" },
	{
		accessorKey: "owner",
		header: "Owner",
		cell: ({ row }) => (
			<UserCell
				name={row.original.owner}
				email={`${row.original.owner.toLowerCase()}@example.com`}
			/>
		),
	},
	{
		accessorKey: "status",
		header: "Status",
		cell: ({ getValue }) => (
			<BadgeCell value={getValue() as string} options={STATUS_BADGES} />
		),
	},
	{
		accessorKey: "amount",
		header: "Amount",
		cell: ({ getValue }) => (
			<NumberCell
				value={getValue() as number}
				options={{
					style: "currency",
					currency: "IDR",
					maximumFractionDigits: 0,
				}}
			/>
		),
	},
	{
		accessorKey: "created_at",
		header: "Created",
		enableSorting: false,
		cell: ({ getValue }) => <DateCell value={getValue() as string} />,
	},
	{
		id: "actions",
		header: "",
		enableSorting: false,
		size: 60,
		cell: ({ row }) => (
			<ActionsCell
				items={[
					{ value: "open", label: "Open", onSelect: () => undefined },
					{
						value: "delete",
						label: `Delete ${row.original.name}`,
						danger: true,
						onSelect: () => undefined,
					},
				]}
			/>
		),
	},
];

const STATIC_ROWS: ShowcaseItem[] = [
	{
		id: "a",
		name: "Static row A",
		owner: "Ada",
		status: "active",
		amount: 1200,
		created_at: "2026-01-05T00:00:00Z",
	},
	{
		id: "b",
		name: "Static row B",
		owner: "Grace",
		status: "paused",
		amount: 800,
		created_at: "2026-02-10T00:00:00Z",
	},
];

// The data table: server-driven (useTable + a data provider) with filters, sorting, pagination and actions, and a
// plain static variant
export function TableSection() {
	return (
		<ShowcaseSection
			anchor="table"
			title="Table"
			description="useTable wires TanStack Table to a data provider (here the in-memory showcase provider): paging, sorting and filters become the request. <Table> renders it."
		>
			<Demo
				title="Server-driven table, cell components and filter chips"
				description="Sort by clicking a header, filter with the chips or the form, change pages. Each change refetches from the provider. The cells come from src/components/cell (UserCell, BadgeCell, NumberCell, DateCell, ActionsCell; also TextCell, RelativeTimeCell, FileSizeCell, LinkCell)."
				code={`const { reactTable, core } = useTable<ShowcaseItem>({
  providers: { dataProviderName: "showcase", resource: "showcaseItems", pagination: { pageSize: 5 } },
  columns,
});

<TableFilterChips reactTable={reactTable} columnId="status" options={[…]} />
<Table reactTable={reactTable} core={core} Title="Items"
  filters={{ filtersDef: [{ id: "name", label: "Name", type: "text" }, …] }}
  actions={[{ name: "create", label: "New", startElement: <Plus size={14} /> }]} />`}
			>
				<ServerTable />
			</Demo>

			<Demo
				title="Plain variant, no pagination"
				description='variant="plain" and hidePagination, over rows you already have (no provider).'
				code={`const reactTable = useReactTable({ features: tableFeaturesConfig, columns, data, manualPagination: true });
<Table reactTable={reactTable} variant="plain" hidePagination />`}
			>
				<StaticTable />
			</Demo>
		</ShowcaseSection>
	);
}

function ServerTable() {
	const { reactTable, core } = useTable<ShowcaseItem>({
		providers: {
			dataProviderName: "showcase",
			resource: "showcaseItems",
			pagination: { pageSize: 5 },
		},
		columns: COLUMNS,
	});

	return (
		<Stack gap="3">
			<TableFilterChips
				reactTable={reactTable}
				columnId="status"
				options={STATUS_OPTIONS.map(({ value, label }) => ({ value, label }))}
			/>
			<Table<ShowcaseItem>
				id="showcase"
				reactTable={reactTable}
				core={core}
				Title="Items"
				filters={{
					initialOpen: false,
					filtersDef: [
						{ id: "name", label: "Name", type: "text" },
						{
							id: "status",
							label: "Status",
							type: "select-multi",
							options: STATUS_OPTIONS,
						},
					],
				}}
				actions={[
					{
						name: "create",
						label: "New",
						startElement: <Plus size={14} />,
					},
				]}
			/>
		</Stack>
	);
}

function StaticTable() {
	const reactTable = useReactTable({
		features: tableFeaturesConfig,
		columns: COLUMNS,
		data: STATIC_ROWS,
		manualPagination: true,
	});

	return (
		<Table<ShowcaseItem>
			id="showcase-static"
			reactTable={reactTable}
			variant="plain"
			hidePagination
		/>
	);
}
