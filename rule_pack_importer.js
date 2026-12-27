/**
 * ============================================================================
 * JOYFUL-FERMI — CUSTOM RULE PACK MANAGER & BULK IMPORTER (Pure Canonical V3)
 * ============================================================================
 * Manages user-supplied rule packs in a dedicated IndexedDB store
 * (`dnd35_user_v3_packs_v1`) completely isolated from the SRD cache DB,
 * mounts enabled packs into SrdCompendium's virtual overlay (`upack:*`),
 * parses V3 JSON / GitHub Raw URLs / Bulk Rule Text, and generates copyable
 * AI bulk conversion prompts for external LLM web chats.
 * ============================================================================
 */
(function (global) {
  'use strict';

  const PACK_FORMAT = 'v3-rule-pack';
  const ACCEPTED_PACK_FORMATS = new Set(['v3-rule-pack', 'dnd35-v3-pack']);
  const IDB_NAME = 'dnd35_user_v3_packs_v1';
  const IDB_VERSION = 1;
  const IDB_STORE = 'packs';
  const ALLOWED_RULESETS = new Set(['dnd35', 'pf1', 'pf2']);
  const ALLOWED_LICENSES = new Set(['OGL-1.0a', 'ORC-1.0', 'Homebrew', 'Private']);
  let _activeRuleset = 'dnd35';

  function _getRulesetRegistry() {
    if (global.RulesetRegistry) return global.RulesetRegistry;
    if (typeof require === 'function') {
      try { return require('./rulesets/registry.js'); } catch (_) {}
    }
    return null;
  }

  const BLUEPRINT_DEFAULT_TYPE = {
    spell: 'Spell',
    feat: 'Feat',
    wondrous: 'Wondrous Item',
    item: 'Wondrous Item',
    weapon: 'Weapon',
    armor: 'Armor',
    class: 'Class',
    monster: 'Monster',
    race: 'Race',
    domain: 'Domain',
    deity: 'Deity',
    buff: 'Buff',
    item_mod: 'ItemModifier'
  };

  const TYPE_DEFAULT_BLUEPRINT = {
    spell: 'spell',
    power: 'spell',
    maneuver: 'spell',
    stance: 'spell',
    soulmeld: 'spell',
    mystery: 'spell',
    utterance: 'spell',
    vestige: 'spell',
    feat: 'feat',
    flaw: 'feat',
    trait: 'feat',
    item: 'wondrous',
    'wondrous item': 'wondrous',
    wondrous: 'wondrous',
    ring: 'wondrous',
    rod: 'wondrous',
    staff: 'wondrous',
    potion: 'wondrous',
    scroll: 'wondrous',
    wand: 'wondrous',
    consumable: 'wondrous',
    gear: 'wondrous',
    weapon: 'weapon',
    armor: 'armor',
    shield: 'armor',
    class: 'class',
    prestige: 'class',
    'prestige class': 'class',
    classability: 'feat',
    'class ability': 'feat',
    'class feature': 'feat',
    monster: 'monster',
    companion: 'monster',
    race: 'race',
    template: 'race',
    domain: 'domain',
    deity: 'deity',
    condition: 'buff',
    buff: 'buff',
    itemmodifier: 'item_mod',
    'item modifier': 'item_mod',
    item_mod: 'item_mod',
    enhancement: 'item_mod'
  };

  // In-memory fallback store used in Node tests or when IndexedDB is unavailable.
  const _memoryStore = new Map();
  let _idbPromise = null;
  const SHARED_ID_PREFIX = 'shared:';
  let _activeCampaignId = null;
  let _syncInFlight = null;
  let _cloudStatus = {
    checked: false,
    allowed: false,
    maxBytes: 0,
    missingTable: false,
    userId: null,
    syncing: false,
    lastSyncedAt: null
  };

  function makeSharedStoreId(ownerUserId, packId) {
    return `${SHARED_ID_PREFIX}${String(ownerUserId || '').trim()}:${String(packId || '').trim()}`;
  }

  function isSharedPackRecord(rec) {
    return Boolean(rec && (rec.origin === 'cloud-shared' || String(rec.id || '').startsWith(SHARED_ID_PREFIX)));
  }

  function _notifyUiRefresh() {
    if (typeof global === 'undefined') return;
    if (global.CharStore && typeof global.CharStore.recompute === 'function') {
      try { global.CharStore.recompute(); } catch (err) {
        if (typeof global.reportError === 'function') global.reportError('rule_pack_importer:recompute', err);
      }
    }
    if (typeof global.renderAll === 'function') {
      try { global.renderAll({ skipRecompute: true }); } catch (err) {
        if (typeof global.reportError === 'function') global.reportError('rule_pack_importer:renderAll', err);
      }
    }
  }

  function slug(text, fallback = 'item') {
    const clean = String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return clean || fallback;
  }

  function safeClone(val) {
    return val === undefined ? undefined : JSON.parse(JSON.stringify(val));
  }

  function stableContentHash(val) {
    const s = JSON.stringify(val || null);
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  }

  function inferBlueprintFromType(typeStr) {
    const key = String(typeStr || '').toLowerCase().trim();
    return TYPE_DEFAULT_BLUEPRINT[key] || 'feat';
  }

  function inferTypeFromBlueprint(bpStr) {
    const clean = String(bpStr || '').trim();
    return BLUEPRINT_DEFAULT_TYPE[clean] || BLUEPRINT_DEFAULT_TYPE[clean.toLowerCase()] || 'Feat';
  }

  function stripInternalKeys(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    Object.keys(obj).forEach((k) => {
      if (k.charAt(0) === '_') delete obj[k];
    });
    return obj;
  }

  function computeBookCounts(entries) {
    const counts = {};
    const comp = global.SrdCompendium;
    for (let i = 0; i < entries.length; i++) {
      const ent = entries[i];
      if (!ent) continue;
      const code = (comp && typeof comp.resolveBookCode === 'function')
        ? comp.resolveBookCode(ent, 'upack:' + (ent.pack || 'custom'))
        : (ent.source ? String(ent.source).trim() : 'CUSTOM');
      if (code && code !== 'CUSTOM') {
        counts[code] = (counts[code] || 0) + 1;
      }
    }
    return counts;
  }

  // ============================================================================
  // DEDICATED INDEXEDDB STORAGE LAYER (dnd35_user_v3_packs_v1)
  // ============================================================================
  function hasIndexedDb() {
    return typeof indexedDB !== 'undefined' && indexedDB && typeof indexedDB.open === 'function';
  }

  function openPackDb() {
    if (!hasIndexedDb()) return Promise.resolve(null);
    if (_idbPromise) return _idbPromise;
    _idbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, IDB_VERSION);
        req.onupgradeneeded = (ev) => {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE, { keyPath: 'id' });
          }
        };
        req.onsuccess = (ev) => resolve(ev.target.result);
        req.onerror = () => {
          _idbPromise = null;
          resolve(null);
        };
        req.onblocked = () => resolve(null);
      } catch (_) {
        _idbPromise = null;
        resolve(null);
      }
    });
    return _idbPromise;
  }

  async function idbGetAllPacks() {
    const db = await openPackDb();
    if (!db) {
      return Array.from(_memoryStore.values()).map(safeClone);
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const req = store.getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve(Array.from(_memoryStore.values()).map(safeClone));
      } catch (_) {
        resolve(Array.from(_memoryStore.values()).map(safeClone));
      }
    });
  }

  async function idbGetPack(packId) {
    const db = await openPackDb();
    if (!db) {
      return _memoryStore.has(packId) ? safeClone(_memoryStore.get(packId)) : null;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(packId);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(_memoryStore.has(packId) ? safeClone(_memoryStore.get(packId)) : null);
      } catch (_) {
        resolve(_memoryStore.has(packId) ? safeClone(_memoryStore.get(packId)) : null);
      }
    });
  }

  async function idbPutPack(record) {
    const cloneRec = safeClone(record);
    _memoryStore.set(cloneRec.id, cloneRec);
    const db = await openPackDb();
    if (!db) return cloneRec;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const req = tx.objectStore(IDB_STORE).put(cloneRec);
        req.onsuccess = () => resolve(cloneRec);
        req.onerror = () => resolve(cloneRec);
      } catch (_) {
        resolve(cloneRec);
      }
    });
  }

  async function idbDeletePack(packId) {
    _memoryStore.delete(packId);
    const db = await openPackDb();
    if (!db) return true;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const req = tx.objectStore(IDB_STORE).delete(packId);
        req.onsuccess = () => resolve(true);
        req.onerror = () => resolve(false);
      } catch (_) {
        resolve(false);
      }
    });
  }

  // ============================================================================
  // NORMALIZATION & V3 VALIDATION
  // ============================================================================
  function normalizeEntryToV3(rawEntry, packId) {
    if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
      return { ok: false, error: 'Entry is not a valid object.' };
    }
    let ent = stripInternalKeys(safeClone(rawEntry));
    const name = String(ent.name || '').trim();
    if (!name) {
      return { ok: false, error: 'Entry is missing a required "name" field.' };
    }
    ent.name = name;

    const rawType = String(ent.type || '').trim();
    const rawBp = String(ent.blueprint || '').trim();
    if (!rawType && !rawBp) {
      return { ok: false, error: `"${name}" is missing "type" or "blueprint".` };
    }
    const hadExplicitId = Boolean(ent.id && String(ent.id).trim());

    let warning = null;
    if (Array.isArray(ent.modifiers) || Array.isArray(ent.damageParts)) {
      warning = `"${name}" migrated from legacy modifiers/damageParts fields.`;
    }
    if (global.SchemaMigrator && typeof global.SchemaMigrator.migrateEntryToV3 === 'function') {
      try {
        ent = global.SchemaMigrator.migrateEntryToV3(ent);
      } catch (err) {
        return { ok: false, error: `"${name}" failed V3 migration: ${err.message}` };
      }
    }
    delete ent.modifiers;
    delete ent.damageParts;

    ent.schemaVersion = 3;
    if (!ent.type) ent.type = inferTypeFromBlueprint(ent.blueprint || rawBp);
    if (!ent.blueprint) ent.blueprint = inferBlueprintFromType(ent.type || rawType);
    if (!hadExplicitId || !ent.id || !String(ent.id).trim()) {
      ent.id = `${packId}:${slug(ent.name)}`;
    } else {
      ent.id = String(ent.id).trim();
    }
    ent.pack = packId;
    if (!Array.isArray(ent.effects)) ent.effects = [];

    return { ok: true, entry: ent, warning };
  }

  function normalizePackPayload(raw, opts = {}) {
    if (!raw || (typeof raw !== 'object' && !Array.isArray(raw))) {
      return { ok: false, pack: null, entries: [], stats: { total: 0, ready: 0, warnings: 0, errors: 1 }, issues: ['Invalid pack payload.'] };
    }

    let rawEntries = [];
    let rawPackMeta = {};
    if (Array.isArray(raw)) {
      rawEntries = raw;
    } else if (Array.isArray(raw.entries)) {
      rawEntries = raw.entries;
      if (raw.pack && typeof raw.pack === 'object') rawPackMeta = raw.pack;
      else if (typeof raw.pack === 'string') rawPackMeta = { id: raw.pack, name: raw.pack };
      else if (raw.packId) rawPackMeta = { id: raw.packId, name: raw.name || raw.packId };
    } else if (raw.name && (raw.type || raw.blueprint)) {
      rawEntries = [raw];
    } else {
      return { ok: false, pack: null, entries: [], stats: { total: 0, ready: 0, warnings: 0, errors: 1 }, issues: ['Unrecognized pack structure: expected "entries" array or V3 object.'] };
    }

    const reg = _getRulesetRegistry();
    const baseFileName = opts.fileName ? String(opts.fileName).replace(/\.json$/i, '') : '';
    const packName = String(opts.packName || rawPackMeta.name || baseFileName || rawPackMeta.id || 'Custom Rule Pack').trim();
    const packId = slug(opts.packId || rawPackMeta.id || rawPackMeta.name || baseFileName || packName, 'custom-pack');
    const rawRulesetInput = (opts.ruleset !== undefined && opts.ruleset !== null && String(opts.ruleset).trim() !== '')
      ? opts.ruleset
      : ((rawPackMeta.ruleset !== undefined && rawPackMeta.ruleset !== null && String(rawPackMeta.ruleset).trim() !== '')
        ? rawPackMeta.ruleset
        : (raw && raw.ruleset));
    const ruleset = reg && typeof reg.normalizeRuleset === 'function'
      ? reg.normalizeRuleset(rawRulesetInput, { allowLegacyDefault: true })
      : ((rawRulesetInput === undefined || rawRulesetInput === null || String(rawRulesetInput).trim() === '')
        ? 'dnd35'
        : (ALLOWED_RULESETS.has(String(rawRulesetInput).trim().toLowerCase()) ? String(rawRulesetInput).trim().toLowerCase() : null));
    if (!ruleset) {
      return {
        ok: false,
        code: 'UNKNOWN_RULESET',
        pack: null,
        entries: [],
        stats: { total: rawEntries.length, ready: 0, warnings: 0, errors: 1 },
        issues: [`Unknown ruleset: ${String(rawRulesetInput)}.`]
      };
    }
    const targetRuleset = opts.expectedRuleset || opts.targetRuleset;
    if (targetRuleset) {
      const compat = reg && typeof reg.assertCompatible === 'function'
        ? reg.assertCompatible(targetRuleset, ruleset, { requireActive: opts.allowInactive !== true })
        : { ok: String(targetRuleset).trim().toLowerCase() === ruleset, code: 'RULESET_MISMATCH', message: `Ruleset mismatch: ${ruleset} vs ${targetRuleset}.` };
      if (!compat.ok) {
        return {
          ok: false,
          code: compat.code,
          pack: null,
          entries: [],
          stats: { total: rawEntries.length, ready: 0, warnings: 0, errors: 1 },
          issues: [compat.message]
        };
      }
    } else if (opts.allowInactive !== true && reg && typeof reg.isActive === 'function' && !reg.isActive(ruleset)) {
      return {
        ok: false,
        code: 'INACTIVE_RULESET',
        pack: null,
        entries: [],
        stats: { total: rawEntries.length, ready: 0, warnings: 0, errors: 1 },
        issues: [`Ruleset ${ruleset} is not active yet.`]
      };
    }
    const rawLicense = String(opts.license || rawPackMeta.license || (raw && raw.license) || 'Homebrew').trim();
    const license = ALLOWED_LICENSES.has(rawLicense) ? rawLicense : (rawLicense || 'Homebrew');
    const version = Math.max(1, Number(opts.version || rawPackMeta.version || 1) || 1);
    const sourceUrl = String(opts.sourceUrl || rawPackMeta.sourceUrl || (raw && raw.sourceUrl) || '').trim();
    const enabled = opts.enabled !== undefined ? Boolean(opts.enabled) : (rawPackMeta.enabled !== false);

    const issues = [];
    const dedupMap = new Map();
    let ready = 0;
    let warnings = 0;
    let errors = 0;

    for (let i = 0; i < rawEntries.length; i++) {
      const res = normalizeEntryToV3(rawEntries[i], packId);
      if (!res.ok) {
        errors++;
        issues.push(`Row ${i + 1}: ${res.error}`);
        continue;
      }
      if (dedupMap.has(res.entry.id)) {
        warnings++;
        issues.push(`Duplicate ID "${res.entry.id}" replaced with later entry.`);
      } else if (res.warning) {
        warnings++;
        issues.push(res.warning);
      } else {
        ready++;
      }
      res.entry.ruleset = ruleset;
      dedupMap.set(res.entry.id, res.entry);
    }

    const entries = Array.from(dedupMap.values());
    const bookCounts = computeBookCounts(entries);
    const contentHash = stableContentHash(entries);
    const updatedAt = new Date().toISOString();

    const pack = {
      id: packId,
      name: packName,
      version,
      ruleset,
      license,
      sourceUrl,
      enabled,
      entryCount: entries.length,
      bookCounts,
      contentHash,
      updatedAt
    };

    return {
      ok: entries.length > 0,
      pack,
      entries,
      stats: { total: rawEntries.length, ready, warnings, errors },
      issues
    };
  }

  function stripMarkdownCodeFences(text) {
    let s = String(text || '').replace(/^\uFEFF/, '').trim();
    const fenced = s.match(/^```(?:json|JSON)?\s*\r?\n([\s\S]*?)\r?\n```\s*$/);
    if (fenced) return fenced[1].trim();
    if (s.startsWith('```')) {
      s = s.replace(/^```[a-zA-Z]*\s*/, '').replace(/```\s*$/, '').trim();
    }
    return s;
  }

  function parseJsonPackText(text, opts = {}) {
    const clean = stripMarkdownCodeFences(text);
    if (!clean) {
      return { ok: false, pack: null, entries: [], stats: { total: 0, ready: 0, warnings: 0, errors: 1 }, issues: ['Input JSON is empty.'] };
    }
    let parsed;
    try {
      parsed = JSON.parse(clean);
    } catch (err) {
      return { ok: false, pack: null, entries: [], stats: { total: 0, ready: 0, warnings: 0, errors: 1 }, issues: [`Invalid JSON syntax: ${err.message}`] };
    }
    return normalizePackPayload(parsed, opts);
  }

  // ============================================================================
  // RAW / GITHUB URL IMPORTER
  // ============================================================================
  function normalizeRemotePackUrl(rawUrl) {
    const s = String(rawUrl || '').trim();
    if (!s) throw new Error('Pack URL cannot be empty.');
    let u;
    try {
      u = new URL(s);
    } catch (_) {
      throw new Error('Invalid URL format.');
    }
    const isLocalHttp = u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1');
    if (u.protocol !== 'https:' && !isLocalHttp) {
      throw new Error('Only https:// (or localhost http://) URLs are allowed.');
    }
    if (u.hostname === 'github.com') {
      const blobMatch = u.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/(.+)$/);
      if (blobMatch) {
        return `https://raw.githubusercontent.com/${blobMatch[1]}/${blobMatch[2]}/${blobMatch[3]}`;
      }
      const rawMatch = u.pathname.match(/^\/([^/]+)\/([^/]+)\/raw\/(.+)$/);
      if (rawMatch) {
        return `https://raw.githubusercontent.com/${rawMatch[1]}/${rawMatch[2]}/${rawMatch[3]}`;
      }
    }
    return u.toString();
  }

  async function importFromUrl(rawUrl, opts = {}) {
    if (typeof fetch !== 'function') {
      throw new Error('Fetch API is unavailable in this environment.');
    }
    const resolvedUrl = normalizeRemotePackUrl(rawUrl);
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 15000) : null;
    try {
      const res = await fetch(resolvedUrl, {
        cache: 'no-cache',
        ...(controller ? { signal: controller.signal } : {})
      });
      if (!res.ok) {
        throw new Error(`Failed to fetch pack (${res.status} ${res.statusText || ''})`.trim());
      }
      const body = await res.text();
      const urlName = decodeURIComponent((resolvedUrl.split('/').pop() || 'remote-pack').split('?')[0]);
      const normalized = parseJsonPackText(body, {
        ...opts,
        fileName: opts.fileName || urlName,
        sourceUrl: resolvedUrl
      });
      if (!normalized.ok) {
        return normalized;
      }
      const saved = await savePack(normalized, opts);
      return { ...normalized, saved };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function refreshPackFromUrl(packId) {
    const existing = await idbGetPack(packId);
    if (existing && isSharedPackRecord(existing)) {
      throw new Error('Cannot refresh a read-only shared campaign pack.');
    }
    if (!existing || !existing.sourceUrl) {
      throw new Error('Pack does not have a remote source URL.');
    }
    return importFromUrl(existing.sourceUrl, {
      packId: existing.id,
      packName: existing.name,
      expectedRuleset: existing.ruleset,
      license: existing.license,
      enabled: existing.enabled !== false,
      version: Number(existing.version || 1) + 1
    });
  }

  // ============================================================================
  // BULK RULE TEXT SPLITTER + 0-TOKEN SCRIBE + OPTIONAL AI POLISH
  // ============================================================================
  function cleanTitleLine(line) {
    return String(line || '')
      .replace(/^#+\s*/, '')
      .replace(/^\*\*|\*\*$/g, '')
      .replace(/\s*\[[^\]]+\]\s*$/, '')
      .replace(/:$/, '')
      .trim();
  }

  function splitBulkRuleBlocks(rawText) {
    const clean = String(rawText || '').replace(/\r\n/g, '\n').trim();
    if (!clean) return [];
    if (/^\s*---+\s*$/m.test(clean)) {
      return clean.split(/^\s*---+\s*$/m).map((b) => b.trim()).filter(Boolean);
    }
    // Fallback: split on double blank line before a capitalized short header line
    return clean
      .split(/\n{2,}(?=(?:#+\s*|\*\*)?[A-Z][^\n]{1,64}(?:\n|$))/)
      .map((b) => b.trim())
      .filter(Boolean);
  }

  function parseBulkRuleText(rawText, opts = {}) {
    const blocks = splitBulkRuleBlocks(rawText);
    const bpHint = String(opts.categoryHint || '').trim();
    const packId = slug(opts.packId || opts.packName || 'bulk-text-pack', 'bulk-text-pack');
    const items = [];
    let ready = 0;
    let partial = 0;
    let error = 0;

    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];
      const firstLine = (block.split('\n').map((l) => l.trim()).find(Boolean) || '').trim();
      const title = cleanTitleLine(firstLine) || `Rule Entry ${i + 1}`;
      const resolvedBp = bpHint || 'feat';
      let scribeRes = null;
      if (global.RuleEngine && typeof global.RuleEngine.scribeRuleText === 'function') {
        try {
          scribeRes = global.RuleEngine.scribeRuleText(block, {
            blueprint: resolvedBp,
            categoryHint: bpHint || inferTypeFromBlueprint(resolvedBp),
            name: title,
            source: opts.source || 'Homebrew / Imported'
          });
        } catch (_) {
          scribeRes = null;
        }
      }

      let entry = scribeRes && scribeRes.entry ? safeClone(scribeRes.entry) : {
        schemaVersion: 3,
        id: `${resolvedBp}-${slug(title, 'entry-' + (i + 1))}`,
        blueprint: resolvedBp,
        type: inferTypeFromBlueprint(resolvedBp),
        name: title,
        source: opts.source || 'Homebrew / Imported',
        text: block,
        effects: []
      };
      entry.schemaVersion = 3;
      entry.pack = packId;
      if (!entry.id) entry.id = `${packId}:${slug(entry.name || title)}`;

      const issues = [];
      let status = 'ready';
      if (!entry.name || !(entry.type || entry.blueprint)) {
        status = 'error';
        issues.push('Missing entry name or type.');
      } else if (scribeRes) {
        if (scribeRes.coverage === 'none') {
          status = 'partial';
          issues.push('No deterministic mechanical blocks detected (narrative or complex text).');
        } else if (scribeRes.coverage === 'partial') {
          status = 'partial';
          const count = Array.isArray(scribeRes.mechanicalUnparsedClauses) ? scribeRes.mechanicalUnparsedClauses.length : 1;
          issues.push(`${count} mechanical clause(s) left unparsed.`);
        }
      } else {
        status = 'partial';
        issues.push('RuleEngine.scribeRuleText unavailable; saved text stub only.');
      }

      if (status === 'ready') ready++;
      else if (status === 'partial') partial++;
      else error++;

      items.push({
        index: i,
        title: entry.name || title,
        rawText: block,
        entry,
        scribeResult: scribeRes,
        status,
        issues
      });
    }

    return {
      items,
      stats: { total: items.length, ready, partial, error }
    };
  }

  async function polishStagedItemsWithAi(stagedItems, opts = {}) {
    const rm = global.RuleMaster;
    const apiKey = String(opts.apiKey || (rm && typeof rm.getProviderApiKey === 'function' ? rm.getProviderApiKey() : '') || '').trim();
    if (!rm || typeof rm.refinePartialScribeWithAi !== 'function') {
      throw new Error('RuleMaster AI refiner is unavailable.');
    }
    if (!apiKey) {
      throw new Error('No AI provider API key is configured.');
    }
    const list = Array.isArray(stagedItems) ? stagedItems : [];
    const targets = list.filter((it) => it && (it.status === 'partial' || it.status === 'error'));
    let done = 0;
    let upgraded = 0;
    for (let i = 0; i < targets.length; i++) {
      if (opts.signal && opts.signal.aborted) break;
      const item = targets[i];
      if (typeof opts.onProgress === 'function') {
        opts.onProgress({ done, total: targets.length, current: item.title });
      }
      try {
        const catHint = item.entry?.type || inferTypeFromBlueprint(opts.categoryHint || 'feat');
        const scribeArg = item.scribeResult || { entry: item.entry, hasRealMech: false, mechanicalUnparsedClauses: [] };
        const refined = await rm.refinePartialScribeWithAi(item.rawText, scribeArg, catHint, apiKey, null);
        const top = Array.isArray(refined) && refined[0] ? refined[0] : null;
        if (top && top.name) {
          top.schemaVersion = 3;
          if (item.entry && item.entry.id && !top.id) top.id = item.entry.id;
          if (item.entry && item.entry.pack) top.pack = item.entry.pack;
          item.entry = top;
          item.status = 'ready';
          item.issues = [];
          upgraded++;
        }
      } catch (err) {
        item.issues = [`AI polish failed: ${err.message}`];
      }
      done++;
      if (typeof opts.onProgress === 'function') {
        opts.onProgress({ done, total: targets.length, current: item.title });
      }
    }
    return { processed: done, totalTargets: targets.length, upgraded };
  }

  // ============================================================================
  // COPYABLE AI BULK CONVERTER PROMPT BUILDER
  // ============================================================================
  const BLUEPRINT_PROMPT_GUIDE = {
    all: {
      label: 'All Rule Types',
      chassis: 'Include the blueprint-appropriate chassis: spell{school,classLevels,descriptors} + delivery + lifecycle for Spells; weapon{category,damage,critMin,critMult,dmgType} for Weapons; armor{category,acBonus,maxDex,acp,asf} for Armor; item{subtype,slot,price,casterLevel} for Magic Items; grants{grantedPower,spellLadder} for Domains; progression{mode,maxLevel,hitDie,bab,goodSaves,skillPointsPerLevel,classSkills,levels} for Classes; race{kind:"race",size,speed,favoredClass} for Races; monster{size,creatureType,subtypes,cr,hitDice,hdCount,hdDie,hdBonus,hp,ac,bab,saves,abilities,attacks} for Monsters.',
      example: {
        schemaVersion: 3,
        id: 'feat-insightful-strike-sample',
        blueprint: 'feat',
        type: 'Feat',
        name: 'Quick Draw',
        prereq: 'Base attack bonus +1',
        source: 'PHB',
        text: 'You can draw a weapon as a free action instead of as a move action.',
        effects: [
          { type: 'effect', effectKind: 'rule', label: 'Draw Weapon Action', text: 'Draw a weapon as a free action instead of a move action.' }
        ]
      }
    },
    spell: {
      label: 'Spell / Power / Maneuver',
      chassis: 'Required fields: blueprint:"spell", type:"Spell" (or "Power"/"Maneuver"/"Soulmeld"/"Mystery"/"Utterance"/"Vestige"), spell:{system:"spell", school, subschool?, descriptors:[], components:["V","S","M"], classLevels:[{class,level}]}, delivery:{action:"Standard", range, target?|area?, save:{type,effect}, spellResistance:"Yes"|"No"|"Yes (harmless)"}, lifecycle:{usage:{mode:"spellSlot",slotLevel}, duration, durationText, dismissible}. Guard CL scaling with max(0, @cl - N).',
      example: {
        schemaVersion: 3,
        id: 'spl-shield-of-faith-sample',
        blueprint: 'spell',
        type: 'Spell',
        name: 'Shield of Faith',
        source: 'PHB',
        text: 'This spell creates a shimmering, magical field around the target that averts attacks.',
        spell: { system: 'spell', school: 'Abjuration', descriptors: [], components: ['V', 'S', 'M'], classLevels: [{ class: 'Cleric', level: 1 }] },
        delivery: { action: 'Standard', range: 'Touch', target: 'creature touched', save: { type: 'Will', effect: 'Negates (harmless)' }, spellResistance: 'Yes (harmless)' },
        lifecycle: { usage: { mode: 'spellSlot', slotLevel: 1 }, duration: 'min', durationText: '1 min./level', dismissible: false },
        effects: [
          { type: 'stat', targets: ['ac.deflection'], mode: 'formula', formula: '2 + min(3, floor(max(0, @cl - 1) / 6))', btype: 'Deflection', recipient: 'target' }
        ]
      }
    },
    feat: {
      label: 'Feat / Flaw / Trait',
      chassis: 'Required fields: blueprint:"feat", type:"Feat" (or "Flaw"/"Trait"), prereq?, isFighterBonusFeat?, text, effects[]. Wrap conditional bonuses in a type:"when" block and place toggleable combat options in modes[].',
      example: {
        schemaVersion: 3,
        id: 'feat-weapon-focus-sample',
        blueprint: 'feat',
        type: 'Feat',
        name: 'Weapon Focus (Longsword)',
        prereq: 'Proficiency with selected weapon, base attack bonus +1',
        isFighterBonusFeat: true,
        source: 'PHB',
        text: 'You gain a +1 bonus on all attack rolls you make using the selected weapon.',
        effects: [
          {
            type: 'when',
            flow: 'while',
            branches: [
              {
                condKind: 'wieldingChosenWeapon',
                condText: 'Longsword',
                effects: [{ type: 'stat', targets: ['atk.weapon'], mode: 'flat', value: 1, btype: 'Untyped' }]
              }
            ]
          }
        ]
      }
    },
    item: {
      label: 'Magic Item / Wondrous / Ring / Rod',
      chassis: 'Required fields: blueprint:"wondrous", type:"Wondrous Item" (or "Ring"/"Rod"/"Staff"/"Consumable"), slot, priceGp, weightLb?, aura?, casterLevel?, item:{subtype, slot, price, casterLevel, consumable:false}, effects[], powers[] (for activated spell-like/charge uses).',
      example: {
        schemaVersion: 3,
        id: 'mi-cloak-of-resistance-1',
        blueprint: 'wondrous',
        type: 'Wondrous Item',
        name: 'Cloak of Resistance +1',
        slot: 'Shoulders',
        priceGp: 1000,
        weightLb: 1,
        casterLevel: 5,
        source: 'DMG',
        text: 'This garment offers magic protection in the form of a +1 resistance bonus on all saving throws.',
        item: { subtype: 'wondrous', slot: 'Shoulders', price: 1000, casterLevel: 5, consumable: false },
        effects: [
          { type: 'stat', targets: ['save.all'], mode: 'flat', value: 1, btype: 'Resistance' }
        ]
      }
    },
    weapon: {
      label: 'Weapon',
      chassis: 'Required fields: blueprint:"weapon", type:"Weapon", priceGp, weightLb, weapon:{category:"Simple"|"Martial"|"Exotic", handedness:"Light"|"One-Handed"|"Two-Handed"|"Ranged", damage:"1d8", critMin:19, critMult:2, dmgType:"Slashing", rangeIncrement?:0}, effects[].',
      example: {
        schemaVersion: 3,
        id: 'wpn-longsword-sample',
        blueprint: 'weapon',
        type: 'Weapon',
        name: 'Longsword',
        priceGp: 15,
        weightLb: 4,
        source: 'PHB',
        weapon: { category: 'Martial', handedness: 'One-Handed', damage: '1d8', critMin: 19, critMult: 2, dmgType: 'Slashing' },
        effects: []
      }
    },
    armor: {
      label: 'Armor / Shield',
      chassis: 'Required fields: blueprint:"armor", type:"Armor" (or "Shield"), priceGp, weightLb, armor:{category:"Light"|"Medium"|"Heavy"|"Shield", acBonus:4, maxDex:4, acp:-2, asf:20, speed30:20, speed20:15}, effects[].',
      example: {
        schemaVersion: 3,
        id: 'arm-chain-shirt-sample',
        blueprint: 'armor',
        type: 'Armor',
        name: 'Chain Shirt',
        priceGp: 100,
        weightLb: 25,
        source: 'PHB',
        armor: { category: 'Light', acBonus: 4, maxDex: 4, acp: -2, asf: 20, speed30: 30, speed20: 20 },
        effects: []
      }
    },
    class: {
      label: 'Base or Prestige Class',
      chassis: 'Required fields: blueprint:"class", type:"Class", progression:{mode:"base"|"prestige", maxLevel, hitDie, bab:"good"|"average"|"poor", saves:{fort:"good"|"poor", ref:"good"|"poor", will:"good"|"poor"}, goodSaves:["fort"|"ref"|"will"], skillPointsPerLevel, classSkills:[], prerequisites?:{}, levels:[{level:1, features:[{id,name,featureType:"Ex"|"Su"|"Sp",text,effects:[]}]}]}.',
      example: {
        schemaVersion: 3,
        id: 'cls-sample-warrior',
        blueprint: 'class',
        type: 'Class',
        name: 'Sample Duelist',
        source: 'Custom',
        progression: {
          mode: 'prestige',
          maxLevel: 10,
          hitDie: 10,
          bab: 'good',
          goodSaves: ['ref'],
          saves: { fort: 'poor', ref: 'good', will: 'poor' },
          skillPointsPerLevel: 4,
          classSkills: ['Balance', 'Bluff', 'Tumble'],
          levels: [
            { level: 1, features: [{ id: 'cab-canny-defense', name: 'Canny Defense', featureType: 'Ex', text: 'Add Int bonus (max class level) as dodge bonus to AC when unarmored.', effects: [{ type: 'stat', targets: ['ac.dodge'], mode: 'formula', formula: 'min(@intMod, @classLevel)', btype: 'Dodge' }] }] }
          ]
        },
        effects: []
      }
    },
    classAbility: {
      label: 'Class Ability / ACF',
      chassis: 'Required fields: blueprint:"feat", type:"Class Ability", featureType:"Ex"|"Su"|"Sp"|"Na", replaces?:[], text, effects[], modes[]?.',
      example: {
        schemaVersion: 3,
        id: 'cab-evasion-sample',
        blueprint: 'feat',
        type: 'Class Ability',
        name: 'Evasion',
        featureType: 'Ex',
        source: 'PHB',
        text: 'If you make a successful Reflex saving throw against an attack that normally deals half damage on a successful save, you instead take no damage.',
        effects: [
          { type: 'effect', effectKind: 'ruleSwitch', flag: 'evasion', label: 'Evasion' }
        ]
      }
    },
    domain: {
      label: 'Cleric Domain',
      chassis: 'Required fields: blueprint:"domain", type:"Domain", grants:{grantedPower:{name,text,usage:{mode:"passive"|"perDay",usesFormula?}}, spellLadder:[{level:1,spell:"..."},...,{level:9,spell:"..."}]}, effects[].',
      example: {
        schemaVersion: 3,
        id: 'dom-strength-sample',
        blueprint: 'domain',
        type: 'Domain',
        name: 'Strength',
        source: 'PHB',
        text: 'You can perform a feat of strength as a supernatural ability.',
        grants: {
          grantedPower: { name: 'Feat of Strength', text: 'Gain an enhancement bonus to Strength equal to your cleric level for 1 round once per day.', usage: { mode: 'perDay', usesFormula: '1' } },
          spellLadder: [{ level: 1, spell: 'Enlarge Person' }, { level: 2, spell: 'Bull\'s Strength' }]
        },
        effects: []
      }
    },
    race: {
      label: 'Race',
      chassis: 'Required fields: blueprint:"race", type:"Race", size, baseSpeed, race:{kind:"race", size:"Medium", speed:30, favoredClass:"Any", darkvision?:60, lowLightVision?:true, la?:0}, effects[].',
      example: {
        schemaVersion: 3,
        id: 'race-dwarf-sample',
        blueprint: 'race',
        type: 'Race',
        name: 'Hill Dwarf',
        size: 'Medium',
        baseSpeed: 20,
        source: 'PHB',
        race: { kind: 'race', size: 'Medium', speed: 20, favoredClass: 'Fighter', darkvision: 60 },
        effects: [
          { type: 'stat', targets: ['con'], mode: 'flat', value: 2, btype: 'Racial' },
          { type: 'stat', targets: ['cha'], mode: 'flat', value: -2, btype: 'Racial' }
        ]
      }
    },
    monster: {
      label: 'Monster / Creature',
      chassis: 'Required fields: blueprint:"monster", type:"Monster", monster:{size, creatureType, subtypes:[], cr, hitDice, hdCount, hdDie, hdBonus, hp, ac, bab, grapple, saves:{fort,ref,will}, abilities:{str,dex,con,int,wis,cha}, speed:{land}, attacks:[], specialAbilities:[]}, effects[].',
      example: {
        schemaVersion: 3,
        id: 'mst-goblin-sample',
        blueprint: 'monster',
        type: 'Monster',
        name: 'Goblin',
        source: 'MM',
        monster: { size: 'Small', creatureType: 'Humanoid', subtypes: ['Goblinoid'], cr: 0.33, hitDice: '1d8+1', hdCount: 1, hdDie: 8, hdBonus: 1, hp: 5, ac: 15, bab: 1, saves: { fort: 3, ref: 1, will: -1 }, abilities: { str: 11, dex: 13, con: 12, int: 10, wis: 9, cha: 6 }, speed: { land: 30 }, attacks: ['Morningstar +2 melee (1d6)'], specialAbilities: ['Darkvision 60 ft.'] },
        effects: []
      }
    }
  };

  function buildAiBulkConverterPrompt(opts = {}) {
    const bp = BLUEPRINT_PROMPT_GUIDE[opts.blueprint] ? opts.blueprint : 'all';
    const guide = BLUEPRINT_PROMPT_GUIDE[bp];
    const ruleset = ALLOWED_RULESETS.has(String(opts.ruleset || '').toLowerCase()) ? String(opts.ruleset).toLowerCase() : 'dnd35';
    const license = String(opts.license || 'Homebrew').trim() || 'Homebrew';
    const packName = String(opts.packName || 'My Custom Rule Pack').trim();
    const packId = slug(packName, 'my-custom-pack');
    const systemRuleLine = ruleset === 'dnd35'
      ? 'STRICT D&D 3.5e RAW ONLY: NEVER use D&D 5e (advantage, proficiency bonus, concentration), Pathfinder, or 4e rules.'
      : `STRICT ${ruleset.toUpperCase()} RULES ONLY: preserve system mechanics accurately without cross-edition drift.`;

    return [
      `You are a ${ruleset === 'dnd35' ? 'D&D 3.5e' : ruleset.toUpperCase()} Pure Canonical V3 JSON rule compiler.`,
      `Convert ALL rule entries I paste below into ONE valid JSON object using the exact "${PACK_FORMAT}" envelope below.`,
      '',
      'CRITICAL OUTPUT RULES:',
      '1. Output ONLY raw JSON inside a single ```json code block — no prose before or after.',
      '2. Top-level envelope MUST be:',
      `   { "schemaVersion": 3, "format": "${PACK_FORMAT}", "pack": { "id": "${packId}", "name": "${packName.replace(/"/g, '\\"')}", "version": 1, "ruleset": "${ruleset}", "license": "${license.replace(/"/g, '\\"')}" }, "entries": [ ... ] }`,
      '3. EVERY entry MUST have "schemaVersion": 3, unique kebab-case "id", canonical "blueprint" ("feat"|"spell"|"weapon"|"armor"|"wondrous"|"buff"|"class"|"item_mod"|"race"|"deity"|"domain"|"monster"), official "type", "name", "source", concise "text", and mechanical "effects": [].',
      '4. FORBIDDEN legacy keys: NEVER emit "modifiers" or "damageParts" anywhere. Express ALL bonuses, penalties, rolls, attacks, and defenses inside "effects[]", "powers[]", or "modes[]".',
      '5. Valid effect block types inside "effects[]":',
      '   - stat: { "type": "stat", "targets": ["atk.melee"|"dmg.melee"|"ac.dodge"|"save.all"|"str"|"skill.tumble"|"hp.max"|"speed.land"], "mode": "flat", "value": 2, "btype": "Enhancement"|"Morale"|"Luck"|"Insight"|"Sacred"|"Dodge"|"Resistance"|"Competence"|"Untyped" }',
      '   - roll: { "type": "roll", "kind": "Damage"|"Healing"|"Temp HP"|"Fast Healing", "count": 1, "die": "d6", "flat": 0, "dmgType": "Fire" }',
      '   - attack: { "type": "attack", "attackMode": "natural", "weaponName": "Claw", "count": 2, "dice": "1d6", "dmgType": "Slashing", "natKind": "primary" }',
      '   - defense: { "type": "defense", "mode": "DR"|"Spell Resistance"|"Energy Resistance"|"Immunity"|"Condition Immunity"|"Sense / Movement", "what": "Fire", "value": 10 }',
      '   - when: { "type": "when", "flow": "while", "branches": [{ "condKind": "state"|"situational"|"wieldingChosenWeapon", "condText": "...", "effects": [...] }] }',
      '   - effect: { "type": "effect", "effectKind": "rule", "label": "...", "text": "..." }',
      '   - resource: { "type": "resource", "name": "...", "varKey": "...", "resMode": "spend", "max": 3, "reset": "perDay" }',
      `6. ${systemRuleLine}`,
      `7. BLUEPRINT FOCUS (${guide.label}): ${guide.chassis}`,
      '',
      'REFERENCE V3 ENTRY EXAMPLE:',
      JSON.stringify(guide.example, null, 2),
      '',
      '=== PASTE YOUR RULE TEXT BELOW THIS LINE ==='
    ].join('\n');
  }

  // ============================================================================
  // PACK STORE CRUD & COMPENDIUM HYDRATION
  // ============================================================================
  function _isPackMountedInActiveContext(pack) {
    if (!pack || pack.enabled === false || !Array.isArray(pack.entries)) return false;
    const reg = _getRulesetRegistry();
    const packRs = reg && typeof reg.normalizeRuleset === 'function'
      ? reg.normalizeRuleset(pack.ruleset, { allowLegacyDefault: true })
      : String(pack.ruleset || 'dnd35').trim().toLowerCase();
    if (!packRs || packRs !== _activeRuleset) return false;
    if (reg && typeof reg.isActive === 'function' && !reg.isActive(packRs)) return false;
    const isLocalMode = Boolean(global.SupabaseAuth && typeof global.SupabaseAuth.isLocalMode === 'function' && global.SupabaseAuth.isLocalMode());
    if (isSharedPackRecord(pack)) {
      if (isLocalMode || !_activeCampaignId) return false;
      const cids = Array.isArray(pack.sharedCampaignIds) ? pack.sharedCampaignIds : [];
      return cids.includes(_activeCampaignId);
    }
    if (pack.cloudSynced && pack.ownerUserId) {
      if (isLocalMode) return false;
      if (_cloudStatus.userId && pack.ownerUserId !== _cloudStatus.userId) return false;
    }
    return true;
  }

  async function syncAllEnabledToCompendium() {
    const all = await idbGetAllPacks();
    const mounted = all.filter(_isPackMountedInActiveContext);
    if (global.SrdCompendium && typeof global.SrdCompendium.syncUserPacks === 'function') {
      global.SrdCompendium.syncUserPacks(mounted, { ruleset: _activeRuleset });
    }
    return all;
  }

  async function setActiveRulesetContext(rulesetId) {
    const reg = _getRulesetRegistry();
    const next = (reg && typeof reg.normalizeRuleset === 'function')
      ? reg.normalizeRuleset(rulesetId, { allowLegacyDefault: true })
      : String(rulesetId || 'dnd35').trim().toLowerCase();
    if (!next) throw new Error(`Unknown ruleset: ${String(rulesetId)}`);
    if (next === _activeRuleset) return { changed: false, activeRuleset: _activeRuleset };
    _activeRuleset = next;
    await syncAllEnabledToCompendium();
    _notifyUiRefresh();
    return { changed: true, activeRuleset: _activeRuleset };
  }

  function getActiveRulesetContext() {
    return _activeRuleset;
  }

  async function setActiveCampaignContext(campaignId) {
    const next = campaignId ? String(campaignId).trim() : null;
    if (next === _activeCampaignId) {
      return { changed: false, activeCampaignId: _activeCampaignId };
    }
    _activeCampaignId = next;
    await syncAllEnabledToCompendium();
    _notifyUiRefresh();
    return { changed: true, activeCampaignId: _activeCampaignId };
  }

  function getActiveCampaignContext() {
    return _activeCampaignId;
  }

  function getCloudStatus() {
    return Object.assign({}, _cloudStatus);
  }

  async function savePack(normalizedOrRaw, opts = {}) {
    const reg = _getRulesetRegistry();
    const expectedRs = opts.expectedRuleset || opts.targetRuleset || _activeRuleset;
    const normalized = (normalizedOrRaw && normalizedOrRaw.pack && Array.isArray(normalizedOrRaw.entries))
      ? safeClone(normalizedOrRaw)
      : normalizePackPayload(normalizedOrRaw, opts);
    if (!normalized.ok || !normalized.pack) {
      throw new Error((normalized.issues && normalized.issues[0]) || 'No valid V3 entries found in pack.');
    }
    if (reg && typeof reg.assertCompatible === 'function') {
      const compat = reg.assertCompatible(expectedRs, normalized.pack.ruleset, { requireActive: opts.allowInactive !== true });
      if (!compat.ok) {
        throw new Error(compat.message);
      }
    }
    const cleanNameOverride = opts.packName ? String(opts.packName).trim() : '';
    if (cleanNameOverride) {
      normalized.pack.name = cleanNameOverride;
    }
    const cleanIdOverride = opts.packId ? slug(opts.packId, '') : '';
    if (cleanIdOverride) {
      normalized.pack.id = cleanIdOverride;
    } else if (cleanNameOverride && (normalized.pack.id === 'pasted-rule-pack' || normalized.pack.id === 'custom-pack')) {
      normalized.pack.id = slug(cleanNameOverride, normalized.pack.id);
    }
    const existing = await idbGetPack(normalized.pack.id);
    if (existing && isSharedPackRecord(existing)) {
      throw new Error('Cannot overwrite a read-only shared campaign pack.');
    }
    if (existing) {
      const existingRs = (reg && typeof reg.normalizeRuleset === 'function')
        ? reg.normalizeRuleset(existing.ruleset, { allowLegacyDefault: true })
        : String(existing.ruleset || 'dnd35').trim().toLowerCase();
      if (existingRs && existingRs !== normalized.pack.ruleset) {
        throw new Error(`Cannot overwrite an existing ${existingRs.toUpperCase()} pack with ${normalized.pack.ruleset.toUpperCase()} rules.`);
      }
    }
    const cleanEntries = safeClone(normalized.entries).map((e) => {
      if (e && typeof e === 'object') {
        e.pack = normalized.pack.id;
        e.ruleset = normalized.pack.ruleset;
      }
      return e;
    });
    const nextVersion = existing
      ? Math.max(Number(existing.version || 1) + 1, Number(normalized.pack.version || 1))
      : Number(normalized.pack.version || 1);
    const record = {
      id: normalized.pack.id,
      remotePackId: opts.remotePackId !== undefined ? opts.remotePackId : (existing && existing.remotePackId ? existing.remotePackId : normalized.pack.id),
      origin: 'local',
      isOwner: true,
      ownerUserId: opts.ownerUserId !== undefined ? opts.ownerUserId : (existing ? (existing.ownerUserId || '') : ''),
      cloudSynced: opts.cloudSynced !== undefined ? Boolean(opts.cloudSynced) : Boolean(existing && existing.cloudSynced),
      cloudContentHash: opts.cloudContentHash !== undefined ? String(opts.cloudContentHash || '') : (existing ? (existing.cloudContentHash || '') : ''),
      storagePath: opts.storagePath !== undefined ? opts.storagePath : (existing ? (existing.storagePath || '') : ''),
      byteSize: opts.byteSize !== undefined ? Number(opts.byteSize || 0) : Number(existing && existing.byteSize ? existing.byteSize : 0),
      shareMode: opts.shareMode !== undefined ? opts.shareMode : (existing ? (existing.shareMode || 'private') : 'private'),
      sharedCampaignIds: Array.isArray(opts.sharedCampaignIds)
        ? opts.sharedCampaignIds.slice()
        : (existing && Array.isArray(existing.sharedCampaignIds) ? existing.sharedCampaignIds.slice() : []),
      name: normalized.pack.name,
      version: nextVersion,
      ruleset: normalized.pack.ruleset,
      license: normalized.pack.license,
      sourceUrl: normalized.pack.sourceUrl || (existing ? existing.sourceUrl || '' : ''),
      enabled: normalized.pack.enabled !== false,
      entryCount: cleanEntries.length,
      bookCounts: normalized.pack.bookCounts || {},
      contentHash: normalized.pack.contentHash,
      updatedAt: new Date().toISOString(),
      entries: cleanEntries
    };
    await idbPutPack(record);
    await syncAllEnabledToCompendium();
    return record;
  }

  async function importParsedPack(parsed, opts = {}) {
    return savePack(normalizePackPayload(parsed, opts), opts);
  }

  async function listPacks() {
    const all = await idbGetAllPacks();
    return all
      .filter((p) => p && p.id)
      .sort((a, b) => String(a.name || a.id).localeCompare(String(b.name || b.id)))
      .map((p) => {
        const shared = isSharedPackRecord(p);
        const sharedCids = Array.isArray(p.sharedCampaignIds) ? p.sharedCampaignIds.slice() : [];
        return {
          id: p.id,
          remotePackId: p.remotePackId || p.id,
          origin: shared ? 'cloud-shared' : 'local',
          isOwner: !shared,
          ownerUserId: p.ownerUserId || '',
          cloudSynced: Boolean(p.cloudSynced),
          cloudContentHash: p.cloudContentHash || '',
          cloudDirty: Boolean(p.cloudSynced && p.cloudContentHash && p.contentHash && p.contentHash !== p.cloudContentHash),
          storagePath: p.storagePath || '',
          byteSize: Number(p.byteSize || 0),
          shareMode: p.shareMode === 'campaigns' ? 'campaigns' : 'private',
          sharedCampaignIds: sharedCids,
          activeInCurrentCampaign: shared ? Boolean(_activeCampaignId && sharedCids.includes(_activeCampaignId)) : true,
          name: p.name || p.id,
          version: Number(p.version || 1),
          ruleset: p.ruleset || 'dnd35',
          license: p.license || 'Homebrew',
          sourceUrl: p.sourceUrl || '',
          enabled: p.enabled !== false,
          entryCount: Array.isArray(p.entries) ? p.entries.length : Number(p.entryCount || 0),
          bookCounts: p.bookCounts ? safeClone(p.bookCounts) : {},
          contentHash: p.contentHash || '',
          updatedAt: p.updatedAt || ''
        };
      });
  }

  async function getPack(packId) {
    if (!packId) return null;
    return idbGetPack(String(packId).trim());
  }

  async function setPackEnabled(packId, enabled) {
    const rec = await idbGetPack(String(packId || '').trim());
    if (!rec) return null;
    rec.enabled = Boolean(enabled);
    rec.updatedAt = new Date().toISOString();
    await idbPutPack(rec);
    await syncAllEnabledToCompendium();
    return rec;
  }

  async function deletePack(packId) {
    const clean = String(packId || '').trim();
    if (!clean) return false;
    const existing = await idbGetPack(clean);
    if (existing && isSharedPackRecord(existing)) {
      return false;
    }
    await idbDeletePack(clean);
    await syncAllEnabledToCompendium();
    return true;
  }

  async function exportPackJson(packId) {
    const rec = await idbGetPack(String(packId || '').trim());
    if (!rec || isSharedPackRecord(rec)) return null;
    const envelope = {
      schemaVersion: 3,
      format: PACK_FORMAT,
      pack: {
        id: rec.id,
        name: rec.name || rec.id,
        version: Number(rec.version || 1),
        ruleset: rec.ruleset || 'dnd35',
        license: rec.license || 'Homebrew',
        ...(rec.sourceUrl ? { sourceUrl: rec.sourceUrl } : {})
      },
      entries: Array.isArray(rec.entries) ? safeClone(rec.entries) : []
    };
    return JSON.stringify(envelope, null, 2);
  }

  async function downloadPackJson(packId) {
    const rec = await getPack(packId);
    if (!rec || isSharedPackRecord(rec)) return false;
    const json = await exportPackJson(packId);
    if (!json || typeof document === 'undefined' || typeof Blob === 'undefined') return false;
    const fname = `${slug(rec && rec.id ? rec.id : 'custom-pack')}.v3pack.json`;
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  }

  async function clearCloudCachesOnSignOut() {
    const all = await idbGetAllPacks();
    let removed = 0;
    for (let i = 0; i < all.length; i++) {
      const rec = all[i];
      if (!rec || !rec.id) continue;
      if (isSharedPackRecord(rec) || (rec.cloudSynced && rec.ownerUserId)) {
        await idbDeletePack(rec.id);
        removed++;
      }
    }
    _activeCampaignId = null;
    _cloudStatus = {
      checked: false,
      allowed: false,
      maxBytes: 0,
      missingTable: false,
      userId: null,
      syncing: false,
      lastSyncedAt: null
    };
    await syncAllEnabledToCompendium();
    return { removed };
  }

  async function _runSyncCloudPacksInternal(opts = {}) {
    const reg = _getRulesetRegistry();
    let campChanged = false;
    if (opts.activeRuleset !== undefined) {
      const nextRs = (reg && typeof reg.normalizeRuleset === 'function')
        ? reg.normalizeRuleset(opts.activeRuleset, { allowLegacyDefault: true })
        : String(opts.activeRuleset || 'dnd35').trim().toLowerCase();
      if (nextRs && nextRs !== _activeRuleset) {
        _activeRuleset = nextRs;
        campChanged = true;
      }
    }
    if (opts.activeCampaignId !== undefined) {
      const nextCamp = opts.activeCampaignId ? String(opts.activeCampaignId).trim() : null;
      if (nextCamp !== _activeCampaignId) {
        _activeCampaignId = nextCamp;
        campChanged = true;
      }
    }
    const auth = opts.auth || global.SupabaseAuth;
    if (!auth || (typeof auth.isLocalMode === 'function' && auth.isLocalMode())) {
      await syncAllEnabledToCompendium();
      if (campChanged) _notifyUiRefresh();
      return { synced: false, downloaded: 0, pruned: 0, cloudPacks: 0, allowed: false };
    }

    _cloudStatus.syncing = true;
    try {
      const perm = typeof auth.checkCloudPackUploadAllowed === 'function'
        ? await auth.checkCloudPackUploadAllowed()
        : { allowed: false, maxBytes: 0, missingTable: false };
      const fetched = typeof auth.fetchCloudRulePacks === 'function'
        ? await auth.fetchCloudRulePacks()
        : { ok: false, packs: [], userId: null, missingTable: false, error: 'Unavailable' };

      const fetchedUserId = (fetched && fetched.userId) || null;
      const fetchedMissing = Boolean((perm && perm.missingTable) || (fetched && fetched.missingTable));
      const fetchFailed = Boolean(fetchedMissing || !fetched || fetched.ok === false || !fetchedUserId || fetched.error);

      _cloudStatus = {
        checked: !fetchFailed || fetchedMissing,
        allowed: Boolean(perm && perm.allowed),
        maxBytes: Number(perm && perm.maxBytes ? perm.maxBytes : 0),
        missingTable: fetchedMissing,
        userId: fetchedUserId || _cloudStatus.userId,
        syncing: true,
        lastSyncedAt: fetchFailed ? _cloudStatus.lastSyncedAt : new Date().toISOString()
      };

      // Offline, pre-auth, transient error, or missing schema: preserve cached packs without pruning.
      if (fetchFailed) {
        await syncAllEnabledToCompendium();
        if (campChanged) _notifyUiRefresh();
        return {
          synced: false,
          downloaded: 0,
          pruned: 0,
          cloudPacks: 0,
          missingTable: fetchedMissing,
          allowed: _cloudStatus.allowed,
          error: (fetched && fetched.error) || null
        };
      }

      const remotePacks = Array.isArray(fetched.packs) ? fetched.packs : [];
      const seenSharedIds = new Set();
      const remoteOwnerIds = new Set();
      let downloaded = 0;
      let pruned = 0;
      let changed = false;

      for (let i = 0; i < remotePacks.length; i++) {
        const rp = remotePacks[i];
        if (!rp || !rp.packId || !rp.storagePath) continue;
        const rpRs = (reg && typeof reg.normalizeRuleset === 'function')
          ? reg.normalizeRuleset(rp.ruleset, { allowLegacyDefault: true })
          : String(rp.ruleset || 'dnd35').trim().toLowerCase();
        if (!rpRs) continue;
        const isOwner = rp.isOwner !== false;
        const storeId = isOwner ? rp.packId : makeSharedStoreId(rp.ownerUserId, rp.packId);
        if (isOwner) remoteOwnerIds.add(storeId);
        else seenSharedIds.add(storeId);

        const existing = await idbGetPack(storeId);
        const isForeignExisting = Boolean(isOwner && existing && existing.cloudSynced && existing.ownerUserId && existing.ownerUserId !== fetchedUserId);
        const isLocalDirty = Boolean(isOwner && !isForeignExisting && existing && existing.cloudContentHash && existing.contentHash && existing.contentHash !== existing.cloudContentHash);
        const needsDownload = isForeignExisting
          || !existing
          || !Array.isArray(existing.entries)
          || existing.entries.length === 0
          || (!isLocalDirty && rp.contentHash && existing.contentHash !== rp.contentHash);

        if (needsDownload) {
          const envelope = await auth.downloadCloudRulePackBlob(rp.storagePath);
          const normalized = normalizePackPayload(envelope, { packId: rp.packId, packName: rp.name, expectedRuleset: rpRs, allowInactive: true });
          if (!normalized.ok) continue;
          const latestLocal = await idbGetPack(storeId);
          const resolvedHash = rp.contentHash || normalized.pack.contentHash;
          const keepEnabled = (!isForeignExisting && latestLocal) ? latestLocal.enabled !== false : true;
          const record = {
            id: storeId,
            remotePackId: rp.packId,
            origin: isOwner ? 'local' : 'cloud-shared',
            isOwner,
            ownerUserId: rp.ownerUserId || '',
            cloudSynced: true,
            cloudContentHash: resolvedHash,
            storagePath: rp.storagePath,
            byteSize: Number(rp.byteSize || 0),
            shareMode: rp.shareMode === 'campaigns' ? 'campaigns' : 'private',
            sharedCampaignIds: Array.isArray(rp.sharedCampaignIds) ? rp.sharedCampaignIds.slice() : [],
            name: rp.name || normalized.pack.name || rp.packId,
            version: Math.max(Number(rp.version || 1), Number(normalized.pack.version || 1)),
            ruleset: rp.ruleset || normalized.pack.ruleset || 'dnd35',
            license: rp.license || normalized.pack.license || 'Private',
            sourceUrl: (!isForeignExisting && latestLocal) ? (latestLocal.sourceUrl || '') : '',
            enabled: keepEnabled,
            entryCount: normalized.entries.length,
            bookCounts: (rp.bookCounts && Object.keys(rp.bookCounts).length > 0) ? rp.bookCounts : (normalized.pack.bookCounts || {}),
            contentHash: resolvedHash,
            updatedAt: rp.updatedAt || new Date().toISOString(),
            entries: safeClone(normalized.entries)
          };
          await idbPutPack(record);
          downloaded++;
          changed = true;
        } else {
          const nextMode = rp.shareMode === 'campaigns' ? 'campaigns' : 'private';
          const nextCids = Array.isArray(rp.sharedCampaignIds) ? rp.sharedCampaignIds.slice() : [];
          const prevCids = Array.isArray(existing.sharedCampaignIds) ? existing.sharedCampaignIds : [];
          const nextCloudHash = rp.contentHash || existing.cloudContentHash || existing.contentHash || '';
          const metaChanged = existing.shareMode !== nextMode
            || JSON.stringify(prevCids) !== JSON.stringify(nextCids)
            || existing.cloudSynced !== true
            || existing.storagePath !== rp.storagePath
            || existing.ownerUserId !== (rp.ownerUserId || '')
            || existing.cloudContentHash !== nextCloudHash;
          if (metaChanged) {
            existing.cloudSynced = true;
            existing.ownerUserId = rp.ownerUserId || existing.ownerUserId || '';
            existing.remotePackId = rp.packId;
            existing.cloudContentHash = nextCloudHash;
            existing.storagePath = rp.storagePath;
            existing.byteSize = Number(rp.byteSize || existing.byteSize || 0);
            existing.shareMode = nextMode;
            existing.sharedCampaignIds = nextCids;
            existing.version = Math.max(Number(existing.version || 1), Number(rp.version || 1));
            existing.updatedAt = rp.updatedAt || existing.updatedAt || new Date().toISOString();
            await idbPutPack(existing);
            changed = true;
          }
        }
      }

      const allLocal = await idbGetAllPacks();
      for (let i = 0; i < allLocal.length; i++) {
        const rec = allLocal[i];
        if (!rec || !rec.id) continue;
        if (isSharedPackRecord(rec)) {
          if (!seenSharedIds.has(rec.id)) {
            await idbDeletePack(rec.id);
            pruned++;
            changed = true;
          }
        } else if (rec.cloudSynced && rec.ownerUserId && rec.ownerUserId !== fetchedUserId) {
          // Another account's private cloud pack left in browser storage -> remove instead of converting to local.
          await idbDeletePack(rec.id);
          pruned++;
          changed = true;
        } else if (rec.cloudSynced && !remoteOwnerIds.has(rec.id)) {
          rec.cloudSynced = false;
          rec.cloudContentHash = '';
          rec.shareMode = 'private';
          rec.sharedCampaignIds = [];
          await idbPutPack(rec);
          changed = true;
        }
      }

      await syncAllEnabledToCompendium();
      if (changed || campChanged) {
        _notifyUiRefresh();
      }
      return {
        synced: true,
        downloaded,
        pruned,
        cloudPacks: remotePacks.length,
        allowed: _cloudStatus.allowed
      };
    } catch (err) {
      if (typeof global.reportError === 'function') global.reportError('rule_pack_importer:syncCloudPacks', err);
      return { synced: false, downloaded: 0, pruned: 0, cloudPacks: 0, error: err && err.message ? err.message : String(err) };
    } finally {
      _cloudStatus.syncing = false;
    }
  }

  async function syncCloudPacks(opts = {}) {
    if (_syncInFlight) {
      if (opts.activeCampaignId !== undefined) {
        const nextCamp = opts.activeCampaignId ? String(opts.activeCampaignId).trim() : null;
        if (nextCamp !== _activeCampaignId) {
          _activeCampaignId = nextCamp;
        }
      }
      const prevRes = await _syncInFlight;
      await syncAllEnabledToCompendium();
      _notifyUiRefresh();
      return prevRes;
    }
    const runPromise = _runSyncCloudPacksInternal(opts);
    _syncInFlight = runPromise;
    try {
      return await runPromise;
    } finally {
      if (_syncInFlight === runPromise) {
        _syncInFlight = null;
      }
    }
  }

  async function uploadPackToCloud(packId, opts = {}) {
    const auth = opts.auth || global.SupabaseAuth;
    if (!auth || typeof auth.uploadCloudRulePack !== 'function') {
      throw new Error('Cloud sync is unavailable.');
    }
    const rec = await getPack(packId);
    if (!rec || isSharedPackRecord(rec)) {
      throw new Error('Only your own local rule packs can be uploaded to cloud.');
    }
    if (!rec.contentHash) {
      rec.contentHash = computeContentHash(rec.entries || []);
    }
    const targetRemoteId = rec.remotePackId || rec.id;
    const envelope = {
      schemaVersion: 3,
      format: PACK_FORMAT,
      pack: {
        id: targetRemoteId,
        name: rec.name || rec.id,
        version: Number(rec.version || 1),
        ruleset: rec.ruleset || 'dnd35',
        license: rec.license || 'Private',
        contentHash: rec.contentHash,
        bookCounts: rec.bookCounts || {}
      },
      entries: Array.isArray(rec.entries) ? safeClone(rec.entries) : []
    };
    const res = await auth.uploadCloudRulePack(envelope, {
      shareMode: opts.shareMode || rec.shareMode || 'private',
      sharedCampaignIds: Array.isArray(opts.sharedCampaignIds) ? opts.sharedCampaignIds : (rec.sharedCampaignIds || [])
    });
    rec.cloudSynced = true;
    rec.remotePackId = res.packId || targetRemoteId;
    rec.cloudContentHash = rec.contentHash;
    rec.ownerUserId = res.ownerUserId || rec.ownerUserId || '';
    rec.storagePath = res.storagePath || rec.storagePath || '';
    rec.byteSize = Number(res.byteSize || rec.byteSize || 0);
    rec.shareMode = res.shareMode || 'private';
    rec.sharedCampaignIds = Array.isArray(res.sharedCampaignIds) ? res.sharedCampaignIds.slice() : [];
    rec.updatedAt = res.updatedAt || new Date().toISOString();
    await idbPutPack(rec);
    return rec;
  }

  async function autoUploadPackIfAllowed(packId, opts = {}) {
    const auth = opts.auth || global.SupabaseAuth;
    if (!auth || (typeof auth.isLocalMode === 'function' && auth.isLocalMode())) {
      return { attempted: false, uploaded: false, reason: 'local_mode' };
    }
    if (typeof auth.uploadCloudRulePack !== 'function') {
      return { attempted: false, uploaded: false, reason: 'unavailable' };
    }
    let allowed = Boolean(_cloudStatus.checked && _cloudStatus.allowed && !_cloudStatus.missingTable);
    if (!_cloudStatus.checked && typeof auth.checkCloudPackUploadAllowed === 'function') {
      try {
        const perm = await auth.checkCloudPackUploadAllowed();
        _cloudStatus.allowed = Boolean(perm && perm.allowed);
        _cloudStatus.maxBytes = Number(perm && perm.maxBytes ? perm.maxBytes : 0);
        _cloudStatus.missingTable = Boolean(perm && perm.missingTable);
        if (perm && (perm.allowed || perm.missingTable)) _cloudStatus.checked = true;
        allowed = Boolean(_cloudStatus.allowed && !_cloudStatus.missingTable);
      } catch (err) {
        if (typeof global.reportError === 'function') global.reportError('rule_pack_importer:autoUploadPerm', err);
        return { attempted: false, uploaded: false, reason: 'perm_error', error: err && err.message ? err.message : String(err) };
      }
    }
    if (!allowed) {
      return { attempted: false, uploaded: false, reason: 'not_allowed' };
    }
    try {
      const record = await uploadPackToCloud(packId, opts);
      return { attempted: true, uploaded: true, record };
    } catch (err) {
      if (typeof global.reportError === 'function') global.reportError('rule_pack_importer:autoUpload', err);
      return { attempted: true, uploaded: false, reason: 'upload_error', error: err && err.message ? err.message : String(err) };
    }
  }

  async function updatePackCloudSharing(packId, { shareMode, sharedCampaignIds } = {}, opts = {}) {
    const auth = opts.auth || global.SupabaseAuth;
    if (!auth || typeof auth.updateCloudRulePackSharing !== 'function') {
      throw new Error('Cloud sync is unavailable.');
    }
    const rec = await getPack(packId);
    if (!rec || isSharedPackRecord(rec)) {
      throw new Error('Only your own cloud packs can update sharing.');
    }
    const cleanIds = Array.isArray(sharedCampaignIds) ? sharedCampaignIds : [];
    const reqMode = (shareMode === 'campaigns' && cleanIds.length > 0) ? 'campaigns' : 'private';
    const res = await auth.updateCloudRulePackSharing(rec.remotePackId || rec.id, {
      shareMode: reqMode,
      sharedCampaignIds: reqMode === 'campaigns' ? cleanIds : []
    });
    rec.shareMode = res.shareMode;
    rec.sharedCampaignIds = Array.isArray(res.sharedCampaignIds) ? res.sharedCampaignIds.slice() : [];
    rec.updatedAt = res.updatedAt || new Date().toISOString();
    await idbPutPack(rec);
    await syncAllEnabledToCompendium();
    return rec;
  }

  async function removePackFromCloud(packId, opts = {}) {
    const auth = opts.auth || global.SupabaseAuth;
    if (!auth || typeof auth.deleteCloudRulePack !== 'function') {
      throw new Error('Cloud sync is unavailable.');
    }
    const rec = await getPack(packId);
    if (rec && isSharedPackRecord(rec)) {
      throw new Error('Shared packs can only be removed by their owner.');
    }
    const remoteId = (rec && rec.remotePackId) || String(packId || '').trim();
    await auth.deleteCloudRulePack(remoteId, rec ? rec.storagePath : '');
    if (rec) {
      rec.cloudSynced = false;
      rec.cloudContentHash = '';
      rec.storagePath = '';
      rec.byteSize = 0;
      rec.shareMode = 'private';
      rec.sharedCampaignIds = [];
      rec.updatedAt = new Date().toISOString();
      await idbPutPack(rec);
    }
    return true;
  }

  async function hydrateCompendium() {
    const all = await syncAllEnabledToCompendium();
    const mountedCount = all.filter((p) => _isPackMountedInActiveContext(p) && p.entries.length > 0).length;
    if (mountedCount > 0) {
      _notifyUiRefresh();
    }
    return { totalPacks: all.length, enabledPacks: mountedCount };
  }

  function resetMemoryStoreForTests() {
    _memoryStore.clear();
    _activeCampaignId = null;
    _syncInFlight = null;
    _cloudStatus = {
      checked: false,
      allowed: false,
      maxBytes: 0,
      missingTable: false,
      userId: null,
      syncing: false,
      lastSyncedAt: null
    };
  }

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    const triggerHydrate = () => {
      hydrateCompendium().catch((err) => {
        if (typeof global.reportError === 'function') global.reportError('rule_pack_importer:hydrateCompendium', err);
      });
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => setTimeout(triggerHydrate, 0), { once: true });
    } else {
      setTimeout(triggerHydrate, 0);
    }
  }

  const api = {
    PACK_FORMAT,
    ACCEPTED_PACK_FORMATS,
    IDB_NAME,
    IDB_VERSION,
    IDB_STORE,
    normalizePackPayload,
    parseJsonPackText,
    normalizeRemotePackUrl,
    importFromUrl,
    refreshPackFromUrl,
    splitBulkRuleBlocks,
    parseBulkRuleText,
    polishStagedItemsWithAi,
    buildAiBulkConverterPrompt,
    savePack,
    importParsedPack,
    listPacks,
    getPack,
    setPackEnabled,
    deletePack,
    exportPackJson,
    downloadPackJson,
    hydrateCompendium,
    setActiveRulesetContext,
    getActiveRulesetContext,
    setActiveCampaignContext,
    getActiveCampaignContext,
    getCloudStatus,
    syncCloudPacks,
    uploadPackToCloud,
    autoUploadPackIfAllowed,
    updatePackCloudSharing,
    removePackFromCloud,
    clearCloudCachesOnSignOut,
    isSharedPackRecord,
    resetMemoryStoreForTests
  };

  global.RulePackImporter = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
