#!/usr/bin/env node
'use strict';

/**
 * Ruleset Plugin Contract & Fail-Loud Isolation Gate (`tools/test_ruleset_contract.js`)
 * Verifies:
 *   1. 100% key + typeof parity across all loaded ruleset plugins (explicit `null` allowed for absent subsystems).
 *   2. No prototype inheritance between plugins (e.g. `pf1` must never inherit from `dnd35`).
 *   3. Zero unreferenced public hooks on loaded ruleset plugins across runtime modules.
 *   4. Fail-loud `UNSUPPORTED_RULESET` errors on inactive/unknown rulesets & path-containment guard in `SrdCompendium`.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function collectExternalRuntimeCorpus(rootDir, pluginIds) {
  const excludeRoot = new Set(['character.html', 'char_modals.js', 'hero_silhouette_data.js', 'tailwind.config.js']);
  const pluginFiles = new Set(pluginIds.map((id) => `rulesets/${id}.js`));
  const parts = [];
  for (const f of fs.readdirSync(rootDir).sort()) {
    if (!/\.(js|html)$/i.test(f) || excludeRoot.has(f)) continue;
    const abs = path.join(rootDir, f);
    if (fs.statSync(abs).isFile()) parts.push(fs.readFileSync(abs, 'utf8'));
  }
  const rsDir = path.join(rootDir, 'rulesets');
  if (fs.existsSync(rsDir)) {
    for (const f of fs.readdirSync(rsDir).sort()) {
      if (!/\.js$/i.test(f)) continue;
      const rel = `rulesets/${f}`;
      if (pluginFiles.has(rel)) continue;
      parts.push(fs.readFileSync(path.join(rsDir, f), 'utf8'));
    }
  }
  const uiRsDir = path.join(rootDir, 'ui_rulesets');
  if (fs.existsSync(uiRsDir)) {
    for (const f of fs.readdirSync(uiRsDir).sort()) {
      if (!/\.js$/i.test(f)) continue;
      parts.push(fs.readFileSync(path.join(uiRsDir, f), 'utf8'));
    }
  }
  const apiDir = path.join(rootDir, 'api');
  if (fs.existsSync(apiDir)) {
    for (const f of fs.readdirSync(apiDir).sort()) {
      if (!/\.js$/i.test(f)) continue;
      parts.push(fs.readFileSync(path.join(apiDir, f), 'utf8'));
    }
  }
  return parts.join('\n');
}

async function runRulesetContractAsyncChecks() {
  const RulesetRegistry = require(path.join(ROOT, 'rulesets', 'registry.js'));
  const compMod = require(path.join(ROOT, 'srd_compendium.js'));
  const SrdCompendium = compMod.SrdCompendium || globalThis.SrdCompendium;
  const prevRs = SrdCompendium.getActiveRuleset();
  let passed = 0;
  try {
    // Strict-mode cleanliness: switching to `pf1` must not throw ReferenceError
    await SrdCompendium.initForRuleset('pf1', { allowInactive: true, indexOnly: true });
    assert.strictEqual(SrdCompendium.getActiveRuleset(), 'pf1', 'initForRuleset must switch _activeRuleset to pf1');
    passed++;

    // Path containment guard: cannot read outside `database/pf1`
    const escaped = SrdCompendium.readDatabaseJsonSync('../srd_feats.json');
    assert.strictEqual(escaped, null, 'readDatabaseJsonSync must reject ../ traversal outside _basePath');
    passed++;

    // api/rule-search.js returns HTTP 400 on unknown ruleset instead of falling back to dnd35
    const ruleSearch = require(path.join(ROOT, 'api', 'rule-search.js'));
    const prevKey = process.env.TAVILY_API_KEY;
    process.env.TAVILY_API_KEY = 'test-key';
    let statusCode = 0;
    let bodyObj = null;
    try {
      await ruleSearch(
        {
          method: 'POST',
          headers: { origin: 'http://localhost', 'x-tavily-api-key': 'test-key' },
          body: { query: 'Fireball', ruleset: 'pf2' }
        },
        {
          setHeader() {},
          status(code) { statusCode = code; return this; },
          json(obj) { bodyObj = obj; return this; },
          end(payload) { bodyObj = payload ? JSON.parse(payload) : bodyObj; },
          get statusCode() { return statusCode; },
          set statusCode(v) { statusCode = v; }
        }
      );
    } finally {
      if (prevKey === undefined) delete process.env.TAVILY_API_KEY;
      else process.env.TAVILY_API_KEY = prevKey;
    }
    assert.strictEqual(statusCode, 400, `Expected HTTP 400 for unsupported ruleset pf2, got ${statusCode}`);
    assert(bodyObj && bodyObj.ok === false, 'Expected ok:false JSON body for HTTP 400');
    passed++;
  } finally {
    const restoreBase = RulesetRegistry.getDbBasePath(prevRs) || 'database';
    await SrdCompendium.initForRuleset(prevRs, { basePath: restoreBase, indexOnly: true });
  }
  return passed;
}

function runRulesetContractTests() {
  const startMs = Date.now();
  const RulesetRegistry = require(path.join(ROOT, 'rulesets', 'registry.js'));
  require(path.join(ROOT, 'rulesets', '_d20_core.js'));
  const RuleEngine = require(path.join(ROOT, 'rule_engine.js'));
  require(path.join(ROOT, 'rulesets', 'pf1.js'));
  const compMod = require(path.join(ROOT, 'srd_compendium.js'));
  const SrdCompendium = compMod.SrdCompendium || globalThis.SrdCompendium;
  let passed = 0;

  function check(name, fn) {
    fn();
    passed++;
  }

  const loadedIds = Object.keys(RuleEngine.rulesets || {}).sort();
  assert(loadedIds.length >= 1, 'At least one ruleset plugin must be registered');

  // 1. Key + typeof parity across all loaded plugins (ignore internal `_`-prefixed runtime caches)
  check('ruleset plugins key and typeof parity', () => {
    const baseId = loadedIds[0];
    const base = RuleEngine.rulesets[baseId];
    const baseKeys = Object.keys(base).filter((k) => !k.startsWith('_')).sort();
    for (const otherId of loadedIds.slice(1)) {
      const other = RuleEngine.rulesets[otherId];
      const otherKeys = Object.keys(other).filter((k) => !k.startsWith('_')).sort();
      assert.deepStrictEqual(otherKeys, baseKeys, `Key mismatch between ruleset "${baseId}" and "${otherId}"`);
      for (const k of baseKeys) {
        if (base[k] === null || other[k] === null) continue;
        assert.strictEqual(typeof other[k], typeof base[k], `typeof mismatch for "${k}" between "${baseId}" and "${otherId}"`);
        assert.strictEqual(Array.isArray(other[k]), Array.isArray(base[k]), `Array mismatch for "${k}" between "${baseId}" and "${otherId}"`);
      }
      if (base.ruleMaster && other.ruleMaster) {
        const rmBaseKeys = Object.keys(base.ruleMaster).sort();
        const rmOtherKeys = Object.keys(other.ruleMaster).sort();
        assert.deepStrictEqual(rmOtherKeys, rmBaseKeys, `ruleMaster key mismatch between "${baseId}" and "${otherId}"`);
        for (const rk of rmBaseKeys) {
          assert.strictEqual(typeof other.ruleMaster[rk], typeof base.ruleMaster[rk], `ruleMaster typeof mismatch for "${rk}"`);
          assert.strictEqual(Array.isArray(other.ruleMaster[rk]), Array.isArray(base.ruleMaster[rk]), `ruleMaster array mismatch for "${rk}"`);
        }
        for (const subKey of ['chassisGuides', 'consumableSources']) {
          const bSub = base.ruleMaster[subKey] || {};
          const oSub = other.ruleMaster[subKey] || {};
          assert.deepStrictEqual(Object.keys(oSub).sort(), Object.keys(bSub).sort(), `ruleMaster.${subKey} key mismatch between "${baseId}" and "${otherId}"`);
        }
      }
    }
    const rmSource = fs.readFileSync(path.join(ROOT, 'rule_master.js'), 'utf8');
    assert.strictEqual(/\bisPf1\b/.test(rmSource), false, 'rule_master.js must not contain binary isPf1 branches (use _getRuleMasterProfile)');
  });

  // 2. No prototype inheritance between plugins
  check('ruleset plugins have independent prototypes', () => {
    for (let i = 0; i < loadedIds.length; i++) {
      for (let j = i + 1; j < loadedIds.length; j++) {
        const a = RuleEngine.rulesets[loadedIds[i]];
        const b = RuleEngine.rulesets[loadedIds[j]];
        assert.notStrictEqual(Object.getPrototypeOf(a), b, `${loadedIds[i]} must not inherit from ${loadedIds[j]}`);
        assert.notStrictEqual(Object.getPrototypeOf(b), a, `${loadedIds[j]} must not inherit from ${loadedIds[i]}`);
      }
    }
  });

  // 3. Zero unreferenced public hooks in runtime code
  check('zero unreferenced public ruleset hooks in runtime', () => {
    const corpus = collectExternalRuntimeCorpus(ROOT, loadedIds);
    const base = RuleEngine.rulesets[loadedIds[0]];
    const unused = [];
    for (const k of Object.keys(base)) {
      if (k === 'id' || k === 'name') continue;
      const esc = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = new RegExp(`\\b${esc}\\b`);
      if (!rx.test(corpus)) unused.push(k);
    }
    assert.deepStrictEqual(unused, [], `Unreferenced public ruleset hooks: ${unused.join(', ')}`);
  });

  // 4. Fail-loud UNSUPPORTED_RULESET checks
  check('fail-loud UNSUPPORTED_RULESET on inactive/unknown rulesets', () => {
    const assertUnsupported = (fn, label) => {
      let caught = null;
      try { fn(); } catch (e) { caught = e; }
      assert(caught, `${label}: expected UNSUPPORTED_RULESET throw`);
      assert.strictEqual(caught.code, 'UNSUPPORTED_RULESET', `${label}: expected code UNSUPPORTED_RULESET, got ${caught.code}`);
    };
    assertUnsupported(() => RuleEngine.getActiveRuleset({ ruleset: 'pf2' }), 'getActiveRuleset(pf2)');
    assertUnsupported(() => RuleEngine.getActiveRuleset({ ruleset: '5e' }), 'getActiveRuleset(5e)');
    assertUnsupported(() => RuleEngine.deriveSheet({ ruleset: 'pf2', name: 'Probe' }), 'deriveSheet(pf2)');
    if (!RuleEngine.getRuleset('pf1')) {
      assertUnsupported(() => RuleEngine.deriveSheet({ ruleset: 'pf1', name: 'Probe' }), 'deriveSheet(pf1 unloaded)');
    }
    assert.strictEqual(RuleEngine.getActiveRuleset({ ruleset: 'pf2' }, { allowNull: true }), null);
    assert.strictEqual(RuleEngine.getActiveRuleset({ ruleset: '5e' }, { allowNull: true }), null);
  });

  // 4b. Carbon PF1-0 P0/P1 regressions: cache isolation, fail-loud buff offers, rule-search
  check('no cross-ruleset cache poisoning or silent dnd35 downgrade', () => {
    const prevMonCache = RuleEngine._cachedMonstersByRuleset;
    const prevCompCache = RuleEngine._cachedCompanionsByRuleset;
    RuleEngine._cachedMonstersByRuleset = Object.create(null);
    RuleEngine._cachedCompanionsByRuleset = Object.create(null);
    try {
      assert.strictEqual(RuleEngine._resolveMonsterByIdSync('mon-wolf', null, { ruleset: 'pf2' }), null);
      assert.strictEqual(Object.prototype.hasOwnProperty.call(RuleEngine._cachedMonstersByRuleset, 'pf2'), false);
      assert.strictEqual(Object.prototype.hasOwnProperty.call(RuleEngine._cachedMonstersByRuleset, 'dnd35'), false);
      assert.strictEqual(RuleEngine._getCompanionsDataSync({ ruleset: 'pf2' }), null);
      assert.strictEqual(Object.prototype.hasOwnProperty.call(RuleEngine._cachedCompanionsByRuleset, 'pf2'), false);
      assert.strictEqual(Object.prototype.hasOwnProperty.call(RuleEngine._cachedCompanionsByRuleset, 'dnd35'), false);
    } finally {
      RuleEngine._cachedMonstersByRuleset = prevMonCache;
      RuleEngine._cachedCompanionsByRuleset = prevCompCache;
    }

    let clsErr = null;
    try { RuleEngine._getClassDefsCache({ ruleset: 'pf2' }); } catch (e) { clsErr = e; }
    assert(clsErr && clsErr.code === 'UNSUPPORTED_RULESET', '_getClassDefsCache(pf2) must throw UNSUPPORTED_RULESET');

    const testSpell = { id: 'spl-haste', name: 'Haste', type: 'Spell', effects: [{ type: 'stat', targets: ['atk.all'], mode: 'flat', value: 1, btype: 'Haste' }] };
    const dnd35Char = { id: 'c1', name: 'Valeros', ruleset: 'dnd35', level: 5, abilities: { cha: 10 } };
    let outErr = null;
    try { RuleEngine.buildOutgoingBuffPayload(testSpell, dnd35Char, { ruleset: '5e', grantedHeal: 10, targetCharIds: ['c2'] }); } catch (e) { outErr = e; }
    assert(outErr && outErr.code === 'UNSUPPORTED_RULESET', 'buildOutgoingBuffPayload(ruleset:5e) must throw UNSUPPORTED_RULESET');

    let dmErr = null;
    try { RuleEngine.buildDmEffectPayload(testSpell, { ruleset: 'pf2', targetCharIds: ['c2'] }); } catch (e) { dmErr = e; }
    assert(dmErr && dmErr.code === 'UNSUPPORTED_RULESET', 'buildDmEffectPayload(ruleset:pf2) must throw UNSUPPORTED_RULESET');

    const validOffer = RuleEngine.buildOutgoingBuffPayload(testSpell, dnd35Char, { targetCharIds: ['c2'], campaignId: 'camp_1' });
    const pf1Unloaded = RuleEngine.sanitizeIncomingBuffOffer(Object.assign({}, validOffer, { ruleset: 'pf1' }), { campaignId: 'camp_1', myCharId: 'c2' });
    if (!RuleEngine.getRuleset('pf1')) {
      assert.strictEqual(pf1Unloaded.ok, false);
      assert.strictEqual(pf1Unloaded.reason, 'unsupported_ruleset');
    }

    const ruleSearch = require(path.join(ROOT, 'api', 'rule-search.js'));
    assert.strictEqual(ruleSearch.getRulesetSearchConfig('pf2'), null);
    assert.strictEqual(ruleSearch.isAllowedDetailUrl('https://www.d20pfsrd.com/3rd-party', 'Spell', 'pf1'), false);
    assert.strictEqual(ruleSearch.isAllowedDetailUrl('https://www.d20pfsrd.com/extras', 'Spell', 'pf1'), false);
  });

  // 5. Sync manifest & plugin registry check
  check('RulesetRegistry tracks loaded plugins', () => {
    for (const id of loadedIds) {
      assert.strictEqual(RulesetRegistry.getLoadedPlugin(id), RuleEngine.rulesets[id]);
    }
    assert.strictEqual(SrdCompendium.readDatabaseJsonSync('../package.json'), null);
  });

  return { passed, elapsedMs: Date.now() - startMs };
}

if (require.main === module) {
  (async () => {
    const syncRes = runRulesetContractTests();
    const asyncPassed = await runRulesetContractAsyncChecks();
    const total = syncRes.passed + asyncPassed;
    console.log(`✅ RulesetContract tests: ${total}/${total} PASSED (${syncRes.elapsedMs}ms + async)`);
  })().catch((err) => {
    console.error('❌ RulesetContract tests FAILED:', err && err.message ? err.message : err);
    process.exit(1);
  });
}

module.exports = { runRulesetContractTests, runRulesetContractAsyncChecks };
