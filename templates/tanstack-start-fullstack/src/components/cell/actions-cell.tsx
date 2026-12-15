import { IconButton, Menu } from "@chakra-ui/react";
import { MoreVertical } from "lucide-react";
import type { ReactNode } from "react";
import { PortalWrapper } from "@/components/ui/portal-wrapper";

export type ActionsCellItem = {
	value: string;
	label: string;
	icon?: ReactNode;
	danger?: boolean;
	hidden?: boolean;
	disabled?: boolean;
	onSelect: () => void;
};

type ActionsCellProps = {
	items: ActionsCellItem[];
	label?: string;
};

// A "more" (⋮) menu for a row's actions. Items with `hidden` (e.g. a missing permission) are left out, and the menu
// is not shown when none is left; `danger` colours an item red (e.g. Delete)
export function ActionsCell({ items, label = "Actions" }: ActionsCellProps) {
	const visible = items.filter((item) => !item.hidden);
	if (visible.length === 0) return null;

	return (
		<Menu.Root positioning={{ placement: "bottom-end" }}>
			<Menu.Trigger asChild>
				<IconButton aria-label={label} size="xs" variant="ghost">
					<MoreVertical size={16} />
				</IconButton>
			</Menu.Trigger>
			<PortalWrapper portal>
				<Menu.Positioner>
					<Menu.Content>
						{visible.map((item) => (
							<Menu.Item
								key={item.value}
								value={item.value}
								disabled={item.disabled}
								color={item.danger ? "fg.error" : undefined}
								onSelect={item.onSelect}
							>
								{item.icon}
								{item.label}
							</Menu.Item>
						))}
					</Menu.Content>
				</Menu.Positioner>
			</PortalWrapper>
		</Menu.Root>
	);
}
