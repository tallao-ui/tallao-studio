#!/usr/bin/env node
// The `tallao-studio` command: setup help and a check that the agent can be found.
import { readFileSync } from "node:fs";
import { AGENTS, resolveCommand } from "../dist/agent.js";

const [cmd] = process.argv.slice(2);
const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const help = `tallao-studio ${version}: edit a running Svelte page by pointing at it and asking your coding agent

Setup (SvelteKit 3, vite.config.js):
  import { sveltekit } from "@sveltejs/kit/vite";
  import { tallaoStudio } from "tallao-studio";
  export default defineConfig({ plugins: [tallaoStudio(), sveltekit()] });

Then run your dev server, click "Studio" (or Alt+Shift+S), pick an element, say what should change.

Commands:
  tallao-studio doctor     check that a coding agent is installed
  tallao-studio --version
  tallao-studio --help
`;

if (cmd === "doctor") {
  let any = false;
  for (const [name, a] of Object.entries(AGENTS)) {
    const found = resolveCommand(a.command);
    any ||= Boolean(found);
    process.stdout.write(`${found ? "ok     " : "missing"}  ${name.padEnd(7)} ${found ? found.file : `install it, or pick another agent`}\n`);
  }
  if (!any) process.exitCode = 1;
} else if (cmd === "--version" || cmd === "-v") {
  process.stdout.write(version + "\n");
} else if (!cmd || cmd === "--help" || cmd === "-h" || cmd === "help") {
  process.stdout.write(help);
} else {
  process.stderr.write(`tallao-studio: unknown command "${cmd}"\n\n${help}`);
  process.exit(1);
}
