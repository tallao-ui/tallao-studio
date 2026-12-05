// The Vite plugin. In `vite dev` only: it adds the overlay to every page and the endpoint that
// hands a selected element and a request to the coding agent. Nothing reaches a build.
import crypto from "node:crypto";
import fs from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { agentConfig, buildPrompt, runAgent, type AgentName, type AgentSpec } from "./agent.ts";
import { checkRequest, isLoopbackHost, parseEdit, resolveSource, type Edit } from "./guard.ts";

export interface TallaoStudioOptions {
  /**
   * The coding agent that makes the change: "claude" (Claude Code, default), "codex"
   * (experimental) or your own command. The prompt is written to its stdin.
   */
  agent?: AgentName | AgentSpec;
  /** Toggles element selection. Default "Alt+Shift+S". */
  shortcut?: string;
  /** Default true; TALLAO_STUDIO_DISABLE=1 also turns it off. */
  enabled?: boolean;
  /** How long one change may take before the agent is stopped. Default 10 minutes. */
  timeoutMs?: number;
}

const PREFIX = "/__tallao_studio";
// The overlay, compiled next to this file (dist/client.js); served as text with its config filled in.
const CLIENT = fs.readFileSync(fileURLToPath(new URL("./client.js", import.meta.url)), "utf8");
const MAX_BODY = 16 * 1024;
// The module every dev page loads; the overlay is imported from it.
const VITE_CLIENT = /\/vite\/dist\/client\/(client|bundledDevClient)\.mjs$/;

/**
 * tallao Studio: select an element in the running page, say what should change, and your
 * coding agent edits the .svelte source. Dev server only.
 */
export function tallaoStudio(options: TallaoStudioOptions = {}): Plugin {
  const enabled = options.enabled ?? process.env.TALLAO_STUDIO_DISABLE !== "1";
  const config = agentConfig(options.agent);
  const token = crypto.randomBytes(24).toString("hex");
  let root = process.cwd();
  let running = false;

  const client = CLIENT.replace(
    "__TALLAO_STUDIO_CONFIG__",
    JSON.stringify({ token, prefix: PREFIX, agent: config.name, shortcut: options.shortcut ?? "Alt+Shift+S" }),
  );

  function usesTallao(): boolean {
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
      return Boolean(pkg.dependencies?.tallao || pkg.devDependencies?.tallao);
    } catch {
      return false;
    }
  }

  const send = (res: ServerResponse, status: number, obj: unknown) => {
    res.statusCode = status;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(obj));
  };

  function readBody(req: IncomingMessage): Promise<string> {
    return new Promise((resolve, reject) => {
      let size = 0;
      const chunks: Buffer[] = [];
      req.on("data", (c: Buffer) => {
        size += c.length;
        if (size > MAX_BODY) {
          reject(new Error("Body too large"));
          req.destroy();
        } else chunks.push(c);
      });
      req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      req.on("error", reject);
    });
  }

  return {
    name: "tallao-studio",
    apply: "serve",
    configResolved(c) {
      root = c.root;
    },
    transform(code, id, opts) {
      if (!enabled || opts?.ssr) return;
      if (VITE_CLIENT.test(id.replace(/\\/g, "/").split("?")[0])) {
        // Built at run time so Vite's import analysis does not try to resolve it as a file: the
        // middleware below serves it.
        return { code: `${code}\nimport(/* @vite-ignore */ "/" + ${JSON.stringify(PREFIX.slice(1))} + "/client.js");\n`, map: null };
      }
    },
    configureServer(server) {
      if (!enabled) return;
      const log = server.config.logger;

      server.middlewares.use(PREFIX, async (req, res, next) => {
        const url = (req.url ?? "/").split("?")[0];

        if (url === "/client.js" && req.method === "GET") {
          // The token is in this script: never hand it to anything that is not on loopback.
          if (!isLoopbackHost(req.headers.host)) return send(res, 403, { error: "Studio only answers on localhost" });
          res.setHeader("content-type", "text/javascript; charset=utf-8");
          res.setHeader("cache-control", "no-store");
          res.end(client);
          return;
        }

        if (url !== "/edit") return next();

        const refused = checkRequest(req, token);
        if (refused) return send(res, refused.status, { error: refused.message });
        if (running) return send(res, 409, { error: "The agent is already working on another change." });

        let edit: Edit;
        try {
          const parsed = parseEdit(JSON.parse(await readBody(req)));
          if (parsed.error !== undefined) return send(res, 400, { error: parsed.error });
          edit = parsed.value;
        } catch (e) {
          return send(res, 400, { error: e instanceof Error ? e.message : "Bad body" });
        }
        const abs = resolveSource(root, edit.file);
        if (!abs) return send(res, 400, { error: "That element's file is not a .svelte file of this project." });
        const relFile = path.relative(root, abs).split(path.sep).join("/");

        running = true;
        const ctrl = new AbortController();
        res.on("close", () => {
          if (!res.writableFinished) ctrl.abort();
        });
        res.statusCode = 200;
        res.setHeader("content-type", "application/x-ndjson; charset=utf-8");
        res.setHeader("cache-control", "no-store");
        res.setHeader("x-content-type-options", "nosniff");
        const emit = (obj: { type: string; [key: string]: unknown }) => {
          if (!res.writableEnded) res.write(JSON.stringify(obj) + "\n");
        };

        log.info(`[tallao-studio] ${relFile}:${edit.line} → ${config.name}: ${edit.request.slice(0, 80)}`, { timestamp: true });
        emit({ type: "start", file: relFile, agent: config.name });
        try {
          const result = await runAgent({
            config,
            prompt: buildPrompt(edit, { relFile, usesTallao: usesTallao() }),
            cwd: root,
            signal: ctrl.signal,
            timeoutMs: options.timeoutMs,
            onLine: (text) => emit({ type: "log", text }),
          });
          emit({ type: result.ok ? "done" : "error", text: result.message });
          if (!result.ok) log.warn(`[tallao-studio] ${result.message}`, { timestamp: true });
        } catch (e) {
          emit({ type: "error", text: e instanceof Error ? e.message : String(e) });
        } finally {
          running = false;
          res.end();
        }
      });
    },
  };
}
