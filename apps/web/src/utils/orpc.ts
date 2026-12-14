import type { AppRouterClient } from "@orca/api/routers/index";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
	environmentManager,
	QueryCache,
	QueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";

export function createQueryClient() {
	return new QueryClient({
		queryCache: new QueryCache({
			onError: (error, query) => {
				// Background checks (e.g. "who is signed in") fail quietly; the UI has a fallback.
				if (query.meta?.silentError) {
					return;
				}
				toast.error(`Error: ${error.message}`, {
					action: {
						label: "retry",
						onClick: () => {
							query.invalidate();
						},
					},
				});
			},
		}),
	});
}

let browserQueryClient: QueryClient | undefined;

export function getQueryClient() {
	if (environmentManager.isServer()) {
		return createQueryClient();
	}

	browserQueryClient ??= createQueryClient();
	return browserQueryClient;
}

const SERVER_URL = (process.env.NEXT_PUBLIC_SERVER_URL ?? "").replace(
	/\/$/u,
	""
);

/** The API origin: empty in production, where the API is served from the same origin as the app. */
export const apiOrigin = (): string => SERVER_URL || window.location.origin;

export const link = new RPCLink({
	url: () => `${apiOrigin()}/rpc`,
	// Sends the sign-in cookie; needed in local dev, where the API runs on another port.
	fetch: (request, init) => fetch(request, { ...init, credentials: "include" }),
});

export const client: AppRouterClient = createORPCClient(link);

export const orpc = createTanstackQueryUtils(client);
