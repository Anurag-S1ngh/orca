import { buttonVariants } from "@orca/ui/components/button";
import { ArrowRight, Check, X } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { RevealOnScroll, RollingNumber } from "@/components/motion";
import { ToyStrip } from "@/components/toy-cluster";
import { SPEND_BOX_COLOR, SPEND_BOX_LABELS, VERDICT_TEXT } from "@/lib/run";

/*
 * Landing sections under the start form. Every claim and number here comes from
 * the README and docs/evaluation.md; keep them in sync when those change.
 */

const SPEND_BOXES = Object.entries(SPEND_BOX_LABELS) as [
	keyof typeof SPEND_BOX_LABELS,
	(typeof SPEND_BOX_LABELS)[keyof typeof SPEND_BOX_LABELS],
][];

const SEARCH_GOALS = [
	{ label: "Paid tools", color: "bg-toy-blue" },
	{ label: "Paid people (job ads)", color: "bg-toy-green" },
	{ label: "Free workarounds", color: "bg-toy-yellow" },
	{ label: "Evidence against", color: "bg-toy-red" },
	{ label: "Market numbers", color: "bg-decor" },
] as const;

const SectionHeading = ({
	id,
	title,
	children,
}: {
	id: string;
	title: string;
	children: ReactNode;
}) => (
	<div className="mx-auto max-w-[560px] text-center">
		<h2
			className="text-[32px] leading-[1.1] tracking-[-0.02em] text-balance sm:text-[44px]"
			id={id}
		>
			{title}
		</h2>
		<p className="text-muted-foreground mx-auto mt-4 max-w-[440px] text-[15px] leading-normal">
			{children}
		</p>
	</div>
);

/* ---------- Interface fragments: decorative previews of the real screens ---------- */

const SearchFragment = () => (
	<div aria-hidden="true" className="grid gap-2">
		{SEARCH_GOALS.map((goal, i) => (
			<div
				className="bg-background soft-shadow flex items-center gap-2.5 rounded-full px-4 py-2.5 text-sm"
				key={goal.label}
				style={{ marginLeft: `${(i % 2) * 18}px` }}
			>
				<span className={`size-2.5 shrink-0 rounded-full ${goal.color}`} />
				{goal.label}
			</div>
		))}
	</div>
);

const QuoteFragment = () => (
	<div aria-hidden="true" className="grid gap-3">
		<div className="bg-background soft-shadow rounded-[18px] p-4 text-sm">
			<p>“Plans start at £49 a month for teams.”</p>
			<p className="text-toy-green mt-3 flex items-center gap-1.5 text-xs font-medium">
				<span className="bg-toy-green grid size-4 place-items-center rounded-full text-white">
					<Check className="size-3" strokeWidth={3} />
				</span>
				<span className="text-foreground">Quote checked on the page</span>
			</p>
		</div>
		<div className="bg-background soft-shadow ml-6 rounded-[18px] p-4 text-sm opacity-80">
			<p className="text-muted-foreground line-through">
				“Every studio already pays for this.”
			</p>
			<p className="mt-3 flex items-center gap-1.5 text-xs font-medium">
				<span className="bg-toy-red grid size-4 place-items-center rounded-full text-white">
					<X className="size-3" strokeWidth={3} />
				</span>
				Not on the page: rejected
			</p>
		</div>
	</div>
);

const DecisionFragment = () => (
	<div aria-hidden="true" className="grid gap-2 text-sm">
		<div className="bg-background soft-shadow flex items-center gap-3 rounded-2xl px-4 py-3">
			<span className="border-input size-4 rounded-full border-2" />
			Go
		</div>
		<div className="bg-background soft-shadow ring-foreground flex items-center gap-3 rounded-2xl px-4 py-3 ring-2">
			<span className="border-foreground grid size-4 place-items-center rounded-full border-2">
				<span className="bg-foreground size-2 rounded-full" />
			</span>
			Change the target
		</div>
		<div className="bg-background soft-shadow flex items-center gap-3 rounded-2xl px-4 py-3">
			<span className="border-input size-4 rounded-full border-2" />
			Stop
		</div>
	</div>
);

