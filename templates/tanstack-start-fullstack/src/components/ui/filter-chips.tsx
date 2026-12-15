import { Button, HStack, type StackProps, Text } from "@chakra-ui/react";

export type FilterChipOption<TValue extends string = string> = {
	value: TValue;
	label: string;
	count?: number;
};

type FilterChipsProps<TValue extends string = string> = {
	options: FilterChipOption<TValue>[];
	value: TValue;
	onValueChange: (value: TValue) => void;
	size?: "2xs" | "xs" | "sm" | "md";
	testIdPrefix?: string;
} & Omit<StackProps, "children">;

// A row of pill buttons where exactly one is selected, for quick list filters. A `count` shows after the label
// when set; `testIdPrefix` names each chip's data-testid as `<prefix>_<value>`
export function FilterChips<TValue extends string = string>({
	options,
	value,
	onValueChange,
	size = "sm",
	testIdPrefix = "filter-chip",
	...stackProps
}: FilterChipsProps<TValue>) {
	return (
		<HStack gap="8px" flexWrap="wrap" role="radiogroup" {...stackProps}>
			{options.map((option) => {
				const selected = option.value === value;
				return (
					<Button
						key={option.value}
						role="radio"
						aria-checked={selected}
						size={size}
						rounded="full"
						variant={selected ? "solid" : "outline"}
						colorPalette="gray"
						onClick={() => onValueChange(option.value)}
						data-testid={`${testIdPrefix}_${option.value}`}
					>
						{option.label}
						{option.count !== undefined && (
							<Text as="span" opacity={0.65} fontWeight="normal">
								{option.count}
							</Text>
						)}
					</Button>
				);
			})}
		</HStack>
	);
}
