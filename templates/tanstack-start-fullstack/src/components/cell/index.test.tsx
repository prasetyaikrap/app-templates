import { useTable as useReactTable } from "@tanstack/react-table";
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TableFilterChips } from "@/components/table/filter-chips";
import { tableFeaturesConfig } from "@/hooks/useTable";
import { renderWithChakra } from "@/test/render";
import { ActionsCell } from "./actions-cell";
import { BadgeCell } from "./badge-cell";
import { DateCell, FileSizeCell } from "./date-cell";
import { NumberCell, TextCell } from "./text-cell";

describe("cells", () => {
	it("shows a fallback for empty values", () => {
		renderWithChakra(
			<>
				<TextCell value="" fallback="none" />
				<DateCell value="not a date" fallback="no date" />
				<FileSizeCell bytes={null} fallback="no size" />
			</>,
		);
		expect(screen.getByText("none")).toBeTruthy();
		expect(screen.getByText("no date")).toBeTruthy();
		expect(screen.getByText("no size")).toBeTruthy();
	});

	it("formats dates, sizes and numbers", () => {
		renderWithChakra(
			<>
				<DateCell value="2026-03-05T12:00:00Z" />
				<FileSizeCell bytes={1536} />
				<NumberCell value={1234} locales="en-US" />
			</>,
		);
		expect(screen.getByText("05 Mar 2026")).toBeTruthy();
		expect(screen.getByText("1.5 KB")).toBeTruthy();
		expect(screen.getByText("1,234")).toBeTruthy();
	});

	it("maps a badge value to its label, and keeps an unknown value as is", () => {
		renderWithChakra(
			<>
				<BadgeCell
					value="active"
					options={{ active: { label: "Active", colorPalette: "green" } }}
				/>
				<BadgeCell value="mystery" options={{}} />
			</>,
		);
		expect(screen.getByText("Active")).toBeTruthy();
		expect(screen.getByText("mystery")).toBeTruthy();
	});

	it("renders no menu when every action is hidden", () => {
		const { container } = renderWithChakra(
			<ActionsCell
				items={[{ value: "a", label: "A", hidden: true, onSelect: vi.fn() }]}
			/>,
		);
		expect(container.querySelector("button")).toBeNull();
	});
});

type Row = { id: string; status: string };

function ChipsFixture() {
	const reactTable = useReactTable({
		features: tableFeaturesConfig,
		columns: [{ accessorKey: "status", header: "Status" }],
		data: [] as Row[],
		manualPagination: true,
		manualFiltering: true,
		initialState: {
			columnFilters: [{ id: "owner", value: "Ada" }],
		},
	});
	return (
		<>
			<TableFilterChips
				reactTable={reactTable}
				columnId="status"
				options={[{ value: "active", label: "Active" }]}
			/>
			<span data-testid="filters">
				{JSON.stringify(reactTable.state.columnFilters)}
			</span>
		</>
	);
}

describe("TableFilterChips", () => {
	it("sets and clears the column filter, keeping the others", () => {
		renderWithChakra(<ChipsFixture />);
		const filters = () => screen.getByTestId("filters").textContent;
		expect(filters()).toBe('[{"id":"owner","value":"Ada"}]');

		fireEvent.click(screen.getByText("Active"));
		expect(filters()).toBe(
			'[{"id":"owner","value":"Ada"},{"id":"status","value":"active"}]',
		);

		fireEvent.click(screen.getByText("All"));
		expect(filters()).toBe('[{"id":"owner","value":"Ada"}]');
	});
});
