import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { agentConfig, buildPrompt, describeClaudeEvent, resolveCommand, runAgent } from "../src/agent.ts";

test("agent configs", () => {
  assert.equal(agentConfig().command, "claude");
  assert.equal(agentConfig("codex").command, "codex");
  assert.throws(() => agentConfig("nope"));
  assert.throws(() => agentConfig("toString"));
  assert.deepEqual(agentConfig({ command: "/bin/my-agent" }).args, []);
});

test("resolveCommand finds executables on PATH", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-bin-"));
  fs.writeFileSync(path.join(dir, "fake.cmd"), "@echo off");
  fs.writeFileSync(path.join(dir, "other"), "");
  assert.deepEqual(resolveCommand("fake", { PATH: dir }, "win32"), { file: path.join(dir, "fake.cmd"), shell: true });
  assert.deepEqual(resolveCommand("other", { PATH: dir }, "linux"), { file: path.join(dir, "other"), shell: false });
  assert.equal(resolveCommand("absent", { PATH: dir }, "linux"), null);
});

test("the prompt carries the place, the request and the tallao rule", () => {
  const edit = { file: "x", line: 12, column: 3, tag: "button", text: "Save", request: "make it red" };
  const p = buildPrompt(edit, { relFile: "src/routes/+page.svelte", usesTallao: true });
  assert.match(p, /File: src\/routes\/\+page\.svelte/);
  assert.match(p, /<button> at line 12, column 3/);
  assert.match(p, /make it red/);
  assert.match(p, /never invent a prop/);
  assert.doesNotMatch(buildPrompt(edit, { relFile: "a", usesTallao: false }), /tallao UI kit|get_component/);
});

test("Claude Code stream events become readable lines", () => {
  const ev = {
    type: "assistant",
    message: { content: [{ type: "text", text: "Changing the button." }, { type: "tool_use", name: "Edit", input: { file_path: "src/a.svelte" } }] },
  };
  assert.equal(describeClaudeEvent(ev), "Changing the button.\n→ Edit src/a.svelte");
  assert.equal(describeClaudeEvent({ type: "system" }), null);
});

test("runAgent gives the prompt on stdin and streams the output", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-run-"));
  const script = path.join(dir, "agent.mjs");
  fs.writeFileSync(
    script,
    `let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{console.log("got: "+s.split("\\n")[0]);console.log("changed it");});`,
  );
  const lines: string[] = [];
  const r = await runAgent({
    config: { name: "fake", command: process.execPath, args: [script], format: "text" },
    prompt: "first line; $(rm -rf /) && \"quotes\"\nsecond",
    cwd: dir,
    signal: new AbortController().signal,
    onLine: (t) => lines.push(t),
  });
  assert.equal(r.ok, true);
  assert.equal(r.message, "changed it");
  assert.equal(lines[0], 'got: first line; $(rm -rf /) && "quotes"');
});

test("runAgent stops when aborted and reports a missing command", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-stop-"));
  const script = path.join(dir, "slow.mjs");
  fs.writeFileSync(script, "setTimeout(()=>{}, 60000);");
  const ctrl = new AbortController();
  const p = runAgent({ config: { name: "slow", command: process.execPath, args: [script], format: "text" }, prompt: "", cwd: dir, signal: ctrl.signal, onLine() {} });
  setTimeout(() => ctrl.abort(), 200);
  assert.deepEqual(await p, { ok: false, message: "Stopped." });
  const missing = await runAgent({ config: { name: "x", command: "definitely-not-a-command-xyz", args: [], format: "text" }, prompt: "", cwd: dir, signal: ctrl.signal, onLine() {} });
  assert.equal(missing.ok, false);
});
