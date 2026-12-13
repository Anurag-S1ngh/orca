import type { ServerEnv } from "@orca/infra/alchemy.run";

// This file infers types for the cloudflare:workers environment from your Alchemy Worker.
// @see https://alchemy.run/cloudflare/compute/workers

export type CloudflareEnv = ServerEnv;

declare global {
	type Env = CloudflareEnv;
}

declare module "cloudflare:workers" {
	// biome-ignore lint/style/noNamespace: augments the namespace declared by @cloudflare/workers-types
	namespace Cloudflare {
		// biome-ignore lint/suspicious/noShadow: must reuse the name Env to merge with the global declaration
		export interface Env extends CloudflareEnv {}
	}
}
