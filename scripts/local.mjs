#!/usr/bin/env node
/**
 * Runs the Giveaway Manager privately on this computer.
 *   - installs dependencies the first time (and after updates)
 *   - builds the app when the code changed
 *   - starts it on 127.0.0.1 only (other devices can't reach it) and opens the browser
 * Usage: double-click "Start Giveaway Manager.bat" (Windows) or run `npm run local`.
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);
const win = process.platform === "win32";

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 20 || (major === 20 && minor < 9)) {
  console.error(`Node.js ${process.versions.node} is too old. Install the LTS version from https://nodejs.org and try again.`);
  process.exit(1);
}

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: "inherit", shell: win });
  if (r.status !== 0) {
    console.error(`\n"${cmd} ${args.join(" ")}" failed. Scroll up for the reason.`);
    process.exit(r.status ?? 1);
  }
}

const mtime = (p) => (fs.existsSync(p) ? fs.statSync(p).mtimeMs : 0);
function newest(dir) {
  let t = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    t = Math.max(t, e.isDirectory() ? newest(p) : mtime(p));
  }
  return t;
}

// 1. Dependencies
const installed = path.join("node_modules", ".package-lock.json");
if (mtime(installed) < mtime("package-lock.json")) {
  console.log("Installing (first run or after an update; takes a minute)…");
  run("npm", ["install", "--no-audit", "--no-fund"]);
}

// 2. Build when the code is newer than the last build
const buildId = path.join(".next", "BUILD_ID");
const codeTime = Math.max(newest("src"), mtime("package.json"), mtime("next.config.ts"), mtime(".env.local"));
if (mtime(buildId) < codeTime) {
  console.log("Preparing the app (only after updates)…");
  run("npm", ["run", "build"]);
}

// 3. Free port on 127.0.0.1
const free = (port) =>
  new Promise((resolve) => {
    const s = net.createServer().once("error", () => resolve(false)).once("listening", () => s.close(() => resolve(true)));
    s.listen(port, "127.0.0.1");
  });
let port = Number(process.env.PORT) || 3000;
while (!(await free(port))) port++;
const url = `http://localhost:${port}`;

// 4. Start (127.0.0.1 only) and open the browser
const server = spawn(process.execPath, [path.join("node_modules", "next", "dist", "bin", "next"), "start", "-H", "127.0.0.1", "-p", String(port)], {
  stdio: "inherit",
  env: { ...process.env, LOCAL_ONLY: "1", NODE_ENV: "production" },
});
server.on("exit", (code) => process.exit(code ?? 0));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => server.kill(sig));

for (let i = 0; i < 60; i++) {
  await new Promise((r) => setTimeout(r, 500));
  try {
    await fetch(url, { redirect: "manual" });
    break;
  } catch {
    /* not up yet */
  }
}
console.log(`\nDiogoScents Giveaway Manager is running at ${url}\nKeep this window open while you use it. Close it to stop the app.\n`);
if (!process.env.NO_BROWSER) {
  if (win) spawn("cmd", ["/c", "start", "", url], { stdio: "ignore", detached: true });
  else spawn(process.platform === "darwin" ? "open" : "xdg-open", [url], { stdio: "ignore", detached: true }).on("error", () => {});
}
