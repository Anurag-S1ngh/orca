"use client";

import { Button } from "@orca/ui/components/button";
import { Input } from "@orca/ui/components/input";
import { Label } from "@orca/ui/components/label";
import { cn } from "@orca/ui/lib/utils";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import type { FormEvent, ReactNode } from "react";
import { Suspense, useEffect, useState } from "react";
import {
	AppleLogo,
	GitHubLogo,
	GoogleLogo,
	MicrosoftLogo,
} from "@/components/provider-logos";
import { ToyStrip } from "@/components/toy-cluster";
import type { SocialProvider } from "@/lib/session";
import { authStartUrl, safeReturnPath, useSession } from "@/lib/session";

const TITLE = "Log in to Orca";
const LEAD =
	"New here? Just continue: your free account is created the first time.";

const SOCIAL: { id: SocialProvider; label: string; logo: ReactNode }[] = [
	{ id: "google", label: "Google", logo: <GoogleLogo /> },
	{ id: "github", label: "GitHub", logo: <GitHubLogo /> },
	{ id: "apple", label: "Apple", logo: <AppleLogo /> },
	{ id: "microsoft", label: "Microsoft", logo: <MicrosoftLogo /> },
];

const PROVIDER_BUTTON =
	"press-squash bg-surface hover:bg-accent focus-visible:outline-ring flex h-12 items-center justify-center gap-2.5 rounded-full px-4 text-[15px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2";

function LoginForm() {
	const params = useSearchParams();
	const router = useRouter();
	const session = useSession();
	const returnPath = safeReturnPath(params.get("returnTo"));
	const [email, setEmail] = useState("");
	const [leaving, setLeaving] = useState(false);

	// Already signed in: nothing to do here, go back to where they were heading.
	const signedIn = Boolean(session.data?.user);
	useEffect(() => {
		if (signedIn) {
			router.replace(returnPath as Parameters<typeof router.replace>[0]);
		}
	}, [signedIn, returnPath, router]);

	const go = (url: string) => {
		setLeaving(true);
		window.location.assign(url);
	};

	const onEmail = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		go(authStartUrl({ returnPath, email: email.trim() }));
	};

	if (session.data && !session.data.enabled) {
		return (
			<p className="bg-surface rounded-[24px] p-6 text-center text-[15px]">
				Accounts are not switched on for this server.
			</p>
		);
	}

	return (
		<>
			<div className="grid grid-cols-3 gap-2">
				{SOCIAL.slice(0, 3).map((provider) => (
					<button
						className={PROVIDER_BUTTON}
						disabled={leaving}
						key={provider.id}
						onClick={() =>
							go(authStartUrl({ returnPath, provider: provider.id }))
						}
						type="button"
					>
						{provider.logo}
						<span>{provider.label}</span>
					</button>
				))}
			</div>
			{SOCIAL.slice(3).map((provider) => (
				<button
					className={cn(PROVIDER_BUTTON, "mt-2 w-full")}
					disabled={leaving}
					key={provider.id}
					onClick={() =>
						go(authStartUrl({ returnPath, provider: provider.id }))
					}
					type="button"
				>
					{provider.logo}
					<span>Continue with {provider.label}</span>
				</button>
			))}

			<div className="text-muted-foreground my-7 flex items-center gap-4 text-xs font-medium tracking-wide uppercase">
				<span className="bg-border h-px flex-1" />
				or
				<span className="bg-border h-px flex-1" />
			</div>

			<form className="grid gap-4" onSubmit={onEmail}>
				<div className="grid gap-2">
					<Label htmlFor="email">Email</Label>
					<Input
						autoComplete="email"
						id="email"
						inputMode="email"
						maxLength={254}
						onChange={(e) => setEmail(e.target.value)}
						placeholder="you@company.com"
						required
						type="email"
						value={email}
					/>
				</div>
				<Button className="h-12 w-full" disabled={leaving} type="submit">
					{leaving ? "Redirecting…" : "Continue with email"}
					<ArrowRight aria-hidden="true" data-icon="inline-end" />
				</Button>
			</form>
		</>
	);
}

export default function LoginPage() {
	return (
		<main className="flex justify-center px-5 pt-8 pb-20 sm:pt-12">
			<div className="w-full max-w-[440px]">
				<ToyStrip className="pop-in mx-auto mb-6 w-full max-w-[300px]" />
				<h1 className="text-center text-[32px] leading-[1.1] tracking-[-0.02em] sm:text-[40px]">
					{TITLE}
				</h1>
				<p className="text-muted-foreground mt-3 text-center text-[15px]">
					{LEAD}
				</p>
				<div className="mt-8">
					<Suspense fallback={null}>
						<LoginForm />
					</Suspense>
				</div>
				<p className="text-muted-foreground mt-10 flex items-start justify-center gap-2 text-center text-xs">
					<LockKeyhole aria-hidden="true" className="mt-px size-3.5 shrink-0" />
					<span>
						Sign-in is handled securely by WorkOS. Orca only keeps your account
						ID with your research runs.
					</span>
				</p>
			</div>
		</main>
	);
}
