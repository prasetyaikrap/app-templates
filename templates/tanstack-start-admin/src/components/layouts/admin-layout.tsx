import {
	Accordion,
	Box,
	Button,
	Link as ChakraLink,
	Container,
	Heading,
	IconButton,
	Image,
	LinkBox,
	LinkOverlay,
	Span,
	Stack,
} from "@chakra-ui/react";
import { Link } from "@tanstack/react-router";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Z_INDEX_LEVEL } from "@/configs/constants";
import { useLogout } from "@/hooks/useLogout";
import { useMenu } from "@/hooks/useMenu";
import { usePermission } from "@/hooks/usePermission";
import { useSidebarCollapse } from "@/hooks/useSidebarCollapse";
import { useTranslation } from "@/hooks/useTranslation";
import { CanAccess } from "./can-access";

export default function AdminLayout({
	children,
	group = "",
}: Readonly<{
	children: ReactNode;
	group?: string;
}>) {
	const refineMenu = useMenu();
	const { collapsed, toggleCollapsed } = useSidebarCollapse();

	return (
		<Stack
			position="relative"
			minH="100vh"
			pt="80px"
			pl={collapsed ? "90px" : "250px"}
			transition="all ease .5s"
		>
			<Header
				menuProps={refineMenu}
				collapsed={collapsed}
				toggleCollapsed={toggleCollapsed}
				group={group}
			/>
			<Sidebar
				menuProps={refineMenu}
				collapsed={collapsed}
				toggleCollapsed={toggleCollapsed}
				group={group}
			/>
			<Container maxW="full" p="16px">
				{children}
			</Container>
		</Stack>
	);
}

type HeaderProps = {
	menuProps: ReturnType<typeof useMenu>;
	collapsed: boolean;
	toggleCollapsed: (isCollapsed?: boolean) => void;
	group: string;
};

function Header({ collapsed }: HeaderProps) {
	const { logout, isLoggingOut } = useLogout();
	const { translate } = useTranslation();
	return (
		<Stack
			position="fixed"
			zIndex={Z_INDEX_LEVEL.LAYOUT}
			top="0"
			left={collapsed ? "90px" : "250px"}
			direction="row"
			width={`calc(100% - ${collapsed ? "90px" : "250px"})`}
			minH="80px"
			boxShadow="md"
			bgColor="white"
			justifyContent="space-between"
			alignItems="center"
			padding="10px 80px 10px 40px"
			transition="all ease .5s"
		>
			<Box />
			<Stack direction="row" justifyContent="flex-end">
				<Button onClick={logout} loading={isLoggingOut}>
					{translate("auth.logout.button")}
				</Button>
			</Stack>
		</Stack>
	);
}

type SideBarProps = {
	menuProps: ReturnType<typeof useMenu>;
	collapsed: boolean;
	toggleCollapsed: (isCollapsed?: boolean) => void;
	group: string;
};

function Sidebar({
	menuProps,
	collapsed,
	toggleCollapsed,
	group,
}: SideBarProps) {
	const { menuItems } = menuProps;
	const groupMenuItems = group
		? menuItems.filter((item) => item.meta?.group === group)
		: menuItems;

	return (
		<Stack
			position="fixed"
			zIndex={Z_INDEX_LEVEL.LAYOUT}
			top="0"
			left="0"
			width={collapsed ? "90px" : "250px"}
			height="100vh"
			bgColor="white"
			boxShadow="md"
			gap="16px"
			transition="all ease .5s"
			_dark={{ bgColor: "blackAlpha.800" }}
		>
			<IconButton
				aria-label="sidebar-collapse-toggle"
				position="absolute"
				top="2em"
				right="-2.2em"
				color="blackAlpha.800"
				bgColor="white"
				_dark={{ bgColor: "blackAlpha.800", color: "white" }}
				shadow="sm"
				size="xs"
				onClick={() => toggleCollapsed()}
				transition="all ease .5s"
			>
				{collapsed ? <ChevronRightIcon /> : <ChevronLeftIcon />}
			</IconButton>
			<Stack
				direction="row"
				alignItems="center"
				justifyContent={collapsed ? "center" : "start"}
				p="20px"
				transition="all ease .5s"
			>
				<ChakraLink asChild display="flex" variant="plain">
					<Link to="/">
						<Image
							src="/logo-app.png"
							alt="Tanstack Start"
							boxSize="40px"
							bg="blue.900"
							borderRadius="full"
						/>
						{!collapsed && (
							<Heading
								as="h1"
								fontSize="18px"
								textWrap="nowrap"
								overflow="hidden"
								textOverflow="ellipsis"
							>
								Tanstack Start
							</Heading>
						)}
					</Link>
				</ChakraLink>
			</Stack>
			<Stack>
				{groupMenuItems.map((item) => (
					<MenuItem
						key={item.name}
						item={item}
						collapsed={collapsed}
						menuProps={menuProps}
						toggleCollapsed={toggleCollapsed}
					/>
				))}
			</Stack>
		</Stack>
	);
}

