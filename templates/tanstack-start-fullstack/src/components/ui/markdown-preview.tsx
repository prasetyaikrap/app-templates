import Markdown from "react-markdown";
import { Prose } from "./prose";

type MarkdownPreviewProps = {
	children: string;
	lines?: number;
} & Omit<React.ComponentProps<typeof Prose>, "children">;

// A short preview of Markdown text, cut off with an ellipsis after `lines` lines (e.g. a description on a card or in a header). Block spacing is flattened so
// headings and lists read like a sentence; raw HTML in the text isn't rendered
export function MarkdownPreview({
	children,
	lines = 1,
	css,
	...proseProps
}: MarkdownPreviewProps) {
	return (
		<Prose
			fontSize="xs"
			lineHeight="1.5"
			color="fg.muted"
			lineClamp={lines}
			css={{
				"& :is(p, h1, h2, h3, h4, h5, h6, ul, ol, li, blockquote, pre)": {
					margin: 0,
					padding: 0,
					fontSize: "inherit",
					lineHeight: "inherit",
				},
				...css,
			}}
			{...proseProps}
		>
			<Markdown>{children}</Markdown>
		</Prose>
	);
}
