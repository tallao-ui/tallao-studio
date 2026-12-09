# tallao Studio: notes for coding agents

- `src/` is the Vite plugin. After a change: `pnpm check` and `pnpm test` (builds `dist/`, then
  runs `test/*.test.ts`). `example/smoke.mjs` drives the example app end to end.
- `site/` is the static website (GitHub Pages, `pages.yml`): plain HTML, `styles.css`, `app.js`
  and the 3D scene in `stage3d.js`. No build step.
- After changing `site/`, measure it in a browser with the tallao kit's inspector, from the
  repository root (needs `playwright-core` and `axe-core`, which the CI installs for the run):

  ```bash
  npx tallao ux --serve site --url / --url /how/ --url /agents/ --url /questions/ --url /security/ --url /start/
  ```

  Every page must stay at 0 errors (`ux/baseline.json`; the `site-ux` CI job fails otherwise).
  Read `ux/out/report.md` and fix what it finds: contrast in dark and light, touch targets,
  sideways scroll at 320px (watch absolutely positioned labels, even invisible ones), a visible
  focus ring on every Tab stop, motion under reduced motion, headings that skip a level. Never
  raise a number in `ux/baseline.json` to make the job pass.
- In Git Bash on Windows, prefix the command with `MSYS_NO_PATHCONV=1`, or `--url /` turns into a
  Windows path.
- Do not commit, push or open a pull request unless asked.
