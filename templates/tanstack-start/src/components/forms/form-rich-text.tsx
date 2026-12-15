import { Field } from "@chakra-ui/react";
import { Placeholder } from "@tiptap/extension-placeholder";
import { Markdown } from "@tiptap/markdown";
import { type Editor, type Extensions, useEditor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { type ReactNode, useEffect } from "react";
import {
	type Control,
	Controller,
	type ControllerRenderProps,
	type FieldValues,
} from "react-hook-form";
import {
	Control as RichTextControl,
	RichTextEditor,
	type RichTextEditorProps,
} from "../ui/rich-text-editor";
import type { BaseFormInputProps } from "./types";

// What the field's value is stored as
export type RichTextFormat = "html" | "markdown";

// `format` defaults to "html"; with "markdown" the value is read and written as Markdown. `placeholder` shows while the
// editor is empty and is read when the editor is created. `extensions` default to StarterKit (Markdown and the placeholder are added
// on top). `toolbar` defaults to bold, italic, strikethrough and lists; pass null to hide it
type FormRichTextProps<TFieldValues extends FieldValues = FieldValues> = {
	inputProps?: Omit<RichTextEditorProps, "editor">;
	format?: RichTextFormat;
	placeholder?: string;
	extensions?: Extensions;
	toolbar?: ReactNode;
	onValueChange?: (value: string) => void;
} & BaseFormInputProps<TFieldValues, any, TFieldValues>;

// The value is the editor's HTML (or Markdown, with format="markdown"), or "" when the editor is empty, so required/min rules in the schema work as they
// do for a plain text input
export function FormRichText<TFieldValues extends FieldValues = FieldValues>({
	id,
	label,
	formProps,
	inputProps,
	format = "html",
	placeholder,
	extensions,
	toolbar,
	onValueChange,
	labelProps,
	fieldProps,
}: FormRichTextProps<TFieldValues>) {
	const {
		control,
		formState: { errors },
	} = formProps;

	return (
		<Field.Root invalid={!!errors[id]} {...fieldProps}>
			<Field.Label data-testid={`txt_label-${id}`} {...labelProps}>
				{label} <Field.RequiredIndicator />
			</Field.Label>
			<Controller
				name={id}
				control={control as unknown as Control<FieldValues>}
				render={({ field }) => (
					<RichTextField
						id={id}
						field={field}
						inputProps={inputProps}
						format={format}
						placeholder={placeholder}
						extensions={extensions}
						toolbar={toolbar}
						onValueChange={onValueChange}
					/>
				)}
			/>
			<Field.ErrorText>{errors[id]?.message as string}</Field.ErrorText>
		</Field.Root>
	);
}

type RichTextFieldProps = {
	id: string;
	field: ControllerRenderProps<FieldValues, string>;
	inputProps?: Omit<RichTextEditorProps, "editor">;
	format: RichTextFormat;
	placeholder?: string;
	extensions?: Extensions;
	toolbar?: ReactNode;
	onValueChange?: (value: string) => void;
};

function readValue(editor: Editor, format: RichTextFormat) {
	if (editor.isEmpty) return "";
	return format === "markdown" ? editor.getMarkdown() : editor.getHTML();
}

// A separate component so the editor is created once per field, not on every Controller render
function RichTextField({
	id,
	field,
	inputProps,
	format,
	placeholder,
	extensions,
	toolbar,
	onValueChange,
}: RichTextFieldProps) {
	const disabled = Boolean(inputProps?.disabled || field.disabled);
	const value = (field.value as string) ?? "";

	const baseExtensions = extensions ?? [StarterKit];
	const hasExtension = (name: string) =>
		baseExtensions.some((extension) => extension.name === name);

	const editor = useEditor({
		content: value,
		contentType: format,
		extensions: [
			...baseExtensions,
			...(format === "markdown" && !hasExtension(Markdown.name)
				? [Markdown]
				: []),
			...(placeholder && !hasExtension(Placeholder.name)
				? [Placeholder.configure({ placeholder })]
				: []),
		],
		editable: !disabled,
		shouldRerenderOnTransaction: true,
		immediatelyRender: false,
		onUpdate: ({ editor }) => {
			const next = readValue(editor, format);
			field.onChange(next);
			onValueChange?.(next);
		},
		onBlur: () => field.onBlur(),
	});

	// Lets the form focus the editor, e.g. on the first invalid field after submit
	useEffect(() => {
		if (!editor) return;
		field.ref({ focus: () => editor.commands.focus() });
	}, [editor, field.ref]);

	// Picks up values set from outside the editor (reset, setValue); typing already matches, so it's skipped
	useEffect(() => {
		if (!editor) return;
		if (value !== readValue(editor, format)) {
			editor.commands.setContent(value, {
				emitUpdate: false,
				contentType: format,
			});
		}
	}, [editor, value, format]);

	useEffect(() => {
		editor?.setEditable(!disabled);
	}, [editor, disabled]);

	if (!editor) return null;

	return (
		<RichTextEditor.Root
			editor={editor}
			disabled={disabled}
			w="full"
			css={{ "--content-min-height": "120px", fontSize: "sm" }}
			data-testid={`input_${id}`}
			{...inputProps}
		>
			{toolbar !== null && (
				<RichTextEditor.Toolbar>
					{toolbar ?? (
						<>
							<RichTextEditor.ControlGroup>
								<RichTextControl.Bold />
								<RichTextControl.Italic />
								<RichTextControl.Strikethrough />
							</RichTextEditor.ControlGroup>
							<RichTextEditor.ControlGroup>
								<RichTextControl.BulletList />
								<RichTextControl.OrderedList />
							</RichTextEditor.ControlGroup>
						</>
					)}
				</RichTextEditor.Toolbar>
			)}
			<RichTextEditor.Content />
		</RichTextEditor.Root>
	);
}
