import {
	CloseButton,
	Input,
	InputGroup,
	type InputGroupProps,
	type InputProps,
} from "@chakra-ui/react";
import { Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { debounce } from "@/utils";

// A text input with a search icon and a clear button. `value` makes it controlled; `onChange` fires on every
// keystroke, `onSearch` once typing pauses (debounceMs) and immediately on clear (a search still pending is dropped,
// as it is on unmount)
type SearchInputProps = {
	value?: string;
	onChange?: (value: string) => void;
	onSearch?: (value: string) => void;
	debounceMs?: number;
	placeholder?: string;
	clearable?: boolean;
	inputProps?: Omit<InputProps, "value" | "onChange" | "placeholder">;
} & Omit<
	InputGroupProps,
	"children" | "onChange" | "startElement" | "endElement"
>;

export function SearchInput({
	value,
	onChange,
	onSearch,
	debounceMs = 500,
	placeholder = "Search",
	clearable = true,
	inputProps,
	...groupProps
}: SearchInputProps) {
	const [innerValue, setInnerValue] = useState(value ?? "");
	const currentValue = value ?? innerValue;

	useEffect(() => {
		if (value !== undefined) setInnerValue(value);
	}, [value]);

	const onSearchRef = useRef(onSearch);
	onSearchRef.current = onSearch;
	const debouncedSearch = useMemo(
		() => debounce((next: string) => onSearchRef.current?.(next), debounceMs),
		[debounceMs],
	);

	useEffect(() => () => debouncedSearch.cancel(), [debouncedSearch]);

	const handleChange = (next: string) => {
		setInnerValue(next);
		onChange?.(next);
		debouncedSearch(next);
	};

	const handleClear = () => {
		setInnerValue("");
		onChange?.("");
		onSearchRef.current?.("");
		debouncedSearch.cancel();
	};

	return (
		<InputGroup
			startElement={<Search size={16} />}
			endElement={
				clearable && currentValue ? (
					<CloseButton size="xs" me="-2" onClick={handleClear} />
				) : undefined
			}
			{...groupProps}
		>
			<Input
				placeholder={placeholder}
				value={currentValue}
				onChange={(e) => handleChange(e.target.value)}
				{...inputProps}
			/>
		</InputGroup>
	);
}
