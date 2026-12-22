// Runs `biome check --error-on-warnings` for the biome.json in the current directory.
// Usage: node scripts/biome-check.mjs [--write]
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const write = process.argv.includes("--write");
const biomeBin = createRequire(import.meta.url).resolve("@biomejs/biome/bin/biome");
const args = ["check", "--error-on-warnings", ...(write ? ["--write"] : []), "."];
const result = spawnSync(process.execPath, [biomeBin, ...args], { stdio: "inherit" });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