const STEPS = [
	{
		title: "The AI searches both sides",
		body: "15 searches across paid tools, paid people, free workarounds and market numbers. At least 30% look for evidence that they don't pay.",
		fragment: <SearchFragment />,
	},
	{
		title: "Code checks every quote",
		body: "A quote is kept only if it really appears on the page, numbers included. Strength and the headline come from fixed rules, not from the model.",
		fragment: <QuoteFragment />,
	},
	{
		title: "You make the call",
		body: "Mark what doesn't apply to your customer, read the case against, then go, change the target or stop. Orca never decides for you.",
		fragment: <DecisionFragment />,
	},
] as const;

const HowItWorks = () => (
	<section
		aria-labelledby="how-it-works-title"
		className="scroll-mt-24 px-5 py-20 sm:py-28"
		id="how-it-works"
	>
		<RevealOnScroll>
			<SectionHeading id="how-it-works-title" title="Research with receipts">
				Orca searches the web for evidence that your customers spend money on
				the problem, and evidence that they don't. Every claim links to its
				source.
			</SectionHeading>
		</RevealOnScroll>
		<ol className="mx-auto mt-12 grid max-w-6xl gap-4 md:grid-cols-3">
			{STEPS.map((step, index) => (
				<li className="h-full" key={step.title}>
					<RevealOnScroll className="h-full" index={index}>
						<div className="bg-surface flex h-full flex-col rounded-[24px] p-5 sm:p-6">
							<div className="bg-surface-soft flex min-h-[240px] items-center rounded-[20px] p-5">
								<div className="w-full">{step.fragment}</div>
							</div>
							<p className="text-muted-foreground mt-6 font-mono text-xs">
								0{index + 1}
							</p>
							<h3 className="mt-1 text-xl tracking-[-0.02em]">{step.title}</h3>
							<p className="text-muted-foreground mt-2 text-[15px] leading-normal">
								{step.body}
							</p>
						</div>
					</RevealOnScroll>
				</li>
			))}
		</ol>
	</section>
);

const SpendMap = () => (
	<section
		aria-labelledby="spend-map-title"
		className="bg-surface-soft px-5 py-20 sm:py-28"
	>
		<RevealOnScroll>
			<SectionHeading id="spend-map-title" title="See where the money goes">
				Every checked quote lands in one of four boxes, so you see how customers
				handle the problem today, not just whether competitors exist.
			</SectionHeading>
		</RevealOnScroll>
		<ul className="mx-auto mt-12 grid max-w-4xl grid-cols-2 gap-3 lg:grid-cols-4">
			{SPEND_BOXES.map(([box, label], index) => (
				<li key={box}>
					<RevealOnScroll className="h-full" index={index}>
						<div className="bg-background soft-shadow h-full rounded-[20px] p-5">
							<span
								aria-hidden="true"
								className={`block size-8 rounded-full ${SPEND_BOX_COLOR[box]}`}
							/>
							<h3 className="mt-4 text-lg tracking-[-0.02em]">{label.title}</h3>
							<p className="text-muted-foreground mt-1 text-sm">{label.hint}</p>
						</div>
					</RevealOnScroll>
				</li>
			))}
		</ul>
		<RevealOnScroll className="mx-auto mt-10 max-w-3xl text-center" index={2}>
			<p className="text-sm font-medium">The headline is one of four answers</p>
			<ul className="mt-3 flex flex-wrap justify-center gap-2">
				{Object.values(VERDICT_TEXT).map((text) => (
					<li
						className="bg-background rounded-full px-4 py-2 text-sm"
						key={text}
					>
						{text}
					</li>
				))}
			</ul>
			<p className="text-muted-foreground mx-auto mt-4 max-w-[440px] text-sm">
				It is a rule-based summary of what was found, not a market forecast.
				“Not enough evidence” is a valid answer.
			</p>
		</RevealOnScroll>
	</section>
);