type MenuItemProps = {
	item: ReturnType<typeof useMenu>["menuItems"][number];
	menuProps: ReturnType<typeof useMenu>;
	collapsed: boolean;
	toggleCollapsed: (isCollapsed?: boolean) => void;
	parents?: string[];
};

function MenuItem({
	item,
	menuProps,
	collapsed,
	toggleCollapsed,
	parents = [],
}: MenuItemProps) {
	const { rbacProvider } = usePermission();
	const { selectedKey, defaultOpenKeys, pathParams } = menuProps;
	const fontSize = "1rem";
	const isSelected = selectedKey.includes(item.key);
	const hasChildren = item.children.length > 0;

	if (hasChildren) {
		return (
			<CanAccess
				key={item.name}
				can={
					item.permissions.length === 0 || rbacProvider.canAny(item.permissions)
				}
			>
				<Accordion.Root
					key={item.name}
					variant="plain"
					defaultValue={defaultOpenKeys}
					collapsible
				>
					<Accordion.Item value={item.name}>
						<Accordion.ItemTrigger
							fontSize={fontSize}
							p="10px 20px"
							cursor="pointer"
							bgColor={isSelected ? "blue.50" : "transparent"}
							_hover={{ bgColor: "blue.50", _dark: { bgColor: "blue.800" } }}
							onClick={() => {
								if (collapsed) toggleCollapsed(false);
							}}
						>
							<Span
								display="flex"
								flexDir="row"
								flex="1"
								gap="8px"
								justifyContent={collapsed ? "center" : "start"}
								alignItems="center"
							>
								{item.icon}
								{!collapsed && item.label}
							</Span>
							<Accordion.ItemIndicator />
						</Accordion.ItemTrigger>
						<Accordion.ItemContent>
							<Accordion.ItemBody py="0" pl="16px" pt="8px" spaceY="8px">
								{item.children.map((childItem) => (
									<MenuItem
										key={childItem.name}
										item={childItem}
										menuProps={menuProps}
										parents={[...parents, item.name]}
										collapsed={collapsed}
										toggleCollapsed={toggleCollapsed}
									/>
								))}
							</Accordion.ItemBody>
						</Accordion.ItemContent>
					</Accordion.Item>
				</Accordion.Root>
			</CanAccess>
		);
	}

	return (
		<CanAccess
			key={item.name}
			can={
				item.permissions.length === 0 || rbacProvider.canAny(item.permissions)
			}
		>
			<LinkBox
				key={item.name}
				display="flex"
				flexDir="row"
				alignItems="center"
				gap="8px"
				p="10px 20px"
				fontSize={fontSize}
				justifyContent={collapsed ? "center" : "start"}
				bgColor={isSelected ? "blue.50" : "transparent"}
				_hover={{ bgColor: "blue.50", _dark: { bgColor: "blue.800" } }}
				transition="all ease .5s"
				cursor="pointer"
				onClick={() => {
					if (collapsed) toggleCollapsed(false);
				}}
			>
				{item.meta?.icon}
				{!collapsed && (
					<LinkOverlay asChild>
						<Link to={item.path as string} params={pathParams}>
							{item.meta?.label}
						</Link>
					</LinkOverlay>
				)}
			</LinkBox>
		</CanAccess>
	);
}
