// tallao Studio site. No dependencies.
// Home: the wireframe draws itself in, the Page / Source switch, and the status line.
// Sections: the headline fades as you scroll, the demo plays once, tabs and copy buttons.
// With prefers-reduced-motion everything shows in its final state and nothing moves by itself.
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  /* ── home ── */
  const stage = $(".stage");
  if (stage) {
    const fontsReady = document.fonts?.ready ?? Promise.resolve();
    fontsReady.then(() => requestAnimationFrame(() => stage.classList.add("in")));

    const buttons = $$(".view button");
    const setView = (view) => {
      stage.classList.toggle("source", view === "source");
      for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.view === view));
    };
    // once stage3d.js runs WebGL, it owns the switch
    for (const b of buttons) b.addEventListener("click", () => stage.classList.contains("three") || setView(b.dataset.view));

    // the status line cycles through what Studio prints while it works
    const status = $(".status span");
    const lines = [
      "studio: ready on localhost:5173",
      "studio: <Button> at src/routes/+page.svelte:7",
      "claude: editing src/routes/+page.svelte",
      "vite: page reloaded",
    ];
    // hovering a block prints where it lives, as Studio would
    for (const a of $$("a.blk", stage)) {
      const chip = $(".chip", a)?.textContent;
      const show = () => chip && say(`studio: ${chip.replace(" src/", " at src/")}`);
      a.addEventListener("mouseenter", show);
      a.addEventListener("focus", show);
    }
    stage.addEventListener("blockhover", (e) => say(`studio: ${e.detail.replace(" src/", " at src/")}`));
    let i = 0, hold = 0;
    function say(text) {
      hold = Date.now() + 4000;
      if (status.textContent === text) return;
      status.classList.add("out");
      setTimeout(() => { status.textContent = text; status.classList.remove("out"); }, reduce ? 0 : 300);
    }
    if (!reduce) {
      setInterval(() => {
        if (Date.now() < hold || document.hidden) return;
        i = (i + 1) % lines.length;
        status.classList.add("out");
        setTimeout(() => { status.textContent = lines[i]; status.classList.remove("out"); }, 300);
      }, 3200);
    }
  }

  /* ── sections: the bar turns solid once the page moves ── */
  const top = $(".top");
  if (top) {
    const onTop = () => top.classList.toggle("solid", scrollY > 8);
    addEventListener("scroll", onTop, { passive: true });
    onTop();
  }

  /* ── sections: the headline steps back as the content comes up ── */
  const h1 = $(".lead h1");
  if (h1 && !reduce) {
    const onScroll = () => {
      const k = Math.min(1, scrollY / (innerHeight * 0.45));
      h1.style.opacity = String(1 - k * 0.85);
      h1.style.transform = `translateY(${k * -28}px)`;
    };
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ── the demo plays once when it comes into view ── */
  const demo = $(".demo");
  if (demo) {
    const typeEl = $(".p-type", demo);
    const steps = $$(".steps > li[data-step]");
    const light = (s) => {
      demo.className = `demo s${s}`;
      steps.forEach((li, n) => {
        const from = Number(li.dataset.step);
        const to = n + 1 < steps.length ? Number(steps[n + 1].dataset.step) : Infinity;
        li.classList.toggle("lit", s >= from && s < to);
      });
    };
    const play = async () => {
      if (reduce) { typeEl.textContent = typeEl.dataset.text; light(5); return; }
      light(1); await wait(1200);
      light(2);
      for (const ch of typeEl.dataset.text) { typeEl.textContent += ch; await wait(38); }
      await wait(500); light(3); await wait(1000); light(4); await wait(1300); light(5);
    };
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { io.disconnect(); play(); }
    }, { threshold: 0.45 });
    io.observe(demo);
  }

  /* ── tabs ── */
  const tabs = $$('[role="tab"]');
  const pick = (tab) => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
    }
  };
  tabs.forEach((t, n) => {
    t.addEventListener("click", () => pick(t));
    t.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const next = tabs[(n + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
      pick(next); next.focus();
    });
  });

  /* ── copy buttons ── */
  for (const btn of $$(".copy")) {
    btn.addEventListener("click", async () => {
      const text = btn.parentElement.querySelector("code").textContent;
      try { await navigator.clipboard.writeText(text); btn.textContent = "Copied"; }
      catch { btn.textContent = "Select and copy"; }
      setTimeout(() => (btn.textContent = "Copy"), 1600);
    });
  }
})();
