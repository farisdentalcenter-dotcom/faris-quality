// بيئة تشغيل المحاكي. نستخدم java.exe الأصلي مباشرة، لأن مختصر Oracle يخلي المحاكي شغال بعد الإيقاف.
import { spawnSync } from "node:child_process";
import path from "node:path";

export function emulatorEnv(extra) {
  const env = { ...process.env, ...extra };
  const old = process.env.PATH ?? process.env.Path;
  delete env.Path;
  const home = /java\.home = (.+)/.exec(spawnSync("java", ["-XshowSettings:properties", "-version"], { encoding: "utf8" }).stderr)?.[1].trim();
  if (!home) throw new Error("Java غير موجودة");
  env.PATH = [path.join(home, "bin"), path.dirname(process.execPath), old].join(path.delimiter);
  return env;
}