import app from "../src/index";

const DEV_PORT = 3002;
const MAX_IDLE_SECONDS = 255;

export default {
	port: Number(process.env.PORT ?? DEV_PORT),
	// Free-model steps can take a minute; Bun's default 10 s idle timeout would cut them off.
	idleTimeout: MAX_IDLE_SECONDS,
	fetch: app.fetch,
};
