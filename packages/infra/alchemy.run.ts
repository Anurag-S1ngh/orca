import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";
import * as State from "alchemy/State";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Redacted from "effect/Redacted";
import "varlock/auto-load";

const optionalSecret = (name: string) =>
	Config.Redacted(name).pipe(Config.withDefault(Redacted.make("")));
const optionalString = (name: string, fallback = "") =>
	Config.String(name).pipe(Config.withDefault(fallback));

export const server = Cloudflare.Worker("server", {
	// Fixed name for a short public URL: https://orca.<account-subdomain>.workers.dev
	name: "orca",
	main: "../../apps/server/src/index.ts",
	compatibility: {
		flags: ["nodejs_compat"],
	},
	// The web app is a static export served by this Worker: same origin, no CORS.
	// Build it first (bun run deploy does): apps/web/out.
	assets: {
		directory: "../../apps/web/out",
		runWorkerFirst: ["/rpc/*", "/api-reference/*", "/auth/*"],
		notFoundHandling: "404-page",
	},
	env: {
		DATABASE_URL: Config.Redacted("DATABASE_URL"),
		CORS_ORIGIN: Config.String("CORS_ORIGIN"),
		DATABASE_AUTH_TOKEN: Config.Redacted("DATABASE_AUTH_TOKEN"),
		// Research engine: all optional, empty means "not configured".
		OPENROUTER_API_KEY: optionalSecret("OPENROUTER_API_KEY"),
		TAVILY_API_KEY: optionalSecret("TAVILY_API_KEY"),
		GOOGLE_API_KEY: optionalSecret("GOOGLE_API_KEY"),
		SEARXNG_URL: optionalString("SEARXNG_URL"),
		ENABLE_DUCKDUCKGO: optionalString("ENABLE_DUCKDUCKGO", "true"),
		// Optional sign-in (WorkOS AuthKit). Empty means sign-in is switched off.
		WORKOS_API_KEY: optionalSecret("WORKOS_API_KEY"),
		WORKOS_CLIENT_ID: optionalString("WORKOS_CLIENT_ID"),
		WORKOS_COOKIE_PASSWORD: optionalSecret("WORKOS_COOKIE_PASSWORD"),
	},
	dev: {
		port: 3002,
	},
});

export type ServerEnv = Cloudflare.InferEnv<typeof server>;

export default Alchemy.Stack(
	"orca",
	{
		providers: Cloudflare.providers(),
		// Local file state (packages/infra/.alchemy, git-ignored): the Cloudflare state
		// store needs Secrets Store permissions the deploy token doesn't have.
		state: State.localState(),
	},
	Effect.gen(function* () {
		const serverWorker = yield* server;

		return {
			server: serverWorker.url,
		};
	})
);
