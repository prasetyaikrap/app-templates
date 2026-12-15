import type { StackProps } from "@chakra-ui/react";
import type { ReactTable } from "@tanstack/react-table";
import {
	type FilterChipOption,
	FilterChips,
} from "@/components/ui/filter-chips";
import type { AppTableFeatures } from "@/hooks/useTable";
import type { BaseRecord, ExtendedColumnFilter } from "@/types";

const ALL = "";

type TableFilterChipsProps<T extends BaseRecord> = {
	reactTable: ReactTable<AppTableFeatures, T>;
	columnId: string;
	options: FilterChipOption[];
	allLabel?: string;
} & Omit<StackProps, "children" | "onChange">;

// Quick filter chips for one column of a table: picking a chip sets that column's filter (useTable sends it to the
// data provider and goes back to page 1); the "all" chip clears it. Other column filters, including permanent ones,
// are kept. Use it beside <Filters>, but not on a column that the filter form also edits
export function TableFilterChips<T extends BaseRecord = BaseRecord>({
	reactTable,
	columnId,
	options,
	allLabel = "All",
	...stackProps
}: TableFilterChipsProps<T>) {
	const current = reactTable.state.columnFilters.find(
		(filter) => filter.id === columnId,
	)?.value;
	const value = typeof current === "string" ? current : ALL;

	const handleChange = (next: string) => {
		reactTable.setColumnFilters((previous) => {
			const others = previous.filter(
				(filter: ExtendedColumnFilter) => filter.id !== columnId,
			);
			return next === ALL ? others : [...others, { id: columnId, value: next }];
		});
	};

	return (
		<FilterChips
			options={[{ value: ALL, label: allLabel }, ...options]}
			value={value}
			onValueChange={handleChange}
			testIdPrefix={`table-filter-chip-${columnId}`}
			{...stackProps}
		/>
	);
}
