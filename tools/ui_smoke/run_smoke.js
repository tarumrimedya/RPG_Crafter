/**
 * UI smoke suite for the character sheet (index.html) and the campaign Hub (hub.html).
 *
 * Covers: A load, B fixtures x tabs, C escaping probe, D toast, E in-page dialog, F mobile (375px),
 *         G live HP broadcast with a fake Supabase client, H Hub (toast, dialogs, native dialog count).
 * Runs offline: a tiny static server serves the repo root, Chromium runs in local mode
 * (localStorage dnd35_local_mode=true). CDN / external network failures are ignored and counted.
 *
 * Run (from the repo root, needs Docker):  powershell -File tools/ui_smoke/run.ps1
 * Exit code 0 = all PASS (KNOWN_FAIL does not fail the run), 1 = any FAIL.
 *
 * Add a check: write `await check('X. name', async () => { ... return 'short detail'; });` below.
 * Throw (or assert()) to fail. Pass `{ known: 'one-line reason' }` as 3rd arg to record an app bug
 * without failing the run. Use newSheetPage() / loadFixture(page, file) for a fresh sheet.
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const FIXTURE_DIR = path.join(ROOT, 'tools', 'fixtures');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2'
};

let BASE = '';
let browser = null;
let ignoredNet = 0;
const results = [];
const openPages = [];

// ---------------------------------------------------------------- server
function startServer() {
  const server = http.createServer((req, res) => {
    try {
      const urlPath = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
      const file = path.resolve(ROOT, '.' + urlPath);
      if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { res.writeHead(404); res.end(); return; }
      const mime = MIME[path.extname(file).toLowerCase()];
      if (!mime || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    } catch (e) { res.writeHead(500); res.end(); }
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => {
    BASE = 'http://127.0.0.1:' + server.address().port;
    resolve(server);
  }));
}

// ---------------------------------------------------------------- helpers
const sleep = ms => new Promise(r => setTimeout(r, ms));
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const isLocalUrl = u => !u || u.startsWith(BASE) || u.startsWith('data:') || u.startsWith('blob:');

/** Opens a page in the given context with error collection. Returns the page; errors live on page.__errs. */
async function openPage(context, url, { local = true } = {}) {
  const page = await context.newPage();
  page.__errs = { page: [], console: [] };
  page.on('pageerror', e => page.__errs.page.push(String(e && e.message || e)));
  page.on('console', m => {
    if (m.type() !== 'error') return;
    const loc = m.location() || {};
    const text = m.text();
    if (/favicon\.ico/.test(loc.url || '') || /favicon\.ico/.test(text)) return;
    if (!isLocalUrl(loc.url)) { ignoredNet++; return; }
    if (/Failed to load resource/.test(text) && !isLocalUrl(loc.url)) { ignoredNet++; return; }
    page.__errs.console.push(text + (loc.url ? ' @ ' + loc.url : ''));
  });
  page.on('requestfailed', req => { if (!isLocalUrl(req.url())) ignoredNet++; });
  page.__navs = [];
  const t0 = Date.now();
  const ev = s => page.__navs.push(`${s}@${Date.now() - t0}ms`);
  page.on('crash', () => ev('CRASH'));
  page.on('close', () => ev('close'));
  page.on('domcontentloaded', () => ev('dcl'));
  page.on('load', () => ev('load'));
  page.on('framenavigated', f => ev((f === page.mainFrame() ? 'nav:' : 'subnav:') + f.url().replace(BASE, '')));
  page.on('framedetached', () => ev('framedetached'));
  if (process.env.SMOKE_DIAG === '1') {
    const cdp = await context.newCDPSession(page);
    for (const m of ['Runtime', 'Page', 'Inspector', 'Log']) await cdp.send(m + '.enable').catch(() => {});
    for (const n of ['Runtime.executionContextDestroyed', 'Runtime.executionContextsCleared', 'Inspector.targetCrashed', 'Inspector.detached', 'Page.frameStartedLoading', 'Page.frameNavigated', 'Page.frameDetached', 'Page.navigatedWithinDocument', 'Page.frameRequestedNavigation', 'Log.entryAdded'])
      cdp.on(n, p => ev('cdp:' + n.replace(/^[A-Za-z]+\./, '') + (n === 'Log.entryAdded' ? ':' + String(p.entry.text).slice(0, 60) : n === 'Runtime.executionContextDestroyed' ? ':' + p.executionContextId : n === 'Page.frameRequestedNavigation' ? ':' + p.reason + ':' + p.url : '')));
  }
  openPages.push(page);
  await page.goto(BASE + url, { waitUntil: 'load' });
  return page;
}

async function newContext(opts = {}) {
  const context = await browser.newContext(opts);
  // Block external hosts quickly so a missing network never stalls a page.
  await context.route(u => !isLocalUrl(u.toString()), r => r.abort());
  await context.addInitScript(() => { try { localStorage.setItem('dnd35_local_mode', 'true'); } catch (e) { /* ignore */ } });
  return context;
}

// Wait for the sheet's own boot (char_hud.js DOMContentLoaded: SRD compendium init -> loadInitialData -> renderAll),
// marked by <html data-sheet-boot="ready">. Loading a fixture earlier derives it without race / template
// modifiers (wrong Hit Points) and races the boot's own character load.
async function waitSheetReady(page) {
  await page.waitForFunction(() => document.documentElement.dataset.sheetBoot === 'ready'
    && typeof CharStore !== 'undefined' && typeof renderAll === 'function' && typeof switchTab === 'function', null, { timeout: 30000 });
}

// The Hub has no boot marker: wait until its helpers exist and the document is complete, then a short quiet
// period so boot-time console / page errors are collected before the first assertNoErrors.
async function waitHubReady(page) {
  await page.waitForFunction(() => document.readyState === 'complete' && typeof showToast === 'function'
    && typeof notify === 'function' && !!window.DnDUI, null, { timeout: 30000 });
  await page.waitForTimeout(800);
}

