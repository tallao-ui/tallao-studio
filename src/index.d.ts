import type { Plugin } from "vite";

export interface TallaoStudioOptions {
  /** The coding agent that makes the change: "claude" (Claude Code, default), "codex"
   * (experimental) or your own command. The prompt is written to its stdin. */
  agent?: "claude" | "codex" | { command: string; args?: string[]; format?: "text" | "claude-stream" };
  /** Toggles element selection. Default "Alt+Shift+S". */
  shortcut?: string;
  /** Default true; TALLAO_STUDIO_DISABLE=1 also turns it off. */
  enabled?: boolean;
  /** How long one change may take before the agent is stopped. Default 10 minutes. */
  timeoutMs?: number;
}

/** tallao Studio: select an element in the running page, say what should change, and your
 * coding agent edits the .svelte source. Dev server only. */
export function tallaoStudio(options?: TallaoStudioOptions): Plugin;
