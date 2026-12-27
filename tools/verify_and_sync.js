/**
 * ============================================================================
 * JOYFUL-FERMI D&D 3.5e — ZERO-TOKEN SYNC, PARITY & SYNTAX VERIFIER
 * ============================================================================
 * Usage:
 *   & "C:\Users\tarum\AppData\Local\ms-playwright-go\1.57.0\node.exe" tools/verify_and_sync.js
 *
 * Actions performed in < 0.5 seconds with ZERO AI token overhead:
 *   1. Auto-syncs `index.html` -> `character.html` and all core root files -> `webapp/`.
 *   2. Verifies 100% SHA-256 byte-for-byte parity between root and `webapp/`.
 *   3. Verifies zero occurrences of the banned dice emoji U+1F3B2 (\uD83C\uDFB2).
 *   4. Validates JSON syntax across `character_data.json`, `master_db.json`, and `database/*.json`.
 *   5. Validates JS syntax across all `.js` modules and all inline `<script>` blocks in `.html` files.
 * ============================================================================
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const vm = require('vm');
const { execFileSync } = require('child_process');
const { runRuleEngineTests } = require('./test_rule_engine');
const { runDeriveSheetTests } = require('./test_derive_sheet');
const { runAiV3ContractTests } = require('./test_ai_v3_contract');
const { runCharStoreTests } = require('./test_char_store');
const { runAppAtlasRecognitionTests } = require('./test_app_atlas_recognition');
const { runRulesetRegistryTests } = require('./test_ruleset_registry');
const { runRulesetIsolationTests } = require('./test_ruleset_isolation');
const { runRulesetContractTests, runRulesetContractAsyncChecks } = require('./test_ruleset_contract');
const shadowMathGateMod = require('./ruleset_shadow_math_gate');
const dbPathGateMod = require('./database_path_gate');
const RulesetRegistry = require('../rulesets/registry');

const ROOT = path.resolve(__dirname, '..');

// Copies src to dst only when the content differs. On Docker Desktop for Windows (bind-mounted repo),
// fs.copyFileSync now and then fails with EINVAL and leaves dst deleted; fall back to read + write then.
function syncCopy(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  const data = fs.readFileSync(src);
  if (fs.existsSync(dst)) {
    try { if (fs.readFileSync(dst).equals(data)) return; } catch (_) {}
  }
  try {
    fs.copyFileSync(src, dst);
  } catch (err) {
    fs.writeFileSync(dst, data);
  }
}
const WEBAPP = path.join(ROOT, 'webapp');

const CORE_FILES = [
  'index.html',
  'character.html',
  'tailwind_compiled.css',
  'design_tokens.css',
  'char_hud.js',
  'char_combat.js',
  'char_spells.js',
  'char_progression.js',
  'char_inventory.js',
  'hub.html',
  'login.html',
  'forge_sandbox.html',
  'forge_sandbox.js',
  'persona_studio.html',
  'rulesets/registry.js',
  'rulesets/_d20_core.js',
  'rulesets/dnd35.js',
  'rulesets/pf1.js',
  'ui_rulesets/registry.js',
  'ui_rulesets/dnd35_ui.js',
  'ui_rulesets/pf1_ui.js',
  'rule_engine.js',
  'char_store.js',
  'sheet_shell.js',
  'sheet_spine.js',
  'sheet_play.js',
  'sheet_prep.js',
  'sheet_gear.js',
  'sheet_build.js',
  'sheet_modals.js',
  'styles/sheet_shell.css',
  'styles/hub_calm.css',
  'ui_components.js',
  'rule_master_harness.js',
  'rule_master.js',
  'rule_master_ai_schema.json',
  'ui_shared.js',
  'supabase_auth.js',
  'srd_compendium.js',
  'campaign_db.js',
  'rule_pack_importer.js',
  'hub_dice.js',
  'hub_notes.js',
  'hub_ai.js',
  'ai_assistant.js',
  'app_atlas.js',
  'dice3d.js'
];

const DB_FILES = fs.readdirSync(path.join(ROOT, 'database')).filter(f => f.endsWith('.json')).sort();

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

// ---------------------------------------------------------------------------
// 0. Automatic cache-bust versions for local JS/CSS.
// Every local .js/.css reference gets `?v=<first 10 hex of sha256(content)>`, so a changed file always
// gets a new URL and vercel.json can serve `?v=` URLs as immutable. Line endings are normalised before
// hashing so CRLF and LF checkouts produce the same version. Covers:
//   a) string literals in root JS that load another local file at runtime ('file.js?v=...'),
//   b) <script src> and <link href> (stylesheet, prefetch, preload) in root HTML pages.
// character.html is skipped (it is a copy of index.html made in step 1). External URLs are left alone.
// Idempotent: a second run computes the same hashes and writes nothing.
// ---------------------------------------------------------------------------
const ASSET_VERSION_JS_SKIP = new Set();

function assetVersion(absPath) {
  const text = fs.readFileSync(absPath).toString('latin1').replace(/\r\n/g, '\n');
  return crypto.createHash('sha256').update(text, 'latin1').digest('hex').slice(0, 10);
}

function resolveLocalAsset(url) {
  if (/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(url)) return null; // http:, https:, data:, protocol-relative
  const clean = url.split('#')[0].split('?')[0];
  if (!/\.(js|css)$/i.test(clean)) return null;
  return { clean, abs: path.join(ROOT, clean.replace(/^\/+/, '')) };
}

function withVersion(url, clean, version) {
  const qIdx = url.indexOf('?');
  const query = qIdx >= 0 ? url.slice(qIdx + 1).split('#')[0] : '';
  const params = query.split('&').filter(p => p && !/^v=/.test(p));
  params.push('v=' + version);
  return clean + '?' + params.join('&');
}

function autoVersionAssets() {
  let checked = 0, updated = 0;
  const changedFiles = new Set();
  const missing = [];

  // a) Runtime loaders in root JS & rulesets/*.js (fixed point, so a chain a.js -> b.js -> c.js settles in one run).
  const rulesetsDir = path.join(ROOT, 'rulesets');
  const rulesetJsFiles = fs.existsSync(rulesetsDir)
    ? fs.readdirSync(rulesetsDir).filter(f => f.endsWith('.js')).sort().map(f => 'rulesets/' + f)
    : [];
  const jsFiles = [
    ...fs.readdirSync(ROOT).filter(f => f.endsWith('.js') && !ASSET_VERSION_JS_SKIP.has(f)).sort(),
    ...rulesetJsFiles
  ];
  const literalRegex = /(['"`])([A-Za-z0-9_./-]+\.(?:js|css))\?v=([A-Za-z0-9_.-]*)\1/g;
  for (let pass = 0; ; pass++) {
    if (pass > 5) throw new Error('Asset version step did not settle (circular runtime references?)');
    let passChanges = 0;
    for (const rel of jsFiles) {
      const full = path.join(ROOT, rel);
      const text = fs.readFileSync(full, 'utf8');
      const next = text.replace(literalRegex, (all, q, file, oldV) => {
        const loc = resolveLocalAsset(file);
        if (!loc) return all;
        if (pass === 0) checked++;
        if (!fs.existsSync(loc.abs)) { missing.push(`${rel} -> ${file}`); return all; }
        const v = assetVersion(loc.abs);
        if (v === oldV) return all;
        passChanges++;
        return `${q}${file}?v=${v}${q}`;
      });
      if (next !== text) { fs.writeFileSync(full, next); changedFiles.add(rel); }
    }
    updated += passChanges;
    if (!passChanges) break;
  }

  // b) <script src> / <link href> in root HTML pages.
  const htmlFiles = fs.readdirSync(ROOT).filter(f => f.endsWith('.html') && f !== 'character.html').sort();
  for (const rel of htmlFiles) {
    const full = path.join(ROOT, rel);
    const text = fs.readFileSync(full, 'utf8');
    const next = text.replace(/<(script|link)\b[^>]*>/gi, (tag, tagName) => {
      const attr = tagName.toLowerCase() === 'script' ? 'src' : 'href';
      return tag.replace(new RegExp(`(\\s${attr}\\s*=\\s*)(["'])([^"']+)\\2`, 'i'), (all, pre, q, url) => {
        const loc = resolveLocalAsset(url);
        if (!loc) return all;
        checked++;
        if (!fs.existsSync(loc.abs)) { missing.push(`${rel} -> ${url}`); return all; }
        const nextUrl = withVersion(url, loc.clean, assetVersion(loc.abs));
        if (nextUrl === url) return all;
        updated++;
        return `${pre}${q}${nextUrl}${q}`;
      });
    });
    if (next !== text) { fs.writeFileSync(full, next); changedFiles.add(rel); }
  }

  if (missing.length) {
    throw new Error(`Asset version step: referenced local file(s) not found: ${missing.join(', ')}`);
  }
  return { checked, updated, files: [...changedFiles] };
}

async function main() {
  const startMs = Date.now();
  let errors = 0;

  // 0. Content-hash cache-bust versions (before any copy, so character.html and webapp/ get the new tags)
  try {
    const av = autoVersionAssets();
    console.log(`🔖 Asset versions: ${av.updated} reference(s) updated, ${av.checked} local JS/CSS reference(s) checked${av.files.length ? ' (' + av.files.join(', ') + ')' : ''}.`);
  } catch (avErr) {
    console.error(`[FAIL] ${avErr.message}`);
    console.error('\n❌ VERIFICATION FAILED: fix the asset reference before syncing.');
    process.exit(1);
  }

  // 1. Sync index.html -> character.html
  const indexPath = path.join(ROOT, 'index.html');
  const charPath = path.join(ROOT, 'character.html');
  if (fs.existsSync(indexPath)) {
    syncCopy(indexPath, charPath);
  }

  // 2. Sync all CORE_FILES -> webapp/
  for (const rel of CORE_FILES) {
    const src = path.join(ROOT, rel);
    const dst = path.join(WEBAPP, rel);
    if (fs.existsSync(src)) {
      syncCopy(src, dst);
    }
  }

  // 2b. Verify & Auto-Sync srd_index.json chunk hashes across `database/` and any ruleset subdir `database/<rs>/`
  function syncDatabaseDir(relDbBase) {
    const absDbDir = path.join(ROOT, relDbBase);
    const srdIdxPath = path.join(absDbDir, 'srd_index.json');
    if (!fs.existsSync(srdIdxPath)) return;
    try {
      const idxData = JSON.parse(fs.readFileSync(srdIdxPath, 'utf8'));
      let idxChanged = false;

      if (idxData && idxData.chunks && Array.isArray(idxData.index)) {
        let resolveBookCodeFn = null;
        try {
          const manifest = RulesetRegistry.listRulesets().find(m => m && (m.dbBasePath || 'database') === relDbBase) || null;
          if (manifest && manifest.status === 'active' && manifest.scriptPath && fs.existsSync(path.join(ROOT, manifest.scriptPath))) {
            const regCode = fs.readFileSync(path.join(ROOT, 'rulesets', 'registry.js'), 'utf8');
            const coreCode = fs.readFileSync(path.join(ROOT, 'rulesets', '_d20_core.js'), 'utf8');
            const pluginCode = fs.readFileSync(path.join(ROOT, manifest.scriptPath), 'utf8');
            const compCode = fs.readFileSync(path.join(ROOT, 'srd_compendium.js'), 'utf8');
            const sb = {
              console: { log() {}, warn() {}, error() {} },
              Math, Date, JSON, Object, Array, Map, Set, RegExp, String, Number, Boolean, Error, Promise,
              setTimeout, clearTimeout
            };
            sb.globalThis = sb;
            sb.window = sb;
            vm.runInNewContext(regCode, sb, { filename: 'rulesets/registry.js' });
            vm.runInNewContext(coreCode, sb, { filename: 'rulesets/_d20_core.js' });
            vm.runInNewContext(pluginCode, sb, { filename: manifest.scriptPath });
            vm.runInNewContext(compCode, sb, { filename: 'srd_compendium.js' });
            if (sb.SrdCompendium && typeof sb.SrdCompendium.resolveBookCode === 'function') {
              resolveBookCodeFn = sb.SrdCompendium.resolveBookCode;
            }
          }
        } catch (_) {}
        const rawBookCounts = Object.create(null);
        const scannedChunks = new Set();
        const validIdsByChunk = new Map();
        const rowsById = new Map(idxData.index.map(r => [r && r.id, r]));
        for (const [chunkName, meta] of Object.entries(idxData.chunks)) {
          const chunkPath = path.join(absDbDir, chunkName);
          if (!fs.existsSync(chunkPath)) {
            delete idxData.chunks[chunkName];
            idxChanged = true;
            continue;
          }
          const parsed = JSON.parse(fs.readFileSync(chunkPath, 'utf8'));
          const records = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.entries) ? parsed.entries : null);
          if (!records) continue;
          scannedChunks.add(chunkName);
          const validIds = new Set();
          validIdsByChunk.set(chunkName, validIds);
          let count = 0;
          for (const rec of records) {
            if (!rec || !rec.id) continue;
            validIds.add(rec.id);
            count++;
            if (resolveBookCodeFn) {
              const bCode = resolveBookCodeFn(rec, chunkName);
              if (bCode && bCode !== 'CUSTOM') rawBookCounts[bCode] = (rawBookCounts[bCode] || 0) + 1;
            }
            const row = rowsById.get(rec.id);
            if (row) {
              if (row.n === undefined && row.name !== undefined) {
                const shortRow = { id: row.id, n: row.name, t: row.type, c: row.category || '', s: row.slot || 'None', f: chunkName };
                Object.keys(row).forEach(k => delete row[k]);
                Object.assign(row, shortRow);
                idxChanged = true;
              } else if (row.f !== chunkName) {
                row.f = chunkName;
                idxChanged = true;
              }
              continue;
            }
            const lvl = (rec.type === 'Spell' || rec.type === 'Power' || rec.type === 'Maneuver' || rec.type === 'Stance' || rec.type === 'Vestige' || rec.type === 'Soulmeld' || rec.type === 'Mystery' || rec.type === 'Utterance')
              ? (rec.level ?? rec.spell?.vestigeLvl ?? rec.spell?.maneuverLvl)
              : (rec.type === 'Monster' ? rec.cr : rec.minLevel);
            const newRow = { id: rec.id, n: rec.name, t: rec.type, c: rec.category || '', s: rec.slot || 'None', f: chunkName };
            if (lvl !== undefined && lvl !== null) newRow.l = lvl;
            if (rec.isFighterBonusFeat) newRow.fb = 1;
            idxData.index.push(newRow);
            rowsById.set(rec.id, newRow);
            idxChanged = true;
          }
          if (meta && meta.count !== count && count > 0) {
            meta.count = count;
            idxChanged = true;
          }
        }
        const pruned = idxData.index.filter((r) => {
          if (!r || !r.id || !r.f) return false;
          if (!scannedChunks.has(r.f)) return false;
          return validIdsByChunk.get(r.f).has(r.id);
        });
        if (pruned.length !== idxData.index.length) {
          idxData.index = pruned;
          idxChanged = true;
        }
        if (idxData.totalEntries !== idxData.index.length) {
          idxData.totalEntries = idxData.index.length;
          idxChanged = true;
        }
        if (resolveBookCodeFn) {
          const sortedBookCounts = {};
          Object.keys(rawBookCounts).sort().forEach((k) => { sortedBookCounts[k] = rawBookCounts[k]; });
          if (JSON.stringify(idxData.bookCounts || null) !== JSON.stringify(sortedBookCounts)) {
            idxData.bookCounts = sortedBookCounts;
            idxChanged = true;
          }
        }
      }

      if (idxData && idxData.chunks) {
        const allHashes = [];
        for (const [chunkName, meta] of Object.entries(idxData.chunks)) {
          const chunkPath = path.join(absDbDir, chunkName);
          if (fs.existsSync(chunkPath)) {
            const actualHash = sha256(chunkPath).slice(0, 16);
            allHashes.push(actualHash);
            if (meta.hash !== actualHash) {
              meta.hash = actualHash;
              idxChanged = true;
            }
            const actualBytes = fs.statSync(chunkPath).size;
            if (meta.bytes !== actualBytes) {
              meta.bytes = actualBytes;
              idxChanged = true;
            }
          }
        }
        if (idxChanged) {
          allHashes.push(crypto.createHash('sha256').update(JSON.stringify({ index: idxData.index || [], bookCounts: idxData.bookCounts || {} })).digest('hex').slice(0, 16));
          idxData.compendiumHash = crypto.createHash('sha256').update(allHashes.join(':')).digest('hex').slice(0, 16);
          fs.writeFileSync(srdIdxPath, JSON.stringify(idxData, null, 2) + '\n', 'utf8');
        }
      }
    } catch (e) {
      console.error(`[FAIL] ${relDbBase}/srd_index.json hash check error: ${e.message}`);
      errors++;
    }
  }

  function copyDatabaseSubdir(relDbBase) {
    const absDbDir = path.join(ROOT, relDbBase);
    const dstDbDir = path.join(WEBAPP, relDbBase);
    if (!fs.existsSync(absDbDir)) return;
    fs.mkdirSync(dstDbDir, { recursive: true });
    const files = fs.readdirSync(absDbDir).filter(f => f.endsWith('.json') || f.endsWith('.md')).sort();
    const dbSyncFiles = new Set(files);
    const srdIdxPath = path.join(absDbDir, 'srd_index.json');
    if (fs.existsSync(srdIdxPath)) {
      try {
        const idxForSync = JSON.parse(fs.readFileSync(srdIdxPath, 'utf8'));
        Object.keys((idxForSync && idxForSync.chunks) || {}).forEach(name => dbSyncFiles.add(name));
      } catch (_) {}
    }
    for (const rel of dbSyncFiles) {
      const src = path.join(absDbDir, rel);
      const dst = path.join(dstDbDir, rel);
      if (fs.existsSync(src)) syncCopy(src, dst);
    }
    for (const existing of fs.readdirSync(dstDbDir)) {
      if (!existing.endsWith('.json') && !existing.endsWith('.md')) continue;
      if (!fs.existsSync(path.join(absDbDir, existing))) {
        fs.unlinkSync(path.join(dstDbDir, existing));
      }
    }
  }

  const dbBases = ['database'];
  for (const m of RulesetRegistry.listRulesets()) {
    if (m && m.dbBasePath && m.dbBasePath !== 'database' && fs.existsSync(path.join(ROOT, m.dbBasePath))) {
      dbBases.push(m.dbBasePath);
    }
  }
  for (const relDbBase of dbBases) {
    syncDatabaseDir(relDbBase);
    copyDatabaseSubdir(relDbBase);
  }

  // 4. Verify SHA-256 parity
  for (const rel of CORE_FILES) {
    const src = path.join(ROOT, rel);
    const dst = path.join(WEBAPP, rel);
    if (!fs.existsSync(src) || !fs.existsSync(dst)) continue;
    const h1 = sha256(src);
    const h2 = sha256(dst);
    if (h1 !== h2) {
      console.error(`[FAIL] Parity mismatch: ${rel}`);
      errors++;
    }
  }

  // 5. Check banned dice emoji (\uD83C\uDFB2) + syntax check
  const BANNED = '\uD83C\uDFB2';
  for (const rel of CORE_FILES) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) continue;
    const text = fs.readFileSync(full, 'utf8');

    if (text.includes(BANNED) || /\\uD83C\\uDFB2|\\u\{1F3B2\}|&#(127922|x1F3B2);/i.test(text)) {
      console.error(`[FAIL] Banned dice emoji U+1F3B2 detected in: ${rel}`);
      errors++;
    }

    if (rel.endsWith('.html') && /<html[^>]*\blang\s*=\s*["']tr["']/i.test(text)) {
      console.error(`[FAIL] <html lang="tr"> detected in ${rel} (causes CSS uppercase 'i' -> 'İ' bug). Use <html lang="en">.`);
      errors++;
    }

    if (rel.endsWith('.json')) {
      try {
        JSON.parse(text);
      } catch (e) {
        console.error(`[FAIL] JSON syntax error in ${rel}: ${e.message}`);
        errors++;
      }
    } else if (rel.endsWith('.js')) {
      try {
        new vm.Script(text, { filename: rel });
      } catch (e) {
        console.error(`[FAIL] JS syntax error in ${rel}: ${e.message}`);
        errors++;
      }

      // 5c. Architectural Guardrails (No Proxy alien patterns, no duplicate static catalogs in UI modules)
      if (/\bnew\s+Proxy\s*\(/.test(text)) {
        console.error(`[FAIL] Architectural violation in ${rel}: 'new Proxy()' is banned per project consistency rules.`);
        errors++;
      }
      if (/const\s+(DND35_FEAT_CATALOG|DND35_HOMEBREW_BOONS_CATALOG|DND35_FLAWS_CATALOG|DND35_WARLOCK_INVOCATIONS|SRD_WEAPON_PROPERTIES|DND35_CLERIC_DOMAINS)\s*=/.test(text)) {
        console.error(`[FAIL] Architectural violation in ${rel}: Duplicate static catalog definition detected. Use SrdCompendium single-source-of-truth.`);
        errors++;
      }
    } else if (rel.endsWith('.html') && rel !== 'character.html') {
      const scriptRegex = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
      let m, idx = 0;
      while ((m = scriptRegex.exec(text)) !== null) {
        if (/\bsrc\s*=/i.test(m[1])) continue;
        idx++;
        try {
          new vm.Script(m[2], { filename: `${rel}#script-${idx}` });
        } catch (e) {
          console.error(`[FAIL] Inline <script #${idx}> syntax error in ${rel}: ${e.message}`);
          errors++;
        }
      }

      // 5b. Validate HTML inline event handlers (onclick, onchange, oninput, onsubmit) outside <script> blocks
      const htmlWithoutScripts = text.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (match) => '\n'.repeat(match.split('\n').length - 1));
      const handlerRegex = /\b(onclick|onchange|oninput|onsubmit)\s*=\s*"([^"]*)"/gi;
      let hm;
      while ((hm = handlerRegex.exec(htmlWithoutScripts)) !== null) {
        const attrName = hm[1];
        const rawCode = hm[2]
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>');
        try {
          new vm.Script(`(function(event){ ${rawCode} })`, { filename: `${rel}#${attrName}` });
        } catch (e) {
          const lineNo = htmlWithoutScripts.slice(0, hm.index).split('\n').length;
          console.error(`[FAIL] Inline ${attrName} syntax error in ${rel}:${lineNo} -> ${rawCode} (${e.message})`);
          errors++;
        }
      }
    }
  }

  // 6. Mojibake & Turkish Character Audit across active UI/Logic files
  const AUDIT_FILES = [
    'index.html', 'char_hud.js', 'char_combat.js', 'char_spells.js',
    'char_progression.js', 'char_inventory.js', 'rule_engine.js',
    'char_store.js', 'ui_components.js', 'design_tokens.css',
    'rule_master.js', 'ui_shared.js', 'hub.html',
    'supabase_auth.js', 'login.html', 'rule_master_ai_schema.json',
    'rule_pack_importer.js'
  ];
  const trCharRegex = /[çğıöşüÇĞİÖŞÜ]|\\u013[01]|\\u011[eEfF]|\\u015[eEfF]|\\u00[fFdDcCeE][6cC7]/;
  const trWordRegex = /\b(Tur|Sonraki|Karakter|Karaktere|Karakterine|Notlar|Kapat|Savunma|Yuva|Silah|Silahlar|Kalkan|Kalkanlar|Sadece|Fiziksel|Seviye|seviye|Seviyesi|Seviyede|Puan|Kalan|Zar|Standart|Eylem|Acil|Kemer|Orta|Bileklik|Eldiven|Manevra|Manevralar|MASASI|Katalog|Profil|Resmi|Havuzu|Havuz|Klasik|Alt Etki|Boyun|Kolye|Omuz|Pelerin|Kollar|Eller|Bel|Ayak|Basit|Egzotik|Hafif|Uygun|Ekstra|Hasar|Kampanya|Davet|Kodu|Kontrol|Ediliyor|Beceri|Limiti|Hassas|Olmadan|Yerel|Misafir|Olarak|Kullan|Adet|devrede|Devrede|Modifiyeri|Modifiyeriniz|Senkron|Bulut|Ceza|Otomatik|Serbest|Metin|Daha Fazla|Daralt|Yok|Evet|Ana El|Mevcut|Gereken|Gerekli|Kilitlendi|Dua|Menzil|Hedef|Siperde|Delici|Kesici|Ezici|Harca|Aktif|Pasif|Kaydedildi|Silindi|Eklendi|Bilgi|Hata|Feda|Fedasiz|Vazgec|Toplam|Fazla|Harcama|Dinlenme|Uykusu|Saat|Dk|Uyumsuz|Asa|Fiyat|Kademe)\b/;
  const mojibakeRegex = /\uFFFD|Ǭ/;
  const trSummary = [];
  let totalActiveTrLines = 0;

  const detailTarget = process.argv[2];
  for (const rel of AUDIT_FILES) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) continue;
    const lines = fs.readFileSync(full, 'utf8').split('\n');
    let activeTr = 0;
    let mojibakeCount = 0;
    lines.forEach((line, idx) => {
      if (mojibakeRegex.test(line)) mojibakeCount++;
      const trim = line.trim();
      if (trim.startsWith('//') || trim.startsWith('/*') || trim.startsWith('*') || trim.startsWith('<!--')) return;
      const codeOnly = trim.replace(/\s*\/\/.*$/, '').replace(/<!--.*?-->/g, '');
      if (trCharRegex.test(codeOnly) || trWordRegex.test(codeOnly) || mojibakeRegex.test(codeOnly)) {
        activeTr++;
        if (detailTarget === rel || detailTarget === 'all') {
          console.log(`  [${rel}:${idx + 1}] ${codeOnly.slice(0, 140)}`);
        }
      }
    });
    if (activeTr > 0 || mojibakeCount > 0) {
      totalActiveTrLines += activeTr;
      trSummary.push(`${rel}:${activeTr}${mojibakeCount > 0 ? `(mojibake:${mojibakeCount})` : ''}`);
    }
  }

  // 6b. Strangler Fig Technical Debt Ratchet Gate (Inline Events & Global Assignments)
  const RATCHET_EXCLUDE = new Set([
    'character.html',
    'tailwind.config.js'
  ]);
  const RATCHET_LIMITS = {
    'index.html':         { inlineEvents: 0,   windowAssigns: 0 },
    'char_hud.js':        { inlineEvents: 0,   windowAssigns: 19 },
    'char_combat.js':     { inlineEvents: 0,   windowAssigns: 58 },
    'char_spells.js':     { inlineEvents: 0,   windowAssigns: 45 },
    'char_progression.js':{ inlineEvents: 0,   windowAssigns: 12 },
    'char_inventory.js':  { inlineEvents: 0,   windowAssigns: 19 },
    'rule_engine.js':     { inlineEvents: 0,   windowAssigns: 1 },
    'char_store.js':      { inlineEvents: 0,   windowAssigns: 1 },
    'sheet_shell.js':     { inlineEvents: 0,   windowAssigns: 1 },
    'sheet_spine.js':     { inlineEvents: 0,   windowAssigns: 0 },
    'sheet_play.js':      { inlineEvents: 0,   windowAssigns: 0 },
    'sheet_prep.js':      { inlineEvents: 0,   windowAssigns: 0 },
    'sheet_gear.js':      { inlineEvents: 0,   windowAssigns: 0 },
    'sheet_build.js':     { inlineEvents: 0,   windowAssigns: 0 },
    'sheet_modals.js':    { inlineEvents: 0,   windowAssigns: 0 },
    'ui_components.js':   { inlineEvents: 0,   windowAssigns: 2 },
    'rule_master_harness.js': { inlineEvents: 0, windowAssigns: 0 },
    'rule_master.js':     { inlineEvents: 0,   windowAssigns: 1 },
    'ui_shared.js':       { inlineEvents: 0,   windowAssigns: 0 },
    'hub.html':           { inlineEvents: 0,   windowAssigns: 10 },
    'login.html':         { inlineEvents: 0,   windowAssigns: 0 },
    'supabase_auth.js':   { inlineEvents: 0,   windowAssigns: 1 },
    'srd_compendium.js':  { inlineEvents: 0,   windowAssigns: 0 },
    'campaign_db.js':     { inlineEvents: 0,   windowAssigns: 0 },
    'rule_pack_importer.js': { inlineEvents: 0, windowAssigns: 0 },
    'hub_dice.js':        { inlineEvents: 0,   windowAssigns: 34 },
    'hub_notes.js':       { inlineEvents: 0,   windowAssigns: 1 },
    'hub_ai.js':          { inlineEvents: 0,   windowAssigns: 0 },
    'ai_assistant.js':    { inlineEvents: 0,   windowAssigns: 0 },
    'app_atlas.js':       { inlineEvents: 0,   windowAssigns: 0 },
    'dice3d.js':          { inlineEvents: 0,   windowAssigns: 0 },
    'forge_sandbox.html': { inlineEvents: 0,   windowAssigns: 0 },
    'forge_sandbox.js':   { inlineEvents: 0,   windowAssigns: 1 },
    'persona_studio.html':{ inlineEvents: 0,   windowAssigns: 0 },
    'rulesets/registry.js':  { inlineEvents: 0, windowAssigns: 0 },
    'rulesets/_d20_core.js': { inlineEvents: 0, windowAssigns: 0 },
    'rulesets/dnd35.js':     { inlineEvents: 0, windowAssigns: 0 },
    'rulesets/pf1.js':       { inlineEvents: 0, windowAssigns: 0 },
    'ui_rulesets/registry.js': { inlineEvents: 0, windowAssigns: 0 },
    'ui_rulesets/dnd35_ui.js': { inlineEvents: 0, windowAssigns: 0 },
    'ui_rulesets/pf1_ui.js':   { inlineEvents: 0, windowAssigns: 0 }
  };
  const DEFAULT_NEW_FILE_CAP = { inlineEvents: 0, windowAssigns: 2 };
  const inlineEventRatchetRegex = /\bon(click|dblclick|change|input|keydown|keyup|keypress|submit|focus|blur|mousedown|mouseup|mouseover|mouseout|mouseenter|mouseleave|pointerdown|pointerup|touchstart|touchend|dragstart|dragover|dragleave|drop|wheel|scroll|contextmenu)\s*=/gi;
  const windowAssignRatchetRegex = /\bwindow\.[a-zA-Z0-9_$]+\s*=(?!=)/g;
  let totalInline = 0, maxInline = 0, totalWin = 0, maxWin = 0;

  const rootCandidateFiles = [
    ...fs.readdirSync(ROOT).filter(f => (f.endsWith('.js') || f.endsWith('.html')) && !RATCHET_EXCLUDE.has(f)).sort(),
    ...(fs.existsSync(path.join(ROOT, 'rulesets')) ? fs.readdirSync(path.join(ROOT, 'rulesets')).filter(f => f.endsWith('.js')).map(f => 'rulesets/' + f).sort() : []),
    ...(fs.existsSync(path.join(ROOT, 'ui_rulesets')) ? fs.readdirSync(path.join(ROOT, 'ui_rulesets')).filter(f => f.endsWith('.js')).map(f => 'ui_rulesets/' + f).sort() : [])
  ];

  for (const rel of rootCandidateFiles) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) continue;
    const cap = RATCHET_LIMITS[rel] || DEFAULT_NEW_FILE_CAP;
    const text = fs.readFileSync(full, 'utf8');
    const inlineCount = (text.match(inlineEventRatchetRegex) || []).length;
    const winCount = (text.match(windowAssignRatchetRegex) || []).length;
    totalInline += inlineCount;
    maxInline += cap.inlineEvents;
    totalWin += winCount;
    maxWin += cap.windowAssigns;
    if (inlineCount > cap.inlineEvents) {
      console.error(`[FAIL] Ratchet gate exceeded in ${rel}: inlineEvents=${inlineCount} > cap=${cap.inlineEvents}`);
      errors++;
    } else if (RATCHET_LIMITS[rel] && inlineCount < cap.inlineEvents) {
      console.log(`📉 Ratchet can be tightened in ${rel}: inlineEvents=${inlineCount} < cap=${cap.inlineEvents}`);
    }
    if (winCount > cap.windowAssigns) {
      console.error(`[FAIL] Ratchet gate exceeded in ${rel}: windowAssigns=${winCount} > cap=${cap.windowAssigns}`);
      errors++;
    } else if (RATCHET_LIMITS[rel] && winCount < cap.windowAssigns) {
      console.log(`📉 Ratchet can be tightened in ${rel}: windowAssigns=${winCount} < cap=${cap.windowAssigns}`);
    }
  }

  // 6c. Delegated Action Registration Completeness Gate (index.html + hub.html + modules)
  const ACTION_PRODUCER_FILES = ['index.html', 'sheet_spine.js', 'sheet_play.js', 'sheet_prep.js', 'sheet_gear.js', 'sheet_build.js', 'sheet_modals.js', 'ui_rulesets/dnd35_ui.js', 'ui_rulesets/pf1_ui.js', 'char_hud.js', 'char_combat.js', 'char_spells.js', 'char_progression.js', 'char_inventory.js', 'rule_master.js', 'hub.html', 'hub_notes.js', 'ui_shared.js', 'supabase_auth.js'];
  const ACTION_REGISTRY_FILES = ['ui_components.js', 'sheet_spine.js', 'sheet_play.js', 'sheet_prep.js', 'sheet_gear.js', 'sheet_build.js', 'sheet_modals.js', 'ui_rulesets/dnd35_ui.js', 'ui_rulesets/pf1_ui.js', 'char_hud.js', 'char_combat.js', 'char_spells.js', 'char_progression.js', 'char_inventory.js', 'char_store.js', 'rule_master.js', 'hub.html', 'hub_dice.js', 'hub_notes.js', 'ui_shared.js', 'supabase_auth.js'];
  const registeredActions = new Set();
  for (const rel of ACTION_REGISTRY_FILES) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) continue;
    const text = fs.readFileSync(full, 'utf8');
    for (const m of text.matchAll(/(?:Actions|actionsApi)\.register\(\s*['"]([^'"]+)['"]/g)) {
      registeredActions.add(m[1]);
    }
  }
  for (const rel of ACTION_PRODUCER_FILES) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) continue;
    const text = fs.readFileSync(full, 'utf8');
    for (const m of text.matchAll(/data-(?:change-|input-|submit-|keydown-|keyup-)?action=['"]([^'"$\s]+)['"]/g)) {
      const act = m[1];
      if (act === '...' || act.includes('${')) continue;
      if (!registeredActions.has(act)) {
        console.error(`[FAIL] Unregistered delegated UI action in ${rel}: "${act}"`);
        errors++;
      }
    }
    for (const m of text.matchAll(/\.dataset\.(?:action|changeAction|inputAction|submitAction|keydownAction|keyupAction)\s*=\s*['"]([^'"]+)['"]/g)) {
      const act = m[1];
      if (!registeredActions.has(act)) {
        console.error(`[FAIL] Unregistered dataset UI action assignment in ${rel}: "${act}"`);
        errors++;
      }
    }
  }

  // 6d. Undefined CSS Class Gate (the stylesheet is pre-compiled; a class with no rule does nothing)
  try {
    const { findUndefinedClasses } = require('./css_class_gate.js');
    const classGate = findUndefinedClasses(ROOT);
    for (const u of classGate.undefinedClasses) {
      console.error(`[FAIL] Undefined CSS class "${u.token}" (${u.count} use(s), first at ${u.first}). Use an existing compiled class or an inline style, or rebuild tailwind_compiled.css.`);
      errors++;
    }
    for (const t of classGate.staleAllowlist) {
      console.log(`📉 tools/css_class_allowlist.json can be tightened: "${t}" now has a CSS rule.`);
    }
  } catch (cgErr) {
    console.error(`[FAIL] CSS class gate crashed: ${cgErr.message}`);
    errors++;
  }

  // 6d-2. Track A4: Undefined --calm-* / --spark-* CSS Variable Gate (without fallback)
  try {
    const tokenScanFiles = [
      'design_tokens.css', 'styles/sheet_shell.css', 'styles/hub_calm.css',
      'index.html', 'hub.html', 'login.html', 'forge_sandbox.html',
      'sheet_shell.js', 'sheet_spine.js', 'sheet_play.js', 'sheet_prep.js', 'sheet_gear.js', 'sheet_build.js', 'sheet_modals.js',
      'ui_components.js', 'ui_shared.js', 'char_hud.js', 'char_combat.js', 'char_spells.js', 'char_progression.js', 'char_inventory.js',
      'forge_sandbox.js', 'rule_master.js', 'ai_assistant.js', 'rule_pack_importer.js', 'hub_dice.js', 'hub_notes.js', 'hub_ai.js'
    ].filter(rel => fs.existsSync(path.join(ROOT, rel)));
    const definedVars = new Set(['--calm-dice-color']);
    const undefUses = [];
    const perFileLines = tokenScanFiles.map(rel => ({ rel, lines: fs.readFileSync(path.join(ROOT, rel), 'utf8').split(/\r?\n/) }));
    for (const { lines } of perFileLines) {
      for (const ln of lines) {
        for (const m of ln.matchAll(/(--(?:calm|spark)-[a-zA-Z0-9_-]+)\s*:/g)) definedVars.add(m[1]);
        for (const m of ln.matchAll(/setProperty\s*\(\s*['"](--(?:calm|spark)-[a-zA-Z0-9_-]+)['"]/g)) definedVars.add(m[1]);
      }
    }
    for (const { rel, lines } of perFileLines) {
      lines.forEach((ln, idx) => {
        for (const m of ln.matchAll(/var\(\s*(--(?:calm|spark)-[a-zA-Z0-9_-]+)\s*(,)?/g)) {
          if (!m[2] && !definedVars.has(m[1])) {
            undefUses.push(`${rel}:${idx + 1} ${m[1]}`);
          }
        }
      });
    }
    if (undefUses.length > 0) {
      console.error(`[FAIL] Undefined CSS custom property without fallback (Track A4): ${undefUses.join(', ')}`);
      errors++;
    }
  } catch (cssVarErr) {
    console.error(`[FAIL] CSS token gate crashed: ${cssVarErr.message}`);
    errors++;
  }

  // 6e. Unescaped HTML Interpolation Ratchet (names/labels/descriptions written into markup unescaped)
  try {
    const { scan: scanUnescapedInterp } = require('./unescaped_interp_gate.js');
    for (const r of scanUnescapedInterp(ROOT)) {
      const cap = r.cap === undefined ? 0 : r.cap;
      if (r.count > cap) {
        const sample = r.hits.slice(0, 5).map(h => `${r.file}:${h.line} ${h.expr}`).join(', ');
        console.error(`[FAIL] Unescaped HTML interpolation ratchet exceeded in ${r.file}: ${r.count} > cap=${cap}. Wrap the value in UI.escapeHtml()/UI.escapeAttr(). e.g. ${sample}`);
        errors++;
      } else if (r.count < cap) {
        console.log(`📉 Ratchet can be tightened in ${r.file}: unescapedInterp=${r.count} < cap=${cap} (tools/unescaped_interp_caps.json)`);
      }
    }
  } catch (uiErr) {
    console.error(`[FAIL] Unescaped interpolation gate crashed: ${uiErr.message}`);
    errors++;
  }

  // 6f. AppAtlas Selector & Integrity Gate (0-token English-only UI guide contract)
  try {
    const atlas = require(path.join(ROOT, 'app_atlas.js'));
    const validPages = new Set(['sheet', 'hub', 'crafter']);
    const validSheetTabs = new Set(['tab-combat', 'tab-spells', 'tab-inventory', 'tab-core', 'tab-dice']);
    const pageSources = {
      sheet: ['index.html', 'char_hud.js', 'char_combat.js', 'char_spells.js', 'char_inventory.js', 'char_progression.js', 'sheet_spine.js', 'sheet_play.js', 'sheet_prep.js', 'sheet_gear.js', 'sheet_build.js', 'sheet_modals.js', 'ui_rulesets/dnd35_ui.js', 'ui_rulesets/pf1_ui.js'],
      hub: ['hub.html', 'hub_notes.js'],
      crafter: ['forge_sandbox.html', 'forge_sandbox.js']
    };
    const validRulesetTags = new Set(['all', 'dnd35', 'pf1', 'pf2']);
    const pageCorpus = {};
    for (const [pg, files] of Object.entries(pageSources)) {
      pageCorpus[pg] = files.map(f => fs.existsSync(path.join(ROOT, f)) ? fs.readFileSync(path.join(ROOT, f), 'utf8') : '').join('\n');
    }
    const seenKeys = new Set();
    for (const entry of (atlas.ENTRIES || [])) {
      if (!entry.key || seenKeys.has(entry.key)) {
        console.error(`[FAIL] AppAtlas duplicate/missing key: "${entry.key}"`);
        errors++;
      }
      seenKeys.add(entry.key);
      if (!validPages.has(entry.page)) {
        console.error(`[FAIL] AppAtlas invalid page "${entry.page}" on "${entry.key}"`);
        errors++;
      }
      if (!Array.isArray(entry.rulesets) || entry.rulesets.length === 0 || !entry.rulesets.every(r => validRulesetTags.has(r))) {
        console.error(`[FAIL] AppAtlas invalid/missing rulesets on "${entry.key}": ${JSON.stringify(entry.rulesets)}`);
        errors++;
      }
      if (entry.page === 'sheet' && entry.tab && !validSheetTabs.has(entry.tab)) {
        console.error(`[FAIL] AppAtlas invalid sheet tab "${entry.tab}" on "${entry.key}"`);
        errors++;
      }
      const corpus = pageCorpus[entry.page] || '';
      if (!Array.isArray(entry.selectors) || entry.selectors.length === 0) {
        console.error(`[FAIL] AppAtlas entry "${entry.key}" has no selectors.`);
        errors++;
      }
      for (const sel of (entry.selectors || [])) {
        if (sel.includes('*=') || sel.includes('^=')) {
          console.error(`[FAIL] AppAtlas wildcard selector banned on "${entry.key}": "${sel}"`);
          errors++;
          continue;
        }
        const idM = sel.match(/^#([a-zA-Z0-9_-]+)$/);
        const actM = sel.match(/^\[data-action="([^"]+)"\]$/);
        if (idM) {
          const id = idM[1];
          const re = new RegExp(`(?:id=["']${id}["']|\\.id\\s*=\\s*['"]${id}['"])`);
          if (!re.test(corpus)) {
            console.error(`[FAIL] AppAtlas dead #id selector on "${entry.key}" (${entry.page}): "${sel}"`);
            errors++;
          }
        } else if (actM) {
          const act = actM[1];
          const re = new RegExp(`data-action=["']${act.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`);
          if (!re.test(corpus)) {
            console.error(`[FAIL] AppAtlas dead [data-action] selector on "${entry.key}" (${entry.page}): "${sel}"`);
            errors++;
          }
        } else {
          console.error(`[FAIL] AppAtlas unsupported selector format on "${entry.key}": "${sel}" (use #id or [data-action="..."])`);
          errors++;
        }
      }
    }
    const atlasRecRes = runAppAtlasRecognitionTests();
    if (atlasRecRes.failures.length > 0) {
      console.error(`[FAIL] AppAtlas 0-token recognition regression (${atlasRecRes.passed}/${atlasRecRes.total}):`);
      atlasRecRes.failures.forEach(f => console.error(`  - ${f}`));
      errors++;
    } else {
      console.log(`[OK] AppAtlas 0-token recognition: ${atlasRecRes.passed}/${atlasRecRes.total} golden queries passed.`);
    }
  } catch (atlasErr) {
    console.error(`[FAIL] AppAtlas gate crashed: ${atlasErr.message}`);
    errors++;
  }

  // 6g. Runtime Symbol, DOM ID & Bridge Integrity Gate (unresolved UPPER_CONSTS, bare calls, bridge methods, missing DOM derefs)
  try {
    const symGateMod = require('./symbol_integrity_gate.js');
    const symGate = symGateMod.runSymbolIntegrityGate(ROOT);
    symGate.errors.slice(0, 25).forEach((m) => console.error(`[FAIL] Symbol integrity gate: ${m}`));
    if (symGate.errors.length > 0) errors++;
    console.log(symGateMod.formatSummary(symGate));
  } catch (symErr) {
    console.error(`[FAIL] Symbol integrity gate crashed: ${symErr.message}`);
    errors++;
  }

  // 7. Execute D&D 3.5e RAW RuleEngine & Golden DeriveSheet Automated Regression Suites
  let ruleTestRes = { passed: 0, elapsedMs: 0 };
  let deriveTestRes = { passed: 0, elapsedMs: 0 };
  try {
    ruleTestRes = runRuleEngineTests();
  } catch (reErr) {
    console.error(`[FAIL] ${reErr.message}`);
    errors++;
  }
  try {
    deriveTestRes = runDeriveSheetTests();
  } catch (dsErr) {
    console.error(`[FAIL] ${dsErr.message}`);
    errors++;
  }
  // 7b. AI V3 Contract Gate (rule_master_ai_schema.json + lego_patterns.json: pure V3, Rule Crafter round-trip, deriveSheet)
  let aiContractRes = { passed: 0, elapsedMs: 0 };
  try {
    aiContractRes = runAiV3ContractTests();
  } catch (aiErr) {
    console.error(`[FAIL] ${aiErr.message}`);
    errors++;
  }
  let charStoreRes = { passed: 0, elapsedMs: 0 };
  try {
    charStoreRes = runCharStoreTests();
  } catch (csErr) {
    console.error(`[FAIL] ${csErr.message}`);
    errors++;
  }

  // 7c. Silent-failure gate (unrecognized V3 conditions, orphan cab-* records, unconsumed class effects[]; ratcheted baseline)
  try {
    const sfGate = require('./v3_silent_failure_gate.js').runSilentFailureGate();
    sfGate.errors.slice(0, 25).forEach((m) => console.error('[FAIL] V3 silent failure: ' + m));
    if (sfGate.errors.length > 0) errors++;
    console.log(require('./v3_silent_failure_gate.js').formatSummary(sfGate));
    sfGate.tighten.slice(0, 5).forEach((m) => console.log('📉 V3 silent-failure baseline can be tightened: ' + m));
  } catch (sfErr) {
    console.error('[FAIL] V3 silent-failure gate crashed: ' + sfErr.message);
    errors++;
  }

  // 7d. V2 Remnant & Hardcoded Shadow-Logic Ratchet Gate (pure V3 DB + runtime allowlist + shadow-logic ceiling)
  try {
    const v2GateMod = require('./v2_hardcode_gate.js');
    const v2Gate = v2GateMod.runV2HardcodeGate();
    v2Gate.errors.slice(0, 25).forEach((m) => console.error('[FAIL] V2/Hardcode gate: ' + m));
    if (v2Gate.errors.length > 0) errors++;
    console.log(v2GateMod.formatSummary(v2Gate));
    v2Gate.tighten.slice(0, 5).forEach((m) => console.log('📉 V2/Hardcode baseline can be tightened: ' + m));
  } catch (v2Err) {
    console.error('[FAIL] V2/Hardcode gate crashed: ' + v2Err.message);
    errors++;
  }

  // 7e. Ruleset Registry & Isolation Unit Tests + Direct `.dnd35` Hardcode Non-Growth Ratchet
  let rulesetRegRes = { passed: 0, elapsedMs: 0 };
  let rulesetIsoRes = { passed: 0, elapsedMs: 0 };
  let crafterMatrixRes = { passed: 0, elapsedMs: 0 };
  try {
    rulesetRegRes = runRulesetRegistryTests();
  } catch (rsErr) {
    console.error(`[FAIL] RulesetRegistry tests failed: ${rsErr.message}`);
    errors++;
  }
  try {
    rulesetIsoRes = runRulesetIsolationTests();
    const asyncOut = execFileSync(process.execPath, [path.join(__dirname, 'test_ruleset_isolation.js')], { encoding: 'utf8' });
    const m = asyncOut.match(/(\d+)\/(\d+)\s+PASSED/);
    if (m) rulesetIsoRes.passed = Number(m[1]) || rulesetIsoRes.passed;
  } catch (isoErr) {
    console.error(`[FAIL] RulesetIsolation tests failed: ${isoErr.message}`);
    errors++;
  }
  try {
    const cmOut = execFileSync(process.execPath, [path.join(__dirname, 'test_crafter_sheet_matrix.js')], { encoding: 'utf8' });
    const cmMatch = cmOut.match(/(\d+)\/(\d+)\s+PASSED/);
    if (cmMatch) crafterMatrixRes.passed = Number(cmMatch[1]) || 0;
  } catch (cmErr) {
    console.error(`[FAIL] CrafterSheetMatrix tests failed:\n${cmErr.stdout || ''}${cmErr.stderr || cmErr.message}`);
    errors++;
  }
  const harnessSuites = [
    ['CrafterIR', () => require('./test_crafter_ir.js').runCrafterIrTests(), 1500],
    ['ForgeRoundTrip', () => require('./test_forge_roundtrip.js').runForgeRoundtripTests(), 3000],
    ['ChronicleHarness', () => require('./test_chronicle_harness.js').runChronicleHarnessTests(), 1000]
  ];
  const harnessSummary = [];
  const prevRuleEngine = globalThis.RuleEngine;
  for (const [label, fn, budgetMs] of harnessSuites) {
    try {
      const hRes = fn();
      if (hRes.failures && hRes.failures.length > 0) {
        console.error(`[FAIL] ${label} failed (${hRes.passed}/${hRes.total}, ${hRes.elapsedMs}ms):`);
        hRes.failures.slice(0, 10).forEach((f) => console.error(`  - ${f}`));
        errors++;
      } else if (hRes.elapsedMs > budgetMs) {
        console.error(`[FAIL] ${label} exceeded A5 budget: ${hRes.elapsedMs}ms > ${budgetMs}ms`);
        errors++;
      } else {
        harnessSummary.push(`${label} ${hRes.passed}/${hRes.total} (${hRes.elapsedMs}ms)`);
      }
    } catch (hErr) {
      console.error(`[FAIL] ${label} threw: ${hErr.message}`);
      errors++;
    } finally {
      if (prevRuleEngine === undefined) delete globalThis.RuleEngine;
      else globalThis.RuleEngine = prevRuleEngine;
    }
  }
  const DIRECT_DND35_CAPS = {};
  const directDnd35Regex = /rulesets\??\.\s*dnd35|DnD35Ruleset|rulesets\??\s*\[\s*['"]dnd35['"]\s*\]|getRuleset\??\s*\(\s*['"]dnd35['"]\s*\)/g;
  const directDnd35Files = [
    ...fs.readdirSync(ROOT).filter(f => (f.endsWith('.js') || f.endsWith('.html')) && !RATCHET_EXCLUDE.has(f)).sort(),
    ...fs.readdirSync(path.join(ROOT, 'rulesets')).filter(f => f.endsWith('.js') && f !== 'dnd35.js').map(f => 'rulesets/' + f).sort(),
    ...(fs.existsSync(path.join(ROOT, 'ui_rulesets')) ? fs.readdirSync(path.join(ROOT, 'ui_rulesets')).filter(f => f.endsWith('.js') && f !== 'dnd35_ui.js').map(f => 'ui_rulesets/' + f).sort() : []),
    ...(fs.existsSync(path.join(ROOT, 'api')) ? fs.readdirSync(path.join(ROOT, 'api')).filter(f => f.endsWith('.js')).map(f => 'api/' + f).sort() : []),
    ...fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js') && f !== 'verify_and_sync.js').map(f => 'tools/' + f).sort(),
    ...(fs.existsSync(path.join(ROOT, 'tools', 'ui_smoke')) ? fs.readdirSync(path.join(ROOT, 'tools', 'ui_smoke')).filter(f => f.endsWith('.js')).map(f => 'tools/ui_smoke/' + f).sort() : [])
  ];
  let totalDirectDnd35 = 0;
  for (const rel of directDnd35Files) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) continue;
    const cap = Object.prototype.hasOwnProperty.call(DIRECT_DND35_CAPS, rel) ? DIRECT_DND35_CAPS[rel] : 0;
    const count = (fs.readFileSync(full, 'utf8').match(directDnd35Regex) || []).length;
    totalDirectDnd35 += count;
    if (count > cap) {
      console.error(`[FAIL] Direct .dnd35 ruleset ratchet exceeded in ${rel}: ${count} > cap=${cap}. Route through RuleEngine.getActiveRuleset(char) instead.`);
      errors++;
    }
  }

  // Zero-arg getActiveRuleset() Ratchet (ceiling 0; prevents implicit window.character lookups)
  const zeroArgRsRegex = /\bgetActiveRuleset\s*\(\s*\)/g;
  let totalZeroArgRs = 0;
  for (const rel of directDnd35Files.filter(f => f !== 'srd_compendium.js' && !f.startsWith('tools/'))) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) continue;
    const text = fs.readFileSync(full, 'utf8');
    const hits = text.split(/\r?\n/).filter((ln) => {
      const t = ln.trim();
      if (!t || t.startsWith('//') || t.startsWith('*')) return false;
      if (/function\s+getActiveRuleset\s*\(\s*\)/.test(t)) return false;
      const scrubbed = t.replace(/(?:SrdCompendium|comp|C)\.getActiveRuleset\s*\(\s*\)/g, '');
      return /\bgetActiveRuleset\s*\(\s*\)/.test(scrubbed);
    });
    if (hits.length > 0) {
      totalZeroArgRs += hits.length;
      console.error(`[FAIL] Zero-arg getActiveRuleset() call(s) in ${rel} (${hits.length}): ${hits[0].trim().slice(0, 120)}`);
      errors++;
    }
  }

  // 7f. Shadow-Math, Hardcoded Database Path & Ruleset Plugin Contract Gates
  let rulesetContractRes = { passed: 0, elapsedMs: 0 };
  try {
    const smRes = shadowMathGateMod.runShadowMathGate(ROOT);
    if (!smRes.ok) {
      smRes.violations.slice(0, 20).forEach(v => console.error(`[FAIL] Shadow-math gate ${v.file}:${v.line} [${v.rule}]: ${v.snippet}`));
      errors++;
    }
    console.log(shadowMathGateMod.formatSummary(smRes));
  } catch (smErr) {
    console.error(`[FAIL] Shadow-math gate crashed: ${smErr.message}`);
    errors++;
  }
  try {
    const dpRes = dbPathGateMod.runDatabasePathGate(ROOT);
    if (!dpRes.ok) {
      dpRes.violations.slice(0, 20).forEach(v => console.error(`[FAIL] Database path gate ${v.file}:${v.line}: ${v.snippet}`));
      errors++;
    }
    console.log(dbPathGateMod.formatSummary(dpRes));
  } catch (dpErr) {
    console.error(`[FAIL] Database path gate crashed: ${dpErr.message}`);
    errors++;
  }
  try {
    rulesetContractRes = runRulesetContractTests();
    const rcAsyncOut = execFileSync(process.execPath, [path.join(__dirname, 'test_ruleset_contract.js')], { encoding: 'utf8' });
    const rcM = rcAsyncOut.match(/(\d+)\/(\d+)\s+PASSED/);
    if (rcM) rulesetContractRes.passed = Number(rcM[1]) || rulesetContractRes.passed;
  } catch (rcErr) {
    console.error(`[FAIL] RulesetContract tests failed: ${rcErr.message}`);
    errors++;
  }
  let pf1EngineRes = { passed: 0, elapsedMs: 0 };
  try {
    const pf1Mod = require('./test_pf1_engine.js');
    if (pf1Mod && typeof pf1Mod.runPf1EngineTests === 'function') {
      pf1EngineRes = pf1Mod.runPf1EngineTests();
    }
  } catch (pf1Err) {
    console.error(`[FAIL] PF1 Engine tests failed: ${pf1Err.message}`);
    errors++;
  }
  let pf1GoldenRes = { passed: 0, fixtures: 0, elapsedMs: 0 };
  try {
    const pf1GMod = require('./test_pf1_golden.js');
    if (pf1GMod && typeof pf1GMod.runPf1GoldenTests === 'function') {
      pf1GoldenRes = await pf1GMod.runPf1GoldenTests();
    }
  } catch (pf1GErr) {
    console.error(`[FAIL] PF1 Golden tests failed: ${pf1GErr.message}`);
    errors++;
  }
  let pf1EidolonRes = { passed: 0, elapsedMs: 0 };
  try {
    const pf1EMod = require('./test_pf1_eidolon.js');
    if (pf1EMod && typeof pf1EMod.runPf1EidolonTests === 'function') {
      pf1EidolonRes = pf1EMod.runPf1EidolonTests();
    }
  } catch (pf1EErr) {
    console.error(`[FAIL] PF1 Eidolon tests failed: ${pf1EErr.message}`);
    errors++;
  }
  let pf1Wave1Res = { passed: 0, elapsedMs: 0 };
  try {
    const pf1W1Mod = require('./test_pf1_wave1.js');
    if (pf1W1Mod && typeof pf1W1Mod.runPf1Wave1Tests === 'function') {
      pf1Wave1Res = pf1W1Mod.runPf1Wave1Tests();
    }
  } catch (pf1W1Err) {
    console.error(`[FAIL] PF1 Wave 1 tests failed: ${pf1W1Err.message}`);
    errors++;
  }
  let pf1Wave2Res = { passed: 0, elapsedMs: 0 };
  try {
    const pf1W2Mod = require('./test_pf1_wave2.js');
    if (pf1W2Mod && typeof pf1W2Mod.runPf1Wave2Tests === 'function') {
      pf1Wave2Res = pf1W2Mod.runPf1Wave2Tests();
    }
  } catch (pf1W2Err) {
    console.error(`[FAIL] PF1 Wave 2 tests failed: ${pf1W2Err.message}`);
    errors++;
  }
  let pf1Wave3Res = { passed: 0, elapsedMs: 0 };
  try {
    const pf1W3Mod = require('./test_pf1_wave3.js');
    if (pf1W3Mod && typeof pf1W3Mod.runPf1Wave3Tests === 'function') {
      pf1Wave3Res = pf1W3Mod.runPf1Wave3Tests();
    }
  } catch (pf1W3Err) {
    console.error(`[FAIL] PF1 Wave 3 tests failed: ${pf1W3Err.message}`);
    errors++;
  }
  let pf1Wave4Res = { passed: 0, elapsedMs: 0 };
  try {
    const pf1W4Mod = require('./test_pf1_wave4.js');
    if (pf1W4Mod && typeof pf1W4Mod.runPf1Wave4Tests === 'function') {
      pf1Wave4Res = pf1W4Mod.runPf1Wave4Tests();
    }
  } catch (pf1W4Err) {
    console.error(`[FAIL] PF1 Wave 4 tests failed: ${pf1W4Err.message}`);
    errors++;
  }
  let pf1AuditRegRes = { passed: 0, elapsedMs: 0 };
  try {
    const pf1ARMod = require('./test_pf1_audit_regressions.js');
    if (pf1ARMod && typeof pf1ARMod.runPf1AuditRegressionTests === 'function') {
      pf1AuditRegRes = pf1ARMod.runPf1AuditRegressionTests();
    }
  } catch (pf1ARErr) {
    console.error(`[FAIL] PF1 Audit Regression tests failed: ${pf1ARErr.message}`);
    errors++;
  }
  let uiAdapterRes = { passed: 0, elapsedMs: 0 };
  try {
    const uiAdMod = require('./test_ui_ruleset_adapters.js');
    if (uiAdMod && typeof uiAdMod.runUiRulesetAdapterTests === 'function') {
      uiAdapterRes = uiAdMod.runUiRulesetAdapterTests();
    }
  } catch (uiAdErr) {
    console.error(`[FAIL] UI Ruleset Adapter tests failed: ${uiAdErr.message}`);
    errors++;
  }
  const pf1IdxAbs = path.join(ROOT, 'database', 'pf1', 'srd_index.json');
  if (fs.existsSync(pf1IdxAbs)) {
    try {
      const pf1PiMod = require('./pf1_pi_gate.js');
      const piRes = pf1PiMod.runPf1PiGate(path.join(ROOT, 'database', 'pf1'));
      if (!piRes.ok) {
        piRes.errors.slice(0, 20).forEach(e => console.error(`[FAIL] PF1 PI/OGL gate: ${e}`));
        errors++;
      } else {
        console.log(`   • PF1 PI/OGL gate: PASSED (${piRes.stats.totalEntries} entries, 0 PI, 0 deities, 0 Foundry leftovers, 0 broken refs)`);
      }
    } catch (piErr) {
      console.error(`[FAIL] PF1 PI/OGL gate crashed: ${piErr.message}`);
      errors++;
    }
  }

  // T8: Zero hardcoded "D&D 3.5e" literals in AI prompt paths outside rulesets/dnd35.js
  {
    const capsPath = path.join(ROOT, 'tools', 'prompt_literal_caps.json');
    if (fs.existsSync(capsPath)) {
      const pCaps = JSON.parse(fs.readFileSync(capsPath, 'utf8'));
      const promptRe = /(?:You are (?:a |the )?(?:master |expert )?D&D 3\.5e|Follow the D&D 3\.5e|Transcribe this D&D 3\.5e|Extract a D&D 3\.5e|Synthesize the following D&D 3\.5e|Analyze the following D&D 3\.5e|from the following D&D 3\.5e|Verifying D&D 3\.5e|most accurate D&D 3\.5e|No matching D&D 3\.5e)/;
      const d35OnlyBranch = (rel, lines, i) => {
        if (rel !== 'rule_master.js') return false;
        const win = lines.slice(Math.max(0, i - 10), i + 1).join('\n');
        return /SUBSYSTEM \(|MANEUVER \/ STANCE|3b\. NON-SPELL SUBSYSTEMS|7\. MANEUVER/.test(win);
      };
      for (const [rel, cap] of Object.entries(pCaps)) {
        const full = path.join(ROOT, rel);
        if (!fs.existsSync(full)) continue;
        const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
        const hits = [];
        lines.forEach((l, i) => {
          const t = l.trim();
          if (t.startsWith('//') || t.startsWith('*')) return;
          if (promptRe.test(l) && !d35OnlyBranch(rel, lines, i)) hits.push(`L${i + 1}`);
        });
        if (hits.length > cap) {
          console.error(`[FAIL] T8 prompt literal ratchet exceeded in ${rel}: ${hits.length} > cap=${cap} (${hits.join(', ')})`);
          errors++;
        }
      }
    }
  }

  const elapsed = Date.now() - startMs;
  const totalBudgetMs = fs.existsSync('/.dockerenv') ? 65000 : 60000;
  if (elapsed >= totalBudgetMs) {
    console.error(`[FAIL] Tier-1 total runtime exceeded A5 budget: ${elapsed}ms >= ${totalBudgetMs}ms`);
    errors++;
  }
  if (errors > 0) {
    console.error(`\n❌ VERIFICATION FAILED with ${errors} error(s) (${elapsed}ms).`);
    process.exit(1);
  } else {
    console.log(`✅ ALL CHECKS PASSED (${CORE_FILES.length} core files synced & verified, ${ruleTestRes.passed}/${ruleTestRes.passed} RAW math tests + ${deriveTestRes.passed}/${deriveTestRes.passed} golden fixture tests + ${aiContractRes.passed}/${aiContractRes.passed} AI V3 contract checks + ${charStoreRes.passed}/${charStoreRes.passed} CharStore tests + ${rulesetRegRes.passed}/${rulesetRegRes.passed} RulesetRegistry tests + ${rulesetIsoRes.passed}/${rulesetIsoRes.passed} RulesetIsolation tests + ${rulesetContractRes.passed}/${rulesetContractRes.passed} RulesetContract tests + ${pf1EngineRes.passed}/${pf1EngineRes.passed} PF1Engine tests + ${pf1GoldenRes.fixtures} PF1 golden (${pf1GoldenRes.passed}/${pf1GoldenRes.passed}) + ${pf1EidolonRes.passed}/${pf1EidolonRes.passed} PF1Eidolon tests + ${pf1Wave1Res.passed}/${pf1Wave1Res.passed} PF1Wave1 tests + ${pf1Wave2Res.passed}/${pf1Wave2Res.passed} PF1Wave2 tests + ${pf1Wave3Res.passed}/${pf1Wave3Res.passed} PF1Wave3 tests + ${pf1Wave4Res.passed}/${pf1Wave4Res.passed} PF1Wave4 tests + ${pf1AuditRegRes.passed}/${pf1AuditRegRes.passed} PF1AuditReg tests + ${uiAdapterRes.passed}/${uiAdapterRes.passed} UiRulesetAdapter tests + ${crafterMatrixRes.passed}/${crafterMatrixRes.passed} CrafterSheetMatrix tests + [${harnessSummary.join(', ')}] passed, 0 U+1F3B2, 100% JS/HTML/Event/JSON valid) in ${elapsed}ms.`);
    console.log(`📉 Strangler Ratchet Gate: ${totalInline}/${maxInline} inline events, ${totalWin}/${maxWin} window.* globals, ${totalDirectDnd35}/0 direct .dnd35 refs, ${totalZeroArgRs}/0 zero-arg getActiveRuleset().`);
    console.log(`📊 Active TR/Mojibake Lines Remaining: ${totalActiveTrLines} [${trSummary.join(', ') || '0 — 100% PURE ENGLISH!'}]`);
  }
}

main().catch(err => { console.error(err); process.exit(1); });
