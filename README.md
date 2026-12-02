# tallao Studio

Point at something on your running Svelte page, say what should change, and your coding agent
edits the source. Free and MIT, a companion of the [tallao](https://github.com/tallao-ui/tallao)
UI kit (it works on any Svelte 5 app; it knows tallao best).

```
 your page in the browser          vite dev server               your coding agent
 ┌─────────────────────┐  click   ┌──────────────────────┐ stdin ┌──────────────────┐
 │ [Re-run]  ◎ Studio  │ ───────▶ │ tallao-studio plugin │ ────▶ │ claude -p        │
 │ "call it Run again" │ ◀─────── │ file:line + request  │ ◀──── │ edits +page.svelte│
 └─────────────────────┘ progress └──────────────────────┘       └──────────────────┘
          ▲                                                               │
          └──────────────────── Vite hot reload ◀─────────────────────────┘
```

- **No model key, no account.** Studio starts the agent you already use (Claude Code by default)
  in your project folder. Your agent, your settings, your plan.
- **It edits your code, not a copy.** Svelte 5 marks every element in dev with its source line;
  for an element rendered inside a library component (a tallao `<Button>`), Studio follows
  Svelte's component stack back to the line in **your** file that uses it.
- **Dev only.** The plugin is `apply: "serve"`: nothing of it reaches a build.

Status: 0.1.0, early. Select and ask works (tested end to end with a scripted agent; a full run
with Claude Code is still to be confirmed). Editing texts and tokens by hand, and starting from a
template, come next (see Roadmap).

## Setup

```sh
pnpm add -D tallao-studio
```

SvelteKit 3 (`vite.config.js`):

```js
import { sveltekit } from "@sveltejs/kit/vite";
import { tallaoStudio } from "tallao-studio";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [tallaoStudio(), sveltekit()],
});
```

Run `pnpm dev`, open the page, click **◎ Studio** at the bottom right (or press Alt+Shift+S),
click an element, write what should change, Ctrl+Enter. The agent's progress shows in the panel
and the page reloads by itself when the file is saved. Esc closes.

Check that an agent is installed:

```sh
npx tallao-studio doctor
```

## Options

```js
tallaoStudio({
  agent: "claude",            // "claude" (default), "codex" (experimental) or { command, args }
  shortcut: "Alt+Shift+S",
  timeoutMs: 10 * 60 * 1000,  // one change at most
  enabled: true,              // TALLAO_STUDIO_DISABLE=1 also turns it off
});
```

With `{ command, args }` the prompt is written to the command's **stdin**; whatever it prints is
shown line by line. Use `format: "claude-stream"` for a command that prints Claude Code's
`stream-json` events.

Claude Code runs as `claude -p --permission-mode acceptEdits --output-format stream-json
--verbose`: it may read and edit files; any other tool that would ask for permission is refused,
because no one is there to answer. If the dev server itself was started from a Claude Code
session, Studio drops the `CLAUDECODE` variable so the agent can start as a separate run.

For tallao projects the prompt tells the agent to check each component's props (with the tallao
MCP, `npx tallao mcp`, or the source in `node_modules/tallao`) and never invent one. Add the MCP
to your agent for the best results:

```json
{ "mcpServers": { "tallao": { "command": "npx", "args": ["-y", "tallao", "mcp"] } } }
```

## Security

The endpoint starts an agent that edits files, so it only accepts a request that:

- comes to a loopback host (`localhost`, `127.0.0.1`, `[::1]`, `*.localhost`): not from your
  network, even with `vite --host`, and not through DNS rebinding;
- has an `Origin` equal to the dev server's own (other sites open in your browser cannot use it);
- is a JSON `POST` carrying the random token of this server process;
- points at a `.svelte` file inside the project and outside `node_modules`.

The request text goes to the agent on stdin, never through a shell. One change runs at a time,
and Stop in the panel kills the agent.

## Try it

`example/` is a small SvelteKit 3 + tallao page:

```sh
cd example
pnpm install --ignore-workspace
pnpm dev          # then open http://localhost:4420
node smoke.mjs    # end-to-end check with a fake agent; --claude uses the real Claude Code
```

## Roadmap

1. Edit by hand: texts in place, tallao tokens (colours, radius, density) with live preview.
2. Start from a template: with a tallao EE licence key, pick a template or recipe and the agent
   builds it into your project.
3. History: every change as a diff you can undo.
4. More agents (Codex, Cursor CLI) tested and documented.

## Licence

MIT. tallao Studio was written from scratch: no code from other visual editors was read or used.
