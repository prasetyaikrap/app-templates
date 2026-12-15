import { HStack, Text } from "@chakra-ui/react";
import { type Cell, flexRender } from "@tanstack/react-table";
import { format } from "date-fns";
import { match } from "ts-pattern";
import type { AppTableFeatures } from "@/hooks/useTable";
import type { BaseRecord, ExtendedColumnDef } from "@/types";
import { IntlNumberFormat } from "@/utils";

type CellRenderProps<T extends BaseRecord> = {
	cell: Cell<AppTableFeatures, T, unknown>;
};

export function CellRender<T extends BaseRecord>({ cell }: CellRenderProps<T>) {
	const columnDef = cell.column.columnDef as ExtendedColumnDef;
	const strFormat = columnDef.format;
	const type = columnDef.type;

	return match({ type, format: strFormat })
		.with({ type: "date" }, () => {
			const value = (cell.getValue() as string) || "";
			return (
				<Text w="full" textAlign={columnDef.textAlign}>
					{value ? format(value, columnDef.format || "dd MMMM yyyy") : "-"}
				</Text>
			);
		})
		.with({ type: "currency", format: "IDR" }, () => {
			const value = (cell.getValue() as number) || 0;
			return (
				<HStack w="full" justifyContent="space-between">
					<Text>Rp</Text>
					<Text textAlign={columnDef.textAlign || "right"}>
						{IntlNumberFormat(value, {
							currency: "IDR",
							minimumFractionDigits: 2,
							maximumFractionDigits: 2,
						})}
					</Text>
				</HStack>
			);
		})
		.with({ type: "currency", format: "USD" }, () => {
			const value = (cell.getValue() as number) || 0;
			return (
				<HStack w="full" justifyContent="space-between">
					<Text>Rp</Text>
					<Text textAlign={columnDef.textAlign || "right"}>
						{IntlNumberFormat(value, {
							locales: "US-us",
							currency: "USD",
							minimumFractionDigits: 2,
							maximumFractionDigits: 2,
						})}
					</Text>
				</HStack>
			);
		})
		.with({ type: "number", format: "IDR" }, () => {
			const value = (cell.getValue() as number) || 0;
			return (
				<Text w="full" textAlign={columnDef.textAlign || "right"}>
					{IntlNumberFormat(value, {
						currency: "IDR",
						minimumFractionDigits: 2,
						maximumFractionDigits: 2,
					})}
				</Text>
			);
		})
		.with({ type: "number", format: "USD" }, () => {
			const value = (cell.getValue() as number) || 0;
			return (
				<Text w="full" textAlign={columnDef.textAlign || "right"}>
					{IntlNumberFormat(value, {
						locales: "US-us",
						currency: "USD",
						minimumFractionDigits: 2,
						maximumFractionDigits: 2,
					})}
				</Text>
			);
		})
		.otherwise(() => flexRender(cell.column.columnDef.cell, cell.getContext()));
}
