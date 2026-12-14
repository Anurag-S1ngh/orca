"use client";

import { cn } from "@orca/ui/lib/utils";
import type { CSSProperties, ReactNode } from "react";
import { useEffect, useRef, useState } from "react";

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
const DIGIT_PATTERN = /\d/u;
const NO_BREAK_SPACE = "\u00a0";

/** A plain space would collapse inside the flex row, so it becomes a no-break space. */
const visibleChar = (char: string): string =>
	char === " " ? NO_BREAK_SPACE : char;

const prefersReducedMotion = (): boolean =>
	typeof window !== "undefined" &&
	window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const Digit = ({ value }: { value: number }) => (
	<span className="relative inline-block h-[1lh] overflow-hidden">
		<span className="invisible">{value}</span>
		<span
			className="ease-spring absolute inset-x-0 top-0 flex flex-col items-center transition-transform duration-700"
			style={{ transform: `translateY(${-value * 10}%)` }}
		>
			{DIGITS.map((d) => (
				<span className="h-[1lh]" key={d}>
					{d}
				</span>
			))}
		</span>
	</span>
);

/**
 * Shows a number whose digits roll into place like an odometer.
 * Screen readers get the plain text; the rolling strip is hidden from them.
 */
export const RollingNumber = ({
	value,
	className,
}: {
	value: number | string;
	className?: string;
}) => {
	const text = typeof value === "number" ? value.toLocaleString() : value;
	const ref = useRef<HTMLSpanElement>(null);
	const [settled, setSettled] = useState(false);

	// Roll in once the number is on screen, so below-the-fold figures aren't spent early.
	useEffect(() => {
		const element = ref.current;
		if (!element || prefersReducedMotion()) {
			setSettled(true);
			return;
		}
		const observer = new IntersectionObserver(([entry]) => {
			if (entry?.isIntersecting) {
				setSettled(true);
				observer.disconnect();
			}
		});
		observer.observe(element);
		return () => observer.disconnect();
	}, []);

	const chars = [...text];
	return (
		<span className={cn("inline-flex", className)} ref={ref}>
			<span className="sr-only">{text}</span>
			<span aria-hidden="true" className="inline-flex select-none">
				{chars.map((char, index) => {
					const key = `${chars.length - index}`;
					return DIGIT_PATTERN.test(char) ? (
						<Digit key={key} value={settled ? Number(char) : 0} />
					) : (
						<span key={key}>{visibleChar(char)}</span>
					);
				})}
			</span>
		</span>
	);
};

/**
 * Pops its children in (scale from 0.8 with overshoot) when scrolled into view.
 * Renders visible by default, so content never depends on JavaScript; only
 * blocks that start below the fold are hidden, after mount, until they appear.
 */
export const RevealOnScroll = ({
	className,
	children,
	index = 0,
}: {
	className?: string;
	children: ReactNode;
	index?: number;
}) => {
	const ref = useRef<HTMLDivElement>(null);
	const [state, setState] = useState<"idle" | "waiting" | "shown">("idle");

	useEffect(() => {
		const element = ref.current;
		if (!element || prefersReducedMotion()) {
			return;
		}
		if (element.getBoundingClientRect().top < window.innerHeight) {
			return;
		}
		setState("waiting");
		const observer = new IntersectionObserver(
			([entry]) => {
				if (entry?.isIntersecting) {
					setState("shown");
					observer.disconnect();
				}
			},
			{ rootMargin: "0px 0px -10% 0px" }
		);
		observer.observe(element);
		return () => observer.disconnect();
	}, []);

	return (
		<div
			className={cn(
				state === "waiting" && "opacity-0",
				state === "shown" && "pop-in",
				className
			)}
			ref={ref}
			style={{ "--pop-index": index } as CSSProperties}
		>
			{children}
		</div>
	);
};
