"use client";

import type { AppRouterClient } from "@orca/api/routers/index";
import { useQuery } from "@tanstack/react-query";
import { apiOrigin, orpc } from "@/utils/orpc";

export type SessionUser = NonNullable<
	Awaited<ReturnType<AppRouterClient["auth"]["session"]>>["user"]
>;

export type SocialProvider = "google" | "github" | "apple" | "microsoft";

const SESSION_STALE_MS = 60_000;

/** Who is signed in. `enabled` is false when the server has no WorkOS keys. */
export const useSession = () =>
	useQuery({
		...orpc.auth.session.queryOptions(),
		staleTime: SESSION_STALE_MS,
		retry: false,
		// If the API is unreachable the header just shows "New research"; no error toast.
		meta: { silentError: true },
	});

/** Only paths inside the app ("/run?id=…"), never another site. */
export const safeReturnPath = (value: string | null | undefined): string =>
	value?.startsWith("/") && !value.startsWith("//") ? value : "/";

/** Orca's login page (also creates the account on first use), coming back to `returnPath`. */
export const loginPageHref = (returnPath: string): string =>
	`/login?${new URLSearchParams({ returnTo: safeReturnPath(returnPath) })}`;

/**
 * The server's sign-in route: straight to a social provider, or to AuthKit's
 * secure email step with the address pre-filled. Browser-only (uses window).
 */
export const authStartUrl = ({
	returnPath,
	provider,
	email,
}: {
	returnPath: string;
	provider?: SocialProvider;
	email?: string;
}): string => {
	const returnTo = new URL(safeReturnPath(returnPath), window.location.origin)
		.href;
	const params = new URLSearchParams({ returnTo });
	if (provider) {
		params.set("provider", provider);
	}
	if (email) {
		params.set("email", email);
	}
	return `${apiOrigin()}/auth/login?${params}`;
};

export const signOutAction = (): string => `${apiOrigin()}/auth/logout`;
