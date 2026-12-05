// tallao Studio overlay. Served by the Vite plugin in dev only; plain DOM in a shadow root so it
// neither takes nor leaks styles. Svelte 5 marks every element in dev with `__svelte_meta.loc`
// ({ file, line, column }); that is how a click on the page becomes a place in the source.
// Compiled to dist/client.js; the plugin fills in the config placeholder when it serves it.

/** What the plugin writes into the script: the endpoint, its token, the agent and the shortcut. */
interface StudioConfig {
  token: string;
  prefix: string;
  agent: string;
  shortcut: string;
}

/** Svelte's dev metadata on an element: where it is in the source, and the component stack. */
interface SvelteLoc {
  file: string;
  line: number;
  column: number;
}
interface SvelteParent {
  file?: string;
  line?: number;
  column?: number;
  componentTag?: string;
  parent?: SvelteParent;
}
interface SvelteMeta {
  loc?: SvelteLoc;
  parent?: SvelteParent;
}

/** The element the person picked, and its place in the project's source. */
interface Picked {
  el: Element;
  loc: SvelteLoc;
  tag: string;
}

/** One line of the endpoint's stream (see the plugin's `emit`). */
type StreamEvent = { type: "start"; file: string; agent: string } | { type: "log" | "done" | "error"; text: string };

declare global {
  interface Window {
    __tallaoStudio?: boolean;
  }
  interface Element {
    __svelte_meta?: SvelteMeta;
  }
}

declare const __TALLAO_STUDIO_CONFIG__: StudioConfig;
const CONFIG = __TALLAO_STUDIO_CONFIG__;

if (!window.__tallaoStudio) {
  window.__tallaoStudio = true;
  start();
}

