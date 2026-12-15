import { Button, HStack } from "@chakra-ui/react";
import { Fragment } from "react";
import type { TableActions } from "./type";

type ActionSectionProps = {
	actions: TableActions[];
};

export function ActionSection({ actions }: ActionSectionProps) {
	if (actions.length <= 0) return null;

	return (
		<HStack>
			{actions.map((act) =>
				act.cell ? (
					<Fragment key={act.name}>
						{act.cell({ id: act.name, ...act.buttonProps })}
					</Fragment>
				) : (
					<Button
						key={act.name}
						id={act.name}
						colorPalette="teal"
						size="sm"
						variant="surface"
						data-testid={`btn_table-action-${act.name}`}
						{...act.buttonProps}
					>
						{act.startElement}
						{act.label} {act.endElement}
					</Button>
				),
			)}
		</HStack>
	);
}
