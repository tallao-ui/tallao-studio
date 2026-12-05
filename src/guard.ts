// Request and path checks for the Studio endpoint. Pure functions, tested in test/guard.test.ts.
//
// The endpoint starts a coding agent that edits files, so a request is accepted only when ALL of
// these hold:
//   - it is a POST with a JSON body (a cross-site form cannot send JSON without a CORS preflight);
//   - the Host is a loopback name (stops DNS rebinding and requests from the local network);
//   - the Origin is present and is this same dev server (stops other sites open in the browser);
//   - it carries the random token the overlay script got from this server process.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
export const MAX_REQUEST = 2000;
export const MAX_TEXT = 200;

/** The parts of an HTTP request the checks read. */
export interface StudioRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
}

/** Why a request was refused: the HTTP status and the message to answer with. */
export interface Refusal {
  status: number;
  message: string;
}

/** An edit request once validated: where the element is and what should change. */
export interface Edit {
  file: string;
  line: number;
  column: number;
  /** The element's tag name, or "element" when it was missing or odd. */
  tag: string;
  /** The start of the element's text, whitespace collapsed, at most MAX_TEXT characters. */
  text: string;
  request: string;
}

export type ParsedEdit = { value: Edit; error?: undefined } | { error: string; value?: undefined };

/** "localhost:5173" → "localhost"; "[::1]:5173" → "[::1]". */
function hostname(hostHeader: unknown): string {
  const h = String(hostHeader ?? "").trim().toLowerCase();
  if (h.startsWith("[")) return h.slice(0, h.indexOf("]") + 1);
  return h.split(":")[0];
}

export function isLoopbackHost(hostHeader: unknown): boolean {
  const name = hostname(hostHeader);
  return LOOPBACK.has(name) || name.endsWith(".localhost");
}

function sameToken(a: unknown, b: unknown): boolean {
  const x = Buffer.from(String(a ?? ""));
  const y = Buffer.from(String(b ?? ""));
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

/** Null when the request may go on; otherwise why it is refused. */
export function checkRequest(req: StudioRequest, token: string): Refusal | null {
  const h = req.headers;
  if (req.method !== "POST") return { status: 405, message: "POST only" };
  if (!isLoopbackHost(h.host)) return { status: 403, message: "Studio only answers on localhost" };
  const origin = String(h.origin ?? "");
  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return { status: 403, message: "Missing or invalid Origin" };
  }
  if (originHost !== String(h.host).toLowerCase()) return { status: 403, message: "Cross-origin request refused" };
  if (!String(h["content-type"] ?? "").toLowerCase().startsWith("application/json")) {
    return { status: 415, message: "JSON body required" };
  }
  if (!sameToken(h["x-tallao-studio-token"], token)) return { status: 403, message: "Bad or missing Studio token" };
  return null;
}

/**
 * The source file the overlay points at, as an absolute path inside `root`, or null.
 * Svelte gives `loc.file` relative to the project root or absolute, depending on the setup.
 */
export function resolveSource(root: string, file: unknown): string | null {
  if (typeof file !== "string" || !file || file.length > 500 || file.includes("\0")) return null;
  const rootReal = fs.realpathSync(root);
  const abs = path.resolve(rootReal, file.replace(/^\/@fs\//, "/"));
  if (path.extname(abs) !== ".svelte") return null;
  let real: string;
  try {
    real = fs.realpathSync(abs);
  } catch {
    return null;
  }
  const rel = path.relative(rootReal, real);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return null;
  if (rel.split(path.sep).includes("node_modules")) return null;
  return real;
}

const isInteger = (v: unknown): v is number => Number.isInteger(v);

/** Validates the body of an edit request; returns the clean value or an error message. */
export function parseEdit(body: unknown): ParsedEdit {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "Body must be an object" };
  const { file, line, column, tag, text, request } = body as Record<string, unknown>;
  if (typeof file !== "string" || !file) return { error: "file is required" };
  if (!isInteger(line) || line < 1 || line > 1e6) return { error: "line must be a positive integer" };
  if (column !== undefined && (!isInteger(column) || column < 0 || column > 1e5)) return { error: "column must be an integer" };
  if (typeof request !== "string" || !request.trim()) return { error: "Say what should change" };
  if (request.length > MAX_REQUEST) return { error: `The request is too long (at most ${MAX_REQUEST} characters)` };
  return {
    value: {
      file,
      line,
      column: column ?? 0,
      tag: typeof tag === "string" && /^[a-z][a-z0-9-]{0,40}$/i.test(tag) ? tag : "element",
      text: typeof text === "string" ? text.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT) : "",
      request: request.trim(),
    },
  };
}
