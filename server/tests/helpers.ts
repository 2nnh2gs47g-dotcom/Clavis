import { buildApp } from "../src/app.js";
import { resetDbForTests } from "../src/db/client.js";

export async function makeApp() {
  await resetDbForTests(":memory:");
  const app = await buildApp();
  await app.ready();
  return app;
}

export function cookieFrom(res: { headers: Record<string, unknown> }): string {
  const raw = res.headers["set-cookie"];
  const value = Array.isArray(raw) ? raw[0] : String(raw || "");
  return value.split(";")[0];
}

export async function demoSession(app: Awaited<ReturnType<typeof makeApp>>) {
  const res = await app.inject({ method: "POST", url: "/api/demo/start" });
  return { cookie: cookieFrom(res), user: res.json().user, res };
}

export async function switchRole(app: Awaited<ReturnType<typeof makeApp>>, cookie: string, role: string) {
  const res = await app.inject({
    method: "POST",
    url: "/api/demo/switch-role",
    headers: { cookie, "content-type": "application/json" },
    payload: { role },
  });
  return { cookie: cookieFrom(res) || cookie, user: res.json().user, res };
}
