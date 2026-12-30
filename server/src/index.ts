import { initDb } from "./db/client.js";
import { buildApp } from "./app.js";
import { config } from "./config.js";
import { startBriefScheduler } from "./briefs/service.js";

async function main() {
  await initDb();
  const app = await buildApp();
  startBriefScheduler();
  await app.listen({ port: config.port, host: config.host });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
