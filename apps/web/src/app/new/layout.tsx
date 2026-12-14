import type { Metadata } from "next";

export const metadata: Metadata = {
	title: "New research · Orca",
};

export default function NewResearchLayout({
	children,
}: Readonly<{ children: React.ReactNode }>) {
	return children;
}
