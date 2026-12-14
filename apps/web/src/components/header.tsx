"use client";
import Link from "next/link";
import { ModeToggle } from "./mode-toggle";

export default function Header() {
	return (
		<header className="border-b">
			<div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-2">
				<nav aria-label="Main" className="flex items-center gap-5 text-sm">
					<Link className="text-base font-semibold" href="/">
						Orca
					</Link>
					<Link
						className="text-muted-foreground hover:text-foreground"
						href="/"
					>
						New research
					</Link>
				</nav>
				<ModeToggle />
			</div>
		</header>
	);
}
