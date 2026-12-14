"use client";

import { useEffect, useState } from "react";

export interface RunSection {
	id: string;
	label: string;
}

/**
 * Sticky jump bar for the long run page: Result, Summary, Evidence, Decide.
 * The section in view is highlighted; links are plain #anchors, so they work
 * with the keyboard and without JavaScript.
 */
export function SectionNav({ sections }: { sections: RunSection[] }) {
	const [active, setActive] = useState(sections[0]?.id);
	const ids = sections.map((s) => s.id).join(",");

	useEffect(() => {
		const elements = ids
			.split(",")
			.map((id) => document.querySelector<HTMLElement>(`#${CSS.escape(id)}`))
			.filter((el): el is HTMLElement => el !== null);
		// A section counts as current while it crosses the band just below the sticky bars.
		const observer = new IntersectionObserver(
			(entries) => {
				const visible = entries
					.filter((entry) => entry.isIntersecting)
					.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
				if (visible[0]) {
					setActive(visible[0].target.id);
				}
			},
			{ rootMargin: "-140px 0px -55% 0px" }
		);
		for (const element of elements) {
			observer.observe(element);
		}
		return () => observer.disconnect();
	}, [ids]);

	return (
		<nav
			aria-label="Run sections"
			className="bg-background/85 sticky top-[72px] z-30 -mx-5 px-5 py-2 backdrop-blur-md"
		>
			<ul className="bg-surface mx-auto flex w-fit max-w-full gap-1 overflow-x-auto rounded-full p-1">
				{sections.map((section) => {
					const current = section.id === active;
					return (
						<li className="shrink-0" key={section.id}>
							<a
								aria-current={current ? "true" : undefined}
								className={`press-squash focus-visible:outline-ring flex min-h-9 items-center rounded-full px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 ${current ? "bg-foreground text-background" : "text-muted-foreground hover:bg-background hover:text-foreground"}`}
								href={`#${section.id}`}
								onClick={() => setActive(section.id)}
							>
								{section.label}
							</a>
						</li>
					);
				})}
			</ul>
		</nav>
	);
}
