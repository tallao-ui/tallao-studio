// The built package (dist/, made by `pnpm build` before the tests): what a project installs.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { test } from "node:test";

const dist = new URL("../dist/", import.meta.url);

test("the overlay compiles to plain JavaScript with one config placeholder", () => {
  const file = new URL("client.js", dist);
  const js = fs.readFileSync(file, "utf8");
  // The plugin replaces the first occurrence: it must be the only one, in code.
  assert.equal(js.split("__TALLAO_STUDIO_CONFIG__").length - 1, 1);
  assert.match(js, /const CONFIG = __TALLAO_STUDIO_CONFIG__;/);
  assert.doesNotMatch(js, /\binterface\b|declare (const|global)/);
  const r = spawnSync(process.execPath, ["--check", file.pathname.replace(/^\/([A-Za-z]:)/, "$1")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
});

test("the package entry exports the plugin and its types", async () => {
  const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(pkg.exports["."].default, "./dist/index.js");
  const { tallaoStudio } = await import(new URL("index.js", dist).href);
  const plugin = tallaoStudio({ agent: "codex", enabled: false });
  assert.equal(plugin.name, "tallao-studio");
  assert.equal(plugin.apply, "serve");
  const types = fs.readFileSync(new URL("index.d.ts", dist), "utf8");
  assert.match(types, /tallaoStudio/);
  assert.match(types, /TallaoStudioOptions/);
  // Relative imports point at the compiled .js files, not the .ts sources.
  for (const f of fs.readdirSync(dist).filter((n) => n.endsWith(".js"))) {
    assert.doesNotMatch(fs.readFileSync(new URL(f, dist), "utf8"), /from "\.\/[\w-]+\.ts"/, f);
  }
});

test("the command finds its agents through dist/", () => {
  const bin = new URL("../bin/tallao-studio.mjs", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
  const r = spawnSync(process.execPath, [bin, "--version"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^\d+\.\d+\.\d+/);
  const d = spawnSync(process.execPath, [bin, "doctor"], { encoding: "utf8" });
  assert.match(d.stdout, /claude/);
});
