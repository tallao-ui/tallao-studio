import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { checkRequest, isLoopbackHost, parseEdit, resolveSource } from "../src/guard.ts";

const TOKEN = "a".repeat(48);
const ok = (over: Record<string, string | undefined> = {}) => ({
  method: "POST",
  headers: {
    host: "localhost:5173",
    origin: "http://localhost:5173",
    "content-type": "application/json",
    "x-tallao-studio-token": TOKEN,
    ...over,
  },
});

test("loopback hosts", () => {
  for (const h of ["localhost:5173", "127.0.0.1:4000", "[::1]:5173", "app.localhost:5173", "LOCALHOST"]) assert.ok(isLoopbackHost(h), h);
  for (const h of ["192.168.1.4:5173", "evil.com", "localhost.evil.com:5173", "", undefined]) assert.ok(!isLoopbackHost(h), String(h));
});

test("a same-origin JSON POST with the token passes", () => {
  assert.equal(checkRequest(ok(), TOKEN), null);
});

test("everything else is refused", () => {
  assert.equal(checkRequest({ ...ok(), method: "GET" }, TOKEN)!.status, 405);
  assert.equal(checkRequest(ok({ host: "192.168.1.4:5173", origin: "http://192.168.1.4:5173" }), TOKEN)!.status, 403);
  assert.equal(checkRequest(ok({ origin: "https://evil.com" }), TOKEN)!.status, 403);
  assert.equal(checkRequest(ok({ origin: undefined }), TOKEN)!.status, 403);
  assert.equal(checkRequest(ok({ origin: "null" }), TOKEN)!.status, 403);
  assert.equal(checkRequest(ok({ "content-type": "text/plain" }), TOKEN)!.status, 415);
  assert.equal(checkRequest(ok({ "x-tallao-studio-token": "b".repeat(48) }), TOKEN)!.status, 403);
  assert.equal(checkRequest(ok({ "x-tallao-studio-token": undefined }), TOKEN)!.status, 403);
});

test("only .svelte files inside the project, outside node_modules", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-"));
  fs.mkdirSync(path.join(root, "src/routes"), { recursive: true });
  fs.mkdirSync(path.join(root, "node_modules/x"), { recursive: true });
  fs.writeFileSync(path.join(root, "src/routes/+page.svelte"), "<p>hi</p>");
  fs.writeFileSync(path.join(root, "src/app.ts"), "");
  fs.writeFileSync(path.join(root, "node_modules/x/a.svelte"), "");
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "studio-out-"));
  fs.writeFileSync(path.join(outside, "b.svelte"), "");

  assert.ok(resolveSource(root, "src/routes/+page.svelte"));
  assert.ok(resolveSource(root, path.join(root, "src/routes/+page.svelte")));
  assert.equal(resolveSource(root, "src/app.ts"), null);
  assert.equal(resolveSource(root, "node_modules/x/a.svelte"), null);
  assert.equal(resolveSource(root, "../" + path.basename(outside) + "/b.svelte"), null);
  assert.equal(resolveSource(root, path.join(outside, "b.svelte")), null);
  assert.equal(resolveSource(root, "src/routes/missing.svelte"), null);
  assert.equal(resolveSource(root, 42), null);
});

test("edit bodies", () => {
  const good = parseEdit({ file: "src/a.svelte", line: 3, column: 2, tag: "Button", text: "  Save \n now ", request: " bigger " });
  assert.deepEqual(good.value, { file: "src/a.svelte", line: 3, column: 2, tag: "Button", text: "Save now", request: "bigger" });
  assert.equal(parseEdit({ file: "a.svelte", line: 1, tag: "<script>", request: "x" }).value!.tag, "element");
  assert.ok(parseEdit(null).error);
  assert.ok(parseEdit({ file: "a.svelte", line: 0, request: "x" }).error);
  assert.ok(parseEdit({ file: "a.svelte", line: 1, request: "  " }).error);
  assert.ok(parseEdit({ file: "a.svelte", line: 1, request: "x".repeat(2001) }).error);
});
