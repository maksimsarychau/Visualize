// Collect the strings a Studio page shows, by driving it in headless Chrome through every variant and step.
// Used to build the translation dictionary (studio-dict.mjs) and to check that nothing was left untranslated (check-i18n.mjs).

const CONFIG_KEYS = ["title", "about", "hint", "tab", "label", "prompt", "successText", "failText", "unit", "text", "caption", "sub", "subtitle", "eyebrow", "description", "placeholder"];

/** Visible text nodes, `title` / `aria-label` attributes and the document title, minus player-owned UI. */
export function collectDom(page, { includeUi = false } = {}) {
  return page.evaluate((includeUi) => {
    const out = new Set();
    // includeUi: also collect the player's own labels (buttons, subtitle...) - used to verify that NOTHING stays untranslated
    // Skipped by element, never by text: a scene string may equal a player label ("Задача" is both a step tab and the Challenge button).
    const SKIP = includeUi ? "script,style,noscript,.sd-lang" : "[data-i18n],.sd-lang,#sd-voice,option,script,style,noscript,#sd-subtitle,#sd-words,#sd-stats,.sd-util-btn,.sd-btn-play,.sd-continue-btn,#sd-tune-btn,#sd-challenge-btn";
    const ui = new Set(window.__studio.uiStrings().map((x) => String(x).trim()));
    const add = (v) => { const s = String(v ?? "").replace(/\s+/g, " ").trim(); if (s) out.add(s); };
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const p = n.parentElement;
      if (!p || p.closest(SKIP)) continue;
      // the challenge status line shows a player hint (translated by the player) or the scene's own success text (a scene string)
      if (!includeUi && p.closest("#sd-challenge-status") && ui.has(n.nodeValue.replace(/\s+/g, " ").trim())) continue;
      add(n.nodeValue);
    }
    document.querySelectorAll("[title],[aria-label]").forEach((e) => {
      if (e.closest(SKIP) || e.hasAttribute("data-i18n-aria")) return;
      add(e.getAttribute("title")); add(e.getAttribute("aria-label"));
    });
    add(document.title);
    return [...out];
  }, includeUi);
}

/** Text-bearing values of STUDIO_CONFIG (step tabs/titles, callout labels, challenge prompts, variant and control labels...). */
export function collectConfig(page) {
  return page.evaluate((keys) => {
    const out = new Set(), seen = new Set();
    const walk = (v, key) => {
      if (typeof v === "string") { if (keys.includes(key) && /\p{L}/u.test(v) && v.length <= 300) out.add(v.replace(/\s+/g, " ").trim()); return; }
      if (!v || typeof v !== "object" || seen.has(v)) return;
      seen.add(v);
      for (const [k, x] of Object.entries(v)) { if (k === "voice") continue; walk(x, Array.isArray(v) ? key : k); } // voice clips are translated separately
    };
    walk(STUDIO_CONFIG, "");
    return [...out];
  }, CONFIG_KEYS);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Visit every variant x step with the Tune and Challenge panels open; `fn(page, {variant, step})` runs in each state. */
export async function eachState(page, fn, { dwell = 600 } = {}) {
  const meta = await page.evaluate(() => ({ variants: window.__studio.diagnostics().variantKeys, steps: window.__studio.steps.length }));
  await page.evaluate(() => { window.__studio.toggleControls(true); const b = document.querySelector("#sd-challenge-btn"); if (b && b.getAttribute("aria-pressed") !== "true") b.click(); });
  for (const variant of meta.variants.length ? meta.variants : [null]) {
    if (variant) { await page.evaluate((v) => window.__studio.setVariant(v), variant); await wait(dwell); }
    for (let step = 0; step < meta.steps; step++) {
      await page.evaluate((k) => window.__studio.seekStep(k), step);
      await wait(dwell);
      await fn(page, { variant, step });
    }
  }
}

export async function crawlDom(page, opts = {}) {
  const all = new Set();
  await eachState(page, async (p) => { for (const s of await collectDom(p, { includeUi: opts.includeUi })) all.add(s); }, opts);
  return all;
}

export async function crawlTexts(page, opts) {
  const all = await crawlDom(page, opts);
  for (const s of await collectConfig(page)) all.add(s);
  return all;
}
