import { Input } from "@orca/ui/components/input";
import { Label } from "@orca/ui/components/label";
import { RollingNumber } from "@/components/motion";
import type { MarketMaths, RunState } from "@/lib/run";
import { domainOf, yearlyRevenue } from "@/lib/run";

export interface MathsDraft {
	currency: string;
	customers: string;
	monthlyPrice: string;
	sharePercent: string;
}

/** Parsed maths, or undefined while any number is missing or invalid. */
export function parseMaths(draft: MathsDraft): MarketMaths | undefined {
	const customers = Number(draft.customers);
	const sharePercent = Number(draft.sharePercent);
	const monthlyPrice = Number(draft.monthlyPrice);
	const valid =
		Number.isInteger(customers) &&
		customers > 0 &&
		sharePercent > 0 &&
		sharePercent <= 100 &&
		monthlyPrice > 0;
	return valid
		? {
				customers,
				sharePercent,
				monthlyPrice,
				currency: draft.currency.trim() || "EUR",
			}
		: undefined;
}

/** Suggested monthly price: the middle of the first price range found in the evidence. */
export function suggestedDraft(run: RunState): MathsDraft {
	const [range] = run.headline.monthlyPrices;
	return {
		customers: "",
		sharePercent: "5",
		monthlyPrice: range ? String(Math.round((range.min + range.max) / 2)) : "",
		currency: range?.currency ?? "EUR",
	};
}

const MAX_HINTS = 3;

export function MarketMathsFields({
	run,
	draft,
	onChange,
}: {
	run: RunState;
	draft: MathsDraft;
	onChange: (draft: MathsDraft) => void;
}) {
	const maths = parseMaths(draft);
	const hints = run.evidence
		.filter(
			(e) => e.sourceType === "report" && e.founderVote !== "not_relevant"
		)
		.slice(0, MAX_HINTS);
	const set =
		(key: keyof MathsDraft) => (e: React.ChangeEvent<HTMLInputElement>) =>
			onChange({ ...draft, [key]: e.target.value });

	return (
		<fieldset className="bg-background grid gap-3 rounded-[20px] p-4 sm:p-5">
			<legend className="float-left mb-1 w-full text-base">
				Market maths{" "}
				<span className="text-muted-foreground">(optional, your numbers)</span>
			</legend>
			<p className="text-muted-foreground clear-left text-sm">
				Orca does not guess market size. Enter numbers you can defend; the price
				is pre-filled from the prices found.
			</p>
			{hints.length > 0 ? (
				<ul className="text-muted-foreground grid gap-1 text-xs">
					{hints.map((h) => (
						<li key={h.id}>
							“{h.quote}” ({domainOf(h.url)})
						</li>
					))}
				</ul>
			) : null}
			<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
				<div className="grid gap-1">
					<Label htmlFor="customers">Customers in the region</Label>
					<Input
						id="customers"
						inputMode="numeric"
						min={1}
						onChange={set("customers")}
						type="number"
						value={draft.customers}
					/>
				</div>
				<div className="grid gap-1">
					<Label htmlFor="share">Share you could win (%)</Label>
					<Input
						id="share"
						max={100}
						min={0.1}
						onChange={set("sharePercent")}
						step="0.1"
						type="number"
						value={draft.sharePercent}
					/>
				</div>
				<div className="grid gap-1">
					<Label htmlFor="price">Price per month</Label>
					<Input
						id="price"
						min={0.01}
						onChange={set("monthlyPrice")}
						step="0.01"
						type="number"
						value={draft.monthlyPrice}
					/>
				</div>
				<div className="grid gap-1">
					<Label htmlFor="currency">Currency</Label>
					<Input
						id="currency"
						maxLength={10}
						onChange={set("currency")}
						value={draft.currency}
					/>
				</div>
			</div>
			<p
				aria-live="polite"
				className="bg-surface rounded-2xl px-4 py-3 text-sm"
			>
				{maths ? (
					<>
						{`${maths.customers.toLocaleString()} × ${maths.sharePercent}% × ${maths.monthlyPrice} ${maths.currency} × 12 = `}
						<strong className="font-heading text-base font-medium">
							<RollingNumber value={Math.round(yearlyRevenue(maths))} />{" "}
							{maths.currency}
						</strong>
						{" per year"}
					</>
				) : (
					"Fill in all numbers to see the yearly revenue."
				)}
			</p>
		</fieldset>
	);
}
