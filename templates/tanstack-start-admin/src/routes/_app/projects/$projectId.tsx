import { Button, Stack } from "@chakra-ui/react";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { HasPermission } from "@/components/layouts/has-permission";
import { PageLayout } from "@/components/layouts/page-layout";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FilterChips } from "@/components/ui/filter-chips";
import { SearchInput } from "@/components/ui/search-input";
import { APP_PERMISSION, RBAC_SCOPE } from "@/configs/permissions";
import { RBACProvider } from "@/providers/rbac";
import type { RBACScope } from "@/providers/rbac/type";

type Status = "all" | "open" | "done";

type Row = { id: string; name: string; status: Exclude<Status, "all"> };

const ROWS: Row[] = [
	{ id: "1", name: "Design the landing page", status: "done" },
	{ id: "2", name: "Wire up the API", status: "open" },
	{ id: "3", name: "Write the docs", status: "open" },
];

export const Route = createFileRoute("/_app/projects/$projectId")({
	beforeLoad: ({ context, location, params }) => {
		const rbacScope: RBACScope = {
			[RBAC_SCOPE.ORG]: "org-1",
			[RBAC_SCOPE.PROJECT]: params.projectId,
		};
		const rbacProvider = new RBACProvider({
			userInfo: context.authState.user ?? null,
			params: rbacScope,
		});
		rbacProvider.checkRouteAccess({
			permissions: [APP_PERMISSION.PROJECT_VIEW],
			location,
		});

		return { rbacScope };
	},
	component: RouteComponent,
});

function RouteComponent() {
	const { projectId } = Route.useParams();
	const [search, setSearch] = useState("");
	const [status, setStatus] = useState<Status>("all");
	const [confirmOpen, setConfirmOpen] = useState(false);

	const rows = ROWS.filter(
		(row) =>
			(status === "all" || row.status === status) &&
			row.name.toLowerCase().includes(search.toLowerCase()),
	);

	return (
		<PageLayout
			title={`Project ${projectId}`}
			subtitle="Edit is only available where you hold project_edit"
			actions={
				<>
					<HasPermission permissions={[APP_PERMISSION.PROJECT_EDIT]}>
						<Button size="sm">Edit</Button>
					</HasPermission>
					<Button
						size="sm"
						colorPalette="red"
						variant="outline"
						onClick={() => setConfirmOpen(true)}
					>
						Delete
					</Button>
				</>
			}
		>
			<Stack direction={{ base: "column", md: "row" }} justify="space-between">
				<FilterChips<Status>
					options={[
						{ value: "all", label: "All" },
						{ value: "open", label: "Open" },
						{ value: "done", label: "Done" },
					]}
					value={status}
					onValueChange={setStatus}
				/>
				<SearchInput maxW="22rem" onSearch={setSearch} />
			</Stack>
			<Stack gap="0" borderWidth="1px" rounded="xl" overflow="hidden">
				{rows.map((row) => (
					<Stack
						key={row.id}
						direction="row"
						justify="space-between"
						p="3"
						borderTopWidth={row.id === rows[0]?.id ? "0" : "1px"}
					>
						<span>{row.name}</span>
						<span>{row.status}</span>
					</Stack>
				))}
			</Stack>
			<ConfirmDialog
				open={confirmOpen}
				title="Delete project"
				confirmLabel="Delete"
				onClose={() => setConfirmOpen(false)}
				onConfirm={() => setConfirmOpen(false)}
			>
				Delete {projectId}? This can't be undone.
			</ConfirmDialog>
		</PageLayout>
	);
}
