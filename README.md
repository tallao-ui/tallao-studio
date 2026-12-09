<p align="center">
  <img src="assets/readme/hero.svg" width="100%" alt="tallao Studio in action: on a running page the cursor points at a button labelled Re-run; Studio outlines it and shows its place in the source, the Button component at src/routes/+page.svelte line 16. In the Studio panel the request reads: Rename this button to Run again. The agent edits the file, the panel says done, and the button now reads Run again.">
</p>

<p align="center">
  <a href="https://github.com/tallao-ui/tallao-studio/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/tallao-ui/tallao-studio/ci.yml?branch=main&label=CI"></a>
  <img alt="Version 0.1.0" src="https://img.shields.io/badge/version-0.1.0-orange">
  <img alt="Svelte 5" src="https://img.shields.io/badge/svelte-5-ff3e00">
  <img alt="Vite 6 or later" src="https://img.shields.io/badge/vite-%E2%89%A56-646cff">
  <img alt="Node 22 or later" src="https://img.shields.io/badge/node-%E2%89%A522-339933">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#agents">Agents</a> ·
  <a href="#security">Security</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="#roadmap">Roadmap</a>
</p>

# tallao Studio

**Point at your running Svelte page, say what should change, and your coding agent edits the
source.** Free and MIT. A companion of the [tallao](https://github.com/tallao-ui/tallao) UI kit;
it works on any Svelte 5 app and knows tallao best.

|   | |
|---|---|
| 🧠 **Your agent, no key** | Studio starts the agent you already use (Claude Code by default) in your project. No account, no tokens bought from us. |
| 🎯 **The right line** | Svelte 5 marks every element with its source line in dev. Click a tallao `<Button>` and Studio follows the component stack to the line in **your** file that uses it, not to `node_modules`. |
| ⚡ **Live** | The agent's progress streams into the panel; Vite reloads the page when the file is saved. |
| 🔒 **Local only** | Dev server only, loopback only, same origin only, one token per process. Nothing reaches a build. |

> **Status: 0.1.0, early.** Select and ask works, tested end to end with a scripted agent and in
> the browser. A full run with Claude Code is still to be confirmed. Feedback welcome in
> [issues](https://github.com/tallao-ui/tallao-studio/issues).

## Quick start

**1. Install**

```sh
pnpm add -D tallao-studio
```

**2. Add the plugin** (SvelteKit 3, `vite.config.js`)

```js
import { sveltekit } from "@sveltejs/kit/vite";
import { tallaoStudio } from "tallao-studio";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [tallaoStudio(), sveltekit()],
});
```

<details>
<summary><b>Plain Svelte + Vite (no SvelteKit)</b></summary>

```js
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { tallaoStudio } from "tallao-studio";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [tallaoStudio(), svelte()],
});
```

</details>

**3. Use it**

```sh
pnpm dev
```

| Step | What you do |
|---|---|
| ① | Click **◎ Studio** at the bottom right, or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> |
| ② | Hover: Studio outlines the element and shows `<Component> file:line` |
| ③ | Click it and write what should change |
| ④ | <kbd>Ctrl</kbd>+<kbd>Enter</kbd>. Watch the agent work; the page reloads by itself |
| ⑤ | <kbd>Esc</kbd> closes. **Stop** kills the agent mid-change |

Not sure your agent is set up?

```sh
npx tallao-studio doctor
```

## How it works

```mermaid
sequenceDiagram
    autonumber
    actor You as You (browser)
    participant P as tallao-studio<br/>(Vite plugin)
    participant A as Your agent<br/>(claude -p)
    participant V as Vite HMR
    You->>P: element + file:line + "what should change"
    P->>P: check host, origin, token, path
    P->>A: prompt on stdin
    loop while it works
        A-->>You: progress, line by line
    end
    A->>A: edits src/routes/+page.svelte
    A-->>V: file saved
    V-->>You: page updates
```

The prompt names the file, the line, the element and your words, and asks the agent to change
only what is needed, keep the file's style and Svelte 5 runes, and run nothing else. In a tallao
project it also tells the agent to check each component's props before using them and never
invent one.

<details>
<summary><b>See the prompt the agent gets</b></summary>

```text
You are editing a SvelteKit project written with Svelte 5 and the tallao UI kit.
The person selected an element in the running page (tallao Studio) and asked for a change.

File: src/routes/+page.svelte
Element: <Button> at line 16, column 6 (its text starts with: "Re-run")

Request:
Rename this button to "Run again".

Rules:
- Change only what the request needs. Start in that file; edit another file only when the
  change clearly belongs there.
- Keep the file's style and Svelte 5 runes.
- Use tallao components. Check a component's props before using them (the tallao MCP tool
  get_component, or the component's source in node_modules/tallao); never invent a prop.
- Do not start the dev server, install packages or run git.
- The dev server reloads the page by itself after you save.
- End with one short sentence saying what you changed.
```

</details>

## Agents

| Agent | Option | Runs | Status |
|---|---|---|---|
| **Claude Code** | `"claude"` (default) | `claude -p --permission-mode acceptEdits --output-format stream-json --verbose` | supported |
| Codex CLI | `"codex"` | `codex exec --full-auto -` | experimental |
| Anything else | `{ command, args }` | your command; the prompt arrives on **stdin** | supported |

With Claude Code the agent may read and edit files; any other tool that would ask for permission
is refused, because no one is there to answer. If the dev server was started from inside a
Claude Code session, Studio drops the `CLAUDECODE` variable so the agent starts as a separate run.

> [!TIP]
> Give your agent the free tallao docs MCP so it reads real props instead of guessing:
>
> ```json
> { "mcpServers": { "tallao": { "command": "npx", "args": ["-y", "tallao", "mcp"] } } }
> ```

Studio makes one small change per click and keeps the agent fast: it does not ask it to test the
page. When a round of changes is done, measure the pages with the kit's `npx tallao ux --url
http://localhost:5173/<page>` (contrast, touch targets, overflow on a 320px phone, focus rings,
reduced motion) before you ship them.

<details>
<summary><b>All options</b></summary>

```js
tallaoStudio({
  agent: "claude",            // "claude" | "codex" | { command, args, format }
  shortcut: "Alt+Shift+S",    // toggles element selection
  timeoutMs: 10 * 60 * 1000,  // one change at most
  enabled: true,              // TALLAO_STUDIO_DISABLE=1 also turns it off
});
```

| Option | Default | |
|---|---|---|
| `agent` | `"claude"` | a built-in name, or `{ command, args?, format? }`; `format: "claude-stream"` reads Claude Code's `stream-json` events, `"text"` shows each line as it is |
| `shortcut` | `"Alt+Shift+S"` | modifiers `Alt`, `Shift`, `Ctrl` / `Cmd` plus one key |
| `timeoutMs` | 10 minutes | the agent is stopped after it |
| `enabled` | `true` | `false`, or `TALLAO_STUDIO_DISABLE=1`, removes the overlay and the endpoint |

</details>

## Security

The endpoint starts an agent that edits files, so it is strict. A request is accepted only when
**all** of these hold:

| Check | Stops |
|---|---|
| `Host` is `localhost`, `127.0.0.1`, `[::1]` or `*.localhost` | your network (even with `vite --host`) and DNS rebinding |
| `Origin` equals the dev server's own | any other site open in your browser |
| JSON `POST` with this process's random token | forms and simple cross-site requests |
| path is a `.svelte` file inside the project, outside `node_modules` | edits anywhere else |

Your words reach the agent on stdin, never through a shell. One change runs at a time. The
plugin is `apply: "serve"`: it does not exist in `vite build`.

Found a problem? Please open a private
[security advisory](https://github.com/tallao-ui/tallao-studio/security/advisories/new).

## FAQ

<details>
<summary><b>Does my code go anywhere?</b></summary>

Only where your agent sends it. Studio talks to nothing on the internet: it hands a prompt to the
agent process on your machine, the same as typing it in your terminal.

</details>

<details>
<summary><b>Do I need tallao?</b></summary>

No. Any Svelte 5 app works. With tallao the agent is told to use its components and check their
props, which makes the changes better.

</details>

<details>
<summary><b>React? Vue?</b></summary>

Not now. Studio relies on Svelte 5's dev metadata (`__svelte_meta`) to map a click to a line.

</details>

<details>
<summary><b>Will it show up in production?</b></summary>

No. The plugin only applies to `vite dev`; a build contains none of it.

</details>

<details>
<summary><b>Can I undo a change?</b></summary>

Use git, as with any edit your agent makes. A change history with one-click undo is on the
roadmap.

</details>

## Try it here

`example/` is a small SvelteKit 3 + tallao page wired to Studio:

```sh
pnpm install && pnpm build  # Studio itself: compiles src/ (TypeScript) to dist/
cd example
pnpm install --ignore-workspace
pnpm dev                    # http://localhost:4420
node smoke.mjs              # end-to-end check with a scripted agent
node smoke.mjs --claude     # the same with the real Claude Code (uses your account)
```

Studio is written in TypeScript (`src/`); `pnpm build` compiles it to `dist/`, which is what the
package ships, with its type declarations. `pnpm check` type-checks the sources and the tests;
`pnpm test` builds and runs Node's test runner on the `.ts` files as they are (Node 22.18 or later
strips the types). CI runs both on Ubuntu and Windows.

## Roadmap

- [x] Select an element, describe the change, the agent edits the source
- [x] Elements inside library components resolve to the page's own line
- [ ] Confirm and document a full Claude Code run; test Codex
- [ ] Edit by hand: texts in place, tallao tokens (colours, radius, density) with live preview
- [ ] Change history: each change as a diff you can undo
- [ ] Start from a template or recipe of the licensed tallao EE library
- [ ] Publish to npm

## Related

- [tallao](https://github.com/tallao-ui/tallao): the Svelte 5 UI kit (MIT), with its docs MCP
  (`npx tallao mcp`).

## Licence

[MIT](LICENSE). tallao Studio was written from scratch; no code from other visual editors was
read or used.
