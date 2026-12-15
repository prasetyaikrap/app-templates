import type { ReactNode } from "react";

type CanAccessProps = {
	children: ReactNode;
	can?: boolean;
};

// CanAccess renders its children when `can` is true (default). It is a plain
// boolean gate; use <HasPermission> to check permissions
export function CanAccess({ children, can = true }: CanAccessProps) {
	if (!can) return null;

	return <>{children}</>;
}
