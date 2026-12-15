// Controls that use the keyboard themselves: typing in a field, a slider's arrow keys, a menu or a popover (e.g. the
// color picker). Keys pressed there aren't app shortcuts.
const KEYBOARD_CONTROLS =
	'input, textarea, select, [contenteditable="true"], [role="slider"], [role="menu"], [role="listbox"], [role="dialog"]';

// Whether an event came from a control that handles the keyboard itself, so global shortcuts should skip it
export function isTyping(target: EventTarget | null): boolean {
	return (
		target instanceof Element && target.closest(KEYBOARD_CONTROLS) !== null
	);
}
