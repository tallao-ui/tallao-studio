// End-to-end check of tallao Studio on this example app, through Vite's API.
//   node smoke.mjs            fake agent (a node script that edits the file), then exits
//   node smoke.mjs --claude   the real Claude Code makes a small change (uses your account)
//   node smoke.mjs --keep     leaves the dev server on http://localhost:4420 for a browser check
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sveltekit } from "@sveltejs/kit/vite";
import adapter from "@sveltejs/adapter-static";
import { createServer } from "vite";
import { tallaoStudio } from "tallao-studio";

const root = path.dirname(fileURLToPath(import.meta.url));
const page = path.join(root, "src/routes/+page.svelte");
const original = fs.readFileSync(page, "utf8");
const useClaude = process.argv.includes("--claude");
const keep = process.argv.includes("--keep");

const fake = path.join(root, ".fake-agent.mjs");
fs.writeFileSync(
  fake,
  `import fsm from "node:fs";let p="";process.stdin.on("data",d=>p+=d).on("end",()=>{` +
    `const f=p.match(/^File: (.+)$/m)[1];const t=fsm.readFileSync(f,"utf8").replace("Re-run","Run again");` +
    `fsm.writeFileSync(f,t);console.log("→ Edit "+f);console.log("Renamed the button.");});`,
);

const server = await createServer({
  root,
  configFile: false,
  logLevel: "warn",
  server: { port: 4420, strictPort: true, host: "localhost" },
  plugins: [
    tallaoStudio({ agent: useClaude ? "claude" : { command: process.execPath, args: [fake], format: "text" } }),
    sveltekit({ adapter: adapter({ fallback: "200.html" }) }),
  ],
});
await server.listen();
const base = "http://localhost:4420";
const fails = [];
const check = (name, cond, extra = "") => {
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${extra ? ` (${extra})` : ""}`);
  if (!cond) fails.push(name);
};

try {
  const html = await (await fetch(base + "/")).text();
  check("page renders", html.includes("Release checklist"));
  const viteClient = await (await fetch(base + "/@vite/client")).text();
  check("vite client imports the overlay", viteClient.includes('"/" + "__tallao_studio" + "/client.js"'));
  const client = await (await fetch(base + "/__tallao_studio/client.js")).text();
  const token = /"token":"([0-9a-f]{48})"/.exec(client)?.[1];
  check("overlay script carries a token", Boolean(token));
  const lan = await new Promise((resolve, reject) =>
    http.get({ host: "localhost", port: 4420, path: "/__tallao_studio/client.js", headers: { host: "192.168.1.9:4420" } }, (r) => {
      r.resume();
      resolve(r.statusCode);
    }).on("error", reject),
  );
  check("overlay refused to a non-loopback host", lan === 403, String(lan));

  const body = JSON.stringify({ file: "src/routes/+page.svelte", line: 17, tag: "button", text: "Re-run", request: 'Rename this button to "Run again".' });
  const headers = { "content-type": "application/json", origin: base, "x-tallao-studio-token": token };
  const evil = await fetch(base + "/__tallao_studio/edit", { method: "POST", headers: { ...headers, origin: "https://evil.example" }, body });
  check("cross-origin edit refused", evil.status === 403, String(evil.status));
  const noToken = await fetch(base + "/__tallao_studio/edit", { method: "POST", headers: { ...headers, "x-tallao-studio-token": "x" }, body });
  check("edit without token refused", noToken.status === 403, String(noToken.status));
  const outside = await fetch(base + "/__tallao_studio/edit", { method: "POST", headers, body: body.replace("src/routes/+page.svelte", "../package.json") });
  check("file outside the project refused", outside.status === 400, String(outside.status));

  const res = await fetch(base + "/__tallao_studio/edit", { method: "POST", headers, body });
  const events = (await res.text()).trim().split("\n").map((l) => JSON.parse(l));
  for (const e of events) console.log("     ", e.type, e.text ?? e.file ?? "");
  check("agent run finished", events.at(-1)?.type === "done", events.at(-1)?.text);
  check("source file changed", fs.readFileSync(page, "utf8").includes("Run again"));
} finally {
  if (!keep) {
    fs.writeFileSync(page, original);
    fs.rmSync(fake, { force: true });
    await server.close();
  }
}
if (keep) console.log(`dev server left on ${base} (page edited; restore with git checkout or rerun without --keep)`);
else process.exit(fails.length ? 1 : 0);
