import { Text, type TextProps } from "@chakra-ui/react";
import { format } from "date-fns";
import { formatFileSize, formatRelativeTime } from "@/utils";

type DateCellProps = {
	value?: string | Date | null;
	dateFormat?: string;
	fallback?: string;
} & Omit<TextProps, "children">;

// A date cell formatted with date-fns (default "dd MMM yyyy"); an empty or invalid date shows `fallback`
export function DateCell({
	value,
	dateFormat = "dd MMM yyyy",
	fallback = "-",
	...textProps
}: DateCellProps) {
	const date = value ? new Date(value) : null;
	const valid = date !== null && !Number.isNaN(date.getTime());

	return (
		<Text fontSize="sm" color="fg.muted" whiteSpace="nowrap" {...textProps}>
			{valid ? format(date, dateFormat) : fallback}
		</Text>
	);
}

type RelativeTimeCellProps = {
	value?: string | Date | null;
	fallback?: string;
} & Omit<TextProps, "children">;

// A "5 min ago" cell (see formatRelativeTime); the full date is in the tooltip title
export function RelativeTimeCell({
	value,
	fallback = "-",
	...textProps
}: RelativeTimeCellProps) {
	const text = value ? formatRelativeTime(value) : "";

	return (
		<Text
			fontSize="sm"
			color="fg.muted"
			whiteSpace="nowrap"
			title={value ? String(value) : undefined}
			{...textProps}
		>
			{text || fallback}
		</Text>
	);
}

type FileSizeCellProps = {
	bytes?: number | null;
	fallback?: string;
} & Omit<TextProps, "children">;

// A file size cell: 512 B, 1.5 KB, 2.3 MB
export function FileSizeCell({
	bytes,
	fallback = "-",
	...textProps
}: FileSizeCellProps) {
	return (
		<Text fontSize="sm" color="fg.muted" {...textProps}>
			{bytes === null || bytes === undefined ? fallback : formatFileSize(bytes)}
		</Text>
	);
}
