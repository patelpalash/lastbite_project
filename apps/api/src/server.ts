import { createApp, log } from "./app.js";
import { readConfig } from "./config.js";
import { connectFirebase } from "./firebase.js";

const config = readConfig();
const { auth, db } = connectFirebase(config);
const server = createApp({ auth, db, client: config.client }).listen(config.port, "0.0.0.0", () => {
  log("INFO", "LastBite API listening", { port: config.port, mode: config.demo ? "demo" : "cloud" });
});

function shutdown() {
  server.close(() => void db.terminate().finally(() => process.exit(0)));
}

process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
