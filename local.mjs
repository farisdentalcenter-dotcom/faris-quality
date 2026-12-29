// يشغل المنصة على حاسبتك ويه نسخة وهمية من Firebase (بدون حساب وبدون بيانات حقيقية). البيانات تنمسح لما يوقف.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { emulatorEnv } from "./test/env.mjs";
import { seedAdmin } from "./test/seed.mjs";

process.chdir(import.meta.dirname);
const bin = (p) => path.join("node_modules", p);
spawnSync(process.execPath, ["rules.mjs"], { stdio: "inherit" });
const env = emulatorEnv();
const kids = [spawn(process.execPath, [bin("firebase-tools/lib/bin/firebase.js"), "emulators:start", "--project", "demo-fqms", "--only", "auth,firestore"], { env, stdio: "inherit" })];
for (let i = 0; ; i++) {
  if (await fetch("http://127.0.0.1:8180").then((r) => r.ok, () => false) && await fetch("http://127.0.0.1:9199").then((r) => r.ok, () => false)) break;
  if (i > 240) { console.error("محاكي Firebase ما اشتغل"); process.exit(1); }
  await new Promise((r) => setTimeout(r, 500));
}
const local = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]));
await seedAdmin(9199, 8180, local.LOCAL_ADMIN_EMAIL, local.LOCAL_ADMIN_PASSWORD);
kids.push(spawn(process.execPath, [bin("next/dist/bin/next"), "dev", "-p", "3200"], { env: { ...env, NEXT_PUBLIC_EMULATOR: "9199,8180" }, stdio: "inherit" }));
const stop = () => { kids.forEach((k) => k.kill()); process.exit(); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
kids[1].on("exit", stop);
