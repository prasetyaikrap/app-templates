import { HStack, Stack, Text } from "@chakra-ui/react";
import { Avatar } from "@/components/ui/avatar";

type UserCellProps = {
	name: string;
	email?: string;
	avatar?: string;
};

// An avatar with the user's name and, under it, their email
export function UserCell({ name, email, avatar }: UserCellProps) {
	return (
		<HStack gap="3" minW="0">
			<Avatar size="sm" name={name} src={avatar || undefined} />
			<Stack gap="0" minW="0">
				<Text fontSize="sm" fontWeight="medium" truncate>
					{name}
				</Text>
				{email && (
					<Text fontSize="xs" color="fg.muted" truncate>
						{email}
					</Text>
				)}
			</Stack>
		</HStack>
	);
}
