// The bridge to the person's own coding agent. Studio holds no model key: it starts the agent
// the person already uses (Claude Code by default), gives it the prompt on stdin and streams what
// it does back to the overlay.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/**
 * Built-in agents. `args` are fixed: the prompt always goes on stdin, never on the command line,
 * so nothing the person types is ever parsed by a shell.
 */
export const AGENTS = {
  claude: {
    command: "claude",
    // print mode; edits are accepted, any other tool that needs permission is refused (no one
    // is there to approve it); stream-json gives one event per line so the overlay shows progress.
    args: ["-p", "--permission-mode", "acceptEdits", "--output-format", "stream-json", "--verbose"],
    format: "claude-stream",
  },
  codex: {
    command: "codex",
    // `-` reads the prompt from stdin. Experimental: not tested by the maintainers yet.
    args: ["exec", "--full-auto", "-"],
    format: "text",
  },
};

/** @param {string | { command: string, args?: string[], format?: "text" | "claude-stream" } | undefined} agent */
export function agentConfig(agent = "claude") {
  if (typeof agent === "string") {
    const a = AGENTS[agent];
    if (!a) throw new Error(`Unknown agent "${agent}". Use one of ${Object.keys(AGENTS).join(", ")} or { command, args }.`);
    return { ...a, name: agent };
  }
  if (!agent || typeof agent.command !== "string") throw new Error("agent must be a name or { command, args }");
  return { args: [], format: "text", ...agent, name: path.basename(agent.command) };
}

/**
 * Finds the command on PATH. On Windows an npm-installed CLI is a .cmd shim, which Node can only
 * start through the shell; the args are fixed (see AGENTS) and quoted, and the prompt goes on
 * stdin, so the shell never sees anything the person typed.
 */
export function resolveCommand(command, env = process.env, platform = process.platform) {
  if (path.isAbsolute(command)) return fs.existsSync(command) ? { file: command, shell: /\.(cmd|bat)$/i.test(command) } : null;
  const dirs = String(env.PATH ?? env.Path ?? "").split(path.delimiter).filter(Boolean);
  const exts = platform === "win32" ? [".exe", ".cmd", ".bat", ""] : [""];
  for (const dir of dirs) {
    for (const ext of exts) {
      const file = path.join(dir, command + ext);
      try {
        if (fs.statSync(file).isFile()) return { file, shell: platform === "win32" && /\.(cmd|bat)$/i.test(ext) };
      } catch {}
    }
  }
  return null;
}

/** The prompt the agent gets. */
export function buildPrompt(edit, { relFile, usesTallao }) {
  const where = `<${edit.tag}> at line ${edit.line}${edit.column ? `, column ${edit.column}` : ""}`;
  const lines = [
    `You are editing a SvelteKit project written with Svelte 5${usesTallao ? " and the tallao UI kit" : ""}.`,
    "The person selected an element in the running page (tallao Studio) and asked for a change.",
    "",
    `File: ${relFile}`,
    `Element: ${where}${edit.text ? ` (its text starts with: "${edit.text}")` : ""}`,
    "",
    "Request:",
    edit.request,
    "",
    "Rules:",
    "- Change only what the request needs. Start in that file; edit another file only when the change clearly belongs there.",
    "- Keep the file's style and Svelte 5 runes.",
  ];
  if (usesTallao) {
    lines.push(
      "- Use tallao components. Check a component's props before using them (the tallao MCP tool get_component, or the component's source in node_modules/tallao); never invent a prop.",
    );
  }
  lines.push(
    "- Do not start the dev server, install packages or run git.",
    "- The dev server reloads the page by itself after you save.",
    "- End with one short sentence saying what you changed.",
  );
  return lines.join("\n");
}

/**
 * The agent's environment. When the dev server itself was started from a Claude Code session,
 * CLAUDECODE is set and a new `claude` refuses to start ("nested session"); the agent Studio
 * starts is a separate run on purpose, so that marker is dropped.
 */
export function childEnv(env = process.env) {
  const out = { ...env, TALLAO_STUDIO: "1" };
  delete out.CLAUDECODE;
  return out;
}

function quoteForCmd(arg) {
  return /^[\w\-.,=/:]+$/.test(arg) ? arg : `"${arg.replace(/"/g, '""')}"`;
}

/** One stream-json event of Claude Code → a line for the overlay, or null. */
export function describeClaudeEvent(ev) {
  if (!ev || typeof ev !== "object") return null;
  if (ev.type === "assistant" && Array.isArray(ev.message?.content)) {
    const out = [];
    for (const c of ev.message.content) {
      if (c.type === "text" && c.text?.trim()) out.push(c.text.trim());
      if (c.type === "tool_use") {
        const target = c.input?.file_path ?? c.input?.path ?? c.input?.pattern ?? "";
        out.push(`→ ${c.name}${target ? ` ${target}` : ""}`);
      }
    }
    return out.length ? out.join("\n") : null;
  }
  if (ev.type === "result") return null; // the final text already came as an assistant message
  return null;
}

/**
 * Runs the agent once.
 * @param {{ config: ReturnType<typeof agentConfig>, prompt: string, cwd: string, signal: AbortSignal,
 *   onLine: (text: string) => void, timeoutMs?: number }} o
 * @returns {Promise<{ ok: boolean, message: string }>}
 */
export function runAgent({ config, prompt, cwd, signal, onLine, timeoutMs = 10 * 60 * 1000 }) {
  const found = resolveCommand(config.command);
  if (!found) {
    return Promise.resolve({ ok: false, message: `"${config.command}" was not found on PATH. Install it or set the agent option.` });
  }
  return new Promise((resolve) => {
    const args = found.shell ? config.args.map(quoteForCmd) : config.args;
    const child = spawn(found.shell ? quoteForCmd(found.file) : found.file, args, {
      cwd,
      shell: found.shell,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
      env: childEnv(),
    });
    let finalText = "";
    let errTail = "";
    let buf = "";
    const kill = () => child.kill();
    signal.addEventListener("abort", kill, { once: true });
    const timer = setTimeout(kill, timeoutMs);

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trimEnd();
        buf = buf.slice(i + 1);
        if (!line) continue;
        if (config.format === "claude-stream") {
          let ev;
          try {
            ev = JSON.parse(line);
          } catch {
            onLine(line);
            continue;
          }
          if (ev.type === "result") finalText = typeof ev.result === "string" ? ev.result : "";
          const d = describeClaudeEvent(ev);
          if (d) onLine(d);
        } else {
          onLine(line);
          finalText = line;
        }
      }
    });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (c) => (errTail = (errTail + c).slice(-2000)));
    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({ ok: false, message: `Could not start ${config.name}: ${e.message}` });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", kill);
      if (buf.trim() && config.format !== "claude-stream") onLine(buf.trim());
      if (signal.aborted) return resolve({ ok: false, message: "Stopped." });
      if (code === 0) return resolve({ ok: true, message: finalText.trim().split("\n").pop() || "Done." });
      resolve({ ok: false, message: `${config.name} exited with code ${code}${errTail.trim() ? `: ${errTail.trim().split("\n").pop()}` : ""}` });
    });
    child.stdin.on("error", () => {}); // the agent may exit before reading everything
    child.stdin.end(prompt);
  });
}
