import { initDb, closeDb } from "../db/client.js";
import { startDemoWorkspace } from "../services.js";
import { DEMO_WORKSPACES } from "./profiles.js";

async function main() {
  await initDb();
  for (const workspace of DEMO_WORKSPACES) {
    const { user } = await startDemoWorkspace(workspace.id);
    console.log(`Seeded ${workspace.name} (${workspace.id}) as tenant for ${user.email}`);
  }
  await closeDb();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
