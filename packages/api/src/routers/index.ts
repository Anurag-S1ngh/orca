import type { RouterClient } from "@orpc/server";
import { publicProcedure } from "../index";
import { researchRouter } from "./research";

export const appRouter = {
	healthCheck: publicProcedure.handler(() => "OK"),
	auth: {
		/** Who is signed in, and whether sign-in is available at all. */
		session: publicProcedure.handler(({ context }) => ({
			enabled: context.authEnabled,
			user: context.user,
		})),
	},
	research: researchRouter,
};
export type AppRouter = typeof appRouter;
export type AppRouterClient = RouterClient<typeof appRouter>;
