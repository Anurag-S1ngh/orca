"use client";
import { buttonVariants } from "@orca/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@orca/ui/components/dropdown-menu";
import { cn } from "@orca/ui/lib/utils";
import { FolderOpen, LogOut, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef } from "react";
import type { SessionUser } from "@/lib/session";
import { loginPageHref, signOutAction, useSession } from "@/lib/session";
import { ModeToggle } from "./mode-toggle";

const NAV_LINK =
	"text-muted-foreground hover:text-foreground hidden rounded-full px-3 py-2 text-[15px] transition-colors md:inline-flex";

const initialsOf = (user: SessionUser): string => {
	const fromName = [user.firstName, user.lastName]
		.filter(Boolean)
		.map((part) => part?.[0])
		.join("");
	return (fromName || user.email[0] || "?").toUpperCase();
};

/** Goes to Orca's login page and comes back to the current page afterwards. */
const AuthLink = ({
	className,
	children,
}: {
	className: string;
	children: string;
}) => {
	const pathname = usePathname();
	const returnPath = pathname === "/login" ? "/" : pathname;
	return (
		<Link className={className} href={loginPageHref(returnPath) as "/login"}>
			{children}
		</Link>
	);
};

const UserMenu = ({ user }: { user: SessionUser }) => {
	const router = useRouter();
	const signOutForm = useRef<HTMLFormElement>(null);
	const signOut = () => {
		const form = signOutForm.current;
		if (form) {
			form.action = signOutAction();
			(form.elements.namedItem("returnTo") as HTMLInputElement).value =
				`${window.location.origin}/`;
			form.submit();
		}
	};

	return (
		<>
			<DropdownMenu>
				<DropdownMenuTrigger
					aria-label={`Account menu for ${user.email}`}
					className="press-squash bg-toy-blue focus-visible:outline-ring grid size-10 cursor-pointer place-items-center rounded-full text-sm font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2"
				>
					{initialsOf(user)}
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" className="min-w-56">
					<DropdownMenuGroup>
						<DropdownMenuLabel className="truncate">
							{user.email}
						</DropdownMenuLabel>
					</DropdownMenuGroup>
					<DropdownMenuSeparator />
					<DropdownMenuItem onClick={() => router.push("/my-research")}>
						<FolderOpen aria-hidden="true" />
						My research
					</DropdownMenuItem>
					<DropdownMenuItem onClick={signOut}>
						<LogOut aria-hidden="true" />
						Sign out
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
			<form className="hidden" method="post" ref={signOutForm}>
				<input name="returnTo" type="hidden" />
			</form>
		</>
	);
};

const AccountActions = () => {
	const { data } = useSession();

	if (data?.enabled && !data.user) {
		return (
			<AuthLink className={cn(buttonVariants(), "px-4 sm:px-5")}>
				Log in
			</AuthLink>
		);
	}

	return (
		<>
			<Link
				className={cn(
					buttonVariants(),
					data?.user ? "hidden sm:inline-flex" : ""
				)}
				href="/new"
			>
				<Plus aria-hidden="true" data-icon="inline-start" />
				New research
			</Link>
			{data?.user ? <UserMenu user={data.user} /> : null}
		</>
	);
};

export default function Header() {
	const session = useSession();
	const signedIn = Boolean(session.data?.user);

	return (
		<header className="bg-background/85 sticky top-0 z-40 backdrop-blur-md">
			<div className="mx-auto flex max-w-6xl items-center gap-2 px-5 py-4 sm:gap-3 sm:px-8">
				<nav aria-label="Main" className="flex flex-1 items-center gap-2">
					<Link
						className="font-heading mr-3 rounded-full text-[22px] font-medium tracking-[-0.02em]"
						href="/"
					>
						Orca
					</Link>
					<Link
						className={NAV_LINK}
						href={{ pathname: "/", hash: "how-it-works" }}
					>
						How it works
					</Link>
					{signedIn ? (
						<Link className={NAV_LINK} href="/my-research">
							My research
						</Link>
					) : null}
				</nav>
				<AccountActions />
				<ModeToggle />
			</div>
		</header>
	);
}
