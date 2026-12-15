import { Link as ChakraLink, type LinkProps } from "@chakra-ui/react";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

type LinkCellProps = {
	children: ReactNode;
	to?: string;
	params?: Record<string, string>;
	href?: string;
	external?: boolean;
	onClick?: () => void;
} & Omit<LinkProps, "children" | "href" | "onClick">;

// A link cell. `to` (+ `params`) is an app route, `href` an address (opened in a new tab when `external`); with only
// `onClick` it acts as a button, e.g. to open a drawer. Truncates long text
export function LinkCell({
	children,
	to,
	params,
	href,
	external = false,
	onClick,
	...linkProps
}: LinkCellProps) {
	if (to) {
		return (
			<ChakraLink
				asChild
				fontSize="sm"
				fontWeight="medium"
				truncate
				{...linkProps}
			>
				<Link to={to} params={params}>
					{children}
				</Link>
			</ChakraLink>
		);
	}

	return (
		<ChakraLink
			fontSize="sm"
			fontWeight="medium"
			truncate
			href={href}
			target={external ? "_blank" : undefined}
			rel={external ? "noopener noreferrer" : undefined}
			onClick={onClick}
			{...linkProps}
		>
			{children}
		</ChakraLink>
	);
}
