import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithChakra } from "@/test/render";
import { SearchInput } from "./search-input";

describe("SearchInput", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it("calls onSearch once after typing pauses", () => {
		const onSearch = vi.fn();
		renderWithChakra(<SearchInput onSearch={onSearch} debounceMs={500} />);
		const input = screen.getByPlaceholderText("Search");
		fireEvent.change(input, { target: { value: "a" } });
		fireEvent.change(input, { target: { value: "ab" } });
		act(() => {
			vi.advanceTimersByTime(500);
		});
		expect(onSearch).toHaveBeenCalledTimes(1);
		expect(onSearch).toHaveBeenCalledWith("ab");
	});

	it("clears with a single onSearch and drops the pending search", () => {
		const onSearch = vi.fn();
		renderWithChakra(<SearchInput onSearch={onSearch} debounceMs={500} />);
		fireEvent.change(screen.getByPlaceholderText("Search"), {
			target: { value: "abc" },
		});
		fireEvent.click(screen.getByRole("button"));
		act(() => {
			vi.advanceTimersByTime(1000);
		});
		expect(onSearch).toHaveBeenCalledTimes(1);
		expect(onSearch).toHaveBeenCalledWith("");
	});

	it("does not search after unmount", () => {
		const onSearch = vi.fn();
		const { unmount } = renderWithChakra(
			<SearchInput onSearch={onSearch} debounceMs={500} />,
		);
		fireEvent.change(screen.getByPlaceholderText("Search"), {
			target: { value: "abc" },
		});
		unmount();
		act(() => {
			vi.advanceTimersByTime(1000);
		});
		expect(onSearch).not.toHaveBeenCalled();
	});
});
