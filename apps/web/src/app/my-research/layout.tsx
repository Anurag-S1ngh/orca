import type { Metadata } from "next";

export const metadata: Metadata = {
	title: "My research · Orca",
};

export default function MyResearchLayout({
	children,
}: Readonly<{ children: React.ReactNode }>) {
	return children;
}
