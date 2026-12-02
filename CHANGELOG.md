# Changelog

## 0.1.0 (unreleased)

- Vite plugin `tallaoStudio()`: overlay on every dev page, select an element, describe a change,
  the coding agent (Claude Code by default) edits the `.svelte` source; progress streamed to the
  panel; the page reloads by Vite's hot reload.
- Elements rendered inside library components resolve to the line of the page that uses them.
- Endpoint guarded by loopback Host, same Origin, JSON body, per-process token and a project-only
  `.svelte` path check.
- `tallao-studio doctor` checks which agents are installed.
