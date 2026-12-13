import app from "../src/index";

const DEV_PORT = 3002;

export default { port: Number(process.env.PORT ?? DEV_PORT), fetch: app.fetch };
