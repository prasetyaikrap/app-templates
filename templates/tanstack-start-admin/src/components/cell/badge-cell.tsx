import { Badge, type BadgeProps } from "@chakra-ui/react";

export type BadgeCellOption = {
	label: string;
	colorPalette: BadgeProps["colorPalette"];
};

type BadgeCellProps = {
	value?: string | null;
	options: Record<string, BadgeCellOption>;
	fallback?: string;
} & Omit<BadgeProps, "children" | "colorPalette">;

// A badge cell: `options` maps each value to its label and colour, e.g.
// { active: { label: "Active", colorPalette: "green" } }. A value missing from the map shows as it is, in gray
export function BadgeCell({
	value,
	options,
	fallback = "-",
	...badgeProps
}: BadgeCellProps) {
	if (!value) return <>{fallback}</>;
	const option = options[value];

	return (
		<Badge
			size="sm"
			colorPalette={option?.colorPalette ?? "gray"}
			{...badgeProps}
		>
			{option?.label ?? value}
		</Badge>
	);
}
