import type { RouterClient } from "@orpc/server";
import { publicProcedure } from "../index";
import { researchRouter } from "./research";

export const appRouter = {
	healthCheck: publicProcedure.handler(() => "OK"),
	research: researchRouter,
};
export type AppRouter = typeof appRouter;
export type AppRouterClient = RouterClient<typeof appRouter>;
