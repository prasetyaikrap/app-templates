import type { Metadata } from "@/types";
import { ENVS } from "./envs";

export const baseMetadata: Metadata = {
	title: "TanStack Start Fullstack",
	description:
		"Fullstack template with TanStack Start, Chakra UI, Drizzle (Postgres) and session auth",
	applicationName: "TanStack Start Fullstack",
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
		title: "TanStack Start Fullstack",
		description:
			"Fullstack template with TanStack Start, Chakra UI, Drizzle (Postgres) and session auth",
		url: ENVS.APP_HOST,
		siteName: "TanStack Start Fullstack",
		locale: "id_ID",
		alternateLocale: ["en_US"],
		countryName: "Indonesia",
		type: "website",
		images: [`${ENVS.APP_HOST}/main.png`],
	},
	twitter: {
		card: "summary_large_image",
		title: "TanStack Start Fullstack",
		description:
			"Fullstack template with TanStack Start, Chakra UI, Drizzle (Postgres) and session auth",
	},
	category: "technology",
	robots: "index, follow",
	charSet: "utf-8",
	viewport: "width=device-width, initial-scale=1",
};