const STATS = [
	{
		value: "4 of 6",
		label:
			"test ideas got the expected headline. The other two were one step off, none the opposite way.",
	},
	{
		value: "3.8%",
		label:
			"of quotes the AI proposed were rejected by code because they were not on the page (16 of 421).",
	},
	{
		value: "2 min",
		label:
			"per run with a fast model. About 6 minutes when the free models are busy.",
	},
	{
		value: "€0",
		label:
			"per run. Free tiers and open-weight models only; all you need is a free account.",
	},
] as const;

const Numbers = () => (
	<section aria-labelledby="numbers-title" className="px-5 py-20 sm:py-28">
		<RevealOnScroll>
			<SectionHeading id="numbers-title" title="Measured, not promised">
				Numbers from six test runs in December 2026. The expected answers are
				our judgement, not ground truth.
			</SectionHeading>
		</RevealOnScroll>
		<ul className="mx-auto mt-12 grid max-w-6xl gap-3 sm:grid-cols-2 lg:grid-cols-4">
			{STATS.map((stat, index) => (
				<li key={stat.value}>
					<RevealOnScroll className="h-full" index={index}>
						<div className="bg-surface h-full rounded-[24px] p-6">
							<RollingNumber
								className="font-heading text-[44px] leading-none tracking-[-0.02em]"
								value={stat.value}
							/>
							<p className="text-muted-foreground mt-4 text-[15px] leading-normal">
								{stat.label}
							</p>
						</div>
					</RevealOnScroll>
				</li>
			))}
		</ul>
	</section>
);

const LIMITS = [
	{
		title: "Decide for you",
		body: "The agent never writes the decision, and the report can't include one you didn't write.",
	},
	{
		title: "Guess your market size",
		body: "It suggests sourced numbers and a price. You enter the numbers you can defend.",
	},
	{
		title: "Pretend the web is everything",
		body: "Web evidence over-represents English-language, online businesses. Offline markets can look like “nobody pays” when nobody writes about it.",
	},
] as const;

const Limits = () => (
	<section
		aria-labelledby="limits-title"
		className="bg-surface-soft px-5 py-20 sm:py-28"
	>
		<RevealOnScroll>
			<SectionHeading id="limits-title" title="What Orca won't do">
				Knowing the limits is part of trusting the result.
			</SectionHeading>
		</RevealOnScroll>
		<ul className="mx-auto mt-12 grid max-w-6xl gap-3 md:grid-cols-3">
			{LIMITS.map((limit, index) => (
				<li key={limit.title}>
					<RevealOnScroll className="h-full" index={index}>
						<div className="bg-background soft-shadow h-full rounded-[24px] p-6">
							<span
								aria-hidden="true"
								className="bg-toy-red/15 text-toy-red grid size-10 place-items-center rounded-full"
							>
								<X className="size-5" strokeWidth={2.5} />
							</span>
							<h3 className="mt-4 text-xl tracking-[-0.02em]">{limit.title}</h3>
							<p className="text-muted-foreground mt-2 text-[15px] leading-normal">
								{limit.body}
							</p>
						</div>
					</RevealOnScroll>
				</li>
			))}
		</ul>
	</section>
);

const FinalCall = () => (
	<section aria-labelledby="final-title" className="px-5 py-20 sm:py-28">
		<RevealOnScroll className="mx-auto flex max-w-[560px] flex-col items-center text-center">
			<ToyStrip className="w-full max-w-[420px]" />
			<h2
				className="mt-6 text-[32px] leading-[1.1] tracking-[-0.02em] text-balance sm:text-[44px]"
				id="final-title"
			>
				Before you build, find out if people already pay for it
			</h2>
			<Link className={`${buttonVariants()} mt-8`} href="/new">
				Start research
				<ArrowRight aria-hidden="true" data-icon="inline-end" />
			</Link>
		</RevealOnScroll>
	</section>
);

export const Landing = () => (
	<>
		<HowItWorks />
		<SpendMap />
		<Numbers />
		<Limits />
		<FinalCall />
	</>
);
