import { varlockNextConfigPlugin } from "@varlock/nextjs-integration/plugin";
import type { NextConfig } from "next";

const withVarlock = varlockNextConfigPlugin();

const nextConfig: NextConfig = {
	// Static files served by the API Worker on the same origin (see packages/infra).
	output: "export",
	typedRoutes: true,
	reactCompiler: true,
};

export default withVarlock(nextConfig);
