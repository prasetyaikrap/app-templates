import type { FieldValues, Path, UseFormReturn } from "react-hook-form";
import type { ZodType } from "zod";

/**
 * Validates form values with a Zod schema and puts each issue on its field, so the form inputs show them.
 * @param schema The Zod schema of the form.
 * @param values The current form values.
 * @param formProps The React Hook Form instance.
 * @returns The parsed values, or null when validation failed.
 */
export function validateForm<TFieldValues extends FieldValues>(
	schema: ZodType<TFieldValues>,
	values: TFieldValues,
	formProps: UseFormReturn<TFieldValues>,
): TFieldValues | null {
	const result = schema.safeParse(values);
	if (result.success) return result.data;

	for (const issue of result.error.issues) {
		formProps.setError(issue.path[0] as Path<TFieldValues>, {
			message: issue.message,
		});
	}
	return null;
}
