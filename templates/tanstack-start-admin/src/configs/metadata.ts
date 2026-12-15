import type { Metadata } from "@/types";
import { ENVS } from "./envs";

export const baseMetadata: Metadata = {
	title: "TanStack Start Admin",
	description:
		"Admin panel template with TanStack Start, Chakra UI and OAuth2 login",
	applicationName: "TanStack Start Admin",
	creator: "Prasetya Ikra Priyadi",
	publisher: "Prasetya Ikra Priyadi",
	authors: [
		{
			name: "Prasetya Ikra Priyadi",
			url: "https://www.linkedin.com/in/prasetya-ikrapriyadi",
		},
	],
	alternates: {
		canonical: ENVS.APP_HOST,
	},
	icons: `${ENVS.APP_HOST}/favicon.ico`,
	openGraph: {
		title: "TanStack Start Admin",
		description:
			"Admin panel template with TanStack Start, Chakra UI and OAuth2 login",
		url: ENVS.APP_HOST,
		siteName: "TanStack Start Admin",
		locale: "id_ID",
		alternateLocale: ["en_US"],
		countryName: "Indonesia",
		type: "website",
		images: [`${ENVS.APP_HOST}/main.png`],
	},
	twitter: {
		card: "summary_large_image",
		title: "TanStack Start Admin",
		description:
			"Admin panel template with TanStack Start, Chakra UI and OAuth2 login",
	},
	category: "technology",
	robots: "index, follow",
	charSet: "utf-8",
	viewport: "width=device-width, initial-scale=1",
};
