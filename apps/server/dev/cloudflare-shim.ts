// Local dev without Cloudflare: `cloudflare:workers` only exists in workerd,
// so this preload maps its `env` to process.env (loaded from apps/server/.env).
import { plugin } from "bun";

plugin({
	name: "cloudflare-workers-shim",
	setup(build) {
		build.module("cloudflare:workers", () => ({
			exports: { env: process.env },
			loader: "object",
		}));
	},
});
