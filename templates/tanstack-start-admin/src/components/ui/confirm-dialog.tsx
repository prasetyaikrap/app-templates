import { Button, Dialog } from "@chakra-ui/react";
import type { ReactNode } from "react";
import { Z_INDEX_LEVEL } from "@/configs/constants";
import { PortalWrapper } from "./portal-wrapper";

type ConfirmDialogProps = {
	open: boolean;
	title: string;
	children: ReactNode;
	confirmLabel?: string;
	cancelLabel?: string;
	colorPalette?: "red" | "teal";
	loading?: boolean;
	onClose: () => void;
	onConfirm: () => void;
};

// An alert dialog asking to confirm an action, such as a delete. `colorPalette` is red for destructive actions
// (the default), teal otherwise
export function ConfirmDialog({
	open,
	title,
	children,
	confirmLabel = "Confirm",
	cancelLabel = "Cancel",
	colorPalette = "red",
	loading = false,
	onClose,
	onConfirm,
}: ConfirmDialogProps) {
	return (
		<Dialog.Root
			lazyMount
			role="alertdialog"
			open={open}
			onOpenChange={(details) => {
				if (!details.open) onClose();
			}}
			motionPreset="scale"
			placement="center"
			size="sm"
		>
			<PortalWrapper portal>
				<Dialog.Backdrop zIndex={Z_INDEX_LEVEL.OVERLAY} />
				<Dialog.Positioner zIndex={Z_INDEX_LEVEL.OVERLAY}>
					<Dialog.Content>
						<Dialog.Header>
							<Dialog.Title>{title}</Dialog.Title>
						</Dialog.Header>
						<Dialog.Body fontSize="sm">{children}</Dialog.Body>
						<Dialog.Footer>
							<Button
								variant="outline"
								size="sm"
								onClick={onClose}
								disabled={loading}
							>
								{cancelLabel}
							</Button>
							<Button
								colorPalette={colorPalette}
								size="sm"
								loading={loading}
								onClick={onConfirm}
							>
								{confirmLabel}
							</Button>
						</Dialog.Footer>
					</Dialog.Content>
				</Dialog.Positioner>
			</PortalWrapper>
		</Dialog.Root>
	);
}
