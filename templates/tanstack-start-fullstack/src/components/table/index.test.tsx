import { useTable as useReactTable } from "@tanstack/react-table";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { tableFeaturesConfig } from "@/hooks/useTable";
import { renderWithChakra } from "@/test/render";
import type { ExtendedColumnDef } from "@/types";
import Table from ".";
import type { TableProps } from "./type";

type Row = { id: string; name: string };

const data: Row[] = [
	{ id: "1", name: "Ada" },
	{ id: "2", name: "Grace" },
];

const columns: ExtendedColumnDef<Row>[] = [
	{ accessorKey: "name", header: "Name" },
];

function Fixture(props: Pick<TableProps<Row>, "variant" | "hidePagination">) {
	const reactTable = useReactTable({
		features: tableFeaturesConfig,
		columns,
		data,
		manualPagination: true,
	});
	return <Table<Row> reactTable={reactTable} {...props} />;
}

describe("Table", () => {
	it("renders the headers and rows of the default variant", () => {
		renderWithChakra(<Fixture />);
		expect(screen.getByText("Name")).toBeTruthy();
		expect(screen.getByText("Ada")).toBeTruthy();
		expect(screen.getByText("Grace")).toBeTruthy();
		expect(
			screen.getByTestId("btn_next-pagination-table-default"),
		).toBeTruthy();
	});

	it("renders the plain variant and hides pagination", () => {
		renderWithChakra(<Fixture variant="plain" hidePagination />);
		expect(screen.getByText("Ada")).toBeTruthy();
		expect(
			screen.queryByTestId("btn_next-pagination-table-default"),
		).toBeNull();
	});
});
