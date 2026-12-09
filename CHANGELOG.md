# Changelog

## 0.1.0 (unreleased)

- Vite plugin `tallaoStudio()`: overlay on every dev page, select an element, describe a change,
  the coding agent (Claude Code by default) edits the `.svelte` source; progress streamed to the
  panel; the page reloads by Vite's hot reload.
- Elements rendered inside library components resolve to the line of the page that uses them.
- Endpoint guarded by loopback Host, same Origin, JSON body, per-process token and a project-only
  `.svelte` path check.
- `tallao-studio doctor` checks which agents are installed.
- Website: the home page no longer scrolls sideways on a 320px phone (the 3D scene's hidden
  labels reached past the edge), and section headings go h1 → h2 instead of skipping to h3. Both
  found by the kit's `tallao ux`; the new `site-ux` CI job keeps every page at 0 errors
  (`ux/baseline.json`) once the published tallao ships that command. `AGENTS.md` added.
- Written in TypeScript: `src/*.ts` compiles to `dist/` (JavaScript and declarations), which is
  what the package ships. The types are now generated from the code instead of a hand-written
  `index.d.ts`, and `AgentName`, `AgentSpec` and `AgentFormat` are exported next to
  `TallaoStudioOptions`. An unknown agent name such as "toString" is refused like any other
  (it used to slip through the lookup).
