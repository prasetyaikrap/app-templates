import { Text, type TextProps } from "@chakra-ui/react";
import { IntlNumberFormat } from "@/utils";

type TextCellProps = {
	value?: string | null;
	variant?: "default" | "strong" | "muted" | "mono";
	fallback?: string;
} & Omit<TextProps, "children">;

// A text cell. `variant` picks the style (strong for a primary column, muted for secondary data, mono for codes and
// keys); an empty value shows `fallback`. Truncates with an ellipsis when given `truncate`
export function TextCell({
	value,
	variant = "default",
	fallback = "-",
	...textProps
}: TextCellProps) {
	return (
		<Text
			fontSize="sm"
			fontWeight={variant === "strong" ? "medium" : undefined}
			color={variant === "muted" || variant === "mono" ? "fg.muted" : undefined}
			fontFamily={variant === "mono" ? "mono" : undefined}
			{...textProps}
		>
			{value || fallback}
		</Text>
	);
}

type NumberCellProps = {
	value?: number | null;
	options?: Intl.NumberFormatOptions;
	locales?: Intl.LocalesArgument;
	fallback?: string;
} & Omit<TextProps, "children">;

// A right-aligned number cell formatted with Intl (e.g. options { style: "currency", currency: "IDR" })
export function NumberCell({
	value,
	options,
	locales,
	fallback = "-",
	...textProps
}: NumberCellProps) {
	return (
		<Text fontSize="sm" textAlign="right" {...textProps}>
			{value === null || value === undefined
				? fallback
				: IntlNumberFormat(value, { locales, ...options })}
		</Text>
	);
}