function start() {
  const host = document.createElement("tallao-studio");
  host.style.cssText = "position: fixed; z-index: 2147483647;";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
<style>
  :host { --bg: rgb(var(--ta-elevated, 39 39 42)); --fg: rgb(var(--ta-text, 250 250 250));
    --dim: rgb(var(--ta-text-dim, 161 161 170)); --line: rgb(var(--ta-border, 63 63 70));
    --accent: rgb(var(--ta-accent, 168 85 247)); --on-accent: rgb(var(--ta-on-accent, 255 255 255));
    --danger: rgb(var(--ta-danger, 239 68 68));
    font: 13px/1.45 var(--ta-font-sans, system-ui, sans-serif); color: var(--fg); }
  * { box-sizing: border-box; }
  button, textarea { font: inherit; color: inherit; }
  button { cursor: pointer; border-radius: 8px; border: 1px solid var(--line); background: transparent; padding: 6px 12px; }
  button:focus-visible, textarea:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  button.primary { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
  button:disabled { opacity: .5; cursor: default; }
  .pill { position: fixed; right: 16px; bottom: 16px; background: var(--bg); box-shadow: 0 6px 24px rgb(0 0 0 / .35);
    display: flex; align-items: center; gap: 6px; border-radius: 999px; padding: 6px 14px; }
  .pill[aria-pressed="true"] { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }
  .box { position: fixed; pointer-events: none; border: 2px solid var(--accent); border-radius: 4px;
    background: color-mix(in srgb, var(--accent) 12%, transparent); display: none; }
  .tag { position: fixed; pointer-events: none; background: var(--accent); color: var(--on-accent);
    font: 11px/1.4 var(--ta-font-mono, ui-monospace, monospace); padding: 2px 6px; border-radius: 4px; display: none; white-space: nowrap; }
  .panel { position: fixed; right: 16px; bottom: 64px; width: min(420px, calc(100vw - 32px)); max-height: calc(100vh - 96px);
    display: none; flex-direction: column; gap: 10px; padding: 14px; background: var(--bg); border: 1px solid var(--line);
    border-radius: 12px; box-shadow: 0 12px 40px rgb(0 0 0 / .45); overflow: auto; }
  .panel.open { display: flex; }
  h2 { font-size: 13px; margin: 0; font-weight: 600; }
  .where { font: 12px/1.4 var(--ta-font-mono, ui-monospace, monospace); color: var(--dim); word-break: break-all; margin: 0; }
  label { font-weight: 500; }
  textarea { width: 100%; min-height: 76px; resize: vertical; padding: 8px; border-radius: 8px; border: 1px solid var(--line);
    background: rgb(var(--ta-surface, 24 24 27)); }
  .row { display: flex; gap: 8px; justify-content: flex-end; align-items: center; }
  .hint { color: var(--dim); font-size: 12px; margin-right: auto; }
  .log { font: 12px/1.45 var(--ta-font-mono, ui-monospace, monospace); color: var(--dim); white-space: pre-wrap;
    max-height: 220px; overflow: auto; margin: 0; border-top: 1px solid var(--line); padding-top: 8px; }
  .log:empty { display: none; }
  .status { margin: 0; }
  .status.error { color: var(--danger); }
  @media (prefers-reduced-motion: no-preference) { .box { transition: all 60ms linear; } }
</style>
<div class="box" part="box"></div>
<div class="tag"></div>
<section class="panel" role="dialog" aria-modal="false" aria-labelledby="ts-title">
  <h2 id="ts-title">tallao Studio</h2>
  <p class="where"></p>
  <label for="ts-request">What should change?</label>
  <textarea id="ts-request" placeholder="e.g. make this a KpiCard with a sparkline"></textarea>
  <div class="row">
    <span class="hint">Ctrl+Enter to send · Esc to close</span>
    <button type="button" class="cancel">Close</button>
    <button type="button" class="primary send">Send to ${escapeHtml(CONFIG.agent)}</button>
  </div>
  <p class="status" role="status" aria-live="polite"></p>
  <pre class="log" aria-label="Agent output"></pre>
</section>
<button type="button" class="pill" aria-pressed="false" title="Select an element to change (${escapeHtml(CONFIG.shortcut)})">◎ Studio</button>`;
  document.documentElement.append(host);

  // Every element below is in the markup above, so a lookup always finds it.
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector(s) as T;
  const pill = $<HTMLButtonElement>(".pill"), box = $(".box"), tag = $(".tag"), panel = $(".panel");
  const where = $(".where"), input = $<HTMLTextAreaElement>("#ts-request"), send = $<HTMLButtonElement>(".send"), cancel = $<HTMLButtonElement>(".cancel");
  const status = $(".status"), log = $(".log");

  let selecting = false;
  let selected: Picked | null = null;
  let ctrl: AbortController | null = null;

  // The place in the project's own source. An element rendered inside a library component
  // (a tallao <Button>) points into node_modules; Svelte's dev stack (`parent`) leads to where
  // the page uses that component, and that is the line to change.
  const outside = (f: unknown) => /(^|[\\/])node_modules[\\/]/.test(String(f));
  function metaOf(el: Element | null): Picked | null {
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const meta = n.__svelte_meta;
      if (!meta?.loc?.file) continue;
      if (!outside(meta.loc.file)) return { el: n, loc: meta.loc, tag: n.localName };
      for (let p = meta.parent; p; p = p.parent) {
        if (p.file && p.line && !outside(p.file)) {
          return { el: n, loc: { file: p.file, line: p.line, column: p.column ?? 0 }, tag: p.componentTag ?? n.localName };
        }
      }
    }
    return null;
  }

  function show({ el, loc, tag: name }: Picked) {
    const r = el.getBoundingClientRect();
    Object.assign(box.style, { display: "block", left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    tag.textContent = `<${name}> ${shortFile(loc.file)}:${loc.line}`;
    Object.assign(tag.style, { display: "block", left: `${Math.max(4, r.left)}px`, top: `${Math.max(4, r.top - 22)}px` });
  }
  function hide() {
    box.style.display = "none";
    tag.style.display = "none";
  }

  function setSelecting(on: boolean) {
    selecting = on;
    pill.setAttribute("aria-pressed", String(on));
    document.documentElement.style.cursor = on ? "crosshair" : "";
    if (!on && !selected) hide();
  }

  function onMove(e: PointerEvent) {
    if (!selecting || e.composedPath().includes(host)) return;
    const m = metaOf(e.target as Element | null);
    if (m) show(m);
    else hide();
  }

  function onClick(e: MouseEvent) {
    if (!selecting || e.composedPath().includes(host)) return;
    const m = metaOf(e.target as Element | null);
    if (!m) return;
    e.preventDefault();
    e.stopPropagation();
    selected = m;
    setSelecting(false);
    show(m);
    where.textContent = `<${m.tag}> ${m.loc.file}:${m.loc.line}:${m.loc.column}`;
    status.textContent = "";
    status.className = "status";
    log.textContent = "";
    panel.classList.add("open");
    input.focus();
  }

  function close() {
    if (ctrl) return; // keep the panel while the agent works; Stop first
    panel.classList.remove("open");
    selected = null;
    hide();
    pill.focus();
  }

  async function submit() {
    if (ctrl) {
      ctrl.abort();
      return;
    }
    const request = input.value.trim();
    if (!selected || !request) {
      input.focus();
      return;
    }
    ctrl = new AbortController();
    send.textContent = "Stop";
    input.disabled = true;
    cancel.disabled = true;
    status.className = "status";
    status.textContent = `${CONFIG.agent} is working…`;
    log.textContent = "";
    try {
      const res = await fetch(`${CONFIG.prefix}/edit`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-tallao-studio-token": CONFIG.token },
        body: JSON.stringify({
          file: selected.loc.file,
          line: selected.loc.line,
          column: selected.loc.column,
          tag: selected.tag,
          text: (selected.el.textContent ?? "").trim().slice(0, 200),
          request,
        }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const j: { error?: string } = await res.json().catch(() => ({}));
        throw new Error(j.error ?? `HTTP ${res.status}`);
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        let i;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i);
          buf = buf.slice(i + 1);
          if (!line.trim()) continue;
          const ev: StreamEvent = JSON.parse(line);
          if (ev.type === "log") {
            log.textContent += (log.textContent ? "\n" : "") + ev.text;
            log.scrollTop = log.scrollHeight;
          } else if (ev.type === "done") {
            status.textContent = `Done. ${ev.text}`;
            input.value = "";
          } else if (ev.type === "error") {
            status.className = "status error";
            status.textContent = ev.text;
          }
        }
      }
    } catch (e) {
      const err = e as { name?: string; message?: string } | null;
      status.className = "status error";
      status.textContent = err?.name === "AbortError" ? "Stopped." : String(err?.message ?? e);
    } finally {
      ctrl = null;
      send.textContent = `Send to ${CONFIG.agent}`;
      input.disabled = false;
      cancel.disabled = false;
      input.focus();
    }
  }

  pill.addEventListener("click", () => setSelecting(!selecting));
  cancel.addEventListener("click", close);
  send.addEventListener("click", submit);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      submit();
    }
  });
  document.addEventListener("pointermove", onMove, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener(
    "keydown",
    (e) => {
      if (matchesShortcut(e, CONFIG.shortcut)) {
        e.preventDefault();
        setSelecting(!selecting);
      } else if (e.key === "Escape") {
        if (selecting) setSelecting(false);
        else if (panel.classList.contains("open")) close();
      }
    },
    true,
  );
  addEventListener("scroll", () => selected && panel.classList.contains("open") && show(selected), true);
}

function matchesShortcut(e: KeyboardEvent, spec: string): boolean {
  const parts = String(spec).toLowerCase().split("+");
  const key = parts.pop();
  return (
    e.altKey === parts.includes("alt") &&
    e.shiftKey === parts.includes("shift") &&
    (e.ctrlKey || e.metaKey) === (parts.includes("ctrl") || parts.includes("meta") || parts.includes("cmd")) &&
    (e.key.toLowerCase() === key || e.code.toLowerCase() === `key${key}`)
  );
}

function shortFile(f: unknown): string {
  const s = String(f).replace(/\\/g, "/");
  const i = s.lastIndexOf("/src/");
  return i >= 0 ? s.slice(i + 1) : s;
}

const HTML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function escapeHtml(s: unknown): string {
  return String(s).replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}

// A module, so the declarations above stay out of the page's global scope.
export {};
