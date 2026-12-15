// biome-ignore-all lint/correctness/useUniqueElementIds: `id` of the form inputs is the field path, not a DOM id
import { Button, Code, Grid, HStack, Stack, Text } from "@chakra-ui/react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import z from "zod";
import { FormCheckbox } from "@/components/forms/form-checkbox";
import { FormCombobox } from "@/components/forms/form-combobox";
import { FormDaypicker } from "@/components/forms/form-daypicker";
import { FormInput } from "@/components/forms/form-input";
import { FormNumber } from "@/components/forms/form-number";
import { FormRichText } from "@/components/forms/form-rich-text";
import { FormSelect } from "@/components/forms/form-select";
import { FormTextArea } from "@/components/forms/form-text-area";
import type { BaseSelectOptions } from "@/types";
import { Demo, ShowcaseSection } from "./showcase-section";

const ROLE_OPTIONS: BaseSelectOptions[] = [
	{ label: "Admin", value: "admin", description: "Full access" },
	{ label: "Editor", value: "editor", description: "Can edit content" },
	{ label: "Viewer", value: "viewer", description: "Read only" },
];

const COUNTRY_OPTIONS: BaseSelectOptions[] = [
	{ label: "Indonesia", value: "id" },
	{ label: "Japan", value: "jp" },
	{ label: "Germany", value: "de" },
	{ label: "Brazil", value: "br" },
];

const schema = z.object({
	code: z.string().min(3, "At least 3 characters"),
	email: z.email("Invalid email"),
	age: z.number().min(18, "Must be 18 or older"),
	role: z.array(z.any()).min(1, "Pick a role"),
	country: z.array(z.any()).min(1, "Pick a country"),
	due: z.string().min(1, "Pick a date"),
	notes: z.string().min(5, "At least 5 characters"),
	description: z.string().min(1, "Write something"),
	agree: z.literal(true, "You must agree"),
});

type FormValues = {
	code: string;
	email: string;
	age: number;
	role: BaseSelectOptions[];
	country: BaseSelectOptions[];
	due: string;
	notes: string;
	description: string;
	agree: boolean;
};

const DEFAULT_VALUES: FormValues = {
	code: "",
	email: "",
	age: 0,
	role: [],
	country: [],
	due: "",
	notes: "",
	description: "",
	agree: false,
};

// Every form input in src/components/forms, in one React Hook Form form validated with Zod
export function FormsSection() {
	const formProps = useForm<FormValues>({ defaultValues: DEFAULT_VALUES });
	const [submitted, setSubmitted] = useState<string | null>(null);
	const [countries, setCountries] = useState<BaseSelectOptions[]>([]);
	const [loadingCountries, setLoadingCountries] = useState(true);

	useEffect(() => {
		const timer = setTimeout(() => {
			setCountries(COUNTRY_OPTIONS);
			setLoadingCountries(false);
		}, 1200);
		return () => clearTimeout(timer);
	}, []);

	const onSubmit = formProps.handleSubmit((values) => {
		const result = schema.safeParse(values);
		if (!result.success) {
			for (const issue of result.error.issues) {
				formProps.setError(issue.path[0] as keyof FormValues, {
					message: issue.message,
				});
			}
			setSubmitted(null);
			return;
		}
		setSubmitted(JSON.stringify(values, null, 2));
	});

	return (
		<ShowcaseSection
			anchor="forms"
			title="Forms"
			description="Inputs in src/components/forms are controlled by React Hook Form. Pass the form (formProps), the field id and a label; errors show under the field."
		>
			<Demo
				title="All inputs in one form"
				description="Submit with invalid values to see the Zod errors. The country options arrive after 1.2 s: FormSelect picks up options loaded after mount."
				code={`const formProps = useForm<FormValues>({ defaultValues });

<FormInput id="code" label="Code" formProps={formProps} transform={(value) => value.toUpperCase()} />
<FormNumber id="age" label="Age" formProps={formProps} stepper />
<FormSelect id="role" label="Role" formProps={formProps} options={options} />
<FormCombobox id="country" label="Country" formProps={formProps} options={options} />
<FormDaypicker id="due" label="Due date" formProps={formProps} />
<FormTextArea id="notes" label="Notes" formProps={formProps} />
<FormRichText id="description" label="Description" formProps={formProps} placeholder="Write…" />
<FormCheckbox id="agree" label="I agree" formProps={formProps} />

// validate with Zod in handleSubmit: schema.safeParse(values) then formProps.setError(...)`}
			>
				<Stack as="form" gap="4" onSubmit={onSubmit}>
					<Grid templateColumns={{ base: "1fr", md: "1fr 1fr" }} gap="4">
						<FormInput
							id="code"
							label="Code (uppercased by transform)"
							formProps={formProps}
							transform={(value) => value.toUpperCase().replace(/\s/g, "")}
						/>
						<FormInput
							id="email"
							label="Email (type=email, floating label)"
							formProps={formProps}
							floatingLabel
							inputProps={{ type: "email" }}
						/>
						<FormNumber id="age" label="Age" formProps={formProps} stepper />
						<FormSelect
							id="role"
							label="Role (select)"
							formProps={formProps}
							options={ROLE_OPTIONS}
							placeholder="Pick a role"
							portal={false}
						/>
						<FormCombobox
							id="country"
							label="Country (combobox, async options)"
							formProps={formProps}
							options={countries}
							loading={loadingCountries}
							placeholder="Search a country"
							portal={false}
						/>
						<FormDaypicker
							id="due"
							label="Due date"
							formProps={formProps}
							portal={false}
						/>
					</Grid>
					<FormTextArea id="notes" label="Notes" formProps={formProps} />
					<FormRichText
						id="description"
						label="Description (rich text)"
						formProps={formProps}
						placeholder="Write something…"
					/>
					<FormCheckbox
						id="agree"
						label="I agree to the terms"
						formProps={formProps}
					/>
					<HStack>
						<Button type="submit">Submit</Button>
						<Button
							type="button"
							variant="outline"
							onClick={() => {
								formProps.reset(DEFAULT_VALUES);
								setSubmitted(null);
							}}
						>
							Reset
						</Button>
					</HStack>
				</Stack>
				{submitted && (
					<Stack mt="4" gap="1">
						<Text fontWeight="medium">Valid. Submitted values:</Text>
						<Code display="block" whiteSpace="pre" p="3">
							{submitted}
						</Code>
					</Stack>
				)}
			</Demo>
		</ShowcaseSection>
	);
}
