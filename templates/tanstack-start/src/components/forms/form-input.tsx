import {
	defineStyle,
	Field,
	Input,
	InputGroup,
	type InputProps,
} from "@chakra-ui/react";
import { useEffect, useState } from "react";
import type { FieldValues } from "react-hook-form";
import type { BaseFormInputProps } from "./types";

// Input types whose caret can be set; the others (number, email) throw on setSelectionRange
const SELECTABLE_TYPES = new Set(["text", "search", "url", "tel", "password"]);

// `transform` rewrites the typed value before it reaches the form (e.g. uppercase, strip spaces)
type FormInputProps<TFieldValues extends FieldValues = FieldValues> = {
	inputProps?: InputProps;
	inputGroupProps?: Omit<React.ComponentProps<typeof InputGroup>, "children">;
	onValueChange?: (value: string) => void;
	transform?: (value: string) => string;
} & BaseFormInputProps<TFieldValues, any, TFieldValues>;

export function FormInput<TFieldValues extends FieldValues = FieldValues>({
	id,
	label,
	formProps,
	floatingLabel = false,
	onValueChange,
	transform,
	inputProps,
	inputGroupProps,
	labelProps,
	fieldProps,
}: FormInputProps<TFieldValues>) {
	const {
		register,
		formState: { errors },
		watch,
	} = formProps;

	const { onChange, ...registerProps } = register(id);
	const { onChange: inputOnChange, ...restInputProps } = inputProps ?? {};
	const fieldValue = watch(id) as string;
	const [focused, setFocused] = useState(false);
	const shouldFloat = (fieldValue ?? "").length > 0 || focused;

	const floatingStyles = defineStyle({
		pos: "absolute",
		bg: "bg",
		px: "0.5",
		top: "2.5",
		insetStart: "3",
		fontWeight: "normal",
		pointerEvents: "none",
		transition: "position",
		color: "fg.muted",
		"&[data-float]": {
			top: "-3",
			insetStart: "2",
			color: "fg",
		},
	});

	useEffect(() => {
		if (!onValueChange) return;
		onValueChange(fieldValue);
	}, [fieldValue]);

	return (
		<Field.Root invalid={!!errors[id]} {...fieldProps}>
			{!floatingLabel && (
				<Field.Label data-testid={`txt_label-${id}`} {...labelProps}>
					{label} <Field.RequiredIndicator />
				</Field.Label>
			)}
			<InputGroup {...inputGroupProps}>
				<Input
					{...registerProps}
					onChange={(e) => {
						if (transform) {
							const { selectionStart, selectionEnd, type } = e.target;
							const value = e.target.value;
							const transformed = transform(value);
							const shift = value.length - transformed.length;
							e.target.value = transformed;
							if (SELECTABLE_TYPES.has(type)) {
								e.target.setSelectionRange(
									selectionStart === null
										? null
										: Math.max(0, selectionStart - shift),
									selectionEnd === null
										? null
										: Math.max(0, selectionEnd - shift),
								);
							}
						}
						onChange(e);
						inputOnChange?.(e);
					}}
					data-float={shouldFloat || undefined}
					onFocus={() => {
						setFocused(true);
					}}
					onBlur={() => {
						setFocused(false);
					}}
					data-testid={`input_${id}`}
					{...restInputProps}
				/>
			</InputGroup>

			{floatingLabel && (
				<Field.Label
					{...labelProps}
					css={{ ...floatingStyles, ...labelProps?.css }}
					data-float={shouldFloat || undefined}
					data-testid={`txt_label-${id}`}
					_dark={{ bg: "#111111" }}
				>
					{label} <Field.RequiredIndicator />
				</Field.Label>
			)}
			<Field.ErrorText>{errors[id]?.message as string}</Field.ErrorText>
		</Field.Root>
	);
}
