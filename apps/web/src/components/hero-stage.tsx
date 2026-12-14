"use client";

import { cn } from "@orca/ui/lib/utils";
import type { PointerEvent, ReactNode } from "react";
import { useEffect, useRef } from "react";

/** How quickly the illustration catches up with the pointer (0..1 per frame). */
const FOLLOW = 0.08;
const SETTLED = 0.001;

/**
 * Hero wrapper that turns the mouse position into two CSS variables, --mx and
 * --my (-1..1), eased on every frame so pieces glide instead of snapping. The
 * illustration reads them for parallax and for eyes that follow the pointer.
 * Mouse only; touch and reduced-motion users get the still layout.
 */
export function HeroStage({
	className,
	children,
}: {
	className?: string;
	children: ReactNode;
}) {
	const ref = useRef<HTMLElement>(null);
	const target = useRef({ x: 0, y: 0 });
	const current = useRef({ x: 0, y: 0 });
	const frame = useRef<number | null>(null);

	const step = () => {
		const element = ref.current;
		if (!element) {
			frame.current = null;
			return;
		}
		const dx = target.current.x - current.current.x;
		const dy = target.current.y - current.current.y;
		current.current.x += dx * FOLLOW;
		current.current.y += dy * FOLLOW;
		element.style.setProperty("--mx", current.current.x.toFixed(4));
		element.style.setProperty("--my", current.current.y.toFixed(4));
		frame.current =
			Math.abs(dx) + Math.abs(dy) > SETTLED
				? requestAnimationFrame(step)
				: null;
	};

	const kick = () => {
		frame.current ??= requestAnimationFrame(step);
	};

	const reducedMotion = () =>
		window.matchMedia("(prefers-reduced-motion: reduce)").matches;

	const onPointerMove = (event: PointerEvent<HTMLElement>) => {
		if (event.pointerType !== "mouse" || reducedMotion()) {
			return;
		}
		const box = event.currentTarget.getBoundingClientRect();
		target.current = {
			x: ((event.clientX - box.left) / box.width) * 2 - 1,
			y: ((event.clientY - box.top) / box.height) * 2 - 1,
		};
		kick();
	};

	const onPointerLeave = () => {
		target.current = { x: 0, y: 0 };
		kick();
	};

	useEffect(
		() => () => {
			if (frame.current !== null) {
				cancelAnimationFrame(frame.current);
			}
		},
		[]
	);

	return (
		<section
			className={cn("relative", className)}
			onPointerLeave={onPointerLeave}
			onPointerMove={onPointerMove}
			ref={ref}
		>
			{children}
		</section>
	);
}
