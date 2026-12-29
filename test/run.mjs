// يفحص قواعد الحماية والمسار كامل على محاكي معزول:  node test/run.mjs
import { spawnSync } from "node:child_process";
import path from "node:path";
import { emulatorEnv } from "./env.mjs";
const root = path.join(import.meta.dirname, ".."), node = process.execPath;
const env = emulatorEnv({ NEXT_PUBLIC_EMULATOR: "9299,8280" });
spawnSync(node, ["rules.mjs"], { cwd: root, stdio: "inherit" });
const r = spawnSync(node, [path.join("node_modules", "firebase-tools/lib/bin/firebase.js"), "emulators:exec", "--config", "firebase.test.json", "--project", "demo-fqms", "--only", "auth,firestore", "node test/checks.mjs"], { cwd: root, env, stdio: "inherit" });
process.exit(r.status ?? 1);