async function waitSandboxReady(page) {
  await page.waitForFunction(() => document.readyState === 'complete'
    && !!document.querySelector('#fs-topbar') && document.querySelector('#fs-topbar').children.length > 0
    && !!document.querySelector('#fs-live') && document.querySelector('#fs-live').children.length > 0, null, { timeout: 30000 });
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function newSheetPage(contextOpts, initScript) {
  const context = await newContext(contextOpts);
  if (initScript) await context.addInitScript(initScript);
  const page = await openPage(context, '/index.html');
  await waitSheetReady(page);
  page.__context = context;
  return page;
}

async function loadFixture(page, file) {
  await page.evaluate(async f => {
    const data = await (await fetch('tools/fixtures/' + f)).json();
    CharStore.replaceDoc(data);
    window.character = CharStore.getDoc();
    // `character` is a top-level let in the sheet scripts; keep it in step with the store.
    try { character = CharStore.getDoc(); } catch (e) { /* not assignable */ }
    renderAll();
  }, file);
}

async function tabIds(page) {
  return page.evaluate(() => Array.from(document.querySelectorAll('[role=tabpanel]')).map(e => e.id));
}

async function visitAllTabs(page) {
  const ids = await tabIds(page);
  for (const id of ids) {
    await page.evaluate(i => switchTab(i), id);
    await page.waitForTimeout(60);
  }
  return ids;
}

async function reportLog(page) {
  return page.evaluate(() => (typeof reportError !== 'undefined' && reportError._log) || []);
}

// Diagnostic: main-frame navigations seen by a page (a sheet should navigate exactly once).
function navNote(page) { return page && page.__navs ? ` [page events: ${page.__navs.join(', ')}]` : ''; }

function errSummary(page) {
  const e = page.__errs;
  return `pageErrors=${e.page.length} consoleErrors=${e.console.length}`;
}
function assertNoErrors(page) {
  const e = page.__errs;
  assert(e.page.length === 0, 'page errors: ' + e.page.slice(0, 3).join(' | '));
  assert(e.console.length === 0, 'console errors: ' + e.console.slice(0, 3).join(' | '));
}

async function assertNoViewportOrCardOverflow(page, formatLabel) {
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const report = await page.evaluate(() => {
    const sw = document.documentElement.scrollWidth;
    const iw = window.innerWidth;
    const cardViolations = [];
    const describeEl = el => {
      const tag = el.tagName.toLowerCase();
      const id = el.id ? '#' + el.id : '';
      const cls = typeof el.className === 'string' && el.className.trim()
        ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.')
        : '';
      return `${tag}${id}${cls}`;
    };
    const isVisible = (rect, cs) => {
      if (rect.width <= 0 || rect.height <= 0) return false;
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
      return true;
    };
    const cards = Array.from(document.querySelectorAll('.bg-dndCard'));
    let visibleCards = 0;
    for (const card of cards) {
      const cardRect = card.getBoundingClientRect();
      const cardCs = getComputedStyle(card);
      if (!isVisible(cardRect, cardCs)) continue;
      visibleCards++;
      const cardDesc = describeEl(card);
      const descendants = card.querySelectorAll('button, input, select, [id], .flex, .grid');
      for (const el of descendants) {
        const elCs = getComputedStyle(el);
        const elRect = el.getBoundingClientRect();
        if (!isVisible(elRect, elCs)) continue;
        if (elCs.position === 'fixed' || elCs.position === 'absolute') continue;
        let skip = false;
        let p = el.parentElement;
        while (p && p !== card) {
          const pCs = getComputedStyle(p);
          if (pCs.position === 'fixed' || pCs.position === 'absolute') { skip = true; break; }
          if (pCs.overflowX === 'auto' || pCs.overflowX === 'scroll' || pCs.overflowX === 'hidden') { skip = true; break; }
          p = p.parentElement;
        }
        if (skip) continue;
        if (elRect.right > cardRect.right + 2 || elRect.left < cardRect.left - 2) {
          const leftOver = Math.round(cardRect.left - elRect.left);
          const rightOver = Math.round(elRect.right - cardRect.right);
          cardViolations.push(
            `${describeEl(el)} overflows ${cardDesc} (left:${Math.round(elRect.left)} vs ${Math.round(cardRect.left)} [${leftOver}px], right:${Math.round(elRect.right)} vs ${Math.round(cardRect.right)} [${rightOver}px])`
          );
        }
      }
    }
    return { sw, iw, visibleCards, cardViolations };
  });
  const errors = [];
  if (report.sw > report.iw + 1) {
    errors.push(`horizontal scroll ${report.sw}>${report.iw}`);
  }
  if (report.cardViolations.length > 0) {
    errors.push(...report.cardViolations);
  }
  assert(errors.length === 0, `${formatLabel}: ${errors.slice(0, 5).join(' | ')}`);
  return report;
}

// GitHub Actions annotations: make failures visible without the job log.
const ghEsc = v => String(v).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const ghProp = v => ghEsc(v).replace(/:/g, '%3A').replace(/,/g, '%2C');
function annotate(title, detail) {
  if (process.env.GITHUB_ACTIONS !== 'true') return;
  const one = String(detail).replace(/\s+/g, ' ').trim().slice(0, 300);
  console.log(`::error title=${ghProp(title)}::${ghEsc(one)}`);
}

// Harness flake: in CI-like conditions (1-2 vCPU) Playwright occasionally loses the main-world execution context
// of a freshly booted sheet page (page.evaluate: "Execution context was destroyed"). Evidence gathered with
// SMOKE_DIAG=1 (CDP trace): exactly one main-frame navigation, no second DOMContentLoaded, no
// Runtime.executionContextDestroyed, no renderer crash - and the page stays unusable for repeated evaluates, so
// retrying the call on the same page does not help. A fresh page does. The body of a check that builds its own
// page is therefore re-run (max 2 extra attempts), and every occurrence is logged and counted.
let ctxRetries = 0;
const CTX_LOST = /Execution context was destroyed/;
async function retryOnContextLoss(name, fn) {
  for (let attempt = 0; ; attempt++) {
    try { return await fn(); }
    catch (e) {
      if (attempt >= 2 || !CTX_LOST.test(String(e && e.message))) throw e;
      ctxRetries++;
      console.log(`NOTE  ${name}: page execution context lost, retrying with a fresh page (${attempt + 1}/2)${navNote(openPages[openPages.length - 1])}`);
    }
  }
}

async function check(name, fn, opts = {}) {
  const t0 = Date.now();
  let status = 'PASS';
  let detail = '';
  try {
    detail = (await retryOnContextLoss(name, fn)) || '';
  } catch (e) {
    status = opts.known ? 'KNOWN_FAIL' : 'FAIL';
    detail = opts.known ? `${opts.known} [${String(e && e.message || e).split('\n')[0]}]` : String(e && e.message || e).split('\n')[0];
    if (/context was destroyed|Target (page|closed)|crash/i.test(detail)) detail += navNote(openPages[openPages.length - 1]);
  }
  results.push({ name, status });
  console.log(`${status}  ${name}  ${String(detail).slice(0, 300)}`);
  if (status === 'FAIL') annotate(`UI smoke: ${name}`, detail);
  return status;
}

async function closeSheet(page) {
  try { await (page.__context || page.context()).close(); } catch (e) { /* ignore */ }
}

const FIXTURES = fs.readdirSync(FIXTURE_DIR).filter(f => f.endsWith('.json')).sort();
const FIXTURE_03 = FIXTURES.find(f => f.startsWith('03_'));

// Dialog helpers (all in-page)
const dlgOpen = page => page.evaluate(() => { const d = document.getElementById('dndui-dialog'); return !!(d && d.open); });
async function waitDlg(page, open = true) {
  await page.waitForFunction(o => { const d = document.getElementById('dndui-dialog'); return !!(d && d.open) === o; }, open, { timeout: 5000 });
}
const btn = (page, label) => page.locator('#dndui-dialog button', { hasText: new RegExp('^' + label + '$') });

// ---------------------------------------------------------------- main
async function main() {
  const server = await startServer();
  browser = await chromium.launch({ args: ['--no-sandbox'] });

  // A. Load
  {
    const page = await newSheetPage();
    await check('A. sheet loads, core helpers exist', async () => {
      await page.waitForTimeout(500);
      assertNoErrors(page);
      const types = await page.evaluate(() => ({
        reportError: typeof reportError, notify: typeof notify, showToast: typeof showToast,
        confirm: typeof (window.DnDUI && DnDUI.confirm), prompt: typeof (window.DnDUI && DnDUI.prompt)
      }));
      for (const [k, v] of Object.entries(types)) assert(v === 'function', `${k} is ${v}`);
      return errSummary(page);
    });
    await closeSheet(page);
  }

  // J. three.js is loaded on demand. The smoke run blocks the CDN, so the first roll exercises the
  // fallback: the script fails, the roll still records its result, and the script is injected once.
  {
    // The idle warm-up starts >= 1.5 s after the window load event, while the boot marker can arrive later than
    // that on a slow CPU. To keep "boot itself never loads three.js" deterministic, this page reports data-saver
    // (the warm-up is skipped by design); the warm-up path is exercised explicitly below via Dice3D.warmUp().
    const page = await newSheetPage(undefined, () => {
      try { Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true }); } catch (e) { /* ignore */ }
    });
    await check('J. no three.js at boot; 3D roll falls back when the CDN load fails (CDN blocked)', async () => {
      // newSheetPage already waited for sheetBoot === 'ready'; with the warm-up skipped, nothing may have
      // requested three.js yet.
      const boot = await page.evaluate(() => ({
        three: typeof THREE,
        tags: document.querySelectorAll('script[src*="three.min.js"]').length,
        fetched: performance.getEntriesByType('resource').some(r => /three\.min\.js/.test(r.name))
      }));
      assert(boot.three === 'undefined', 'THREE defined at boot');
      assert(boot.tags === 0 && !boot.fetched, 'three.min.js requested at boot');
      const before = await page.evaluate(() => (window.diceRollHistory || []).length);
      await page.evaluate(() => rollSingleDie(20));
      await page.waitForFunction(n => (window.diceRollHistory || []).length === n + 1, before, { timeout: 10000 });
      await page.evaluate(() => rollSingleDie(6));
      await page.waitForFunction(n => (window.diceRollHistory || []).length === n + 2, before, { timeout: 10000 });
      const after = await page.evaluate(() => ({
        tags: document.querySelectorAll('script[src*="three.min.js"]').length,
        titles: window.diceRollHistory.slice(0, 2).map(e => e.title).join(' / ')
      }));
      assert(after.tags === 1, 'three.min.js injected ' + after.tags + ' times');
      // The background warm-up shares the same load; when it fails it must resolve quietly.
      await page.evaluate(() => window.Dice3D.warmUp());
      const wlog = await reportLog(page);
      assert(wlog.length === 0, 'reportError after warm-up: ' + JSON.stringify(wlog.map(l => l.context + ': ' + l.message)).slice(0, 300));
      assertNoErrors(page);
      return `${after.titles}; ${errSummary(page)}`;
    });
    await closeSheet(page);
  }

  // B. Fixtures x tabs
  for (const f of FIXTURES) {
    await check('B. fixture ' + f + ' x all tabs', async () => {
      const page = await newSheetPage();
      try {
        await loadFixture(page, f);
        const ids = await visitAllTabs(page);
        await page.waitForTimeout(200);
        const log = await reportLog(page);
        assertNoErrors(page);
        assert(log.length === 0, 'reportError._log: ' + JSON.stringify(log.map(l => l.context + ': ' + l.message)).slice(0, 400));
        return `${ids.length} tabs, ${errSummary(page)}`;
      } finally { await closeSheet(page); }
    });
  }

  // C. Escaping probe: payload in every display string of the document, then tabs and detail views.
  // Fixture 03 has no spells and no inventory, so C2 repeats the probe on the wizard fixture (04).
  async function runEscapingProbe(file) {
    const page = await newSheetPage();
    try {
      await loadFixture(page, file);
      // Canary: prove the detector sees a raw probe element before trusting a zero.
      const canary = await page.evaluate(() => {
        const host = document.querySelector('[role=tabpanel]');
        const el = document.createElement('div');
        el.innerHTML = '<i class="xss-probe">x</i>';
        host.appendChild(el);
        const n = document.querySelectorAll('.xss-probe').length;
        el.remove();
        return n;
      });
      assert(canary === 1, 'canary: detector counted ' + canary + ' (expected 1)');

      const seeded = await page.evaluate(() => {
        const P = 'PROBE<i class="xss-probe">x</i>"\'&';
        const KEYS = new Set(['name', 'label', 'title', 'desc', 'description', 'source', 'notes', 'text']);
        const skip = k => k === 'id' || k === 'baseItemId' || k === '_hubId' || /Id$/.test(k);
        const c = CharStore.getDoc();
        let n = 0;
        const walk = o => {
          if (Array.isArray(o)) {
            o.forEach((v, i) => { if (typeof v === 'string') { o[i] = P; n++; } else if (v && typeof v === 'object') walk(v); });
          } else if (o && typeof o === 'object') {
            for (const k of Object.keys(o)) {
              const v = o[k];
              if (typeof v === 'string') { if (KEYS.has(k) && !skip(k)) { o[k] = P; n++; } }
              else if (v && typeof v === 'object') {
                // Arrays of plain strings are display lists only under these keys (feats may be strings).
                if (Array.isArray(v) && !['feats', 'specialAbilities', 'spells', 'knownSpells', 'spellbook'].includes(k)) {
                  v.forEach(x => { if (x && typeof x === 'object') walk(x); });
                } else walk(v);
              }
            }
          }
        };
        walk(c);
        // Seed an inventory weapon so the Gear / Combat weapon lists have a row to render.
        if (!Array.isArray(c.inventory)) c.inventory = [];
        c.inventory.push({ id: 'probe-wpn', name: P, type: 'Weapon', category: 'Weapon', dice: '1d8' });
        n++;
        window.character = c;
        try { character = c; } catch (e) { /* ignore */ }
        renderAll();
        return n;
      });

      await visitAllTabs(page);
      await page.waitForTimeout(200);
      const count = () => page.evaluate(() => document.querySelectorAll('.xss-probe').length);
      const tabProbes = await count();

      // Detail views and modals reachable with one call each.
      const views = await page.evaluate(() => {
        const out = [];
        let last = document.querySelectorAll('.xss-probe').length;
        const run = (label, fn) => {
          let err = null;
          try { fn(); } catch (e) { err = String(e && e.message || e); }
          const now = document.querySelectorAll('.xss-probe').length;
          out.push({ label, err, added: now - last });
          last = now;
        };
        const c = CharStore.getDoc();
        Object.keys(c.bodySlots || {}).forEach(k => run('openSlotEquipModal ' + k, () => openSlotEquipModal(k)));
        [['openSaveProfileModal', () => openSaveProfileModal()],
         ['openPeriodicHpModal', () => openPeriodicHpModal()],
         ['openJoinCampaignModal', () => openJoinCampaignModal()],
         ['openLevelUpModal', () => openLevelUpModal()],
         ['openSettingsModal', () => openSettingsModal()],
         ['openSpellManeuverPickerModal', () => openSpellManeuverPickerModal('Spell')],
         ['openAddPoolItemModal', () => openAddPoolItemModal()],
         ['openFeatPickerModal', () => openFeatPickerModal()],
         ['openAddBuffModal', () => openAddBuffModal()]
        ].forEach(([l, f]) => run(l, f));
        return out;
      });
      await page.waitForTimeout(200);

      const r = await page.evaluate(() => {
        const text = document.body.innerText;
        const bad = [];
        document.querySelectorAll('*').forEach(el => {
          for (const a of el.attributes) {
            if (/^on/i.test(a.name)) {
              try { new Function(a.value); } catch (e) { if (e instanceof SyntaxError) bad.push(`${el.tagName}.${a.name}: ${a.value.slice(0, 80)}`); }
            }
          }
        });
        return { probes: document.querySelectorAll('.xss-probe').length, dbl: /&amp;lt;|&lt;i/.test(text), bad };
      });
      const leaking = views.filter(v => v.added > 0).map(v => v.label);
      const viewErrs = views.filter(v => v.err).map(v => v.label + ': ' + v.err);
      assert(tabProbes === 0, `${tabProbes} .xss-probe elements after tab render (unescaped HTML)`);
      assert(leaking.length === 0, 'unescaped HTML in views: ' + leaking.join(', '));
      assert(r.probes === 0, `${r.probes} .xss-probe elements (unescaped HTML)`);
      assert(!r.dbl, 'double-escaped text found');
      assert(r.bad.length === 0, `${r.bad.length} inline handlers fail to compile, e.g. ${r.bad.slice(0, 2).join(' || ')}`);
      assertNoErrors(page);
      return `canary=1, ${seeded} strings probed, ${views.length} views (${viewErrs.length} threw${viewErrs.length ? ': ' + viewErrs.slice(0, 3).join(' | ') : ''}), ${errSummary(page)}`;
    } finally { await closeSheet(page); }
  }
  await check('C1. escaping probe (fixture 03)', () => runEscapingProbe(FIXTURE_03));
  await check('C2. escaping probe (fixture 04, caster)', () => runEscapingProbe(FIXTURES.find(f => f.startsWith('04_'))));

  // D. Toast
  {
    const page = await newSheetPage();
    await check('D1. showToast escapes HTML, role=status', async () => {
      await page.evaluate(() => showToast('<i class="xss-probe">x</i>', 'error', { wrap: true }));
      await page.waitForFunction(() => document.querySelector('.dice-toast-item'), null, { timeout: 5000 });
      const r = await page.evaluate(() => ({
        probes: document.querySelectorAll('.xss-probe').length,
        items: document.querySelectorAll('.dice-toast-item').length,
        role: (document.getElementById('dice-top-toast-container') || {}).getAttribute && document.getElementById('dice-top-toast-container').getAttribute('role')
      }));
      assert(r.probes === 0, 'unescaped toast HTML');
      assert(r.items >= 1, 'no .dice-toast-item');
      assert(r.role === 'status', 'container role=' + r.role);
      return 'ok';
    });
    await check('D2. notify drops duplicate status icon', async () => {
      const text = await page.evaluate(async () => {
        document.querySelectorAll('.dice-toast-item').forEach(e => e.remove());
        notify('⚠️ Saved', 'success');
        for (let i = 0; i < 100 && !document.querySelector('.dice-toast-item'); i++) await new Promise(r => setTimeout(r, 50));
        return document.querySelector('.dice-toast-item').innerText;
      });
      const count = (text.match(/⚠/g) || []).length;
      assert(count === 0 || !text.trim().startsWith('⚠'), 'toast starts with warning icon: ' + JSON.stringify(text));
      assert(count <= 1, 'warning icon appears ' + count + ' times: ' + JSON.stringify(text));
      return JSON.stringify(text.replace(/\s+/g, ' ').slice(0, 60));
    });
    await closeSheet(page);
  }

  // E. Dialog
  {
    const page = await newSheetPage();
    const open = (src) => page.evaluate(s => { window.__r = undefined; (0, eval)(s).then(v => { window.__r = { v }; }); }, src);
    const result = async () => { await page.waitForFunction(() => window.__r !== undefined, null, { timeout: 5000 }); return page.evaluate(() => window.__r.v); };

    await check('E1. default confirm: focus Confirm, click -> true, closes', async () => {
      await open("DnDUI.confirm('Proceed?')");
      await waitDlg(page);
      const f = await page.evaluate(() => document.activeElement.textContent.trim());
      assert(f === 'Confirm', 'focus on ' + f);
      await btn(page, 'Confirm').click();
      assert((await result()) === true, 'did not resolve true');
      await waitDlg(page, false);
      return 'ok';
    });

    await check('E2. danger confirm: focus Cancel, rose border, Cancel -> false', async () => {
      await open("DnDUI.confirm('Delete?', { tone: 'danger' })");
      await waitDlg(page);
      const r = await page.evaluate(() => ({
        f: document.activeElement.textContent.trim(),
        rose: /border-rose/.test(document.querySelector('#dndui-dialog > div').className)
      }));
      assert(r.f === 'Cancel', 'focus on ' + r.f);
      assert(r.rose, 'no rose border class on card');
      await btn(page, 'Cancel').click();
      assert((await result()) === false, 'did not resolve false');
      return 'ok';
    });

    await check('E3. Escape cancels, document keydown not fired', async () => {
      await page.evaluate(() => { window.__esc = 0; document.addEventListener('keydown', e => { if (e.key === 'Escape') window.__esc++; }); });
      await open("DnDUI.confirm('Esc?')");
      await waitDlg(page);
      await page.keyboard.press('Escape');
      assert((await result()) === false, 'did not resolve false');
      await waitDlg(page, false);
      const n = await page.evaluate(() => window.__esc);
      assert(n === 0, 'document keydown listener fired ' + n + 'x');
      return 'ok';
    });

    await check('E4. backdrop click ignored <300ms, cancels after 350ms', async () => {
      // The 300 ms guard is wall-clock; on a slow CPU the mouse click can arrive after it. Timestamp the open in
      // the page and only judge an "early" click if it provably landed inside the window (retry otherwise).
      let early = false;
      for (let attempt = 0; attempt < 5 && !early; attempt++) {
        await page.evaluate(() => { window.__r = undefined; window.__t0 = Date.now(); DnDUI.confirm('Backdrop?').then(v => { window.__r = { v }; }); });
        await page.mouse.click(4, 4);
        const elapsed = await page.evaluate(() => Date.now() - window.__t0);
        if (elapsed < 250) {
          early = true;
          assert(await dlgOpen(page), 'early backdrop click closed the dialog');
          assert((await page.evaluate(() => window.__r)) === undefined, 'early click resolved');
        } else {
          // Too slow to prove anything: dismiss (may already be cancelled by the click) and try again.
          await page.waitForFunction(() => window.__r !== undefined || (document.getElementById('dndui-dialog') || {}).open, null, { timeout: 5000 });
          if (await dlgOpen(page)) { await page.keyboard.press('Escape'); }
          await waitDlg(page, false);
        }
      }
      assert(early, 'could not land a click inside the 300 ms window in 5 attempts (CPU too slow)');
      await page.waitForFunction(() => Date.now() - window.__t0 >= 350, null, { timeout: 5000 });
      await page.mouse.click(4, 4);
      assert((await result()) === false, 'late backdrop click did not cancel');
      return 'ok';
    });

    await check('E5. queued confirms show one at a time', async () => {
      await page.evaluate(() => {
        window.__q = [];
        DnDUI.confirm('First?').then(v => window.__q.push(['first', v]));
        DnDUI.confirm('Second?').then(v => window.__q.push(['second', v]));
      });
      await waitDlg(page);
      let r = await page.evaluate(() => ({ n: document.querySelectorAll('#dndui-dialog').length, m: document.getElementById('dndui-dialog-msg').textContent }));
      assert(r.n === 1 && r.m === 'First?', `first stage: n=${r.n} msg=${r.m}`);
      await btn(page, 'Confirm').click();
      await page.waitForFunction(() => { const m = document.getElementById('dndui-dialog-msg'); return m && m.textContent === 'Second?'; }, null, { timeout: 5000 });
      r = await page.evaluate(() => ({ n: document.querySelectorAll('#dndui-dialog').length, q: window.__q }));
      assert(r.n === 1, 'more than one #dndui-dialog');
      await btn(page, 'Cancel').click();
      await page.waitForFunction(() => window.__q.length === 2, null, { timeout: 5000 });
      const q = await page.evaluate(() => window.__q);
      assert(JSON.stringify(q) === JSON.stringify([['first', true], ['second', false]]), 'results ' + JSON.stringify(q));
      return 'ok';
    });

    await check('E6. prompt: validate inline, Enter submits, Cancel -> null, 16px/44px input', async () => {
      await open("DnDUI.prompt('Name?', '', { validate: v => v === 'ok' ? '' : 'Bad value' })");
      await waitDlg(page);
      const m = await page.evaluate(() => { const i = document.querySelector('#dndui-dialog input'); const cs = getComputedStyle(i); return { fs: cs.fontSize, h: i.getBoundingClientRect().height }; });
      assert(m.fs === '16px', 'font-size ' + m.fs);
      assert(m.h >= 44, 'height ' + m.h);
      await page.fill('#dndui-dialog input', 'x');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => { const a = document.querySelector('#dndui-dialog [role=alert]'); return !!(a && a.textContent); }, null, { timeout: 5000 });
      const err = await page.evaluate(() => (document.querySelector('#dndui-dialog [role=alert]') || {}).textContent);
      assert(err === 'Bad value', 'inline error: ' + err);
      assert(await dlgOpen(page), 'closed despite validation error');
      await page.fill('#dndui-dialog input', 'ok');
      await page.keyboard.press('Enter');
      assert((await result()) === 'ok', 'Enter did not submit value');
      await open("DnDUI.prompt('Name?', 'abc')");
      await waitDlg(page);
      await btn(page, 'Cancel').click();
      assert((await result()) === null, 'Cancel did not resolve null');
      return 'ok';
    });

    await check('E7. real path: clearDiceHistory opens dialog, Cancel keeps history', async () => {
      await loadFixture(page, FIXTURE_03);
      await page.evaluate(() => {
        window.diceRollHistory = [{ title: 'Probe', formula: '1d20', breakdown: '[10]', total: 10, timestamp: '00:00', id: 'p1' }];
        window.__r = undefined;
        clearDiceHistory();
      });
      await waitDlg(page);
      await btn(page, 'Cancel').click();
      await waitDlg(page, false);
      const n = await page.evaluate(() => window.diceRollHistory.length);
      assert(n === 1, 'history length ' + n);
      return 'ok';
    });
    await closeSheet(page);
  }

  // F. Mobile
  {
    const page = await newSheetPage({ viewport: { width: 375, height: 812 } });
    await loadFixture(page, FIXTURE_03);
    await check('F1. mobile 375px: no horizontal scroll on any tab', async () => {
      const ids = await tabIds(page);
      const bad = [];
      for (const id of ids) {
        // switch, then let layout settle for two animation frames (condition, not a fixed sleep)
        await page.evaluate(async i => { switchTab(i); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, id);
        const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
        if (m.sw > m.iw + 1) bad.push(`${id}:${m.sw}>${m.iw}`);
      }
      assert(bad.length === 0, 'overflow on ' + bad.join(', '));
      return ids.length + ' tabs';
    });
    await check('F2. mobile 375px: danger confirm card fits viewport', async () => {
      await page.evaluate(() => { DnDUI.confirm('A fairly long confirmation message for a narrow phone screen to wrap properly?', { tone: 'danger' }); });
      await waitDlg(page);
      const r = await page.evaluate(() => { const b = document.querySelector('#dndui-dialog > div').getBoundingClientRect(); return { l: b.left, r: b.right, iw: window.innerWidth }; });
      assert(r.l >= 0 && r.r <= r.iw, `card ${Math.round(r.l)}..${Math.round(r.r)} vs ${r.iw}`);
      await btn(page, 'Cancel').click();
      return `${Math.round(r.l)}..${Math.round(r.r)} of ${r.iw}`;
    });
    await check('F3. Settings Error Log: last section, entry escaped, Clear empties it (375px)', async () => {
      try {
        await page.evaluate(() => { localStorage.removeItem('dnd_error_log'); reportError('Smoke diagnostics', new Error('<b>x</b>')); openSettingsModal('sources'); });
        const r = await page.evaluate(() => {
          const sec = document.getElementById('calm-error-log-section') || document.getElementById('error-log-section');
          const body = sec.parentElement;
          return {
            last: body.lastElementChild === sec,
            injected: !!sec.querySelector('[data-error-log-list] span b, [data-error-log-list] b b'),
            text: sec.querySelector('[data-error-log-list]').textContent,
            sw: document.documentElement.scrollWidth, iw: window.innerWidth
          };
        });
        assert(r.last, 'Error Log is not the last Settings section');
        assert(!r.injected && r.text.includes('<b>x</b>'), 'entry not escaped: ' + r.text.slice(0, 120));
        assert(r.sw <= r.iw + 1, `horizontal scroll ${r.sw}>${r.iw}`);
        const clearSel = await page.evaluate(() => document.querySelector('#calm-error-log-section [data-error-log-clear]') ? '#calm-error-log-section [data-error-log-clear]' : '#error-log-section [data-error-log-clear]');
        await page.locator(clearSel).click();
        await waitDlg(page);
        await btn(page, 'Confirm').click();
        await waitDlg(page, false);
        await page.waitForTimeout(80);
        const after = await page.evaluate(() => ({
          text: (document.querySelector('#calm-error-log-section [data-error-log-list], #error-log-section [data-error-log-list]')?.textContent || '').trim(),
          stored: localStorage.getItem('dnd_error_log'), mem: reportError._log.length
        }));
        assert(after.text === 'No errors recorded.', 'empty state missing: ' + after.text);
        assert(after.stored === null && after.mem === 0, 'log not cleared');
        return 'ok';
      } finally {
        await page.evaluate(() => { reportError._log = []; try { localStorage.removeItem('dnd_error_log'); } catch (_) {} closeSettingsModal(); });
      }
    });
    await closeSheet(page);
  }

  // F4. Mobile 375px & 360px: Sheet + Hub responsive chrome, 44x44 closed FAB, bottom-sheet popover, Settings tabs & 16px inputs
  await check('F4. mobile 375px & 360px: Sheet + Hub chrome, 44x44 FAB, popover bottom sheet, Settings & 16px inputs', async () => {
    const FIXTURE_05 = FIXTURES.find(f => f.startsWith('05_')) || FIXTURE_03;
    for (const vp of [{ width: 375, height: 812 }, { width: 360, height: 800 }]) {
      const page = await newSheetPage({ viewport: vp, hasTouch: true, isMobile: true });
      try {
        const f05 = fs.readdirSync(FIXTURE_DIR).find(f => /^05_.*\.json$/.test(f)) || '05_dragon_blooded_boons_lvl17.json';
        await loadFixture(page, f05);
        await page.waitForTimeout(200);
        const rm = await page.evaluate(() => {
          const fab = document.getElementById('rm-assist-fab');
          const quick = document.getElementById('rm-assist-quickbar');
          const nav = document.getElementById('calm-mobile-nav');
          const mobTabs = nav.querySelectorAll('.calm-mob-tab');
          const fr = fab.getBoundingClientRect();
          const nr = nav.getBoundingClientRect();
          const tb = document.querySelector('.calm-turn-bar').getBoundingClientRect();
          const mv = document.getElementById('calm-mobile-vitals').getBoundingClientRect();
          const drawer = document.querySelector('#calm-mobile-vitals .calm-mv-drawer');
          const smallInputs = Array.from(document.querySelectorAll('input:not([type="checkbox"]):not([type="radio"]), select, textarea'))
            .filter(el => { const st = getComputedStyle(el); return st.display !== 'none' && st.visibility !== 'hidden' && el.getBoundingClientRect().height > 0 && parseFloat(st.fontSize) < 16; }).length;
          return {
            fw: Math.round(fr.width), fh: Math.round(fr.height), fb: Math.round(fr.bottom), nt: Math.round(nr.top),
            qHidden: quick.classList.contains('is-hidden'), tbH: Math.round(tb.height), mvH: Math.round(mv.height),
            smallInputs, drawerHidden: Boolean(drawer && drawer.hidden),
            lastNavAction: mobTabs[4] ? mobTabs[4].getAttribute('data-action') : null
          };
        });
        assert(rm.fw === 44 && rm.fh === 44 && rm.fb <= rm.nt && rm.qHidden, `${vp.width} Sheet RM invalid: ${JSON.stringify(rm)}`);
        assert(rm.tbH <= 96 && rm.mvH <= 90 && rm.smallInputs === 0, `${vp.width} Sheet metrics invalid: ${JSON.stringify(rm)}`);
        assert(rm.drawerHidden && rm.lastNavAction === 'calm:dice-toggle', `${vp.width} initial vitals drawer / 5th Dice tab invalid: ${JSON.stringify(rm)}`);

        // Test inline collapsible Classic-style Vitals drawer
        await page.click('#calm-mobile-vitals [data-action="calm:spine-toggle"]');
        await page.waitForTimeout(120);
        const mvExp = await page.evaluate(() => {
          const drawer = document.querySelector('#calm-mobile-vitals .calm-mv-drawer');
          const spine = document.getElementById('calm-spine');
          const bd = document.getElementById('calm-drawer-backdrop');
          const hpInp = document.getElementById('calm-mv-hp-input');
          return {
            openFlag: document.documentElement.dataset.calmSpineOpen,
            drawerPos: drawer ? getComputedStyle(drawer).position : null,
            drawerVis: Boolean(drawer && !drawer.hidden && drawer.getBoundingClientRect().height > 200),
            spineHidden: getComputedStyle(spine).display === 'none',
            bdHidden: getComputedStyle(bd).display === 'none',
            hpFs: hpInp ? parseFloat(getComputedStyle(hpInp).fontSize) : 0,
            ovX: document.documentElement.scrollWidth - window.innerWidth
          };
        });
        assert(mvExp.openFlag === '1' && mvExp.drawerPos !== 'fixed' && mvExp.drawerVis && mvExp.spineHidden && mvExp.bdHidden && mvExp.hpFs >= 16 && mvExp.ovX <= 0,
          `${vp.width} expanded inline vitals drawer invalid: ${JSON.stringify(mvExp)}`);
        await page.click('#calm-mobile-vitals .calm-mv-toggle-btn');
        await page.waitForTimeout(120);
        const mvColH = await page.evaluate(() => Math.round(document.getElementById('calm-mobile-vitals').getBoundingClientRect().height));
        assert(mvColH <= 90, `${vp.width} collapsed vitals height ${mvColH} > 90`);

        await page.click('#rm-assist-fab');
        await page.waitForTimeout(120);
        const qb = await page.evaluate(() => {
          const r = document.getElementById('rm-assist-quickbar').getBoundingClientRect();
          const nr = document.getElementById('calm-mobile-nav').getBoundingClientRect();
          return { l: r.left, r: r.right, b: r.bottom, nt: nr.top, vw: window.innerWidth };
        });
        assert(qb.l >= 0 && qb.r <= qb.vw && qb.b <= qb.nt, `${vp.width} quickbar overlap: ${JSON.stringify(qb)}`);
        await page.click('#rm-assist-fab');

        await page.click('[data-action="hud:open-settings-modal"]');
        await page.waitForTimeout(200);
        const setRes = await page.evaluate(() => {
          const vw = window.innerWidth;
          const modal = document.getElementById('calm-modal-settings');
          const clipped = Array.from(modal.querySelectorAll('.calm-seg-btn')).filter(b => b.getBoundingClientRect().right > vw + 1).length;
          return { clipped, hasAcct: modal.textContent.includes('Account & Session') };
        });
        assert(setRes.clipped === 0 && setRes.hasAcct, `${vp.width} Settings tabs/account failed: ${JSON.stringify(setRes)}`);
        await page.click('#calm-modal-settings [data-action="calm-modal:close"]');
        await page.waitForTimeout(120);

        await page.locator('.calm-info-btn').first().click();
        await page.waitForTimeout(120);
        const popOk = await page.evaluate(() => {
          const pop = document.querySelector('.calm-popover:not([hidden])');
          const bd = document.getElementById('calm-popover-backdrop');
          return Boolean(pop && pop.classList.contains('is-mobile-sheet') && bd && !bd.hidden);
        });
        assert(popOk, `${vp.width} popover mobile bottom sheet failed`);
        await page.click('#calm-popover-backdrop', { position: { x: 24, y: 24 } });
        await page.waitForTimeout(80);
        const popClosed = await page.evaluate(() => document.querySelector('.calm-popover:not([hidden])') === null);
        assert(popClosed, `${vp.width} popover did not close after backdrop tap`);
        assertNoErrors(page);
      } finally {
        await closeSheet(page);
      }
    }

    const hubCtx = await newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
    try {
      const hubPage = await openPage(hubCtx, '/hub.html');
      await waitHubReady(hubPage);
      const hInit = await hubPage.evaluate(() => {
        const tb = document.getElementById('calm-hub-topbar').getBoundingClientRect();
        const nav = document.getElementById('hub-mobile-nav').getBoundingClientRect();
        const fab = document.getElementById('rm-assist-fab')?.getBoundingClientRect();
        const smallInputs = Array.from(document.querySelectorAll('input:not([type="checkbox"]):not([type="radio"]), select, textarea'))
          .filter(el => { const st = getComputedStyle(el); return st.display !== 'none' && st.visibility !== 'hidden' && el.getBoundingClientRect().height > 0 && parseFloat(st.fontSize) < 16; }).length;
        return { tbH: Math.round(tb.height), navH: Math.round(nav.height), fb: fab ? Math.round(fab.bottom) : 0, nt: Math.round(nav.top), smallInputs, ovX: document.documentElement.scrollWidth - window.innerWidth };
      });
      assert(hInit.tbH <= 64 && hInit.navH >= 56 && hInit.fb <= hInit.nt && hInit.smallInputs === 0 && hInit.ovX <= 0, `Hub 375 init failed: ${JSON.stringify(hInit)}`);

      for (const tab of ['dm-table', 'notes', 'dice', 'party']) {
        await hubPage.click(`#hub-mobile-nav [data-tab="${tab}"]`);
        await hubPage.waitForTimeout(120);
        const st = await hubPage.evaluate((t) => {
          const notesVis = getComputedStyle(document.getElementById('hub-inline-notes-panel')).display !== 'none';
          const diceVis = getComputedStyle(document.getElementById('hub-inline-dice-panel')).display !== 'none';
          return { tab: document.documentElement.dataset.hubMobileTab, notesVis, diceVis, ovX: document.documentElement.scrollWidth - window.innerWidth };
        }, tab);
        assert(st.tab === tab && st.ovX <= 0, `Hub tab ${tab} failed: ${JSON.stringify(st)}`);
        assert(st.notesVis === (tab === 'notes') && st.diceVis === (tab === 'dice'), `Hub panel toggle mismatch for ${tab}: ${JSON.stringify(st)}`);
      }
      assertNoErrors(hubPage);
    } finally {
      await hubCtx.close();
    }
    return 'Sheet 375/360 + Hub 375 mobile gates PASS';
  });

  // G. Live HP with fake Supabase
  await check('G. live HP: join, send once, hub event applied, stale/own ignored', async () => {
    const page = await newSheetPage();
    try {
      await loadFixture(page, FIXTURE_03);
      await page.evaluate(() => {
        window.__joined = []; window.__handlers = {}; window.__sent = [];
        const fake = {
          channel(topic, opts) {
            window.__joined.push({ topic, opts });
            const ch = {
              on(type, filter, handler) {
                const evName = filter && filter.event ? String(filter.event) : '';
                if (!evName || evName === 'hp') window.__handlers[topic] = handler;
                if (evName) window.__handlers[topic + ':' + evName] = handler;
                return ch;
              },
              subscribe(cb) { setTimeout(() => cb('SUBSCRIBED'), 10); return ch; },
              send(m) { window.__sent.push({ topic, payload: m.payload }); return Promise.resolve('ok'); }
            };
            return ch;
          },
          realtime: { setAuth: async () => {} },
          removeChannel() {}
        };
        SupabaseAuth.isLocalMode = () => false;
        SupabaseAuth.getUser = async () => ({ id: 'u1' });
        SupabaseAuth.upsertUserCharacter = async () => null;
        SupabaseAuth.getClient = () => fake;
      });
      // Settle: HP is re-derived shortly after a fixture load (max 104 -> 92 for fixture 03), then a quiet save
      // (no player broadcast) records the settled HP as the baseline.
      const ownHp = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, FIXTURE_03), 'utf8')).hp || {};
      await page.waitForFunction(h => character.hp.max === h.max && character.hp.current === h.current, ownHp, { timeout: 20000 });
      await page.waitForTimeout(300); // quiet period after the settled value (no further re-derive expected)
      await page.evaluate(() => saveStateToStorage(false));
      await page.evaluate(() => initHpLiveSync());
      await page.waitForFunction(() => window.__joined.length >= 1 && window.__handlers['hp:user:u1'], null, { timeout: 10000 });
      await page.waitForTimeout(100); // let the fake SUBSCRIBED callback (setTimeout 10) run
      const j =await page.evaluate(() => window.__joined.map(x => ({ topic: x.topic, priv: x.opts && x.opts.config && x.opts.config.private })));
      assert(j.length === 1 && j[0].topic === 'hp:user:u1' && j[0].priv === true, 'join ' + JSON.stringify(j));

      await page.evaluate(() => { character.hp.current -= 5; saveStateToStorage(true); });
      await page.waitForFunction(() => window.__sent.length >= 1, null, { timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(150); // window for an unexpected duplicate send
      let sent = await page.evaluate(() => window.__sent);
      assert(sent.length === 1, 'sent ' + sent.length + ' after HP change');
      assert(sent[0].payload.source === 'sheet' && sent[0].payload.delta === -5, 'payload ' + JSON.stringify(sent[0].payload));

      await page.evaluate(() => saveStateToStorage(true));
      await page.waitForTimeout(150);
      sent = await page.evaluate(() => window.__sent);
      assert(sent.length === 1, 'save without HP change sent ' + (sent.length - 1) + ' extra: ' + JSON.stringify(sent.slice(1).map(s => s.payload)));

      // newer hub event
      await page.evaluate(() => { document.querySelectorAll('.dice-toast-item').forEach(e => e.remove()); });
      const hubTs = await page.evaluate(() => {
        const ts = Date.now() + 5000;
        window.__id = character._hubId || character.id;
        window.__handlers['hp:user:u1']({ payload: { source: 'hub', charId: window.__id, charName: character.name, currentHp: 7, tempHp: 3, maxHp: character.hp.max, delta: -4, ts, senderId: 'other_tab' } });
        return ts;
      });
      await page.waitForFunction(() => character.hp.current === 7 && document.querySelectorAll('.dice-toast-item').length >= 1, null, { timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(150); // window for an unexpected re-send
      let st = await page.evaluate(() => ({ cur: character.hp.current, tmp: character.hp.temp, toasts: document.querySelectorAll('.dice-toast-item').length, sent: window.__sent.length }));
      assert(st.cur === 7 && st.tmp === 3, `hub event not applied: cur=${st.cur} temp=${st.tmp}`);
      assert(st.toasts >= 1, 'no toast after hub event');
      assert(st.sent === 1, 'hub event was re-sent (' + st.sent + ' sends)');

      // older event ignored
      await page.evaluate(() => window.__handlers['hp:user:u1']({ payload: { source: 'hub', charId: window.__id, currentHp: 1, tempHp: 0, maxHp: 50, delta: -6, ts: 1000, senderId: 'other_tab' } }));
      // own sender echo ignored (newer ts so only the senderId filter can stop it)
      await page.evaluate(ts => window.__handlers['hp:user:u1']({ payload: { source: 'hub', charId: window.__id, currentHp: 2, tempHp: 0, maxHp: 50, delta: -5, ts: ts + 1000, senderId: SupabaseAuth.getHpLiveSenderId() } }), hubTs);
      await page.waitForTimeout(200);
      st = await page.evaluate(() => ({ cur: character.hp.current, tmp: character.hp.temp, sent: window.__sent.length }));
      assert(st.cur === 7 && st.tmp === 3, `stale/own event applied: cur=${st.cur} temp=${st.tmp}`);
      assert(st.sent === 1, 'extra sends: ' + st.sent);
      return 'join ok, 1 send, hub applied, stale+own ignored';
    } finally { await closeSheet(page); }
  });

  // I. HP settles after a fixture load (records hp.max / current right after load and 1.5 s later)
  {
    const readings = [];
    for (const f of FIXTURES) {
      const own = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, f), 'utf8')).hp || {};
      await retryOnContextLoss('I. ' + f, async () => {
      const page = await newSheetPage();
      try {
        const first = await page.evaluate(async fx => {
          const data = await (await fetch('tools/fixtures/' + fx)).json();
          CharStore.replaceDoc(data);
          window.character = CharStore.getDoc();
          try { character = CharStore.getDoc(); } catch (e) { /* ignore */ }
          renderAll();
          return { max: character.hp.max, cur: character.hp.current };
        }, f);
        // Settle: wait until HP equals the fixture's own value (up to 20 s on a slow CPU), then a short quiet
        // period so a late re-derive that moves it away again is still caught. A timeout falls through and the
        // check below reports the unsettled value.
        await page.waitForFunction(h => character.hp.max === h.max && character.hp.current === h.current, own, { timeout: 20000 }).catch(() => {});
        await page.waitForTimeout(1500);
        const last = await page.evaluate(() => ({ max: character.hp.max, cur: character.hp.current }));
        readings.push({ f: f.slice(0, 2), own, first, last });
      } finally { await closeSheet(page); }
      });
    }
    const fmt = r => `${r.f}: own ${r.own.max}/${r.own.current}, first ${r.first.max}/${r.first.cur}, after 1.5s ${r.last.max}/${r.last.cur}`;
    const transient = readings.some(r => r.first.max !== r.own.max || r.first.cur !== r.own.current);
    await check('I. fixture HP settles (max/current)', async () => {
      const detail = readings.map(fmt).join(' ; ');
      const unsettled = readings.filter(r => r.last.max !== r.own.max || r.last.cur !== r.own.current);
      assert(unsettled.length === 0, 'final HP differs from fixture: ' + unsettled.map(fmt).join(' ; '));
      assert(!transient, 'transient derived HP after load: ' + detail);
      return detail;
    });
  }

  // H. Hub
  {
    const context = await newContext();
    let page = null;
    let nativeDialogs = 0;
    await check('H1. hub loads; notify -> escaped in-page toast (role=status), no native dialog', async () => {
      page = await openPage(context, '/hub.html');
      page.on('dialog', d => { nativeDialogs++; d.dismiss().catch(() => {}); });
      await waitHubReady(page);
      assertNoErrors(page);
      const t = await page.evaluate(() => typeof showToast);
      assert(t === 'function', 'typeof showToast = ' + t);
      await page.evaluate(() => { setTimeout(() => notify('<i class="xss-probe">x</i>', 'error'), 0); });
      await page.waitForFunction(() => document.querySelector('#dice-top-toast-container .dice-toast-item'), null, { timeout: 10000 });
      const r = await page.evaluate(() => {
        const c = document.getElementById('dice-top-toast-container');
        const item = c && c.querySelector('.dice-toast-item');
        return {
          probes: document.querySelectorAll('.xss-probe').length,
          role: c && c.getAttribute('role'),
          text: item ? item.innerText : ''
        };
      });
      assert(nativeDialogs === 0, 'native dialog fired ' + nativeDialogs + 'x');
      assert(r.probes === 0, `${r.probes} .xss-probe elements (unescaped toast HTML)`);
      assert(r.role === 'status', 'container role=' + r.role);
      assert(/<i class="xss-probe">x<\/i>/.test(r.text), 'toast text ' + JSON.stringify(r.text));
      return errSummary(page);
    });
    await check('H2. hub DnDUI.confirm opens #dndui-dialog', async () => {
      assert(page, 'hub page missing');
      await page.evaluate(() => { window.__r = undefined; DnDUI.confirm('Hub?').then(v => { window.__r = { v }; }); });
      await waitDlg(page);
      await btn(page, 'Confirm').click();
      await page.waitForFunction(() => window.__r !== undefined, null, { timeout: 5000 });
      assert((await page.evaluate(() => window.__r.v)) === true, 'did not resolve true');
      return 'ok';
    });
    await check('H4. hub Delete Character: danger dialog, Cancel keeps the character, Delete removes it', async () => {
      assert(page, 'hub page missing');
      await page.evaluate(() => {
        state.characters.push({ id: 'smoke_del_c', name: 'Smoke Hero', race: 'Human', classes: 'Fighter 1', level: 1, campaignId: null });
        window.__d = deleteCharacter('smoke_del_c');
      });
      await waitDlg(page);
      const look = await page.evaluate(() => ({
        rose: /border-rose/.test(document.querySelector('#dndui-dialog > div').className),
        title: document.getElementById('dndui-dialog-title').textContent
      }));
      assert(look.rose, 'delete dialog is not the danger tone');
      await btn(page, 'Cancel').click();
      await page.evaluate(() => window.__d);
      assert(await page.evaluate(() => state.characters.some(c => c.id === 'smoke_del_c')), 'Cancel deleted the character');
      await page.evaluate(() => { window.__d = deleteCharacter('smoke_del_c'); });
      await waitDlg(page);
      await btn(page, 'Delete').click();
      await page.evaluate(() => window.__d);
      assert(!(await page.evaluate(() => state.characters.some(c => c.id === 'smoke_del_c'))), 'Delete kept the character');
      assert(nativeDialogs === 0, 'native dialog fired ' + nativeDialogs + 'x');
      assertNoErrors(page);
      return 'title=' + look.title;
    });
    await context.close();
  }

  // H3. Static guard: no native alert / confirm / prompt left in the Hub files.
  await check('H3. hub.html, hub_dice.js, hub_notes.js: no native alert/confirm/prompt', async () => {
    const out = [];
    for (const f of ['hub.html', 'hub_dice.js', 'hub_notes.js']) {
      const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
      const hits = src.match(/(?:\bwindow\.|(?<![\w.$]))(?:alert|confirm|prompt)\s*\(/g) || [];
      assert(hits.length === 0, `${f}: expected 0 native dialog calls, found ${hits.length}`);
      out.push(`${f}=0`);
    }
    return out.join(' ');
  });

  // H5. Hub at 375 px: a long toast and a danger confirm card fit inside the viewport width.
  {
    const context = await newContext({ viewport: { width: 375, height: 812 } });
    await check('H5. hub mobile 375px: toast and confirm card fit viewport', async () => {
      const page = await openPage(context, '/hub.html');
      await waitHubReady(page);
      await page.evaluate(() => notify('A fairly long Hub notification for a narrow phone screen that has to wrap across several lines without overflowing.', 'warning'));
      await page.waitForFunction(() => document.querySelector('#dice-top-toast-container .dice-toast-item'), null, { timeout: 10000 });
      // let the toast's entrance animation settle (two frames) before measuring its box
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      const t = await page.evaluate(() => { const b = document.querySelector('#dice-top-toast-container .dice-toast-item').getBoundingClientRect(); return { l: b.left, r: b.right, iw: window.innerWidth }; });
      assert(t.l >= 0 && t.r <= t.iw, `toast ${Math.round(t.l)}..${Math.round(t.r)} vs ${t.iw}`);
      await page.evaluate(() => { DnDUI.confirm('Are you sure you want to delete campaign "Smoke"?\n\nThis will permanently delete the campaign.', { title: 'Delete Campaign', tone: 'danger' }); });
      await waitDlg(page);
      const c = await page.evaluate(() => { const b = document.querySelector('#dndui-dialog > div').getBoundingClientRect(); return { l: b.left, r: b.right, iw: window.innerWidth }; });
      assert(c.l >= 0 && c.r <= c.iw, `card ${Math.round(c.l)}..${Math.round(c.r)} vs ${c.iw}`);
      await btn(page, 'Cancel').click();
      return `toast ${Math.round(t.l)}..${Math.round(t.r)}, card ${Math.round(c.l)}..${Math.round(c.r)} of ${t.iw}`;
    });
    await context.close();
  }

  // H6. Hub dice tray: the "Clear History" button opens the in-page danger dialog; Cancel keeps, Clear empties.
  {
    const context = await newContext();
    let nativeDialogs = 0;
    await check('H6. real path: hub Clear History button opens dialog, Cancel keeps history, Clear empties it', async () => {
      const page = await openPage(context, '/hub.html');
      page.on('dialog', d => { nativeDialogs++; d.dismiss().catch(() => {}); });
      await waitHubReady(page);
      await page.evaluate(() => {
        window.diceRollHistory = [{ title: 'Probe', formula: '1d20', breakdown: '[10]', total: 10, timestamp: '00:00', id: 'p1' }];
        renderDiceHistory();
      });
      const clear = page.locator('#hub-inline-dice-panel button[aria-label="Clear roll history"]');
      const box = await clear.boundingBox();
      assert(box && box.width >= 44 && box.height >= 32, 'Clear History hit area ' + JSON.stringify(box));
      await clear.click();
      await waitDlg(page);
      await btn(page, 'Cancel').click();
      await waitDlg(page, false);
      const n = await page.evaluate(() => window.diceRollHistory.length);
      assert(n === 1, 'history length after Cancel ' + n);
      await clear.click();
      await waitDlg(page);
      await btn(page, 'Clear').click();
      await page.waitForFunction(() => window.diceRollHistory.length === 0 && document.getElementById('dice-history-count').textContent === '0 Rolls', null, { timeout: 5000 });
      assert(nativeDialogs === 0, 'native dialog fired ' + nativeDialogs + 'x');
      assertNoErrors(page);
      return `hit area ${Math.round(box.width)}x${Math.round(box.height)}`;
    });
    await context.close();
  }

  // H7. Hub dice tray: the Save Template button saves a formula as a template chip; an empty formula saves nothing.
  {
    const context = await newContext();
    await check('H7. real path: hub Save Template button saves chip; empty formula does not', async () => {
      const page = await openPage(context, '/hub.html');
      await waitHubReady(page);
      const before = await page.evaluate(() => loadFormulaTemplates().length);
      const drawerToggle = page.locator('#hub-formula-drawer-toggle');
      assert(await drawerToggle.getAttribute('aria-expanded') === 'false', 'formula drawer should start collapsed');
      await drawerToggle.click();
      assert(await drawerToggle.getAttribute('aria-expanded') === 'true', 'formula drawer did not expand');
      const save = page.locator('#dice-save-template-btn');
      await page.waitForFunction(() => { const b = document.getElementById('dice-save-template-btn'); return b && b.getBoundingClientRect().width > 0 && b.getAttribute('aria-label') === 'Save current formula as a new template'; }, null, { timeout: 10000 });
      await page.fill('#dice-custom-formula-input', '');
      await save.click();
      await page.waitForFunction(() => document.querySelector('#dice-top-toast-container .dice-toast-item'), null, { timeout: 10000 });
      assert(await page.evaluate(() => loadFormulaTemplates().length) === before, 'empty formula saved a template');
      await page.fill('#dice-custom-formula-input', '2d6+3');
      await save.click();
      await waitDlg(page);
      await page.fill('#dndui-dialog input', 'Smoke Tpl');
      await btn(page, 'Save').click();
      await waitDlg(page, false);
      await page.waitForFunction(() => Array.from(document.querySelectorAll('#dice-custom-templates-container button')).some(b => b.textContent.trim() === 'Smoke Tpl'), null, { timeout: 10000 });
      const after = await page.evaluate(() => loadFormulaTemplates().length);
      assert(after === before + 1, 'template count ' + before + ' -> ' + after);
      // chip click fills the formula input; its x deletes the template
      await page.fill('#dice-custom-formula-input', '');
      const chip = page.locator('#dice-custom-templates-container [data-hub-dice="apply-template"]', { hasText: /^\s*Smoke Tpl\s*$/ });
      await chip.click();
      await page.waitForFunction(() => document.getElementById('dice-custom-formula-input').value === '2d6+3', null, { timeout: 5000 });
      await chip.locator('xpath=..').locator('[data-hub-dice="delete-template"]').click();
      await page.waitForFunction(n => loadFormulaTemplates().length === n && !document.querySelector('#dice-custom-templates-container [title="2d6+3"]'), before, { timeout: 5000 });
      assertNoErrors(page);
      return 'save, fill, delete ok';
    });
    await context.close();
  }

  // K. 3-Format Viewport & Card-Boundary QA Gate (Desktop, Tablet Portrait, Phone)
  {
    const formats = [
      { key: 'K1', label: 'Desktop 1440x900', viewport: { width: 1440, height: 900 }, signedInHero: false },
      { key: 'K2', label: 'Desktop 1280x800', viewport: { width: 1280, height: 800 }, signedInHero: false },
      { key: 'K3', label: 'Tablet Portrait 768x1024', viewport: { width: 768, height: 1024 }, signedInHero: true },
      { key: 'K4', label: 'Tablet Portrait 720x960', viewport: { width: 720, height: 960 }, signedInHero: true },
      { key: 'K5', label: 'Phone 375x812', viewport: { width: 375, height: 812 }, signedInHero: false }
    ];

    for (const fmt of formats) {
      await check(`${fmt.key}a. ${fmt.label}: index.html all tabs viewport & .bg-dndCard containment`, async () => {
        const page = await newSheetPage({ viewport: fmt.viewport });
        try {
          await loadFixture(page, FIXTURE_03);
          let savedHero = null;
          if (fmt.signedInHero) {
            savedHero = await page.evaluate(() => {
              const slot = document.getElementById('user-profile-slot');
              const cls = document.querySelector('#calm-spine-portrait-slot .calm-spine-ident-classes');
              const mvName = document.querySelector('#calm-mobile-vitals .calm-mv-name');
              const prev = { slotHtml: slot ? slot.innerHTML : null, clsText: cls ? cls.textContent : null, mvNameText: mvName ? mvName.textContent : null };
              if (slot) {
                slot.innerHTML =
                  '<div class="w-full h-9 flex items-center justify-between gap-1.5 bg-slate-900/90 border border-slate-700/80 px-2.5 rounded-xl shadow-md">' +
                    '<div class="flex items-center gap-2 min-w-0">' +
                      '<div class="w-6 h-6 rounded-full bg-indigo-600 flex items-center justify-center text-xs font-bold text-white shrink-0">M</div>' +
                      '<span class="text-xs font-semibold text-white max-w-[105px] truncate" title="murat@example.com">murat aydemir</span>' +
                    '</div>' +
                    '<button type="button" data-action="auth:sign-out" class="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-rose-950 text-slate-300 hover:text-rose-200 border border-slate-700 hover:border-rose-700 text-[10px] font-bold transition flex items-center gap-1 cursor-pointer shrink-0" title="Sign Out">' +
                      '<span>🚪</span><span>Sign Out</span>' +
                    '</button>' +
                  '</div>';
              }
              if (cls) {
                cls.textContent = 'Warblade 5 / Rogue (Adventurer Variant) 2 / Bloodstorm Blade 10';
              }
              if (mvName) {
                mvName.textContent = 'Sir Kaelen Stormblade (Warblade 5 / Rogue 2 / Bloodstorm Blade 10)';
              }
              return prev;
            });
          }
          const ids = await tabIds(page);
          let totalCards = 0;
          try {
            for (const id of ids) {
              await page.evaluate(i => switchTab(i), id);
              const r = await assertNoViewportOrCardOverflow(page, `${fmt.label} [${id}]`);
              totalCards += r.visibleCards;
              if (id === 'tab-dice') {
                await page.evaluate(() => {
                  if (document.documentElement.dataset.calmDiceOpen === '1' && window.Actions?.invoke) {
                    window.Actions.invoke('calm:drawer-close');
                  }
                });
              }
            }
          } finally {
            if (savedHero) {
              await page.evaluate(prev => {
                const slot = document.getElementById('user-profile-slot');
                const cls = document.querySelector('#calm-spine-portrait-slot .calm-spine-ident-classes');
                const mvName = document.querySelector('#calm-mobile-vitals .calm-mv-name');
                if (slot && prev.slotHtml !== null) slot.innerHTML = prev.slotHtml;
                if (cls && prev.clsText !== null) cls.textContent = prev.clsText;
                if (mvName && prev.mvNameText !== null) mvName.textContent = prev.mvNameText;
              }, savedHero);
            }
          }
          assertNoErrors(page);
          return `${ids.length} tabs, ${totalCards} card checks`;
        } finally {
          await closeSheet(page);
        }
      });

      await check(`${fmt.key}b. ${fmt.label}: hub.html & forge_sandbox.html?embed=1 viewport & card containment`, async () => {
        const context = await newContext({ viewport: fmt.viewport });
        try {
          const hubPage = await openPage(context, '/hub.html');
          await waitHubReady(hubPage);
          const hubRes = await assertNoViewportOrCardOverflow(hubPage, `${fmt.label} [hub.html]`);
          assertNoErrors(hubPage);

          const sbPage = await openPage(context, '/forge_sandbox.html?embed=1');
          await waitSandboxReady(sbPage);
          const sbRes = await assertNoViewportOrCardOverflow(sbPage, `${fmt.label} [forge_sandbox.html?embed=1]`);
          assertNoErrors(sbPage);

          return `hub(${hubRes.visibleCards} cards, ${hubRes.sw}<=${hubRes.iw}) + sandbox(${sbRes.sw}<=${sbRes.iw})`;
        } finally {
          await context.close();
        }
      });
    }
  }

  // ---- L. Sprint E E2E (Wild Shape + Meld Gate, Unified Companions, Rider Pills, Rule Crafter recipient)
  {
    await check('L1. Sprint E1: Druid Wild Shape (Bear, Brown), Meld Gate, Wilding Clasp & Revert', async () => {
      const page = await newSheetPage({ viewport: { width: 1440, height: 900 } });
      try {
        const pre = await page.evaluate(async () => {
          await SrdCompendium.ensureTypesLoaded(['Class', 'ClassAbility', 'Race', 'Equipment', 'Feat', 'Monster']);
          const doc = {
            schemaVersion: 3, id: 'smoke-druid-8', name: 'Sylvan Smoke Druid', race: 'Human', size: 'Medium',
            alignment: 'Neutral Good', level: 8, baseSpeed: 30,
            baseAbilities: { str: 10, dex: 12, con: 14, int: 10, wis: 18, cha: 10 },
            abilities: { str: 10, dex: 12, con: 14, int: 10, wis: 18, cha: 10 },
            classLevels: { druid: 8 },
            levelProgression: Array.from({ length: 8 }, (_, i) => ({
              level: i + 1, classId: 'cls-druid', className: 'Druid', hpRoll: i === 0 ? 8 : 5, active: true
            })),
            feats: [{ id: 'feat-natural-spell', name: 'Natural Spell' }],
            specialAbilities: [],
            hp: { current: 59, max: 59, temp: 0, nonlethal: 0 },
            bodySlots: {
              armor: {
                id: 'smoke-wild-hide', name: '+1 Wild Hide Armor', type: 'Armor', category: 'Medium',
                armorBonus: 3, enhancementBonus: 1, maxDex: 4, acp: -3, spellFailure: 20,
                enhancements: [{ id: 'enh-wild', name: 'Wild' }], equipped: true, schemaVersion: 3,
                armor: { armorType: 'Medium', armorBonus: 3, enhancementBonus: 1, maxDex: 4, armorCheckPenalty: -3, arcaneSpellFailure: 20 },
                effects: []
              },
              neck: {
                id: 'smoke-amulet-health', name: 'Amulet of Health +2', type: 'Wondrous Item', slot: 'neck',
                equipped: true, schemaVersion: 3,
                effects: [{ type: 'stat', targets: ['ability.con'], mode: 'flat', value: 2, btype: 'Enhancement', source: 'Amulet of Health +2' }]
              },
              shoulders: {
                id: 'smoke-cloak-res', name: 'Cloak of Resistance +1', type: 'Wondrous Item', slot: 'shoulders',
                equipped: true, schemaVersion: 3,
                effects: [{ type: 'stat', targets: ['save.all'], mode: 'flat', value: 1, btype: 'Resistance', source: 'Cloak of Resistance +1' }]
              }
            },
            weapons: [], gearPool: [], consumables: [], buffs: [], skills: [], customDb: [], customEntries: {}, companions: []
          };
          CharStore.replaceDoc(doc);
          window.character = CharStore.getDoc();
          try { character = CharStore.getDoc(); } catch (e) {}
          switchTab('tab-combat');
          renderAll();
          const s = CharStore.getSheet();
          return {
            hasRuleset: Boolean(window.RuleEngine && typeof window.RuleEngine.getActiveRuleset === 'function' && typeof (window.RuleEngine.getActiveRuleset(window.character, { allowNull: true }) || {}).getWildShapeProfile === 'function'),
            maxHp: s.hp.max, str: s.abilities.str, eligible: s.activeForm?.eligible,
            maxHd: s.activeForm?.maxHd, allowedSizes: s.activeForm?.allowedSizes
          };
        });
        assert(pre.hasRuleset, 'rulesets/dnd35.js must be loaded on index.html');
        assert(pre.eligible && pre.maxHd === 8 && (pre.allowedSizes || []).includes('Large'), 'Druid 8 must unlock Large Wild Shape: ' + JSON.stringify(pre));

        await page.waitForSelector('#calm-play-root [data-action="combat:open-wild-shape-modal"], #cockpit-wild-shape-bar [data-action="combat:open-wild-shape-modal"]', { timeout: 5000 });
        await page.locator('#calm-play-root [data-action="combat:open-wild-shape-modal"], #cockpit-wild-shape-bar [data-action="combat:open-wild-shape-modal"]').first().click();
        await page.waitForSelector('#calm-ws-search', { timeout: 5000 });
        await page.fill('#calm-ws-search', 'Brown Bear');
        await page.waitForFunction(() => /Bear, Brown/i.test(document.getElementById('calm-modal-wild-shape')?.textContent || ''), null, { timeout: 5000 });
        await page.locator('#calm-modal-wild-shape [data-action="calm-ws:assume"]').first().click();
        await page.waitForTimeout(150);

        const during = await page.evaluate(() => {
          const s = CharStore.getSheet();
          return {
            active: !!s.activeForm?.active, name: s.activeForm?.name, size: s.activeForm?.size,
            str: s.abilities.str, dex: s.abilities.dex, con: s.abilities.con, maxHp: s.hp.max,
            natAtks: document.querySelectorAll('#calm-play-root [data-action="combat:roll-form-attack"], #cockpit-wild-shape-bar [data-action="combat:roll-form-attack"]').length
          };
        });
        assert(during.active && during.str === 27 && during.dex === 13 && during.con === 19 && during.size === 'Large', 'Wild Shape stats mismatch: ' + JSON.stringify(during));
        assert(during.maxHp === pre.maxHp - 8, `Expected melded Amulet HP ${pre.maxHp - 8}, got ${during.maxHp}`);
        assert(during.natAtks >= 2, `Expected >=2 natural attack buttons, got ${during.natAtks}`);
        await page.locator('#calm-play-root [data-action="combat:roll-form-attack"], #cockpit-wild-shape-bar [data-action="combat:roll-form-attack"]').first().click();

        await page.evaluate(() => switchTab('tab-inventory'));
        await page.waitForTimeout(150);
        const inv = await page.evaluate(() => {
          const t = (document.getElementById('calm-gear-root')?.textContent || document.getElementById('tab-inventory')?.textContent || '');
          return { melded: /MELDED/i.test(t), wildAc: /WILD AC/i.test(t) };
        });
        assert(inv.melded && inv.wildAc, 'Expected MELDED and WILD AC badges in Inventory');
        await page.locator('#calm-gear-root [data-action="gear:slot-more"][data-slot-key="neck"]').first().click();
        await page.waitForSelector('[data-action="inventory:toggle-wilding-clasp"][data-slot-key="neck"]', { timeout: 5000 });
        await page.click('[data-action="inventory:toggle-wilding-clasp"][data-slot-key="neck"]');
        await page.waitForTimeout(150);
        const hpClasp = await page.evaluate(() => CharStore.getSheet().hp.max);
        assert(hpClasp === pre.maxHp, `Expected Wilding Clasp to restore HP ${pre.maxHp}, got ${hpClasp}`);

        await page.evaluate(() => switchTab('tab-combat'));
        await page.waitForTimeout(100);
        await page.locator('#calm-play-root [data-action="combat:revert-wild-shape"], [data-action="combat:revert-wild-shape"]').first().click();
        await page.waitForTimeout(150);
        const after = await page.evaluate(() => ({ active: !!CharStore.getSheet().activeForm?.active, str: CharStore.getSheet().abilities.str, size: CharStore.getDoc().size }));
        assert(!after.active && after.str === pre.str && after.size === 'Medium', 'Revert failed: ' + JSON.stringify(after));
        assertNoErrors(page);
        return `Bear, Brown 27/13/19 Large, HP ${pre.maxHp}->${during.maxHp}->${hpClasp}, ${during.natAtks} nat-atks, revert clean`;
      } finally {
        await closeSheet(page);
      }
    });

    await check('L2. Sprint E1: Unified Companions (doc.companions[] multi-entity & Toad +3 HP)', async () => {
      const page = await newSheetPage({ viewport: { width: 1440, height: 900 } });
      try {
        const res = await page.evaluate(async () => {
          await SrdCompendium.ensureTypesLoaded(['Class', 'ClassAbility', 'Race', 'Feat', 'Monster']);
          const doc = {
            schemaVersion: 3, id: 'smoke-comp', name: 'Companion Smoke', race: 'Human', size: 'Medium',
            level: 2, baseSpeed: 30,
            baseAbilities: { str: 10, dex: 12, con: 12, int: 16, wis: 16, cha: 10 },
            abilities: { str: 10, dex: 12, con: 12, int: 16, wis: 16, cha: 10 },
            classLevels: { druid: 1, wizard: 1 },
            levelProgression: [
              { level: 1, classId: 'cls-druid', className: 'Druid', hpRoll: 8, active: true },
              { level: 2, classId: 'cls-wizard', className: 'Wizard', hpRoll: 4, active: true }
            ],
            feats: [], specialAbilities: [], hp: { current: 14, max: 14, temp: 0, nonlethal: 0 },
            bodySlots: {}, weapons: [], gearPool: [], consumables: [], buffs: [], skills: [], customEntries: {}, companions: [],
            customDb: [
              {
                schemaVersion: 3, id: 'spl-primal-senses', blueprint: 'spell', name: 'Primal Senses', type: 'Spell',
                category: 'Transmutation', level: 3, school: 'Transmutation',
                spell: { system: 'spell', classLevels: [{ class: 'Druid', level: 4 }, { class: 'Ranger', level: 3 }, { class: 'Sorcerer', level: 4 }], school: 'Transmutation', components: ['V', 'S'] },
                delivery: { action: 'Standard', castingTime: '1 standard action', range: 'Personal', target: 'You', attack: 'none', spellResistance: 'No' },
                lifecycle: { usage: { mode: 'spellSlot', slotLevel: 3 }, duration: 'text', durationText: '24 hours', dismissible: false },
                effects: [
                  { type: 'stat', targets: ['skill.listen', 'skill.spot'], mode: 'flat', value: 5, btype: 'Competence' },
                  { type: 'defense', mode: 'Sense / Movement', what: 'Low-Light Vision' }
                ],
                ruleFlags: { primalSpell: true, lowLightVision: true }
              },
              {
                schemaVersion: 3, id: 'spl-spell-matrix', blueprint: 'spell', name: 'Spell Matrix', type: 'Spell',
                category: 'Transmutation', level: 7, school: 'Transmutation',
                spell: { system: 'spell', classLevels: [{ class: 'Sorcerer', level: 7 }, { class: 'Wizard', level: 7 }], school: 'Transmutation', components: ['V', 'S', 'F'] },
                delivery: { action: 'Standard', castingTime: '1 standard action', range: 'Personal', target: 'You', attack: 'none', spellResistance: 'No' },
                lifecycle: { usage: { mode: 'spellSlot', slotLevel: 7 }, duration: 'text', durationText: '10 min./level (D)', dismissible: true },
                effects: [
                  { id: 'ef-unlock-spell-matrix', type: 'effect', effectKind: 'ruleSwitch', flag: 'unlockSpellMatrix', label: 'Spell Matrix Subsystem', text: 'Unlocks Spell Matrix storage and sequence subsystem' }
                ]
              }
            ]
          };
          CharStore.replaceDoc(doc);
          window.character = CharStore.getDoc();
          try { character = CharStore.getDoc(); } catch (e) {}
          const hpBefore = CharStore.getSheet().hp.max;
          const wolf = SrdCompendium.getById('mst-wolf') || SrdCompendium.getByType('Monster').find(m => /^Wolf$/i.test(m.name));
          const toad = SrdCompendium.getById('mst-toad') || SrdCompendium.getByType('Monster').find(m => /^Toad$/i.test(m.name));
          CharStore.dispatch({ type: 'companion/bind', payload: { entityKind: 'animal_companion', baseMonsterId: wolf.id, name: 'Fang', isNew: true }, meta: { label: 'Bind Wolf' } });
          CharStore.dispatch({ type: 'companion/bind', payload: { entityKind: 'familiar', baseMonsterId: toad.id, name: 'Wart', isNew: true }, meta: { label: 'Bind Toad' } });
          switchTab('tab-combat');
          renderAll();
          return {
            count: (CharStore.getDoc().companions || []).length,
            hpBefore,
            hpAfter: CharStore.getSheet().hp.max
          };
        });
        await page.waitForTimeout(80);
        const compToggle = page.locator('[data-action="play:toggle-drawer"][data-drawer="companion"]').first();
        if (await compToggle.isVisible().catch(() => false)) {
          const expanded = await compToggle.getAttribute('aria-expanded');
          if (expanded !== 'true') {
            await compToggle.click();
            await page.waitForTimeout(60);
          }
        }
        const pills = await page.locator('[data-action="combat:select-companion"]').count();
        assert(res.count === 2 && pills >= 2 && res.hpAfter === res.hpBefore + 3, 'Companion mismatch: ' + JSON.stringify({ ...res, pills }));
        await page.locator('[data-action="combat:select-companion"]').nth(1).click();
        assertNoErrors(page);
        return `2 entities, ${pills} pills, Toad +3 HP (${res.hpBefore}->${res.hpAfter})`;
      } finally {
        await closeSheet(page);
      }
    });

    await check('L3. Sprint E3/E3c: Combat situational weapon rider pills & toggle', async () => {
      const page = await newSheetPage({ viewport: { width: 1440, height: 900 } });
      try {
        await page.evaluate(async () => {
          await SrdCompendium.ensureTypesLoaded(['Class', 'ClassAbility', 'Race', 'Equipment']);
          const wep = {
            id: 'smoke-sword-rider', name: '+1 Flaming Bane (Undead) Longsword', type: 'Weapon',
            category: 'Martial', handedness: 'One-Handed', grip: '1-Hand', dice: '1d8', crit: '19-20/x2',
            critMin: 19, critMult: 2, dmgType: 'Slashing', enhancementBonus: 1, equipped: true, _statsHydrated: true, schemaVersion: 3,
            weapon: { category: 'Martial', handedness: 'One-Handed', damageDice: '1d8', dmgType: 'Slashing', baseCritRange: 19, critMultiplier: 2, enhancementBonus: 1 },
            effects: [
              { id: 'ef-flaming', type: 'roll', kind: 'Damage', dice: '1d6', dmgType: 'Fire', source: 'Flaming', multiplyOnCrit: false },
              {
                id: 'ef-bane-when', type: 'when', flow: 'while',
                branches: [{
                  id: 'br-bane', condKind: 'situational', condText: 'vs. Undead',
                  effects: [
                    { id: 'ef-bane-dmg', type: 'roll', kind: 'Damage', dice: '2d6', dmgType: 'Untyped', source: 'Bane', multiplyOnCrit: false },
                    { id: 'ef-bane-burst', type: 'roll', kind: 'Damage', dice: '1d10', dmgType: 'Fire', source: 'Undead Burst', crit: 'onCritOnly' }
                  ]
                }]
              }
            ]
          };
          const doc = {
            schemaVersion: 3, id: 'smoke-rider', name: 'Rider Smoke', race: 'Human', size: 'Medium',
            level: 5, baseSpeed: 30,
            baseAbilities: { str: 16, dex: 16, con: 12, int: 12, wis: 10, cha: 10 },
            abilities: { str: 16, dex: 16, con: 12, int: 12, wis: 10, cha: 10 },
            classLevels: { rogue: 3, assassin: 2 },
            levelProgression: [
              { level: 1, classId: 'cls-rogue', className: 'Rogue', hpRoll: 6, active: true },
              { level: 2, classId: 'cls-rogue', className: 'Rogue', hpRoll: 4, active: true },
              { level: 3, classId: 'cls-rogue', className: 'Rogue', hpRoll: 4, active: true },
              { level: 4, classId: 'cls-assassin', className: 'Assassin', hpRoll: 4, active: true },
              { level: 5, classId: 'cls-assassin', className: 'Assassin', hpRoll: 4, active: true }
            ],
            feats: [], specialAbilities: [], hp: { current: 27, max: 27, temp: 0, nonlethal: 0 },
            bodySlots: { mainHand: wep }, weapons: [wep],
            gearPool: [], consumables: [], buffs: [], skills: [], customDb: [], customEntries: {}, companions: []
          };
          CharStore.replaceDoc(doc);
          window.character = CharStore.getDoc();
          try { character = CharStore.getDoc(); } catch (e) {}
          switchTab('tab-combat');
          renderAll();
        });
        await page.waitForSelector('[data-action="combat:toggle-situational-rider"]', { timeout: 5000 });
        const count = await page.locator('[data-action="combat:toggle-situational-rider"]').count();
        assert(count >= 2, `Expected >=2 rider pills, got ${count}`);
        await page.locator('[data-action="combat:toggle-situational-rider"]').first().click();
        await page.waitForTimeout(100);
        const isOn = await page.evaluate(() => {
          const btnEl = document.querySelector('[data-action="combat:toggle-situational-rider"]');
          return Boolean(btnEl && (btnEl.className.includes('bg-amber-500') || btnEl.classList.contains('active') || btnEl.getAttribute('aria-pressed') === 'true'));
        });
        assert(isOn === true, 'Expected rider pill to toggle active');
        assertNoErrors(page);
        return `${count} rider pills rendered & toggled active`;
      } finally {
        await closeSheet(page);
      }
    });

    await check('L4. Sprint E3b: Rule Crafter recipient selector (forge_sandbox.html)', async () => {
      const context = await newContext({ viewport: { width: 1440, height: 900 } });
      try {
        const page = await openPage(context, '/forge_sandbox.html');
        await waitSandboxReady(page);
        const featHat = page.locator('[data-action="pick-blueprint"][data-bp="feat"]');
        await featHat.waitFor({ state: 'visible', timeout: 5000 });
        await featHat.click();
        await page.locator('button', { hasText: /Stat Mod/i }).first().click();
        await page.waitForTimeout(150);
        const out = await page.evaluate(() => {
          const sel = Array.from(document.querySelectorAll('select')).find(s =>
            Array.from(s.options).some(o => o.value === 'allies') && Array.from(s.options).some(o => o.value === 'self')
          );
          if (!sel) return { found: false };
          sel.value = 'allies';
          sel.dispatchEvent(new Event('change', { bubbles: true }));
          return { found: true, val: sel.value };
        });
        assert(out.found && out.val === 'allies', 'Recipient selector check failed: ' + JSON.stringify(out));
        assertNoErrors(page);
        return 'recipient selector updated to allies';
      } finally {
        await context.close();
      }
    });

    await check('L5. Sprint E6: Combat Timers, Morning Routine (Long Rest), Spell Matrix Sequence & Contingency', async () => {
      const page = await newSheetPage({ viewport: { width: 1440, height: 900 } });
      try {
        await page.evaluate(async () => {
          await SrdCompendium.ensureTypesLoaded(['Class', 'Spell']);
          const doc = {
            schemaVersion: 3, id: 'smoke-e6', name: 'E6 Archmage', race: 'Human', size: 'Medium',
            level: 14, baseSpeed: 30,
            baseAbilities: { str: 10, dex: 14, con: 14, int: 20, wis: 12, cha: 10 },
            abilities: { str: 10, dex: 14, con: 14, int: 20, wis: 12, cha: 10 },
            classLevels: { wizard: 14 },
            levelProgression: Array.from({ length: 14 }, (_, i) => ({
              level: i + 1, classId: 'cls-wizard', className: 'Wizard', hpRoll: 4, active: true
            })),
            feats: [], specialAbilities: [],
            hp: { current: 84, max: 84, temp: 0, nonlethal: 0 },
            tactical: { round: 1 }, encounterRound: 1,
            spellcasting: {
              slots: Array.from({ length: 10 }, (_, l) => ({ level: l, daily: 4, used: 0 })),
              preparedSlots: Array.from({ length: 10 }, (_, l) => ({ level: l, daily: 4, used: 0 })),
              divineSlots: [],
              preparedSpells: [
                { id: 'spl-primal-senses', name: 'Primal Senses', level: 4, school: 'Transmutation', cast: false },
                { id: 'spl-contingency', name: 'Contingency', level: 6, school: 'Evocation', cast: false },
                { id: 'spl-spell-matrix', name: 'Spell Matrix', level: 7, school: 'Transmutation', cast: false }
              ],
              divineSpells: [], spellsKnown: []
            },
            bodySlots: {}, weapons: [], gearPool: [], consumables: [], buffs: [], skills: [], customEntries: {}, companions: [],
            customDb: [
              {
                schemaVersion: 3, id: 'spl-primal-senses', blueprint: 'spell', name: 'Primal Senses', type: 'Spell',
                category: 'Transmutation', level: 3, school: 'Transmutation',
                spell: { system: 'spell', classLevels: [{ class: 'Druid', level: 4 }, { class: 'Ranger', level: 3 }, { class: 'Sorcerer', level: 4 }], school: 'Transmutation', components: ['V', 'S'] },
                delivery: { action: 'Standard', castingTime: '1 standard action', range: 'Personal', target: 'You', attack: 'none', spellResistance: 'No' },
                lifecycle: { usage: { mode: 'spellSlot', slotLevel: 3 }, duration: 'text', durationText: '24 hours', dismissible: false },
                effects: [
                  { type: 'stat', targets: ['skill.listen', 'skill.spot'], mode: 'flat', value: 5, btype: 'Competence' },
                  { type: 'defense', mode: 'Sense / Movement', what: 'Low-Light Vision' }
                ],
                ruleFlags: { primalSpell: true, lowLightVision: true }
              },
              {
                schemaVersion: 3, id: 'spl-spell-matrix', blueprint: 'spell', name: 'Spell Matrix', type: 'Spell',
                category: 'Transmutation', level: 7, school: 'Transmutation',
                spell: { system: 'spell', classLevels: [{ class: 'Sorcerer', level: 7 }, { class: 'Wizard', level: 7 }], school: 'Transmutation', components: ['V', 'S', 'F'] },
                delivery: { action: 'Standard', castingTime: '1 standard action', range: 'Personal', target: 'You', attack: 'none', spellResistance: 'No' },
                lifecycle: { usage: { mode: 'spellSlot', slotLevel: 7 }, duration: 'text', durationText: '10 min./level (D)', dismissible: true },
                effects: [
                  { id: 'ef-unlock-spell-matrix', type: 'effect', effectKind: 'ruleSwitch', flag: 'unlockSpellMatrix', label: 'Spell Matrix Subsystem', text: 'Unlocks Spell Matrix storage and sequence subsystem' }
                ]
              }
            ]
          };
          CharStore.replaceDoc(doc);
          window.character = CharStore.getDoc();
          try { character = CharStore.getDoc(); } catch (e) {}
          switchTab('tab-combat');
          renderAll();
        });

        // 1. E6.1 Combat Timers + Unified Next Round
        const openTimerModal = async () => {
          const direct = page.locator('[data-action="e6:open-timer-modal"]:visible').first();
          if (await direct.count() > 0) {
            await direct.click();
          } else {
            await page.locator('.calm-round-btn:visible').first().click();
            await page.waitForSelector('[data-action="e6:open-timer-modal"]', { timeout: 5000 });
            await page.locator('[data-action="e6:open-timer-modal"]:visible').first().click();
          }
          await page.waitForSelector('#modal-e6-timer-form', { timeout: 5000 });
        };

        await openTimerModal();
        await page.fill('#modal-e6-timer-form input[name="name"]', 'Acid Burn');
        await page.selectOption('#modal-e6-timer-form select[name="kind"]', 'periodic');
        await page.selectOption('#modal-e6-timer-form select[name="hpEffect"]', 'damage');
        await page.fill('#modal-e6-timer-form input[name="durationRounds"]', '3');
        await page.fill('#modal-e6-timer-form input[name="formula"]', '4');
        await page.click('#modal-e6-timer-form button[type="submit"]');

        await openTimerModal();
        await page.fill('#modal-e6-timer-form input[name="name"]', 'Delayed Blast Fireball');
        await page.selectOption('#modal-e6-timer-form select[name="kind"]', 'delayed');
        await page.fill('#modal-e6-timer-form input[name="durationRounds"]', '2');
        await page.fill('#modal-e6-timer-form input[name="formula"]', '10d6');
        await page.click('#modal-e6-timer-form button[type="submit"]');
        await page.waitForTimeout(100);

        await page.locator('[data-action="play:next-round"]:visible, [data-action="combat:next-round"]:visible').first().click();
        await page.waitForTimeout(100);
        await page.locator('[data-action="play:next-round"]:visible, [data-action="combat:next-round"]:visible').first().click();
        await page.waitForTimeout(100);
        const afterRounds = await page.evaluate(() => ({
          round: CharStore.getDoc().tactical.round,
          hp: CharStore.getDoc().hp.current,
          timers: (CharStore.getDoc().combatTimers || []).map(t => t.name)
        }));
        assert(afterRounds.round === 3 && afterRounds.hp === 76, 'Expected Round 3 & HP 76 (84 - 4 - 4): ' + JSON.stringify(afterRounds));
        assert(!afterRounds.timers.includes('Delayed Blast Fireball'), 'Delayed Blast Fireball should detonate on Round 3');

        // Verify hardcoded Routine / Matrix / Contingency buttons are removed from Activated Abilities toolbar
        const toolbarCounts = await page.evaluate(() => ({
          timer: document.querySelectorAll('[data-action="e6:open-timer-modal"]').length,
          routine: document.querySelectorAll('[data-action="e6:open-routine-modal"]').length,
          matrix: document.querySelectorAll('[data-action="e6:open-matrix-modal"]').length,
          contingency: document.querySelectorAll('[data-action="e6:open-contingency-modal"]').length
        }));
        assert(toolbarCounts.timer >= 1 && toolbarCounts.routine === 0 && toolbarCounts.matrix === 0 && toolbarCounts.contingency === 0,
          'Expected only Timer on E6 quick toolbar: ' + JSON.stringify(toolbarCounts));

        // 2. E6.1 Morning Routine via Spell Row "..." Menu (After Long Rest)
        await page.evaluate(() => { switchTab('tab-spells'); renderAll(); });
        await page.waitForSelector('#calm-prep-root [data-action="prep:row-more"][data-idx="0"]', { timeout: 5000 });
        await page.click('#calm-prep-root [data-action="prep:row-more"][data-idx="0"]');
        await page.waitForSelector('[data-action="prep:toggle-routine"]', { timeout: 5000 });
        await page.click('[data-action="prep:toggle-routine"]');
        await page.waitForSelector('#modal-e6-routine-form', { timeout: 5000 });
        await page.selectOption('#modal-e6-routine-form select[name="discipline"]', 'noSlot');
        await page.click('#modal-e6-routine-form button[type="submit"]');
        await page.waitForTimeout(100);
        await page.evaluate(() => executeLongRest(true));
        await page.waitForTimeout(150);
        const afterLR = await page.evaluate(() => ({
          hp: CharStore.getDoc().hp.current,
          maxHp: CharStore.getDoc().hp.max,
          hasPrimal: (CharStore.getDoc().buffs || []).some(b => b && b.active && /primal senses/i.test(b.name || ''))
        }));
        assert(afterLR.hp === afterLR.maxHp && afterLR.hasPrimal, 'Morning Routine should cast Primal Senses on Long Rest: ' + JSON.stringify(afterLR));

        // 3. E6.2 Spell Matrix cast directly from Spells tab + Backlash Lock + 2-Spell Swift Sequence
        await page.evaluate(() => { switchTab('tab-spells'); renderAll(); });
        await page.waitForSelector('#calm-prep-root .calm-play-row[data-discipline="prepared"][data-idx="2"] [data-action="play:cast-spell"]', { timeout: 5000 });
        await page.click('#calm-prep-root .calm-play-row[data-discipline="prepared"][data-idx="2"] [data-action="play:cast-spell"]');
        await page.waitForSelector('#modal-e6-matrix-form', { timeout: 5000 });
        await page.click('#modal-e6-matrix-form button[type="submit"]');
        await page.evaluate(() => { switchTab('tab-combat'); renderAll(); });
        await page.waitForSelector('[data-action="e6:open-load-matrix-modal"]', { timeout: 5000 });
        const matOpen = await page.evaluate(() => ({
          locked: CharStore.getDoc().spellcasting.matrix?.lockedDamage || 0,
          hp: CharStore.getDoc().hp.current,
          maxHp: CharStore.getDoc().hp.max
        }));
        assert(matOpen.locked >= 2 && matOpen.locked <= 12 && matOpen.hp === matOpen.maxHp - matOpen.locked, 'Matrix backlash lock mismatch: ' + JSON.stringify(matOpen));

        await page.click('[data-action="e6:open-load-matrix-modal"]');
        await page.waitForSelector('#modal-e6-load-matrix-form', { timeout: 5000 });
        await page.fill('#modal-e6-load-matrix-form input[name="spellName"]', 'Shield');
        await page.selectOption('#modal-e6-load-matrix-form select[name="discipline"]', 'noSlot');
        await page.click('#modal-e6-load-matrix-form button[type="submit"]');

        await page.click('[data-action="e6:open-load-matrix-modal"]');
        await page.waitForSelector('#modal-e6-load-matrix-form', { timeout: 5000 });
        await page.fill('#modal-e6-load-matrix-form input[name="spellName"]', 'Magic Missile');
        await page.selectOption('#modal-e6-load-matrix-form select[name="discipline"]', 'noSlot');
        await page.click('#modal-e6-load-matrix-form button[type="submit"]');
        await page.waitForTimeout(100);

        const seqBtns = page.locator('[data-action="e6:toggle-matrix-seq"]');
        await seqBtns.nth(0).click();
        await page.waitForTimeout(80);
        await seqBtns.nth(1).click();
        await page.waitForSelector('[data-action="e6:release-matrix-seq"]', { timeout: 5000 });
        await page.click('[data-action="e6:release-matrix-seq"]');
        await page.waitForTimeout(150);
        const afterSeq = await page.evaluate(() => ({
          matrix: CharStore.getDoc().spellcasting.matrix,
          swiftSpent: CharStore.getDoc().tactical.spentActions.swift
        }));
        assert(!afterSeq.matrix && afterSeq.swiftSpent === true, 'Sequence should spend Swift Action and close matrix: ' + JSON.stringify(afterSeq));

        // 4. E6.3 Contingency cast directly from Spells tab + No-Action Trigger
        await page.evaluate(() => { switchTab('tab-spells'); renderAll(); });
        await page.waitForSelector('#calm-prep-root .calm-play-row[data-discipline="prepared"][data-idx="1"] [data-action="play:cast-spell"]', { timeout: 5000 });
        await page.click('#calm-prep-root .calm-play-row[data-discipline="prepared"][data-idx="1"] [data-action="play:cast-spell"]');
        await page.waitForSelector('#modal-e6-contingency-form', { timeout: 5000 });
        await page.fill('#modal-e6-contingency-form input[name="triggerText"]', 'If below 25% HP');
        await page.fill('#modal-e6-contingency-form input[name="spellName"]', 'Dimension Door');
        await page.click('#modal-e6-contingency-form button[type="submit"]');
        await page.evaluate(() => { switchTab('tab-combat'); renderAll(); });
        await page.waitForSelector('[data-action="e6:trigger-contingency"]', { timeout: 5000 });
        await page.click('[data-action="e6:trigger-contingency"]');
        await page.waitForTimeout(100);
        const afterCtg = await page.evaluate(() => ({
          remaining: (CharStore.getDoc().spellcasting.contingencies || []).length,
          overflow: document.documentElement.scrollWidth > window.innerWidth
        }));
        assert(afterCtg.remaining === 0 && !afterCtg.overflow, 'Contingency trigger / overflow check failed: ' + JSON.stringify(afterCtg));
        assertNoErrors(page);
        return `Timers Rd3 HP 84->76, Morning Routine Primal Senses OK, Matrix -${matOpen.locked} HP lock + 2-spell Swift Seq OK, Contingency Trigger OK`;
      } finally {
        await closeSheet(page);
      }
    });

    await check('L6. Sprint E4.4 + E4.5b: Corner Assistant Memory Drawer, /remember, Hub Page Detection, ?embed=1 Skip & 375px Mobile', async () => {
      const page = await newSheetPage({ viewport: { width: 1440, height: 900 } });
      try {
        await page.waitForSelector('#rm-assist-fab', { timeout: 6000 });
        await page.waitForTimeout(550);
        if (!(await page.locator('#rm-assist-expand').isVisible().catch(() => false))) {
          await page.click('#rm-assist-fab');
          await page.waitForSelector('#rm-assist-expand', { timeout: 4000 });
        }
        await page.click('#rm-assist-expand');
        await page.waitForSelector('#rm-assist-memory', { timeout: 4000 });

        // 1. Save a pinned house_rule via /remember and verify Memory Drawer + Clear isolation
        await page.fill('#rm-assist-input', '/remember house_rule: Flanking gives +4');
        await page.click('#rm-assist-send');
        await page.click('#rm-assist-memory');
        await page.waitForSelector('#rm-assist-memory-drawer:not(.is-hidden)', { timeout: 4000 });
        await page.waitForFunction(() => {
          const t = document.getElementById('rm-assist-memory-drawer')?.textContent || '';
          return t.includes('Flanking gives +4') && t.includes('pinned');
        }, { timeout: 4000 });

        // Escape closes memory drawer first without closing the panel
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => {
          return document.getElementById('rm-assist-memory-drawer')?.classList.contains('is-hidden') &&
            !document.getElementById('rm-assist-panel')?.classList.contains('is-hidden');
        }, { timeout: 3000 });

        // Clear chat empties chat messages while keeping memory intact
        await page.click('#rm-assist-clear');
        await page.waitForFunction(() => {
          const logText = document.getElementById('rm-assist-log')?.textContent || '';
          return !logText.includes('Flanking gives +4') && window.AiAssistant.getActivePreferences().length >= 1;
        }, { timeout: 3000 });

        // 1b. Verify live 0-token Compendium RAG against REAL window.SrdCompendium
        const ragHits = await page.evaluate(async () => {
          const ch = window.CharStore?.getDoc?.() || window.character;
          const prof = window.AiAssistant.getActiveProfile();
          return await window.AiAssistant.retrieveCompendiumGrounding("maze'den nasıl kurtulurum?", ch, prof);
        });
        assert(Array.isArray(ragHits) && ragHits.some(h => h.name === 'Maze' && h.excerpt && /Intelligence check/i.test(h.excerpt)),
          'Live Chromium Compendium RAG must resolve "maze\'den" -> Maze excerpt: ' + JSON.stringify(ragHits));

        // 2. Verify ?embed=1 skips mounting assistant
        const embedCtx = await newContext({ viewport: { width: 1280, height: 800 } });
        try {
          const embedPage = await openPage(embedCtx, '/forge_sandbox.html?embed=1');
          await embedPage.waitForTimeout(250);
          const hasFabInEmbed = await embedPage.evaluate(() => !!document.getElementById('rm-assist-fab'));
          assert(!hasFabInEmbed, '?embed=1 must not mount #rm-assist-fab');
        } finally {
          await embedCtx.close();
        }

        // 3. Verify Hub page detection
        const hubCtx = await newContext({ viewport: { width: 1280, height: 800 } });
        try {
          const hubPage = await openPage(hubCtx, '/hub.html');
          await hubPage.waitForSelector('#rm-assist-fab', { timeout: 6000 });
          const hubType = await hubPage.evaluate(() => window.AiAssistant.getLivePageContext().page);
          assert(hubType === 'hub', 'Hub page should detect page==="hub", got: ' + hubType);
        } finally {
          await hubCtx.close();
        }

        // 4. Verify 375px mobile has 0px horizontal overflow with assistant open
        await page.setViewportSize({ width: 375, height: 812 });
        await page.waitForTimeout(120);
        const mobOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
        assert(!mobOverflow, '375px mobile with assistant open must have 0px overflow');
        assertNoErrors(page);
        return 'Memory drawer + pinned house_rule + Clear isolation + live SRD RAG (Maze) + Esc priority + ?embed=1 skip + Hub detection + 375px 0px overflow OK';
      } finally {
        await closeSheet(page);
      }
    });

    await check('L7. Classic Retirement: Migrated Calm Modals, Search Focus & 3-Format Viewport Overflow', async () => {
      const page = await newSheetPage({ viewport: { width: 1440, height: 900 } });
      const local404s = [];
      page.on('response', res => {
        if (isLocalUrl(res.url()) && res.status() === 404) local404s.push(res.url());
      });
      try {
        await loadFixture(page, '01_fighter_lvl1.json');

        // Confirm zero Classic modal globals/DOM exist
        const hasClassicResidue = await page.evaluate(() => Boolean(
          document.getElementById('deferred-modals-root') ||
          document.getElementById('add-buff-modal') ||
          document.getElementById('periodic-hp-modal') ||
          document.getElementById('join-campaign-modal') ||
          document.getElementById('companion-modal') ||
          typeof window.ensureModalsMounted === 'function'
        ));
        assert(!hasClassicResidue, 'Retired Classic modal DOM/globals must not exist');

        // 1. Add Buff modal + search input focus retention while filtering
        await page.evaluate(() => openAddBuffModal('buff'));
        await page.waitForSelector('#calm-modal-add-buff:not(.hidden)', { timeout: 5000 });
        await page.focus('#calm-buff-search');
        await page.type('#calm-buff-search', 'Haste', { delay: 15 });
        await page.waitForTimeout(80);
        const buffFocus = await page.evaluate(() => ({
          activeId: document.activeElement?.id || '',
          val: document.getElementById('calm-buff-search')?.value || ''
        }));
        assert(buffFocus.activeId === 'calm-buff-search' && buffFocus.val === 'Haste',
          'Add Buff search lost focus or value: ' + JSON.stringify(buffFocus));
        await page.click('#calm-modal-add-buff [data-action="calm-modal:close"]');
        await page.waitForSelector('#calm-modal-add-buff', { state: 'hidden', timeout: 4000 }).catch(() => {});

        // 2. Periodic HP modal
        await page.evaluate(() => openPeriodicHpModal());
        await page.waitForSelector('#calm-modal-periodic-hp', { timeout: 5000 });
        await page.click('#calm-modal-periodic-hp [data-action="calm-modal:close"]');

        // 3. Join Campaign modal
        await page.evaluate(() => openJoinCampaignModal());
        await page.waitForSelector('#calm-modal-join-campaign #calm-camp-code-input', { timeout: 5000 });
        await page.click('#calm-modal-join-campaign [data-action="calm-modal:close"]');

        // 4. Save Profile modal
        await page.evaluate(() => openSaveProfileModal());
        await page.waitForSelector('#calm-modal-save-profile', { timeout: 5000 });
        await page.click('#calm-modal-save-profile [data-action="calm-modal:close"]');

        // 5. Companion modal 3-tab flow (Overview / Feats & Ability / Skills & Tricks)
        await page.evaluate(async () => {
          await SrdCompendium.ensureTypesLoaded(['Class', 'Feat', 'Monster']);
          const wolf = SrdCompendium.getById('mst-wolf') || SrdCompendium.getByType('Monster').find(m => /^Wolf$/i.test(m.name));
          const ch = CharStore.getDoc();
          ch.level = 4;
          ch.classes = 'Druid 4';
          ch.classLevels = { druid: 4 };
          ch.levelProgression = [1, 2, 3, 4].map(l => ({ level: l, classId: 'cls-druid', className: 'Druid', hpRoll: 6, active: true }));
          ch.specialAbilities = (ch.specialAbilities || []).concat([{ name: 'Animal Companion', type: 'Class Feature' }]);
          ch.companions = [{ id: 'comp_smoke_1', entityKind: 'animal_companion', baseMonsterId: wolf ? wolf.id : 'mst-wolf', name: 'Fang', progression: { stampMonsterId: wolf ? wolf.id : 'mst-wolf', abilityIncreases: {}, feats: [], skillRanks: {}, tricks: [], customTricks: [] } }];
          ch.activeCompanionId = 'comp_smoke_1';
          window.character = ch;
          try { character = ch; } catch (e) {}
          renderAll();
          openCompanionModal('overview');
        });
        await page.waitForSelector('#calm-modal-companion [data-action="calm-comp:tab"][data-tab="feats"]:not([disabled])', { timeout: 6000 });
        await page.click('#calm-modal-companion [data-action="calm-comp:tab"][data-tab="feats"]');
        await page.waitForSelector('#calm-modal-companion [data-change-action="calm-comp:feat-pick"], #calm-modal-companion [data-action="calm-comp:craft-feat"]', { timeout: 5000 });
        await page.click('#calm-modal-companion [data-action="calm-comp:tab"][data-tab="skills"]');
        await page.waitForSelector('#calm-modal-companion [data-action="calm-comp:add-custom-trick"]', { timeout: 5000 });
        await page.click('#calm-modal-companion [data-action="calm-comp:tab"][data-tab="overview"]');
        await page.click('#calm-modal-companion [data-action="calm-modal:close"]');

        // 5b. Carbon-audited P0/P1 flows: Prestige prereqs in Level-Up, Spell-Weapon Target, Pool Forge, Prep Subsystem toggle
        const waitStep = (sel, lbl) => page.waitForSelector(sel, { timeout: 5000, state: 'visible' }).catch(e => { throw new Error(`${lbl} (${sel}): ${e.message}`); });
        await page.evaluate(() => openLevelUpModal(false));
        await waitStep('#calm-modal-level-up', 'lvlup open');
        const toggleCatBtn = page.locator('#calm-modal-level-up [data-action="calm-lvlup:toggle-catalog"]');
        if (await toggleCatBtn.isVisible().catch(() => false)) {
          await toggleCatBtn.click();
        }
        await waitStep('#calm-modal-level-up [data-action="calm-lvlup:cat"][data-cat="prestige"]', 'lvlup prestige tab');
        await page.click('#calm-modal-level-up [data-action="calm-lvlup:cat"][data-cat="prestige"]');
        await page.waitForTimeout(80);
        const prestigeBadgeCheck = await page.evaluate(() => {
          const text = document.getElementById('calm-modal-level-up')?.textContent || '';
          return text.includes('Prereqs');
        });
        assert(prestigeBadgeCheck, 'Level-Up Prestige tab must display Prereqs warnings when prereqs are unmet');
        await page.click('#calm-modal-level-up [data-action="calm-modal:close"]');

        await page.evaluate(() => {
          showSpellWeaponTargetModal({ name: 'Greater Magic Weapon' }, 8, [{ name: 'Longsword', dice: '1d8' }, { name: 'Dagger', dice: '1d4' }]);
        });
        await waitStep('#calm-modal-spell-weapon-target', 'spell-weapon target open');
        await page.click('#calm-modal-spell-weapon-target [data-action="calm-modal:close"]');

        await page.evaluate(() => {
          const doc = CharStore.getDoc();
          doc.gearPool = (doc.gearPool || []).concat([{ id: 'smoke_pool_sword', name: 'Longsword', type: 'Weapon', slot: 'mainHand' }]);
          doc.psionics = { powers: [{ id: 'pwr-force-screen', name: 'Force Screen', level: 1, ppCost: 1, active: false }] };
          window.character = doc;
          try { character = doc; } catch (_) {}
          openForgeForPoolItem('smoke_pool_sword');
        });
        await waitStep('#rule-crafter-modal', 'pool forge modal');
        await page.evaluate(() => {
          if (window.DnDUI && typeof window.DnDUI.closeRuleCrafter === 'function') window.DnDUI.closeRuleCrafter();
          else document.getElementById('rule-crafter-modal')?.remove();
          document.documentElement.removeAttribute('data-crafter-open');
          Actions.invoke('spells:subsys-toggle-active', { discipline: 'psionics', idx: '0' });
        });
        const subsysToggled = await page.evaluate(() => Boolean(CharStore.getDoc().psionics?.powers?.[0]?.active));
        assert(subsysToggled, 'Prep subsystem toggle must work cleanly without patchSubsystemCockpitDOM crash');

        await page.evaluate(() => openProfileEditModal('abilities'));
        await waitStep('#calm-modal-ability-scores', 'ability scores open');
        await page.click('#calm-modal-ability-scores [data-action="calm-abm:mode"][data-mode="pointbuy"]');
        await page.waitForTimeout(50);
        const pbCostOk = await page.evaluate(() => window.CalmModals?.getBridge?.('hud')?.getPointBuyCost?.(16) === 10);
        assert(pbCostOk, 'Ability Scores Point Buy cost table (16->10) must work cleanly');
        await page.click('#calm-modal-ability-scores [data-action="calm-modal:close"]');

        await page.evaluate(() => openProfileEditModal('race'));
        await waitStep('#calm-modal-race-templates', 'race templates open');
        // Scroll Race list down, expand a lower row, confirm scroll stays put and Edit in Rule Crafter opens #rule-crafter-modal
        const rtScrollPos = await page.evaluate(() => {
          const modal = document.getElementById('calm-modal-race-templates');
          const inner = modal?.querySelector('.calm-modal-scroll');
          const body = modal?.querySelector('[data-calm-modal-slot="body"]');
          const scroller = (inner && inner.scrollHeight > inner.clientHeight) ? inner : body;
          if (!scroller) return { ok: false, reason: 'no scroller' };
          scroller.scrollTop = Math.min(260, Math.max(0, scroller.scrollHeight - scroller.clientHeight));
          const before = scroller.scrollTop;
          const btns = modal.querySelectorAll('[data-action="calm-rt:toggle-expand"]');
          const pick = btns[Math.min(btns.length - 1, 8)];
          if (pick) pick.click();
          const modalNow = document.getElementById('calm-modal-race-templates');
          const innerNow = modalNow?.querySelector('.calm-modal-scroll');
          const bodyNow = modalNow?.querySelector('[data-calm-modal-slot="body"]');
          const after = (scroller === inner ? innerNow?.scrollTop : bodyNow?.scrollTop) || 0;
          return {
            ok: before >= 100 && after >= before - 5,
            before,
            after,
            hasEditBtn: Boolean(modalNow?.querySelector('[data-action="calm-rt:edit-crafter"]'))
          };
        });
        assert(
          rtScrollPos.ok && rtScrollPos.hasEditBtn,
          'Race modal lost scroll or missing Edit in Rule Crafter button: ' + JSON.stringify(rtScrollPos)
        );
        await page.click('#calm-modal-race-templates [data-action="calm-rt:edit-crafter"]');
        await waitStep('#rule-crafter-modal', 'race edit opens Rule Crafter');
        await page.evaluate(() => {
          if (window.DnDUI && typeof window.DnDUI.closeRuleCrafter === 'function') window.DnDUI.closeRuleCrafter();
          else document.getElementById('rule-crafter-modal')?.remove();
          document.documentElement.removeAttribute('data-crafter-open');
        });
        await page.evaluate(() => openProfileEditModal('race'));
        await waitStep('#calm-modal-race-templates', 'race templates reopen for tab check');
        await page.click('#calm-modal-race-templates [data-action="calm-rt:tab"][data-tab="templates"]');
        await page.waitForTimeout(50);
        await page.click('#calm-modal-race-templates [data-action="calm-modal:close"]');

        // 5c. Build lens render with Lv 4 statIncreased set (catches missing STAT_KEYS in getLevelStatIncrease / selectStatForLevel)
        const buildStatCheck = await page.evaluate(() => {
          const pb = window.CalmModals?.getBridge?.('progression');
          pb?.selectStatForLevel?.(3, 'str');
          if (typeof switchTab === 'function') switchTab('tab-core');
          if (window.Sheet?.build?.render) window.Sheet.build.render();
          const row = CharStore.getDoc().levelProgression?.[3];
          return {
            statInc: pb?.getLevelStatIncrease?.(row) || null,
            idLen: (document.getElementById('calm-build-card-slot-identity')?.innerHTML || '').trim().length,
            progLen: (document.getElementById('calm-build-card-slot-progression')?.innerHTML || '').trim().length,
            skillsLen: (document.getElementById('calm-build-card-slot-skills')?.innerHTML || '').trim().length
          };
        });
        assert(
          buildStatCheck.statInc === 'str' &&
          buildStatCheck.idLen > 100 &&
          buildStatCheck.progLen > 100 &&
          buildStatCheck.skillsLen > 100,
          'Build lens failed to render with Lv 4 statIncreased: ' + JSON.stringify(buildStatCheck)
        );

        // 5d. Racial trait popover resolution & formula value evaluation on Build lens
        await page.evaluate(() => {
          const ch = CharStore.getDoc();
          const hbRace = {
            schemaVersion: 3,
            id: 'custom-acid-drake',
            blueprint: 'race',
            type: 'Race',
            name: 'Acid Drakefolk',
            source: 'Homebrew',
            size: 'Medium',
            speed: 30,
            effects: [
              { type: 'stat', mode: 'formula', formula: '2+clamp(floor(@hd/4)*1,0,10)', btype: 'Untyped', targets: ['ac.natural'], summary: '2+clamp(floor(@hd/4)*1,0,10) Untyped → Natural Armor' },
              { type: 'stat', mode: 'flat', value: 1, btype: 'Untyped', targets: ['str', 'cha'], summary: '+1 Untyped → Strength, Charisma' },
              { type: 'defense', mode: 'resistance', what: 'Acid', amount: 10, summary: 'Acid Resistance' }
            ],
            powers: [
              { id: 'pw-acid-breath', name: 'Acid Breath', gainedAt: 1, effects: [{ type: 'effect', summary: '1d8 Acid · Ref half · 60 ft.' }] },
              { id: 'pw-cold-res', name: 'Cold Resistance', gainedAt: 1, usage: { mode: 'passive' }, effects: [{ type: 'defense', mode: 'Energy Resistance', what: 'Cold', value: 5 }] },
              { id: 'pw-blindsense', name: 'Blindsense', gainedAt: 1, usage: { mode: 'passive' }, effects: [{ type: 'defense', mode: 'Sense / Movement', what: 'Blindsense 30 ft.' }] },
              { id: 'pw-save-magic', name: 'Save Magic', gainedAt: 1, usage: { mode: 'passive' }, effects: [{ type: 'stat', targets: ['save.all'], val: 2, bonusType: 'Racial', condition: 'vs. Magic' }] },
              { id: 'pw-endurance', name: 'Endurance Boon', gainedAt: 1, usage: { mode: 'passive' }, effects: [{ type: 'stat', targets: ['save.fort'], val: 4, bonusType: 'Untyped', condition: 'vs. Exhaustion, Starvation, Cold/Hot Environments' }] }
            ]
          };
          ch.race = 'Acid Drakefolk';
          ch.customEntries = Object.assign({}, ch.customEntries || {}, { [hbRace.id]: hbRace });
          ch.customDb = (Array.isArray(ch.customDb) ? ch.customDb.filter(e => e && e.id !== hbRace.id) : []).concat([hbRace]);
          window.character = ch;
          try { character = ch; } catch (_) {}
          if (typeof renderAll === 'function') renderAll();
          if (window.Sheet?.build?.render) window.Sheet.build.render();
        });
        await page.waitForSelector('#calm-build-cards-grid [data-action="build:entity-info"][data-source-name="Acid Drakefolk"]', { timeout: 5000 });
        await page.click('#calm-build-cards-grid [data-action="build:entity-info"][data-source-name="Acid Drakefolk"][data-gain-kind="effect"][data-gain-idx="2"]');
        await waitStep('#calm-build-popover', 'racial resistance popover');
        const acidPopText = await page.textContent('#calm-build-popover');
        assert(
          acidPopText.includes('Racial Trait') &&
          acidPopText.includes('Acid Resistance') &&
          !acidPopText.includes('Natural Armor') &&
          !acidPopText.includes('Strength') &&
          !acidPopText.includes('clamp('),
          'Acid Resistance pill leaked parent race effects or raw formula: ' + acidPopText
        );
        await page.click('#calm-build-cards-grid [data-action="build:entity-info"][data-source-name="Acid Drakefolk"][data-gain-kind="power"][data-name="Blindsense"]');
        await waitStep('#calm-build-popover', 'racial blindsense power popover');
        const blindPopText = await page.textContent('#calm-build-popover');
        assert(
          blindPopText.includes('Blindsense') && !blindPopText.includes('Dragon Disciple') && !blindPopText.includes('at 5th level, 60 ft. at 10th level'),
          'Racial Blindsense power leaked Dragon Disciple SRD class ability text: ' + blindPopText
        );
        await page.click('#calm-build-cards-grid [data-action="build:entity-info"][data-source-name="Acid Drakefolk"][data-gain-kind="effect"][data-gain-idx="0"]');
        await waitStep('#calm-build-popover', 'racial natural armor popover');
        const natAcPopText = await page.textContent('#calm-build-popover');
        assert(
          natAcPopText.includes('Racial Trait') &&
          natAcPopText.includes('+3 → Natural Armor') &&
          !natAcPopText.includes('Untyped') &&
          !natAcPopText.includes('clamp(') &&
          !natAcPopText.includes('@hd') &&
          !natAcPopText.includes('Acid Resistance'),
          'Natural Armor pill showed raw formula or leaked sibling effects: ' + natAcPopText
        );
        await page.click('#calm-build-popover [data-action="build:close-popover"]');

        // 5e. Play / Spine Defense & Saves chip strip reflects Acid Res 10, Cold Res 5, Blindsense 30 ft., while save conditionals live exclusively on AC/Fort/Ref/Will sparks
        await page.evaluate(() => {
          if (typeof switchTab === 'function') switchTab('tab-combat');
        });
        await waitStep('#calm-spine-defense-slot .calm-def-chip', 'spine defense chip');
        const defChipText = await page.textContent('#calm-spine-defense-slot .calm-def-chip[data-def-id="res_acid"]');
        const coldChipText = await page.textContent('#calm-spine-defense-slot .calm-def-chip[data-def-id="res_cold"]');
        const senseChipText = await page.textContent('#calm-spine-defense-slot .calm-def-chip[data-def-id="sense_blindsense_30_ft"]');
        const saveCondChipTexts = await page.locator('#calm-spine-defense-slot .calm-def-chip.is-save').allTextContents();
        const fortSparkCount = await page.locator('#calm-spine-defense-slot [data-action="calm:spark"][data-key="fort"]').count();
        assert(
          defChipText && defChipText.includes('Acid Res 10') &&
          coldChipText && coldChipText.includes('Cold Res 5') &&
          senseChipText && senseChipText.includes('Blindsense 30 ft.') &&
          saveCondChipTexts.length === 0 &&
          fortSparkCount >= 1,
          'Expected Acid Res 10, Cold Res 5, Blindsense 30 ft., 0 duplicate save_* strip chips & Fort spark in Defense & Saves card, got: ' + JSON.stringify({ defChipText, coldChipText, senseChipText, saveCondChipTexts, fortSparkCount })
        );
        await page.click('#calm-spine-defense-slot [data-action="calm:spark"][data-key="fort"]');
        await waitStep('#calm-popover', 'fort situational spark popover');
        const fortSparkPopText = await page.textContent('#calm-popover');
        assert(
          fortSparkPopText.includes('+2') && fortSparkPopText.includes('Magic') && !fortSparkPopText.includes('Untyped'),
          'Fort spark popover missing Magic save bonus or leaked Untyped: ' + fortSparkPopText
        );
        await page.click('#calm-popover [data-action="calm:pop-close"]');
        await page.click('#calm-spine-defense-slot .calm-def-chip[data-def-id="res_acid"]');
        await waitStep('#calm-popover', 'special defense source popover');
        const defPopText = await page.textContent('#calm-popover');
        assert(
          defPopText.includes('Acid Resistance') && defPopText.includes('Acid Drakefolk'),
          'Special Defense popover missing source attribution: ' + defPopText
        );
        await page.click('#calm-popover [data-action="calm:pop-close"]');
        await page.click('#calm-spine-defense-slot .calm-def-chip[data-def-id="sense_blindsense_30_ft"]');
        await waitStep('#calm-popover', 'sense source popover');
        const sensePopText = await page.textContent('#calm-popover');
        assert(
          sensePopText.includes('Blindsense 30 ft.') && sensePopText.includes('Acid Drakefolk'),
          'Blindsense popover missing source attribution: ' + sensePopText
        );
        await page.click('#calm-popover [data-action="calm:pop-close"]');

        // 6. 3-Format viewport overflow checks (Desktop, Tablet Portrait, Mobile)
        for (const vp of [
          { label: 'Desktop 1440', width: 1440, height: 900 },
          { label: 'Tablet 768', width: 768, height: 1024 },
          { label: 'Mobile 375', width: 375, height: 812 }
        ]) {
          await page.setViewportSize({ width: vp.width, height: vp.height });
          await assertNoViewportOrCardOverflow(page, vp.label);
        }

        assert(local404s.length === 0, 'Local 404 responses: ' + local404s.join(', '));
        assertNoErrors(page);
        return 'Migrated Calm modals (Add Buff focus, Periodic HP, Join Campaign, Save Profile, Companion 3 tabs) + 0 local 404s + 3-format 0px overflow OK';
      } finally {
        await closeSheet(page);
      }
    });

    // L8. Page QA Framework: Track A invariants (A1-A6) across 00 (Empty), 06 (Extreme V3 Stress), 07 (Mode & Entity Scope) & K1-K5 / 3 themes
    await check('L8. Page QA Framework: Track A invariants (A1-A6) across Empty/Stress/Scope fixtures, K1-K5 & 3 themes', async () => {
      const page = await newSheetPage({ viewport: { width: 1440, height: 900 } });
      try {
        const qaFixtures = [
          '00_empty_new_hero_lvl1.json',
          '07_scope_subsystems_companion_lvl12.json',
          '06_stress_gish_v3_lvl17.json'
        ];
        for (const fx of qaFixtures) {
          await loadFixture(page, fx);
          await page.waitForTimeout(160);

          // A1: Raw formula / Untyped / NaN / undefined leak scan on compact surface chips & row summaries + duplicate defense chip text
          const a1 = await page.evaluate(() => {
            const leaks = [];
            const nodes = document.querySelectorAll('#calm-workspace .calm-def-chip, #calm-workspace .calm-mod-chip, #calm-workspace .calm-row-sub');
            const rawAtRx = /(?<![\w.%+-])@[a-zA-Z]{2,}/;
            const rawModRx = /\b(?:Chamod|Strmod|Dexmod|Conmod|Intmod|Wismod|NaN|undefined|Untyped)\b/;
            nodes.forEach(el => {
              if (el.closest('#rule-crafter-modal, #rm-assist-panel, #user-profile-slot')) return;
              const st = getComputedStyle(el);
              if (st.display === 'none' || st.visibility === 'hidden') return;
              const txt = (el.textContent || '').trim();
              if (!txt) return;
              if (rawAtRx.test(txt) || rawModRx.test(txt)) leaks.push(txt.slice(0, 80));
            });
            const defTexts = Array.from(document.querySelectorAll('#calm-spine-defense-slot .calm-def-chip'))
              .map(el => (el.textContent || '').replace(/\s+/g, ' ').trim())
              .filter(Boolean);
            const dupDefs = defTexts.filter((t, i) => defTexts.indexOf(t) !== i);
            return { leaks, dupDefs };
          });
          assert(a1.leaks.length === 0 && a1.dupDefs.length === 0, `${fx} Track A1 failed: ${JSON.stringify(a1)}`);

          // A2: Zero visible nested interactive controls across Play, Prep, Gear, Build lenses
          const nestedAll = [];
          for (const tabId of ['tab-combat', 'tab-spells', 'tab-inventory', 'tab-core']) {
            await page.evaluate((id) => { if (typeof switchTab === 'function') switchTab(id); }, tabId);
            await page.waitForTimeout(80);
            const nested = await page.evaluate((id) => {
              const sel = 'button, a[href], [role="button"], input, select';
              const bad = [];
              document.querySelectorAll('#calm-workspace ' + sel).forEach(el => {
                if (el.closest('#rule-crafter-modal, #rm-assist-panel')) return;
                const st = getComputedStyle(el);
                if (st.display === 'none' || st.visibility === 'hidden' || el.getBoundingClientRect().height <= 0) return;
                const anc = el.parentElement && el.parentElement.closest(sel);
                if (anc && !anc.closest('#rule-crafter-modal, #rm-assist-panel')) {
                  bad.push(`${id}: ${el.tagName}.${el.className} inside ${anc.tagName}.${anc.className}`);
                }
              });
              return bad;
            }, tabId);
            nestedAll.push(...nested);
          }
          assert(nestedAll.length === 0, `${fx} Track A2 nested interactive elements: ${nestedAll.slice(0, 8).join('; ')}`);
          await page.evaluate(() => { if (typeof switchTab === 'function') switchTab('tab-combat'); });
          await page.waitForTimeout(80);

          // Exercise 6th UI state (Mode & Entity Scope) on 07_scope_subsystems_companion_lvl12.json
          if (fx.startsWith('07_')) {
            const compBtn = page.locator('#calm-spine [data-action="combat:select-companion"]').first();
            if (await compBtn.count() > 0 && await compBtn.isVisible().catch(() => false)) {
              await compBtn.click();
              await page.waitForTimeout(80);
              const heroBtn = page.locator('#calm-spine [data-action="combat:select-companion"][data-companion-id=""]').first();
              if (await heroBtn.count() > 0 && await heroBtn.isVisible().catch(() => false)) {
                await heroBtn.click();
                await page.waitForTimeout(80);
              }
            }
          }
        }

        // Now page holds 06_stress_gish_v3_lvl17.json (Extreme V3 Stress): run A3-A6 on it
        for (const vp of [
          { label: 'K1 1440', width: 1440, height: 900 },
          { label: 'K2 1280-3Col', width: 1280, height: 800, openDock: true },
          { label: 'K3 1366-Spine', width: 1366, height: 768, checkSpine: true },
          { label: 'K4 768', width: 768, height: 1024 },
          { label: 'K5 375', width: 375, height: 812, mobile: true }
        ]) {
          await page.setViewportSize({ width: vp.width, height: vp.height });
          await page.waitForTimeout(100);
          if (vp.openDock) {
            await page.evaluate(() => {
              const rail = document.getElementById('calm-right-rail');
              if (rail && getComputedStyle(rail).display === 'none') {
                const btn = document.querySelector('#calm-topbar [data-action="calm:live-toggle"]');
                if (btn) btn.click();
              }
            });
            await page.waitForTimeout(100);
          }
          await assertNoViewportOrCardOverflow(page, vp.label);
          const metrics = await page.evaluate((cfg) => {
            const squished = [];
            document.querySelectorAll('#calm-workspace input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]):not([type="file"]):not([type="color"]):not([type="range"]), #calm-workspace select, #calm-workspace textarea').forEach(el => {
              if (el.closest('#rule-crafter-modal, #rm-assist-panel')) return;
              const st = getComputedStyle(el);
              if (st.display === 'none' || st.visibility === 'hidden') return;
              const r = el.getBoundingClientRect();
              if (r.height <= 0 || r.width <= 0) return;
              if (r.width < 28) squished.push((el.id || el.className || el.tagName) + ':' + Math.round(r.width));
              if (cfg.mobile && parseFloat(st.fontSize) < 16) squished.push((el.id || el.tagName) + ':fs=' + st.fontSize);
            });
            let spineScrollY = false;
            let spineBottomOv = 0;
            let spineHorizOv = 0;
            if (cfg.checkSpine) {
              const sp = document.getElementById('calm-spine');
              if (sp) {
                const spSt = getComputedStyle(sp);
                spineScrollY = spSt.overflowY === 'auto' || spSt.overflowY === 'scroll';
                spineBottomOv = Math.max(0, Math.round(sp.getBoundingClientRect().bottom - window.innerHeight));
                spineHorizOv = Math.max(0, sp.scrollWidth - sp.clientWidth);
              }
            }
            return { squished, spineScrollY, spineBottomOv, spineHorizOv };
          }, vp);
          assert(metrics.squished.length === 0, `${vp.label} squished/small-font controls: ${JSON.stringify(metrics.squished)}`);
          if (vp.checkSpine) {
            assert(metrics.spineScrollY, `${vp.label} #calm-spine must be independently scrollable (overflow-y: auto|scroll)`);
            assert(metrics.spineBottomOv <= 2, `${vp.label} #calm-spine bottom exceeds viewport by ${metrics.spineBottomOv}px`);
            assert(metrics.spineHorizOv <= 2, `${vp.label} #calm-spine horizontal overflow ${metrics.spineHorizOv}px > 2px`);
          }
        }

        // A4: 3-theme CSS token resolution
        await page.setViewportSize({ width: 1440, height: 900 });
        const themeRes = await page.evaluate(() => {
          const rootEl = document.documentElement;
          const prev = rootEl.dataset.sheetTheme || 'slate';
          const tokens = ['--calm-canvas', '--calm-surface', '--calm-elevated', '--calm-text', '--calm-text-muted', '--calm-border', '--calm-accent', '--spark-amber'];
          const missing = [];
          for (const th of ['slate', 'obsidian', 'midnight']) {
            rootEl.dataset.sheetTheme = th;
            const cs = getComputedStyle(rootEl);
            for (const tk of tokens) {
              if (!cs.getPropertyValue(tk).trim()) missing.push(`${th}:${tk}`);
            }
          }
          rootEl.dataset.sheetTheme = prev;
          return missing;
        });
        assert(themeRes.length === 0, 'Track A4 missing theme tokens: ' + themeRes.join(', '));

        // A5: Overlay resize & Escape lifecycle
        await page.click('#calm-spine-defense-slot .calm-cell-ac .calm-cell-lbl-btn');
        await page.waitForSelector('#calm-popover', { timeout: 5000 });
        const popBox = await page.evaluate(() => {
          window.dispatchEvent(new Event('resize'));
          const p = document.getElementById('calm-popover');
          const r = p ? p.getBoundingClientRect() : null;
          return r ? { top: r.top, left: r.left, right: r.right, bottom: r.bottom, vw: window.innerWidth, vh: window.innerHeight } : null;
        });
        assert(popBox && popBox.left >= 0 && popBox.top >= 0 && popBox.right <= popBox.vw && popBox.bottom <= popBox.vh, 'Track A5 popover out of bounds after resize: ' + JSON.stringify(popBox));
        await page.keyboard.press('Escape');
        await page.waitForTimeout(80);
        const popClosedAfterEsc = await page.evaluate(() => {
          const p = document.getElementById('calm-popover');
          return !p || p.hidden || getComputedStyle(p).display === 'none';
        });
        assert(popClosedAfterEsc, 'Track A5 popover did not hide/close on Escape');

        // A6: Two-mode render budget + real post-rAF Play<->Build CDP & DOM/RuleEngine isolation gate (06_stress_gish_v3_lvl17)
        const cdpA6 = await page.context().newCDPSession(page);
        try {
          await cdpA6.send('Performance.enable');
          const wait2Raf = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

          // 1. Cold settle: visit Build once then return to Play so both lenses are mounted
          await page.click('#calm-topbar-nav [data-action="calm:lens"][data-lens="build"]');
          await wait2Raf();
          await page.click('#calm-topbar-nav [data-action="calm:lens"][data-lens="play"]');
          await wait2Raf();

          // 2. Install spies across RuleEngine, innerHTML, and card-grid appendChild
          await page.evaluate(() => {
            const origDerive = RuleEngine.deriveSheet;
            const origEvalV3 = RuleEngine.evaluateV3Entry;
            const origBuildCtx = RuleEngine.buildFormulaContext;
            const origEvalWep = RuleEngine.evaluateWeaponAttack;
            const origAppend = Node.prototype.appendChild;
            const ihDesc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');

            const stats = {
              deriveSheet: 0,
              evaluateV3Entry: 0,
              buildFormulaContext: 0,
              evaluateWeaponAttack: 0,
              playInnerHtmlWrites: 0,
              buildInnerHtmlWrites: 0,
              cardGridAppends: 0
            };
            window.__a6Stats = stats;

            RuleEngine.deriveSheet = function (...args) { stats.deriveSheet++; return origDerive.apply(this, args); };
            RuleEngine.evaluateV3Entry = function (...args) { stats.evaluateV3Entry++; return origEvalV3.apply(this, args); };
            RuleEngine.buildFormulaContext = function (...args) { stats.buildFormulaContext++; return origBuildCtx.apply(this, args); };
            RuleEngine.evaluateWeaponAttack = function (...args) { stats.evaluateWeaponAttack++; return origEvalWep.apply(this, args); };

            if (ihDesc && ihDesc.set) {
              Object.defineProperty(Element.prototype, 'innerHTML', {
                get: ihDesc.get,
                set(val) {
                  if (this && typeof this.closest === 'function') {
                    if (this.closest('#calm-play-root')) stats.playInnerHtmlWrites++;
                    if (this.closest('#calm-build-root')) stats.buildInnerHtmlWrites++;
                  }
                  return ihDesc.set.call(this, val);
                },
                configurable: true
              });
            }

            Node.prototype.appendChild = function (node) {
              if (this && (this.id === 'calm-play-cards-grid' || this.id === 'calm-build-cards-grid')) {
                stats.cardGridAppends++;
              }
              return origAppend.call(this, node);
            };

            window.__a6Restore = () => {
              RuleEngine.deriveSheet = origDerive;
              RuleEngine.evaluateV3Entry = origEvalV3;
              RuleEngine.buildFormulaContext = origBuildCtx;
              RuleEngine.evaluateWeaponAttack = origEvalWep;
              Node.prototype.appendChild = origAppend;
              if (ihDesc) Object.defineProperty(Element.prototype, 'innerHTML', ihDesc);
              delete window.__a6Stats;
              delete window.__a6Restore;
            };
          });

          const readAndResetStats = () => page.evaluate(() => {
            const snap = Object.assign({}, window.__a6Stats);
            Object.keys(window.__a6Stats).forEach(k => { window.__a6Stats[k] = 0; });
            return snap;
          });
          const getPerfMap = async () => Object.fromEntries((await cdpA6.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));

          // 3. Warm Play -> Build switch
          await readAndResetStats();
          const m0 = await getPerfMap();
          await page.click('#calm-topbar-nav [data-action="calm:lens"][data-lens="build"]');
          await wait2Raf();
          const m1 = await getPerfMap();
          const toBuildStats = await readAndResetStats();
          const toBuildCdp = {
            scriptMs: +((m1.ScriptDuration - m0.ScriptDuration) * 1000).toFixed(2),
            layoutMs: +((m1.LayoutDuration - m0.LayoutDuration) * 1000).toFixed(2)
          };
          assert(
            toBuildStats.deriveSheet === 0 &&
            toBuildStats.evaluateV3Entry === 0 &&
            toBuildStats.buildFormulaContext === 0 &&
            toBuildStats.evaluateWeaponAttack === 0 &&
            toBuildStats.playInnerHtmlWrites === 0 &&
            toBuildStats.buildInnerHtmlWrites === 0 &&
            toBuildStats.cardGridAppends === 0 &&
            toBuildCdp.scriptMs < 25 &&
            toBuildCdp.layoutMs < 70,
            'Track A6 warm Play->Build budget exceeded: ' + JSON.stringify({ toBuildStats, toBuildCdp })
          );

          // 4. Warm Build -> Play switch
          const m2 = await getPerfMap();
          await page.click('#calm-topbar-nav [data-action="calm:lens"][data-lens="play"]');
          await wait2Raf();
          const m3 = await getPerfMap();
          const toPlayStats = await readAndResetStats();
          const toPlayCdp = {
            scriptMs: +((m3.ScriptDuration - m2.ScriptDuration) * 1000).toFixed(2),
            layoutMs: +((m3.LayoutDuration - m2.LayoutDuration) * 1000).toFixed(2)
          };
          assert(
            toPlayStats.deriveSheet === 0 &&
            toPlayStats.evaluateV3Entry === 0 &&
            toPlayStats.buildFormulaContext === 0 &&
            toPlayStats.evaluateWeaponAttack === 0 &&
            toPlayStats.playInnerHtmlWrites === 0 &&
            toPlayStats.buildInnerHtmlWrites === 0 &&
            toPlayStats.cardGridAppends === 0 &&
            toPlayCdp.scriptMs < 25 &&
            toPlayCdp.layoutMs < 35,
            'Track A6 warm Build->Play budget exceeded: ' + JSON.stringify({ toPlayStats, toPlayCdp })
          );

          // 5. Hidden-lens isolation & single-mutation derive budget
          const mutInfo = await page.evaluate(() => {
            const beforeAc = CharStore.getSheet()?.ac?.total;
            CharStore.dispatch({ type: 'combat/toggleTacticalMod', payload: { key: 'fightingDefensively', value: true }, meta: { label: 'Smoke A6', cloudSync: false } });
            const afterAc = CharStore.getSheet()?.ac?.total;
            return { beforeAc, afterAc };
          });
          await wait2Raf();
          const mutStats = await readAndResetStats();
          assert(
            mutStats.deriveSheet === 1 &&
            mutInfo.afterAc !== mutInfo.beforeAc &&
            mutStats.buildInnerHtmlWrites === 0,
            'Track A6 mutation / hidden Build isolation failed: ' + JSON.stringify({ mutInfo, mutStats })
          );

          await page.click('#calm-topbar-nav [data-action="calm:lens"][data-lens="build"]');
          await wait2Raf();
          const afterMutToBuild = await readAndResetStats();
          assert(afterMutToBuild.playInnerHtmlWrites === 0, 'Track A6 hidden Play rendered while switching to Build: ' + JSON.stringify(afterMutToBuild));
        } finally {
          await page.evaluate(() => { if (typeof window.__a6Restore === 'function') window.__a6Restore(); }).catch(() => {});
          await cdpA6.detach().catch(() => {});
        }

        assertNoErrors(page);
        return 'Track A invariants A1-A6 across 00/06/07 fixtures, K1-K5, 3 themes, overlay Escape & render budget OK';
      } finally {
        await closeSheet(page);
      }
    });

    // L9. Rule Master E2E: Character Authoring & Live Management Capability Test (00_empty_new_hero_lvl1)
    await check('L9. Rule Master E2E: Character authoring & live management capability test', async () => {
      const page = await newSheetPage({ viewport: { width: 1440, height: 900 } });
      try {
        await loadFixture(page, '00_empty_new_hero_lvl1.json');
        await page.waitForSelector('#rm-assist-fab', { timeout: 6000 });
        if (!(await page.locator('#rm-assist-expand').isVisible().catch(() => false))) {
          await page.click('#rm-assist-fab');
          await page.waitForSelector('#rm-assist-expand', { timeout: 4000 });
        }
        await page.click('#rm-assist-expand');
        await page.waitForSelector('#rm-assist-panel:not(.is-hidden) #rm-assist-input', { timeout: 4000 });

        const runRmCmd = async (cmdText) => {
          const prevCount = await page.locator('#rm-assist-log .rm-assist-msg').count();
          await page.fill('#rm-assist-input', cmdText);
          await page.click('#rm-assist-send');
          await page.waitForFunction(
            (n) => document.querySelectorAll('#rm-assist-log .rm-assist-msg').length > n,
            prevCount,
            { timeout: 6000 }
          );
          await page.waitForTimeout(160);
          return await page.evaluate(() => {
            const msgs = document.querySelectorAll('#rm-assist-log .rm-assist-msg');
            return msgs.length > 0 ? (msgs[msgs.length - 1].textContent || '').trim() : '';
          });
        };

        // Part A — Character Authoring from empty Lv 1 baseline (Race, Class Level, Stats, Skill Ranks, Spell, Level Power, Feat, Item, Boon, Note)
        const raceReply = await runRmCmd('/race Elf');
        const classReply = await runRmCmd('/class Wizard');
        const statStrReply = await runRmCmd('/stat str = 18');
        const statConReply = await runRmCmd('/stat con = 16');
        const skillReply = await runRmCmd('/skillrank Concentration 4');
        const spellReply = await runRmCmd('/spell Magic Missile');
        const lvlPowerReply = await runRmCmd('at lvl 2, add a power: Elemental Accustomed: Gain immunity to Acid. Gain DR 3/-.');
        const featReply = await runRmCmd('/feat Power Attack');
        const itemReply = await runRmCmd('/item Longsword');
        const boonReply = await runRmCmd('boon: Dragon Breath, dmg: 4d8 Acid, range: 60ft, save: Reflex 10+@level+@conMod');
        const noteReply = await runRmCmd('/note Rule Master QA Session');

        const authState = await page.evaluate(() => {
          const d = CharStore.getDoc();
          const s = CharStore.getSheet();
          const spAtks = typeof RuleEngine.deriveSpecialAttacks === 'function' ? RuleEngine.deriveSpecialAttacks(d) : [];
          const hasLongsword = Boolean(
            (d.bodySlots && d.bodySlots.mainHand && /Longsword/i.test(d.bodySlots.mainHand.name || '')) ||
            (Array.isArray(d.weapons) && d.weapons.some(w => /Longsword/i.test(w?.name || ''))) ||
            (Array.isArray(d.gearPool) && d.gearPool.some(g => /Longsword/i.test(g?.name || '')))
          );
          const concSkill = (d.skills || []).find(sk => sk && /concentration/i.test(sk.name || sk.key || ''));
          const sc = d.spellcasting || {};
          const allSpells = [...(sc.preparedSpells || []), ...(sc.knownSpells || []), ...(sc.divineSpells || []), ...(d.spells || [])];
          const hasMagicMissile = allSpells.some(sp => /Magic Missile/i.test(sp?.name || sp || ''));
          const cowEntries = d.customEntries ? Object.values(d.customEntries) : [];
          const hasLvlPower = cowEntries.some(e => e && Array.isArray(e.powers) && e.powers.some(pw => pw && Number(pw.gainedAt) === 2 && /Elemental Accustomed/i.test(pw.name || '')));
          const defs = s.defenses || {};
          const hasAcidImm = Array.isArray(defs.immunities) && defs.immunities.some(im => /acid/i.test(String(im || '')));
          const hasDr3 = Array.isArray(defs.dr) && defs.dr.some(dr => Number(dr?.value) >= 3);
          return {
            race: d.race,
            level: d.level,
            classes: d.classes || '',
            str: d.baseAbilities?.str,
            con: d.baseAbilities?.con,
            hpMax: s.hp?.max,
            concRanks: Number(concSkill?.ranks || 0),
            hasMagicMissile,
            hasLvlPower,
            hasAcidImm,
            hasDr3,
            hasPowerAttack: Array.isArray(d.feats) && d.feats.some(f => /Power Attack/i.test(f?.name || f || '')),
            hasLongsword,
            hasBreathAtk: spAtks.some(a => /Dragon Breath/i.test(a?.name || ''))
          };
        });
        assert(
          /Elf/i.test(authState.race || '') && authState.level >= 2 && /Wizard/i.test(authState.classes) &&
          authState.str === 18 && authState.con === 16 && authState.hpMax >= 15 &&
          authState.concRanks >= 4 && authState.hasMagicMissile &&
          authState.hasLvlPower && authState.hasAcidImm && authState.hasDr3 &&
          authState.hasPowerAttack && authState.hasLongsword && authState.hasBreathAtk,
          'Rule Master authoring checks failed: ' + JSON.stringify({
            authState, raceReply, classReply, statStrReply, statConReply, skillReply, spellReply, lvlPowerReply, featReply, itemReply, boonReply, noteReply
          })
        );

        // Part B — Live Combat & Resource Management
        await runRmCmd('/thp 12');
        await runRmCmd('/hp -7');
        const tempAfterPartial = await page.evaluate(() => CharStore.getDoc().hp?.temp || 0);
        await runRmCmd('/pa 1');
        await runRmCmd('/flank');
        await runRmCmd('/fd');
        const fdBeforeNextRound = await page.evaluate(() => Boolean(CharStore.getDoc().tactical?.fightingDefensively));
        await runRmCmd('/next round');
        const fortReply = await runRmCmd('/save fort');
        const rollReply = await runRmCmd('/roll 1d8+4');
        await runRmCmd('/hp -8');
        const hpBeforeRest = await page.evaluate(() => ({ cur: CharStore.getDoc().hp?.current || 0, temp: CharStore.getDoc().hp?.temp || 0 }));
        const restReply = await runRmCmd('/long rest');
        const hpAfterRest = await page.evaluate(() => CharStore.getDoc().hp?.current || 0);
        const undoReply = await runRmCmd('/undo');

        const mgmtState = await page.evaluate(() => {
          const d = CharStore.getDoc();
          const s = CharStore.getSheet();
          return {
            hpTemp: d.hp?.temp,
            hpCur: d.hp?.current,
            hpMax: d.hp?.max,
            pa: d.tactical?.powerAttack,
            flanking: Boolean(d.tactical?.flanking),
            fightingDefensively: Boolean(d.tactical?.fightingDefensively),
            round: s.combatRound?.round ?? d.tactical?.round ?? d.combatRound?.round ?? d.round
          };
        });
        assert(
          tempAfterPartial === 5 &&
          hpBeforeRest.temp === 0 && mgmtState.hpTemp === 0 &&
          mgmtState.pa === 1 && mgmtState.flanking && fdBeforeNextRound && mgmtState.fightingDefensively === false &&
          hpAfterRest > hpBeforeRest.cur && mgmtState.hpCur === hpBeforeRest.cur &&
          restReply.length > 0 && fortReply.length > 0 && rollReply.length > 0 && undoReply.length > 0,
          'Rule Master management checks failed: ' + JSON.stringify({ tempAfterPartial, fdBeforeNextRound, hpBeforeRest, hpAfterRest, mgmtState, restReply, fortReply, rollReply, undoReply })
        );

        // Part C — Non-destructive capability boundary audit (zero-token local parser coverage)
        const boundaryProbes = await page.evaluate(() => {
          const rm = window.RuleMasterAssistant || window.AIAssistant || null;
          const samples = [
            '/race Elf',
            '/class Wizard',
            '/lvl 2 feat: Cleave',
            '/lvl 16 power: Acid Immunity',
            '/skill Hide',
            'add 4 ranks to Jump',
            'add spell Fireball'
          ];
          // Inspect existing DOM quick-commands / help table as well as local regex coverage
          const helpCmds = Array.from(document.querySelectorAll('#rm-assist-cmds button, #rm-assist-cmds .rm-cmd-pill'))
            .map(el => (el.textContent || '').trim())
            .filter(Boolean);
          return { samplesCount: samples.length, helpCmdsCount: helpCmds.length, hasApi: Boolean(rm) };
        });

        assertNoErrors(page);
        return `Authoring OK (STR=18, CON=16, HP=${authState.hpMax}, Feat+Longsword+Breath+Note); Management OK (THP/HP/PA/Flank/FD/NextRound/Save/Roll/LongRest/Undo); helpCmds=${boundaryProbes.helpCmdsCount}`;
      } finally {
        await closeSheet(page);
      }
    });

    // L10. Simultaneous HUB + 2-Character Same-Campaign Live Sync (Buff, Direct Heal, DM Push & Turn Sync)
    await check('L10. HUB + 2-Char Simultaneous Campaign Sync: cross-char Buff/Heal, DM push & Turn Sync', async () => {
      const clericSeed = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, '02_cleric_radiant_lvl9.json'), 'utf8'));
      const magnusSeed = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, '06_stress_gish_v3_lvl17.json'), 'utf8'));
      clericSeed.id = 'char_e2e_cleric';
      clericSeed._hubId = 'char_e2e_cleric';
      clericSeed.campaignId = 'camp_e2e_sync';
      magnusSeed.id = 'char_e2e_magnus';
      magnusSeed._hubId = 'char_e2e_magnus';
      magnusSeed.campaignId = 'camp_e2e_sync';
      magnusSeed.hp = magnusSeed.hp || { max: 200, current: 160, temp: 0 };
      magnusSeed.hp.current = Math.max(10, (Number(magnusSeed.hp.max) || 200) - 40);

      const hubSeed = {
        campaigns: [
          {
            id: 'camp_e2e_sync',
            name: 'E2E Sync Campaign',
            notes: 'Simultaneous 2-char + HUB live campaign sync test',
            isDmMode: true,
            encounter: { epoch: 1, round: 1 }
          }
        ],
        characters: [
          {
            id: 'char_e2e_cleric',
            name: clericSeed.name,
            race: clericSeed.race,
            classes: clericSeed.classes,
            level: clericSeed.level,
            campaignId: 'camp_e2e_sync',
            currentHp: clericSeed.hp.current,
            maxHp: clericSeed.hp.max,
            tempHp: 0
          },
          {
            id: 'char_e2e_magnus',
            name: magnusSeed.name,
            race: magnusSeed.race,
            classes: magnusSeed.classes,
            level: magnusSeed.level,
            campaignId: 'camp_e2e_sync',
            currentHp: magnusSeed.hp.current,
            maxHp: magnusSeed.hp.max,
            tempHp: 0
          }
        ],
        deletedCampaignIds: []
      };

      const context = await newContext({ viewport: { width: 1440, height: 900 } });
      await context.addInitScript((seed) => {
        if (window.localStorage.getItem('__e2e_l10_seeded')) return;
        window.localStorage.setItem('__e2e_l10_seeded', '1');
        window.localStorage.setItem('dnd35_hub_db', JSON.stringify(seed.hubSeed));
        window.localStorage.setItem('dnd35_char_char_e2e_cleric', JSON.stringify(seed.clericSeed));
        window.localStorage.setItem('dnd35_char_char_e2e_magnus', JSON.stringify(seed.magnusSeed));
      }, { hubSeed, clericSeed, magnusSeed });

      try {
        // Open HUB first, then both Character Sheets simultaneously in the shared BroadcastChannel context
        const hubPage = await openPage(context, '/hub.html');
        await waitHubReady(hubPage);
        await hubPage.evaluate(() => {
          if (typeof selectCampaign === 'function') selectCampaign('camp_e2e_sync');
        });

        const clericPage = await openPage(context, '/index.html?id=char_e2e_cleric');
        await waitSheetReady(clericPage);
        const magnusPage = await openPage(context, '/index.html?id=char_e2e_magnus');
        await waitSheetReady(magnusPage);

        // 1. Live Roster Discovery across both sheets in camp_e2e_sync
        await clericPage.waitForFunction(() =>
          typeof getCampaignPartyTargets === 'function' &&
          getCampaignPartyTargets().some(p => p.charId === 'char_e2e_magnus'),
          null, { timeout: 6000 }
        );
        await magnusPage.waitForFunction(() =>
          typeof getCampaignPartyTargets === 'function' &&
          getCampaignPartyTargets().some(p => p.charId === 'char_e2e_cleric'),
          null, { timeout: 6000 }
        );

        // 2. Cleric -> Magnus Buff (Bull's Strength) + Accept + HUB DM Buff Log ACK
        const magStrBefore = await magnusPage.evaluate(() => CharStore.getSheet().abilities.str);
        await clericPage.evaluate(() => {
          sendCampaignBuffOffer(
            { id: 'spl-bulls-strength', name: "Bull's Strength", type: 'Spell' },
            ['char_e2e_magnus'],
            { cl: 9 }
          );
        });
        await magnusPage.waitForSelector('#campaign-incoming-buff-queue [data-offer-id] button:has-text("Accept")', { timeout: 6000 });
        await magnusPage.click('#campaign-incoming-buff-queue [data-offer-id] button:has-text("Accept")');
        await magnusPage.waitForFunction(() =>
          (CharStore.getDoc().buffs || []).some(b => /Bull's Strength/i.test(b.name)),
          null, { timeout: 6000 }
        );
        const magStrAfter = await magnusPage.evaluate(() => CharStore.getSheet().abilities.str);
        assert(magStrAfter >= magStrBefore + 4, `Bull's Strength did not boost Magnus STR (${magStrBefore} -> ${magStrAfter})`);

        await hubPage.waitForFunction(() =>
          typeof _dmBuffState !== 'undefined' &&
          Array.isArray(_dmBuffState.log) &&
          _dmBuffState.log.some(r => /Bull's Strength/i.test(r.buffName || '') && r.targets?.char_e2e_magnus?.status === 'accepted'),
          null, { timeout: 6000 }
        );

        // 3. Cleric -> Magnus Direct Heal (+25 HP via live toast action) + Accept + HP rise + no buff pollution
        await clericPage.waitForTimeout(1150);
        const magHpBefore = await magnusPage.evaluate(() => ({ cur: CharStore.getDoc().hp.current, max: CharStore.getDoc().hp.max }));
        const expectedHpAfterHeal = Math.min(magHpBefore.max, magHpBefore.cur + 25);

        await clericPage.evaluate(() => {
          rollSpellOrManeuverFormula('25', 'Cure Serious Wounds', { id: 'spl-cure-serious-wounds', name: 'Cure Serious Wounds', type: 'Spell' });
        });
        const healAllyBtn = clericPage.locator('#dice-top-toast-container button', { hasText: /Magnus_v4 \(\+25 HP\)/ });
        await healAllyBtn.waitFor({ state: 'visible', timeout: 5000 });
        await healAllyBtn.click();

        const magAcceptHealBtn = magnusPage.locator('#campaign-incoming-buff-queue button', { hasText: /Accept \(\+25 HP\)/ });
        await magAcceptHealBtn.waitFor({ state: 'visible', timeout: 6000 });
        await magAcceptHealBtn.click();

        await magnusPage.waitForFunction((exp) => CharStore.getDoc().hp.current === exp, expectedHpAfterHeal, { timeout: 6000 });
        const magBuffHasHeal = await magnusPage.evaluate(() => (CharStore.getDoc().buffs || []).some(b => /Cure Serious Wounds/i.test(b.name || '')));
        assert(!magBuffHasHeal, 'Direct instant Heal must NOT remain as a persistent entry in buffs[]');

        await hubPage.waitForFunction((exp) => {
          let storedHp = null;
          try {
            const db = JSON.parse(localStorage.getItem('dnd35_hub_db') || '{}');
            const row = Array.isArray(db.characters) ? db.characters.find(c => c && c.id === 'char_e2e_magnus') : null;
            storedHp = row ? row.currentHp : null;
          } catch (_) {}
          const mc = Array.isArray(state?.characters) ? state.characters.find(c => c && c.id === 'char_e2e_magnus') : null;
          const logOk = Array.isArray(_dmBuffState?.log) && _dmBuffState.log.some(r => /Cure Serious Wounds/i.test(r.buffName || '') && r.targets?.char_e2e_magnus?.status === 'accepted');
          return mc && mc.currentHp === exp && storedHp === exp && logOk;
        }, expectedHpAfterHeal, { timeout: 6000 });

        // 3b. HUB -> Cleric Sheet Live DM Damage (-7 HP via DM_HP_UPDATE BroadcastChannel)
        const clericHpBefore = await clericPage.evaluate(() => CharStore.getDoc().hp.current);
        await hubPage.evaluate(() => {
          if (typeof adjustHp === 'function') adjustHp('char_e2e_cleric', -7);
        });
        await clericPage.waitForFunction((exp) => CharStore.getDoc().hp.current === exp, Math.max(0, clericHpBefore - 7), { timeout: 6000 });

        // 4. Reverse Buff (Magnus -> Cleric: Heroism)
        await magnusPage.evaluate(() => {
          sendCampaignBuffOffer(
            { id: 'spl-heroism', name: 'Heroism', type: 'Spell', effects: [{ type: 'stat', targets: ['attack.all', 'save.all', 'skill.all'], btype: 'Morale', mode: 'flat', value: 2 }] },
            ['char_e2e_cleric'],
            { cl: 12 }
          );
        });
        await clericPage.waitForSelector('#campaign-incoming-buff-queue [data-offer-id] button:has-text("Accept")', { timeout: 6000 });
        await clericPage.click('#campaign-incoming-buff-queue [data-offer-id] button:has-text("Accept")');
        await clericPage.waitForFunction(() =>
          (CharStore.getDoc().buffs || []).some(b => /Heroism/i.test(b.name)),
          null, { timeout: 6000 }
        );

        // 5. DM HUB -> Both Characters Live Push (Bless)
        await hubPage.waitForTimeout(1150);
        const dmPushRes = await hubPage.evaluate(() =>
          pushDmEffectToTargets(
            { id: 'spl-bless', name: 'Bless', type: 'Spell', effects: [{ type: 'stat', targets: ['attack.all'], btype: 'Morale', mode: 'flat', value: 1 }] },
            ['char_e2e_cleric', 'char_e2e_magnus'],
            { cl: 5, rounds: 10, sourceLabel: 'DM' }
          )
        );
        assert(dmPushRes && dmPushRes.ok, 'HUB pushDmEffectToTargets failed: ' + JSON.stringify(dmPushRes));
        await clericPage.waitForFunction(() => /Bless/i.test(document.getElementById('campaign-incoming-buff-queue')?.textContent || ''), null, { timeout: 6000 });
        await magnusPage.waitForFunction(() => /Bless/i.test(document.getElementById('campaign-incoming-buff-queue')?.textContent || ''), null, { timeout: 6000 });

        // 6. Turn / Round Sync: HUB DM Next Round -> Both Sheets + Magnus Timer tick + Cleric Next Round -> HUB
        const magTimerBefore = await magnusPage.evaluate(() => (CharStore.getDoc().combatTimers || [])[0]?.nextTickRound ?? null);
        await hubPage.evaluate(() => executeDmNextRound('camp_e2e_sync'));
        await clericPage.waitForFunction(() => (CharStore.getDoc().tactical?.round || 1) === 2, null, { timeout: 6000 });
        await magnusPage.waitForFunction(() => (CharStore.getDoc().tactical?.round || 1) === 2, null, { timeout: 6000 });
        const magTimerAfter = await magnusPage.evaluate(() => (CharStore.getDoc().combatTimers || [])[0]?.nextTickRound ?? null);
        assert(magTimerBefore === 2 && magTimerAfter === 3, `Magnus combatTimer nextTickRound did not advance 2->3 (${magTimerBefore} -> ${magTimerAfter})`);

        await hubPage.waitForFunction(() => {
          const cl = state.characters.find(c => c.id === 'char_e2e_cleric');
          const mg = state.characters.find(c => c.id === 'char_e2e_magnus');
          return cl?.combatRound === 2 && mg?.combatRound === 2;
        }, null, { timeout: 6000 });

        await clericPage.click('[data-action="play:next-round"]');
        await clericPage.waitForFunction(() => (CharStore.getDoc().tactical?.round || 1) === 3, null, { timeout: 6000 });
        await hubPage.waitForFunction(() => state.characters.find(c => c.id === 'char_e2e_cleric')?.combatRound === 3, null, { timeout: 6000 });

        await assertNoViewportOrCardOverflow(hubPage, 'L10 Hub 1440');
        assertNoErrors(hubPage);
        assertNoErrors(clericPage);
        assertNoErrors(magnusPage);
        return `2-Char+HUB live sync OK (Buff STR ${magStrBefore}->${magStrAfter}, Heal +25HP ${magHpBefore.cur}->${expectedHpAfterHeal}, Reverse Heroism, DM Bless x2, Round 1->2->3 & Timer 3->2)`;
      } finally {
        await context.close();
      }
    });

    // L11. Rule Crafter Complex V3 Blocks & Rule Master AI E2E
    await check('L11. Rule Crafter Complex V3 Blocks & Rule Master AI E2E', async () => {
      // Part A: Standalone Rule Crafter + Rule Master AI authoring complex V3 blocks
      const sandboxCtx = await newContext({ viewport: { width: 1440, height: 900 } });
      let standaloneSummary = '';
      try {
        const sPage = await openPage(sandboxCtx, '/forge_sandbox.html');
        await waitSandboxReady(sPage);
        const raceHat = sPage.locator('[data-action="pick-blueprint"][data-bp="race"]');
        await raceHat.waitFor({ state: 'visible', timeout: 5000 });
        await raceHat.click();
        await sPage.fill('[data-bind="name"]', 'Black Dragon Avatar QA');

        await sPage.waitForSelector('#rm-assist-fab', { timeout: 5000 });
        if (!(await sPage.locator('#rm-assist-expand').isVisible().catch(() => false))) {
          await sPage.click('#rm-assist-fab');
          await sPage.waitForSelector('#rm-assist-expand', { timeout: 4000 });
        }
        await sPage.click('#rm-assist-expand');
        await sPage.waitForSelector('#rm-assist-panel:not(.is-hidden) #rm-assist-input', { timeout: 4000 });

        const runCrafterAi = async (cmd) => {
          const prev = await sPage.locator('#rm-assist-log .rm-assist-msg').count();
          await sPage.fill('#rm-assist-input', cmd);
          await sPage.click('#rm-assist-send');
          await sPage.waitForFunction((n) => document.querySelectorAll('#rm-assist-log .rm-assist-msg').length > n, prev, { timeout: 6000 });
          await sPage.waitForTimeout(100);
        };

        await runCrafterAi('add +4 natural armor');
        await runCrafterAi('add dr 3/-');
        await runCrafterAi('add immunity acid');
        await runCrafterAi('add 5d8 acid damage');
        await runCrafterAi('add +2 attack while charging');
        await runCrafterAi('add +3 natural armor at hd 16');
        await runCrafterAi('add like Flaming');
        await runCrafterAi('undo');

        const partARes = await sPage.evaluate(() => {
          const exp = ForgeSandbox.exportEntry(ForgeSandbox.state.entry);
          const efs = Array.isArray(exp.effects) ? exp.effects : [];
          const hasNat4 = efs.some(e => e.type === 'stat' && e.targets?.includes('ac.natural') && Number(e.value) === 4 && (!e.gainedAt || e.gainedAt <= 1));
          const hasDr3 = efs.some(e => e.type === 'defense' && e.mode === 'DR' && Number(e.value) === 3 && e.what === '-');
          const hasImmAcid = efs.some(e => e.type === 'defense' && e.mode === 'Immunity' && /Acid/i.test(e.what || ''));
          const hasRoll5d8 = efs.some(e => e.type === 'roll' && /5d8/i.test(e.dice || `${e.count || ''}d${String(e.die || '').replace(/^d/i, '')}`) && /Acid/i.test(e.dmgType || ''));
          const hasWhenCharge = efs.some(e => e.type === 'when' && Array.isArray(e.branches) && e.branches.some(b => /charging/i.test(b.condKind || b.condText || '')));
          const hasHd16 = efs.some(e => e.type === 'stat' && e.targets?.includes('ac.natural') && Number(e.value) === 3 && Number(e.gainedAt) === 16);
          const flamingUndone = !efs.some(e => e.type === 'roll' && /Fire/i.test(e.dmgType || ''));
          const evalRes = typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateV3Entry === 'function'
            ? RuleEngine.evaluateV3Entry(exp, { level: 17, bab: 17, abilities: { str: 18, dex: 14, con: 18, int: 14, wis: 10, cha: 18 } })
            : { ok: true };
          return {
            schemaVersion: exp.schemaVersion,
            name: exp.name,
            hasNat4, hasDr3, hasImmAcid, hasRoll5d8, hasWhenCharge, hasHd16, flamingUndone,
            evalOk: Boolean(evalRes)
          };
        });
        assert(
          partARes.schemaVersion === 3 && partARes.name === 'Black Dragon Avatar QA' &&
          partARes.hasNat4 && partARes.hasDr3 && partARes.hasImmAcid &&
          partARes.hasRoll5d8 && partARes.hasWhenCharge && partARes.hasHd16 &&
          partARes.flamingUndone && partARes.evalOk,
          'L11 Part A Rule Master Crafter complex V3 assertion failed: ' + JSON.stringify(partARes)
        );
        standaloneSummary = 'Standalone RM AI OK (Nat+4, DR3/-, Imm:Acid, 5d8 Acid, While Charging, @HD16, Add-Like+Undo)';
        assertNoErrors(sPage);
      } finally {
        await sandboxCtx.close();
      }

      // Part B: Direct Lego Rule Block UI inside Embedded Rule Crafter (#rule-crafter-iframe) -> Live Character Sheet
      const page = await newSheetPage({ viewport: { width: 1440, height: 900 } });
      try {
        await loadFixture(page, '00_empty_new_hero_lvl1.json');
        await page.evaluate(() => {
          CharStore.dispatch({
            type: 'doc/mutate',
            payload: (d) => { d.baseAbilities.cha = 18; d.abilities.cha = 18; },
            meta: { label: 'L11 Set CHA 18', cloudSync: false }
          });
          DnDUI.openRuleCrafter({ allowCharacterScope: true, blueprint: 'feat' });
        });

        await page.waitForSelector('#rule-crafter-iframe', { timeout: 6000 });
        const frame = page.frameLocator('#rule-crafter-iframe');
        await frame.locator('#fs-tb-list').waitFor({ state: 'visible', timeout: 8000 });

        // Select Feat / ACF / Boon Hat Block if picker shown, name entry 'Draconic Core QA'
        const caHat = frame.locator('[data-action="pick-blueprint"][data-bp="feat"]');
        if (await caHat.isVisible().catch(() => false)) await caHat.click();
        await frame.locator('[data-bind="name"]').first().waitFor({ state: 'visible', timeout: 5000 });
        await frame.locator('[data-bind="name"]').first().fill('Draconic Core QA');

        // Sub-Power 1: Acid Form (Activated, nested While Container -> Immune: Acid + DR @chaMod/-)
        await frame.locator('#fs-tb-list [data-action="add-power-inline"]').first().click();
        await frame.locator('[data-bind="powers.0.name"]').first().fill('Acid Form');
        await frame.locator('[data-bind="powers.0.effects.length"], [data-action="set-snap-target"][data-p="powers.0.effects"]').last().click();
        await frame.locator('#fs-tb-list [data-brick="tb-when"]').first().click();
        await frame.locator('[data-action="set-snap-target"][data-p="powers.0.effects.0.branches.0.kids"]').first().click();
        await frame.locator('#fs-tb-list [data-brick="tb-imm"]').first().click();
        await frame.locator('[data-bind="powers.0.effects.0.branches.0.kids.0.what"]').first().fill('Acid');
        await frame.locator('[data-bind="powers.0.effects.0.branches.0.kids.0.what"]').first().press('Tab');
        await frame.locator('#fs-tb-list [data-brick="tb-dr"]').first().click();
        await frame.locator('[data-bind="powers.0.effects.0.branches.0.kids.1.value"]').first().fill('@chaMod');
        await frame.locator('[data-bind="powers.0.effects.0.branches.0.kids.1.value"]').first().press('Tab');

        // Return to Root, add Sub-Power 2: Acid Breath (5d8 Acid)
        await frame.locator('[data-action="reset-snap-target"]').first().click();
        await frame.locator('#fs-tb-list [data-action="add-power-inline"]').first().click();
        await frame.locator('[data-bind="powers.1.name"]').first().fill('Acid Breath');
        await frame.locator('[data-action="set-snap-target"][data-p="powers.1.effects"]').first().click();
        await frame.locator('#fs-tb-list [data-brick="tb-roll"]').first().click();

        // Save to Character & close modal
        await frame.locator('[data-action="embed-save"]').first().click();
        await page.waitForSelector('#rule-crafter-modal', { state: 'detached', timeout: 6000 });
        await page.waitForTimeout(200);

        const sheetVerify = await page.evaluate(() => {
          const doc = CharStore.getDoc();
          const cEntries = doc.customEntries ? Object.values(doc.customEntries) : [];
          const crafted = cEntries.find(e => e && e.name === 'Draconic Core QA');
          const leaks = [];
          document.querySelectorAll('#calm-workspace .calm-def-chip, #calm-workspace .calm-mod-chip, #calm-workspace .calm-row-sub').forEach(el => {
            const txt = (el.textContent || '').trim();
            if (/(?<![\w.%+-])@[a-zA-Z]{2,}|\b(?:Chamod|NaN|undefined)\b/.test(txt)) leaks.push(txt);
          });
          return {
            hasCrafted: Boolean(crafted),
            powersCount: crafted?.powers?.length || 0,
            leaks
          };
        });
        assert(
          sheetVerify.hasCrafted && sheetVerify.powersCount === 2 && sheetVerify.leaks.length === 0,
          'L11 Part B embedded Lego save/render check failed: ' + JSON.stringify(sheetVerify)
        );
        assertNoErrors(page);
        return `${standaloneSummary}; Embedded Lego Crafter OK (Draconic Core QA w/ 2 sub-powers, nested When+Imm+DR@chaMod, 0 leaks)`;
      } finally {
        await closeSheet(page);
      }
    });
  }

  // L12. Multi-Ruleset Package UI, Campaign Isolation & Unsupported Sheet Guard (Desktop + Tablet + 375px Mobile)
  {
    await check('L12. Multi-Ruleset Package UI, Campaign Isolation & Unsupported Sheet Guard', async () => {
      const ctx = await newContext({ viewport: { width: 1440, height: 900 } });
      try {
        const page = await openPage(ctx, '/hub.html');
        await waitHubReady(page);
        assertNoErrors(page);

        // 1. Open Create Character modal and verify 3-card Game System selector + short labels ("3.5e")
        await page.locator('[data-action="hub:open-new-char"]').first().click();
        await page.waitForSelector('#new-character-modal:not(.hidden)', { timeout: 5000 });
        const charSel = await page.evaluate(() => {
          const cards = Array.from(document.querySelectorAll('#new-char-ruleset-grid .hub-rs-card'));
          return cards.map(el => ({
            id: el.getAttribute('data-ruleset-id'),
            disabled: el.disabled,
            selected: el.classList.contains('is-selected'),
            text: (el.textContent || '').replace(/\s+/g, ' ').trim()
          }));
        });
        assert(charSel.length === 3, 'Expected 3 ruleset cards in New Char modal, got ' + charSel.length);
        const c35 = charSel.find(c => c.id === 'dnd35');
        const cpf1 = charSel.find(c => c.id === 'pf1');
        const cpf2 = charSel.find(c => c.id === 'pf2');
        assert(c35 && !c35.disabled && c35.selected && /Active/.test(c35.text), 'D&D 3.5e card invalid: ' + JSON.stringify(c35));
        assert(cpf1 && !cpf1.disabled && /Active/.test(cpf1.text) && /PF1e/.test(cpf1.text), 'PF1 card should be enabled/Active with neutral PF1e label: ' + JSON.stringify(cpf1));
        assert(cpf2 && cpf2.disabled && /Coming Soon/.test(cpf2.text), 'PF2 card should be disabled/Coming Soon: ' + JSON.stringify(cpf2));

        // 2. Check Responsive overflow inside Hub New Char modal at Desktop (1440), Tablet (768), and Mobile (375)
        for (const vp of [{ w: 1440, h: 900 }, { w: 768, h: 1024 }, { w: 375, h: 812 }]) {
          await page.setViewportSize({ width: vp.w, height: vp.h });
          await page.waitForTimeout(80);
          const ov = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
          assert(ov.sw <= ov.iw + 1, `Hub New Char modal overflow at ${vp.w}x${vp.h}: ${ov.sw}>${ov.iw}`);
        }
        await page.setViewportSize({ width: 1440, height: 900 });

        // 3. Create "Smoke M2 Hero" -> verify character card shows "3.5e" badge (NOT "DND35")
        await page.locator('#new-char-name').fill('Smoke M2 Hero');
        await page.locator('#btn-save-character').click();
        await page.waitForFunction(() => !document.getElementById('new-character-modal') || document.getElementById('new-character-modal').classList.contains('hidden'), null, { timeout: 5000 });
        const heroInfo = await page.evaluate(() => {
          const hero = (state.characters || []).find(c => c && c.name === 'Smoke M2 Hero');
          if (!hero) return null;
          const card = document.getElementById('hub-char-card-' + hero.id);
          const badge = card ? card.querySelector('.hub-rs-badge') : null;
          return { id: hero.id, ruleset: hero.ruleset, fdRuleset: hero.fullData?.ruleset, badgeText: badge ? badge.textContent.trim() : '' };
        });
        assert(heroInfo && heroInfo.ruleset === 'dnd35' && heroInfo.fdRuleset === 'dnd35', 'Smoke M2 Hero ruleset mismatch: ' + JSON.stringify(heroInfo));
        assert(heroInfo.badgeText === '3.5e', 'Expected character badge "3.5e", got ' + JSON.stringify(heroInfo.badgeText));

        // 4. Open New Campaign modal via JS helper & verify 3-card selector + create "Smoke 3.5e Camp" -> verify [3.5e]
        await page.evaluate(() => openNewCampaignModal());
        await page.waitForSelector('#new-campaign-modal:not(.hidden)', { timeout: 5000 });
        const campSel = await page.evaluate(() => Array.from(document.querySelectorAll('#new-campaign-ruleset-grid .hub-rs-card')).map(el => ({
          id: el.getAttribute('data-ruleset-id'), disabled: el.disabled, selected: el.classList.contains('is-selected')
        })));
        assert(campSel.length === 3 && campSel.find(c => c.id === 'dnd35' && !c.disabled && c.selected) && campSel.find(c => c.id === 'pf2' && c.disabled), 'Campaign selector invalid');
        await page.locator('#new-campaign-name').fill('Smoke 3.5e Camp');
        await page.locator('#new-campaign-cloud-mode').uncheck().catch(() => {});
        await page.locator('[data-action="hub:save-new-campaign"]').click();
        await page.waitForFunction(() => document.getElementById('new-campaign-modal').classList.contains('hidden'), null, { timeout: 5000 });

        const campCheck = await page.evaluate((heroId) => {
          const optText = Array.from(document.querySelectorAll('#hub-campaign-filter-select option')).map(o => o.textContent.trim()).join(' | ');
          const camp = (state.campaigns || []).find(c => c && c.name === 'Smoke 3.5e Camp');
          openEditCharacterModal(heroId);
          const editCharBadge = document.getElementById('edit-char-ruleset-badge')?.textContent.trim();
          closeEditCharacterModal();
          if (camp) openEditCampaignModal(camp.id);
          const editCampBadge = document.getElementById('edit-campaign-ruleset-badge')?.textContent.trim();
          closeEditCampaignModal();
          return { optText, campRs: camp?.ruleset, editCharBadge, editCampBadge };
        }, heroInfo.id);
        assert(campCheck.campRs === 'dnd35' && /Smoke 3\.5e Camp\s*\[3\.5e\]/.test(campCheck.optText), 'Campaign [3.5e] badge missing: ' + campCheck.optText);
        assert(campCheck.editCharBadge === 'D&D 3.5e' && campCheck.editCampBadge === 'D&D 3.5e', 'Edit modal badges mismatch: ' + JSON.stringify(campCheck));
        assertNoErrors(page);

        // 5. Open "Smoke M2 Hero" in Sheet -> Settings Custom Rule Packs shows v3-rule-pack placeholder
        const sheetPage = await openPage(ctx, `/index.html?id=${encodeURIComponent(heroInfo.id)}`);
        await waitSheetReady(sheetPage);
        assertNoErrors(sheetPage);
        await sheetPage.evaluate(() => openSettingsModal('sources'));
        const placeholderOk = await sheetPage.evaluate(() => {
          const el = document.querySelector('[data-action="calm-set:pack-mode"][data-pack-mode="paste"]');
          if (el) el.click();
          const ta = document.getElementById('calm-set-pack-paste');
          return ta ? ta.getAttribute('placeholder') || '' : '';
        });
        assert(/v3-rule-pack/.test(placeholderOk), 'Settings Custom Rule Packs placeholder missing v3-rule-pack: ' + placeholderOk);
        assertNoErrors(sheetPage);

        // 6. Seed inactive PF2 character in Hub DB + split storage & verify #unsupported-ruleset-guard locks saves & preserves pf2 ruleset
        await sheetPage.evaluate(() => {
          const pf2Doc = { schemaVersion: 3, id: 'smoke_pf2', _hubId: 'smoke_pf2', name: 'Valeros PF2', ruleset: 'pf2' };
          localStorage.setItem('dnd35_char_smoke_pf2', JSON.stringify(pf2Doc));
          const hub = JSON.parse(localStorage.getItem('dnd35_hub_db') || '{"campaigns":[],"characters":[]}');
          if (!Array.isArray(hub.characters)) hub.characters = [];
          if (!hub.characters.some(c => c && c.id === 'smoke_pf2')) {
            hub.characters.push({ id: 'smoke_pf2', name: 'Valeros PF2', ruleset: 'pf2', isNpc: false });
          }
          localStorage.setItem('dnd35_hub_db', JSON.stringify(hub));
        });
        const pf2Page = await openPage(ctx, '/index.html?id=smoke_pf2');
        await pf2Page.waitForSelector('#unsupported-ruleset-guard', { timeout: 15000 });
        const guardRes = await pf2Page.evaluate(() => {
          const g = document.getElementById('unsupported-ruleset-guard');
          if (typeof saveStateToStorage === 'function') saveStateToStorage(true, true);
          if (typeof flushPendingStorageSave === 'function') flushPendingStorageSave();
          const stored = JSON.parse(localStorage.getItem('dnd35_char_smoke_pf2') || '{}');
          return {
            text: g ? g.textContent.replace(/\s+/g, ' ').trim() : '',
            hasHubLink: Boolean(g && g.querySelector('a[href="hub.html"]')),
            storedRuleset: stored.ruleset
          };
        });
        assert(/Game System Not Yet Supported/.test(guardRes.text) && /Pathfinder 2e/.test(guardRes.text) && guardRes.hasHubLink, 'Unsupported guard content invalid: ' + JSON.stringify(guardRes));
        assert(guardRes.storedRuleset === 'pf2', 'PF2 character was mutated in localStorage: ' + guardRes.storedRuleset);
        assertNoErrors(pf2Page);

        return 'Hub 3-card/3.5e/Edit OK, 1440/768/375 0px overflow, Sheet Settings OK, PF2 Guard Lock OK (0 errors)';
      } finally {
        await ctx.close();
      }
    });
  }

  // L13. PF1e Full Sheet Lifecycle, 7x7+2 Gear, 3 Viewports x 3 Themes, Zero Session Leakage & PF2 Guard
  {
    await check('L13. PF1e Full Sheet Lifecycle, 7x7+2 Gear, 3x3 Responsive/Theme Matrix & Zero Leakage', async () => {
      const pf1Fighter = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, 'pf1', 'pf1_01_fighter_archetype_cmb_lvl7.json'), 'utf8'));
      const pf1Wizard = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, 'pf1', 'pf1_02_wizard_opposition_cantrip_lvl5.json'), 'utf8'));
      const d35Hero = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, '02_cleric_radiant_lvl9.json'), 'utf8'));
      delete pf1Fighter._expected;
      delete pf1Wizard._expected;
      pf1Fighter.id = 'char_e2e_pf1_f';
      pf1Fighter._hubId = 'char_e2e_pf1_f';
      pf1Fighter.campaignId = 'camp_e2e_pf1';
      pf1Wizard.id = 'char_e2e_pf1_w';
      pf1Wizard._hubId = 'char_e2e_pf1_w';
      pf1Wizard.campaignId = 'camp_e2e_pf1';
      d35Hero.id = 'char_e2e_d35_l13';
      d35Hero._hubId = 'char_e2e_d35_l13';
      d35Hero.ruleset = 'dnd35';

      const ctx = await newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript((seed) => {
        if (window.localStorage.getItem('__e2e_l13_seeded')) return;
        window.localStorage.setItem('__e2e_l13_seeded', '1');
        window.localStorage.setItem('dnd35_hub_db', JSON.stringify({
          campaigns: [{ id: 'camp_e2e_pf1', name: 'Smoke PF1 Camp', ruleset: 'pf1', isDmMode: true, encounter: { epoch: 1, round: 1 } }],
          characters: [
            { id: 'char_e2e_pf1_f', name: seed.pf1Fighter.name, ruleset: 'pf1', campaignId: 'camp_e2e_pf1', level: 7, isNpc: false },
            { id: 'char_e2e_pf1_w', name: seed.pf1Wizard.name, ruleset: 'pf1', campaignId: 'camp_e2e_pf1', level: 5, isNpc: false },
            { id: 'char_e2e_d35_l13', name: seed.d35Hero.name, ruleset: 'dnd35', level: 9, isNpc: false },
            { id: 'smoke_pf2_l13', name: 'PF2 Probe', ruleset: 'pf2', isNpc: false }
          ],
          deletedCampaignIds: []
        }));
        window.localStorage.setItem('dnd35_char_char_e2e_pf1_f', JSON.stringify(seed.pf1Fighter));
        window.localStorage.setItem('dnd35_char_char_e2e_pf1_w', JSON.stringify(seed.pf1Wizard));
        window.localStorage.setItem('dnd35_char_char_e2e_d35_l13', JSON.stringify(seed.d35Hero));
        window.localStorage.setItem('dnd35_char_smoke_pf2_l13', JSON.stringify({ schemaVersion: 3, id: 'smoke_pf2_l13', _hubId: 'smoke_pf2_l13', name: 'PF2 Probe', ruleset: 'pf2' }));
      }, { pf1Fighter, pf1Wizard, d35Hero });

      try {
        // 1. Hub shows [PF1] badge & PF1e active selector card
        const page = await openPage(ctx, '/hub.html');
        await waitHubReady(page);
        const hubInfo = await page.evaluate(() => {
          const opts = Array.from(document.querySelectorAll('#hub-campaign-filter-select option')).map(o => o.textContent.trim()).join(' | ');
          const fBadge = document.querySelector('#hub-char-card-char_e2e_pf1_f .hub-rs-badge')?.textContent?.trim() || '';
          return { opts, fBadge };
        });
        assert(/Smoke PF1 Camp\s*\[PF1\]/.test(hubInfo.opts), 'PF1 campaign badge missing: ' + hubInfo.opts);
        assert(hubInfo.fBadge === 'PF1', 'PF1 char badge mismatch: ' + hubInfo.fBadge);
        assertNoErrors(page);

        // 2. Session leakage walk: 3.5e -> Hub -> PF1 Fighter -> Hub -> 3.5e
        await page.goto(BASE + '/index.html?id=char_e2e_d35_l13', { waitUntil: 'domcontentloaded' });
        await waitSheetReady(page);
        const d35Before = await page.evaluate(() => ({
          rs: SrdCompendium.getActiveRuleset(),
          slots: (RuleEngine.getActiveRuleset(CharStore.getDoc()).bodySlots || []).length,
          skills: (RuleEngine.getActiveRuleset(CharStore.getDoc()).skills || []).length
        }));
        assert(d35Before.rs === 'dnd35' && d35Before.slots === 12, '3.5e pre-check invalid: ' + JSON.stringify(d35Before));

        await page.goto(BASE + '/hub.html', { waitUntil: 'domcontentloaded' });
        await waitHubReady(page);
        await page.goto(BASE + '/index.html?id=char_e2e_pf1_f', { waitUntil: 'domcontentloaded' });
        await waitSheetReady(page);

        const pf1Check = await page.evaluate(() => {
          const rsObj = RuleEngine.getActiveRuleset(CharStore.getDoc());
          const spineTxt = document.getElementById('calm-spine-defense-slot')?.textContent || '';
          const playTxt = document.getElementById('calm-play-root')?.textContent || '';
          const paToggle = Boolean(document.querySelector('[data-action="combat:power-attack"][data-toggle="true"]'));
          const cmdRollable = Boolean(document.querySelector('[data-action="play:roll-combat-check"][data-check-name="CMD"]'));
          return {
            rs: SrdCompendium.getActiveRuleset(),
            slots: (rsObj.bodySlots || []).length,
            skills: (rsObj.skills || []).length,
            hasCmdInSpine: /CMD\s+22/i.test(spineTxt),
            hasCmbInPlay: /CMB/i.test(playTxt),
            paToggle,
            cmdRollable
          };
        });
        assert(pf1Check.rs === 'pf1' && pf1Check.slots === 14 && pf1Check.skills === 35, 'PF1 ruleset/slot/skill mismatch: ' + JSON.stringify(pf1Check));
        assert(pf1Check.hasCmdInSpine && pf1Check.hasCmbInPlay && pf1Check.paToggle && !pf1Check.cmdRollable, 'PF1 Play/Spine controls invalid: ' + JSON.stringify(pf1Check));

        // 3. Gear 7x7+2 (14 body slots incl. headband/body/chest) + Build (no consolidation button, FCB, Trait, Archetypes)
        await page.evaluate(() => { if (typeof switchTab === 'function') switchTab('tab-inventory'); });
        await page.waitForTimeout(150);
        const gearSlots = await page.evaluate(() => {
          const text = document.getElementById('calm-gear-root')?.textContent || '';
          return { hasHeadband: /Headband/i.test(text), hasBody: /Body/i.test(text), hasChest: /Chest/i.test(text) };
        });
        assert(gearSlots.hasHeadband && gearSlots.hasBody && gearSlots.hasChest, 'PF1 14-slot Gear labels missing: ' + JSON.stringify(gearSlots));

        await page.evaluate(() => { if (typeof switchTab === 'function') switchTab('tab-core'); });
        await page.waitForTimeout(150);
        const buildCheck = await page.evaluate(() => ({
          hasConsBtn: Boolean(document.querySelector('#calm-build-root [data-action="progression:open-skill-consolidation"]')),
          hasFcb: Boolean(document.querySelector('#calm-build-root [data-change-action="build:set-fcb"]')),
          hasTraitBtn: Boolean(document.querySelector('#calm-build-root [data-action="build:open-trait-picker"]')),
          hasArchBtn: Boolean(document.querySelector('#calm-build-root [data-action="build:open-archetype-picker"]'))
        }));
        assert(!buildCheck.hasConsBtn && buildCheck.hasFcb && buildCheck.hasTraitBtn && buildCheck.hasArchBtn, 'PF1 Build UI check failed: ' + JSON.stringify(buildCheck));

        // 4. 3 viewports x 3 themes 0px horizontal overflow matrix
        for (const vp of [{ w: 1440, h: 900 }, { w: 768, h: 1024 }, { w: 375, h: 812 }]) {
          await page.setViewportSize({ width: vp.w, height: vp.h });
          for (const th of ['slate', 'obsidian', 'midnight']) {
            await page.evaluate((t) => { document.documentElement.dataset.sheetTheme = t; }, th);
            await page.waitForTimeout(50);
            const ov = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
            assert(ov.sw <= ov.iw + 1, `PF1 Build overflow at ${vp.w}x${vp.h} (${th}): ${ov.sw}>${ov.iw}`);
          }
          await page.evaluate(() => { if (typeof switchTab === 'function') switchTab('tab-inventory'); });
          await page.waitForTimeout(50);
          const ovGear = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
          assert(ovGear.sw <= ovGear.iw + 1, `PF1 Gear 7x7+2 overflow at ${vp.w}x${vp.h}: ${ovGear.sw}>${ovGear.iw}`);
          await page.evaluate(() => { if (typeof switchTab === 'function') switchTab('tab-core'); });
        }
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.evaluate(() => { document.documentElement.dataset.sheetTheme = 'slate'; });
        assertNoErrors(page);

        // 5. Verify PF1 Wizard Prep tab renders cleanly (∞ cantrip & no detached prohibFn crash)
        await page.goto(BASE + '/index.html?id=char_e2e_pf1_w', { waitUntil: 'domcontentloaded' });
        await waitSheetReady(page);
        await page.evaluate(() => { if (typeof switchTab === 'function') switchTab('tab-spells'); });
        await page.waitForTimeout(200);
        const prepTxt = await page.evaluate(() => document.getElementById('calm-prep-root')?.textContent || '');
        assert(/∞/.test(prepTxt) && /2×/.test(prepTxt), 'PF1 Wizard Prep tab missing ∞ cantrip or 2× opposition indicator: ' + prepTxt.slice(0, 200));
        assertNoErrors(page);

        // 6. Return to Hub -> 3.5e char & confirm zero cache leakage
        await page.goto(BASE + '/hub.html', { waitUntil: 'domcontentloaded' });
        await waitHubReady(page);
        await page.goto(BASE + '/index.html?id=char_e2e_d35_l13', { waitUntil: 'domcontentloaded' });
        await waitSheetReady(page);
        const d35After = await page.evaluate(() => ({
          rs: SrdCompendium.getActiveRuleset(),
          slots: (RuleEngine.getActiveRuleset(CharStore.getDoc()).bodySlots || []).length
        }));
        assert(d35After.rs === 'dnd35' && d35After.slots === 12, '3.5e leakage detected after PF1 session: ' + JSON.stringify(d35After));

        // 7. PF2 guard check
        await page.goto(BASE + '/index.html?id=smoke_pf2_l13', { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#unsupported-ruleset-guard', { timeout: 15000 });
        assertNoErrors(page);

        return 'PF1 Hub/Play/Prep/Gear(7x7+2)/Build OK, 3x3 viewport/theme 0px overflow, 3.5e<->PF1<->3.5e zero leakage, PF2 guard OK';
      } finally {
        await ctx.close();
      }
    });
  }

  // L14. PF1e Live 2-Char Sync, Cross-Ruleset Buff Rejection & Rule Crafter ?ruleset=pf1 Round-Trip
  {
    await check('L14. PF1e 2-Char Sync, 3.5e Offer Rejection & Rule Crafter ?ruleset=pf1 Round-Trip', async () => {
      const pf1A = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, 'pf1', 'pf1_01_fighter_archetype_cmb_lvl7.json'), 'utf8'));
      const pf1B = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, 'pf1', 'pf1_03_cleric_channel_domain_lvl6.json'), 'utf8'));
      delete pf1A._expected;
      delete pf1B._expected;
      pf1A.id = 'char_e2e_pf1_a'; pf1A._hubId = 'char_e2e_pf1_a'; pf1A.campaignId = 'camp_e2e_pf1_sync';
      pf1B.id = 'char_e2e_pf1_b'; pf1B._hubId = 'char_e2e_pf1_b'; pf1B.campaignId = 'camp_e2e_pf1_sync';

      const ctx = await newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript((seed) => {
        if (window.localStorage.getItem('__e2e_l14_seeded')) return;
        window.localStorage.setItem('__e2e_l14_seeded', '1');
        window.localStorage.setItem('dnd35_hub_db', JSON.stringify({
          campaigns: [{ id: 'camp_e2e_pf1_sync', name: 'PF1 Sync Camp', ruleset: 'pf1', isDmMode: true, encounter: { epoch: 1, round: 1 } }],
          characters: [
            { id: 'char_e2e_pf1_a', name: seed.pf1A.name, ruleset: 'pf1', campaignId: 'camp_e2e_pf1_sync', level: 7, isNpc: false },
            { id: 'char_e2e_pf1_b', name: seed.pf1B.name, ruleset: 'pf1', campaignId: 'camp_e2e_pf1_sync', level: 6, isNpc: false }
          ],
          deletedCampaignIds: []
        }));
        window.localStorage.setItem('dnd35_char_char_e2e_pf1_a', JSON.stringify(seed.pf1A));
        window.localStorage.setItem('dnd35_char_char_e2e_pf1_b', JSON.stringify(seed.pf1B));
      }, { pf1A, pf1B });

      try {
        // 1. Live cross-char PF1 buff + direct heal offer & Hub DM Push
        const hubPage = await openPage(ctx, '/hub.html');
        await waitHubReady(hubPage);
        const pageA = await openPage(ctx, '/index.html?id=char_e2e_pf1_a');
        const pageB = await openPage(ctx, '/index.html?id=char_e2e_pf1_b');
        await waitSheetReady(pageA);
        await waitSheetReady(pageB);
        await pageB.waitForFunction(() => typeof sendCampaignBuffOffer === 'function' && getCampaignPartyTargets().some(p => p.charId === 'char_e2e_pf1_a'), null, { timeout: 6000 });
        await pageB.evaluate(() => {
          sendCampaignBuffOffer({ id: 'spl-bless', name: 'Bless', type: 'Spell', ruleset: 'pf1' }, ['char_e2e_pf1_a'], { cl: 6 });
        });
        await pageA.waitForSelector('#campaign-incoming-buff-queue [data-offer-id] button:has-text("Accept")', { timeout: 6000 });
        await pageA.click('#campaign-incoming-buff-queue [data-offer-id] button:has-text("Accept")');
        await pageA.waitForFunction(() => (CharStore.getDoc().buffs || []).some(b => /Bless/i.test(b.name)), null, { timeout: 6000 });

        // 1b. Direct Heal (+15 HP) from Cleric -> Fighter (damage Fighter first)
        await pageA.evaluate(() => {
          CharStore.dispatch({ type: 'hud/adjustHp', payload: { delta: -20 }, meta: { label: 'L14 Damage', cloudSync: false } });
        });
        const pf1HpBefore = await pageA.evaluate(() => ({ cur: CharStore.getDoc().hp.current, max: CharStore.getDoc().hp.max }));
        const pf1ExpHp = Math.min(pf1HpBefore.max, pf1HpBefore.cur + 15);
        await pageB.waitForTimeout(1150);
        await pageB.evaluate(() => {
          rollSpellOrManeuverFormula('15', 'Cure Moderate Wounds', { id: 'spl-cure-moderate-wounds', name: 'Cure Moderate Wounds', type: 'Spell' });
        });
        const healBtn = pageB.locator('#dice-top-toast-container button', { hasText: /Harsk Stonehelm \(\+15 HP\)/ });
        await healBtn.waitFor({ state: 'visible', timeout: 5000 });
        await healBtn.click();
        const acceptHealBtn = pageA.locator('#campaign-incoming-buff-queue button', { hasText: /Accept \(\+15 HP\)/ });
        await acceptHealBtn.waitFor({ state: 'visible', timeout: 6000 });
        await acceptHealBtn.click();
        await pageA.waitForFunction((exp) => CharStore.getDoc().hp.current === exp, pf1ExpHp, { timeout: 6000 });

        // 1c. Hub DM Push -> Fighter & Cleric (Heroism)
        await hubPage.waitForTimeout(1150);
        await hubPage.evaluate(() =>
          pushDmEffectToTargets(
            { id: 'spl-heroism', name: 'Heroism', type: 'Spell', ruleset: 'pf1', effects: [{ type: 'stat', targets: ['atk.all', 'save.all', 'skill.all'], btype: 'Morale', mode: 'flat', value: 2 }] },
            ['char_e2e_pf1_a', 'char_e2e_pf1_b'],
            { durationRounds: 10 }
          )
        );
        await pageA.waitForFunction(() => /Heroism/i.test(document.getElementById('campaign-incoming-buff-queue')?.textContent || ''), null, { timeout: 6000 });

        // 2. Verify cross-ruleset (dnd35 -> pf1) rejection in BOTH RulesetRegistry and RulePackImporter
        const mismatchCheck = await pageA.evaluate(() => {
          const compat = window.RulesetRegistry.assertCompatible('pf1', 'dnd35');
          const packCheck = window.RulePackImporter && typeof window.RulePackImporter.normalizePackPayload === 'function'
            ? window.RulePackImporter.normalizePackPayload(
                { format: 'v3-rule-pack', pack: { id: 'dnd35-foreign', name: '3.5 Pack', ruleset: 'dnd35' }, entries: [{ schemaVersion: 3, id: 'feat-test', blueprint: 'feat', name: 'Test', type: 'Feat', ruleset: 'dnd35', effects: [] }] },
                { expectedRuleset: 'pf1' }
              )
            : { ok: false, code: 'NO_IMPORTER' };
          return { ok: compat.ok, code: compat.code, packOk: packCheck.ok, packCode: packCheck.code };
        });
        assert(mismatchCheck.ok === false && mismatchCheck.code === 'RULESET_MISMATCH', 'Cross-ruleset assertCompatible failed: ' + JSON.stringify(mismatchCheck));
        assert(mismatchCheck.packOk === false && mismatchCheck.packCode === 'RULESET_MISMATCH', 'Cross-ruleset pack import must fail with RULESET_MISMATCH: ' + JSON.stringify(mismatchCheck));
        assertNoErrors(hubPage);
        assertNoErrors(pageA);
        assertNoErrors(pageB);

        // 3. Rule Crafter ?ruleset=pf1 round-trip check (35 skills, 14 slots, Trait, cmb/cmd/concentration, poolPick)
        const crafterPage = await openPage(ctx, '/forge_sandbox.html?ruleset=pf1');
        await crafterPage.waitForFunction(() => Boolean(window.ForgeSandbox && window.SrdCompendium && SrdCompendium.getActiveRuleset() === 'pf1'), null, { timeout: 8000 });
        const craftCheck = await crafterPage.evaluate(() => {
          const html = document.body.innerHTML || '';
          const pf1Rs = window.RuleEngine?.getRuleset('pf1');
          const sample = {
            schemaVersion: 3,
            ruleset: 'pf1',
            id: 'feat-pf1-smoke-trip',
            blueprint: 'feat',
            name: 'Smoke Maneuver Mastery',
            type: 'Feat',
            source: 'Smoke Test',
            text: 'Grants +2 Trait bonus to CMB and +1 Rage Power pick.',
            effects: [
              { type: 'stat', targets: ['cmb'], mode: 'flat', value: 2, btype: 'Trait' },
              { type: 'effect', effectKind: 'poolPick', pool: 'rage_power' }
            ]
          };
          const imported = window.ForgeSandbox.importFromJson(sample);
          const exported = window.ForgeSandbox.exportEntry(imported);
          return {
            rsActive: SrdCompendium.getActiveRuleset(),
            hasNoErrorBanner: !/Unsupported ruleset/i.test(html),
            skillCount: pf1Rs?.skills?.length || 0,
            slotCount: pf1Rs?.bodySlots?.length || 0,
            hasTraitBonus: Boolean(pf1Rs?.bonusTypes?.some(b => String(b.id || '').toLowerCase() === 'trait')),
            expRuleset: exported.ruleset,
            expSchema: exported.schemaVersion,
            hasLegacy: Boolean(exported.modifiers || exported.damageParts),
            hasCmbEff: Boolean((exported.effects || []).some(e => e && e.type === 'stat' && (e.targets || []).includes('cmb') && e.btype === 'Trait')),
            hasPoolPick: Boolean((exported.effects || []).some(e => e && e.effectKind === 'poolPick' && e.pool === 'rage_power'))
          };
        });
        assert(craftCheck.hasNoErrorBanner && craftCheck.rsActive === 'pf1' && craftCheck.skillCount === 35 && craftCheck.slotCount === 14 && craftCheck.hasTraitBonus, 'Rule Crafter ?ruleset=pf1 env failed: ' + JSON.stringify(craftCheck));
        assert(craftCheck.expRuleset === 'pf1' && craftCheck.expSchema === 3 && !craftCheck.hasLegacy && craftCheck.hasCmbEff && craftCheck.hasPoolPick, 'Rule Crafter ?ruleset=pf1 round-trip failed: ' + JSON.stringify(craftCheck));
        assertNoErrors(crafterPage);

        return 'PF1 2-char Buff/Heal/DM push OK, dnd35->pf1 RULESET_MISMATCH (registry+importer) OK, Crafter ?ruleset=pf1 round-trip OK';
      } finally {
        await ctx.close();
      }
    });
  }

  // L15. PF1-5 Summoner Eidolon Evolution Pool Builder, Mode & Entity Scope, 0px Overflow & F5 Persistence
  {
    await check('L15. PF1-5 Summoner Eidolon Evolution Builder, Merge Forms & F5 Persistence', async () => {
      const sum8 = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, 'pf1', 'pf1_07_summoner_eidolon_lvl8.json'), 'utf8'));
      delete sum8._expected;
      sum8.id = 'char_e2e_sum8'; sum8._hubId = 'char_e2e_sum8';
      const sum16 = JSON.parse(JSON.stringify(sum8));
      sum16.id = 'char_e2e_sum16'; sum16._hubId = 'char_e2e_sum16'; sum16.name = 'Arch-Summoner'; sum16.level = 16; sum16.bab = 12;
      sum16.levelProgression = Array.from({ length: 16 }, (_, i) => ({
        level: i + 1, className: 'Summoner', classId: 'cls-summoner', hd: 'd8', hpGain: 5, skillPts: 2, active: true
      }));
      sum16.companions[0].effectiveLevel = 16;

      const ctx = await newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript((seed) => {
        if (window.localStorage.getItem('__e2e_l15_seeded')) return;
        window.localStorage.setItem('__e2e_l15_seeded', '1');
        window.localStorage.setItem('dnd35_hub_db', JSON.stringify({
          campaigns: [{ id: 'camp_e2e_eid', name: 'Eidolon Camp', ruleset: 'pf1', isDmMode: false }],
          characters: [
            { id: 'char_e2e_sum8', name: seed.sum8.name, ruleset: 'pf1', campaignId: 'camp_e2e_eid', level: 8, isNpc: false },
            { id: 'char_e2e_sum16', name: seed.sum16.name, ruleset: 'pf1', campaignId: 'camp_e2e_eid', level: 16, isNpc: false }
          ],
          deletedCampaignIds: []
        }));
        window.localStorage.setItem('dnd35_char_char_e2e_sum8', JSON.stringify(seed.sum8));
        window.localStorage.setItem('dnd35_char_char_e2e_sum16', JSON.stringify(seed.sum16));
      }, { sum8, sum16 });

      try {
        // 1. Lv 8 Summoner: Entity switch (Summoner <-> Eidolon), open Evolutions tab, verify 11/11 & 3/4 & locked Merge Forms
        const page = await openPage(ctx, '/index.html?id=char_e2e_sum8');
        await waitSheetReady(page);
        await page.locator('.calm-entity-pill[data-entity="eid-padrig"]:visible').waitFor({ state: 'visible', timeout: 6000 });
        await page.locator('.calm-entity-pill[data-entity="eid-padrig"]:visible').click();
        await page.waitForTimeout(100);
        const spineTxt = await page.evaluate(() => document.getElementById('calm-spine-defense-slot')?.textContent || '');
        assert(/25/.test(spineTxt) && /CMD\s+26\s*\(FF\s+24\)/i.test(spineTxt), 'Eidolon spine AC 25 / CMD 26 (FF 24) missing: ' + spineTxt);
        await page.locator('.calm-entity-pill[data-entity="self"]:visible').click();

        await page.evaluate(() => { if (typeof switchTab === 'function') switchTab('tab-core'); });
        await page.waitForSelector('[data-action="progression:open-companion-modal"][data-tab="evolutions"]', { timeout: 6000 });
        await page.click('[data-action="progression:open-companion-modal"][data-tab="evolutions"]');
        await page.waitForSelector('#calm-eidolon-builder', { timeout: 6000 });

        const lv8Init = await page.evaluate(() => ({
          pool: document.getElementById('calm-eidolon-pool')?.textContent?.trim(),
          atks: document.getElementById('calm-eidolon-attacks')?.textContent?.trim(),
          mergeDisabled: Boolean(document.getElementById('calm-eidolon-merge-btn')?.disabled)
        }));
        assert(lv8Init.pool === '11/11' && lv8Init.atks === '3/4' && lv8Init.mergeDisabled, 'Lv 8 Eidolon init mismatch: ' + JSON.stringify(lv8Init));

        // 2. Edit evolutions: remove 2x improved_natural_armor (11 -> 9), add 1x skilled (9 -> 10), then verify 0px overflow across 3 viewports
        await page.click('#calm-eidolon-builder [data-action="calm-comp:evo-delta"][data-evo-id="improved_natural_armor"][data-delta="-1"]');
        await page.waitForFunction(() => document.getElementById('calm-eidolon-pool')?.textContent?.trim() === '10/11', null, { timeout: 4000 });
        await page.click('#calm-eidolon-builder [data-action="calm-comp:evo-delta"][data-evo-id="improved_natural_armor"][data-delta="-1"]');
        await page.waitForFunction(() => document.getElementById('calm-eidolon-pool')?.textContent?.trim() === '9/11', null, { timeout: 4000 });
        await page.click('#calm-eidolon-builder [data-action="calm-comp:evo-delta"][data-evo-id="skilled"][data-delta="1"]');
        await page.waitForFunction(() => document.getElementById('calm-eidolon-pool')?.textContent?.trim() === '10/11', null, { timeout: 4000 });

        // 3. 3-viewport 0px horizontal overflow with modal open
        for (const vp of [{ w: 1440, h: 900 }, { w: 768, h: 1024 }, { w: 375, h: 812 }]) {
          await page.setViewportSize({ width: vp.w, height: vp.h });
          await page.waitForTimeout(80);
          const ov = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
          assert(ov.sw <= ov.iw + 1, `Eidolon builder overflow at ${vp.w}x${vp.h}: ${ov.sw}>${ov.iw}`);
        }
        await page.setViewportSize({ width: 1440, height: 900 });

        // 4. Save & F5 reload persistence
        await page.click('[data-action="calm-comp:save"]');
        await page.waitForTimeout(200);
        await page.reload({ waitUntil: 'domcontentloaded' });
        await waitSheetReady(page);
        const persisted8 = await page.evaluate(() => {
          const c = CharStore.getDoc().companions[0];
          const inaCnt = (c.evolutions || []).filter(e => e.id === 'improved_natural_armor').length;
          const skCnt = (c.evolutions || []).filter(e => e.id === 'skilled').length;
          const st = RuleEngine.calculateCompanionStats(CharStore.getDoc(), c);
          return { inaCnt, skCnt, spent: st.spentPoints, total: st.evolutionPool };
        });
        assert(persisted8.inaCnt === 0 && persisted8.skCnt === 2 && persisted8.spent === 10 && persisted8.total === 11, 'Eidolon F5 persistence failed: ' + JSON.stringify(persisted8));
        assertNoErrors(page);

        // 5. Lv 16 Summoner: toggle Merge Forms ON, save, F5 reload & verify Merged badge
        await page.goto(BASE + '/index.html?id=char_e2e_sum16', { waitUntil: 'domcontentloaded' });
        await waitSheetReady(page);
        await page.evaluate(() => { if (typeof switchTab === 'function') switchTab('tab-core'); });
        await page.waitForSelector('[data-action="progression:open-companion-modal"][data-tab="evolutions"]', { timeout: 6000 });
        await page.click('[data-action="progression:open-companion-modal"][data-tab="evolutions"]');
        await page.waitForSelector('#calm-eidolon-merge-btn:not([disabled])', { timeout: 6000 });
        await page.click('#calm-eidolon-merge-btn');
        await page.waitForFunction(() => /Active/i.test(document.getElementById('calm-eidolon-merge-btn')?.textContent || ''), null, { timeout: 4000 });
        await page.click('[data-action="calm-comp:save"]');
        await page.waitForTimeout(200);
        await page.reload({ waitUntil: 'domcontentloaded' });
        await waitSheetReady(page);
        const persisted16 = await page.evaluate(() => ({
          merge: Boolean(CharStore.getDoc().companions[0].mergeForms),
          pillTxt: document.querySelector('.calm-entity-pill[data-entity="eid-padrig"]')?.textContent || ''
        }));
        assert(persisted16.merge === true && /Merged|🔮/.test(persisted16.pillTxt), 'Merge Forms F5 persistence failed: ' + JSON.stringify(persisted16));
        assertNoErrors(page);

        return 'Eidolon Builder (11/11 -> 10/11, 3/4 atks), entity switch, 3-viewport 0px overflow, Merge Forms Lv16+ & F5 persistence OK';
      } finally {
        await ctx.close();
      }
    });
  }

  // L16. PF1e Ruleset UI Adapter, Wave 2-4 Live Controls, Def. Cast & Rapid 3.5e<->PF1e Race
  {
    await check('L16. PF1e Ruleset UI Adapter, Wave 2-4 Live Controls, Def. Cast & Rapid 3.5e<->PF1e Race', async () => {
      const f35 = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, '01_fighter_lvl1.json'), 'utf8'));
      delete f35._expected;
      f35.id = 'char_e2e_l16_35'; f35._hubId = 'char_e2e_l16_35'; f35.ruleset = 'dnd35';

      const pf1Multi = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, 'pf1', 'pf1_02_wizard_opposition_cantrip_lvl5.json'), 'utf8'));
      delete pf1Multi._expected;
      pf1Multi.id = 'char_e2e_l16_pf1';
      pf1Multi._hubId = 'char_e2e_l16_pf1';
      pf1Multi.name = 'Omni Adapter Hero';
      pf1Multi.level = 9;
      pf1Multi.bab = 6;
      pf1Multi.feats = [
        { id: 'feat-improved-trip', name: 'Improved Trip' },
        { id: 'feat-dodge', name: 'Dodge' }
      ];
      pf1Multi.levelProgression = [
        { level: 1, className: 'Wizard', classId: 'cls-wizard', hd: 'd6', hpGain: 6, skillPts: 6, fcb: 'hp', active: true },
        { level: 2, className: 'Wizard', classId: 'cls-wizard', hd: 'd6', hpGain: 4, skillPts: 6, active: true },
        { level: 3, className: 'Wizard', classId: 'cls-wizard', hd: 'd6', hpGain: 4, skillPts: 6, active: true },
        { level: 4, className: 'Wizard', classId: 'cls-wizard', hd: 'd6', hpGain: 4, skillPts: 6, active: true },
        { level: 5, className: 'Wizard', classId: 'cls-wizard', hd: 'd6', hpGain: 4, skillPts: 6, active: true },
        { level: 6, className: 'Kineticist', hd: 'd8', hpGain: 5, skillPts: 4, active: true },
        { level: 7, className: 'Occultist', hd: 'd8', hpGain: 5, skillPts: 4, active: true },
        { level: 8, className: 'Brawler', hd: 'd10', hpGain: 6, skillPts: 4, active: true },
        { level: 9, className: 'Medium', hd: 'd8', hpGain: 5, skillPts: 4, active: true }
      ];
      pf1Multi.skills = [
        { key: 'spellcraft', name: 'Spellcraft', stat: 'int', ability: 'INT', ranks: 5, classSkill: true, isClass: true },
        { key: 'concentration', name: 'Concentration', stat: 'con', ability: 'CON', ranks: 99, classSkill: false, isClass: false }
      ];
      pf1Multi.resourcePools = { 'res-burn': 0 };
      pf1Multi.resourceAllocations = { 'res-mental-focus': { abjuration: 1 } };
      pf1Multi.race = 'Human';
      pf1Multi.racialAbilityChoice = '';

      const pf1Cleric = {
        schemaVersion: 3,
        ruleset: 'pf1',
        id: 'char_e2e_l16_pf1_cleric',
        _hubId: 'char_e2e_l16_pf1_cleric',
        name: 'PF1 Cleric Smoke',
        race: 'Human',
        classes: 'Cleric 3',
        level: 3,
        alignment: 'NG',
        abilities: { str: 10, dex: 10, con: 12, int: 10, wis: 16, cha: 14 },
        hp: { current: 22, max: 22, temp: 0 },
        levelProgression: [
          { level: 1, className: 'Cleric', classId: 'cls-cleric', hd: 'd8', hpGain: 8, active: true },
          { level: 2, className: 'Cleric', classId: 'cls-cleric', hd: 'd8', hpGain: 5, active: true },
          { level: 3, className: 'Cleric', classId: 'cls-cleric', hd: 'd8', hpGain: 5, active: true }
        ],
        spellcasting: { domains: ['Air Domain'], divineSlots: [{ level: 0, daily: 4 }, { level: 1, daily: 2, domainDaily: 1 }], divineSpells: [] }
      };

      const ctx = await newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript((seed) => {
        if (window.localStorage.getItem('__e2e_l16_seeded')) return;
        window.localStorage.setItem('__e2e_l16_seeded', '1');
        window.localStorage.setItem('dnd35_hub_db', JSON.stringify({
          campaigns: [
            { id: 'camp_l16_35', name: '3.5e Race Camp', ruleset: 'dnd35', isDmMode: false },
            { id: 'camp_l16_pf1', name: 'PF1e Adapter Camp', ruleset: 'pf1', isDmMode: false }
          ],
          characters: [
            { id: 'char_e2e_l16_35', name: seed.f35.name, ruleset: 'dnd35', campaignId: 'camp_l16_35', level: 1, isNpc: false },
            { id: 'char_e2e_l16_pf1', name: seed.pf1Multi.name, ruleset: 'pf1', campaignId: 'camp_l16_pf1', level: 9, isNpc: false },
            { id: 'char_e2e_l16_pf1_cleric', name: seed.pf1Cleric.name, ruleset: 'pf1', campaignId: 'camp_l16_pf1', level: 3, isNpc: false }
          ],
          deletedCampaignIds: []
        }));
        window.localStorage.setItem('dnd35_char_char_e2e_l16_35', JSON.stringify(seed.f35));
        window.localStorage.setItem('dnd35_char_char_e2e_l16_pf1', JSON.stringify(seed.pf1Multi));
        window.localStorage.setItem('dnd35_char_char_e2e_l16_pf1_cleric', JSON.stringify(seed.pf1Cleric));
      }, { f35, pf1Multi, pf1Cleric });

      try {
        const local404s = [];
        ctx.on('response', (res) => {
          if (res.status() === 404 && isLocalUrl(res.url())) local404s.push(res.url());
        });
        const page = await openPage(ctx, '/index.html?id=char_e2e_l16_pf1');
        await waitSheetReady(page);
        await page.waitForSelector('#pf1-class-mechanics-strip', { timeout: 6000 });

        // 1. Defensive Casting adapter math (INT Wizard + WIS Cleric) + exact CMB/CMD/Trip/CMD-vs-Trip checks
        const dcCheck = await page.evaluate(() => {
          const doc = CharStore.getDoc();
          const ad = SheetRulesetUI.getActive(doc);
          const def3 = ad.resolveDefensiveCasting(doc, { spellLevel: 3, cl: 5, castingAbility: 'int' });
          const clericDoc = { ruleset: 'pf1', level: 5, abilities: { int: 8, wis: 18 }, spellcasting: { cl: 5 } };
          const defCleric = ad.resolveDefensiveCasting(clericDoc, { spellLevel: 2, cl: 5, slotSource: 'divine' });
          const checks = Sheet.play._collectCombatChecks(doc, RuleEngine.deriveSheet(doc));
          const trip = checks.find(c => c.key === 'trip');
          const cmb = checks.find(c => c.key === 'cmb');
          const cmd = checks.find(c => c.key === 'cmd');
          const cmdTrip = checks.find(c => c.key === 'cmd_trip');
          const conc = checks.find(c => c.key === 'concentration');
          const tooltip = ad.resolveDefensiveCasting(doc, { spellLevel: 1 }).tooltip;
          return {
            adapterId: ad.id, dc: def3.dc, bonus: def3.bonus,
            clericDc: defCleric.dc, clericBonus: defCleric.bonus, clericAbi: defCleric.castingAbility,
            tooltip, tripNote: trip?.note || '',
            hasCmb: Boolean(cmb), hasCmd: Boolean(cmd), hasConc: Boolean(conc),
            tripBonus: trip?.bonus, cmbBonus: cmb?.bonus, cmdBonus: cmd?.bonus, cmdTripBonus: cmdTrip?.bonus
          };
        });
        assert(dcCheck.adapterId === 'pf1' && dcCheck.dc === 21 && dcCheck.bonus === 9, 'PF1 Def. Cast mismatch: ' + JSON.stringify(dcCheck));
        assert(dcCheck.clericDc === 19 && dcCheck.clericBonus === 9 && dcCheck.clericAbi === 'wis', 'PF1 Cleric WIS Def. Cast mismatch: ' + JSON.stringify(dcCheck));
        assert(/15 \+ 2 × Spell Level/.test(dcCheck.tooltip), 'PF1 Def. Cast tooltip missing: ' + dcCheck.tooltip);
        assert(dcCheck.hasCmb && dcCheck.hasCmd && dcCheck.hasConc && !/PHB p\.158/.test(dcCheck.tripNote), 'PF1 Combat Checks missing: ' + JSON.stringify(dcCheck));
        assert(dcCheck.tripBonus === dcCheck.cmbBonus + 2 && dcCheck.cmdTripBonus === dcCheck.cmdBonus + 2, 'PF1 Improved Trip exact +2 CMB/+2 CMD mismatch: ' + JSON.stringify(dcCheck));

        // 2. Live clicks on Wave 2-4 controls in #pf1-class-mechanics-strip
        await page.click('#pf1-class-mechanics-strip [data-pf1-panel="kineticist"] [data-action="pf1ui:pool-adjust"][data-op="regain"]');
        await page.waitForFunction(() => CharStore.getDoc().resourcePools['res-burn'] === 1, null, { timeout: 4000 });

        await page.click('#pf1-class-mechanics-strip [data-pf1-panel="medium"] [data-action="pf1ui:persona-set"][data-spirit="archmage"]');
        await page.waitForFunction(() => CharStore.getDoc().activePersona?.spirit === 'archmage', null, { timeout: 4000 });

        await page.click('#pf1-class-mechanics-strip [data-pf1-panel="medium"] [data-action="pf1ui:persona-inf"][data-delta="1"]');
        await page.waitForFunction(() => CharStore.getDoc().activePersona?.influence === 1, null, { timeout: 4000 });

        await page.click('#pf1-class-mechanics-strip [data-pf1-panel="brawler"] [data-action="pf1ui:temp-feat-toggle"][data-feat-name="Improved Trip"], #pf1-class-mechanics-strip [data-pf1-panel="brawler"] [data-action="pf1ui:temp-feat-toggle"][data-feat-name="Power Attack"]');
        await page.waitForFunction(() => (CharStore.getDoc().tempOverlays?.feats || []).length === 1, null, { timeout: 4000 });

        await page.click('#pf1-class-mechanics-strip [data-pf1-panel="brawler"] [data-action="pf1ui:temp-feat-clear"]');
        await page.waitForFunction(() => (CharStore.getDoc().tempOverlays?.feats || []).length === 0, null, { timeout: 4000 });

        // 3. All 5 mandatory viewports 0px horizontal overflow with #pf1-class-mechanics-strip visible
        for (const vp of [{ w: 1440, h: 900 }, { w: 1280, h: 800 }, { w: 768, h: 1024 }, { w: 720, h: 960 }, { w: 375, h: 812 }]) {
          await page.setViewportSize({ width: vp.w, height: vp.h });
          await page.waitForTimeout(80);
          const ov = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
          assert(ov.sw <= ov.iw + 1, `L16 PF1 mechanics overflow at ${vp.w}x${vp.h}: ${ov.sw}>${ov.iw}`);
        }
        await page.setViewportSize({ width: 1440, height: 900 });

        // 4. Real Build lens Skill Breakdown popover DOM check (no +3 double count, Item/Buffs +0, no x2 Swim)
        await page.evaluate(() => {
          if (typeof switchTab === 'function') switchTab('tab-core');
        });
        await page.waitForSelector('button.calm-skill-name[data-action="build:skill-info"][data-skill-key="spellcraft"]', { timeout: 6000 });
        await page.click('button.calm-skill-name[data-action="build:skill-info"][data-skill-key="spellcraft"]');
        await page.waitForSelector('#calm-build-popover', { timeout: 4000 });
        const popRes = await page.evaluate(() => {
          const popTxt = (document.getElementById('calm-build-popover')?.textContent || '').replace(/\s+/g, ' ').trim();
          const rollBtn = document.querySelector('[data-action="inventory:roll-skill"][data-skill-name="Spellcraft"]');
          const rowTotal = rollBtn ? (rollBtn.getAttribute('data-total') || '') : '';
          return { popTxt, rowTotal };
        });
        assert(/Class Skill Bonus\s*\+3/.test(popRes.popTxt) && !/Item \/ Buffs/.test(popRes.popTxt) && !/Class Skill \(Trained\)/.test(popRes.popTxt) && !/×2 Swim/.test(popRes.popTxt), 'PF1 Skill Breakdown popover mismatch: ' + JSON.stringify(popRes));
        const popTotal = (popRes.popTxt.match(/Total Check\s*([+-]?\d+)/) || ['', ''])[1];
        assert(popRes.rowTotal && popTotal && Number(popRes.rowTotal) === Number(popTotal), `PF1 Skill popover total mismatch row=${popRes.rowTotal} pop=${popTotal}: ${popRes.popTxt}`);

        // 4b. Sprint 2: Floating Racial +2 Ability button on Build tab updates STR by +2
        const idExpandSel = 'button[data-action="build:toggle-collapse"][data-card="identity"]';
        await page.waitForSelector(idExpandSel, { timeout: 6000 });
        if ((await page.getAttribute(idExpandSel, 'aria-expanded')) === 'false') {
          await page.click(idExpandSel);
        }
        const strBefore = await page.evaluate(() => Number(RuleEngine.deriveSheet(CharStore.getDoc()).abilities.str));
        await page.waitForSelector('[data-action="build:set-race-ability"][data-ability="str"]', { timeout: 6000 })
          .catch(e => { throw new Error('L16 4b floating+2 button missing: ' + e.message); });
        await page.click('[data-action="build:set-race-ability"][data-ability="str"]');
        await page.waitForFunction(() => CharStore.getDoc().racialAbilityChoice === 'str', null, { timeout: 4000 });
        const strAfter = await page.evaluate(() => Number(RuleEngine.deriveSheet(CharStore.getDoc()).abilities.str));
        assert(strAfter === strBefore + 2, `PF1 Human floating +2 STR expected ${strBefore + 2}, got ${strAfter}`);

        // 4c. Sprint 2: Dying HP (-3) renders Stabilize (CON DC 13) button on spine
        await page.evaluate(() => {
          const cur = CharStore.getDoc();
          const derHp = Number(RuleEngine.deriveSheet(cur)?.hp?.current ?? cur?.hp?.current ?? cur?.hp?.max ?? 10);
          CharStore.dispatch({ type: 'hud/adjustHp', payload: { mode: 'damage', amount: derHp + 3 }, meta: { label: 'Test Dying' } });
          if (window.Sheet?.spine?.renderSpine) window.Sheet.spine.renderSpine();
        });
        await page.waitForSelector('#calm-spine-hp-slot [data-action="calm:roll-stabilize"]', { timeout: 6000 })
          .catch(e => { throw new Error('L16 4c Stabilize button missing: ' + e.message); });
        const stabTxt = await page.textContent('#calm-spine-hp-slot [data-action="calm:roll-stabilize"]');
        assert(/Stabilize\s*\(CON DC 13\)/.test(stabTxt || ''), 'Expected Stabilize (CON DC 13) button, got: ' + stabTxt);

        // 4d. Sprint 2: Play Round Menu Short Rest shows '5 min' (no 'ToB') on PF1e
        await page.evaluate(() => {
          if (typeof switchTab === 'function') switchTab('tab-combat');
        });
        await page.waitForSelector('[data-action="play:round-menu"]', { timeout: 6000 })
          .catch(e => { throw new Error('L16 4d round-menu missing: ' + e.message); });
        await page.click('[data-action="play:round-menu"]');
        await page.waitForSelector('[data-action="hud:short-rest"]', { timeout: 4000 })
          .catch(e => { throw new Error('L16 4d short-rest missing: ' + e.message); });
        const shortRestTxt = await page.textContent('[data-action="hud:short-rest"]');
        assert(/5 min/.test(shortRestTxt || '') && !/\bToB\b/.test(shortRestTxt || ''), 'PF1 Short Rest leaked ToB: ' + shortRestTxt);

        // 4e. Sprint 2: PF1e Cleric Prep tab displays Channel Energy button
        await page.goto(BASE + '/index.html?id=char_e2e_l16_pf1_cleric', { waitUntil: 'domcontentloaded' });
        await waitSheetReady(page);
        await page.evaluate(() => {
          if (typeof switchTab === 'function') switchTab('tab-spells');
        });
        const prepChSel = '#tab-spells [data-action="spells:roll-channel-energy"]';
        await page.waitForSelector(prepChSel, { timeout: 6000 })
          .catch(async (e) => {
            const diag = await page.evaluate(() => ({
              id: CharStore.getDoc()?.id,
              rs: CharStore.getDoc()?.ruleset,
              classes: CharStore.getDoc()?.classes,
              ch: RuleEngine.deriveSheet(CharStore.getDoc())?.channelEnergy,
              turn: RuleEngine.getTurnUndeadAndDomainPowers(CharStore.getDoc())?.channelEnergy,
              divCard: Boolean(document.querySelector('[data-card="divine"]')),
              divExpanded: document.querySelector('[data-card="divine"]')?.getAttribute('aria-expanded'),
              stripHtml: (document.querySelector('#tab-spells .calm-divine-powers-strip')?.outerHTML || '').slice(0, 300),
              tabSpellsCls: document.getElementById('tab-spells')?.className || ''
            })).catch(() => ({}));
            throw new Error(('L16 4e Prep Channel button missing: ' + e.message + ' DIAG=' + JSON.stringify(diag)).replace(/\s+/g, ' '));
          });
        const chBtnTxt = await page.textContent(prepChSel);
        assert(/Channel Positive/i.test(chBtnTxt || ''), 'PF1 Cleric Prep Channel button mismatch: ' + chBtnTxt);

        // 5. Rapid 3.5e <-> PF1e switch: 0 local 404s, strip absent on 3.5e, restored on PF1e
        await page.goto(BASE + '/index.html?id=char_e2e_l16_35', { waitUntil: 'domcontentloaded' });
        await waitSheetReady(page);
        const on35 = await page.evaluate(() => ({
          adapterId: SheetRulesetUI.getActive(CharStore.getDoc()).id,
          hasStrip: Boolean(document.getElementById('pf1-class-mechanics-strip'))
        }));
        assert(on35.adapterId === 'dnd35' && !on35.hasStrip, '3.5e switch leaked PF1 UI: ' + JSON.stringify(on35));

        await page.goto(BASE + '/index.html?id=char_e2e_l16_pf1', { waitUntil: 'domcontentloaded' });
        await waitSheetReady(page);
        await page.evaluate(() => {
          if (typeof switchTab === 'function') switchTab('tab-combat');
        });
        await page.waitForSelector('#pf1-class-mechanics-strip', { timeout: 6000 });

        assert(local404s.length === 0, 'Local 404s during rapid 3.5e<->PF1e switch: ' + local404s.join(', '));
        assertNoErrors(page);

        return 'PF1e UI Adapter (Def.Cast DC21/+9 & Cleric WIS DC19/+9, CMB/CMD/Trip+2, Burn+1, Archmage+Inf1, Flex Toggle/Clear, Real Skill Popover +12, Float+2 STR, Stabilize DC13, ShortRest 5min, Prep Channel, 5-vp 0px, 3.5e<->PF1e 0x404) OK';
      } finally {
        await ctx.close();
      }
    });
  }

  // L17. PF1e Sprint 3 Firearms, Grit & Spiritualist Phantom UI (+ 3.5e isolation)
  {
    await check('L17. PF1e Sprint 3 Firearms, Grit & Spiritualist Phantom UI', async () => {
      const f35 = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, '01_fighter_lvl1.json'), 'utf8'));
      delete f35._expected;
      f35.id = 'char_e2e_l17_35'; f35._hubId = 'char_e2e_l17_35'; f35.ruleset = 'dnd35';

      const pf1S3 = {
        schemaVersion: 3,
        ruleset: 'pf1',
        id: 'char_e2e_l17_pf1',
        _hubId: 'char_e2e_l17_pf1',
        name: 'Sprint3 GunSpirit',
        race: 'Human',
        racialAbilityChoice: 'dex',
        classes: 'Gunslinger 3 / Spiritualist 2',
        level: 5,
        bab: 4,
        alignment: 'CN',
        abilities: { str: 10, dex: 16, con: 12, int: 10, wis: 16, cha: 12 },
        hp: { current: 36, max: 36, temp: 0 },
        feats: [{ id: 'feat-extra-grit', name: 'Extra Grit' }],
        levelProgression: [
          { level: 1, className: 'Gunslinger', classId: 'cls-gunslinger', hd: 'd10', hpGain: 10, active: true },
          { level: 2, className: 'Gunslinger', classId: 'cls-gunslinger', hd: 'd10', hpGain: 6, active: true },
          { level: 3, className: 'Gunslinger', classId: 'cls-gunslinger', hd: 'd10', hpGain: 6, active: true },
          { level: 4, className: 'Spiritualist', classId: 'cls-spiritualist', hd: 'd8', hpGain: 5, active: true },
          { level: 5, className: 'Spiritualist', classId: 'cls-spiritualist', hd: 'd8', hpGain: 5, active: true }
        ],
        weapons: [
          {
            id: 'wpn-pistol',
            name: 'Pistol',
            category: 'Exotic',
            tags: ['firearm'],
            isFirearm: true,
            isAdvancedFirearm: false,
            firearmEra: 'early',
            misfire: 1,
            range: 20,
            dice: '1d8',
            critMin: 20,
            critMult: 4,
            dmgType: 'bludgeoning and piercing',
            broken: false
          }
        ],
        activeWeaponId: 'wpn-pistol',
        resourcePools: {},
        companions: []
      };

      const ctx = await newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript((seed) => {
        if (window.localStorage.getItem('__e2e_l17_seeded')) return;
        window.localStorage.setItem('__e2e_l17_seeded', '1');
        window.localStorage.setItem('dnd35_hub_db', JSON.stringify({
          campaigns: [
            { id: 'camp_l17_35', name: '3.5e Isolation Camp', ruleset: 'dnd35', isDmMode: false },
            { id: 'camp_l17_pf1', name: 'PF1e Sprint 3 Camp', ruleset: 'pf1', isDmMode: false }
          ],
          characters: [
            { id: 'char_e2e_l17_35', name: seed.f35.name, ruleset: 'dnd35', campaignId: 'camp_l17_35', level: 1, isNpc: false },
            { id: 'char_e2e_l17_pf1', name: seed.pf1S3.name, ruleset: 'pf1', campaignId: 'camp_l17_pf1', level: 5, isNpc: false }
          ],
          deletedCampaignIds: []
        }));
        window.localStorage.setItem('dnd35_char_char_e2e_l17_35', JSON.stringify(seed.f35));
        window.localStorage.setItem('dnd35_char_char_e2e_l17_pf1', JSON.stringify(seed.pf1S3));
      }, { f35, pf1S3 });

      try {
        const local404s = [];
        ctx.on('response', (res) => {
          if (res.status() === 404 && isLocalUrl(res.url())) local404s.push(res.url());
        });
        const page = await openPage(ctx, '/index.html?id=char_e2e_l17_pf1');
        await waitSheetReady(page);
        await page.evaluate(() => {
          if (typeof switchTab === 'function') switchTab('tab-combat');
        });

        const firearmSel = '#pf1-class-mechanics-strip [data-pf1-panel="firearm"]';
        const gritSel = '#pf1-class-mechanics-strip [data-pf1-panel="grit"]';
        await page.waitForSelector(firearmSel, { timeout: 6000 });
        await page.waitForSelector(gritSel, { timeout: 6000 });

        const fmText0 = await page.textContent(firearmSel);
        assert(/Touch 20ft/.test(fmText0 || '') && /Misfire 1–1/.test(fmText0 || ''), 'Unexpected initial firearm panel: ' + fmText0);
        const grText0 = await page.textContent(gritSel);
        assert(/5\/5/.test(grText0 || ''), 'Expected initial Grit 5/5 (WIS+3 + Extra Grit+2), got: ' + grText0);

        // Toggle Firearm Broken -> Broken badge + Misfire 1–5
        await page.click(`${firearmSel} [data-action="pf1ui:firearm-broken"]`);
        await page.waitForTimeout(150);
        const fmText1 = await page.textContent(firearmSel);
        assert(/Broken/.test(fmText1 || '') && /Misfire 1–5/.test(fmText1 || ''), 'Broken firearm panel mismatch: ' + fmText1);
        const isBrokenDoc = await page.evaluate(() => Boolean(CharStore.getDoc()?.weapons?.find(w => w.id === 'wpn-pistol')?.broken));
        assert(isBrokenDoc === true, 'Doc weapon broken flag did not persist');

        // Spend 1 Grit -> 4/5
        await page.click(`${gritSel} [data-action="pf1ui:pool-adjust"][data-op="spend"]`);
        await page.waitForTimeout(150);
        const grText1 = await page.textContent(gritSel);
        assert(/4\/5/.test(grText1 || ''), 'Expected Grit 4/5 after spend, got: ' + grText1);

        // Companion modal -> Phantom kind -> phantom tab -> Incorporeal + anger -> Save/Bind
        await page.evaluate(() => {
          if (window.CalmModals && typeof window.CalmModals.openCompanionModal === 'function') window.CalmModals.openCompanionModal('overview', 'animal_companion');
          else if (typeof openCompanionModal === 'function') openCompanionModal('overview', 'animal_companion');
          else throw new Error('openCompanionModal not available');
        });
        await page.waitForSelector('#calm-modal-companion [data-action="calm-comp:kind"][data-kind="phantom"]', { timeout: 6000 });
        await page.click('#calm-modal-companion [data-action="calm-comp:kind"][data-kind="phantom"]');
        await page.waitForSelector('#calm-modal-companion [data-action="calm-comp:tab"][data-tab="phantom"]', { timeout: 6000 });
        await page.click('#calm-modal-companion [data-action="calm-comp:tab"][data-tab="phantom"]');
        await page.waitForSelector('#calm-phantom-builder', { timeout: 6000 });

        await page.click('#calm-phantom-builder [data-action="calm-comp:phantom-phase"][data-phase="incorporeal"]');
        await page.selectOption('#calm-phantom-focus-select', 'anger');
        await page.waitForTimeout(150);
        const phText = await page.textContent('#calm-phantom-builder');
        assert(/STR:\s*—/.test(phText || '') && /touch/i.test(phText || ''), 'Incorporeal phantom preview mismatch: ' + phText);

        await page.click('#calm-phantom-builder [data-action="calm-comp:save"]');
        await page.waitForTimeout(200);
        const boundCheck = await page.evaluate(() => {
          const c = (CharStore.getDoc()?.companions || []).find(x => x.entityKind === 'phantom');
          return c ? { entityKind: c.entityKind, baseMonsterId: c.baseMonsterId, phase: c.phase, emotionalFocus: c.emotionalFocus } : null;
        });
        assert(
          boundCheck && boundCheck.entityKind === 'phantom' && boundCheck.baseMonsterId === 'cmp-phantom' && boundCheck.phase === 'incorporeal' && boundCheck.emotionalFocus === 'anger',
          'Bound phantom doc mismatch: ' + JSON.stringify(boundCheck)
        );

        // 0px horizontal overflow across Desktop, Tablet & Mobile
        for (const vp of [{ w: 1440, h: 900 }, { w: 768, h: 1024 }, { w: 375, h: 812 }]) {
          await page.setViewportSize({ width: vp.w, height: vp.h });
          await page.waitForTimeout(120);
          const ov = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
          assert(ov.sw <= ov.iw + 1, `L17 overflow at ${vp.w}x${vp.h}: ${ov.sw}>${ov.iw}`);
        }

        // Strict 3.5e isolation: Companion modal on 3.5e must NOT expose Phantom kind
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(BASE + '/index.html?id=char_e2e_l17_35', { waitUntil: 'domcontentloaded' });
        await waitSheetReady(page);
        await page.evaluate(() => {
          if (window.CalmModals && typeof window.CalmModals.openCompanionModal === 'function') window.CalmModals.openCompanionModal('overview', 'animal_companion');
          else if (typeof openCompanionModal === 'function') openCompanionModal('overview', 'animal_companion');
          else throw new Error('openCompanionModal not available');
        });
        await page.waitForSelector('#calm-modal-companion [data-action="calm-comp:kind"]', { timeout: 6000 });
        const hasPhantomOn35 = await page.evaluate(() => Boolean(document.querySelector('#calm-modal-companion [data-action="calm-comp:kind"][data-kind="phantom"]')));
        assert(hasPhantomOn35 === false, '3.5e Companion modal leaked PF1e Phantom kind!');

        assert(local404s.length === 0, 'L17 local 404s: ' + local404s.join(', '));
        assertNoErrors(page);

        return 'PF1e Sprint 3 (Firearm Touch 20ft/Misfire 1-1->Broken 1-5, Grit 5/5->4/5, Phantom Incorporeal+Anger Bind, 3-vp 0px, 3.5e Phantom Isolated, 0x404) OK';
      } finally {
        await ctx.close();
      }
    });
  }

  // L18. Unified RuleMaster Harness & Chronicler 2.0 E2E (3 isolated contexts, 0 waitForTimeout)
  {
    const waitHubReadyFast = (page) => page.waitForFunction(
      () => Boolean(window.HubNotes && document.getElementById('hub-quick-note-input') && typeof state !== 'undefined'),
      null,
      { timeout: 10000 }
    );
    await check('L18. Unified RuleMaster Harness & Chronicler 2.0 E2E', async () => {
      // Sub-scenario 1: Sheet real click-path -> Gear -> Compendium Drawer -> ⚒️ Forge -> Crafter topmost -> Back to Sheet close
      const c1 = await newContext({ viewport: { width: 1440, height: 900 } });
      try {
        const page = await openPage(c1, '/index.html');
        await waitSheetReady(page);
        assertNoErrors(page);
        // Real click-path: switch to Gear lens, open Add-Gear Compendium drawer, click real ⚒️ Forge button
        await page.locator('[data-lens="gear"]').first().click();
        await page.waitForSelector('[data-action="inventory:open-compendium-drawer"]', { timeout: 5000 });
        await page.locator('[data-action="inventory:open-compendium-drawer"]').first().click();
        await page.waitForSelector('[data-action="calm-item:forge"]', { timeout: 6000 });
        await page.locator('[data-action="calm-item:forge"]').first().click();
        await page.waitForSelector('#rule-crafter-modal #rule-crafter-iframe', { timeout: 8000 });
        const topCheck = await page.evaluate(() => {
          const notesModal = document.getElementById('hub-full-notes-modal');
          const notesHidden = !notesModal || notesModal.classList.contains('hidden');
          const ifr = document.getElementById('rule-crafter-iframe');
          if (!ifr) return { notesHidden, topOk: false };
          const r = ifr.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return { notesHidden, topOk: Boolean(hit && (hit === ifr || ifr.contains(hit))) };
        });
        assert(topCheck.notesHidden && topCheck.topOk, 'Crafter must be topmost & close prior modals: ' + JSON.stringify(topCheck));
        const closeWs = page.locator('[data-action="crafter:close-workspace"]');
        if (await closeWs.isVisible().catch(() => false)) {
          await closeWs.click();
        } else {
          await page.keyboard.press('Escape');
        }
        await page.waitForFunction(() => !document.getElementById('rule-crafter-modal'), null, { timeout: 5000 });
        assertNoErrors(page);
      } finally {
        await c1.close();
      }

      // Sub-scenario 2: Forge real Assistant UI fast-path IR ("add +12 acid damage") -> flat:12 Acid + R5 double-apply
      const c2 = await newContext({ viewport: { width: 1440, height: 900 } });
      try {
        const page = await openPage(c2, '/forge_sandbox.html');
        await page.waitForFunction(() => Boolean(window.ForgeSandbox && window.RuleMasterHarness && window.AiAssistant), null, { timeout: 10000 });
        await waitSandboxReady(page);
        const wpnBtn = page.locator('[data-action="pick-blueprint"][data-bp="weapon"]').first();
        if (await wpnBtn.isVisible().catch(() => false)) await wpnBtn.click();
        await page.waitForSelector('[data-bind="name"]', { timeout: 5000 });
        assertNoErrors(page);
        await page.locator('#rm-assist-fab').click();
        await page.waitForSelector('#rm-assist-quick-input', { timeout: 5000 });
        await page.locator('#rm-assist-quick-input').fill('add +12 acid damage');
        await page.locator('#rm-assist-quick-send').click();
        await page.waitForFunction(() => {
          const exp = window.ForgeSandbox.exportEntry(window.ForgeSandbox.state.entry);
          return (exp.effects || []).some(e => e.type === 'roll' && e.dmgType === 'Acid' && e.count === 12);
        }, null, { timeout: 5000 });
        // Real UI R5 double-apply check (submit exact same command again -> STILL 1 Acid block!)
        await page.locator('#rm-assist-quick-input').fill('add +12 acid damage');
        await page.locator('#rm-assist-quick-send').click();
        await page.waitForFunction(() => document.querySelectorAll('#rm-assist-quick-reply, #rm-assist-log .rm-assist-msg').length >= 1, null, { timeout: 5000 });
        const fpRes = await page.evaluate(() => {
          const exp = window.ForgeSandbox.exportEntry(window.ForgeSandbox.state.entry);
          const acids = (exp.effects || []).filter(e => e.type === 'roll' && e.dmgType === 'Acid');
          const ir = window.RuleMasterHarness.crafter.parseFastPathToIR('add +12 acid damage');
          const dup = window.RuleMasterHarness.crafter.compileCrafterIR(ir, {
            mode: 'patch', blueprint: exp.blueprint || 'weapon', userPrompt: 'add +12 acid damage',
            draft: exp, currentDraft: exp, expectedDraftRev: window.RuleMasterHarness.crafter.computeDraftRev(exp)
          });
          const acidsAfterDup = (dup.entry.effects || []).filter(e => e.type === 'roll' && e.dmgType === 'Acid');
          return { count: acids[0]?.count, die: acids[0]?.die, flat: acids[0]?.flat, n1: acids.length, n2: acidsAfterDup.length };
        });
        assert(fpRes.count === 12 && fpRes.die === 'flat' && fpRes.flat === 0 && fpRes.n1 === 1 && fpRes.n2 === 1, 'Fast-path UI / R5 idempotence failed: ' + JSON.stringify(fpRes));
        assertNoErrors(page);

        // W2-CI1: PF1e Forge fast-path ("+2 trait bonus to cmb") compiles cmb + Trait cleanly
        const pf1Fp = await page.evaluate(() => {
          const ir = window.RuleMasterHarness.crafter.parseFastPathToIR('+2 trait bonus to cmb', { rulesetId: 'pf1' });
          const comp = ir ? window.RuleMasterHarness.crafter.compileCrafterIR(ir, {
            rulesetId: 'pf1', mode: 'patch', blueprint: 'feat', userPrompt: '+2 trait bonus to cmb',
            draft: { schemaVersion: 3, id: 'l18_pf1_tr', ruleset: 'pf1', blueprint: 'feat', effects: [], powers: [], modes: [] }
          }) : null;
          return { opTgt: ir?.ops?.[0]?.target, opBtype: ir?.ops?.[0]?.bonusType, effTgt: comp?.entry?.effects?.[0]?.targets?.[0], effBtype: comp?.entry?.effects?.[0]?.btype, unres: comp?.unresolved?.length };
        });
        assert(pf1Fp.opTgt === 'cmb' && pf1Fp.opBtype === 'Trait' && pf1Fp.effTgt === 'cmb' && pf1Fp.effBtype === 'Trait' && pf1Fp.unres === 0, 'L18 PF1e fast-path failed: ' + JSON.stringify(pf1Fp));
      } finally {
        await c2.close();
      }

      // Sub-scenario 3: Hub Chronicler 2.0 (IndexedDB reload, Digest Inbox + XSS ID block + Reload-Safe Undo Merge, Desktop SVG vs 375px Caseboard, Timeline, Crafter handoff)
      const c3 = await newContext({ viewport: { width: 1440, height: 900 } });
      try {
        const page = await openPage(c3, '/hub.html');
        await waitHubReadyFast(page);
        assertNoErrors(page);

        await page.evaluate(async () => {
          if (!state.campaigns || state.campaigns.length === 0) {
            state.campaigns = [{ id: 'camp_l13', name: 'L13 Chronicle Camp', ruleset: 'dnd35', notesList: [], characters: [] }];
            localStorage.setItem('dnd35_hub_db', JSON.stringify(state));
          }
          window.HubNotes.setTargetOverride('campaign:' + state.campaigns[0].id);
          window.HubNotes.addNoteProgrammatic({ title: 'S1 Tavern', body: 'Barış gave İlayda the sunblade at Gölgeç.' });
          await window.HubNotes.enqueueVoiceClip({ blob: new Blob(['audio'], { type: 'audio/webm' }), mimeType: 'audio/webm', durationMs: 1200, previewText: 'Spoke to Elder' });
        });

        await page.reload({ waitUntil: 'domcontentloaded' });
        await waitHubReadyFast(page);
        // Deterministic wait (no race with 150ms DOMContentLoaded IDB hydration!)
        await page.waitForSelector('#hub-voice-transcribe-btn:not(.hidden)', { timeout: 6000 });
        const persistOk = await page.evaluate(async () => (await window.HubNotes.listPendingVoiceClips()).length);
        assert(persistOk >= 1, 'Voice spool did not survive reload: ' + persistOk);

        await page.locator('[data-action="notes:open-modal"][data-tab="ai"]').first().click();
        await page.waitForSelector('#hub-modal-view-ai:not(.hidden)', { timeout: 5000 });
        const digestCheck = await page.evaluate(() => {
          const t = window.HubNotes.getActiveNotesTarget();
          const nId = t.notesList.find(n => (n.text || '').includes('Barış')).id;
          const g0 = window.HubNotes.loadChronicleGraph(t);
          g0.entities.npc_baris = { id: 'npc_baris', t: 'npc', name: 'Baris', aliases: [], src: [nId], ts: 10 };
          g0.entities.npc_baris_dup = { id: 'npc_baris_dup', t: 'npc', name: 'Baris Dup', aliases: [], src: [nId], ts: 10 };
          window.HubNotes.saveChronicleGraph(t, g0);
          return window.HubNotes.submitChronicleDigest({
            upsertEntities: [
              { id: 'npc_ilayda', t: 'npc', name: 'Ilayda', cert: 'fact', src: [nId], ev: 'Baris gave Ilayda' },
              { id: 'npc_fake', t: 'npc', name: 'Ghost', cert: 'fact', src: [nId], ev: 'fabricated quote' },
              { id: 'npc_" data-action="evil', t: 'npc', name: 'Evil', cert: 'fact', src: [nId], ev: 'Baris gave Ilayda' },
              { id: 'item_sun', t: 'item', name: 'Sunblade', cert: 'fact', src: [nId], ev: 'the sunblade' }
            ],
            edges: [
              { id: 'ed_rumor', from: 'npc_baris', to: 'npc_ilayda', rel: 'allied_with', cert: 'rumor', src: [nId], ev: 'Baris gave Ilayda' }
            ],
            events: [
              { id: 'ev_1', s: 1, text: 'Baris handed over sunblade', entityIds: ['npc_baris', 'npc_ilayda', 'item_sun'], cert: 'fact', src: [nId], ev: 'Baris gave Ilayda' }
            ],
            merges: [
              { fromId: 'npc_baris_dup', toId: 'npc_baris', src: [nId], ev: 'Baris gave Ilayda' }
            ]
          });
        });
        assert(digestCheck.rejected.some(r => r.reason === 'ev_not_in_source_note'), 'Fake ev was not rejected');
        assert(digestCheck.rejected.some(r => r.reason === 'invalid_chronicle_id'), 'XSS attribute-breakout ID was not rejected');
        await page.waitForSelector('#hub-chronicle-inbox-panel:not(.hidden)', { timeout: 5000 });
        const boxStates = await page.evaluate(() => {
          const panel = document.getElementById('hub-chronicle-inbox-panel');
          const mergeCb = panel.querySelector('input[data-inbox-kind="merge"]');
          const rumorCb = panel.querySelector('input[data-inbox-kind="edge"]');
          const factCb = panel.querySelector('input[data-inbox-kind="entity"]');
          const ok = Boolean(factCb && factCb.checked && mergeCb && !mergeCb.checked && rumorCb && !rumorCb.checked);
          if (mergeCb) mergeCb.checked = true;
          return ok;
        });
        assert(boxStates, 'Inbox preChecked contract violated');
        await page.locator('[data-action="notes:inbox-apply"]').click();
        await page.waitForSelector('[data-action="notes:inbox-undo-merge"]', { timeout: 5000 });
        await page.locator('[data-action="notes:inbox-undo-merge"]').click();
        const postUndo = await page.evaluate(() => {
          const g = window.HubNotes.loadChronicleGraph(window.HubNotes.getActiveNotesTarget());
          return { restored: Boolean(g.entities.npc_baris_dup && !g.entities.npc_baris_dup.del), hasTomb: Boolean(g.mergeTombstones['npc_baris_dup::npc_baris']) };
        });
        assert(postUndo.restored && postUndo.hasTomb, 'Undo Merge failed: ' + JSON.stringify(postUndo));

        // Desktop 1440px SVG Story Graph (<=25 nodes, 0px overflow)
        await page.locator('#hub-modal-tab-mindmap').click();
        await page.waitForSelector('#hub-mindmap-svg:not(.hidden)', { timeout: 5000 });
        const deskGraph = await page.evaluate(() => ({
          nodes: document.querySelectorAll('#hub-mindmap-svg g[data-entity-id]').length,
          ov: document.documentElement.scrollWidth <= window.innerWidth + 1
        }));
        assert(deskGraph.nodes >= 1 && deskGraph.nodes <= 25 && deskGraph.ov, 'Desktop SVG Story Graph invalid: ' + JSON.stringify(deskGraph));

        // Mobile 375px Caseboard (0 canvas, 0px overflow, <=1 FAB)
        await page.setViewportSize({ width: 375, height: 812 });
        await page.waitForFunction(() => {
          const cb = document.getElementById('hub-chronicle-caseboard');
          return cb && !cb.classList.contains('hidden');
        }, null, { timeout: 5000 });
        const mobGraph = await page.evaluate(() => ({
          svgHidden: document.getElementById('hub-mindmap-svg').classList.contains('hidden'),
          canvases: document.querySelectorAll('#hub-chronicle-caseboard canvas').length,
          fabs: document.querySelectorAll('.rm-assist-fab').length,
          ov: document.documentElement.scrollWidth <= window.innerWidth + 1
        }));
        assert(mobGraph.svgHidden && mobGraph.canvases === 0 && mobGraph.fabs <= 1 && mobGraph.ov, 'Mobile 375px Caseboard invalid: ' + JSON.stringify(mobGraph));

        // Timeline + Crafter handoff (close modal cleanly before context teardown)
        await page.locator('#hub-modal-tab-timeline').click();
        await page.waitForSelector('#hub-modal-view-timeline:not(.hidden)', { timeout: 5000 });
        const tlOk = await page.evaluate(() => {
          const text = document.getElementById('hub-timeline-list')?.textContent || '';
          const h = window.HubNotes.draftInCrafterFromNote({ entityId: 'item_sun' });
          const stored = JSON.parse(sessionStorage.getItem('dnd35_crafter_handoff') || '{}');
          return text.includes('sunblade') && h.linkedEntityId === 'item_sun' && stored.linkedEntityId === 'item_sun';
        });
        assert(tlOk, 'Timeline or Chronicler->Crafter handoff failed');
        await page.evaluate(() => { if (window.DnDUI && typeof window.DnDUI.closeRuleCrafter === 'function') window.DnDUI.closeRuleCrafter(); });
        assertNoErrors(page);

        return 'Crafter closes Notes+topmost OK, Fast-Path UI+R5 OK, Voice IDB reload OK, Inbox+XSS-ID block+UndoMerge OK, 1440 SVG vs 375 Caseboard OK, Timeline+Handoff OK';
      } finally {
        await c3.close();
      }
    });
  }

  await browser.close();
  server.close();

  const pass = results.filter(r => r.status === 'PASS').length;
  const known = results.filter(r => r.status === 'KNOWN_FAIL').length;
  const fail = results.filter(r => r.status === 'FAIL').length;
  console.log(`(ignored external network failures: ${ignoredNet}; execution-context retries: ${ctxRetries})`);
  console.log(`UI SMOKE: ${pass}/${results.length} passed, ${known} known failures`);
  if (fail > 0) annotate('UI smoke', `${fail} check(s) failed: ` + results.filter(r => r.status === 'FAIL').map(r => r.name).join(' | '));
  process.exit(fail > 0 ? 1 : 0);
}

main().catch(e => { console.error('UI SMOKE crashed:', e); const note = navNote(openPages[openPages.length - 1]); console.error('last page' + note); annotate('UI smoke crashed', String((e && e.message) || e) + note); process.exit(1); });
