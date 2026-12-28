#!/usr/bin/env node
'use strict';

/**
 * 0-Token AI V3 Contract Gate (`tools/test_ai_v3_contract.js`)
 * Verifies that the Rule Master AI schema (`rule_master_ai_schema.json`) and the Lego pattern
 * library (`database/lego_patterns.json`) are Pure Canonical V3 (schemaVersion: 3):
 *   1. Schema parses, every `$ref` resolves, no legacy `*V2` definitions remain.
 *   2. canonicalExamples + pattern templates: schemaVersion 3, 0 `modifiers` / `damageParts`, no V2 top-level
 *      `defenses` / `resources` arrays (`modes[]` is canonical, see ModeV3), and each validates against `RuleMasterEntryV3`.
 *   3. Every stat `targets[]` key is canonical in tools/verify_v3_corpus.js; replaceStat / bonus types / rule
 *      switch flags match rulesets/dnd35.js.
 *   4. Rule Crafter round-trip idempotence: E1 = exportEntry(fromCanonicalV3(x)), E2 = exportEntry(fromCanonicalV3(E1)),
 *      E1 deep-equals E2, and x.effects / x.choices / x.powers survive semantically inside E1.
 *   5. replaceStat, perCL and defense templates run through RuleEngine.deriveSheet with the expected deltas and 0 new NaN.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SCHEMA_PATH = path.join(ROOT, 'rule_master_ai_schema.json');
const LEGO_PATH = path.join(ROOT, 'database', 'lego_patterns.json');
const FIXTURES_DIR = path.join(__dirname, 'fixtures');

const REQUIRED_PATTERN_IDS = [
  'pat_breath_weapon_recharge', 'pat_scaling_natural_armor', 'pat_scaling_energy_resistance',
  'pat_reactive_save_counter_temp_hp', 'pat_synergy_mutator_unlock', 'pat_skill_replaces_ac',
  'pat_ability_score_substitution', 'pat_weapon_die_step_upgrade',
  'pat_choice_weapon_focus', 'pat_choice_energy_resistance', 'pat_clamped_per_cl_buff', 'pat_conditional_stance_rider_dice'
];
const BANNED_ANYWHERE = ['modifiers', 'damageParts'];
// `modes[]` is canonical V3 (ADR-056): selectable modes whose blocks live in `modes[].effects` (see ModeV3).
const BANNED_TOP_LEVEL = ['defenses', 'resources'];
const IGNORED_ROUNDTRIP_KEYS = new Set(['id', 'summary']);

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const deepEqual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------------------------------------------------------------------------------------------
// Minimal draft-07 validator covering the keywords the AI schema uses
// ($ref, type, const, enum, required, properties, items, minItems, minimum, maximum, allOf, anyOf, not, if/then/else)
// ---------------------------------------------------------------------------------------------
function makeValidator(schema) {
  const resolve = (ref) => {
    if (!ref.startsWith('#/')) throw new Error(`Unsupported $ref ${ref}`);
    return ref.slice(2).split('/').reduce((node, key) => (node ? node[key] : undefined), schema);
  };
  const typeOk = (t, v) => {
    if (t === 'null') return v === null;
    if (t === 'array') return Array.isArray(v);
    if (t === 'object') return isObj(v);
    if (t === 'number') return typeof v === 'number' && Number.isFinite(v);
    if (t === 'integer') return Number.isInteger(v);
    return typeof v === t;
  };
  function validate(node, v, at, errs) {
    if (!node || typeof node !== 'object') return errs;
    if (node.$ref) return validate(resolve(node.$ref), v, at, errs);
    if (node.type) {
      const types = Array.isArray(node.type) ? node.type : [node.type];
      if (!types.some((t) => typeOk(t, v))) { errs.push(`${at}: expected ${types.join('|')}`); return errs; }
    }
    if (Object.prototype.hasOwnProperty.call(node, 'const') && !deepEqual(node.const, v)) errs.push(`${at}: must equal ${JSON.stringify(node.const)}`);
    if (Array.isArray(node.enum) && !node.enum.some((e) => deepEqual(e, v))) errs.push(`${at}: ${JSON.stringify(v)} not in enum`);
    if (typeof v === 'number') {
      if (typeof node.minimum === 'number' && v < node.minimum) errs.push(`${at}: < minimum ${node.minimum}`);
      if (typeof node.maximum === 'number' && v > node.maximum) errs.push(`${at}: > maximum ${node.maximum}`);
    }
    if (isObj(v)) {
      (node.required || []).forEach((k) => { if (v[k] === undefined) errs.push(`${at}: missing required "${k}"`); });
      Object.entries(node.properties || {}).forEach(([k, sub]) => { if (v[k] !== undefined) validate(sub, v[k], `${at}.${k}`, errs); });
      if (node.additionalProperties === false) {
        Object.keys(v).forEach((k) => { if (!node.properties || !node.properties[k]) errs.push(`${at}: unexpected "${k}"`); });
      }
    }
    if (Array.isArray(v)) {
      if (typeof node.minItems === 'number' && v.length < node.minItems) errs.push(`${at}: fewer than ${node.minItems} items`);
      if (node.items) v.forEach((item, i) => validate(node.items, item, `${at}[${i}]`, errs));
    }
    (node.allOf || []).forEach((sub) => validate(sub, v, at, errs));
    if (Array.isArray(node.anyOf) && !node.anyOf.some((sub) => validate(sub, v, at, []).length === 0)) errs.push(`${at}: matches no anyOf branch`);
    if (node.not && validate(node.not, v, at, []).length === 0) errs.push(`${at}: matches a forbidden (not) shape`);
    if (node.if) {
      const branch = validate(node.if, v, at, []).length === 0 ? node.then : node.else;
      if (branch) validate(branch, v, at, errs);
    }
    return errs;
  }
  return (defName, value, label) => validate({ $ref: `#/definitions/${defName}` }, value, label, []);
}

function collectRefs(node, out = []) {
  if (Array.isArray(node)) node.forEach((n) => collectRefs(n, out));
  else if (isObj(node)) {
    Object.entries(node).forEach(([k, v]) => {
      if (k === '$ref' && typeof v === 'string') out.push(v);
      else collectRefs(v, out);
    });
  }
  return out;
}

function findKeysDeep(node, keys, at, out = []) {
  if (Array.isArray(node)) node.forEach((n, i) => findKeysDeep(n, keys, `${at}[${i}]`, out));
  else if (isObj(node)) {
    Object.entries(node).forEach(([k, v]) => {
      if (keys.includes(k)) out.push(`${at}.${k}`);
      findKeysDeep(v, keys, `${at}.${k}`, out);
    });
  }
  return out;
}

// Walks every effect block of an entry (top-level, nested when/table children, powers[].effects)
function walkBlocks(entry, visit) {
  const walk = (list, at) => (Array.isArray(list) ? list : []).forEach((b, i) => {
    const here = `${at}[${i}]`;
    if (!isObj(b)) return;
    visit(b, here);
    (b.branches || []).forEach((br, j) => walk(br.effects || br.kids, `${here}.branches[${j}].effects`));
    (b.rows || []).forEach((r, j) => walk(r.effects || r.kids, `${here}.rows[${j}].effects`));
  });
  walk(entry.effects, 'effects');
  (entry.powers || []).forEach((pw, i) => walk(pw.effects, `powers[${i}].effects`));
  (entry.modes || []).forEach((m, i) => { if (isObj(m)) walk(m.effects, `modes[${i}].effects`); });
}

// Every key the author wrote must survive (by value) in the Forge export; Forge may add UI defaults.
function semanticSubset(src, out, at, errs) {
  if (Array.isArray(src)) {
    if (!Array.isArray(out) || out.length !== src.length) { errs.push(`${at}: length ${Array.isArray(out) ? out.length : 'n/a'} != ${src.length}`); return errs; }
    src.forEach((s, i) => semanticSubset(s, out[i], `${at}[${i}]`, errs));
    return errs;
  }
  if (isObj(src)) {
    if (!isObj(out)) { errs.push(`${at}: object lost`); return errs; }
    Object.keys(src).forEach((k) => {
      if (IGNORED_ROUNDTRIP_KEYS.has(k)) return;
      semanticSubset(src[k], out[k], `${at}.${k}`, errs);
    });
    return errs;
  }
  if (!deepEqual(src, out)) errs.push(`${at}: ${JSON.stringify(src)} -> ${JSON.stringify(out)}`);
  return errs;
}

function countNaN(node, seen = new Set()) {
  if (typeof node === 'number') return Number.isNaN(node) ? 1 : 0;
  if (!node || typeof node !== 'object' || seen.has(node)) return 0;
  seen.add(node);
  let n = 0;
  for (const v of Object.values(node)) n += countNaN(v, seen);
  return n;
}

function runAiV3ContractTests() {
  const startMs = Date.now();
  let passed = 0;
  const failures = [];
  const check = (cond, msg) => { if (cond) passed++; else failures.push(msg); };

  // 1. Schema integrity -----------------------------------------------------------------------
  const schema = readJson(SCHEMA_PATH);
  const defs = schema.definitions || {};
  check(/V3/.test(schema.title || ''), 'schema title must declare V3');
  check(Object.keys(defs).every((k) => !/V2$/.test(k)), `legacy V2 definitions remain: ${Object.keys(defs).filter((k) => /V2$/.test(k)).join(', ')}`);
  check(Boolean(defs.RuleMasterEntryV3), 'RuleMasterEntryV3 definition missing');
  check(deepEqual(defs.RuleMasterEntryV3 && defs.RuleMasterEntryV3.properties.schemaVersion, { const: 3 }), 'RuleMasterEntryV3.schemaVersion must be { const: 3 }');
  const refs = collectRefs(schema);
  const brokenRefs = refs.filter((r) => !/^#\/definitions\/[A-Za-z0-9_]+$/.test(r) || !defs[r.split('/').pop()]);
  check(refs.length > 0 && brokenRefs.length === 0, `unresolved $ref: ${brokenRefs.join(', ')}`);
  const validate = makeValidator(schema);

  // 2. Corpus of AI-facing V3 entries ---------------------------------------------------------
  const lego = readJson(LEGO_PATH);
  check(lego.schemaVersion === 3, 'lego_patterns.json schemaVersion must be 3');
  check(lego.version === '3.0.0', 'lego_patterns.json version must be "3.0.0"');
  const patterns = Array.isArray(lego.patterns) ? lego.patterns : [];
  const patternIds = patterns.map((p) => p.patternId);
  check(patterns.length === REQUIRED_PATTERN_IDS.length, `expected ${REQUIRED_PATTERN_IDS.length} patterns, found ${patterns.length}`);
  check(REQUIRED_PATTERN_IDS.every((id) => patternIds.includes(id)), `missing patterns: ${REQUIRED_PATTERN_IDS.filter((id) => !patternIds.includes(id)).join(', ')}`);
  check(new Set(patternIds).size === patternIds.length, 'duplicate patternId');
  patterns.forEach((p) => check(Array.isArray(p.keywords) && p.keywords.length > 0 && isObj(p.template), `${p.patternId}: keywords[] + template required`));

  const examples = Array.isArray(schema.canonicalExamples) ? schema.canonicalExamples : [];
  check(examples.length === 7, `expected 7 canonicalExamples, found ${examples.length}`);
  const corpus = [
    ...examples.map((ex, i) => ({ label: `canonicalExamples[${i}] ${ex.title || ''}`.trim(), entry: ex.entry })),
    ...patterns.map((p) => ({ label: `lego:${p.patternId}`, entry: p.template }))
  ];

  const corpusApi = require('./verify_v3_corpus.js');
  const ruleset = require('../rulesets/dnd35.js');
  const swapTargets = new Set();
  ruleset.statSwapTargetGroups.forEach((g) => g[1].forEach((t) => swapTargets.add(t[0])));
  const swapSources = new Set(ruleset.statSwapSources.map((x) => x[0]));
  const swapOps = new Set(ruleset.statSwapOps.map((x) => x[0]));
  const swapScopes = new Set(ruleset.statSwapScopes.map((x) => x[0]));
  const bonusTypes = new Set(ruleset.bonusTypes.map((x) => x.id));
  const blockTypeEnum = new Set(defs.EffectBlockV3.properties.type.enum);
  const ruleSwitchFlags = new Set(ruleset.ruleSwitchFlags.map((x) => x[0]));

  const Forge = require('../forge_sandbox.js');
  check(blockTypeEnum.size === Object.keys(Forge.blockTypes).length && Object.keys(Forge.blockTypes).every((t) => blockTypeEnum.has(t)),
    'schema block type enum must equal ForgeSandbox.blockTypes');
  const forgeBlueprints = Forge.blueprints.map((b) => b.id).sort();
  check(deepEqual(defs.RuleMasterEntryV3.properties.blueprint.enum.slice().sort(), forgeBlueprints), 'schema blueprint enum must equal ForgeSandbox.blueprints');

  // 2b. Export field coverage: every key the Rule Crafter writes in exportPower / exportUse / exportBlock must be
  // documented in the schema, so new Crafter fields (dcFormula, gainedAt, ...) cannot drift past the AI contract.
  const forgeSrc = fs.readFileSync(path.join(ROOT, 'forge_sandbox.js'), 'utf8');
  const assignedKeys = (fnName) => {
    const start = forgeSrc.indexOf(`function ${fnName}(`);
    if (start < 0) return null;
    const end = forgeSrc.indexOf('\n  }\n', start);
    const body = forgeSrc.slice(start, end > start ? end : start + 4000);
    return [...new Set([...body.matchAll(/\bo\.([A-Za-z_][A-Za-z0-9_]*)\s*=(?!=)/g)].map((m) => m[1]))];
  };
  const blockDocKeys = new Set();
  Object.entries(defs).forEach(([name, def]) => {
    if (/BlockV3$/.test(name) || name === 'BranchV3' || name === 'TableRowV3') Object.keys(def.properties || {}).forEach((k) => blockDocKeys.add(k));
  });
  [
    ['exportPower', new Set(Object.keys(defs.PowerV3.properties || {})), 'PowerV3'],
    ['exportUse', new Set(Object.keys(defs.UsageV3.properties || {})), 'UsageV3'],
    ['exportBlock', blockDocKeys, '*BlockV3']
  ].forEach(([fn, documented, defName]) => {
    const keys = assignedKeys(fn);
    check(Array.isArray(keys) && keys.length > 0, `forge_sandbox.js: ${fn}() not found for the export coverage check`);
    const undocumented = (keys || []).filter((k) => !documented.has(k));
    check(undocumented.length === 0, `${fn}() writes keys missing from ${defName} in rule_master_ai_schema.json: ${undocumented.join(', ')}`);
  });

  corpus.forEach(({ label, entry }) => {
    check(isObj(entry), `${label}: entry must be an object`);
    if (!isObj(entry)) return;
    check(entry.schemaVersion === 3, `${label}: schemaVersion must be 3`);
    const banned = findKeysDeep(entry, BANNED_ANYWHERE, label);
    check(banned.length === 0, `${label}: legacy V2 keys ${banned.join(', ')}`);
    const bannedTop = BANNED_TOP_LEVEL.filter((k) => entry[k] !== undefined);
    check(bannedTop.length === 0, `${label}: legacy V2 top-level ${bannedTop.join(', ')}`);
    const errs = validate('RuleMasterEntryV3', entry, label);
    check(errs.length === 0, `${label}: schema violations\n    ${errs.join('\n    ')}`);

    // modes[]: unique ids, blocks only in effects[] (never blocks[]), closed combatScope vocabulary
    if (entry.modes !== undefined) {
      check(Array.isArray(entry.modes), `${label}: modes must be an array`);
      const modeIds = new Set();
      (Array.isArray(entry.modes) ? entry.modes : []).forEach((m, i) => {
        if (!isObj(m)) return;
        check(!modeIds.has(m.id), `${label} modes[${i}]: duplicate mode id "${m.id}"`);
        modeIds.add(m.id);
        check(m.blocks === undefined && m.modifiers === undefined, `${label} modes[${i}]: mode blocks live in effects[] only`);
      });
    }

    // 3. Target / ruleset vocabulary ----------------------------------------------------------
    walkBlocks(entry, (b, at) => {
      check(blockTypeEnum.has(b.type), `${label} ${at}: unknown block type "${b.type}"`);
      if (b.type === 'stat') {
        (b.targets || []).forEach((t) => {
          const c = corpusApi.canonicalizeTarget(t);
          check(c.ok && c.canonical === t && !c.aliased, `${label} ${at}: non-canonical target "${t}"${c.ok ? ` (use "${c.canonical}")` : ''}`);
        });
        if (b.btype !== undefined) check(bonusTypes.has(b.btype), `${label} ${at}: unknown btype "${b.btype}"`);
        if (b.mode === 'replaceStat') {
          check(swapTargets.has(b.swapTarget) && deepEqual(b.targets, [b.swapTarget]), `${label} ${at}: replaceStat swapTarget/targets mismatch`);
          check(swapOps.has(b.subOp), `${label} ${at}: unknown subOp "${b.subOp}"`);
          check(swapSources.has(b.fromStat) && swapSources.has(b.toStat), `${label} ${at}: unknown fromStat/toStat`);
          check(swapScopes.has(b.swapScope), `${label} ${at}: unknown swapScope "${b.swapScope}"`);
        }
      }
      if (b.type === 'effect' && b.effectKind === 'ruleSwitch') {
        check(ruleSwitchFlags.has(b.flag), `${label} ${at}: unknown rule switch flag "${b.flag}"`);
        if (b.flag === 'powerAttackPenaltyToAc' && b.params) {
          check(Number.isFinite(Number(b.params.minPowerAttack)) && Number(b.params.minPowerAttack) >= 1,
            `${label} ${at}: powerAttackPenaltyToAc params.minPowerAttack must be >= 1`);
          const allowedWhen = (ruleset.ruleSwitchParamsSchema?.powerAttackPenaltyToAc?.when?.enum) || ['charging'];
          if (b.params.when !== undefined) {
            check(allowedWhen.includes(String(b.params.when).toLowerCase().trim()),
              `${label} ${at}: powerAttackPenaltyToAc unknown params.when "${b.params.when}"`);
          }
        }
      }
    });

    // 4. Rule Crafter round-trip idempotence + semantic preservation --------------------------
    try {
      const e1 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(entry))));
      const e2 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(e1))));
      check(deepEqual(e1, e2), `${label}: round-trip not idempotent (E1 != E2)`);
      check(e1.id === entry.id && e1.blueprint === entry.blueprint && e1.schemaVersion === 3, `${label}: identity lost in round-trip`);
      ['effects', 'choices', 'powers', 'modes'].forEach((k) => {
        if (entry[k] === undefined) return;
        const errs2 = semanticSubset(entry[k], e1[k], `${label}.${k}`, []);
        check(errs2.length === 0, `${label}: ${k} not preserved by Rule Crafter round-trip\n    ${errs2.slice(0, 8).join('\n    ')}`);
      });
    } catch (err) {
      check(false, `${label}: round-trip threw ${err && err.message}`);
    }
  });

  // 4a. modes[] round trip over the whole database: every mode keeps its id and `activation`, Off and weapon-grip modes
  //     come back untouched, and a second pass changes nothing (opening an SRD record in the Crafter must not lose data).
  {
    const dbDir = path.join(ROOT, 'database');
    let modeEntries = 0;
    fs.readdirSync(dbDir).filter((f) => f.endsWith('.json')).forEach((f) => {
      let raw; try { raw = readJson(path.join(dbDir, f)); } catch (_) { return; }
      (Array.isArray(raw) ? raw : (raw.entries || [])).forEach((rec) => {
        if (!isObj(rec) || !Array.isArray(rec.modes) || rec.modes.length === 0) return;
        modeEntries++;
        try {
          const e1 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(rec))));
          const e2 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(e1))));
          const out = e1.modes || [];
          check(out.length === rec.modes.length, `${f} ${rec.id}: modes[] length changed in the Rule Crafter round trip (${rec.modes.length} -> ${out.length})`);
          check(deepEqual(e1.modes, e2.modes), `${f} ${rec.id}: modes[] round trip not idempotent`);
          rec.modes.forEach((m) => {
            const o = out.find((x) => x.id === m.id);
            check(!!o, `${f} ${rec.id}: mode "${m.id}" lost in the Rule Crafter round trip`);
            if (!o) return;
            check(deepEqual(m.activation, o.activation), `${f} ${rec.id} ${m.id}: mode.activation changed in the round trip`);
            if (m.effects === undefined || (m.effects || []).length === 0) check(deepEqual(m, o), `${f} ${rec.id} ${m.id}: Off / weapon-grip mode not written back untouched`);
          });
        } catch (err) {
          check(false, `${f} ${rec.id}: modes round trip threw ${err && err.message}`);
        }
      });
    });
    check(modeEntries >= 130, `expected >= 130 OGL database entries with modes[], found ${modeEntries}`);
  }

  // 5. RuleEngine.deriveSheet smoke on replaceStat / perCL / defense templates ----------------
  const RuleEngine = require('../rule_engine.js');
  require('../char_store.js');

  // 4a-2. SRD formula import: base + capped scaling (Shield of Faith, Barkskin) is not representable as perCL
  // (perCL `min` is a floor, not an additive base), so the Crafter must keep the exact formula.
  {
    const cases = [
      ['2 + min(3, floor(@cl / 6))', [[1, 2], [5, 2], [6, 3], [12, 4], [18, 5], [30, 5]]],
      ['2 + min(3, max(0, floor((@cl - 3) / 3)))', [[1, 2], [3, 2], [6, 3], [9, 4], [12, 5], [30, 5]]]
    ];
    cases.forEach(([formula, expected]) => {
      const blocks = Forge.statBlocksFromSrd([{ target: 'ac.deflection', type: 'deflection', formula, value: 0 }]);
      const e = Forge.exportEntry(Forge.fromCanonicalV3({ id: 'probe-srd-formula', blueprint: 'spell', schemaVersion: 3, name: 'Probe', effects: blocks }));
      const out = (e.effects || [])[0] || {};
      check(out.mode === 'formula' && out.formula === formula, `SRD formula import "${formula}" must stay a formula block (got mode ${out.mode}, formula "${out.formula}")`);
      expected.forEach(([cl, want]) => {
        const got = Number(RuleEngine.evaluateFormula(out.formula, { cl, casterLevel: cl }));
        check(got === want, `SRD formula "${formula}" at CL ${cl}: expected ${want}, got ${got}`);
      });
    });
  }

  // 4b. Every power dcFormula must evaluate to a real Save DC on a live character (fixture 02, level 9).
  const dcProbeChar = readJson(path.join(FIXTURES_DIR, '02_cleric_radiant_lvl9.json'));
  RuleEngine.recalculateCharacter(dcProbeChar, []);
  corpus.forEach(({ label, entry }) => {
    (isObj(entry) && Array.isArray(entry.powers) ? entry.powers : []).forEach((pw, i) => {
      if (pw.dcFormula === undefined) return;
      const res = RuleEngine.evaluateAbilitySaveDc({ dcFormula: pw.dcFormula, spellLevel: pw.spellLevel }, dcProbeChar);
      check(Boolean(res) && Number.isFinite(res.dc) && res.dc >= 10,
        `${label} powers[${i}].dcFormula "${pw.dcFormula}" does not evaluate to a Save DC (got ${res ? res.dc : 'null'})`);
    });
  });
  // 4c. Closed condition vocabulary: every `when` / `while` branch in the AI-facing corpus (schema examples + patterns)
  // must be understood by the engine (declared `situational` / `activation` kinds are fine; unknown text is not).
  const condWalk = (node, label, path) => {
    if (Array.isArray(node)) { node.forEach((x, i) => condWalk(x, label, `${path}[${i}]`)); return; }
    if (!isObj(node)) return;
    if (node.type === 'when' || node.type === 'while') {
      const flat = !Array.isArray(node.branches);
      const items = flat
        ? [[node.condKind, node.condition !== undefined ? node.condition : (node.when !== undefined ? node.when : (node.while !== undefined ? node.while : node.condText)), true]]
        : node.branches.map((b) => [b.condKind || 'toggle', b.condText !== undefined ? b.condText : b.condition, false]);
      items.forEach(([k, t, isFlat]) => {
        if (k === 'note' || k === 'else' || (t && typeof t === 'object') || t === undefined) return;
        const r = RuleEngine.resolveV3WhenCondition(k || 'toggle', t, 'when', {}, {}, {}, { useNamedKind: !isFlat, strict: true });
        check(r !== 'unrecognized', `${label} ${path}: condition "${k}|${t}" is outside the closed condition vocabulary`);
      });
    }
    Object.keys(node).forEach((key) => condWalk(node[key], label, `${path}.${key}`));
  };
  corpus.forEach(({ label, entry }) => condWalk(entry, label, ''));
  patterns.forEach((p) => condWalk(p.template, `pattern ${p.patternId}`, ''));

  // Probes get a unique id + name so the engine cannot resolve them to an SRD/seed entry (by id or by name)
  // and must evaluate the template's own effects[] blocks.
  const tpl = (id) => Object.assign(JSON.parse(JSON.stringify((patterns.find((p) => p.patternId === id) || {}).template || {})),
    { id: `ai-contract-probe-${id}`, name: `AI Contract Probe ${id}` });
  const fixture = (file) => readJson(path.join(FIXTURES_DIR, file));
  const derive = (ch) => RuleEngine.deriveSheet(ch, []);
  const asFeat = (t) => Object.assign({ type: 'Feat', active: true }, t);
  const asBuff = (t) => Object.assign({ active: true, durationCategory: 'minute' }, t);
  const deriveCase = (name, file, mutate, assertFn, prep = () => {}) => {
    try {
      const base = fixture(file);
      prep(base);
      const before = derive(base);
      const withTpl = fixture(file);
      prep(withTpl);
      mutate(withTpl);
      const after = derive(withTpl);
      const nanBefore = countNaN(before), nanAfter = countNaN(after);
      check(nanAfter === 0 || nanAfter <= nanBefore, `deriveSheet ${name}: template introduced NaN (${nanBefore} -> ${nanAfter})`);
      const msg = assertFn(before, after);
      check(!msg, `deriveSheet ${name}: ${msg}`);
    } catch (err) {
      check(false, `deriveSheet ${name}: threw ${err && err.message}`);
    }
  };

  // replaceStat: Con 14 (+2) replaces Wis 12 (+1) on Will saves -> +1 Will
  deriveCase('replaceStat (pat_ability_score_substitution)', '01_fighter_lvl1.json',
    (ch) => { ch.feats.push(asFeat(tpl('pat_ability_score_substitution'))); },
    (b, a) => (a.saves.will === b.saves.will + 1 ? null : `Will ${b.saves.will} -> ${a.saves.will}, expected +1`));

  // perCL: Divine Favor = +1 luck per 3 caster levels (min +1, max +3) on attack and weapon damage
  const atkOf = (r) => Number(r.combat.weapons[0].evaluated.netAttackBonus);
  const dmgOf = (r) => Number(r.combat.weapons[0].evaluated.netFlatDamage);
  [[1, 1], [3, 1], [6, 2], [9, 3], [18, 3]].forEach(([cl, want]) => {
    deriveCase(`perCL CL ${cl} (pat_clamped_per_cl_buff)`, '02_cleric_radiant_lvl9.json',
      (ch) => { ch.buffs.push(asBuff(Object.assign(tpl('pat_clamped_per_cl_buff'), { casterLevel: cl }))); },
      (b, a) => (atkOf(a) === atkOf(b) + want && dmgOf(a) === dmgOf(b) + want
        ? null : `attack ${atkOf(b)} -> ${atkOf(a)}, damage ${dmgOf(b)} -> ${dmgOf(a)}, expected +${want}/+${want}`),
      (ch) => { ch.buffs = (ch.buffs || []).filter((x) => x.id !== 'spl-divine-favor'); });
  });

  // defense: tiered Energy Resistance at character level 9 -> Acid 20 (@level >= 7 branch)
  deriveCase('defense (pat_scaling_energy_resistance)', '02_cleric_radiant_lvl9.json',
    (ch) => { ch.feats.push(asFeat(tpl('pat_scaling_energy_resistance'))); },
    (b, a) => {
      const res = a.defenses && a.defenses.resistances ? a.defenses.resistances : {};
      const acid = Number(res.acid && typeof res.acid === 'object' ? res.acid.value : res.acid);
      return acid === 20 ? null : `expected acid resistance 20, got ${JSON.stringify(res)}`;
    });

  // 6. Sprint D2 — Hybrid Layer 1 (parseRuleTextToV3 + v3_claims), Layer 2 (sanitizeV3Entry),
  //    RuleMaster 9-Category V3 Prompts & Rule Crafter Quick Guide Recipes ---------------------
  {
    const { extractClaims } = require('./lib/v3_claims.js');
    const cAcSave = extractClaims('Grants a +2 deflection bonus to Armor Class and a +2 resistance bonus on all saving throws.');
    check(cAcSave.length === 2 && cAcSave.some((c) => c.family === 'ac' && c.value === 2) && cAcSave.some((c) => c.family === 'save' && c.value === 2),
      `v3_claims compound AC+Save regression: got ${JSON.stringify(cAcSave)}`);
    const cDr = extractClaims('Darkvision out to 60 feet and damage reduction 10/cold iron.');
    check(cDr.some((c) => c.family === 'dr' && c.target === 'cold iron' && c.value === 10),
      `v3_claims multi-word DR regression: got ${JSON.stringify(cDr)}`);
    const cDwarf = extractClaims('+2 racial bonus on saving throws against poison and +2 racial bonus on saving throws against spells.');
    check(cDwarf.length === 2 && cDwarf[0].qualifier.includes('poison') && cDwarf[1].qualifier.includes('spells'),
      `v3_claims dual conditional save regression: got ${JSON.stringify(cDwarf)}`);

    const scribeCases = [
      ['Alertness: You get a +2 bonus on all Listen checks and Spot checks.', 'feat'],
      ['Dwarven Resilience: +2 racial bonus on saving throws against poison and +2 racial bonus on saving throws against spells.', 'feat'],
      ['Cloak of Ward: Grants a +2 deflection bonus to Armor Class and a +2 resistance bonus on all saving throws.', 'wondrous'],
      ['Fiendish Hide: Darkvision out to 60 feet, damage reduction 10/cold iron, spell resistance 18, and resistance to fire 10.', 'feat'],
      ['Fey Blood: 3/day—scorching ray. Immunity to sleep effects and paralysis.', 'race'],
      ['Dragon Breath: 6d8 Fire, 30 ft. cone, Save: Reflex half, DC: 10 + 1/2 lvl + Con, Recharge 1d4 rounds, Standard Action', 'feat'],
      ['Shield of Faith: This spell grants the subject a +2 deflection bonus to AC, with an additional +1 to the bonus for every six caster levels you have (maximum +5 deflection bonus at 18th level).', 'spell'],
      ['Zen Archery: You can use your Wisdom modifier instead of your Dexterity modifier on ranged attack rolls.', 'feat'],
      ['Weapon Focus: Choose one type of weapon. You gain a +1 bonus on all attack rolls you make using the selected weapon.', 'feat'],
      ['Divine Favor: +1 luck bonus on attack and weapon damage rolls for every three caster levels you have (at least +1, maximum +3).', 'spell'],
      ['Empower Spell: All variable, numeric effects of an empowered spell are increased by one-half. An empowered spell uses up a spell slot two levels higher than the spell’s actual level.', 'feat'],
      ['Holy Surge: Deals an extra 2d6 points of holy damage against creatures of evil alignment.', 'feat']
    ];
    scribeCases.forEach(([rawTxt, bp], idx) => {
      const v3 = RuleEngine.parseRuleTextToV3(rawTxt, { blueprint: bp });
      const lbl = `scribe[${idx}]`;
      check(isObj(v3) && v3.schemaVersion === 3 && v3.blueprint === bp, `${lbl}: invalid V3 header`);
      check(findKeysDeep(v3, BANNED_ANYWHERE, lbl).length === 0, `${lbl}: emitted banned V2 keys`);
      const vErrs = validate('RuleMasterEntryV3', v3, lbl);
      check(vErrs.length === 0, `${lbl}: schema error ${vErrs.join('; ')}`);
      condWalk(v3, lbl, '');
      const e1 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(v3))));
      const e2 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(e1))));
      check(deepEqual(e1, e2), `${lbl}: Scribe -> Rule Crafter round-trip not idempotent`);
    });

    // Dirty AI response sanitizer checks (leaked V2 modifiers/damageParts, legacy scope, unknown when condition, Domain ladder)
    const dirtyRes = RuleEngine.sanitizeV3Entry({
      schemaVersion: 2,
      name: 'Dirty Probe Feat',
      type: 'Feat',
      modifiers: [{ target: 'ability.str', value: 2, type: 'Enhancement' }, { target: 'skill.move_silently', value: 4, type: 'Competence', condition: 'in shadowy illumination' }],
      damageParts: [{ dice: '1d6', bonus: 0, type: 'Fire' }],
      effects: [
        { type: 'stat', mode: 'replaceStat', swapTarget: 'atk.melee.abilityMod', targets: ['atk.melee.abilityMod'], subOp: 'max', fromStat: 'str', toStat: 'wis', scope: 'simple_or_natural' },
        { type: 'when', flow: 'while', branches: [{ condKind: 'state', condText: 'under a blood moon', effects: [{ type: 'stat', targets: ['save.will'], mode: 'flat', value: 2, btype: 'Morale' }] }] }
      ]
    }, { returnWarnings: true });
    const sanitized = dirtyRes.entry;
    check(sanitized.schemaVersion === 3 && sanitized.modifiers === undefined && sanitized.damageParts === undefined, 'sanitizeV3Entry must strip legacy V2 arrays');
    check(validate('RuleMasterEntryV3', sanitized, 'dirtyProbe').length === 0, 'sanitizeV3Entry output must validate against RuleMasterEntryV3');
    condWalk(sanitized, 'dirtyProbe', '');
    const swapBlk = sanitized.effects.find((b) => b.mode === 'replaceStat');
    check(Boolean(swapBlk) && swapBlk.swapScope === 'simple_or_natural' && swapBlk.scope === undefined, 'sanitizeV3Entry must migrate replaceStat scope -> swapScope');
    check(dirtyRes.warnings.length >= 2, 'sanitizeV3Entry must record conversion warnings');

    const dirtyDom = RuleEngine.sanitizeV3Entry({
      schemaVersion: 2,
      name: 'Planning',
      type: 'Domain',
      grantedPower: 'Gain Extend Spell as a bonus feat.',
      spells: [{ level: 1, name: 'Deathwatch' }, { level: 9, name: 'Time Stop' }]
    });
    check(dirtyDom.blueprint === 'domain' && Array.isArray(dirtyDom.grants && dirtyDom.grants.spellLadder) && dirtyDom.grants.spellLadder.length === 2,
      'sanitizeV3Entry must build Domain grants.spellLadder');

    // Quick Guide recipes in ForgeSandbox
    const guideRecipes = Array.isArray(Forge.guideRecipes) ? Forge.guideRecipes : [];
    check(guideRecipes.length === 7, `expected 7 Rule Crafter Quick Guide recipes, found ${guideRecipes.length}`);
    guideRecipes.forEach((g, idx) => {
      const lbl = `guideRecipe[${idx}] ${g.title || ''}`;
      check(validate('RuleMasterEntryV3', g.entry, lbl).length === 0, `${lbl}: schema violation`);
      condWalk(g.entry, lbl, '');
      const e1 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(g.entry))));
      const e2 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(e1))));
      check(deepEqual(e1, e2), `${lbl}: round-trip not idempotent`);
    });

    // RuleMaster 9-category prompts must be 100% Pure Canonical V3 (zero schemaVersion: 2)
    const vm = require('vm');
    if (typeof RuleEngine.registerRuleset === 'function') {
      RuleEngine.registerRuleset(ruleset);
    }
    const rmCtx = { window: {}, globalThis: {}, URLSearchParams, console, RuleEngine, localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} }, document: { readyState: 'loading', getElementById: () => null, querySelectorAll: () => [], addEventListener: () => {} } };
    rmCtx.window = rmCtx; rmCtx.self = rmCtx;
    vm.createContext(rmCtx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'rule_master.js'), 'utf8'), rmCtx);
    ['Deity', 'Domain', 'Spell', 'Feat', 'Homebrew', 'Weapon', 'Armor', 'Wondrous Item', 'Race', 'Maneuver', 'Condition', 'Class'].forEach((cat) => {
      const p = rmCtx.RuleMaster.buildTargetedAiPrompt('Probe Query', cat);
      check(/"schemaVersion":\s*3/.test(p) && !/"schemaVersion":\s*2/.test(p), `RuleMaster.buildTargetedAiPrompt("${cat}") must request schemaVersion: 3 only`);
      check(!p.includes('PURE CANONICAL V3 MECHANICS CONTRACT') && !p.includes('D&D 3.5E RAW + SPLATBOOK'),
        `RuleMaster.buildTargetedAiPrompt("${cat}") must not duplicate systemInstruction contract/guardrail`);
      check(p.length < 3500, `RuleMaster.buildTargetedAiPrompt("${cat}") must stay compact (<3500 chars, got ${p.length})`);
    });
    const sysInstr = rmCtx.RuleMaster.getV3SystemInstruction();
    check(sysInstr.includes('PURE CANONICAL V3 MECHANICS CONTRACT') && sysInstr.includes('D&D 3.5E RAW + SPLATBOOK') && sysInstr.includes('"one_handed_or_light"') && sysInstr.includes('"op": "add"'),
      'getV3SystemInstruction() must include DND35_RAW_GUARDRAIL, V3_MECHANICS_CONTRACT, one_handed_or_light, and additive SR op:"add"');
    const ghostSpellPrompt = rmCtx.RuleMaster.buildTargetedAiPrompt('Ghost Touch Armor', 'Spell');
    check(ghostSpellPrompt.includes('"classLevels"') && ghostSpellPrompt.includes('"spellSlot"') && !/"spellStats"\s*:/.test(ghostSpellPrompt),
      'Spell prompt must use Pure Canonical V3 spell.classLevels + spellSlot (never legacy spellStats)');
    check(rmCtx.RuleMaster.V3_MECHANICS_CONTRACT.includes('"slotAdj"') && !rmCtx.RuleMaster.V3_MECHANICS_CONTRACT.includes('"maxSpellLvl"')
      && rmCtx.RuleMaster.V3_MECHANICS_CONTRACT.includes('"allies"|"target"|"area"') && !rmCtx.RuleMaster.V3_MECHANICS_CONTRACT.includes('"ally"|"enemy"'),
      'V3_MECHANICS_CONTRACT must use canonical slotAdj and allies|target|area recipients');
    check(typeof rmCtx.RuleMaster.resolveLocalZeroTokenQueryAsync === 'function',
      'RuleMaster.resolveLocalZeroTokenQueryAsync must be defined');
    // PF1-3 Rule Master Prompt Isolation Gate: 0 "3.5" / "d20srd" in PF1 prompts, 8 OGL books, fail-loud PF2e
    {
      if (!RuleEngine.getRuleset('pf1') && typeof RuleEngine.registerRuleset === 'function') {
        RuleEngine.registerRuleset(require(path.join(ROOT, 'rulesets', 'pf1.js')));
      }
      const rmPf1Sys = rmCtx.RuleMaster.getV3SystemInstruction('pf1');
      check(
        rmPf1Sys && /PF1e/.test(rmPf1Sys) && /CMB/.test(rmPf1Sys) && !/3\.5/.test(rmPf1Sys) && !/d20srd/i.test(rmPf1Sys)
        && ['UM', 'UC', 'ACG', 'PU', 'OA'].every(code => rmPf1Sys.includes(code)),
        `PF1 RuleMaster systemInstruction leaked foreign edition strings or omitted 8-book OGL list`
      );
      const pf1Books = rmCtx.RuleMaster.getSourcebooksForRuleset('pf1');
      const d35Books = rmCtx.RuleMaster.getSourcebooksForRuleset('dnd35');
      const pf2Books = rmCtx.RuleMaster.getSourcebooksForRuleset('pf2');
      check(
        pf1Books.length === 8 && pf1Books.some(b => b.code === 'OA') && !pf1Books.some(b => b.code === 'DMG2' || b.code === 'ToB')
        && d35Books.some(b => b.code === 'DMG2') && pf2Books.length === 0,
        'RuleMaster.getSourcebooksForRuleset must isolate PF1e 8-book catalog from D&D 3.5e splatbooks and return [] for pf2'
      );
      let pf2SysErr = null;
      try { rmCtx.RuleMaster.getV3SystemInstruction('pf2'); } catch (e) { pf2SysErr = e; }
      let pf2PromptErr = null;
      try { rmCtx.RuleMaster.buildTargetedAiPrompt('Strike', 'Feat', 'pf2'); } catch (e) { pf2PromptErr = e; }
      check(
        Boolean(pf2SysErr && pf2SysErr.code === 'UNSUPPORTED_RULESET' && pf2PromptErr && pf2PromptErr.code === 'UNSUPPORTED_RULESET'),
        'RuleMaster must fail loud with UNSUPPORTED_RULESET on pf2 (no silent downgrade to 3.5e)'
      );
      let bpLeaks = [];
      for (const bp of ['feat', 'spell', 'class', 'domain', 'wondrous', 'weapon', 'armor', 'item_mod', 'race', 'monster', 'deity', 'buff']) {
        const p = rmCtx.RuleMaster.getSystemInstructionForBlueprint(bp, 'pf1');
        if (/3\.5/.test(p) || /d20srd/i.test(p)) bpLeaks.push(bp);
      }
      check(bpLeaks.length === 0, `PF1 blueprint prompts leaked 3.5/d20srd: ${bpLeaks.join(', ')}`);
      let tgtLeaks = [];
      const pf1LeakRe = /\b(?:PHB|PHB2|DMG|DMG2|Complete\s+(?:Warrior|Arcane|Divine|Adventurer|Mage|Psionic|Champion|Scoundrel|Series)|Tome of Battle|Unearthed Arcana|Spell Compendium|Magic Item Compendium|Monster Manual|d20srd|3\.5e?)\b/i;
      for (const [q, cat] of [['Asmodeus', 'Deity'], ['Travel', 'Domain'], ['Fireball', 'Spell'], ['Power Attack', 'Feat'], ['Longsword', 'Weapon'], ['Chain Shirt', 'Armor'], ['Keen', 'Item Modifier'], ['Elf', 'Race'], ['Shaken', 'Condition'], ['Fighter', 'Class'], ['Goblin', 'Monster']]) {
        const p = rmCtx.RuleMaster.buildTargetedAiPrompt(q, cat, 'pf1');
        if (pf1LeakRe.test(p)) tgtLeaks.push(cat);
      }
      check(tgtLeaks.length === 0, `PF1 targeted prompts leaked 3.5e/WotC terms: ${tgtLeaks.join(', ')}`);
      let maneuverRejected = false;
      try {
        rmCtx.RuleMaster.buildTargetedAiPrompt('Wolf Fang Strike', 'Maneuver', 'pf1');
      } catch (_e) {
        maneuverRejected = true;
      }
      check(maneuverRejected, 'PF1 buildTargetedAiPrompt must reject 3.5e-only Maneuver category');

      // Carbon P1-1 / P2-1 / P3-1 / P3-2 regressions
      const prevChar = rmCtx.character;
      const prevComp = rmCtx.SrdCompendium;
      rmCtx.character = { ruleset: 'pf2', name: 'Ezren' };
      let impSysErr = null;
      let impPromptErr = null;
      try { rmCtx.RuleMaster.getV3SystemInstruction(); } catch (e) { impSysErr = e; }
      try { rmCtx.RuleMaster.buildTargetedAiPrompt('Strike', 'Feat'); } catch (e) { impPromptErr = e; }
      const impPf2Books = rmCtx.RuleMaster.splatbooks;
      check(
        Boolean(impSysErr && impSysErr.code === 'UNSUPPORTED_RULESET'
          && impPromptErr && impPromptErr.code === 'UNSUPPORTED_RULESET'
          && Array.isArray(impPf2Books) && impPf2Books.length === 0),
        'P1-1: Implicit window.character={ruleset:"pf2"} must throw UNSUPPORTED_RULESET on AI prompts and return [] splatbooks'
      );

      // P2-1: cross-ruleset micro-instruction separation
      const pf1SpellBp = rmCtx.RuleMaster.getSystemInstructionForBlueprint('spell', 'pf1');
      const d35FeatBp = rmCtx.RuleMaster.getSystemInstructionForBlueprint('feat', 'dnd35');
      const pf1RaceBp = rmCtx.RuleMaster.getSystemInstructionForBlueprint('race', 'pf1');
      check(
        !/maneuver|psionic|vestige|soulmeld|utterance|mystery/i.test(pf1SpellBp)
        && !/poolPick/.test(d35FeatBp)
        && !/levelAdjustment/.test(pf1RaceBp),
        'P2-1: blueprint micro-instructions must not leak 3.5e spell subsystems / levelAdjustment into PF1 or poolPick into 3.5e'
      );

      // P3-2: PF1 & PF2 standardizeName must not suffix " Variant" onto shared classes like Swashbuckler
      rmCtx.character = { ruleset: 'pf1', name: 'Jirelle' };
      const stdSwash = rmCtx.RuleMaster.standardizeName('swashbuckler - inspired blade', 'Class');
      rmCtx.character = { ruleset: 'pf2', name: 'Jirelle' };
      const stdSwashPf2 = rmCtx.RuleMaster.standardizeName('swashbuckler - inspired blade', 'Class');
      check(
        !/Variant/i.test(stdSwash) && !/Variant/i.test(stdSwashPf2),
        `P3-2: PF1/PF2 standardizeName must not suffix " Variant", got pf1="${stdSwash}" pf2="${stdSwashPf2}"`
      );

      // NEW-P2-2: Psionic Power must be rejected in PF1 & Monster prompt must omit levelAdjustment completely
      let psionicPowerRejected = false;
      try {
        rmCtx.RuleMaster.buildTargetedAiPrompt('Mind Thrust', 'Psionic Power', 'pf1');
      } catch (_e) {
        psionicPowerRejected = true;
      }
      const pf1MonsterPrompt = rmCtx.RuleMaster.buildTargetedAiPrompt('Goblin', 'Monster', 'pf1');
      check(
        psionicPowerRejected && !/levelAdjustment/i.test(pf1MonsterPrompt),
        'NEW-P2-2: PF1 must reject "Psionic Power" and omit levelAdjustment from Monster prompt prose & schema'
      );

      // P3-1: DND35_RAW_GUARDRAIL must stay D&D 3.5e even if SrdCompendium reports pf1
      rmCtx.character = null;
      rmCtx.SrdCompendium = { getActiveRuleset: () => 'pf1' };
      check(
        /D&D 3\.5E RAW/i.test(rmCtx.RuleMaster.DND35_RAW_GUARDRAIL),
        'P3-1: RuleMaster.DND35_RAW_GUARDRAIL must remain D&D 3.5e even when SrdCompendium active ruleset is pf1'
      );
      rmCtx.character = prevChar;
      rmCtx.SrdCompendium = prevComp;
    }

    // Faz 4 0-Token scribeRuleText regression tests (AC 2-char, formula offset floor, descriptor dmgType, spellPen, ability swap, race, domain ladder, command-word item power)
    {
      const halo = RuleEngine.scribeRuleText(
        'HALO OF SAND Abjuration [Earth]\nLevel: Druid 2\nCasting Time: 1 standard action\nRange: Personal\nDuration: 10 min./level Halo of sand grants a +1 deflection bonus to AC. This deflection bonus increases by 1 for every three caster levels above 3rd, to a maximum of +4 at caster level 12th.',
        { blueprint: 'spell', name: 'Halo of Sand' }
      );
      check(halo && halo.coverage === 'full' && halo.entry?.effects?.some(b => b.type === 'stat' && b.mode === 'formula' && b.formula.includes('max(0,') && (b.targets || []).includes('ac.deflection')),
        'scribeRuleText must handle 2-char "to AC." and safe two-sentence Halo of Sand formula scaling');

      const trueCast = RuleEngine.scribeRuleText(
        'TRUE CASTING\nYour next single spell gains a +10 insight bonus on any caster level check made to overcome spell resistance.',
        { blueprint: 'spell', name: 'True Casting' }
      );
      check(trueCast && trueCast.entry?.effects?.some(b => b.type === 'stat' && b.value === 10 && (b.targets || []).includes('caster.spellPenetration')),
        'scribeRuleText must map "caster level check made to overcome spell resistance" to caster.spellPenetration');

      const wof = RuleEngine.scribeRuleText(
        'WINGS OF FLURRY Evocation [Force]\nDeals 1d6 points of damage per caster level to all foes.',
        { blueprint: 'spell', name: 'Wings of Flurry' }
      );
      check(wof && wof.entry?.effects?.some(b => b.type === 'roll' && b.dmgType === 'Force'),
        'scribeRuleText must inherit [Force] descriptor onto untyped scaling damage rolls');

      const shiv = RuleEngine.scribeRuleText(
        'Shivering Touch\nThe target takes 3d6 points of Dexterity damage. Creatures with the cold subtype are immune to the effects of shivering touch.',
        { blueprint: 'spell', name: 'Shivering Touch' }
      );
      check(shiv && shiv.entry?.effects?.some(b => b.type === 'roll' && b.count === 3 && b.die === 'd6')
        && !shiv.entry?.effects?.some(b => b.type === 'defense' && b.mode === 'Immunity'),
        'scribeRuleText must parse Dexterity damage roll and not emit false Immunity on creature-subtype exemption');

      const ivory = RuleEngine.scribeRuleText(
        'Ivory Flesh\nThe subject gains a +5 circumstance bonus on Hide checks in heavy snow or ice areas. In any nonwhite-hued area (including ebony ice), ivory flesh instead incurs a -5 penalty on Hide checks.',
        { blueprint: 'spell', name: 'Ivory Flesh' }
      );
      check(ivory && ivory.entry?.effects?.filter(b => b.type === 'when').length === 2,
        'scribeRuleText must preserve distinct environmental Hide conditionals (+5 snow/ice and -5 nonwhite)');

      const wDom = RuleEngine.scribeRuleText(
        'WINTER DOMAIN\nDeities: Auril.\nGranted Power: During the winter season, you gain a +2 sacred bonus on all Wisdom-based skill checks.\nWinter Domain Spells\n1 Snowsight*: Normal.\n2 Snow Walk*: Speed.\n3 Winter\'s Embrace*: Cold.\n4 Ice Storm: Hail.\n5 Blizzard*: Wind.\n6 Death Hail*: Hail.\n7 Control Weather: Weather.\n8 Summon Giants (Frost Giants Only)*: Giants.\n9 FimbulwinterX*: Winter.',
        { blueprint: 'domain', name: 'Winter Domain' }
      );
      check(wDom && Array.isArray(wDom.entry?.grants?.spellLadder) && wDom.entry.grants.spellLadder.length === 9
        && wDom.entry.grants.spellLadder.some(r => r.level === 8 && r.spell.includes('Summon Giants')),
        'scribeRuleText must extract 9-rung Domain spellLadder including parenthetical names');
    }

    // 0-Token DMG Scroll / Wand / Potion synthesizer contract + ForgeSandbox idempotence
    const mockSpells = {
      'spl-fireball': {
        schemaVersion: 3, id: 'spl-fireball', blueprint: 'spell', name: 'Fireball', type: 'Spell',
        source: 'PHB p.231', shortDescription: '1d6 damage per level, 20-ft. radius.',
        spell: { school: 'Evocation', classLevels: [{ class: 'Sorcerer', level: 3 }, { class: 'Wizard', level: 3 }] }
      },
      'spl-cure-light-wounds': {
        schemaVersion: 3, id: 'spl-cure-light-wounds', blueprint: 'spell', name: 'Cure Light Wounds', type: 'Spell',
        source: 'PHB p.215', shortDescription: 'Cures 1d8 damage +1/level (max +5).',
        spell: { school: 'Conjuration', classLevels: [{ class: 'Cleric', level: 1 }, { class: 'Paladin', level: 1 }] }
      }
    };
    rmCtx.SrdCompendium = {
      _ready: true,
      getById: (id) => mockSpells[id] || null,
      getByName: (nm) => Object.values(mockSpells).find((s) => s.name.toLowerCase() === String(nm || '').toLowerCase()) || null,
      search: () => []
    };
    const scrollRes = rmCtx.RuleMaster.resolveLocalZeroTokenQuery('scroll of fireball');
    check(Array.isArray(scrollRes) && scrollRes.length === 1, 'resolveLocalZeroTokenQuery("scroll of fireball") must return 1 synthesized V3 scroll');
    if (Array.isArray(scrollRes) && scrollRes[0]) {
      const sc = scrollRes[0];
      check(sc.name === 'Scroll of Fireball' && sc.priceGp === 375 && sc.casterLevel === 5, `Scroll of Fireball must cost 375 gp at CL 5 (got ${sc.priceGp} gp, CL ${sc.casterLevel})`);
      check(Array.isArray(sc.powers) && sc.powers[0] && sc.powers[0].refId === 'spl-fireball' && sc.powers[0].saveDC === 14, 'Scroll of Fireball must attach spl-fireball at Save DC 14');
      check(validate('RuleMasterEntryV3', sc, 'scrollOfFireball').length === 0, 'Scroll of Fireball must validate against RuleMasterEntryV3');
      const se1 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(sc))));
      const se2 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(se1))));
      check(deepEqual(se1, se2), 'Scroll of Fireball must be ForgeSandbox round-trip idempotent');
    }
    const wandRes = rmCtx.RuleMaster.resolveLocalZeroTokenQuery('wand of cure light wounds');
    check(Array.isArray(wandRes) && wandRes[0] && wandRes[0].priceGp === 750 && wandRes[0].powers[0].usage.uses === 50,
      'Wand of Cure Light Wounds must cost 750 gp with 50 charges');
  }

  // 6. Rule Crafter 8-Finding UX, Data-Preservation & Clean-Export Invariants -----------------
  {
    globalThis.RuleEngine = RuleEngine;

    // #6 Neutral defaults (ADR-001: zero Bloodrage / Arcane Pool / CL >= 15 dummy data)
    const nb = Forge.neutralBlock || {};
    check(Object.keys(Forge.blockTypes).every((t) => isObj(nb[t])), 'NEUTRAL_BLOCK must define clean defaults for all 9 block types');
    Forge.setBlueprint('feat');
    Forge.state.entry.effects = [];
    Forge.addPaletteBlock('effects', 'when', null);
    Forge.addPaletteBlock('effects', 'resource', null);
    const neutralWhen = Forge.state.entry.effects[0];
    const neutralRes = Forge.state.entry.effects[1];
    check(neutralWhen.branches[0].condText === '' && neutralWhen.branches[0].poolName === '' && neutralWhen.branches[0].oathRule === '',
      'new When block from palette must start empty (no Bloodrage / Arcane Pool / Oath dummy text)');
    check(neutralRes.name === '' && neutralRes.varKey === '',
      'new Resource block from palette must start with empty name and varKey (no Arcane Pool dummy text)');
    Forge.act('add-branch', { p: 'effects.0.branches' });
    check(neutralWhen.branches[1].condText === '', 'add-branch must create an empty branch condition (no CL >= 15 dummy text)');

    // #1 Collapsible blocks (`cardOpen['blk:' + id]`): collapsed on load, open on add
    Forge.loadPreset(Forge.presets[0]);
    const loadedHtml = Forge.renderScratch();
    check(loadedHtml.includes('is-collapsed') || Forge.state.entry.effects.length === 0,
      'loaded preset blocks must render collapsed one-line summaries by default');
    Forge.setBlueprint('feat');
    Forge.state.entry.effects = [];
    Forge.addPaletteBlock('effects', 'stat', { targets: ['ac.deflection'], value: 2, btype: 'Deflection' });
    const addedBlk = Forge.state.entry.effects[0];
    check(Boolean(Forge.state.ui.cardOpen['blk:' + addedBlk.id]), 'newly added block must start expanded');
    Forge.act('collapse-all-blocks', {});
    check(!Forge.state.ui.cardOpen['blk:' + addedBlk.id] && Forge.renderScratch().includes('is-collapsed'),
      'collapse-all-blocks must collapse open blocks into 1-line summary cards');

    // #2 Reorder, Duplicate, Wrap in When, Move Between Branches, Lift Out, Unwrap & Undo/Redo
    Forge.setBlueprint('feat');
    Forge.state.entry.effects = [];
    Forge.state.history.past = [];
    Forge.state.history.future = [];
    Forge.addPaletteBlock('effects', 'stat', { targets: ['atk.melee'], value: 2, btype: 'Morale', condition: 'charging' });
    Forge.addPaletteBlock('effects', 'defense', { mode: 'Immunity', what: 'Fear' });
    const firstId = Forge.state.entry.effects[0].id;
    Forge.act('move-block', { p: 'effects', i: 0, d: 1 });
    check(Forge.state.entry.effects[1].id === firstId, 'move-block must swap block order');
    Forge.act('dup-block', { p: 'effects', i: 1 });
    check(Forge.state.entry.effects.length === 3 && Forge.state.entry.effects[2].id !== firstId,
      'dup-block must clone block with a fresh unique id');
    // Wrap in When migrates recognized `charging` condition onto the When branch
    Forge.act('wrap-block-when', { p: 'effects', i: 1 });
    const wrapped = Forge.state.entry.effects[1];
    check(wrapped.type === 'when' && wrapped.branches[0].condKind === 'state' && wrapped.branches[0].condText === 'charging' && !wrapped.branches[0].kids[0].condition,
      'wrap-block-when must wrap block in When and migrate inline auto condition');
    Forge.act('add-branch', { p: 'effects.1.branches' });
    Forge.act('move-kid-branch', { wp: 'effects.1', bi: 0, to: 1, i: 0 });
    check(wrapped.branches[0].kids.length === 0 && wrapped.branches[1].kids.length === 1,
      'move-kid-branch must transfer block between sibling When branches');
    Forge.act('lift-block-out', { p: 'effects.1.branches.1.kids', i: 0 });
    check(wrapped.branches[1].kids.length === 0 && Forge.state.entry.effects[2].type === 'stat',
      'lift-block-out must lift child block back to parent list');
    const preUndoLen = Forge.state.entry.effects.length;
    check(Forge.undoEntry() === true && Forge.state.entry.effects.length === preUndoLen - 1, 'undoEntry must restore prior block state');
    check(Forge.redoEntry() === true && Forge.state.entry.effects.length === preUndoLen, 'redoEntry must reapply undone state');

    // #3 Intent catalog: all intents produce schema-valid, round-trip idempotent V3 blocks; no duplicate statSwap in effect
    check(Array.isArray(Forge.intentCatalog) && Forge.intentCatalog.length >= 35, 'INTENT_CATALOG must expose curated rule intents');
    Forge.intentCatalog.forEach((it) => {
      Forge.setBlueprint('feat');
      Forge.state.entry.name = 'Intent Probe ' + it.id;
      Forge.state.entry.effects = [];
      Forge.addPaletteBlock('effects', it.type, it.preset);
      if (it.type === 'when' && Forge.state.entry.effects[0].branches[0].kids.length === 0) {
        Forge.addPaletteBlock('effects.0.branches.0.kids', 'stat', { targets: ['atk.melee'], value: 2, btype: 'Morale' });
      }
      const ex1 = Forge.exportEntry(Forge.state.entry);
      const vErrs = validate('RuleMasterEntryV3', ex1, 'intent:' + it.id);
      check(vErrs.length === 0, `intent ${it.id} must export valid RuleMasterEntryV3: ${vErrs.join('; ')}`);
      const ex2 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(ex1))));
      check(deepEqual(ex1, ex2), `intent ${it.id} must be round-trip idempotent`);
    });

    // #4 Condition vocabulary & status classification
    check(Forge.classifyConditionStatus('', 'stat', '').kind === 'always', 'empty stat condition must classify as always-on');
    check(Forge.classifyConditionStatus('charging', 'stat', '').kind === 'auto', '"charging" stat condition must classify as auto-evaluated');
    check(Forge.classifyConditionStatus('wieldingChosenWeapon', 'stat', '').kind === 'context', '"wieldingChosenWeapon" must classify as context qualifier');
    check(Forge.classifyConditionStatus('vs. Fear', 'stat', '').kind === 'situational', '"vs. Fear" must classify as situational note');
    const typoSt = Forge.classifyConditionStatus('chargng', 'stat', '');
    check(typoSt.kind === 'unrecognized' && typoSt.label.includes('charging'), 'typo "chargng" must suggest "charging"');
    const rollAutoSt = Forge.classifyConditionStatus('charging', 'roll', '');
    check(rollAutoSt.wrapHint === true, 'auto condition on Roll block must surface Wrap in When hint');

    // #5 Unstructured badge, mechanical coverage counter & lossless preserved corpus effectKinds
    const mixed = Forge.fromCanonicalV3({
      schemaVersion: 3, id: 'probe-mixed', blueprint: 'feat', name: 'Mixed Probe',
      effects: [
        { type: 'stat', targets: ['ac.deflection'], mode: 'flat', value: 2, btype: 'Deflection' },
        { type: 'effect', effectKind: 'rule', text: 'You glow faintly in darkness.' },
        { type: 'effect', effectKind: 'bonusSlot', slotLevel: 7, count: 'double', text: 'Doubles base lvl 7 slots.' },
        { type: 'effect', effectKind: 'greater_turning', text: 'Destroy turned undead 1/day.' },
        { type: 'effect', effectKind: 'linkedSpell', castMode: 'linkedSpell', spellName: 'Freedom of Movement', text: 'Continuous FoM.' }
      ]
    });
    const cov = Forge.entryCoverageStats(mixed);
    check(cov.total === 5 && cov.mech === 4, `expected 4/5 mechanical coverage, got ${cov.mech}/${cov.total}`);
    check(Forge.isUnstructuredBlock(mixed.effects[1]) === true, 'rule block must be flagged unstructured');
    check(Forge.isPreservedEffectBlock(mixed.effects[2]) && Forge.isPreservedEffectBlock(mixed.effects[3]) && Forge.isPreservedEffectBlock(mixed.effects[4]),
      'bonusSlot, greater_turning, and linkedSpell must be preserved read-only engine blocks');
    const mixedEx = Forge.exportEntry(mixed);
    check(mixedEx.effects[2].effectKind === 'bonusSlot' && mixedEx.effects[2].slotLevel === 7 && mixedEx.effects[2].count === 'double',
      'preserved bonusSlot block must retain slotLevel and count on export');
    const sanMixed = RuleEngine.sanitizeV3Entry(JSON.parse(JSON.stringify(mixedEx)));
    check(sanMixed.effects[3].effectKind === 'greater_turning', 'RuleEngine.sanitizeV3Entry must preserve greater_turning effectKind');

    // #7 Live deriveSheet character diff preview
    const diffAc = Forge.computeEntrySheetDiff({
      schemaVersion: 3, id: 'probe-ac', blueprint: 'feat', name: 'Ward',
      effects: [{ type: 'stat', targets: ['ac.deflection'], mode: 'flat', value: 2, btype: 'Deflection' }]
    }, 'fighter', 5);
    check(diffAc.ready && diffAc.diffs.some((d) => d.label === 'AC' && d.delta === '+2'),
      'computeEntrySheetDiff must report live +2 AC delta from RuleEngine.deriveSheet');

    // #8 Clean allowlist exportBlock (zero foreign subtype key bleed)
    Forge.setBlueprint('feat');
    Forge.state.entry.effects = [];
    Forge.addPaletteBlock('effects', 'stat', { targets: ['str'], mode: 'flat', value: 2, btype: 'Enhancement' });
    Forge.addPaletteBlock('effects', 'effect', { effectKind: 'rule', text: 'Pure note.' });
    Forge.addPaletteBlock('effects', 'when', null);
    const cleanOut = Forge.exportEntry(Forge.state.entry);
    const flatStatOut = cleanOut.effects[0];
    const ruleEffOut = cleanOut.effects[1];
    const whenBrOut = cleanOut.effects[2].branches[0];
    check(flatStatOut.swapTarget === undefined && flatStatOut.fromStat === undefined && flatStatOut.toStat === undefined && flatStatOut.per === undefined && flatStatOut.stat === undefined,
      `flat stat export must not leak foreign subtype keys (got ${Object.keys(flatStatOut).join(', ')})`);
    check(ruleEffOut.spellName === undefined && ruleEffOut.targetPoolOrClass === undefined && ruleEffOut.bufferVar === undefined && ruleEffOut.featOrPool === undefined,
      `rule effect export must not leak foreign subtype keys (got ${Object.keys(ruleEffOut).join(', ')})`);
    check(whenBrOut.oathRule === undefined && whenBrOut.poolName === undefined && whenBrOut.checkFormula === undefined,
      `when state branch export must not leak foreign branch keys (got ${Object.keys(whenBrOut).join(', ')})`);

    // Consolidated Entry Loader vs Block-Level Mechanic Palette UX contract
    check(Forge.spotConfigs && Forge.spotConfigs.load && Forge.spotConfigs.load.ph === '🔍 Open Existing SRD / Example Entry…',
      'SPOT.load placeholder must clearly distinguish whole-entry opening');
    const exampleHits = Forge.spotConfigs.load.search('', 'top', 'Examples');
    check(exampleHits.filter((it) => it.group === '📖 Step-by-Step Archetype Examples').length === 7,
      'SPOT.load Examples layer must include all 7 Guide archetype recipes');
    const tbMarkup = typeof Forge.renderToolboxListHtml === 'function' ? Forge.renderToolboxListHtml() : '';
    check(tbMarkup.includes('data-action="toolbox-hat"') && tbMarkup.includes('data-action="toolbox-add-brick"') && tbMarkup.includes('Stat Mod') && tbMarkup.includes('Player Choice') && !tbMarkup.includes('Quick Presets'),
      'Scratch left toolbox must render Hat Blocks and 1-click Rule Bricks (including Stat Mod and Player Choice) with no Quick Presets');
    const rtExtra = Forge.exportEntry(Forge.fromCanonicalV3({
      schemaVersion: 3, id: 'probe-p0-rt', blueprint: 'race', name: 'P0 Round-Trip',
      choices: [{ id: 'ch1', kind: 'energy', key: 'energy', label: 'Choose Energy', options: ['Acid', 'Fire'] }],
      effects: [
        { type: 'stat', targets: ['ac.natural'], mode: 'perCL', base: 2, value: 1, per: 3, start: 3, min: 2, max: 5, btype: 'Natural Armor Enhancement', formula: '2+clamp(floor(max(0,@cl-3)/3)*1,0,3)' },
        { type: 'effect', effectKind: 'sense', sense: 'Blindsense', value: 60 },
        { type: 'effect', effectKind: 'movement', moveMode: 'fly', value: 60, maneuverability: 'Good' }
      ]
    }));
    check(rtExtra.effects[0].base === 2 && rtExtra.effects[0].start === 3 && rtExtra.effects[1].effectKind === 'sense' && rtExtra.effects[1].sense === 'Blindsense' && rtExtra.effects[2].moveMode === 'fly' && rtExtra.effects[2].maneuverability === 'Good' && Array.isArray(rtExtra.choices) && rtExtra.choices.length === 1,
      'Rule Crafter P0 round-trip must preserve perCL base/start, sense, movement, and choices[]');
    check(rtExtra.choices[0].kind === undefined && rtExtra.choices[0].optionsStr === undefined && rtExtra.choices[0].key === 'energy',
      'exported choices[] must strip UI-only kind/optionsStr and retain canonical key');

    // P0 remediation runtime checks (Barkskin perCL, perCL clamp round-trip, Shield of Faith, Weapon Focus, Energy Resistance @Choice)
    const barkNaturalAcs = [1, 3, 6, 9, 12].map((cl) => {
      const bEntry = {
        schemaVersion: 3, id: 'probe-barkskin-percl', blueprint: 'spell', name: 'Barkskin Probe', active: true, enabled: true, casterLevel: cl,
        effects: [{ type: 'stat', targets: ['ac.natural'], mode: 'perCL', base: 2, value: 1, per: 3, start: 3, min: 2, max: 5, btype: 'Natural Armor Enhancement' }]
      };
      const sheet = RuleEngine.deriveSheet({ schemaVersion: 3, level: cl, bab: 1, abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, buffs: [bEntry] }, []);
      return sheet.ac && sheet.ac.natural;
    });
    check(JSON.stringify(barkNaturalAcs) === JSON.stringify([2, 2, 3, 4, 5]),
      `Barkskin perCL scaling must yield [2,2,3,4,5] across CL 1/3/6/9/12, got ${JSON.stringify(barkNaturalAcs)}`);

    const clampRoundTrip = Forge.fromCanonicalV3({
      schemaVersion: 3, id: 'probe-clamp-rt', blueprint: 'spell', name: 'Clamp RT',
      effects: [{ type: 'stat', targets: ['ac.natural'], mode: 'formula', formula: '2+clamp(floor(max(0,@cl-3)/3)*1,0,3)', btype: 'Natural Armor Enhancement' }]
    });
    check(clampRoundTrip.effects[0].mode === 'perCL' && clampRoundTrip.effects[0].base === 2 && clampRoundTrip.effects[0].start === 3 && clampRoundTrip.effects[0].max === 5,
      'Crafter clamp(...) perCL formula must round-trip back to structured perCL UI fields');

    const sofDiff = Forge.computeEntrySheetDiff({
      schemaVersion: 3, id: 'probe-sof-diff', blueprint: 'spell', name: 'Shield of Faith Probe',
      effects: [{ type: 'stat', targets: ['ac.deflection'], mode: 'formula', formula: '2 + min(3, floor(@cl / 6))', btype: 'Deflection' }]
    }, 'fighter', 6);
    check(sofDiff.ready && sofDiff.diffs.some((d) => d.label === 'AC' && d.delta === '+3'),
      'computeEntrySheetDiff must evaluate spell buff Shield of Faith at CL 6 as +3 AC');

    Forge.setBlueprint('feat');
    Forge.state.entry.name = 'Weapon Focus Probe';
    Forge.state.entry.choices = [{ id: 'ch-wf', kind: 'weapon', key: 'weapon', label: 'Choose Weapon', options: ['Longsword'] }];
    Forge.state.entry.effects = [];
    Forge.addPaletteBlock('effects', 'when', { flow: 'while', branches: [{ id: 'br-wf', condKind: 'wieldingChosenWeapon', condText: '', kids: [{ id: 'b-wf', type: 'stat', targets: ['atk.weapon'], mode: 'flat', value: 1, btype: 'Untyped' }] }] });
    const wfDiff = Forge.computeEntrySheetDiff(Forge.state.entry, 'fighter', 5);
    check(wfDiff.ready && wfDiff.diffs.some((d) => d.label === 'Melee Atk' && d.delta === '+1'),
      'computeEntrySheetDiff must evaluate Weapon Focus against Longsword as +1 Melee Atk');

    const erDiff = Forge.computeEntrySheetDiff({
      schemaVersion: 3, id: 'probe-er-choice', blueprint: 'feat', name: 'Energy Res Choice Probe',
      choices: [{ id: 'ch-er', key: 'energy', label: 'Choose Energy Type', options: ['Fire'] }],
      effects: [{ type: 'defense', mode: 'Energy Resistance', what: '@Choice', value: 10 }]
    }, 'fighter', 5);
    check(erDiff.ready && erDiff.notes.includes('Resist Fire 10') && !erDiff.notes.includes('Resist Chosen 10') && !erDiff.notes.includes('Resist Longsword 10'),
      `computeEntrySheetDiff for Energy Resistance @Choice must report only "Resist Fire 10", got ${JSON.stringify(erDiff.notes)}`);

    // P1 18-brick visual identity, independent gainedAt export, Visual DC builder & table lookup key checks
    check(Forge.brickIdentity({ type: 'stat', mode: 'replaceStat' }).label === 'Ability Swap (A → B)', 'brickIdentity must identify swap stat blocks');
    check(Forge.brickIdentity({ type: 'stat', mode: 'perCL' }).label === 'Scaled Stat Bonus', 'brickIdentity must identify perCL stat blocks');
    check(Forge.brickIdentity({ type: 'defense', mode: 'Energy Resistance' }).label === 'Energy Resistance', 'brickIdentity must identify energy resistance blocks');
    check(Forge.brickIdentity({ type: 'effect', effectKind: 'sense' }).label === 'Special Sense', 'brickIdentity must identify sense blocks');
    check(Forge.brickIdentity({ type: 'effect', effectKind: 'movement' }).label === 'Movement Speed', 'brickIdentity must identify movement blocks');

    const gainedEntry = Forge.exportEntry(Forge.fromCanonicalV3({
      schemaVersion: 3, id: 'probe-gained-at', blueprint: 'race', name: 'GainedAt Probe',
      effects: [{ type: 'defense', mode: 'Energy Resistance', what: 'Acid', value: 20, gainedAt: 5 }]
    }));
    check(gainedEntry.effects[0].gainedAt === 5 && (!gainedEntry.facets || !gainedEntry.facets.includes('progression')),
      `independent gainedAt: 5 must export without requiring progression facet, got ${JSON.stringify(gainedEntry.effects[0])}`);

    const dc1 = Forge.parseVisualDc('10 + floor(@hd / 2) + @conMod');
    const dc2 = Forge.parseVisualDc('10 + @spellLevel + @intMod');
    const dc3 = Forge.parseVisualDc('15');
    check(dc1.basis === 'halfHD' && dc1.abil === 'con' && Forge.buildVisualDc(dc1.basis, dc1.abil) === '10 + floor(@hd / 2) + @conMod',
      'Visual DC builder must round-trip halfHD + CON formula');
    check(dc2.basis === 'spellLvl' && dc2.abil === 'int' && Forge.buildVisualDc(dc2.basis, dc2.abil) === '10 + @spellLevel + @intMod',
      'Visual DC builder must round-trip spellLevel + INT formula');
    check(dc3.basis === 'flat' && dc3.flat === 15 && Forge.buildVisualDc('flat', 'none', 15) === '15',
      'Visual DC builder must round-trip flat Save DC');

    const tblRt = Forge.exportEntry(Forge.fromCanonicalV3({
      schemaVersion: 3, id: 'probe-table-lvl', blueprint: 'feat', name: 'Tier Table Probe',
      effects: [{ type: 'table', key: '@level', rows: [{ roll: '1-5', effects: [{ type: 'stat', targets: ['ac.dodge'], mode: 'flat', value: 1, btype: 'Dodge' }] }] }]
    }));
    check(tblRt.effects[0].type === 'table' && tblRt.effects[0].key === '@level',
      `table lookup key @level must survive round-trip, got ${JSON.stringify(tblRt.effects[0])}`);

    const perClSamples = Forge.evalPerCLSamples({ base: 2, value: 1, per: 3, start: 3, min: 2, max: 5 });
    check(Array.isArray(perClSamples) && JSON.stringify(perClSamples.map((x) => x.val)) === JSON.stringify([2, 2, 3, 4, 5, 5]),
      `evalPerCLSamples must match [2,2,3,4,5,5], got ${JSON.stringify(perClSamples)}`);

    // P2 engine upgrades: compound _evalV3Condition, condition:<name>, Sub-Power base/situational/local synergy, reset:'never', mode suppression
    const p2CharNormal = { tactical: { charging: false, flanking: true }, buffs: [] };
    const p2CharExhausted = { tactical: { charging: true }, buffs: [{ id: 'cnd-exhausted', name: 'Exhausted', active: true }] };
    check(RuleEngine._evalV3Condition('!charging', 'when', {}, p2CharNormal, null) === true, '!charging must be true when not charging');
    check(RuleEngine._evalV3Condition('not charging', 'when', {}, p2CharNormal, null) === true, '"not charging" must be true when not charging');
    check(RuleEngine._evalV3Condition('charging && !condition:exhausted', 'when', {}, p2CharExhausted, null) === false, 'charging && !condition:exhausted must be false while exhausted');
    check(RuleEngine._evalV3Condition('charging && !condition:exhausted', 'when', {}, { tactical: { charging: true }, buffs: [] }, null) === true, 'charging && !condition:exhausted must be true while charging and not exhausted');
    check(RuleEngine._evalV3Condition('flanking || higherGround', 'when', {}, p2CharNormal, null) === true, 'flanking || higherGround must be true when flanking');
    check(RuleEngine._evalV3Condition('condition:exhausted', 'when', {}, p2CharExhausted, null) === true, 'condition:exhausted must match active Exhausted buff');
    check(RuleEngine._evalV3Condition('condition:exhausted', 'when', {}, p2CharNormal, null) === false, 'condition:exhausted must be false when not exhausted');
    check(RuleEngine._evalV3Condition('charging && unrecognizedFooBar', 'when', {}, p2CharNormal, null) === 'unrecognized', 'compound condition with unknown clause must preserve unrecognized sentinel');

    const breathEntry = {
      schemaVersion: 3, id: 'feat-p2-breath', blueprint: 'feat', name: 'Breath Probe',
      powers: [{
        id: 'pw-breath', kind: 'inline', name: 'Acid Breath', action: 'Standard', usage: { mode: 'cooldown', recharge: '1d4+1' },
        area: '30-ft. Cone', save: { type: 'Reflex', effect: 'Half' }, dcFormula: '10 + floor(@hd / 2) + @conMod',
        effects: [
          { type: 'roll', kind: 'Damage', count: 2, die: 'd6', dmgType: 'Acid', condition: 'Target underwater or wet' },
          { type: 'roll', kind: 'Damage', count: 5, die: 'd8', dmgType: 'Acid' },
          { type: 'when', flow: 'while', branches: [{ condKind: 'state', condText: 'has:Draconic Core', effects: [{ type: 'stat', targets: ['entity.damageMultiplier'], mode: 'synergyMod', synergyField: 'damageMultiplier', value: 2 }] }] }
        ]
      }]
    };
    const sBreathBase = RuleEngine.deriveSheet({ schemaVersion: 3, level: 8, bab: 8, abilities: { str: 10, dex: 10, con: 14, int: 10, wis: 10, cha: 10 }, feats: [breathEntry] }, []);
    const saBase = sBreathBase.combat && sBreathBase.combat.specialAttacks && sBreathBase.combat.specialAttacks.find((x) => x.name === 'Acid Breath');
    check(saBase && saBase.dmgFormula === '5d8' && Array.isArray(saBase.situationalDamageParts) && saBase.situationalDamageParts.length === 1,
      `Sub-Power primary dmgFormula must ignore conditional +2d6 part and keep 5d8 base, got ${JSON.stringify(saBase && { dmgFormula: saBase.dmgFormula, sit: saBase.situationalDamageParts })}`);
    const sBreathCore = RuleEngine.deriveSheet({ schemaVersion: 3, level: 8, bab: 8, abilities: { str: 10, dex: 10, con: 14, int: 10, wis: 10, cha: 10 }, feats: [breathEntry, { id: 'feat-draconic-core', name: 'Draconic Core' }] }, []);
    const saCore = sBreathCore.combat && sBreathCore.combat.specialAttacks && sBreathCore.combat.specialAttacks.find((x) => x.name === 'Acid Breath');
    check(saCore && saCore.dmgFormula === '10d8',
      `Sub-Power local When(has:Draconic Core) damageMultiplier x2 must scale Acid Breath to 10d8, got ${saCore && saCore.dmgFormula}`);

    const chgEntry = {
      schemaVersion: 3, id: 'itm-p2-charges', blueprint: 'wondrous', name: 'Staff Probe',
      effects: [{ type: 'resource', name: 'Staff Charges', varKey: 'staff_charges', resMode: 'spend', max: 10, scaling: 'flat', reset: 'never' }]
    };
    check(validate('RuleMasterEntryV3', chgEntry, 'itm-p2-charges').length === 0, 'resource with reset: never must pass RuleMasterEntryV3 JSON schema');
    const chgRt = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(chgEntry))));
    check(chgRt.effects[0].reset === 'never', `resource reset: never must round-trip, got ${chgRt.effects[0].reset}`);
    const chgEval = RuleEngine.evaluateV3Entry(chgEntry, { character: { level: 5 } });
    const chgRes = chgEval.resources && chgEval.resources[0];
    check(chgRes && chgRes.neverResets === true && chgRes.unit === 'charges' && chgRes.recharge && chgRes.recharge.period === 'charges',
      `evaluateV3Entry must expose depleting charge pool, got ${JSON.stringify(chgRes)}`);

    const modeEntry = {
      schemaVersion: 3, id: 'feat-p2-rage', blueprint: 'feat', name: 'Fury Probe',
      modes: [
        { id: 'mode-off', name: 'Inactive', label: 'Inactive', effects: [] },
        { id: 'mode-fury', name: 'Fury', label: 'Fury', activation: { action: 'Free', costText: '1/day', when: '!condition:exhausted' }, effects: [{ type: 'stat', targets: ['str'], mode: 'flat', value: 4, btype: 'Morale' }] }
      ]
    };
    const sModeOk = RuleEngine.deriveSheet({ schemaVersion: 3, level: 4, bab: 4, baseAbilities: { str: 14, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, feats: [modeEntry], activeModes: { 'feat-p2-rage': 'mode-fury' } }, []);
    const sModeSup = RuleEngine.deriveSheet({ schemaVersion: 3, level: 4, bab: 4, baseAbilities: { str: 14, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, feats: [modeEntry], activeModes: { 'feat-p2-rage': 'mode-fury' }, buffs: [{ id: 'cnd-exhausted', name: 'Exhausted', active: true }] }, []);
    check(sModeOk.abilities.str === 18 && sModeSup.abilities.str === 8,
      `Mode activation.when (!condition:exhausted) must grant +4 STR normally (18) and suppress when exhausted (14 - 6 Exhausted = 8), got ok=${sModeOk.abilities.str}, sup=${sModeSup.abilities.str}`);
    const modeRt = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(modeEntry))));
    check(modeRt.modes[1].activation && modeRt.modes[1].activation.action === 'Free' && modeRt.modes[1].activation.costText === '1/day' && modeRt.modes[1].activation.when === '!condition:exhausted',
      `mode.activation must round-trip cleanly in Crafter, got ${JSON.stringify(modeRt.modes[1])}`);

    Forge.setBlueprint('feat');
    Forge.act('add-power-inline', {});
    const pw0 = Forge.state.entry.powers[0];
    Forge.state.ui.cardOpen['pw:' + pw0.id] = true;
    const htmlActiveEmpty = Forge.renderScratch();
    check(htmlActiveEmpty.includes('data-action="toggle-pw-delivery"') && !htmlActiveEmpty.includes('Attack Type') && !htmlActiveEmpty.includes('Delivery, Area &amp; Save'),
      'Activated Sub-Power with empty delivery must show only the "+ Attack / Area / Save" header pill with zero Delivery sibling block');
    Forge.act('set-power-passive', { i: 0, passive: 1 });
    const htmlPassive = Forge.renderScratch();
    check(pw0.action === 'Passive' && pw0.use.mode === 'passive' && !htmlPassive.includes('toggle-pw-delivery') && !htmlPassive.includes('powers.0.duration'),
      'Passive Trait Sub-Power must hide Action, Duration, Usage, and Delivery toggle');
    Forge.act('set-power-passive', { i: 0, passive: 0 });
    pw0.area = '30-ft. Cone';
    const htmlActiveFilled = Forge.renderScratch();
    const pwToggleIdx = htmlActiveFilled.indexOf('toggle-pw-delivery');
    const mouthIdx = htmlActiveFilled.indexOf('class="c-mouth"', pwToggleIdx);
    const delivHdrIdx = htmlActiveFilled.indexOf('Attack Type', pwToggleIdx);
    check(pwToggleIdx > 0 && delivHdrIdx > pwToggleIdx && (mouthIdx < 0 || delivHdrIdx < mouthIdx),
      'Activated Sub-Power with Area/Save filled must render Delivery envelope inside header (.c-top) above effect mouth (.c-mouth)');

    // Timed Active Sub-Power toggleable buff contract (Draconic Core: HD 7, Duration 1 hour, Immunity Acid)
    const draconicEntry = {
      schemaVersion: 3, id: 'race-draconic-probe', blueprint: 'race', name: 'Black Dragon Avatar',
      powers: [{
        id: 'pw-core', kind: 'inline', name: 'Draconic Core', action: 'Standard', duration: '1 hour', gainedAt: 7,
        usage: { mode: 'perDay', uses: 1 },
        effects: [{ type: 'defense', mode: 'Immunity', what: 'Acid' }]
      }]
    };
    const draconicRt = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(draconicEntry))));
    check(draconicRt.powers[0].duration === '1 hour', `Sub-Power duration must round-trip cleanly, got ${draconicRt.powers[0].duration}`);

    const draconicL6 = RuleEngine.deriveSheet({ schemaVersion: 3, level: 6, bab: 6, abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, feats: [draconicEntry] }, []);
    const modesL6 = RuleEngine.getActivationModes(draconicL6);
    check(modesL6.length === 0 && !(draconicL6.defenses.immunities || []).includes('acid'),
      'HD 7 gated timed Sub-Power must stay locked at level 6');

    const draconicL7Off = RuleEngine.deriveSheet({ schemaVersion: 3, level: 7, bab: 7, abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, feats: [draconicEntry] }, []);
    const modesL7 = RuleEngine.getActivationModes(draconicL7Off);
    check(modesL7.some((m) => m.entryId === 'race-draconic-probe::pw:pw-core') && !(draconicL7Off.defenses.immunities || []).includes('acid'),
      `HD 7 timed Sub-Power when OFF must surface in getActivationModes without applying immunity, got modes=${JSON.stringify(modesL7)}`);

    const draconicL7On = RuleEngine.deriveSheet({
      schemaVersion: 3, level: 7, bab: 7, abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      feats: [draconicEntry], activeModes: { 'race-draconic-probe::pw:pw-core': 'pw:pw-core' }
    }, []);
    check((draconicL7On.defenses.immunities || []).includes('acid'),
      `HD 7 timed Sub-Power when toggled ON must apply Acid immunity, got ${JSON.stringify(draconicL7On.defenses)}`);

    const draconicDiff = Forge.computeEntrySheetDiff(draconicEntry, 'fighter', 7);
    check(draconicDiff.ready && draconicDiff.notes.some((n) => /Immune:\s*Acid/i.test(n)),
      `Live Sheet Diff must preview toggled active Sub-Power buff, got ${JSON.stringify(draconicDiff.notes)}`);

    // Immutable brick identity contract: 0 morphing dropdowns inside blockControls & 1:1 left-toolbox coverage
    const morphRegex = /data-bind="effects\.0\.(mode|effectKind|attackMode|kind|carrierMode|resMode|flow)"/;
    const typeBricks = (Forge.toolboxBricks || []).filter((br) => !!br.type);
    check(typeBricks.length >= 39, `Expected >= 39 dedicated type bricks in TOOLBOX_BRICKS, got ${typeBricks.length}`);
    for (const br of typeBricks) {
      const html = Forge.blockControls(Object.assign({ id: 'probe-' + br.id, type: br.type }, br.preset || {}), 'effects.0');
      check(!morphRegex.test(html), `Brick "${br.id}" must not expose an identity-morphing <select>, got: ${html.slice(0, 180)}`);
    }
    const expectedCoverage = [
      ['stat', (p) => (p.mode || 'flat') === 'flat'],
      ['stat', (p) => p.mode === 'stat'],
      ['stat', (p) => p.mode === 'formula'],
      ['stat', (p) => p.mode === 'replaceStat'],
      ['stat', (p) => p.mode === 'perCL'],
      ['stat', (p) => p.mode === 'synergyMod'],
      ['roll', (p) => p.kind === 'Damage'],
      ['roll', (p) => p.kind === 'Ongoing / Round'],
      ['roll', (p) => p.kind === 'Healing'],
      ['roll', (p) => p.kind === 'Temp HP'],
      ['roll', (p) => p.kind === 'Fast Healing'],
      ['attack', (p) => p.attackMode === 'natural'],
      ['attack', (p) => p.attackMode === 'extra'],
      ['attack', (p) => p.attackMode === 'unarmedDie'],
      ['attack', (p) => p.attackMode === 'strikeBypass'],
      ['attack', (p) => p.attackMode === 'weaponImbue'],
      ['defense', (p) => p.mode === 'Energy Resistance'],
      ['defense', (p) => p.mode === 'Immunity'],
      ['defense', (p) => p.mode === 'DR'],
      ['defense', (p) => p.mode === 'Spell Resistance'],
      ['defense', (p) => p.mode === 'Concealment %'],
      ['defense', (p) => p.mode === 'Vulnerability'],
      ['defense', (p) => p.mode === 'Size Change'],
      ['defense', (p) => p.mode === 'State Flag'],
      ['effect', (p) => p.effectKind === 'sense'],
      ['effect', (p) => p.effectKind === 'movement'],
      ['effect', (p) => p.effectKind === 'ruleSwitch'],
      ['effect', (p) => p.effectKind === 'proficiency'],
      ['effect', (p) => p.effectKind === 'grantFeat'],
      ['effect', (p) => p.effectKind === 'feat'],
      ['effect', (p) => p.effectKind === 'familiarity'],
      ['effect', (p) => p.effectKind === 'castSpell'],
      ['effect', (p) => p.effectKind === 'castEvolution'],
      ['effect', (p) => p.effectKind === 'rule'],
      ['carrier', (p) => p.carrierMode === 'meleeChannel'],
      ['carrier', (p) => p.carrierMode === 'rangedChannel'],
      ['carrier', (p) => p.carrierMode === 'fullAttackCast'],
      ['carrier', (p) => p.carrierMode === 'weaponOverlay'],
      ['carrier', (p) => p.carrierMode === 'metamagic'],
      ['resource', (p) => p.resMode === 'spend'],
      ['resource', (p) => p.resMode === 'dial'],
      ['resource', (p) => p.resMode === 'invest'],
      ['resource', (p) => p.resMode === 'focus'],
      ['resource', (p) => p.resMode === 'buffer'],
      ['resource', (p) => p.resMode === 'choice'],
      ['when', (p) => p.flow === 'while'],
      ['when', (p) => p.flow === 'when']
    ];
    for (const [tp, pred] of expectedCoverage) {
      check(typeBricks.some((br) => br.type === tp && pred(br.preset || {})),
        `TOOLBOX_BRICKS must include a dedicated brick matching ${tp}: ${pred.toString()}`);
    }
    const legacySenseHtml = Forge.blockControls({ type: 'defense', mode: 'Sense / Movement', what: 'Darkvision 60 ft.' }, 'effects.0');
    check(legacySenseHtml.includes('Sense / Trait') && !legacySenseHtml.includes('Immune to') && Forge.brickIdentity({ type: 'defense', mode: 'Sense / Movement' }).label === 'Sense / Trait',
      `Legacy Sense / Movement defense block must label "Sense / Trait" instead of "Immune to", got: ${legacySenseHtml}`);

    // Standardized Duration picker contract (round, min, hour, day, /CL, Instantaneous, Concentration, etc.)
    const durCases = [
      ['', 'instant', 1, ''],
      ['Instantaneous', 'instant', 1, ''],
      ['1 round', 'rounds', 1, '1 round'],
      ['5 rounds', 'rounds', 5, '5 rounds'],
      ['1 min', 'minutes', 1, '1 min'],
      ['10 min.', 'minutes', 10, '10 min'],
      ['1 hour', 'hours', 1, '1 hour'],
      ['2 hours', 'hours', 2, '2 hours'],
      ['1 day', 'days', 1, '1 day'],
      ['1 round/CL', 'roundsPerLevel', 1, '1 round/CL'],
      ['1 min./level', 'minPerLevel', 1, '1 min/CL'],
      ['10 min./level', 'tenMinPerLevel', 1, '10 min/CL'],
      ['1 hour/level', 'hourPerLevel', 1, '1 hour/CL'],
      ['1 encounter', 'encounter', 1, '1 encounter'],
      ['Concentration', 'concentration', 1, 'Concentration'],
      ['Until discharged', 'untilDischarged', 1, 'Until discharged'],
      ['Permanent', 'permanent', 1, 'Permanent'],
      ['Save ends', 'saveEnds', 1, 'Save ends']
    ];
    for (const [raw, expUnit, expAmt, expBuilt] of durCases) {
      const parsedDur = Forge.parseVisualDuration(raw);
      check(parsedDur.unit === expUnit && parsedDur.amount === expAmt,
        `parseVisualDuration(${JSON.stringify(raw)}) expected ${expUnit}/${expAmt}, got ${JSON.stringify(parsedDur)}`);
      const builtDur = Forge.buildVisualDuration(parsedDur.unit, parsedDur.amount, { emptyForInstant: true });
      check(builtDur === expBuilt,
        `buildVisualDuration(${expUnit}, ${expAmt}) expected ${JSON.stringify(expBuilt)}, got ${JSON.stringify(builtDur)}`);
    }
    check(Forge.buildVisualDuration('instant', 1, { emptyForInstant: false }) === 'Instantaneous',
      'Weapon Imbue / non-empty instant duration must build "Instantaneous"');
    const customDur = Forge.parseVisualDuration('Until sunrise');
    const customDurHtml = Forge.visualDurationHtml('powers.0.duration', 'Until sunrise', { emptyForInstant: true });
    check(customDur.unit === 'custom' && customDurHtml.includes('value="__custom__" selected') && customDurHtml.includes('Until sunrise'),
      'Exotic duration text must be preserved as custom option until changed');
    const hourDurHtml = Forge.visualDurationHtml('powers.0.duration', '1 hour', { emptyForInstant: true });
    const instDurHtml = Forge.visualDurationHtml('powers.0.duration', '', { emptyForInstant: true });
    check(hourDurHtml.includes('data-dur-part="val"') && hourDurHtml.includes('value="1"') && hourDurHtml.includes('value="hours" selected') && !hourDurHtml.includes('fs-pw-dur-list'),
      '1 hour Duration must render amount input + unit select with Hours selected');
    check(!instDurHtml.includes('data-dur-part="val"') && instDurHtml.includes('value="instant" selected'),
      'Instantaneous Duration must render unit select without numeric amount input');

    // Compact 1-row Usage & Power Synergy Spotlight (immutable selector.id) contract
    const hrUsageHtml = Forge.usageFields('powers.0.use', { mode: 'perHour', n: 1 }, 4);
    check(hrUsageHtml.includes('lego-dur-row') && hrUsageHtml.includes('>Usage<') && !hrUsageHtml.includes('Uses / Hour') && hrUsageHtml.includes('data-bind="powers.0.use.n"') && hrUsageHtml.includes('data-bind="powers.0.use.mode"'),
      `perHour Usage must render in a single compact row without a separate Uses / Hour cell, got: ${hrUsageHtml}`);
    const slotUsageHtml = Forge.usageFields('powers.0.use', { mode: 'spellSlot', slotLevel: 3 }, 4);
    check(slotUsageHtml.includes('lego-dur-row') && slotUsageHtml.includes('data-bind="powers.0.use.slotLevel"') && slotUsageHtml.includes('data-bind="powers.0.use.mode"'),
      'spellSlot Usage must render slot select and usage mode in one row');

    Forge.setBlueprint('race');
    Forge.state.entry.powers = [
      { id: 'pw-breath-acid', kind: 'inline', name: 'Acid Breath', action: 'Standard', use: { mode: 'perDay', n: 1 }, effects: [] },
      { id: 'pw-core-draconic', kind: 'inline', name: 'Draconic Core', action: 'Standard', use: { mode: 'perHour', n: 1 }, effects: [] }
    ];
    Forge.catalog.homebrew = [
      { id: 'hb-custom-blast', name: 'Homebrew Eldritch Blast', kindLabel: 'Homebrew', desc: 'Custom blast', powers: [{ id: 'pw-hb-sub', name: 'Hellfire Ray', action: 'Standard' }] }
    ];
    const synDef = Forge.spotConfigs.synergy;
    check(Array.isArray(synDef.layers) && ['All', 'This Entry', 'Char DB', 'Abilities', 'Feats', 'Spells'].every((l) => synDef.layers.includes(l)),
      'SPOT.synergy must expose typed layers: All, This Entry, Char DB, Abilities, Feats, Spells');
    const ownSynHits = synDef.search('', 'effects.0', 'This Entry');
    check(ownSynHits.some((it) => it.data && it.data.id === 'pw-breath-acid' && it.data.name === 'Acid Breath'),
      `SPOT.synergy "This Entry" layer must list current entry Sub-Powers with immutable ID, got: ${JSON.stringify(ownSynHits)}`);
    const hbSynHits = synDef.search('Hellfire', 'effects.0', 'Char DB');
    check(hbSynHits.some((it) => it.data && it.data.id === 'pw-hb-sub' && it.data.name === 'Hellfire Ray'),
      'SPOT.synergy "Char DB" layer must surface both Char DB entries and nested sub-powers');
    const synControlsHtml = Forge.blockControls({ type: 'stat', mode: 'synergyMod', targetAbilityId: 'pw-breath-acid', targetAbility: 'Old Name', targetAbilityKind: 'Sub-Power', synergyField: 'damageMultiplier', value: 2 }, 'effects.0');
    check(synControlsHtml.includes('data-spot-input="synergy"') && synControlsHtml.includes('Acid Breath') && synControlsHtml.includes('clear-synergy-target'),
      `Power Synergy must render Spotlight picker and live Sub-Power pill, got: ${synControlsHtml}`);

    const synBlockExp = Forge.exportBlock({ type: 'stat', mode: 'synergyMod', targetAbilityId: 'pw-breath-1', targetAbility: 'Dragon Breath', synergyField: 'damageMultiplier', value: 2 });
    const expSel = synBlockExp.selector;
    check(expSel && expSel.id === 'pw-breath-1' && expSel.label === 'Dragon Breath' && !expSel.name,
      `synergyMod with targetAbilityId must export selector.id without selector.name, got: ${JSON.stringify(expSel)}`);
    const synExported = Forge.exportEntry(Forge.fromCanonicalV3({
      schemaVersion: 3, id: 'race-syn-probe', blueprint: 'race', name: 'Syn Probe',
      effects: [synBlockExp]
    }));
    const synRt = Forge.fromCanonicalV3(JSON.parse(JSON.stringify(synExported)));
    check(synRt.effects[0].mode === 'synergyMod' && synRt.effects[0].targetAbilityId === 'pw-breath-1' && synRt.effects[0].targetAbility === 'Dragon Breath',
      `synergyMod selector.id must round-trip cleanly through fromCanonicalV3, got: ${JSON.stringify(synRt.effects[0])}`);

    const synRace = {
      schemaVersion: 3, id: 'race-syn-dual', blueprint: 'race', name: 'Dual Breath',
      powers: [
        { id: 'pw-breath-1', kind: 'inline', name: 'Dragon Breath (Renamed)', action: 'Standard', usage: { mode: 'perDay', uses: 1 }, effects: [{ type: 'roll', kind: 'Damage', count: 2, die: 'd6', dmgType: 'Acid' }] },
        { id: 'pw-breath-2', kind: 'inline', name: 'Dragon Breath', action: 'Standard', usage: { mode: 'perDay', uses: 1 }, effects: [{ type: 'roll', kind: 'Damage', count: 2, die: 'd6', dmgType: 'Fire' }] }
      ],
      effects: [synExported.effects[0]]
    };
    const synSheet = RuleEngine.deriveSheet({ schemaVersion: 3, level: 7, bab: 7, abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, feats: [synRace] }, []);
    const specAtks = (synSheet.combat && synSheet.combat.specialAttacks) || [];
    const sa1 = specAtks.find((a) => a.powerId === 'pw-breath-1');
    const sa2 = specAtks.find((a) => a.powerId === 'pw-breath-2');
    check(sa1 && sa1.damageParts && sa1.damageParts[0].dice === '4d6' && sa2 && sa2.damageParts && sa2.damageParts[0].dice === '2d6',
      `synergyMod bound by selector.id must double only pw-breath-1 (4d6) even after rename, leaving pw-breath-2 at 2d6, got sa1=${JSON.stringify(sa1 && sa1.damageParts)} sa2=${JSON.stringify(sa2 && sa2.damageParts)}`);

    // Timed Sub-Power Use -> Active Buff Bridge (Activated Abilities card <-> activeModes <-> Immunities + Power Synergy)
    const bdaSyn = Forge.exportBlock({
      type: 'stat', mode: 'synergyMod',
      targetAbilityId: 'pw-bda-breath', targetAbility: 'Acid Breath',
      synergyField: 'damageMultiplier', value: 2
    });
    const bdaEntry = {
      schemaVersion: 3, id: 'race-bda-core-probe', blueprint: 'race', name: 'Black Dragon Avatar', type: 'Race',
      powers: [
        { id: 'pw-bda-breath', kind: 'inline', name: 'Acid Breath', action: 'Move', gainedAt: 1, usage: { mode: 'atwill' }, effects: [{ type: 'roll', kind: 'Damage', count: 5, die: 'd8', dmgType: 'Acid' }] },
        { id: 'pw-bda-core', kind: 'inline', name: 'Draconic Core', action: 'Standard', duration: '1 hour/CL', gainedAt: 7, usage: { mode: 'perHour', uses: 1 }, effects: [{ type: 'defense', mode: 'Immunity', what: 'Acid' }, bdaSyn] }
      ]
    };
    const bdaDocOff = { schemaVersion: 3, level: 17, bab: 17, race: 'Black Dragon Avatar', customEntries: { 'race-bda-core-probe': bdaEntry }, abilities: { str: 18, dex: 15, con: 17, int: 15, wis: 8, cha: 19 } };
    const bdaSheetOff = RuleEngine.deriveSheet(bdaDocOff, []);
    const bdaCoreCardOff = (bdaSheetOff.combat && bdaSheetOff.combat.activatedAbilities || []).find((a) => a.powerId === 'pw-bda-core');
    const bdaBreathOff = (bdaSheetOff.combat && bdaSheetOff.combat.specialAttacks || []).find((a) => a.powerId === 'pw-bda-breath');
    check(bdaCoreCardOff && bdaCoreCardOff.isToggleableBuff === true && bdaCoreCardOff.isActive === false && bdaCoreCardOff.duration === '1 hour/CL' && bdaCoreCardOff.modeEntryId === 'race-bda-core-probe::pw:pw-bda-core' && bdaCoreCardOff.modeId === 'pw:pw-bda-core',
      `deriveActivatedAbilities must expose toggleable-buff metadata on Draconic Core card, got: ${JSON.stringify(bdaCoreCardOff)}`);
    check(bdaBreathOff && bdaBreathOff.dice === '5d8' && !(bdaSheetOff.defenses.immunities || []).includes('acid'),
      'Before Draconic Core activation, Acid Breath must stay 5d8 and Acid immunity must remain inactive');

    const bdaDocOn = Object.assign({}, bdaDocOff, { activeModes: { [bdaCoreCardOff.modeEntryId]: bdaCoreCardOff.modeId } });
    const bdaSheetOn = RuleEngine.deriveSheet(bdaDocOn, []);
    const bdaCoreCardOn = (bdaSheetOn.combat && bdaSheetOn.combat.activatedAbilities || []).find((a) => a.powerId === 'pw-bda-core');
    const bdaBreathOn = (bdaSheetOn.combat && bdaSheetOn.combat.specialAttacks || []).find((a) => a.powerId === 'pw-bda-breath');
    check(bdaCoreCardOn && bdaCoreCardOn.isActive === true,
      `After activating Draconic Core, card.isActive must be true, got: ${JSON.stringify(bdaCoreCardOn)}`);
    check((bdaSheetOn.defenses.immunities || []).includes('acid') && bdaBreathOn && bdaBreathOn.dice === '10d8' && /×2 Damage/.test(bdaBreathOn.summary || ''),
      `Active Draconic Core must grant Acid immunity and double Acid Breath to 10d8, got immunities=${JSON.stringify(bdaSheetOn.defenses.immunities)} breath=${JSON.stringify(bdaBreathOn && { dice: bdaBreathOn.dice, summary: bdaBreathOn.summary })}`);

    // Immediate / Instantaneous / Until Discharged / 1 round / 1 encounter discharge & expiry contract
    const immEntry = {
      schemaVersion: 3, id: 'race-imm-probe', blueprint: 'race', name: 'Surge Race', type: 'Race',
      powers: [
        { id: 'pw-breath', kind: 'inline', name: 'Acid Breath', action: 'Move', usage: { mode: 'atwill' }, effects: [{ type: 'roll', kind: 'Damage', count: 5, die: 'd8', dmgType: 'Acid' }] },
        { id: 'pw-fort-inst', kind: 'inline', name: 'Instant Fort Surge', action: 'Immediate', duration: '', usage: { mode: 'perDay', uses: 2 }, effects: [{ type: 'stat', targets: ['save.fort'], mode: 'flat', value: 4, btype: 'Untyped' }] },
        { id: 'pw-spot-ud', kind: 'inline', name: 'Eagle Eye Surge', action: 'Swift', duration: 'Until discharged', usage: { mode: 'perDay', uses: 2 }, effects: [{ type: 'stat', targets: ['skill.spot'], mode: 'flat', value: 5, btype: 'Untyped' }] },
        { id: 'pw-init-inst', kind: 'inline', name: 'Flash Reflexes', action: 'Immediate', duration: 'Instantaneous', usage: { mode: 'perDay', uses: 2 }, effects: [{ type: 'stat', targets: ['init'], mode: 'flat', value: 4, btype: 'Untyped' }] },
        { id: 'pw-syn-ud', kind: 'inline', name: 'Focused Breath', action: 'Swift', duration: 'Until discharged', usage: { mode: 'perDay', uses: 2 }, effects: [Forge.exportBlock({ type: 'stat', mode: 'synergyMod', targetAbilityId: 'pw-breath', targetAbility: 'Acid Breath', synergyField: 'damageMultiplier', value: 2 })] },
        { id: 'pw-ac-1r', kind: 'inline', name: 'One-Round Ward', action: 'Immediate', duration: '1 round', usage: { mode: 'perDay', uses: 2 }, effects: [{ type: 'stat', targets: ['ac.dodge'], mode: 'flat', value: 4, btype: 'Dodge' }] },
        { id: 'pw-enc', kind: 'inline', name: 'Battle Clarity', action: 'Swift', duration: '1 encounter', usage: { mode: 'perEncounter', uses: 1 }, effects: [{ type: 'stat', targets: ['save.will'], mode: 'flat', value: 2, btype: 'Morale' }] },
        { id: 'pw-hr', kind: 'inline', name: 'Draconic Core', action: 'Standard', duration: '1 hour/CL', usage: { mode: 'perHour', uses: 1 }, effects: [{ type: 'defense', mode: 'Immunity', what: 'Acid' }] }
      ]
    };
    const immDoc = {
      schemaVersion: 3, level: 7, bab: 7, race: 'Surge Race',
      customEntries: { 'race-imm-probe': immEntry },
      abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      activeModes: {
        'race-imm-probe::pw:pw-fort-inst': 'pw:pw-fort-inst',
        'race-imm-probe::pw:pw-spot-ud': 'pw:pw-spot-ud',
        'race-imm-probe::pw:pw-init-inst': 'pw:pw-init-inst',
        'race-imm-probe::pw:pw-syn-ud': 'pw:pw-syn-ud',
        'race-imm-probe::pw:pw-ac-1r': 'pw:pw-ac-1r',
        'race-imm-probe::pw:pw-enc': 'pw:pw-enc',
        'race-imm-probe::pw:pw-hr': 'pw:pw-hr'
      }
    };
    check(RuleEngine.findDischargeableModesForRoll(immDoc, { kind: 'save', subKey: 'fort' }).map((m) => m.powerId).join(',') === 'pw-fort-inst',
      'Instantaneous Fortitude power must match lowercase fort save roll');
    check(RuleEngine.findDischargeableModesForRoll(immDoc, { kind: 'save', subKey: 'Fortitude' }).map((m) => m.powerId).join(',') === 'pw-fort-inst',
      'Instantaneous Fortitude power must match capitalized Fortitude save roll');
    check(RuleEngine.findDischargeableModesForRoll(immDoc, { kind: 'save', subKey: 'Reflex' }).length === 0,
      'Instantaneous Fortitude power must not match Reflex save');
    check(RuleEngine.findDischargeableModesForRoll(immDoc, { kind: 'skill', subKey: 'Spot / Listen' }).map((m) => m.powerId).join(',') === 'pw-spot-ud',
      'Until-discharged skill.spot power must match consolidated "Spot / Listen" skill roll');
    check(RuleEngine.findDischargeableModesForRoll(immDoc, { kind: 'initiative' }).map((m) => m.powerId).join(',') === 'pw-init-inst',
      'Instantaneous init power must match initiative roll');
    check(RuleEngine.findDischargeableModesForRoll(immDoc, { kind: 'special', id: 'race-imm-probe:pw-breath', powerId: 'pw-breath', entryId: 'race-imm-probe', name: 'Acid Breath', hasAttack: false }).map((m) => m.powerId).join(',') === 'pw-syn-ud',
      'Until-discharged Power Synergy must match special attack roll for its bound powerId');
    check(!RuleEngine.classifyPowerDischarge(immEntry.powers[5]).isAutoDischarge && RuleEngine.classifyPowerDischarge(immEntry.powers[5]).expireOnRoundEnd,
      '1 round power must not auto-discharge on first roll, but must expire at round end');

    const roundSnapDoc = JSON.parse(JSON.stringify(immDoc));
    RuleEngine.combatRound.advanceToRoundOnDoc(roundSnapDoc, 2, { mode: 'snap' });
    check(!roundSnapDoc.activeModes['race-imm-probe::pw:pw-fort-inst'] && !roundSnapDoc.activeModes['race-imm-probe::pw:pw-init-inst'] && !roundSnapDoc.activeModes['race-imm-probe::pw:pw-ac-1r'] && !!roundSnapDoc.activeModes['race-imm-probe::pw:pw-spot-ud'] && !!roundSnapDoc.activeModes['race-imm-probe::pw:pw-enc'] && !!roundSnapDoc.activeModes['race-imm-probe::pw:pw-hr'],
      `Round snap must expire Instantaneous and 1 round powers while preserving Until discharged, 1 encounter, and 1 hour/CL, got: ${JSON.stringify(roundSnapDoc.activeModes)}`);

    const encEndDoc = JSON.parse(JSON.stringify(roundSnapDoc));
    RuleEngine.combatRound.endEncounterOnDoc(encEndDoc);
    check(!encEndDoc.activeModes['race-imm-probe::pw:pw-enc'] && !!encEndDoc.activeModes['race-imm-probe::pw:pw-hr'],
      `endEncounterOnDoc must expire 1 encounter powers while preserving 1 hour/CL, got: ${JSON.stringify(encEndDoc.activeModes)}`);

    // #9 Sprint E1.1 Unified Entities V3 Contract (`effectKind: 'entity'` & `entity.animal_companion.levelBonus`)
    const entEntry = {
      schemaVersion: 3, id: 'test-entity-grant', blueprint: 'feat', name: 'Animal Companion',
      effects: [
        { id: 'e1', type: 'effect', effectKind: 'entity', entityKind: 'animal_companion', levelFormula: '@classes.druid.level + (@classes.ranger.level >= 4 ? floor(@classes.ranger.level / 2) : 0)', progressionKey: 'druidProgression', label: 'Animal Companion' },
        { id: 'e2', type: 'stat', targets: ['entity.animal_companion.levelBonus'], mode: 'flat', value: 3, btype: 'Untyped', label: 'Natural Bond' }
      ]
    };
    const entSchemaErrs = validate('RuleMasterEntryV3', entEntry, 'test-entity-grant');
    check(entSchemaErrs.length === 0, `entity V3 entry must pass JSON schema (${entSchemaErrs.join('; ')})`);
    const entRt = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(entEntry))));
    check(entRt.effects[0].effectKind === 'entity' && entRt.effects[0].entityKind === 'animal_companion' && entRt.effects[0].progressionKey === 'druidProgression',
      'Rule Crafter round-trip must preserve effectKind: "entity" fields losslessly');
    check(Array.isArray(entRt.effects[1].targets) && entRt.effects[1].targets[0] === 'entity.animal_companion.levelBonus',
      'Rule Crafter round-trip must preserve entity.animal_companion.levelBonus target');
    const entSan = RuleEngine.sanitizeV3Entry(JSON.parse(JSON.stringify(entEntry)));
    check(entSan.effects[0].effectKind === 'entity', 'RuleEngine.sanitizeV3Entry must preserve effectKind: "entity"');

    // #10 Sprint D3 — Unified 16-Family V3 Scriber, False-Positive Guards, Partial-Coverage Envelope & Pure V3 RuleMaster
    // (a) False-positive guards: "at will" != Will save, colon-less Prerequisites stripped, negated penalty ignored, no-darkvision ignored
    const fpAtWill = RuleEngine.scribeRuleText('Fey Trick: Usable at will. You gain a +2 bonus on Bluff checks.', { blueprint: 'feat' });
    check(fpAtWill.coverage === 'full' && fpAtWill.entry.effects.length === 1 && fpAtWill.entry.effects[0].targets[0] === 'skill.bluff',
      '"usable at will" must not create a false Will save block');
    const fpPrereq = RuleEngine.scribeRuleText('Chaotic Rage\nPrerequisites Chaotic alignment, rage ability.\nBenefit: You gain a +2 morale bonus on Will saves.', { blueprint: 'feat' });
    check(fpPrereq.coverage === 'full' && fpPrereq.entry.effects.length === 1 && fpPrereq.entry.effects[0].targets[0] === 'save.will',
      'colon-less Prerequisites sentence must be stripped cleanly');
    const fpIgnorePen = RuleEngine.scribeRuleText('Legendary Climber: You ignore the -5 penalty on accelerated Climb checks and gain a +2 competence bonus on Climb checks.', { blueprint: 'feat' });
    check(fpIgnorePen.entry.effects.every((b) => !(b.type === 'stat' && b.value === -5)) && fpIgnorePen.entry.effects.some((b) => b.type === 'stat' && b.value === 2),
      'negated/ignored -5 penalty must not emit a -5 stat penalty block');
    const fpNoDv = RuleEngine.scribeRuleText('Dayborn: Creatures that do not have darkvision gain low-light vision.', { blueprint: 'race' });
    check(fpNoDv.entry.effects.some((b) => b.type === 'defense' && /low-light/i.test(b.what || '')) && !fpNoDv.entry.effects.some((b) => b.type === 'defense' && /darkvision/i.test(b.what || '')),
      '"do not have darkvision gain low-light vision" must emit Low-Light Vision without a Darkvision sense block');

    // (b) Closed `when` vocabulary: "total defense" & "against chaotic creatures" map to closed state atoms
    const closedTd = RuleEngine.parseRuleTextToV3('Mobile Bulwark: +2 dodge bonus to AC when taking total defense and +2 sacred bonus on saving throws against chaotic creatures.', { blueprint: 'feat' });
    condWalk(closedTd, 'closedTd', '');
    check(JSON.stringify(closedTd.effects).includes('"totalDefense"') && JSON.stringify(closedTd.effects).includes('"alignment:chaotic"'),
      'total defense and vs. chaotic must map to closed state atoms totalDefense & alignment:chaotic');

    // (c) Inverted speed bonus ("an enhancement bonus to speed of +30 feet")
    const hasteScribe = RuleEngine.scribeRuleText('Fleet Step: Grants a +1 dodge bonus to AC and Reflex saves, and an enhancement bonus to speed of +30 feet.', { blueprint: 'spell' });
    check(hasteScribe.entry.effects.some((b) => b.type === 'stat' && (b.targets || []).includes('speed.land') && b.value === 30 && b.btype === 'Enhancement'),
      'inverted speed phrasing ("enhancement bonus to speed of +30 feet") must emit speed.land +30 Enhancement');

    // (d) Partial coverage detection: multi-clause rule with both deterministic stat + complex timed swift-action trance
    const partialText = 'Battle Vigil: You gain a +2 competence bonus on Listen checks and Spot checks. As a swift action, you can expend a spell slot to reroll one missed melee attack roll before the end of your turn.';
    const partialRes = RuleEngine.scribeRuleText(partialText, { blueprint: 'feat', preserveUnparsedAsRuleBlocks: true });
    check(partialRes.hasRealMech === true && partialRes.coverage === 'partial' && partialRes.mechanicalUnparsedClauses.length === 1,
      `multi-clause rule must report coverage === "partial" with 1 unparsed mechanical clause (got ${partialRes.coverage}, ${partialRes.mechanicalUnparsedClauses.length})`);
    check(partialRes.entry.effects.some((b) => b.type === 'effect' && b.effectKind === 'rule' && b.text.includes('reroll')),
      'preserveUnparsedAsRuleBlocks must retain unparsed clause as an unstructured rule block instead of dropping it');

    // (e) 4-Gate `validateV3Entry` raw-check + auto-sanitization
    const badRaw = {
      schemaVersion: 2, id: 'bad-probe', blueprint: 'feat', name: 'Bad Probe',
      modifiers: [{ target: 'str', value: 2 }],
      effects: [{ type: 'when', flow: 'while', branches: [{ condKind: 'state', condText: 'under full moon', effects: [{ type: 'stat', targets: ['ac.total'], mode: 'flat', value: 1, btype: 'Dodge' }] }] }]
    };
    const vGate = RuleEngine.validateV3Entry(badRaw, { checkRawFirst: true });
    check(vGate.rawOk === false && vGate.rawErrors.length >= 2 && vGate.ok === true && vGate.entry.schemaVersion === 3,
      'validateV3Entry must flag raw V2/condition errors for 1-step repair while producing a valid sanitized V3 fallback');

    // (f) RuleMaster Pure V3 hygiene: zero native alert/confirm, createEmptyEntry is schemaVersion 3 with 0 modifiers/damageParts
    const rmSrc = fs.readFileSync(path.join(ROOT, 'rule_master.js'), 'utf8');
    check(!/(?<![.\w])(?:alert|confirm|prompt)\s*\(/.test(rmSrc), 'rule_master.js must contain zero native alert()/confirm()/prompt() calls');
    const vm2 = require('vm');
    const rmCtx2 = { window: {}, globalThis: {}, URLSearchParams, console, RuleEngine, localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} }, document: { readyState: 'loading', getElementById: () => null, querySelectorAll: () => [], addEventListener: () => {} } };
    rmCtx2.window = rmCtx2; rmCtx2.self = rmCtx2;
    vm2.createContext(rmCtx2);
    vm2.runInContext(rmSrc, rmCtx2);
    ['Weapon', 'Armor', 'Shield', 'Feat', 'Spell', 'Wondrous Item'].forEach((tp) => {
      const emp = rmCtx2.RuleMaster.createEmptyEntry(tp);
      check(emp.schemaVersion === 3 && emp.modifiers === undefined && emp.damageParts === undefined && Array.isArray(emp.effects),
        `RuleMaster.createEmptyEntry("${tp}") must return Pure Canonical V3 without modifiers/damageParts`);
    });
    // Partial prose must NOT short-circuit resolveLocalZeroTokenQuery when complex clauses remain unparsed
    const partialZeroHit = rmCtx2.RuleMaster.resolveLocalZeroTokenQuery(partialText);
    check(Array.isArray(partialZeroHit) && partialZeroHit.length === 0,
      'resolveLocalZeroTokenQuery must not prematurely swallow partial multi-clause rules before Hybrid AI Refine');

    // (g) Sprint E3b: recipient ('allies' | 'target' | 'area' | default 'self') round-trip through ForgeSandbox
    const recipEntry = {
      id: 'test-e3b-recipient-roundtrip',
      name: 'Recipient Roundtrip Aura',
      type: 'ClassAbility',
      schemaVersion: 3,
      effects: [
        { type: 'stat', targets: ['ac.total'], mode: 'flat', value: 2, btype: 'Sacred', recipient: 'allies' },
        { type: 'stat', targets: ['save.all'], mode: 'flat', value: -2, btype: 'Untyped', recipient: 'target' },
        { type: 'roll', rollKind: 'damage', dice: '3d6', dmgType: 'Fire', recipient: 'area' },
        { type: 'stat', targets: ['atk.all'], mode: 'flat', value: 1, btype: 'Morale' }
      ]
    };
    const recipImported = Forge.fromCanonicalV3(recipEntry);
    const recipExported = Forge.exportEntry(recipImported);
    check(recipExported.effects[0].recipient === 'allies', 'ForgeSandbox round-trip must preserve recipient="allies"');
    check(recipExported.effects[1].recipient === 'target', 'ForgeSandbox round-trip must preserve recipient="target"');
    check(recipExported.effects[2].recipient === 'area', 'ForgeSandbox round-trip must preserve recipient="area"');
    check(recipExported.effects[3].recipient === undefined, 'ForgeSandbox round-trip must omit default recipient="self" unless explicitly authored');

    // (h) Sprint E4 P1: ForgeSandbox.applyV3Patch (dryRun, append, rekeyBlockIds, single undo, replace, updateBlockField, E1===E2)
    check(typeof Forge.applyV3Patch === 'function', 'ForgeSandbox.applyV3Patch must be exported');
    check(typeof Forge.updateBlockField === 'function', 'ForgeSandbox.updateBlockField must be exported');
    Forge.state.entry = Forge.fromCanonicalV3({ id: 'test-patch-base', name: 'Patch Test', blueprint: 'feat', schemaVersion: 3, effects: [] });
    Forge.state.history = { past: [], future: [], lastPath: '', lastTs: 0 };
    const patchPayload = {
      effects: [
        { type: 'roll', kind: 'Damage', dice: '1d6', dmgType: 'Fire' },
        { type: 'stat', mode: 'flat', targets: ['ac.total'], value: 2, btype: 'Deflection' },
        { type: 'defense', mode: 'DR', value: 5, what: 'Magic' },
        { type: 'resource', name: 'Uses', resMode: 'spend', max: 3, scaling: 'flat', reset: 'perDay' }
      ],
      choices: [{ id: 'ch-wep', kind: 'weapon', label: 'Weapon' }]
    };
    const dryRes = Forge.applyV3Patch(patchPayload, { dryRun: true });
    check(dryRes.ok === true && dryRes.dryRun === true && dryRes.counts.effects === 4 && dryRes.counts.choices === 1,
      'applyV3Patch dryRun must report accurate counts without mutating state');
    check(Forge.state.entry.effects.length === 0 && Forge.state.history.past.length === 0,
      'applyV3Patch dryRun must not mutate S.entry or S.history');
    check(dryRes.summary.includes('1d6 Fire') && dryRes.summary.includes('DR 5/Magic'),
      `applyV3Patch dryRun summary should be human-readable (got "${dryRes.summary}")`);

    const appRes = Forge.applyV3Patch(patchPayload, { dryRun: false, mode: 'append' });
    check(appRes.ok === true && appRes.addedIds.length === 4, 'applyV3Patch append must add 4 effect blocks');
    check(Forge.state.entry.effects.length === 4 && Forge.state.entry.choices.length === 1,
      'applyV3Patch append must populate S.entry.effects and S.entry.choices');
    check(Forge.state.history.past.length === 1, 'applyV3Patch multi-block append must create exactly 1 undo frame');

    const appRes2 = Forge.applyV3Patch({ effects: [{ type: 'roll', kind: 'Damage', dice: '1d6', dmgType: 'Fire' }] }, { mode: 'append' });
    check(appRes2.ok === true && appRes2.addedIds[0] !== appRes.addedIds[0],
      'applyV3Patch must rekey block IDs so repeated patches never collide');
    check(Forge.state.entry.effects.length === 5, 'second append should bring effects to 5');

    const tweaked = Forge.updateBlockField(appRes2.addedIds[0], { dice: '3d6' });
    check(tweaked === true, 'updateBlockField must return true for valid blockId');
    const exportedAfterPatch = Forge.exportEntry(Forge.state.entry);
    const rtPatch = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(exportedAfterPatch))));
    check(deepEqual(exportedAfterPatch, rtPatch), 'entry mutated by applyV3Patch + updateBlockField must be E1===E2 round-trip idempotent');
    check(exportedAfterPatch.effects[4].count === 3 && exportedAfterPatch.effects[4].die === 'd6',
      'updateBlockField({ dice: "3d6" }) must update roll block count/die canonically');

    // Undo back to 4, then undo back to 0 (single frame for the 4-block patch)
    Forge.undoEntry(); // undoes tweak
    Forge.undoEntry(); // undoes 2nd append
    Forge.undoEntry(); // undoes 1st 4-block append in 1 step
    check(Forge.state.entry.effects.length === 0, 'single undoEntry() must revert entire multi-block applyV3Patch frame');

    // Replace mode test
    Forge.applyV3Patch(patchPayload, { mode: 'append' });
    const repRes = Forge.applyV3Patch({ effects: [{ type: 'defense', mode: 'Spell Resistance', srMode: 'flat', value: 18 }] }, { mode: 'replace' });
    check(repRes.ok === true && Forge.state.entry.effects.length === 1 && Forge.state.entry.effects[0].mode === 'Spell Resistance',
      'applyV3Patch mode="replace" must replace effects cleanly');

    // (i) Sprint E4 P2: add like <SRD> & intentCatalog copy via applyV3Patch (E1 === E2 + single undo)
    let flamingRec = null, dodgeRec = null;
    for (const f of fs.readdirSync(path.join(ROOT, 'database'))) {
      if (!f.endsWith('.json') || f === 'srd_index.json' || f === 'lego_patterns.json') continue;
      const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'database', f), 'utf8'));
      const arr = Array.isArray(d) ? d : (d.entries || d.records || []);
      for (const r of arr) {
        if (!flamingRec && r && r.id === 'enh-flaming') flamingRec = r;
        if (!dodgeRec && r && r.id === 'feat-dodge') dodgeRec = r;
      }
      if (flamingRec && dodgeRec) break;
    }
    check(Boolean(flamingRec) && Boolean(dodgeRec), 'database must contain enh-flaming and feat-dodge for P2 add-like test');
    if (flamingRec && dodgeRec) {
      Forge.state.entry = Forge.fromCanonicalV3({ id: 'test-like-base', name: 'Like Test', blueprint: 'feat', schemaVersion: 3, effects: [] });
      Forge.state.history = { past: [], future: [], lastPath: '', lastTs: 0 };
      const rFlaming = Forge.applyV3Patch({
        effects: flamingRec.effects || [], modes: flamingRec.modes || [], powers: flamingRec.powers || [], choices: flamingRec.choices || []
      });
      const rDodge = Forge.applyV3Patch({
        effects: dodgeRec.effects || [], modes: dodgeRec.modes || [], powers: dodgeRec.powers || [], choices: dodgeRec.choices || []
      });
      check(rFlaming.ok === true && rDodge.ok === true, 'add like SRD (Flaming + Dodge) must succeed via applyV3Patch');
      const likeE1 = Forge.exportEntry(Forge.state.entry);
      const likeE2 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(likeE1))));
      check(deepEqual(likeE1, likeE2), 'entry composed via add like SRD must be E1===E2 round-trip idempotent');
      Forge.undoEntry();
      check(Forge.state.entry.effects.length === (flamingRec.effects || []).length, 'undo after add like Dodge must leave only Flaming blocks');
    }
    const intentSwap = (Forge.intentCatalog || []).find((it) => it && it.id === 'int-swap-finesse');
    check(Boolean(intentSwap), 'ForgeSandbox.intentCatalog must include int-swap-finesse');
    if (intentSwap) {
      const rInt = Forge.applyV3Patch({ effects: [Object.assign({ type: intentSwap.type }, intentSwap.preset)] });
      check(rInt.ok === true, 'applying intentCatalog preset via applyV3Patch must succeed');
      const intE1 = Forge.exportEntry(Forge.state.entry);
      const intE2 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(intE1))));
      check(deepEqual(intE1, intE2), 'entry mutated by intentCatalog chip must be E1===E2 round-trip idempotent');
    }

    // (j) Sprint E4 P3: Single-Undo command chaining (incl. 50-frame cap), neutral blank blocks, Chronicler guard & apply_v3_patch preview
    Forge.state.entry = Forge.fromCanonicalV3({ id: 'test-p3-chain', name: 'Chain Test', blueprint: 'feat', schemaVersion: 3, effects: [] });
    Forge.state.history = { past: [], future: [], lastPath: '', lastTs: 0 };
    const neutralPatchRes = Forge.applyV3Patch({ effects: [{ type: 'stat' }] }, { neutral: true });
    check(neutralPatchRes.ok === true && Forge.state.entry.effects[0].value === 0,
      'applyV3Patch({ neutral: true }) must emit neutral blank stat block (value 0) instead of sample +1 Morale');
    Forge.undoEntry();
    check(Forge.updateBlockField('nonexistent-id', { dice: 'd6' }) === false, 'updateBlockField must return false on invalid id');

    const aiCtx = {
      window: null, document: { body: { dataset: { page: 'crafter' } }, readyState: 'loading', addEventListener: () => {} },
      location: { pathname: '/forge_sandbox.html', search: '' },
      sessionStorage: { getItem: () => null, setItem: () => {} },
      localStorage: { getItem: () => null, setItem: () => {} },
      ForgeSandbox: Forge,
      console, setTimeout, clearTimeout, Date, Math, JSON, RegExp, Object, Array, String, Number, Boolean, Set, Map, Promise, Error
    };
    aiCtx.window = aiCtx;
    require('vm').runInNewContext(fs.readFileSync(path.join(ROOT, 'ai_assistant.js'), 'utf8'), aiCtx);
    const parsedChain = aiCtx.AiAssistant.tryParseChainedCommands('add +2 deflection ac, add fire damage');
    check(Array.isArray(parsedChain) && parsedChain.length === 2, 'tryParseChainedCommands must parse comma-separated Crafter commands');
    check(aiCtx.AiAssistant.tryParseChainedCommands('add fire damage, undo') === null, 'tryParseChainedCommands must reject chains containing undo');

    // Flat numeric damage parser & natural-language fallback in Rule Crafter Corner Assistant
    const flatAcidParsed = aiCtx.AiAssistant.parseCrafterAddSpec('+12 acid damage');
    check(flatAcidParsed && flatAcidParsed.patch && flatAcidParsed.patch.effects && flatAcidParsed.patch.effects[0]
      && flatAcidParsed.patch.effects[0].type === 'roll'
      && flatAcidParsed.patch.effects[0].count === 12
      && flatAcidParsed.patch.effects[0].die === 'flat'
      && flatAcidParsed.patch.effects[0].flat === 0
      && flatAcidParsed.patch.effects[0].dmgType === 'Acid'
      && !flatAcidParsed.patch.effects[0].crit,
      `parseCrafterAddSpec("+12 acid damage") failed: ${JSON.stringify(flatAcidParsed)}`);
    const flatWpnParsed = aiCtx.AiAssistant.parseCrafterAddSpec('+1 weapon damage');
    check(flatWpnParsed && flatWpnParsed.patch.effects[0].count === 1 && flatWpnParsed.patch.effects[0].die === 'flat'
      && flatWpnParsed.patch.effects[0].dmgType === 'Untyped' && flatWpnParsed.patch.effects[0].crit === 'multiply',
      `parseCrafterAddSpec("+1 weapon damage") failed: ${JSON.stringify(flatWpnParsed)}`);
    const flatAcSafe = aiCtx.AiAssistant.parseCrafterAddSpec('+2 deflection ac');
    check(flatAcSafe && flatAcSafe.patch.effects[0].type === 'stat' && flatAcSafe.patch.effects[0].targets[0] === 'ac.deflection',
      `parseCrafterAddSpec("+2 deflection ac") must stay a stat block, got ${JSON.stringify(flatAcSafe)}`);
    check(aiCtx.AiAssistant.tryParseInstantCommand('add +12 acid damage')?.command === 'add_block',
      'tryParseInstantCommand must route "add +12 acid damage" to add_block');
    check(aiCtx.AiAssistant.tryParseInstantCommand('add something complex with two clauses') === null,
      'tryParseInstantCommand must let unparseable plain "add ..." fall through to AI');
    check(aiCtx.AiAssistant.tryParseInstantCommand('/add gibberish')?.command === 'add_block',
      'tryParseInstantCommand must keep explicit "/add ..." on add_block');

    // Fill history to 50-frame cap and verify chain still collapses to 1 undo frame
    for (let i = 0; i < 50; i++) Forge.state.history.past.push(JSON.parse(JSON.stringify(Forge.state.entry)));
    const chainPromise = aiCtx.AiAssistant.executeChainedCommands(parsedChain, 'add +2 deflection ac, add fire damage');
    check(chainPromise && typeof chainPromise.then === 'function', 'executeChainedCommands must return a Promise');
    // Synchronous microtask-free verification for Chronicler guard & apply_v3_patch preview via applyV3Patch dryRun
    const dryPreview = Forge.applyV3Patch({ effects: [{ type: 'roll', kind: 'Damage', dice: '2d6', dmgType: 'Cold' }] }, { dryRun: true });
    check(dryPreview.ok === true && dryPreview.summary.includes('2d6 Cold'), 'apply_v3_patch dryRun preview must summarize without mutating');

    // (k) Sprint E4 P4: RuleEngine numeric levelTier evaluation + applyV3Patch gainedAt & when(levelTier) round-trip
    check(RuleEngine.resolveV3WhenCondition('levelTier', 'HD >= 12', 'when', { hd: 12 }, {}, {}) === true, 'levelTier "HD >= 12" must be true at HD 12');
    check(RuleEngine.resolveV3WhenCondition('levelTier', 'HD >= 12', 'when', { hd: 11 }, {}, {}) === false, 'levelTier "HD >= 12" must be false at HD 11');
    check(RuleEngine.resolveV3WhenCondition('levelTier', 'HD 1-11', 'when', { hd: 11 }, {}, {}) === true, 'levelTier "HD 1-11" must be true at HD 11');
    check(RuleEngine.resolveV3WhenCondition('levelTier', 'HD 1-11', 'when', { hd: 12 }, {}, {}) === false, 'levelTier "HD 1-11" must be false at HD 12');
    check(RuleEngine.resolveV3WhenCondition('levelTier', 'CL <= 11', 'when', { cl: 11 }, {}, {}) === true, 'levelTier "CL <= 11" must be true at CL 11');
    check(RuleEngine.resolveV3WhenCondition('levelTier', 'CL <= 11', 'when', { cl: 12 }, {}, {}) === false, 'levelTier "CL <= 11" must be false at CL 12');
    check(RuleEngine.resolveV3WhenCondition('levelTier', 'Lvl 5+', 'when', { level: 5 }, {}, {}) === true, 'levelTier "Lvl 5+" must be true at Level 5');

    Forge.state.entry = Forge.fromCanonicalV3({ id: 'test-p4-hd', name: 'HD Tier Test', blueprint: 'feat', schemaVersion: 3, effects: [] });
    Forge.state.history = { past: [], future: [], lastPath: '', lastTs: 0 };
    const rAtHd = Forge.applyV3Patch({ effects: [{ type: 'defense', mode: 'DR', value: 5, what: 'Magic' }] }, { gainedAt: 5 });
    check(rAtHd.ok === true && Forge.state.entry.effects[0].gainedAt === 5 && Forge.state.entry.facets.includes('progression'),
      'applyV3Patch({ gainedAt: 5 }) must set gainedAt=5 and auto-attach progression facet');
    const rWhenTier = Forge.applyV3Patch({
      effects: [{ type: 'when', flow: 'if', branches: [{ condKind: 'levelTier', condText: 'HD >= 12', effects: [{ type: 'defense', mode: 'DR', value: 10, what: 'Magic' }] }] }]
    });
    check(rWhenTier.ok === true && rWhenTier.summary.includes('HD >= 12'), 'applyV3Patch when(levelTier) must summarize cleanly');
    const p4E1 = Forge.exportEntry(Forge.state.entry);
    const p4E2 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(p4E1))));
    check(deepEqual(p4E1, p4E2), 'entry with gainedAt + when(levelTier) must be E1===E2 round-trip idempotent');

    // (l) Race / Template / Feat optional Spellcasting / Caster Boon round-trip (progression.spellcastingChassis)
    const raceCasterRaw = {
      id: 'test-race-caster-boon',
      name: 'Draconic Spellblood',
      blueprint: 'race',
      schemaVersion: 3,
      progression: {
        spellcastingChassis: {
          mode: 'spontaneous',
          clFormula: 'full',
          clCustom: null,
          tradition: 'Arcane',
          keyAbility: 'cha',
          spellList: 'Sor/Wiz',
          ignoreAsf: 'none',
          ignoreShieldAsf: false,
          castInRage: false
        }
      },
      effects: []
    };
    const rcImp = Forge.fromCanonicalV3(raceCasterRaw);
    check(rcImp.facets.includes('caster') && rcImp.progression.caster.mode === 'spontaneous',
      'fromCanonicalV3 must attach caster facet when non-class entry carries progression.spellcastingChassis');
    const rcE1 = Forge.exportEntry(rcImp);
    const rcE2 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(rcE1))));
    check(deepEqual(rcE1, rcE2), 'race with Spellcasting / Caster Boon must be E1===E2 round-trip idempotent');
    check(rcE1.progression && rcE1.progression.spellcastingChassis && rcE1.progression.spellcastingChassis.keyAbility === 'cha',
      'race exportEntry must emit progression.spellcastingChassis even without Level/HD table facet');

    // (m) Sprint E5 Epic B: progression.spellcastingChassis.knownSource ('spellbook'|'fullList'|'knownList') round-trip
    for (const ks of ['spellbook', 'fullList', 'knownList']) {
      const ksRaw = {
        id: 'test-cls-ks-' + ks,
        name: 'Test Caster ' + ks,
        blueprint: 'class',
        schemaVersion: 3,
        progression: {
          mode: 'base',
          maxLevel: 20,
          hitDie: 'd6',
          bab: '1/2',
          goodSaves: ['will'],
          skillPointsPerLevel: 2,
          classSkills: [],
          levels: [{ level: 1, spell: true, features: [] }],
          spellcastingChassis: {
            mode: ks === 'knownList' ? 'spontaneous' : 'prepared',
            knownSource: ks,
            clFormula: 'full',
            clCustom: null,
            tradition: ks === 'fullList' ? 'Divine' : 'Arcane',
            keyAbility: ks === 'fullList' ? 'wis' : 'int',
            spellList: 'Sor/Wiz',
            ignoreAsf: 'none',
            ignoreShieldAsf: false,
            castInRage: false
          }
        },
        effects: []
      };
      const ksImp = Forge.fromCanonicalV3(ksRaw);
      const ksE1 = Forge.exportEntry(ksImp);
      const ksE2 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(ksE1))));
      check(deepEqual(ksE1, ksE2) && ksE1.progression.spellcastingChassis.knownSource === ks,
        `class spellcastingChassis.knownSource="${ks}" must be E1===E2 round-trip idempotent`);
    }
  }

  // 11. Expanded SpC / PHB2 / DMG2 Deterministic V3 Scriber Coverage, Eval Parity & Latency Benchmark
  {
    const expandedSuite = [
      {
        id: 'orb-of-force', bp: 'spell', expectedCov: 'full',
        text: 'Orb of Force: A ranged touch attack deals 1d6 points of force damage per caster level (maximum 10d6).',
        assert: (res) => {
          const r = res.entry.effects.find(b => b.type === 'roll' && b.kind === 'Damage');
          check(r && r.scaling === 'perCL' && r.die === 'd6' && r.dmgType === 'Force' && r.max === 10, 'Orb of Force must emit 1d6/CL Force max 10');
          const ev7 = RuleEngine.evaluateV3Entry(res.entry, { cl: 7 });
          const ev15 = RuleEngine.evaluateV3Entry(res.entry, { cl: 15 });
          check(ev7.damageParts?.[0]?.dice === '7d6' && ev15.damageParts?.[0]?.dice === '10d6', `Orb of Force CL eval mismatch: CL7=${ev7.damageParts?.[0]?.dice}, CL15=${ev15.damageParts?.[0]?.dice}`);
        }
      },
      {
        id: 'conviction', bp: 'spell', expectedCov: 'full',
        text: 'Conviction: Grants a +2 morale bonus on saving throws, plus an additional +1 for every six caster levels (maximum +5 at 18th level).',
        assert: (res) => {
          const st = res.entry.effects.find(b => b.type === 'stat' && b.mode === 'formula');
          check(st && st.targets.includes('save.all') && st.btype === 'Morale', 'Conviction must emit Morale save.all formula block');
          const ev6 = RuleEngine.evaluateV3Entry(res.entry, { cl: 6 });
          const ev18 = RuleEngine.evaluateV3Entry(res.entry, { cl: 18 });
          check(ev6.modifiers?.[0]?.value === 3 && ev18.modifiers?.[0]?.value === 5, `Conviction eval mismatch: CL6=${ev6.modifiers?.[0]?.value}, CL18=${ev18.modifiers?.[0]?.value}`);
        }
      },
      {
        id: 'lesser-vigor', bp: 'spell', expectedCov: 'full',
        text: 'Lesser Vigor: The subject gains fast healing 1.',
        assert: (res) => {
          const fh = res.entry.effects.find(b => b.type === 'roll' && b.kind === 'Fast Healing');
          check(fh && fh.count === 1 && fh.die === 'flat', 'Lesser Vigor must emit Fast Healing 1 roll block');
          const ev = RuleEngine.evaluateV3Entry(res.entry, { cl: 1 });
          check(ev.defenses?.some(d => d.kind === 'fast_healing' && d.value === 1), 'Lesser Vigor eval must emit fast_healing defense = 1');
        }
      },
      {
        id: 'nerveskitter', bp: 'spell', expectedCov: 'full',
        text: 'Nerveskitter: Grants a +5 bonus on initiative checks.',
        assert: (res) => {
          check(res.entry.effects.some(b => b.type === 'stat' && b.targets.includes('initiative') && b.value === 5), 'Nerveskitter must emit +5 initiative');
        }
      },
      {
        id: 'assay-sr', bp: 'spell', expectedCov: 'full',
        text: "Assay Spell Resistance: You gain a +10 bonus on caster level checks to overcome a specific creature's spell resistance.",
        assert: (res) => {
          check(res.entry.effects.some(b => b.type === 'stat' && b.targets.includes('caster.spellPenetration') && b.value === 10), 'Assay SR must emit +10 caster.spellPenetration');
        }
      },
      {
        id: 'bite-werebear', bp: 'spell', expectedCov: 'full',
        text: 'Bite of the Werebear: You gain a +16 enhancement bonus to Strength, +2 to Dexterity, +8 to Constitution, and +7 enhancement bonus to natural armor, two claw attacks (1d8), and a bite attack (2d8).',
        assert: (res) => {
          const findAb = (t) => res.entry.effects.find(b => b.type === 'stat' && b.targets.includes(t));
          check(findAb('str')?.value === 16 && findAb('dex')?.value === 2 && findAb('con')?.value === 8 && findAb('ac.natural')?.value === 7,
            'Bite of the Werebear must split +16 Str, +2 Dex, +8 Con, +7 ac.natural');
          check(findAb('dex')?.btype === 'Enhancement' && findAb('con')?.btype === 'Enhancement',
            'Bite of the Werebear shorthand stats must inherit Enhancement bonus type');
          const nats = res.entry.effects.filter(b => b.type === 'attack' && b.attackMode === 'natural');
          check(nats.length === 2 && nats[0].weaponName === 'Claw' && nats[0].count === 2 && nats[0].dice === '1d8' && nats[1].weaponName === 'Bite' && nats[1].dice === '2d8',
            'Bite of the Werebear must emit 2x Claw (1d8) and 1x Bite (2d8) natural attacks');
        }
      },
      {
        id: 'sheltered-vitality', bp: 'spell', expectedCov: 'full',
        text: 'Sheltered Vitality: The subject gains immunity to fatigue, exhaustion, ability damage, and ability drain.',
        assert: (res) => {
          const imms = res.entry.effects.filter(b => b.type === 'defense' && b.mode === 'Immunity').map(b => b.what.toLowerCase());
          check(['fatigue', 'exhaustion', 'ability damage', 'ability drain'].every(w => imms.includes(w)),
            `Sheltered Vitality must emit all 4 immunities (got ${JSON.stringify(imms)})`);
        }
      },
      {
        id: 'heroics', bp: 'spell', expectedCov: 'none',
        text: 'Heroics: Grants the subject a single fighter bonus feat that it qualifies for.',
        assert: (res) => {
          check(res.hasRealMech === false && res.entry.effects.some(b => b.type === 'effect' && b.effectKind === 'rule'),
            'Heroics must safely fall back to rule block without fake numeric parsing');
        }
      },
      {
        id: 'recitation-full', bp: 'spell', expectedCov: 'full',
        text: 'Recitation: Allies within 60 ft. gain a +2 luck bonus to AC, on attack rolls, and on saving throws.',
        assert: (res) => {
          const st = res.entry.effects.find(b => b.type === 'stat');
          check(st && ['ac.luck', 'atk.all', 'save.all'].every(t => st.targets.includes(t)) && st.value === 2 && st.btype === 'Luck' && st.recipient === 'allies',
            'Recitation must emit all 3 targets (ac.luck, atk.all, save.all) +2 Luck with recipient="allies" and not split after ft.');
        }
      },
      {
        id: 'recitation-worship', bp: 'spell', expectedCov: 'partial',
        text: 'Recitation: Allies within 60 ft. gain a +2 luck bonus to AC, on attack rolls, and on saving throws (or +3 if they worship your deity).',
        assert: (res) => {
          const st = res.entry.effects.find(b => b.type === 'stat');
          check(st && ['ac.luck', 'atk.all', 'save.all'].every(t => st.targets.includes(t)) && st.recipient === 'allies',
            'Recitation with worship clause must preserve +2 Luck allies base and flag conditional +3 as partial');
        }
      },
      {
        id: 'resist-energy-mass', bp: 'spell', expectedCov: 'full',
        text: 'Resist Energy, Mass: Allies within 30 ft. gain energy resistance 10 against fire, cold, electricity, acid, or sonic (20 at CL 7th, 30 at CL 11th).',
        assert: (res) => {
          check(res.entry.choices?.some(c => c.key === 'energy'), 'Resist Energy, Mass must emit energy @Choice');
          const wh = res.entry.effects.find(b => b.type === 'when' && b.flow === 'if');
          check(wh && wh.branches.length === 3 && wh.branches.every(br => br.effects[0]?.recipient === 'allies'),
            'Resist Energy, Mass must emit 3-branch levelTier ladder with recipient="allies"');
          const casterEv = RuleEngine.evaluateV3Entry(Object.assign({}, res.entry, { choice: 'Fire' }), { cl: 11 });
          check((casterEv.tacticalBadges || []).some(bg => /Grants to allies/i.test(bg)), 'Resist Energy, Mass on caster must surface "Grants to allies" tacticalBadge');
          const allyProj = JSON.parse(JSON.stringify(res.entry));
          allyProj.effects[0].branches.forEach(br => br.effects.forEach(ef => { delete ef.recipient; }));
          allyProj.choice = 'Fire';
          const cl5 = RuleEngine.evaluateV3Entry(allyProj, { cl: 5 });
          const cl7 = RuleEngine.evaluateV3Entry(allyProj, { cl: 7 });
          const cl11 = RuleEngine.evaluateV3Entry(allyProj, { cl: 11 });
          check(cl5.defenses?.[0]?.value === 10 && cl7.defenses?.[0]?.value === 20 && cl11.defenses?.[0]?.value === 30 && cl11.defenses?.[0]?.target === 'fire',
            `Resist Energy, Mass tier eval mismatch: ${cl5.defenses?.[0]?.value}/${cl7.defenses?.[0]?.value}/${cl11.defenses?.[0]?.value}`);
        }
      },
      {
        id: 'heart-of-earth', bp: 'spell', expectedCov: 'full',
        text: 'Heart of Earth: You gain a +8 bonus on checks to resist bull rush, overrun, and trip, plus 2 temporary hit points per caster level (max 30). Discharge as immediate action for stoneskin (DR 10/adamantine).',
        assert: (res) => {
          check(res.entry.effects.some(b => b.type === 'stat' && b.targets.includes('cmd.stability') && b.value === 8),
            'Heart of Earth must emit +8 cmd.stability');
          const thp = res.entry.effects.find(b => b.type === 'roll' && b.kind === 'Temp HP' && b.scaling === 'perCL');
          check(thp && thp.amount === 2 && thp.max === 30, 'Heart of Earth must emit 2/CL max 30 Temp HP');
          check(!res.entry.effects.some(b => b.type === 'defense' && b.mode === 'DR'),
            'Heart of Earth discharge DR must NOT leak as passive top-level defense');
          check(res.entry.powers?.length === 1 && res.entry.powers[0].action === 'Immediate' && res.entry.powers[0].effects?.[0]?.mode === 'DR' && res.entry.powers[0].effects[0].value === 10,
            'Heart of Earth must extract Discharge DR 10/adamantine into inline Immediate power');
          const ev10 = RuleEngine.evaluateV3Entry(res.entry, { cl: 10 });
          const ev20 = RuleEngine.evaluateV3Entry(res.entry, { cl: 20 });
          check(RuleEngine.evaluateFormula(ev10.tempHpFormula, { cl: 10 }) === 20 && RuleEngine.evaluateFormula(ev20.tempHpFormula, { cl: 20 }) === 30,
            `Heart of Earth tempHpFormula eval mismatch: ${ev10.tempHpFormula}`);
        }
      },
      {
        id: 'dmg2-feycraft', bp: 'item_mod', expectedCov: 'full',
        text: 'Feycraft: Weapon deals damage as if one size category smaller, but you can use Weapon Finesse as if it were a light weapon. Armor reduces arcane spell failure chance by 5%.',
        assert: (res) => {
          check(res.entry.effects.some(b => b.type === 'stat' && b.targets.includes('weapon.damageDieStep') && b.value === -1),
            'Feycraft must emit weapon.damageDieStep = -1');
          check(res.entry.effects.some(b => b.type === 'stat' && b.mode === 'replaceStat' && b.swapTarget === 'atk.melee.abilityMod' && b.toStat === 'dex'),
            'Feycraft must emit Dex-to-melee replaceStat for Weapon Finesse');
          check(res.entry.effects.some(b => b.type === 'stat' && b.targets.includes('spell.asf') && b.value === -5),
            'Feycraft must emit spell.asf = -5');
        }
      },
      {
        id: 'false-life', bp: 'spell', expectedCov: 'full',
        text: 'False Life: Subject gains 1d10 temporary hit points +1 per caster level (max +10).',
        assert: (res) => {
          const thp = res.entry.effects.find(b => b.type === 'roll' && b.kind === 'Temp HP');
          check(thp && thp.count === 1 && thp.die === 'd10' && thp.scaling === 'perCL' && thp.max === 10,
            'False Life must emit 1d10 + 1/CL max 10 Temp HP');
        }
      },
      {
        id: 'flat-temp-hp', bp: 'spell', expectedCov: 'full',
        text: 'Aid Ward: Target gains 15 temporary hit points.',
        assert: (res) => {
          const thp = res.entry.effects.find(b => b.type === 'roll' && b.kind === 'Temp HP');
          check(thp && thp.die === 'flat' && thp.count === 15, 'Flat Temp HP must emit die="flat", count=15 (not d1)');
          const ev = RuleEngine.evaluateV3Entry(res.entry, { cl: 5 });
          check(ev.tempHpFormula === '15', `Flat Temp HP eval mismatch: ${ev.tempHpFormula}`);
        }
      },
      {
        id: 'empower-slotadj', bp: 'feat', expectedCov: 'full',
        text: 'Empower Spell: All variable, numeric effects of an empowered spell are increased by one-half. An empowered spell uses up a spell slot two levels higher than the spell’s actual level.',
        assert: (res) => {
          const c = res.entry.effects.find(b => b.type === 'carrier' && b.carrierMode === 'metamagic');
          check(c && c.slotAdj === 2 && c.maxSpellLvl === undefined && c.transform === 'empower',
            'Metamagic carrier must emit slotAdj (not maxSpellLvl)');
        }
      },
      {
        id: 'sudden-empower', bp: 'feat', expectedCov: 'full',
        text: 'Sudden Empower: Once per day, you can apply the effects of Empower Spell without increasing the spell level.',
        assert: (res) => {
          const c = res.entry.effects.find(b => b.type === 'carrier' && b.carrierMode === 'metamagic');
          check(c && c.costMode === 'sudden' && c.uses === 1 && c.transform === 'empower',
            'Sudden metamagic must emit costMode="sudden" and uses=1');
        }
      },
      {
        id: 'primal-speed', bp: 'spell', expectedCov: 'full',
        text: 'Primal Speed: You gain a +5 resistance bonus on Reflex saves and a +10 enhancement bonus to speed.',
        assert: (res) => {
          check(res.entry.effects.some(b => b.targets?.includes('save.ref') && b.value === 5 && b.btype === 'Resistance')
            && res.entry.effects.some(b => b.targets?.includes('speed.land') && b.value === 10 && b.btype === 'Enhancement'),
            'Primal Speed must emit save.ref +5 Resistance and speed.land +10 Enhancement');
        }
      },
      {
        id: 'multi-save-fort-ref', bp: 'feat', expectedCov: 'full',
        text: 'Agile Endurance: You gain a +2 sacred bonus on Fortitude and Reflex saves.',
        assert: (res) => {
          const st = res.entry.effects.find(b => b.type === 'stat');
          check(st && st.targets.includes('save.fort') && st.targets.includes('save.ref') && !st.targets.includes('save.will') && st.value === 2,
            'Specific Fortitude and Reflex save phrase must emit both save.fort and save.ref without save.will');
        }
      },
      {
        id: 'neg-fast-heal-dr', bp: 'spell', expectedCov: 'none',
        text: 'Bane Ward: This effect does not grant fast healing 5 and attacks bypass DR 10/adamantine.',
        assert: (res) => {
          check(res.hasRealMech === false, 'Negative fast healing & bypass DR phrase must produce zero false blocks');
        }
      },
      {
        id: 'abbrev-aura', bp: 'spell', expectedCov: 'full',
        text: 'Aura of Valor: Allies within 30 ft. gain a +1 morale bonus on attack rolls and saving throws against fear.',
        assert: (res) => {
          check(res.entry.effects.some(b => b.type === 'when' && b.branches?.[0]?.effects?.[0]?.recipient === 'allies'),
            'Abbreviation 30 ft. must stay intact and propagate recipient="allies" through when-wrapped block');
        }
      },
      {
        id: 'divine-favor-per', bp: 'spell', expectedCov: 'full',
        text: 'Battle Blessing: Grants a +1 luck bonus on attack and weapon damage rolls per three caster levels (at least +1, maximum +3 at 9th level).',
        assert: (res) => {
          const st = res.entry.effects.find(b => b.type === 'stat' && b.mode === 'perCL');
          check(st && st.targets.includes('atk.all') && st.targets.includes('dmg.all') && st.per === 3 && st.max === 3,
            '"per three caster levels ... at 9th level" must parse perCL bonus cleanly');
        }
      },
      {
        id: 'caltrops-fp', bp: 'spell', expectedCov: 'none',
        text: 'Caltrops: A target wearing shoes or other footwear gains a +2 armor bonus to Armor Class (which does count). A giant centipede might be immune to their attacks.',
        assert: (res) => {
          const hasArmorAc = res.entry.effects.some(b => b.type === 'stat' && Array.isArray(b.targets) && b.targets.includes('ac.armor'));
          const hasImm = res.entry.effects.some(b => b.type === 'defense' && b.mode === 'Immunity');
          check(!hasArmorAc && !hasImm, 'Caltrops enemy footwear AC and "immune to their attacks" must not leak into effects[]');
        }
      },
      {
        id: 'vertigo-fp', bp: 'spell', expectedCov: 'partial',
        text: 'Vertigo: While affected, the subject also takes a -2 penalty on attack rolls and saving throws. Airborne creatures receive a +4 bonus on saving throws against this spell.',
        assert: (res) => {
          const flatList = [];
          (res.entry.effects || []).forEach((b) => {
            if (b.type === 'when') (b.branches || []).forEach(br => (br.effects || []).forEach(ef => flatList.push(ef)));
            else flatList.push(b);
          });
          check(flatList.some(b => b.type === 'stat' && b.value === -2) && !flatList.some(b => b.type === 'stat' && b.value === 4),
            'Vertigo must keep -2 penalty and reject enemy +4 save bonus "against this spell"');
        }
      },
      {
        id: 'aiming-target', bp: 'spell', expectedCov: 'full',
        text: 'Aiming at the Target: Gives you a +10 circumstance bonus on Concentration checks you make to maintain concentration on the other spell, and its effect lasts as long as you concentrate.',
        assert: (res) => {
          const flatList = [];
          (res.entry.effects || []).forEach((b) => {
            if (b.type === 'when') (b.branches || []).forEach(br => (br.effects || []).forEach(ef => flatList.push(ef)));
            else flatList.push(b);
          });
          check(flatList.some(b => b.type === 'stat' && b.targets?.includes('skill.concentration') && b.value === 10 && b.btype === 'Circumstance'),
            'Aiming at the Target must emit +10 Circumstance bonus on skill.concentration');
        }
      },
      {
        id: 'energy-surge-greater', bp: 'spell', expectedCov: 'full',
        text: 'Energy Surge, Greater: The attack deals an extra 3d6 points of energy damage.',
        assert: (res) => {
          const roll = res.entry.effects.find(b => b.type === 'roll' && b.kind === 'Damage');
          check(roll && roll.count === 3 && roll.die === 'd6' && roll.dmgType === 'Energy',
            'Energy Surge, Greater must emit 3d6 Energy damage roll');
        }
      }
    ];

    expandedSuite.forEach((tc) => {
      const res = RuleEngine.scribeRuleText(tc.text, { blueprint: tc.bp });
      check(res && res.coverage === tc.expectedCov, `${tc.id}: expected coverage="${tc.expectedCov}", got "${res?.coverage}" (unparsed: ${JSON.stringify(res?.mechanicalUnparsedClauses)})`);
      check(findKeysDeep(res.entry, BANNED_ANYWHERE, tc.id).length === 0, `${tc.id}: emitted banned V2 keys`);
      const vErrs = validate('RuleMasterEntryV3', res.entry, tc.id);
      check(vErrs.length === 0, `${tc.id}: schema error ${vErrs.join('; ')}`);
      condWalk(res.entry, tc.id, '');
      tc.assert(res);
      const e1 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(res.entry))));
      const e2 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(e1))));
      check(deepEqual(e1, e2), `${tc.id}: Scribe -> Rule Crafter round-trip not idempotent`);
    });

    // Latency check across 200 loops * 22 rules = 4,400 parses (must stay < 1.0 ms/rule)
    const benchLoops = 200;
    const t0 = Date.now();
    for (let i = 0; i < benchLoops; i++) {
      for (let j = 0; j < expandedSuite.length; j++) {
        RuleEngine.scribeRuleText(expandedSuite[j].text, { blueprint: expandedSuite[j].bp });
      }
    }
    const totalCalls = benchLoops * expandedSuite.length;
    const avgMsPerRule = (Date.now() - t0) / totalCalls;
    check(avgMsPerRule < 1.0, `scribeRuleText average latency ${avgMsPerRule.toFixed(3)}ms/rule exceeded 1.0ms ceiling`);

    // ForgeSandbox concentration cap round-trip check
    const concProbe = {
      schemaVersion: 3,
      id: 'spl-conc-cap-probe',
      blueprint: 'spell',
      name: 'Concentration Cap Probe',
      type: 'Spell',
      spell: { system: 'spell', classLevels: [{ class: 'Wizard', level: 2 }], school: 'Abjuration', descriptors: [], components: ['S'] },
      delivery: { action: 'Immediate', castingTime: '1 immediate action', range: 'Personal', area: null, target: 'You', attack: 'none', spellResistance: 'No' },
      lifecycle: { usage: { mode: 'spellSlot', slotLevel: 2 }, duration: 'concentration', durationText: 'Concentration, up to 20 minutes; see text', dismissible: false },
      effects: []
    };
    const ce1 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(concProbe))));
    const ce2 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(ce1))));
    check(deepEqual(ce1, ce2), 'Concentration cap probe must be ForgeSandbox round-trip idempotent');
    check(ce1.lifecycle.duration === 'concentration' && /up to 20 minutes/i.test(ce1.lifecycle.durationText),
      `ForgeSandbox must preserve concentration cap text (got "${ce1.lifecycle.durationText}")`);

    // Clean OGL Domain spellLadder refId integrity & ForgeSandbox round-trip regression checks (with compact inline V3 probes)
    const domsAll = readJson(path.join(ROOT, 'database', 'srd_domains.json'));
    const coreSpells = readJson(path.join(ROOT, 'database', 'srd_spells.json'));
    const validSpellIds = new Set(coreSpells.map(s => s.id));
    const unresolvedDomRefs = [];
    domsAll.forEach((d) => {
      (d.grants?.spellLadder || []).forEach((r) => {
        if (!validSpellIds.has(r.refId)) unresolvedDomRefs.push(`${d.id}:${r.refId}`);
      });
    });
    check(unresolvedDomRefs.length === 0, `C4: 0 unresolved OGL domain spellLadder refIds expected (got ${unresolvedDomRefs.join(', ')})`);

    const idxObj = readJson(path.join(ROOT, 'database', 'srd_index.json'));
    const staleBytes = Object.entries(idxObj.chunks || {}).filter(([fn, meta]) => {
      const fp = path.join(ROOT, 'database', fn);
      return fs.existsSync(fp) && meta.bytes !== fs.statSync(fp).size;
    }).map(([fn]) => fn);
    check(staleBytes.length === 0, `M1: srd_index.json chunk bytes must match disk (${staleBytes.join(', ')})`);
    check(idxObj.index.length === idxObj.totalEntries && idxObj.index.length === 3600
      && !idxObj.index.some(r => r && (r.id === 'enh-dmg2-fortifying-defense' || r.id === 'enh-dmg2-air-elemental-power')),
      `Clean OGL index count must match totalEntries === 3600 (total=${idxObj.totalEntries}, index=${idxObj.index.length})`);

    // Inline Canonical V3 ForgeSandbox round-trip probes (itemModifier, cost/flatCost, modes[], zero bogus trigger/Morale)
    const inlineForgeProbes = [
      {
        schemaVersion: 3, id: 'enh-test-feycraft-armor', blueprint: 'item_mod', name: 'Feycraft (Armor/Shield)', type: 'Enhancement',
        cost: 500, targetType: 'Armor', appliesTo: 'armor+shield', enhIncrease: 0, flatCost: 500,
        itemModifier: { kind: 'template', appliesTo: 'armor+shield', costMode: 'gp', enhancementIncrease: 0, flatGp: 500, keen: false, weightMult: 0.9, asfDelta: -5, asfMin: 0, hardnessDelta: -1, hpDelta: -5 },
        effects: [{ type: 'when', flow: 'while', branches: [{ condKind: 'situational', condText: 'Bluff checks made to deceive another creature with words', effects: [{ type: 'stat', targets: ['skill.bluff'], mode: 'flat', value: 1, btype: 'Untyped' }] }] }]
      },
      {
        schemaVersion: 3, id: 'enh-test-hellforged-armor', blueprint: 'item_mod', name: 'Hellforged (Armor/Shield)', type: 'Enhancement',
        cost: 1000, targetType: 'Armor', appliesTo: 'armor+shield', enhIncrease: 0, flatCost: 1000,
        itemModifier: { kind: 'template', appliesTo: 'armor+shield', costMode: 'gp', enhancementIncrease: 0, flatGp: 1000, keen: false, hardnessDelta: 1, hpDelta: 5, maxDexDelta: -1, acpDelta: 1, acpMin: -1, asfDelta: 5, asfMin: 5 },
        effects: [
          { type: 'when', flow: 'while', branches: [{ condKind: 'situational', condText: 'while adjacent to an ally', effects: [{ type: 'stat', targets: ['ac.total'], mode: 'flat', value: 1, btype: 'Untyped' }] }] },
          { type: 'when', flow: 'while', branches: [{ condKind: 'state', condText: 'alignment:good', effects: [{ type: 'stat', targets: ['atk.all'], mode: 'flat', value: -1, btype: 'Penalty' }] }] }
        ]
      },
      {
        schemaVersion: 3, id: 'mi-test-battledance', blueprint: 'wondrous', name: 'Slippers of Battledancing Test', type: 'MagicItem',
        slot: 'Feet', cost: 33750, weight: 1, item: { subtype: 'Wondrous', slot: 'Feet', consumable: false, price: 33750, casterLevel: 7 },
        effects: [{ type: 'when', flow: 'while', branches: [{ condKind: 'state', condText: 'lightOrNoArmor', effects: [{ type: 'stat', targets: ['speed.land'], mode: 'flat', value: 10, btype: 'Enhancement' }] }] }],
        modes: [{ id: 'off', label: 'Standard', effects: [] }, { id: 'battledance', label: 'Battledancing', effects: [{ type: 'when', flow: 'while', branches: [{ condKind: 'state', condText: 'lightOrNoArmor', effects: [{ type: 'stat', targets: ['atk.melee.abilityMod'], mode: 'replaceStat', swapTarget: 'atk.melee.abilityMod', subOp: 'max', fromStat: 'str', toStat: 'cha', swapScope: 'one_handed_or_light' }] }] }] }]
      }
    ];
    for (const probeEntry of inlineForgeProbes) {
      const f1 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(probeEntry))));
      const f2 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(f1))));
      check(deepEqual(f1, f2), `Forge round-trip f1==f2 failed for ${probeEntry.id}`);
      if (probeEntry.itemModifier) {
        const normIm = (m) => Object.keys(m).sort().reduce((acc, k) => {
          if ((k === 'enhancementIncrease' || k === 'flatGp' || k === 'keen') && (m[k] === 0 || m[k] === false)) return acc;
          acc[k] = m[k];
          return acc;
        }, {});
        check(deepEqual(normIm(f1.itemModifier), normIm(probeEntry.itemModifier)) && f1.cost === probeEntry.cost && f1.flatCost === probeEntry.flatCost,
          `C1: Forge must losslessly preserve itemModifier & cost on f0->f1 for ${probeEntry.id}`);
      }
      const f1Str = JSON.stringify(f1);
      if (probeEntry.id === 'enh-test-hellforged-armor' || probeEntry.id === 'mi-test-battledance') {
        check(!f1Str.includes('"trigger":"activate"') && !f1Str.includes('"btype":"Morale"'),
          `M4: Forge must not inject trigger:"activate" or btype:"Morale" on ${probeEntry.id}`);
      }
    }

    // M1: Canonical D&D 3.5e stepWeaponDamageDice & stepWeaponDie single-source progression checks (DMG p. 28)
    const rsDnd35 = RuleEngine.getActiveRuleset({ ruleset: 'dnd35' });
    check(Boolean(rsDnd35 && typeof rsDnd35.stepWeaponDamageDice === 'function')
      && rsDnd35.stepWeaponDamageDice('1d10', 1) === '2d8'
      && rsDnd35.stepWeaponDamageDice('2d8', -1) === '1d10'
      && rsDnd35.stepWeaponDamageDice('2d6', 1) === '3d6'
      && rsDnd35.stepWeaponDamageDice('3d6', -1) === '2d6'
      && rsDnd35.stepWeaponDamageDice('1d10', -1) === '1d8'
      && rsDnd35.stepWeaponDamageDice('1d8', -1) === '1d6'
      && rsDnd35.stepWeaponDamageDice('1d6', -1) === '1d4'
      && RuleEngine.stepWeaponDie('1d10', 1) === '2d8'
      && RuleEngine.stepWeaponDie('2d8', -1) === '1d10',
      'M1: Ruleset.stepWeaponDamageDice & RuleEngine.stepWeaponDie must follow single-source D&D 3.5e DMG p.28 progression');

    // Spell Crafter & Learn Modal visibility regression ("Indomitability" blueprint:'spell' without type)
    const sanSpell = RuleEngine.sanitizeV3Entry({ schemaVersion: 3, id: 'spl-indom-probe', blueprint: 'spell', name: 'Indomitability', spell: { system: 'spell', school: 'Abjuration', classLevels: [{ class: 'Sor/Wiz', level: 5 }] }, effects: [] });
    const sanMan = RuleEngine.sanitizeV3Entry({ schemaVersion: 3, id: 'mnv-probe', blueprint: 'spell', name: 'Steel Wind', spell: { system: 'maneuver', maneuverType: 'Strike', discipline: 'Iron Heart', level: 1 }, effects: [] });
    const sanStance = RuleEngine.sanitizeV3Entry({ schemaVersion: 3, id: 'stnc-probe', blueprint: 'spell', name: 'Punishing Stance', spell: { system: 'maneuver', maneuverType: 'Stance', discipline: 'Iron Heart', level: 1 }, effects: [] });
    const sanPower = RuleEngine.sanitizeV3Entry({ schemaVersion: 3, id: 'pwr-probe', blueprint: 'spell', name: 'Vigor', spell: { system: 'psionic', discipline: 'Psychometabolism', level: 1 }, effects: [] });
    check(sanSpell.type === 'Spell' && sanMan.type === 'Maneuver' && sanStance.type === 'Stance' && sanPower.type === 'Power',
      `sanitizeV3Entry must backfill type for blueprint:"spell" entries (got ${sanSpell.type}/${sanMan.type}/${sanStance.type}/${sanPower.type})`);

    Forge.setBlueprint('spell');
    Forge.state.entry.name = 'Indomitability';
    Forge.state.entry.spell.system = 'spell';
    Forge.state.entry.spell.school = 'Abjuration';
    Forge.state.entry.spell.classes = [{ cls: 'Sorcerer', lvl: 5 }, { cls: 'Wizard', lvl: 5 }];
    const forgedSpell = Forge.exportEntry(Forge.state.entry);
    check(forgedSpell.blueprint === 'spell' && forgedSpell.type === 'Spell',
      `Forge.exportEntry must emit type:"Spell" for blueprint:"spell", got ${JSON.stringify({ blueprint: forgedSpell.blueprint, type: forgedSpell.type })}`);
    Forge.state.entry.spell.system = 'maneuver';
    Forge.state.entry.spell.maneuverType = 'Stance';
    const forgedStance = Forge.exportEntry(Forge.state.entry);
    check(forgedStance.type === 'Stance', `Forge.exportEntry must emit type:"Stance" for maneuverType:"Stance", got ${forgedStance.type}`);

    const rmSrcModal = fs.readFileSync(path.join(ROOT, 'rule_master.js'), 'utf8');
    const vmMod = require('vm');
    const rmCtxMod = { window: {}, globalThis: {}, URLSearchParams, console, RuleEngine, localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} }, document: { readyState: 'loading', getElementById: () => null, querySelectorAll: () => [], addEventListener: () => {} } };
    rmCtxMod.window = rmCtxMod; rmCtxMod.self = rmCtxMod;
    vmMod.createContext(rmCtxMod);
    vmMod.runInContext(rmSrcModal, rmCtxMod);
    const enfMissing = rmCtxMod.RuleMaster._enforceCategoryChassis({ schemaVersion: 3, id: 'spl-indom-enf', blueprint: 'spell', name: 'Indomitability', effects: [] }, 'Spell');
    const enfSchoolType = rmCtxMod.RuleMaster._enforceCategoryChassis({ schemaVersion: 3, id: 'spl-indom-sch', blueprint: 'spell', name: 'Indomitability', type: 'Abjuration', effects: [] }, 'Spell');
    check(enfMissing.type === 'Spell' && enfMissing.spell?.system === 'spell' && enfSchoolType.type === 'Spell',
      `_enforceCategoryChassis must enforce type:"Spell" even when type is missing or school-named (got ${enfMissing.type}, ${enfSchoolType.type})`);

    // Uncapped perCL regression (Ring of Health: +3 hp per lvl without max limit)
    const uncappedSan = RuleEngine.sanitizeV3Entry({
      schemaVersion: 3, id: 'mi-ring-of-health-uncapped', blueprint: 'wondrous', name: 'Ring of Health',
      effects: [{ type: 'stat', targets: ['hp.max'], mode: 'perCL', value: 3, per: 1, btype: 'Untyped' }]
    }, { defaultBlueprint: 'wondrous' });
    check(uncappedSan.effects[0].max === undefined && uncappedSan.effects[0].min === 0,
      `sanitizeV3Entry must NOT invent max on uncapped perCL stat block, got ${JSON.stringify(uncappedSan.effects[0])}`);
    const uncappedHpDeltas = [1, 6, 9, 12, 18].map((cl) => {
      const sheet = RuleEngine.deriveSheet({ schemaVersion: 3, level: cl, bab: 1, abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, buffs: [Object.assign({ active: true, enabled: true, casterLevel: cl }, uncappedSan)] }, []);
      return sheet.lego && sheet.lego.hpBonus;
    });
    check(JSON.stringify(uncappedHpDeltas) === JSON.stringify([3, 18, 27, 36, 54]),
      `Uncapped perCL +3 hp/CL must scale linearly [3,18,27,36,54] without capping at 20, got ${JSON.stringify(uncappedHpDeltas)}`);
    const uncappedForgeSamples = Forge.evalPerCLSamples({ base: 0, value: 3, per: 1, start: 0, min: 0, max: '' });
    check(Array.isArray(uncappedForgeSamples) && JSON.stringify(uncappedForgeSamples.map((x) => x.val)) === JSON.stringify([3, 9, 18, 27, 36, 54]),
      `Forge.evalPerCLSamples uncapped must yield [3,9,18,27,36,54], got ${JSON.stringify(uncappedForgeSamples)}`);
    const uncappedRt = Forge.exportEntry(Forge.fromCanonicalV3(uncappedSan));
    const uncappedRt2 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(uncappedRt))));
    check(uncappedRt.effects[0].max === undefined && uncappedRt2.effects[0].max === undefined && uncappedRt.effects[0].formula === 'floor(@cl/1)*3',
      `Uncapped perCL must omit max across Forge round-trip, got ${JSON.stringify(uncappedRt.effects[0])}`);
    const uncappedScribe = RuleEngine.scribeRuleText('Vitality Amulet: Grants a +1 untyped bonus on attack rolls per three caster levels.', { blueprint: 'wondrous' });
    const uncappedScribeBlk = uncappedScribe.entry.effects.find((b) => b.type === 'stat' && b.mode === 'perCL');
    check(uncappedScribeBlk && uncappedScribeBlk.max === undefined,
      `scribeRuleText must omit max when no cap is stated, got ${JSON.stringify(uncappedScribeBlk)}`);
    const cappedBarkRt = Forge.exportEntry(Forge.fromCanonicalV3({
      schemaVersion: 3, id: 'spl-bark-cap-rt', blueprint: 'spell', name: 'Barkskin Cap Probe',
      effects: [{ type: 'stat', targets: ['ac.natural'], mode: 'perCL', base: 2, value: 1, per: 3, start: 3, min: 2, max: 5, btype: 'Natural Armor Enhancement' }]
    }));
    check(cappedBarkRt.effects[0].max === 5 && /clamp\(/.test(cappedBarkRt.effects[0].formula),
      `Explicit capped perCL must keep max:5 and clamp(), got ${JSON.stringify(cappedBarkRt.effects[0])}`);

    // Item / Equipment blueprint preservation regression (Collor of Pain)
    check(rmCtxMod.RuleMaster._mapCategoryToBlueprint('Equipment') === 'wondrous',
      'RuleMaster._mapCategoryToBlueprint("Equipment") must return "wondrous"');
    const enfCollor = rmCtxMod.RuleMaster._enforceCategoryChassis({
      schemaVersion: 3, id: 'feat-collor-of-pain', blueprint: 'feat', name: 'Collor of Pain', type: 'Feat', effects: []
    }, 'Equipment');
    check(enfCollor.blueprint === 'wondrous' && enfCollor.type === 'Wondrous Item' && Boolean(enfCollor.item),
      `_enforceCategoryChassis("Equipment") must upgrade feat->wondrous with item chassis, got ${JSON.stringify(enfCollor)}`);
    const enfWeaponKeep = rmCtxMod.RuleMaster._enforceCategoryChassis({
      schemaVersion: 3, id: 'wpn-flaming-sword', blueprint: 'weapon', name: 'Flaming Sword', type: 'Weapon', effects: []
    }, 'Equipment');
    check(enfWeaponKeep.blueprint === 'weapon' && enfWeaponKeep.type === 'Weapon',
      `_enforceCategoryChassis("Equipment") must preserve weapon blueprint, got ${JSON.stringify(enfWeaponKeep)}`);
    check(rmCtxMod.RuleMaster._inferFreeTextBlueprint('Collor of Pain: Melee weapons cause +2d8 damage to living targets').blueprint === 'wondrous'
      && rmCtxMod.RuleMaster._inferFreeTextBlueprint('ring of healt: +3 hp per lvl').blueprint === 'wondrous',
      'RuleMaster._inferFreeTextBlueprint must classify magic item titles (Collor of Pain, ring of healt) as wondrous');

    // 2-Layer Character-Sheet Context Propagation regressions (Claude-audited)
    check(Boolean(rmCtxMod.RuleMaster.SEARCH_CATEGORY_TYPES['Equipment'])
      && Boolean(rmCtxMod.RuleMaster.SEARCH_CATEGORY_TYPES['Potion'])
      && Boolean(rmCtxMod.RuleMaster.SEARCH_CATEGORY_TYPES['Augment Crystal'])
      && Boolean(rmCtxMod.RuleMaster.SEARCH_CATEGORY_TYPES['Buff'])
      && rmCtxMod.RuleMaster.entryMatchesSearchCategory({ type: 'Spell', blueprint: 'spell' }, 'Equipment') === false
      && rmCtxMod.RuleMaster.entryMatchesSearchCategory({ type: 'Wondrous Item', blueprint: 'wondrous' }, 'Magic Item') === true,
      'SEARCH_CATEGORY_TYPES must cover Equipment/Potion/Augment Crystal/Buff and reject Spells under Equipment');
    const buffPromptTxt = rmCtxMod.RuleMaster.buildTargetedAiPrompt('Blessing of Speed: +2 dodge AC', 'Buff');
    check(buffPromptTxt.includes('"blueprint": "buff"') && buffPromptTxt.includes('"type": "Buff"') && !buffPromptTxt.includes('Category: "Condition"'),
      'buildTargetedAiPrompt("Buff") must use dedicated positive Buff prompt, not Condition/Penalty');
    const potionPromptTxt = rmCtxMod.RuleMaster.buildTargetedAiPrompt('Potion of Haste', 'Potion');
    check(potionPromptTxt.includes('"consumable": true') && potionPromptTxt.includes('"Potion / Oil"') && potionPromptTxt.includes('"type": "Potion"'),
      'buildTargetedAiPrompt("Potion") must emit consumable:true and Potion / Oil subtype');
    const armorShieldPromptTxt = rmCtxMod.RuleMaster.buildTargetedAiPrompt('Mithral Breastplate', 'Armor / Shield');
    check(armorShieldPromptTxt.includes('"type": "Armor"') && !armorShieldPromptTxt.includes('"type": "MagicItem"'),
      'buildTargetedAiPrompt("Armor / Shield") must emit type:"Armor", not MagicItem');
    const enfArmorBoth = rmCtxMod.RuleMaster._enforceCategoryChassis({ schemaVersion: 3, id: 'arm-chain-p', blueprint: 'feat', name: 'Mithral Chain', type: 'Feat', effects: [] }, 'Armor / Shield');
    const enfShieldOnly = rmCtxMod.RuleMaster._enforceCategoryChassis({ schemaVersion: 3, id: 'shd-heavy-p', blueprint: 'feat', name: 'Heavy Steel Shield', type: 'Feat', effects: [] }, 'Shield');
    const enfBuffOnly = rmCtxMod.RuleMaster._enforceCategoryChassis({ schemaVersion: 3, id: 'buff-speed-p', blueprint: 'feat', name: 'Blessing of Speed', type: 'Feat', effects: [] }, 'Buff');
    check(enfArmorBoth.blueprint === 'armor' && enfArmorBoth.type === 'Armor'
      && enfShieldOnly.blueprint === 'armor' && enfShieldOnly.type === 'Shield'
      && enfBuffOnly.blueprint === 'buff' && enfBuffOnly.type === 'Buff',
      `_enforceCategoryChassis mismatch: armorBoth=${JSON.stringify(enfArmorBoth.type)} shield=${JSON.stringify(enfShieldOnly.type)} buff=${JSON.stringify(enfBuffOnly.type)}`);
    check(Forge.resolveSlotKeyToBodySlot('neck') === 'Neck'
      && Forge.resolveSlotKeyToBodySlot('ring1') === 'Ring'
      && Forge.resolveSlotKeyToBodySlot('boots') === 'Feet / Boots'
      && Forge.resolveSlotKeyToBodySlot('shoulders') === 'Shoulders / Cloak'
      && Forge.resolveSlotKeyToBodySlot('body') === ''
      && Forge.resolveSlotKeyToBodySlot('armor') === ''
      && Forge.resolveSlotKeyToBodySlot('mainHand') === '',
      'Forge.resolveSlotKeyToBodySlot must map wearable wondrous slots and leave body/armor/mainHand untouched');

    // Pure V3 Collar of Pain weapon damage rider & Modifiers (Melee) separation regressions
    const collarExplicit = {
      schemaVersion: 3, id: 'crafted_item_collar_pain_explicit', blueprint: 'wondrous', name: 'Collar of Pain', type: 'wondrous',
      text: 'This collar causes melee weapons wielded by the wearer to deal an additional 2d8 points of damage to living targets.',
      item: { subtype: 'wondrous', slot: 'Slotless', consumable: false, price: 50000, casterLevel: 12 },
      effects: [{ type: 'roll', kind: 'Damage', scaling: 'flat', count: 2, die: 'd8', flat: 0, dmgType: 'Untyped', combatScope: 'melee', condition: 'vs. Living' }],
      powers: []
    };
    const collarNoScope = {
      ...collarExplicit,
      id: 'crafted_item_collar_pain_noscope',
      effects: [{ type: 'roll', kind: 'Damage', scaling: 'flat', count: 2, die: 'd8', flat: 0, dmgType: 'Untyped', condition: 'vs. Living' }]
    };
    {
      const charCol = { schemaVersion: 3, level: 10, bab: 10, abilities: { str: 14, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, gearPool: [collarExplicit], bodySlots: {} };
      const meleeEvalOff = RuleEngine.evaluateWeaponAttack(charCol, { id: 'wpn-longsword', name: 'Longsword', category: 'Martial', handedness: 'One-Handed', dice: '1d8', dmgType: 'Slashing' });
      const colPart = (meleeEvalOff.situationalDamageParts || []).find((p) => p.source === 'Collar of Pain' && p.dice === '2d8');
      check(Boolean(colPart) && colPart.condition === 'vs. Living' && !meleeEvalOff.diceFormula.includes('2d8'),
        `Collar of Pain (combatScope:"melee") must surface as toggleable situational rider on melee weapon (got ${JSON.stringify(meleeEvalOff.situationalDamageParts)})`);
      const meleeEvalOn = RuleEngine.evaluateWeaponAttack(charCol, { id: 'wpn-longsword', name: 'Longsword', category: 'Martial', handedness: 'One-Handed', dice: '1d8', dmgType: 'Slashing' }, { activeRiders: [colPart.riderId] });
      check(meleeEvalOn.diceFormula.includes('2d8'),
        `Collar of Pain (combatScope:"melee") when toggled active must add 2d8 to melee diceFormula (got ${meleeEvalOn.diceFormula})`);
      const rangedEval = RuleEngine.evaluateWeaponAttack(charCol, { id: 'wpn-longbow', name: 'Longbow', category: 'Martial', handedness: 'Ranged', isRanged: true, rangeIncrement: 100, dice: '1d8', dmgType: 'Piercing' }, { grip: 'Ranged' });
      check(!(rangedEval.situationalDamageParts || []).some((p) => p.source === 'Collar of Pain'),
        'Collar of Pain (combatScope:"melee") must NOT apply to ranged weapons');
    }
    {
      const charNoScope = { schemaVersion: 3, level: 10, bab: 10, abilities: { str: 14, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, gearPool: [collarNoScope], bodySlots: {} };
      const meleeNs = RuleEngine.evaluateWeaponAttack(charNoScope, { id: 'wpn-longsword', name: 'Longsword', category: 'Martial', handedness: 'One-Handed', dice: '1d8', dmgType: 'Slashing' });
      const rangedNs = RuleEngine.evaluateWeaponAttack(charNoScope, { id: 'wpn-longbow', name: 'Longbow', category: 'Martial', handedness: 'Ranged', isRanged: true, rangeIncrement: 100, dice: '1d8', dmgType: 'Piercing' }, { grip: 'Ranged' });
      check((meleeNs.situationalDamageParts || []).some((p) => p.source === 'Collar of Pain')
        && (rangedNs.situationalDamageParts || []).some((p) => p.source === 'Collar of Pain'),
        'Pure V3 roll without combatScope must default to "both" with zero description-text regex scraping');
    }
    // Pure V3 item active ability classifier checks
    check(RuleEngine.classifyV3ItemActiveAbility({ schemaVersion: 3, id: 'mi-roh', name: 'Ring of Health', blueprint: 'wondrous', effects: [{ type: 'stat', targets: ['hp.max'], mode: 'perCL', value: 3, per: 1, btype: 'Untyped' }], powers: [] }) === null,
      'Ring of Health (passive V3) must NOT classify as an active combat pin');
    check(RuleEngine.classifyV3ItemActiveAbility(collarExplicit) === null,
      'Collar of Pain (passive V3 weapon rider) must NOT classify as an active combat pin');
    const circletCls = RuleEngine.classifyV3ItemActiveAbility({
      schemaVersion: 3, id: 'mi-circlet', name: 'Circlet of Rapid Casting', blueprint: 'wondrous',
      charges: { current: 3, max: 3 },
      effects: [{ type: 'carrier', carrierMode: 'metamagic', costMode: 'rod', transform: 'quicken', uses: 3 }],
      powers: []
    });
    check(circletCls && circletCls.category === 'offense_spell' && circletCls.badge === '3/day',
      `Circlet of Rapid Casting must classify as offense_spell with "3/day", got ${JSON.stringify(circletCls)}`);
    const nofCls = RuleEngine.classifyV3ItemActiveAbility({
      schemaVersion: 3, id: 'mi-nof', name: 'Necklace of Fireballs', blueprint: 'wondrous', effects: [],
      powers: [{ id: 'pw-1', action: 'Standard', save: { type: 'Reflex', effect: 'Half' }, effects: [{ type: 'roll', kind: 'Damage', count: 5, die: 'd6', dmgType: 'Fire' }] }]
    });
    check(nofCls && nofCls.category === 'offense_spell' && nofCls.badge === '5d6',
      `Necklace of Fireballs must classify as offense_spell with "5d6", got ${JSON.stringify(nofCls)}`);
    const defItemCls = RuleEngine.classifyV3ItemActiveAbility({
      schemaVersion: 3, id: 'mi-def', name: 'Ward Charm', blueprint: 'wondrous', effects: [],
      powers: [{ id: 'pw-def', action: 'Immediate', usage: { mode: 'perDay', uses: 2 }, effects: [{ type: 'defense', mode: 'DR', what: '-', value: 5 }] }]
    });
    check(defItemCls && defItemCls.category === 'defense' && defItemCls.badge === '2/day',
      `Defensive active item must classify as defense with "2/day", got ${JSON.stringify(defItemCls)}`);
    const meleeItemCls = RuleEngine.classifyV3ItemActiveAbility({
      schemaVersion: 3, id: 'mi-melee', name: 'Gauntlets of Fury', blueprint: 'wondrous', effects: [],
      powers: [{ id: 'pw-m', action: 'Swift', combatScope: 'melee', usage: { mode: 'perDay', uses: 3 }, effects: [{ type: 'stat', targets: ['atk.melee'], mode: 'flat', value: 2, btype: 'Morale' }] }]
    });
    check(meleeItemCls && meleeItemCls.category === 'offense_melee' && meleeItemCls.badge === '3/day',
      `Melee active item must classify as offense_melee with "3/day", got ${JSON.stringify(meleeItemCls)}`);
    const collarRt = Forge.exportEntry(Forge.fromCanonicalV3(collarExplicit));
    check(collarRt.effects[0].combatScope === 'melee',
      `Forge must round-trip roll.combatScope:"melee", got ${JSON.stringify(collarRt.effects[0])}`);
    const collarScribed = RuleEngine.scribeRuleText('Collar of Pain: Melee weapons cause +2d8 damage to living targets', { blueprint: 'wondrous' });
    check(collarScribed.entry.effects[0]?.type === 'roll' && collarScribed.entry.effects[0]?.combatScope === 'melee',
      `scribeRuleText must set combatScope:"melee" for "Melee weapons cause +2d8 damage...", got ${JSON.stringify(collarScribed.entry.effects[0])}`);
    const draconicShieldChar = {
      schemaVersion: 3, level: 9, bab: 6, abilities: { str: 10, dex: 12, con: 14, int: 10, wis: 10, cha: 16 },
      feats: [{
        schemaVersion: 3, id: 'race-draconic-shield-probe', blueprint: 'race', name: 'Draconic Core Probe',
        powers: [
          { id: 'pw-shield', kind: 'inline', name: 'Draconic Shield', action: 'Immediate', duration: '1 min', usage: { mode: 'perDay', uses: 3 }, effects: [{ type: 'defense', mode: 'DR', what: '-', value: 5 }] },
          { id: 'pw-save-boost', kind: 'inline', name: 'Save Magic Boost', action: 'Immediate', duration: '1 round', usage: { mode: 'perDay', uses: 1 }, effects: [{ type: 'stat', targets: ['save.all'], mode: 'flat', value: 4, btype: 'Resistance' }] }
        ],
        effects: []
      }]
    };
    const draconicShieldDerived = RuleEngine.deriveSheet(draconicShieldChar, []);
    const shieldModes = RuleEngine.getActivationModes(draconicShieldDerived).flatMap((am) => am.modes.filter((m) => !m.isOff));
    check(shieldModes.length === 2 && shieldModes.every((m) => m.combatScope === '' && m.uiScope === 'defense'),
      `Defensive sub-powers must NOT get hardcoded combatScope:"both", got ${JSON.stringify(shieldModes)}`);

    const smSrc = fs.readFileSync(path.join(ROOT, 'sheet_modals.js'), 'utf8');
    let lastModalUpdate = null;
    const modalActions = {};
    const smDoc = {
      readyState: 'complete',
      getElementById: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {}
    };
    const tacticalPackSpell = {
      schemaVersion: 3, id: 'spl-tactical-teleportation', blueprint: 'spell', name: 'Tactical Teleportation', type: 'Spell',
      source: 'Complete Mage p.119',
      spell: { system: 'spell', school: 'Conjuration', classLevels: [{ class: 'Sor/Wiz', level: 6 }] },
      effects: []
    };
    let crafterOpens = 0;
    const smCtx = {
      console, Math, JSON, Object, Array, Set, Map, String, Number, Boolean, Date, RegExp, Error, escape, unescape, encodeURIComponent, decodeURIComponent,
      document: smDoc,
      Actions: {
        register: (k, fn) => { modalActions[k] = fn; },
        has: (k) => Object.prototype.hasOwnProperty.call(modalActions, k),
        invoke: (k, ...a) => modalActions[k] && modalActions[k](...a)
      },
      DnDUI: {
        openRuleCrafter: () => { crafterOpens += 1; }
      },
      SrdCompendium: {
        isBookAllowed: (entry) => entry?.id !== 'spl-tactical-teleportation',
        resolveBookCode: (entry) => (entry?.id === 'spl-tactical-teleportation' ? 'CM' : 'PHB'),
        getDisabledBooks: () => ['CM']
      },
      UI: {
        escapeHtml: (s) => String(s || ''),
        escapeAttr: (s) => String(s || ''),
        Calm: {
          Modal: {
            isOpen: (id) => id === 'calm-modal-learn',
            open: () => {},
            update: (_id, opts) => { lastModalUpdate = opts; },
            close: () => {},
            buildEntryDetailHtml: () => '',
            collectRowChips: () => [],
            buildRowHtml: (r) => `<row data-id="${r.id}">${r.title}|${r.meta || ''}|${r.actionHtml || ''}</row>`
          }
        }
      },
      RuleEngine,
      masterDb: [],
      character: {
        spellcasting: { knownSpells: [], preparedSpells: [], divineSpells: [] },
        customDb: [
          { schemaVersion: 3, id: 'spl-indom-raw', blueprint: 'spell', name: 'Indomitability', spell: { system: 'spell', school: 'Abjuration', classLevels: [{ class: 'Sor/Wiz', level: 5 }] }, effects: [] },
          { schemaVersion: 3, id: 'mnv-leak-raw', blueprint: 'spell', name: 'Strike Leak', spell: { system: 'maneuver', maneuverType: 'Strike', level: 1 }, effects: [] },
          { schemaVersion: 3, id: 'pwr-leak-raw', blueprint: 'spell', name: 'Vigor Leak', spell: { system: 'psionic', level: 1 }, effects: [] }
        ],
        customEntries: {}
      },
      window: null, globalThis: null
    };
    smCtx.window = smCtx; smCtx.globalThis = smCtx; smCtx.self = smCtx;
    vmMod.createContext(smCtx);
    vmMod.runInContext(smSrc, smCtx);
    let cacheResetCalls = 0;
    smCtx.CalmModals.registerBridge('spells', {
      getRawPoolOverride: () => null,
      setPoolOverride: () => {},
      getMetamagic: () => [],
      setMetamagic: () => {},
      resetCatalogCache: () => { cacheResetCalls += 1; },
      getCombinedCatalog: () => smCtx.character.customDb.concat([tacticalPackSpell]),
      isChildEntry: () => false,
      isMatchingSource: () => true,
      resolveAutoSource: () => 'sor_wiz',
      resolveLevel: (it) => (it.spell?.classLevels?.[0]?.level ?? 5),
      formatClassLevels: () => 'Sor/Wiz 5',
      formatAction: () => '1 Standard Action',
      stripHtml: (s) => String(s || ''),
      getChildren: () => [],
      getKnownQuota: () => 2,
      getSpellsView: () => null,
      getDomains: () => [],
      hasDomainCap: () => false
    });
    smCtx.CalmModals.openSpellManeuverPicker('Spell', null, null);
    const idleLearnHtml = lastModalUpdate?.bodyHtml || '';
    check(!idleLearnHtml.includes('Tactical Teleportation'),
      `Option 2B: Idle Learn modal must hide disabled-book Tactical Teleportation when search is empty, got: ${idleLearnHtml}`);

    smCtx.CalmModals.refreshLearnModal([{ id: 'spl-indom-raw', name: 'Indomitability' }]);
    const learnHtml = lastModalUpdate?.bodyHtml || '';
    check(cacheResetCalls >= 1 && learnHtml.includes('Indomitability') && !learnHtml.includes('Strike Leak') && !learnHtml.includes('Vigor Leak'),
      `Learn modal must match blueprint:"spell" without type while excluding maneuver/psionic subsystems, got: ${learnHtml}`);

    // Option 2B: searching a disabled-book catalog spell ("Tactical Teleportation") shows it directly with Restricted (CM) & + Learn
    modalActions['calm-learn:search']({ value: 'Tactical Teleportation' });
    const searchRestrictHtml = lastModalUpdate?.bodyHtml || '';
    check(crafterOpens === 0 && searchRestrictHtml.includes('Tactical Teleportation') && searchRestrictHtml.includes('Restricted (CM)') && searchRestrictHtml.includes('+ Learn'),
      `Option 2B: Searching Tactical Teleportation must display it directly with Restricted (CM) and + Learn, got: ${searchRestrictHtml}`);
    modalActions['calm-learn:ai']();
    check(crafterOpens === 1, `Second calm-learn:ai click while visible must open Rule Crafter, got crafterOpens=${crafterOpens}`);

    // All-12-Blueprint canonical type export, sanitizeV3Entry backfill, disabled-book bypass & customEntries compendium merge
    const all12Specs = [
      { label: 'feat', expectType: 'Feat', setup: () => { Forge.setBlueprint('feat'); Forge.state.entry.name = 'Custom Feat'; } },
      { label: 'spell', expectType: 'Spell', setup: () => { Forge.setBlueprint('spell'); Forge.state.entry.name = 'Custom Spell'; Forge.state.entry.spell.system = 'spell'; Forge.state.entry.spell.classes = [{ cls: 'Sorcerer', lvl: 3 }]; } },
      { label: 'weapon', expectType: 'Weapon', setup: () => { Forge.setBlueprint('weapon'); Forge.state.entry.name = 'Custom Weapon'; } },
      { label: 'armor', expectType: 'Armor', setup: () => { Forge.setBlueprint('armor'); Forge.state.entry.name = 'Custom Armor'; Forge.state.entry.item.subtype = 'Armor'; Forge.state.entry.chassis.armor.type = 'Light'; } },
      { label: 'shield', expectType: 'Shield', setup: () => { Forge.setBlueprint('armor'); Forge.state.entry.name = 'Custom Shield'; Forge.state.entry.item.subtype = 'Shield'; Forge.state.entry.chassis.kind = 'shield'; Forge.state.entry.chassis.armor.type = 'Shield'; } },
      { label: 'wondrous', expectType: 'Wondrous Item', setup: () => { Forge.setBlueprint('wondrous'); Forge.state.entry.name = 'Custom Wondrous'; } },
      { label: 'item_mod_enh', expectType: 'Enhancement', setup: () => { Forge.setBlueprint('item_mod'); Forge.state.entry.name = 'Custom Enh'; Forge.state.entry.itemMod.kind = 'enchantment'; } },
      { label: 'item_mod_mat', expectType: 'Material', setup: () => { Forge.setBlueprint('item_mod'); Forge.state.entry.name = 'Custom Mat'; Forge.state.entry.itemMod.kind = 'material'; } },
      { label: 'item_mod_crys', expectType: 'AugmentationCrystal', setup: () => { Forge.setBlueprint('item_mod'); Forge.state.entry.name = 'Custom Crystal'; Forge.state.entry.itemMod.kind = 'crystal'; } },
      { label: 'class', expectType: 'Class', setup: () => { Forge.setBlueprint('class'); Forge.state.entry.name = 'Custom Class'; } },
      { label: 'race', expectType: 'Race', setup: () => { Forge.setBlueprint('race'); Forge.state.entry.name = 'Custom Race'; Forge.state.entry.race.kind = 'race'; } },
      { label: 'monster', expectType: 'Monster', setup: () => { Forge.setBlueprint('monster'); Forge.state.entry.name = 'Custom Monster'; } },
      { label: 'buff', expectType: 'Buff', setup: () => { Forge.setBlueprint('buff'); Forge.state.entry.name = 'Custom Buff'; Forge.state.entry.buffKind = 'Buff'; } },
      { label: 'condition_cap', expectType: 'Condition', setup: () => { Forge.setBlueprint('buff'); Forge.state.entry.name = 'Custom Cond'; Forge.state.entry.buffKind = 'Condition'; } },
      { label: 'deity', expectType: 'Deity', setup: () => { Forge.setBlueprint('deity'); Forge.state.entry.name = 'Custom Deity'; Forge.state.entry.grants.deityAlign = 'NG'; Forge.state.entry.grants.favoredWeapon = 'Longsword'; } },
      { label: 'domain', expectType: 'Domain', setup: () => { Forge.setBlueprint('domain'); Forge.state.entry.name = 'Custom Domain'; } }
    ];
    all12Specs.forEach((sp) => {
      sp.setup();
      const exp = Forge.exportEntry(Forge.state.entry);
      check(exp.type === sp.expectType, `Forge.exportEntry (${sp.label}) must emit type:"${sp.expectType}", got "${exp.type}"`);
      const stripped = Object.assign({}, exp);
      delete stripped.type;
      const san = RuleEngine.sanitizeV3Entry(stripped);
      check(san && san.type === sp.expectType, `RuleEngine.sanitizeV3Entry (${sp.label}) must backfill type:"${sp.expectType}", got "${san && san.type}"`);
    });

    // P0-1, P0-3, P1-1, P1-3 regressions: Forge AI flag preservation, Shield->Armor type switch, Deity top-level fields, normalizeV3ClassDef flags
    const aiWrapped = Forge.exportEntry(Forge.fromCanonicalV3({ schemaVersion: 3, id: 'feat-ai-rt', blueprint: 'feat', name: 'AI Flagged Feat', source: 'Complete Mage', _fromAi: true, _crafterOverride: true, effects: [] }));
    check(aiWrapped._fromAi === true && aiWrapped._crafterOverride === true,
      `Forge round-trip must preserve _fromAi and _crafterOverride flags, got ${JSON.stringify({ _fromAi: aiWrapped._fromAi, _crafterOverride: aiWrapped._crafterOverride })}`);
    const shieldToArmor = Forge.fromCanonicalV3({ schemaVersion: 3, id: 'shd-rt', blueprint: 'armor', type: 'Shield', name: 'Switched Mail', armor: { armorType: 'Shield', armorBonus: 2 }, item: { subtype: 'Shield', slot: 'Off Hand' }, effects: [] });
    shieldToArmor.item.subtype = 'Armor';
    shieldToArmor.chassis.kind = 'armor';
    shieldToArmor.chassis.armor.type = 'Light';
    check(Forge.exportEntry(shieldToArmor).type === 'Armor', 'Converting Shield -> Light Armor in Crafter must emit type:"Armor"');

    const expDeity = Forge.exportEntry(Forge.fromCanonicalV3({
      schemaVersion: 3, id: 'deity-rt', blueprint: 'deity', name: 'Test Deity',
      grants: { alignment: 'NG', favoredWeapon: 'Longsword', domains: [{ kind: 'ref', name: 'Sun', refId: 'dom-sun' }] }, effects: []
    }));
    check(expDeity.alignment === 'NG' && expDeity.favoredWeapon === 'Longsword' && Array.isArray(expDeity.domains) && expDeity.domains[0] === 'Sun',
      `Forge.exportEntry (deity) must populate top-level alignment/favoredWeapon/domains, got ${JSON.stringify({ a: expDeity.alignment, w: expDeity.favoredWeapon, d: expDeity.domains })}`);

    const normCls = RuleEngine.normalizeV3ClassDef({
      schemaVersion: 3, id: 'cls-ai-30', blueprint: 'class', name: 'AI Dusk Class', edition: '3.0', _fromAi: true, _crafterOverride: true,
      progression: { mode: 'base', hitDie: 8, bab: 0.75, levels: [] }
    }, null, 'AI Dusk Class');
    check(normCls && normCls.blueprint === 'class' && normCls._fromAi === true && normCls._crafterOverride === true && normCls.isCustom === true,
      `normalizeV3ClassDef must preserve blueprint/_fromAi/_crafterOverride/isCustom, got ${JSON.stringify(normCls && { bp: normCls.blueprint, ai: normCls._fromAi, cr: normCls._crafterOverride, cu: normCls.isCustom })}`);

    require(path.join(ROOT, 'srd_compendium.js'));
    const SrdCompendium = global.SrdCompendium;
    const prevDisBooks = SrdCompendium.getDisabledBooks();
    const prevWin = global.window;
    try {
      SrdCompendium.setDisabledBooks(['CM', 'SpC', 'CW']);
      check(SrdCompendium.isBookAllowed({ id: 'spl-cm', name: 'Normal CM', source: 'Complete Mage p.119' }) === false,
        'Plain disabled-book entry must be blocked when CM is disabled');
      check(SrdCompendium.isBookAllowed({ id: 'spl-ai', name: 'AI Spell', source: 'Spell Compendium p.121', _fromAi: true }) === true
        && SrdCompendium.isBookAllowed({ id: 'feat-cr', name: 'Crafter Feat', source: 'Complete Warrior p.99', _crafterOverride: true }) === true
        && SrdCompendium.isBookAllowed({ id: 'mi-web', name: 'Web Item', source: 'Complete Mage p.130', _fromWebSearch: true }) === true,
        'AI-found, Crafter-saved, and WebSearch objects must always bypass disabledBooks lock');

      const ceCharacter = {
        customDb: [
          { schemaVersion: 3, id: 'crafted_mat_probe', blueprint: 'item_mod', name: 'Orichalcum Test', itemModifier: { kind: 'material', appliesTo: 'armor' } }
        ],
        customEntries: {
          crafted_dom_probe: { schemaVersion: 3, id: 'crafted_dom_probe', blueprint: 'domain', name: 'Crafted Arcane Domain', grants: { grantedPower: { text: '+1 CL' }, spellLadder: [{ level: 1, spell: 'Identify' }] } },
          crafted_cls_probe: { schemaVersion: 3, id: 'crafted_cls_probe', blueprint: 'class', name: 'Crafted Dusk Mage', progression: { hitDie: 'd8', bab: 0.75, levels: [] } },
          crafted_enh_probe: { schemaVersion: 3, id: 'crafted_enh_probe', blueprint: 'item_mod', name: 'Spellstoring Test', itemModifier: { kind: 'enchantment', appliesTo: 'weapon', enhancementIncrease: 1 } },
          crafted_crys_probe: { schemaVersion: 3, id: 'crafted_crys_probe', blueprint: 'item_mod', name: 'Crystal Test', itemModifier: { kind: 'crystal', appliesTo: 'weapon' } },
          crafted_mon_probe: { schemaVersion: 3, id: 'crafted_mon_probe', blueprint: 'monster', name: 'Crafted Grizzly', monster: { size: 'Large', creatureType: 'Animal', hdCount: 5, hdDie: 8 } },
          crafted_tpl_probe: { schemaVersion: 3, id: 'crafted_tpl_probe', blueprint: 'race', name: 'Crafted Template', race: { kind: 'template', size: 'Medium' } }
        }
      };
      global.character = ceCharacter;
      global.masterDb = ceCharacter.customDb;
      global.window = { character: ceCharacter, masterDb: ceCharacter.customDb };
      const allDoms = SrdCompendium.getAllDomains();
      const allClss = SrdCompendium.getAllClasses();
      const allMats = SrdCompendium.getMaterials();
      const allEnhs = SrdCompendium.getEnhancements('weapon');
      const allCrys = SrdCompendium.getCrystals('weapon');
      const allMons = SrdCompendium.getAllMonsters();
      const allTpls = SrdCompendium.getAllTemplates();
      check(allDoms.some(d => d && d.id === 'crafted_dom_probe')
        && allClss.some(c => c && c.id === 'crafted_cls_probe')
        && allMats.some(m => m && m.id === 'crafted_mat_probe')
        && allEnhs.some(e => e && e.id === 'crafted_enh_probe')
        && allCrys.some(c => c && c.id === 'crafted_crys_probe')
        && allMons.some(m => m && m.id === 'crafted_mon_probe')
        && allTpls.some(t => t && t.id === 'crafted_tpl_probe')
        && SrdCompendium.getById('crafted_mon_probe')?.name === 'Crafted Grizzly',
        'SrdCompendium getAll*/getById must surface crafted customEntries across Domains/Classes/Materials/Enhancements/Crystals/Monsters/Templates');
    } finally {
      SrdCompendium.setDisabledBooks(prevDisBooks);
      global.window = prevWin;
      delete global.character;
      delete global.masterDb;
    }
  }

  // Timed powers[] Spell Buffs, Dial @varKey Formulas, Timed Personal Self-Buffs, Fire Shield & Markdown School Parsing
  {
    check(
      RuleEngine.evaluateFormula('4d6 + 2 * @sacrificed_slot', { dialValues: { sacrificed_slot: 5 } }) === '4d6+10'
      && RuleEngine.evaluateFormula('4d6 + 2 * @sacrificed_slot', { dialValues: { sacrificed_slot: 0 } }) === '4d6'
      && RuleEngine.evaluateFormula('(4 + 2 * @sacrificed_slot)d6', { dialValues: { sacrificed_slot: 5 } }) === '14d6',
      'V3 Dial Formula: @varKey tokens must resolve via dialValues for flat bonus and dice-count multipliers'
    );

    const jwkSpell = {
      schemaVersion: 3,
      id: 'spl-justice-of-the-wyrm-king-text',
      blueprint: 'spell',
      type: 'Spell',
      name: 'Justice of the Wyrm King',
      spell: { system: 'spell', school: 'Evocation', classLevels: [{ class: 'Sorcerer', level: 7 }] },
      delivery: { action: 'Standard', range: 'personal', target: 'you', attack: 'none', spellResistance: 'No' },
      lifecycle: { usage: { mode: 'spellSlot', slotLevel: 7 }, duration: 'rdLvl', durationText: '1 round/level (D)', dismissible: true },
      effects: [
        { type: 'resource', name: 'Sacrifice Slot', varKey: 'sacrificed_slot', resMode: 'dial', maxMode: 'spellLvl', dialCost: 'spellSlot', reset: 'atWill' }
      ],
      powers: [
        {
          id: 'pw-jwk-retaliation',
          kind: 'inline',
          name: 'Justice of the Wyrm King',
          action: 'Free',
          usage: { mode: 'atWill' },
          effects: [{ type: 'roll', kind: 'Damage', dmgType: 'Untyped', dice: '4d6 + 2 * @sacrificed_slot', scaling: 'formula', source: 'Justice of the Wyrm King' }]
        }
      ]
    };
    const jwkHero = {
      schemaVersion: 3,
      name: 'Wyrm Sorcerer',
      level: 14,
      classes: 'Sorcerer 14',
      classLevels: { sorcerer: 14 },
      abilities: { str: 10, dex: 12, con: 14, int: 10, wis: 10, cha: 22 },
      feats: [],
      specialAbilities: [],
      buffs: [],
      customEntries: { [jwkSpell.id]: jwkSpell },
      spellcasting: {
        spontaneousClass: 'Sorcerer',
        slots: [
          { level: 5, daily: 4, used: 0 },
          { level: 7, daily: 2, used: 0 }
        ],
        knownSpells: [{ id: jwkSpell.id, name: jwkSpell.name, level: 7 }]
      }
    };
    const jwkDials = RuleEngine.getSpellCastSlotDials(jwkSpell, jwkHero);
    const jwkBuffSpec = RuleEngine.resolveSpellBuffSpec({ ...jwkSpell, dialValues: { sacrificed_slot: 5 } }, jwkHero, 14);
    const jwkBuffObj = RuleEngine.buildBuffObject(jwkBuffSpec, { cl: 14, spellItem: jwkSpell, dialValues: { sacrificed_slot: 5 } });
    jwkHero.buffs.push(jwkBuffObj);
    const jwkAttacksActive = RuleEngine.deriveSpecialAttacks(jwkHero);
    jwkBuffObj.active = false;
    const jwkAttacksOff = RuleEngine.deriveSpecialAttacks(jwkHero);
    check(
      jwkDials.length === 1 && jwkDials[0].varKey === 'sacrificed_slot' && jwkDials[0].maxLevel === 9
      && jwkBuffSpec?.isBuffSpell === true && jwkBuffSpec?.targetMode === 'self' && jwkBuffSpec?.powers?.length === 1
      && jwkBuffObj?.powers?.length === 1 && jwkBuffObj?.dialValues?.sacrificed_slot === 5
      && jwkAttacksActive.some(a => a.name === 'Justice of the Wyrm King' && a.dmgFormula === '4d6+10' && a.dmgType === 'Untyped')
      && !jwkAttacksOff.some(a => a.name === 'Justice of the Wyrm King'),
      `V3 Timed Powers Buff + Dial: expected 4d6+10 attack card while buff active and gone when inactive (active=${JSON.stringify(jwkAttacksActive.map(a => [a.name, a.dmgFormula]))})`
    );

    const callLightningLike = {
      schemaVersion: 3, id: 'qa-call-lightning-pw', blueprint: 'spell', type: 'Spell', name: 'Stormbolt Test',
      delivery: { action: 'Standard', range: 'medium', target: '', attack: 'none', spellResistance: 'Yes' },
      lifecycle: { usage: { mode: 'spellSlot', slotLevel: 3 }, duration: 'minLvl', durationText: '1 min./level' },
      effects: [],
      powers: [{ id: 'pw-stormbolt', kind: 'inline', name: 'Call Bolt', action: 'Standard', usage: { mode: 'perDay', max: 12 }, effects: [{ type: 'roll', kind: 'Damage', dice: '3d10', dmgType: 'Electricity' }] }]
    };
    const clSpec = RuleEngine.resolveSpellBuffSpec(callLightningLike, jwkHero, 10);
    check(clSpec?.isBuffSpell === true && clSpec?.targetMode === 'self',
      `V3 Timed Non-Personal powers[] Buff: expected isBuffSpell=true & targetMode=self, got ${clSpec?.isBuffSpell}/${clSpec?.targetMode}`);

    const srdSpellsArr = readJson(path.join(ROOT, 'database', 'srd_spells.json'));
    const findSrdSpell = (nm) => srdSpellsArr.find(s => s && String(s.name || '').toLowerCase() === nm.toLowerCase());
    ['Arcane Sight', 'Ethereal Jaunt', 'Spell Turning', 'Moment of Prescience', 'Fire Shield'].forEach(spName => {
      const spObj = findSrdSpell(spName);
      const spSpec = RuleEngine.resolveSpellBuffSpec(spObj, jwkHero, 12);
      check(Boolean(spObj) && spSpec?.isBuffSpell === true && spSpec?.targetMode === 'self',
        `SRD Timed Personal Self-Buff: "${spName}" must resolve isBuffSpell=true & targetMode=self`);
    });
    ['Contingency', 'Legend Lore', 'Vision', 'Commune', 'Contact Other Plane', 'Dimension Door'].forEach(exclName => {
      const spObj = findSrdSpell(exclName);
      const spSpec = RuleEngine.resolveSpellBuffSpec(spObj, jwkHero, 12);
      check(Boolean(spObj) && spSpec?.isBuffSpell === false,
        `SRD Buff Exclusion: "${exclName}" must remain isBuffSpell=false`);
    });
    const fireShieldObj = findSrdSpell('Fire Shield');
    const fsSpec = RuleEngine.resolveSpellBuffSpec(fireShieldObj, jwkHero, 12);
    const fsBuff = RuleEngine.buildBuffObject(fsSpec, { cl: 12, spellItem: fireShieldObj });
    const fsHero = { ...jwkHero, buffs: [fsBuff] };
    const fsAttacks = RuleEngine.deriveSpecialAttacks(fsHero);
    check(fsAttacks.some(a => a.name === 'Fire Shield (Retaliation)' && a.dmgFormula === '1d6+12'),
      `SRD Fire Shield: expected Fire Shield (Retaliation) 1d6+12 Play card at CL 12, got ${JSON.stringify(fsAttacks.map(a => [a.name, a.dmgFormula]))}`);

    const mdSchoolScribed = RuleEngine.scribeRuleText(
      '[Evocation](/spells/schools/evocation/) [[Force](/spells/descriptors/force/)]\nLevel: Sorcerer 7\nComponents: V, S\nCasting Time: 1 standard action\nRange: Personal\nTarget: You\nDuration: 1 round/level (D)\nSpell Resistance: No\nAny creature striking you takes 4d6 points of damage.',
      { blueprint: 'spell', name: 'Justice of the Wyrm King' }
    );
    check(mdSchoolScribed?.entry?.spell?.school === 'Evocation',
      `scribeRuleText Markdown Link School: expected Evocation, got ${mdSchoolScribed?.entry?.spell?.school}`);

    // Rule Master Prompt/Schema + inspectFormula custom @varKey + ForgeSandbox Recipe #7 regressions
    const vmMod = require('vm');
    const fsSandbox = require(path.join(ROOT, 'forge_sandbox.js'));
    // P0: applyV3Patch(mode:"replace") must allow intentional clearing of powers[]/modes[]/choices[]
    fsSandbox.state.entry = fsSandbox.fromCanonicalV3({
      schemaVersion: 3, id: 'test_replace_clear_pw', blueprint: 'wondrous', name: 'Test Clear', type: 'wondrous',
      effects: [], powers: [{ id: 'pw-old', kind: 'inline', name: 'Old Active Power', action: 'Standard', usage: { mode: 'atwill' }, effects: [] }]
    });
    const clearDry = fsSandbox.applyV3Patch({
      effects: [{ type: 'roll', kind: 'Damage', scaling: 'flat', count: 2, die: 'd8', flat: 0, dmgType: 'Untyped', combatScope: 'melee' }],
      powers: []
    }, { dryRun: true, mode: 'replace' });
    check(clearDry.ok === true && clearDry.summary.includes('clear powers'),
      `applyV3Patch(mode:"replace") dryRun must report "clear powers", got ${JSON.stringify(clearDry)}`);
    const clearApplied = fsSandbox.applyV3Patch({
      effects: [{ type: 'roll', kind: 'Damage', scaling: 'flat', count: 2, die: 'd8', flat: 0, dmgType: 'Untyped', combatScope: 'melee' }],
      powers: []
    }, { dryRun: false, mode: 'replace' });
    check(clearApplied.ok === true && fsSandbox.state.entry.powers.length === 0 && fsSandbox.state.entry.effects.length === 1,
      'applyV3Patch(mode:"replace") must replace effects and clear powers cleanly');

    // Sword of Defence +5 regression: capitalized material/enhancements, keen crit without CAT.enchants,
    // RuleMaster.hydrateCompositeAiEntry (+5 before colon), and full chassis applyV3Patch on SRD Longsword variant
    {
      const swordPrompt = 'Sword of Defence +5: Adamantine +5 long sword, +12 Acid damage, Sharpened, Keen, Collision 5; Major 2( weapon damage dice increase 2 step, 1d8 becomes 3d8); Gain +4 circumstance bonus to AC';
      const swordExtras = [
        { type: 'stat', mode: 'flat', btype: 'Circumstance', targets: ['ac.total'], value: 4 },
        { type: 'roll', kind: 'Damage', scaling: 'flat', count: 12, die: 'flat', flat: 0, dmgType: 'Acid', combatScope: 'melee' },
        { type: 'stat', mode: 'flat', btype: 'Untyped', targets: ['dmg.melee'], value: 5 },
        { type: 'stat', mode: 'flat', btype: 'Untyped', targets: ['weapon.damageDieStep'], value: 2 }
      ];
      // (b) ForgeSandbox.fromCanonicalV3 + exportEntry with capitalized Material / Enhancement
      const capImported = fsSandbox.fromCanonicalV3({
        schemaVersion: 3, id: 'wpn-cap-sword', blueprint: 'weapon', name: 'Sword of Defence +5', type: 'Weapon',
        baseItemId: 'longsword', material: 'Adamantine', enhancementBonus: 5, enhancements: ['Keen'],
        effects: swordExtras.slice()
      });
      const capExp = fsSandbox.exportEntry(capImported);
      check(capExp.material === 'adamantine'
        && capExp.enhancementBonus === 5
        && capExp.weapon && capExp.weapon.keen === true
        && capExp.weapon.effectiveCritRange === 17
        && capExp.enhancements.includes('enh-keen'),
        `fromCanonicalV3 capitalized chassis mismatch: mat=${capExp.material} enh=${capExp.enhancementBonus} keen=${capExp.weapon?.keen} crit=${capExp.weapon?.effectiveCritRange} enhs=${JSON.stringify(capExp.enhancements)}`);

      // (c) ForgeSandbox.applyV3Patch full chassis update on an open SRD Longsword variant
      fsSandbox.state.entry = fsSandbox.fromCanonicalV3({
        schemaVersion: 3, id: 'crafted_sword_var', blueprint: 'weapon', name: 'Longsword', type: 'Weapon',
        baseItemId: 'longsword', material: 'standard', enhancementBonus: 0, enhancements: [],
        text: 'Classic straight blade.', effects: []
      });
      const patchPayload = {
        name: 'Sword of Defence +5',
        text: 'Adamantine +5 longsword with Keen, +12 Acid damage, Collision +5, +2 die steps, and +4 circumstance AC.',
        material: 'Adamantine',
        enhancementBonus: 5,
        enhancements: ['enh-keen'],
        effects: swordExtras.slice()
      };
      const patchDry = fsSandbox.applyV3Patch(patchPayload, { dryRun: true, mode: 'replace' });
      const patchApplied = fsSandbox.applyV3Patch(patchPayload, { dryRun: false, mode: 'replace' });
      const patchedExp = fsSandbox.exportEntry(fsSandbox.state.entry);
      check(patchDry.ok === true
        && patchDry.summary.includes('material: adamantine')
        && patchDry.summary.includes('enh: +5')
        && patchDry.summary.includes('enh-keen')
        && patchApplied.ok === true
        && patchedExp.name === 'Sword of Defence +5'
        && patchedExp.material === 'adamantine'
        && patchedExp.enhancementBonus === 5
        && patchedExp.weapon.keen === true
        && patchedExp.weapon.effectiveCritRange === 17
        // Bare ForgeSandbox VM has empty CAT.enchants (no enh-keen +1 cost table): 50,000 (+5) + 3,000 (Adamantine) + 15 (Longsword) = 53,015 gp
        && patchedExp.gpValue >= 53000
        && patchedExp.text.includes('Collision +5')
        && patchedExp.effects.length === 4,
        `applyV3Patch(Sword of Defence +5) mismatch: dry="${patchDry.summary}" mat=${patchedExp.material} enh=${patchedExp.enhancementBonus} gp=${patchedExp.gpValue} keen=${patchedExp.weapon?.keen} crit=${patchedExp.weapon?.effectiveCritRange} effLen=${patchedExp.effects?.length}`);

      // (d) ruleSwitch: keen inside effects[] must also set weapon.keen & effectiveCritRange:17 in ForgeSandbox
      const keenSwEn = fsSandbox.fromCanonicalV3({
        schemaVersion: 3, id: 'wpn-keen-switch', blueprint: 'weapon', name: 'Keen Switch Sword', type: 'Weapon',
        baseItemId: 'longsword', material: 'adamantine', enhancementBonus: 5, enhancements: [],
        effects: [{ type: 'effect', effectKind: 'ruleSwitch', flag: 'keen', label: 'Keen' }]
      });
      const keenSwExp = fsSandbox.exportEntry(keenSwEn);
      check(keenSwExp.weapon && keenSwExp.weapon.keen === true && keenSwExp.weapon.effectiveCritRange === 17,
        `ForgeSandbox must honor ruleSwitch:keen in effects[], got keen=${keenSwExp.weapon?.keen} crit=${keenSwExp.weapon?.effectiveCritRange}`);

      // (d-san) RuleEngine.sanitizeV3Entry must preserve ruleSwitch:keen (must NOT downgrade to effectKind:'rule')
      const keenSan = RuleEngine.sanitizeV3Entry({
        schemaVersion: 3, id: 'wpn-keen-san', blueprint: 'weapon', name: 'Keen San Test', type: 'Weapon',
        effects: [{ type: 'effect', effectKind: 'ruleSwitch', flag: 'keen', label: 'Doubles Weapon Critical Threat Range', text: 'Doubles Weapon Critical Threat Range' }]
      });
      check(keenSan.effects[0].effectKind === 'ruleSwitch' && keenSan.effects[0].flag === 'keen',
        `sanitizeV3Entry downgraded ruleSwitch:keen: ${JSON.stringify(keenSan.effects[0])}`);

      // (d-dedup) ForgeSandbox.fromCanonicalV3 strips redundant ruleSwitch:keen when enh-keen is already in enhancements[]
      const keenDupEn = fsSandbox.fromCanonicalV3({
        schemaVersion: 3, id: 'wpn-keen-dup', blueprint: 'weapon', name: 'Keen Dup Sword', type: 'Weapon',
        baseItemId: 'longsword', material: 'adamantine', enhancementBonus: 5, enhancements: ['enh-keen'],
        effects: [
          { type: 'effect', effectKind: 'ruleSwitch', flag: 'keen', text: 'Doubles Weapon Critical Threat Range', label: 'Doubles Weapon Critical Threat Range' },
          { type: 'stat', mode: 'flat', btype: 'Circumstance', targets: ['ac.total'], value: 4 }
        ]
      });
      const keenDupExp = fsSandbox.exportEntry(keenDupEn);
      check(keenDupExp.effects.length === 1 && keenDupExp.effects[0].type === 'stat' && keenDupExp.weapon.keen === true,
        `fromCanonicalV3 must strip redundant ruleSwitch:keen when enh-keen is present, got ${JSON.stringify(keenDupExp.effects)}`);

      // (d2) Flat Damage roll rescue: { die: 'flat', flat: 12 } without count must survive sanitizeV3Entry, evaluateV3Entry, and ForgeSandbox round-trip as count:12, flat:0
      const flatAcidIn = {
        schemaVersion: 3, id: 'wpn-flat-acid-rescue', blueprint: 'weapon', name: 'Acid Test Blade', type: 'Weapon',
        baseItemId: 'longsword', material: 'adamantine', enhancementBonus: 5, enhancements: ['enh-keen'],
        weapon: { category: 'Martial', handedness: 'One-Handed', damageDice: '3d8', dmgType: 'Slashing', baseCritRange: 19, critMultiplier: 2 },
        effects: [
          { type: 'roll', kind: 'Damage', scaling: 'flat', die: 'flat', flat: 12, dmgType: 'Acid', combatScope: 'melee' },
          { type: 'roll', kind: 'Damage', scaling: 'flat', count: 5, die: 'flat', flat: 0, dmgType: 'Untyped', crit: 'multiply', combatScope: 'melee' },
          { type: 'roll', kind: 'Damage', scaling: 'flat', count: 1, die: 'flat', flat: 0, dmgType: 'Untyped', multiplyOnCrit: true, combatScope: 'melee' }
        ],
        modes: [
          { id: 'melee-1h', name: 'One-Handed', label: 'One-Handed', damageDice: '1d8', weapon: { dmgType: 'Slashing', damageDice: '1d8', handedness: '1h', baseCritRange: 19, critMultiplier: 2 } },
          { id: 'melee-2h', name: 'Two-Handed', label: 'Two-Handed', damageDice: '1d8', weapon: { dmgType: 'Slashing', damageDice: '1d8', handedness: '2h', baseCritRange: 19, critMultiplier: 2 } }
        ]
      };
      const flatAcidSan = RuleEngine.sanitizeV3Entry(JSON.parse(JSON.stringify(flatAcidIn)));
      check(flatAcidSan.effects[0].count === 12 && flatAcidSan.effects[0].flat === 0
        && flatAcidSan.effects[1].crit === 'multiply'
        && flatAcidSan.effects[2].crit === 'multiply',
        `sanitizeV3Entry flat Damage/crit rescue failed: ${JSON.stringify(flatAcidSan.effects)}`);
      const flatAcidEval = RuleEngine.evaluateV3Entry(JSON.parse(JSON.stringify(flatAcidIn)), { level: 10 });
      const evalAcidPart = (flatAcidEval.damageParts || []).find(p => p.type === 'Acid');
      check(evalAcidPart && evalAcidPart.bonus === 12,
        `evaluateV3Entry flat Damage rescue failed: ${JSON.stringify(flatAcidEval.damageParts)}`);
      const flatAcidExp = fsSandbox.exportEntry(fsSandbox.fromCanonicalV3(JSON.parse(JSON.stringify(flatAcidIn))));
      check(flatAcidExp.effects[0].count === 12 && flatAcidExp.effects[0].die === 'flat' && flatAcidExp.effects[0].flat === 0
        && flatAcidExp.effects[1].crit === 'multiply'
        && flatAcidExp.effects[2].crit === 'multiply'
        && flatAcidExp.weapon.damageDice === '3d8'
        && Array.isArray(flatAcidExp.modes) && flatAcidExp.modes.length === 2
        && flatAcidExp.modes.every(m => m.damageDice === '3d8' && m.weapon && m.weapon.damageDice === '3d8'),
        `ForgeSandbox flat Damage/crit/3d8-mode round-trip failed: ${JSON.stringify({ fx: flatAcidExp.effects, w: flatAcidExp.weapon, m: flatAcidExp.modes })}`);
      const atkCritChar = { name: 'Crit Tester', classes: 'Fighter 10', level: 10, size: 'Medium', abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, bodySlots: { mainHand: flatAcidExp }, inventory: [], buffs: [], feats: [] };
      const atkCritRes = RuleEngine.evaluateWeaponAttack(atkCritChar, flatAcidExp);
      const colPart = (atkCritRes.extraDamageParts || []).find(p => p.type === 'Untyped' && p.bonus === 5);
      const acidAtkPart = (atkCritRes.extraDamageParts || []).find(p => p.type === 'Acid' && p.bonus === 12);
      check(colPart && colPart.multiplyOnCrit === true
        && acidAtkPart && acidAtkPart.multiplyOnCrit === false
        && /5 \+ 5/.test(String(atkCritRes.critDiceFormula || '')),
        `evaluateWeaponAttack Collision crit multiply failed: col=${JSON.stringify(colPart)} acid=${JSON.stringify(acidAtkPart)} critFormula=${atkCritRes.critDiceFormula}`);

      // (d3) applyV3Patch strips redundant unconditional +5 Enhancement stat blocks & syncs weapon.damageDice to modes
      fsSandbox.state.entry = fsSandbox.fromCanonicalV3({
        schemaVersion: 3, id: 'wpn-dedup-test', blueprint: 'weapon', name: 'Sword of Defence +5', type: 'Weapon',
        baseItemId: 'longsword', material: 'adamantine', enhancementBonus: 5, enhancements: ['enh-keen'],
        weapon: { category: 'Martial', handedness: 'One-Handed', damageDice: '1d8', dmgType: 'Slashing', baseCritRange: 19, critMultiplier: 2 },
        effects: [],
        modes: [
          { id: 'melee-1h', name: 'One-Handed', label: 'One-Handed', damageDice: '1d8', weapon: { dmgType: 'Slashing', damageDice: '1d8', handedness: '1h', baseCritRange: 19, critMultiplier: 2 } },
          { id: 'melee-2h', name: 'Two-Handed', label: 'Two-Handed', damageDice: '1d8', weapon: { dmgType: 'Slashing', damageDice: '1d8', handedness: '2h', baseCritRange: 19, critMultiplier: 2 } }
        ]
      });
      const dedupRes = fsSandbox.applyV3Patch({
        enhancementBonus: 5,
        weapon: { damageDice: '3d8' },
        effects: [
          { type: 'stat', mode: 'flat', btype: 'Enhancement', targets: ['dmg.weapon'], value: 5 },
          { type: 'stat', mode: 'flat', btype: 'Enhancement', targets: ['atk.melee'], value: 5 },
          { type: 'stat', mode: 'flat', btype: 'Enhancement', targets: ['dmg.weapon'], value: 2, condition: 'vs. Undead' },
          { type: 'stat', mode: 'flat', btype: 'Circumstance', targets: ['ac.total'], value: 4 },
          { type: 'roll', kind: 'Damage', scaling: 'flat', count: 12, die: 'flat', flat: 0, dmgType: 'Acid' },
          { type: 'roll', kind: 'Damage', scaling: 'flat', count: 5, die: 'flat', flat: 0, dmgType: 'Untyped', crit: 'multiply' }
        ]
      }, { dryRun: false, mode: 'replace' });
      const dedupExp = fsSandbox.exportEntry(fsSandbox.state.entry);
      check(dedupRes.ok === true
        && dedupExp.effects.length === 4
        && !dedupExp.effects.some(e => e.type === 'stat' && e.btype === 'Enhancement' && !e.condition)
        && dedupExp.effects.some(e => e.type === 'stat' && e.btype === 'Enhancement' && e.condition === 'vs. Undead')
        && dedupExp.weapon.damageDice === '3d8'
        && Array.isArray(dedupExp.modes) && dedupExp.modes.every(m => m.damageDice === '3d8' && m.weapon && m.weapon.damageDice === '3d8'),
        `applyV3Patch enh dedup / 3d8 mode sync failed: ${JSON.stringify({ fx: dedupExp.effects, w: dedupExp.weapon, m: dedupExp.modes })}`);

      // (d4) openRuleCrafter closes any open Calm Modal & Compendium Drawer before mounting workspace
      const uiCompSrc = fs.readFileSync(path.join(ROOT, 'ui_components.js'), 'utf8');
      const orcMatch = uiCompSrc.match(/function openRuleCrafter\(opts\)\s*\{[\s\S]{0,600}/);
      check(orcMatch && /calmModalCloseAll\s*\(/.test(orcMatch[0]) && /closeCompendiumDrawer\s*\(/.test(orcMatch[0]),
        'ui_components.js openRuleCrafter must call calmModalCloseAll() and closeCompendiumDrawer()');

      // (e) CharStore inventory/addPoolItem must preserve gpValue into cost & double critMin for ruleSwitch:keen
      if (typeof require === 'function') {
        const CharStoreMod = require(path.join(ROOT, 'char_store.js'));
        const prevDocCs = CharStoreMod.getDoc();
        try {
          CharStoreMod.replaceDoc({ schemaVersion: 3, id: 'test-cs-gp', name: 'Hero', gearPool: [], weapons: [], bodySlots: {} });
          CharStoreMod.dispatch({
            type: 'inventory/addPoolItem',
            payload: {
              item: {
                id: 'wpn-cs-defence', name: 'Sword of Defence +5', category: 'Weapon', type: 'Weapon',
                gpValue: 75015, material: 'adamantine', enhancementBonus: 5,
                weapon: { category: 'Martial', handedness: 'One-Handed', damageDice: '1d8', dmgType: 'Slashing', baseCritRange: 19, critMultiplier: 2 },
                effects: [{ type: 'effect', effectKind: 'ruleSwitch', flag: 'keen', label: 'Keen' }]
              }
            }
          });
          const nextDoc = CharStoreMod.getDoc();
          const added = nextDoc && Array.isArray(nextDoc.gearPool) && nextDoc.gearPool[0];
          check(Boolean(added) && added.cost === 75015 && added.critMin === 17 && added.weapon?.effectiveCritRange === 17 && added.weapon?.keen === true,
            `CharStore addPoolItem must preserve gpValue & keen critMin, got cost=${added?.cost} critMin=${added?.critMin} eff=${added?.weapon?.effectiveCritRange}`);
        } finally {
          if (prevDocCs) CharStoreMod.replaceDoc(prevDocCs);
        }
      }

      // (f) UI.Calm.summarizeBlocks must format flat Damage roll as "+12 Acid" (not bare "12 Acid" or "1d8 Acid")
      const uiSrc = fs.readFileSync(path.join(ROOT, 'ui_components.js'), 'utf8');
      const uiBox = { console, Math, Number, String, Array, Object, Boolean, JSON, RegExp, Set, Map, Date, RuleEngine };
      uiBox.window = uiBox;
      uiBox.globalThis = uiBox;
      vmMod.runInNewContext(uiSrc, uiBox, { filename: 'ui_components.js' });
      const flatSum = uiBox.UI.Calm.summarizeBlocks({
        schemaVersion: 3, blueprint: 'weapon', name: 'Sword of Defence +5',
        effects: [{ type: 'roll', kind: 'Damage', scaling: 'flat', count: 12, die: 'flat', flat: 0, dmgType: 'Acid', combatScope: 'melee' }]
      }, { kind: 'Item' });
      check(Array.isArray(flatSum?.fullChips) && flatSum.fullChips.some((c) => c === '+12 Acid'),
        `UI.Calm.summarizeBlocks must render flat Damage as "+12 Acid", got ${JSON.stringify(flatSum?.fullChips)}`);

      // (g) UI.Calm.hydrateEntry + summarizeBlocks on stale bodySlot referencing doc.customEntries[customEntryId]
      const ceSwordId = 'crafted_item_1798128507911_250';
      const ceSwordDoc = {
        id: 'doc-sword-hyd',
        customEntries: {
          [ceSwordId]: {
            schemaVersion: 3,
            id: ceSwordId,
            blueprint: 'weapon',
            name: 'Sword of Defence +5',
            enhancements: ['enh-keen'],
            enhancementBonus: 5,
            material: 'adamantine',
            weapon: { category: 'Martial', handedness: 'One-Handed', damageDice: '3d8', dmgType: 'Slashing', baseCritRange: 19, keen: true, effectiveCritRange: 17, critMultiplier: 2 },
            effects: [
              { type: 'effect', effectKind: 'ruleSwitch', flag: 'keen', text: 'Doubles Weapon Critical Threat Range', label: 'Doubles Weapon Critical Threat Range' },
              { type: 'stat', mode: 'flat', btype: 'Circumstance', targets: ['ac.total'], value: 4 },
              { type: 'roll', kind: 'Damage', scaling: 'flat', count: 12, die: 'flat', flat: 0, dmgType: 'Acid', combatScope: 'melee' },
              { type: 'roll', kind: 'Damage', scaling: 'flat', count: 5, die: 'flat', flat: 0, dmgType: 'Untyped', crit: 'multiply', combatScope: 'melee' }
            ]
          }
        }
      };
      const staleSlot = {
        id: 'slot_main_1',
        customEntryId: ceSwordId,
        name: 'Sword of Defence +5',
        category: 'Weapon',
        weapon: { damageDice: '1d8', dmgType: 'Slashing', baseCritRange: 19, effectiveCritRange: 17, keen: true, critMultiplier: 2 },
        effects: [
          { type: 'stat', targets: ['attack.weapon'], mode: 'flat', value: 5, btype: 'Enhancement' },
          { type: 'stat', targets: ['damage.weapon'], mode: 'flat', value: 5, btype: 'Enhancement' },
          { type: 'effect', effectKind: 'rule', label: 'Doubles Weapon Critical Threat Range', text: 'Doubles Weapon Critical Threat Range' }
        ],
        ruleFlags: { keen: true }
      };
      const hydSword = uiBox.UI.Calm.hydrateEntry(staleSlot, ceSwordDoc, 'Item');
      const hydSum = uiBox.UI.Calm.summarizeBlocks(hydSword, { doc: ceSwordDoc, kind: 'Item' });
      const hydChips = Array.isArray(hydSum?.fullChips) ? hydSum.fullChips : [];
      check(
        hydSword.weapon && hydSword.weapon.damageDice === '3d8'
        && hydChips.includes('+12 Acid')
        && hydChips.includes('+5 Untyped (×Crit)')
        && hydChips.includes('+4 Circ: AC')
        && hydChips.includes('Keen (2× Crit)')
        && !hydChips.includes('Keen')
        && !hydChips.includes('Doubles Weapon Critical Threat Range')
        && !hydChips.some((c) => /\+5 Enh/i.test(c)),
        `UI.Calm.hydrateEntry/summarizeBlocks stale slot mismatch: dice=${hydSword.weapon?.damageDice} chips=${JSON.stringify(hydChips)}`
      );

      // (h) Synthetic child trait pill sharing parent race id (NO customEntryId) must NOT absorb parent customEntries effects
      const raceParentDoc = {
        id: 'doc-race-child',
        customEntries: {
          'race-hb-test': {
            schemaVersion: 3,
            id: 'race-hb-test',
            blueprint: 'race',
            name: 'Acid Drakefolk',
            effects: [
              { type: 'stat', targets: ['ac.natural'], value: 2, btype: 'Natural Armor' },
              { type: 'stat', targets: ['str'], value: 2, btype: 'Racial' },
              { type: 'defense', mode: 'Energy Resistance', what: 'Acid', value: 10 }
            ]
          }
        }
      };
      const childTraitPill = {
        schemaVersion: 3,
        id: 'race-hb-test',
        name: 'Acid Resistance',
        type: 'Racial Trait',
        effects: [{ type: 'defense', mode: 'Energy Resistance', what: 'Acid', value: 10 }]
      };
      const hydChild = uiBox.UI.Calm.hydrateEntry(childTraitPill, raceParentDoc, 'Racial Trait');
      check(
        Array.isArray(hydChild.effects) && hydChild.effects.length === 1 && hydChild.effects[0].what === 'Acid',
        `UI.Calm.hydrateEntry leaked parent race effects onto child pill: ${JSON.stringify(hydChild.effects)}`
      );

      // (i) Regression: multi-line homebrew boon prompt must NOT be hijacked as boon_ac_dodge_8 (+8 Untyped)
      const cpSrc = fs.readFileSync(path.join(ROOT, 'char_progression.js'), 'utf8');
      const shStart = cpSrc.indexOf('function synthesizeHomebrewFromQuery');
      const shEnd = cpSrc.indexOf('window.synthesizeHomebrewFromQuery = synthesizeHomebrewFromQuery;');
      const shBox = { console, Math, Number, String, Array, Object, Boolean, JSON, RegExp, Set, Map, parseInt, parseFloat, isNaN, isFinite, RuleEngine };
      shBox.window = shBox;
      vmMod.runInNewContext(cpSrc.slice(shStart, shEnd + 64), shBox, { filename: 'char_progression.js' });
      const elusivenessPrompt = 'At lvl 8 add a boon.\nBoon of Elusiveness Lesser:\nGet %25 less damage from all area effects\nGet +2 dodge AC';
      check(
        shBox.synthesizeHomebrewFromQuery(elusivenessPrompt, '', '') === null,
        'synthesizeHomebrewFromQuery must return null for multi-line/percentage custom boon prompts'
      );
      const rideShortcut = shBox.synthesizeHomebrewFromQuery('Homebrew: +4 Ride', '', '');
      check(
        Boolean(rideShortcut && rideShortcut.effects && rideShortcut.effects[0].targets[0] === 'skill.ride' && rideShortcut.effects[0].value === 4),
        `synthesizeHomebrewFromQuery broke simple Ride shortcut: ${JSON.stringify(rideShortcut)}`
      );
      const dodgeShortcut = shBox.synthesizeHomebrewFromQuery('boon: +2 dodge AC', '', '');
      check(
        Boolean(dodgeShortcut && dodgeShortcut.effects && dodgeShortcut.effects[0].targets[0] === 'ac.dodge' && dodgeShortcut.effects[0].value === 2 && dodgeShortcut.effects[0].btype === 'Dodge'),
        `synthesizeHomebrewFromQuery dodge AC shortcut must use btype=Dodge & value=2: ${JSON.stringify(dodgeShortcut)}`
      );
      const elusScribed = RuleEngine.scribeRuleText(elusivenessPrompt, { blueprint: 'feat', preserveUnparsedAsRuleBlocks: true });
      check(
        Boolean(
          elusScribed
          && elusScribed.entry
          && elusScribed.entry.name === 'Boon of Elusiveness Lesser'
          && elusScribed.coverage === 'partial'
          && elusScribed.entry.effects.some((e) => e && e.type === 'stat' && Array.isArray(e.targets) && e.targets[0] === 'ac.dodge' && e.value === 2 && e.btype === 'Dodge')
          && elusScribed.entry.effects.some((e) => e && e.type === 'effect' && e.effectKind === 'rule' && /%25\s+less\s+damage\s+from\s+all\s+area\s+effects/i.test(e.text || ''))
        ),
        `scribeRuleText(Boon of Elusiveness Lesser) mismatch: ${JSON.stringify({ name: elusScribed?.entry?.name, coverage: elusScribed?.coverage, effects: elusScribed?.entry?.effects })}`
      );

      // (j) Phase 1 Adversarial / Negative Natural-Language Suite & Unconsumed Coverage
      const rmAbstCtx = { window: {}, console };
      vmMod.createContext(rmAbstCtx);
      vmMod.runInContext(fs.readFileSync(path.join(ROOT, 'rule_master.js'), 'utf8'), rmAbstCtx, { filename: 'rule_master.js' });
      const rmAbst = rmAbstCtx.window.RuleMaster;
      const adversarialQueries = [
        elusivenessPrompt,
        'boon: +2 STR and +2 CON',
        'boon: +4 AC while flanking',
        'boon: take 50% less fire damage',
        'boon: Fire Resistance 10',
        'Boon of the Phoenix: +2 Will save',
        '+2 longsword. Grants +4 AC and 12 acid damage on hit.',
        'At lvl 8 add a boon +2 dodge AC',
        'boon: +4 AC 3/day',
        'boon: Evasion and +2 Reflex'
      ];
      adversarialQueries.forEach((aq) => {
        check(
          shBox.synthesizeHomebrewFromQuery(aq, '', '') === null,
          `Adversarial query must NOT be swallowed by synthesizeHomebrewFromQuery: "${aq}"`
        );
      });
      const abstainOnlyQueries = [
        elusivenessPrompt,
        'boon: +4 AC while flanking',
        'boon: take 50% less fire damage',
        '+2 longsword. Grants +4 AC and 12 acid damage on hit.',
        'At lvl 8 add a boon +2 dodge AC'
      ];
      abstainOnlyQueries.forEach((aq) => {
        check(
          rmAbst.canUseLocalShortcut(aq) === false,
          `RuleMaster.canUseLocalShortcut must abstain on: "${aq}"`
        );
      });
      ['Homebrew: +4 Ride', 'boon: +2 dodge AC', '+2 Keen Mithral Scimitar', 'Scroll of Fireball'].forEach((okQ) => {
        check(
          rmAbst.canUseLocalShortcut(okQ) === true,
          `RuleMaster.canUseLocalShortcut must allow simple shortcut: "${okQ}"`
        );
      });
      [
        'Get 50% less fire damage and +2 dodge AC',
        'Once per round negate 10 damage.\nGet +2 deflection AC'
      ].forEach((covQ) => {
        const covRes = RuleEngine.scribeRuleText(covQ, { blueprint: 'feat', preserveUnparsedAsRuleBlocks: true });
        check(
          covRes && covRes.coverage === 'partial',
          `scribeRuleText must report coverage='partial' for "${covQ}", got ${covRes?.coverage}`
        );
      });

      // (k) Phase 2: 3-way RULE_SWITCH_FLAGS parity & non-enumerable sanitizeV3Entry downgrade telemetry
      const rsFlagsList = (ruleset && Array.isArray(ruleset.ruleSwitchFlags)) ? ruleset.ruleSwitchFlags.map((x) => x[0]) : [];
      const fsSrcText = fs.readFileSync(path.join(ROOT, 'forge_sandbox.js'), 'utf8');
      const schemaRaw = JSON.parse(fs.readFileSync(path.join(ROOT, 'rule_master_ai_schema.json'), 'utf8'));
      const schemaFlagDesc = (() => {
        let found = '';
        const walkDesc = (o) => {
          if (!o || typeof o !== 'object' || found) return;
          if (o.flag && typeof o.flag.description === 'string' && o.flag.description.includes('ruleSwitch only:')) {
            found = o.flag.description;
            return;
          }
          Object.values(o).forEach(walkDesc);
        };
        walkDesc(schemaRaw);
        return found;
      })();
      const uiSwMatch = uiSrc.match(/function _calmSwitchLabel\(flag\)\s*\{[\s\S]*?const map = \{([\s\S]*?)\};/);
      const uiSwBody = uiSwMatch ? uiSwMatch[1] : '';
      const hiddenUiSwitches = new Set(['unlockSpellMatrix', 'unlockContingency']);
      check(rsFlagsList.length >= 17, `Expected >= 17 canonical RULE_SWITCH_FLAGS, got ${rsFlagsList.length}`);
      rsFlagsList.forEach((fl) => {
        check(fsSrcText.includes(`['${fl}',`), `forge_sandbox.js fallback RULE_SWITCH_FLAGS missing "${fl}"`);
        check(schemaFlagDesc.includes(fl), `rule_master_ai_schema.json flag.description missing "${fl}"`);
        if (!hiddenUiSwitches.has(fl)) {
          check(new RegExp(`\\b${fl}\\s*:`).test(uiSwBody), `ui_components.js _calmSwitchLabel missing "${fl}"`);
        }
        const sanFlag = RuleEngine.sanitizeV3Entry({
          schemaVersion: 3, id: `feat-sw-${fl}`, blueprint: 'feat', name: `Switch ${fl}`,
          effects: [{ type: 'effect', effectKind: 'ruleSwitch', flag: fl }]
        });
        check(
          sanFlag.effects[0].effectKind === 'ruleSwitch'
          && sanFlag.effects[0].flag === fl
          && !sanFlag._sanitizeWarnings,
          `sanitizeV3Entry rejected canonical ruleSwitch "${fl}": ${JSON.stringify({ ef: sanFlag.effects[0], w: sanFlag._sanitizeWarnings })}`
        );
      });
      const bogusSw = RuleEngine.sanitizeV3Entry({
        schemaVersion: 3, id: 'feat-bogus-sw', blueprint: 'feat', name: 'Bogus Switch',
        effects: [{ type: 'effect', effectKind: 'ruleSwitch', flag: 'totallyBogusSwitch' }]
      });
      check(
        Array.isArray(bogusSw._sanitizeWarnings)
        && bogusSw._sanitizeWarnings.includes('ruleSwitch:unknownFlag:totallyBogusSwitch')
        && !JSON.stringify(bogusSw).includes('_sanitizeWarnings'),
        `sanitizeV3Entry must emit non-enumerable _sanitizeWarnings for unknown ruleSwitch: ${JSON.stringify(bogusSw._sanitizeWarnings)}`
      );
      const bogusDef = RuleEngine.sanitizeV3Entry({
        schemaVersion: 3, id: 'feat-bogus-def', blueprint: 'feat', name: 'Bogus Def',
        effects: [{ type: 'defense', mode: 'BogusDefMode', what: 'Fire' }]
      });
      check(
        Array.isArray(bogusDef._sanitizeWarnings)
        && bogusDef._sanitizeWarnings.includes('defense:unknownMode:BogusDefMode'),
        `sanitizeV3Entry must emit _sanitizeWarnings for unknown defense.mode: ${JSON.stringify(bogusDef._sanitizeWarnings)}`
      );

      // (l) Benchmark 200 P0+P1 regressions: Boon title preservation, Step 0a/shortcut guards, defense sanitizer safety nets, weapon `when` recursion, Play activeRules/ruleNotes
      check(
        rmAbst.standardizeName('Boon of Elusiveness Lesser') === 'Boon of Elusiveness Lesser'
        && rmAbst.standardizeName('Boon of Charisma Lesser') === 'Boon of Charisma Lesser'
        && rmAbst.standardizeName('boon of ice lesser') === 'Boon of Ice Lesser'
        && /^Homebrew:\s+/i.test(rmAbst.standardizeName('homebrew ride +4')),
        `standardizeName boon title preservation failed: ${JSON.stringify([
          rmAbst.standardizeName('Boon of Elusiveness Lesser'),
          rmAbst.standardizeName('boon of ice lesser'),
          rmAbst.standardizeName('homebrew ride +4')
        ])}`
      );
      [
        'At lvl 8 add a boon.\nBoon of Acid Lesser:\nDeal +1d6 acid damage and gain Acid Resistance 10.',
        'Boon of Ice Lesser: Deal +1d6 cold damage and gain Cold Resistance 10.',
        '+1 Darkwood Heavy Shield of Arrow Deflection',
        'Thunderbow +2',
        'Necklace of Fireballs (Type III)'
      ].forEach((hq) => {
        const res = rmAbst.resolveLocalZeroTokenQuery(hq);
        check(
          !Array.isArray(res) || res.length === 0,
          `resolveLocalZeroTokenQuery must NOT hijack "${hq.replace(/\n/g, ' ')}", got: ${JSON.stringify(res?.map(x => x?.name))}`
        );
      });
      const validBreath = rmAbst.parseStructuredAbilityStatBlock('Breath Weapon | 4d8 Acid | Save Reflex, DC:10+lvl+Con | 60ft, Recharge 1d4+1 turn');
      check(
        Boolean(validBreath && validBreath.name && /Breath Weapon/i.test(validBreath.name)),
        `parseStructuredAbilityStatBlock broke valid Breath Weapon stat block: ${JSON.stringify(validBreath?.name)}`
      );
      const validParenAb = rmAbst.parseStructuredAbilityStatBlock('Arcane Blast (Type III) | 3d6 Force | Save Reflex DC 15');
      check(
        Boolean(validParenAb && /\(Type III\)$/.test(validParenAb.name)),
        `parseStructuredAbilityStatBlock stripped balanced closing paren: ${JSON.stringify(validParenAb?.name)}`
      );

      check(
        RuleEngine._canonicalizeV3BonusType('Natural Enhancement') === 'Natural Armor Enhancement',
        `Expected _canonicalizeV3BonusType('Natural Enhancement') === 'Natural Armor Enhancement', got "${RuleEngine._canonicalizeV3BonusType('Natural Enhancement')}"`
      );

      const misFort = RuleEngine.sanitizeV3Entry({
        schemaVersion: 3, id: 'feat-mis-fort', blueprint: 'feat', name: 'Boon of Elusiveness Lesser',
        effects: [{ type: 'defense', mode: 'Fortification %', value: 25, what: 'Area Effect Damage' }]
      });
      const misCov = RuleEngine.sanitizeV3Entry({
        schemaVersion: 3, id: 'feat-mis-cov', blueprint: 'feat', name: 'Boon of Guardian Lesser',
        effects: [{ type: 'defense', mode: 'Concealment %', value: 50, what: 'Cover (50%)' }]
      });
      const okFort = RuleEngine.sanitizeV3Entry({
        schemaVersion: 3, id: 'item-ok-fort', blueprint: 'armor', name: 'Light Fortification',
        effects: [{ type: 'defense', mode: 'Fortification %', value: 25, what: 'Critical Hits and Sneak Attacks' }]
      });
      const okCov = RuleEngine.sanitizeV3Entry({
        schemaVersion: 3, id: 'spl-ok-cov', blueprint: 'spell', name: 'Blur',
        effects: [{ type: 'defense', mode: 'Concealment %', value: 20, what: 'Miss Chance (Concealment)' }]
      });
      check(
        misFort.effects[0].type === 'effect' && misFort.effects[0].effectKind === 'rule'
        && Array.isArray(misFort._sanitizeWarnings) && misFort._sanitizeWarnings.some(w => w.startsWith('defense:misusedFortificationToRule:')),
        `sanitizeV3Entry failed to convert misused Fortification %: ${JSON.stringify(misFort.effects[0])}`
      );
      check(
        misCov.effects[0].type === 'effect' && misCov.effects[0].effectKind === 'rule'
        && Array.isArray(misCov._sanitizeWarnings) && misCov._sanitizeWarnings.some(w => w.startsWith('defense:misusedConcealmentToRule:')),
        `sanitizeV3Entry failed to convert misused Concealment %: ${JSON.stringify(misCov.effects[0])}`
      );
      check(
        okFort.effects[0].type === 'defense' && okFort.effects[0].mode === 'Fortification %'
        && okCov.effects[0].type === 'defense' && okCov.effects[0].mode === 'Concealment %',
        'sanitizeV3Entry altered legitimate Fortification % or Concealment % blocks'
      );

      const recChar = {
        schemaVersion: 3,
        name: 'Recursion Guard Test',
        level: 8,
        abilities: { str: 16, dex: 14, con: 14, int: 10, wis: 10, cha: 10 },
        bodySlots: {
          mainHand: {
            schemaVersion: 3, id: 'wpn-when-rec', blueprint: 'weapon', name: 'Undead Bane Mace',
            baseItemId: 'heavy-mace', category: 'Simple', damageDice: '1d8', dmgType: 'Bludgeoning',
            effects: [
              { type: 'when', flow: 'while', branches: [{ condKind: 'wieldingTwoWeapons', condText: '', effects: [{ type: 'stat', targets: ['atk.melee'], mode: 'flat', value: 1, btype: 'Untyped' }] }] }
            ]
          }
        },
        feats: [
          {
            schemaVersion: 3, id: 'feat-boon-elus-test', blueprint: 'feat', name: 'Boon of Elusiveness Lesser',
            effects: [
              { type: 'stat', targets: ['ac.dodge'], mode: 'flat', value: 2, btype: 'Dodge' },
              { type: 'effect', effectKind: 'rule', label: 'Area Evasion', text: 'Take 25% less damage from all area effects.' }
            ]
          },
          {
            schemaVersion: 3, id: 'feat-aura-test', blueprint: 'feat', name: 'Starlight Bulwark',
            effects: [
              { type: 'stat', targets: ['ac.sacred'], mode: 'flat', value: 2, btype: 'Sacred', recipient: 'allies', summary: '+2 Sacred AC to allies' }
            ]
          }
        ],
        customDb: [
          {
            schemaVersion: 3, id: 'wpn-when-rec', blueprint: 'weapon', name: 'Undead Bane Mace',
            effects: [
              { type: 'when', flow: 'while', branches: [{ condKind: 'wieldingTwoWeapons', condText: '', effects: [{ type: 'stat', targets: ['atk.melee'], mode: 'flat', value: 1, btype: 'Untyped' }] }] }
            ]
          }
        ]
      };
      const recSheet = RuleEngine.deriveSheet(recChar);
      check(
        Boolean(recSheet && Array.isArray(recSheet.activeRules) && Array.isArray(recSheet.defenses?.ruleNotes)),
        'deriveSheet crashed or omitted activeRules / defenses.ruleNotes on weapon with when block'
      );
      check(
        recSheet.defenses.ruleNotes.some(r => /25% less damage/i.test(r.text) && /-25% Area Dmg/i.test(r.chipLabel || ''))
        && recSheet.activeRules.some(r => r.category === 'aura' && /Starlight Bulwark/i.test(r.source)),
        `deriveSheet missing expected defense ruleNote or aura in activeRules: rules=${JSON.stringify(recSheet.activeRules)}`
      );
      check(
        RuleEngine._classifyV3RuleCategory('Improved Bull Rush', 'Do not provoke an attack of opportunity when performing a bull rush.') === 'rule'
        && RuleEngine._classifyV3RuleCategory('Combat Reflexes', 'Make extra AoOs per round equal to Dex modifier.') === 'rule'
        && RuleEngine._classifyV3RuleCategory('Improved Shield Bash', 'Retain shield AC bonus when shield bashing.') === 'rule'
        && RuleEngine._classifyV3RuleCategory('Area Evasion', 'Take 25% less damage from all area effects.') === 'defense'
        && RuleEngine._classifyV3RuleCategory('Cover', 'Grants 50% cover.') === 'defense',
        'RuleEngine._classifyV3RuleCategory leaked offensive/AoO feats into Defense & Saves or missed true defense rules'
      );
      [
        'At lvl 8 add a boon.\nBoon of Acid Lesser:\nYou get Acid Resist 10; you can set object on fire with a touch\nYou can acid a weapon you hold for additioanl 1d6 fire damage',
        'At lvl 8 add a boon.\nBoon of Cantrip Lesser:\nAdd 3 cantrips to your list\nOnce a day, imbue any item with one of those cantrip, this item can activate that cantrip with command word',
        'At lvl 8 add a boon.\nBoon of Cleanser Lesser:\nNon-Willing undead and construct creatures ignore you unless provoked\nYou get +2 morale bonus on saves and AC from undead sources',
        'At lvl 8 add a boon.\nBoon of Fire Lesser:\nYou get Fire Resist 10; you can set object on fire with a touch\nYou can ignite a weapon you hold for additioanl 1d6 fire damage',
        'At lvl 8 add a boon.\nBoon of Ice Lesser:\nYou get Cold Resist 10; you can cool/freeze objects with a touch\nYou can freeze a weapon you hold for additioanl 1d6 cold damage'
      ].forEach((bp) => {
        const sr = RuleEngine.scribeRuleText(bp, { blueprint: 'feat' });
        check(
          sr && sr.coverage !== 'full',
          `scribeRuleText must NOT mark multi-mechanic boon as coverage=full: ${sr?.entry?.name} cov=${sr?.coverage}`
        );
      });

      // (m) Rule Master flexible feat/lvl command parsing & progressive 0-token autocomplete
      const sheetAiCtx = {
        window: null,
        document: { readyState: 'loading', addEventListener: () => {}, querySelector: () => null, getElementById: () => null, body: { dataset: { page: 'sheet' } }, location: { pathname: '/character' } },
        location: { pathname: '/character', search: '', href: 'http://localhost/character' },
        localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
        character: {
          schemaVersion: 3, name: 'Autocomplete Hero', level: 8,
          customEntries: {
            'feat-boon-of-elusiveness-lesser': {
              schemaVersion: 3, id: 'feat-boon-of-elusiveness-lesser', blueprint: 'feat',
              name: 'Boon of Elusiveness Lesser', type: 'Homebrew', featKind: 'boon'
            }
          },
          customDb: []
        },
        console,
        setTimeout: () => 0,
        clearTimeout: () => {},
        setInterval: () => 0
      };
      sheetAiCtx.window = sheetAiCtx;
      sheetAiCtx.globalThis = sheetAiCtx;
      vmMod.createContext(sheetAiCtx);
      vmMod.runInContext(fs.readFileSync(path.join(ROOT, 'ai_assistant.js'), 'utf8'), sheetAiCtx, { filename: 'ai_assistant.js' });
      const sheetAi = sheetAiCtx.AiAssistant;
      const featVariants = [
        'feat lvl 8, Boon of Elusiveness Lesser',
        '/feat, lvl8 Boon of Elusiveness Lesser',
        '/feat: Boon of Elusiveness Lesser at lvl 8',
        '/lvl 8 feat: Boon of Elusiveness Lesser',
        '/lvl 8 boon: Boon of Elusiveness Lesser'
      ];
      featVariants.forEach((cmdStr) => {
        const parsed = sheetAi.tryParseInstantCommand(cmdStr);
        check(
          Boolean(parsed && parsed.command === 'add_feat' && parsed.args && parsed.args.level === 8 && parsed.args.name === 'Boon of Elusiveness Lesser'),
          `tryParseInstantCommand("${cmdStr}") failed: ${JSON.stringify(parsed)}`
        );
      });
      const legacyBoon = sheetAi.tryParseInstantCommand('boon: Dragon Breath, dmg: 4d8 Acid');
      check(Boolean(legacyBoon && legacyBoon.command === 'add_boon'), `inline boon: command regressed: ${JSON.stringify(legacyBoon)}`);
      const legacyLvlCleave = sheetAi.tryParseInstantCommand('lvl 5, feat: Cleave');
      check(Boolean(legacyLvlCleave && legacyLvlCleave.command === 'add_feat' && legacyLvlCleave.args.level === 5 && legacyLvlCleave.args.name === 'Cleave'), `legacy lvl 5 feat regressed: ${JSON.stringify(legacyLvlCleave)}`);

      const sugLvl = sheetAi.getInstantSuggestions('/lvl ');
      check(sugLvl.length > 0 && sugLvl.every(s => s.kind === 'fill' && /^\/lvl \d+ $/.test(s.cmd)), `"/lvl " suggestions failed: ${JSON.stringify(sugLvl)}`);
      const sugLvl8 = sheetAi.getInstantSuggestions('/lvl 8 ');
      check(sugLvl8.some(s => s.cmd === '/lvl 8 feat: ') && sugLvl8.some(s => s.cmd === '/lvl 8 power: '), `"/lvl 8 " next-step suggestions failed: ${JSON.stringify(sugLvl8)}`);
      const sugFeatBoon = sheetAi.getInstantSuggestions('/feat: boon');
      check(sugFeatBoon.some(s => s.cmd === '/feat: Boon of Elusiveness Lesser' && s.kind === 'cmd'), `"/feat: boon" custom autocomplete failed: ${JSON.stringify(sugFeatBoon)}`);
      const sugLvl8FeatBoon = sheetAi.getInstantSuggestions('/lvl 8 feat: boon');
      check(sugLvl8FeatBoon.some(s => s.cmd === '/lvl 8 feat: Boon of Elusiveness Lesser' && s.kind === 'cmd'), `"/lvl 8 feat: boon" autocomplete failed: ${JSON.stringify(sugLvl8FeatBoon)}`);
      const sugTab = sheetAi.getInstantSuggestions('/tab ');
      check(['play', 'prep', 'gear', 'build', 'dice'].every(t => sugTab.some(s => s.cmd === `/tab ${t}`)), `"/tab " suggestions failed: ${JSON.stringify(sugTab)}`);
    }
    const fullV3Instr = (() => {
      const vmCtx = { window: {}, console, RuleEngine };
      vmMod.createContext(vmCtx);
      vmMod.runInContext(fs.readFileSync(path.join(ROOT, 'rule_master.js'), 'utf8'), vmCtx);
      return {
        full: vmCtx.window.RuleMaster.getV3SystemInstruction(),
        spell: vmCtx.window.RuleMaster.getSystemInstructionForBlueprint('spell'),
        wondrous: vmCtx.window.RuleMaster.getSystemInstructionForBlueprint('wondrous'),
        contract: vmCtx.window.RuleMaster.V3_MECHANICS_CONTRACT,
        schemaFull: vmCtx.window.RuleMaster.V3_ENTRIES_JSON_SCHEMA,
        schemaSpell: vmCtx.window.RuleMaster.getSchemaForBlueprint('spell'),
        stampedLocal: vmCtx.window.RuleMaster._stampAiResolvedList([
          { id: 'spl-plane-shift', name: 'Plane Shift', _fromLocalSiteDb: true },
          { id: 'spl-custom-x', name: 'Custom Spell' }
        ])
      };
    })();
    check(
      fullV3Instr.stampedLocal?.[0]?._fromLocalSiteDb === true
      && !fullV3Instr.stampedLocal?.[0]?._fromAi
      && fullV3Instr.stampedLocal?.[1]?._fromAi === true,
      `RuleMaster._stampAiResolvedList must NOT stamp _fromAi on _fromLocalSiteDb SRD hits: ${JSON.stringify(fullV3Instr.stampedLocal)}`
    );
    check(
      fullV3Instr.full.includes('dialCost') && fullV3Instr.full.includes('spellSlot')
      && fullV3Instr.full.includes('TIMED RETALIATION') && fullV3Instr.full.includes('powers[]')
      && fullV3Instr.spell.includes('dialCost') && fullV3Instr.spell.includes('powers[]')
      && fullV3Instr.spell.length < fullV3Instr.full.length * 0.55,
      `RuleMaster Prompt: full & spell micro-prompt must teach dialCost(spellSlot) & timed powers[] while staying < 55% (${fullV3Instr.spell.length}/${fullV3Instr.full.length})`
    );
    check(
      Boolean(fullV3Instr.schemaFull?.properties?.entries?.items?.properties?.delivery?.properties?.target)
      && Boolean(fullV3Instr.schemaSpell?.properties?.entries?.items?.properties?.delivery?.properties?.target),
      'RuleMaster Schema: delivery.properties.target must exist in full & spell schemas'
    );
    const legoPrompt = RuleEngine.buildLegoAssemblyPrompt('Justice of the Wyrm King', []);
    check(legoPrompt.includes('dialCost') && legoPrompt.includes('powers[]'),
      'RuleEngine.buildLegoAssemblyPrompt must teach timed retaliation powers[] and cast-time dialCost');

    // Passive effects[] + combatScope vs. activated powers[] contract boundary (Collar of Pain root cause)
    const collarLegoPrompt = RuleEngine.buildLegoAssemblyPrompt('Collar of Pain', []);
    check(
      !fullV3Instr.contract.includes('save DC, or damage roll MUST be emitted in top-level powers[]')
      && fullV3Instr.contract.includes('ACTIVATED POWERS vs. PASSIVE EFFECTS')
      && fullV3Instr.contract.includes('"combatScope": "melee"|"ranged"|"both"')
      && fullV3Instr.wondrous.includes('combatScope')
      && fullV3Instr.wondrous.includes('NEVER wrap passive effects in "powers[]"')
      && collarLegoPrompt.includes('PASSIVE EFFECTS vs. ACTIVATED POWERS')
      && collarLegoPrompt.includes('"combatScope": "melee"|"ranged"|"both"'),
      'Passive effects[] + combatScope vs. activated powers[] boundary must stay synced across RuleMaster & RuleEngine prompts'
    );

    const inspDice = RuleEngine.inspectFormula('4d6 + 2 * @sacrifice_slot', { customVars: { sacrifice_slot: 3 } });
    const inspArr = RuleEngine.inspectFormula('2 * @sacrifice_slot', { customVars: ['sacrifice_slot'] });
    check(
      inspDice.unknown.length === 0
      && Array.isArray(inspDice.usedCustomVars) && inspDice.usedCustomVars[0] === 'sacrifice_slot'
      && inspDice.samples[0]?.value === '4d6+6'
      && inspArr.unknown.length === 0 && inspArr.samples[0]?.value === 6,
      `RuleEngine.inspectFormula custom @varKey failed: inspDice=${JSON.stringify(inspDice)} inspArr=${JSON.stringify(inspArr)}`
    );

    const recipe7 = (fsSandbox.guideRecipes || []).find(g => g && g.entry && g.entry.id === 'spl-guide-justice-wyrm-king');
    const r7Val = recipe7 ? RuleEngine.validateV3Entry(recipe7.entry, { checkRawFirst: true, defaultBlueprint: 'spell' }) : null;
    const r7IsoChar = { customEntries: {}, customDb: [] };
    const r7Dials = recipe7 ? RuleEngine.getSpellCastSlotDials(recipe7.entry, r7IsoChar) : [];
    const r7Buff = recipe7 ? RuleEngine.buildBuffObject(RuleEngine.resolveSpellBuffSpec(recipe7.entry, r7IsoChar, 14), { casterLevel: 14, dialValues: { sacrifice_slot: 5 } }) : null;
    const r7Powers = r7Buff ? RuleEngine.expandEntryPowers(r7Buff, { casterLevel: 14 }) : [];
    const r7Rt = recipe7 ? fsSandbox.exportEntry(fsSandbox.fromCanonicalV3(JSON.parse(JSON.stringify(recipe7.entry)))) : null;
    const r7RtRoll = r7Rt?.powers?.[0]?.effects?.[0];
    check(
      Boolean(recipe7 && r7Val?.ok && r7Val?.rawOk)
      && r7Dials.length === 1 && r7Dials[0]?.varKey === 'sacrifice_slot'
      && r7Powers[0]?.damageParts?.[0]?.dice === '4d6'
      && r7Powers[0]?.damageParts?.[0]?.bonus === 10
      && r7Powers[0]?.damageParts?.[0]?.type === 'Untyped'
      && r7RtRoll?.scaling === 'perVar' && r7RtRoll?.varKey === 'sacrifice_slot' && r7RtRoll?.varMode === 'flat' && r7RtRoll?.amount === 2,
      `ForgeSandbox Guide Recipe #7 failed: ok=${r7Val?.ok} rawOk=${r7Val?.rawOk} rawErrors=${JSON.stringify(r7Val?.rawErrors)} errs=${JSON.stringify(r7Val?.errors)} dials=${JSON.stringify(r7Dials.map(d => d.varKey))} dp=${JSON.stringify(r7Powers[0]?.damageParts)} rtRoll=${JSON.stringify(r7RtRoll)}`
    );

    // Rule Master 0-Token Clarification Chips regressions
    check(typeof fsSandbox.buildCraftClarifications === 'function', 'ForgeSandbox.buildCraftClarifications must be exported');
    check(typeof fsSandbox.applyClarificationChoice === 'function', 'ForgeSandbox.applyClarificationChoice must be exported');

    const prevEntry = fsSandbox.state.entry;
    const prevClars = fsSandbox.state.ui.clarifications;
    try {
      // 1. Collar of Pain: Slotless wondrous + Damage roll without combatScope
      const collarEntry = fsSandbox.fromCanonicalV3({
        schemaVersion: 3,
        id: 'test_collar_clarify',
        blueprint: 'wondrous',
        name: 'Collar of Pain',
        item: { subtype: 'wondrous', slot: 'Slotless', consumable: false, price: 50000, casterLevel: 12 },
        effects: [{ type: 'roll', kind: 'Damage', count: 2, die: 'd8', flat: 0, dmgType: 'Untyped' }]
      });
      const collarQs = fsSandbox.buildCraftClarifications(collarEntry, 'Melee weapons deal +2d8 damage', { wasUnpinned: false });
      const scopeQ = collarQs.find(q => q.id === 'scope-0');
      const slotQ = collarQs.find(q => q.id === 'slot');
      check(
        Boolean(scopeQ && slotQ)
        && scopeQ.options.map(o => o.label).join('|') === 'Melee Weapons|Ranged Weapons|All Weapons|Keep Direct'
        && slotQ.options.map(o => o.label).join('|') === 'Neck|Keep Slotless',
        `Collar clarification mismatch: ${JSON.stringify(collarQs.map(q => ({ id: q.id, opts: q.options.map(o => o.label) })))}`
      );
      fsSandbox.state.entry = collarEntry;
      fsSandbox.state.history = { past: [], future: [], lastPath: '', lastTs: 0 };
      fsSandbox.state.ui.clarifications = collarQs.slice();
      fsSandbox.applyClarificationChoice('scope-0', 0);
      fsSandbox.applyClarificationChoice('slot', 0);
      check(
        fsSandbox.state.entry.effects[0].combatScope === 'melee'
        && fsSandbox.state.entry.item.slot === 'Throat'
        && fsSandbox.state.ui.clarifications.length === 0,
        `Collar clarification apply mismatch: scope=${fsSandbox.state.entry.effects[0]?.combatScope} slot=${fsSandbox.state.entry.item?.slot} rem=${fsSandbox.state.ui.clarifications.length}`
      );
      fsSandbox.undoEntry();
      check(
        fsSandbox.state.entry.item.slot === 'Slotless',
        `Collar clarification undo must revert item.slot to Slotless, got ${fsSandbox.state.entry.item?.slot}`
      );

      // 2. Ring of Health: uncapped perCL stat scaling (no slot or btype noise)
      const ringHealthEntry = fsSandbox.fromCanonicalV3({
        schemaVersion: 3,
        id: 'test_ring_health_clarify',
        blueprint: 'wondrous',
        name: 'Ring of Health',
        item: { subtype: 'wondrous', slot: 'Ring', consumable: false, price: 20000, casterLevel: 5 },
        effects: [{ type: 'stat', mode: 'perCL', perVal: 3, perStep: 1, max: '', btype: 'Untyped', targets: ['hp.max'] }]
      });
      const ringQs = fsSandbox.buildCraftClarifications(ringHealthEntry, 'Ring of Health: +3 hp per lvl', { wasUnpinned: false });
      check(
        ringQs.length === 1 && ringQs[0].id === 'percl-cap-0'
        && ringQs[0].options.map(o => o.label).join('|') === 'Keep Uncapped (∞)|Max +5|Max +10|Max +20',
        `Ring of Health clarification mismatch: ${JSON.stringify(ringQs.map(q => ({ id: q.id, opts: q.options.map(o => o.label) })))}`
      );
      fsSandbox.state.entry = ringHealthEntry;
      fsSandbox.state.history = { past: [], future: [], lastPath: '', lastTs: 0 };
      fsSandbox.state.ui.clarifications = ringQs.slice();
      fsSandbox.applyClarificationChoice('percl-cap-0', 2);
      check(
        fsSandbox.state.entry.effects[0].max === 10,
        `Ring of Health Max +10 apply mismatch: max=${fsSandbox.state.entry.effects[0]?.max}`
      );
      const ringCappedPromptQs = fsSandbox.buildCraftClarifications(ringHealthEntry, 'Ring of Health: +3 hp per lvl, max +15', { wasUnpinned: false });
      check(
        ringCappedPromptQs.length === 0,
        `Ring of Health explicit max prompt must suppress percl-cap question, got ${JSON.stringify(ringCappedPromptQs.map(q => q.id))}`
      );

      // 3. Clean official SRD-style item: 0 noise
      const cleanRing = fsSandbox.fromCanonicalV3({
        schemaVersion: 3,
        id: 'test_ring_prot_clarify',
        blueprint: 'wondrous',
        name: 'Ring of Protection +2',
        item: { subtype: 'wondrous', slot: 'Ring', consumable: false, price: 8000, casterLevel: 5 },
        effects: [{ type: 'stat', mode: 'flat', val: 2, btype: 'Deflection', targets: ['ac'] }]
      });
      const cleanQs = fsSandbox.buildCraftClarifications(cleanRing, 'Ring of Protection +2', { wasUnpinned: false });
      check(cleanQs.length === 0, `Clean Ring of Protection must return 0 clarifications, got ${JSON.stringify(cleanQs.map(q => q.id))}`);

      // 4. Unpinned blank-canvas craft: Untyped AC bonus + blueprint confirmation, max 3
      const unpinnedEntry = fsSandbox.fromCanonicalV3({
        schemaVersion: 3,
        id: 'test_unpinned_clarify',
        blueprint: 'feat',
        name: 'Ward of Iron',
        effects: [{ type: 'stat', mode: 'flat', val: 2, btype: 'Untyped', targets: ['ac'] }]
      });
      const unpinnedQs = fsSandbox.buildCraftClarifications(unpinnedEntry, 'Ward of Iron: +2 AC', { wasUnpinned: true });
      const btypeQ = unpinnedQs.find(q => q.id === 'btype-0');
      const bpQ = unpinnedQs.find(q => q.id === 'blueprint');
      check(
        unpinnedQs.length <= 3 && Boolean(btypeQ && bpQ)
        && btypeQ.options.map(o => o.label).join('|') === 'Deflection|Natural Armor|Dodge|Insight|Keep Untyped',
        `Unpinned clarification mismatch: ${JSON.stringify(unpinnedQs.map(q => ({ id: q.id, opts: q.options.map(o => o.label) })))}`
      );
      fsSandbox.state.entry = unpinnedEntry;
      fsSandbox.state.history = { past: [], future: [], lastPath: '', lastTs: 0 };
      fsSandbox.state.ui.clarifications = unpinnedQs.slice();
      fsSandbox.applyClarificationChoice('btype-0', 0);
      check(
        fsSandbox.state.entry.effects[0].btype === 'Deflection',
        `Unpinned bonus type apply mismatch: btype=${fsSandbox.state.entry.effects[0]?.btype}`
      );
    } finally {
      fsSandbox.state.entry = prevEntry;
      fsSandbox.state.ui.clarifications = prevClars;
    }

    // 2-Layer Composite Gear Architecture (Generic Token Normalization + Fortification % + Hybrid Catalog-Grounded AI Assembly)
    require(path.join(ROOT, 'srd_compendium.js'));
    const SC = global.SrdCompendium;
    const IA = global.ItemAssembler;
    if (SC && IA) {
      const comp1 = IA.parseNaturalLanguageItem('Mithral Chain Mail +5, Fortification Light (%25)');
      const comp2 = IA.parseNaturalLanguageItem('Adamantine Great Sword +2, Burst Flaming');
      const comp3 = IA.parseNaturalLanguageItem('Mithral FullPlate +1, Fortification (Heavy)');
      check(
        Boolean(comp1)
        && comp1.baseItemId === 'arm-chainmail'
        && comp1.material === 'mat-mithral'
        && comp1.enhancementBonus === 5
        && comp1.enhancements.includes('enh-fortification')
        && comp1.cost === 40150
        && comp1.armor?.armorBonus === 5
        && comp1.armor?.maxDex === 4
        && comp1.armor?.armorCheckPenalty === -2
        && comp1.armor?.arcaneSpellFailure === 20
        && comp1.armor?.speed === 30,
        `ItemAssembler generic normalization failed for Mithral Chain Mail: ${JSON.stringify(comp1 && { baseItemId: comp1.baseItemId, mat: comp1.material, enh: comp1.enhancementBonus, enhs: comp1.enhancements, cost: comp1.cost, armor: comp1.armor })}`
      );
      check(
        Boolean(comp2 && comp2.baseItemId === 'wpn-greatsword' && comp2.material === 'mat-adamantine' && comp2.enhancements.includes('enh-flaming-burst'))
        && Boolean(comp3 && comp3.baseItemId === 'arm-full-plate' && comp3.material === 'mat-mithral' && comp3.enhancements.includes('enh-fortification-heavy')),
        `ItemAssembler generic spacing/order normalization failed: comp2=${JSON.stringify(comp2 && { b: comp2.baseItemId, e: comp2.enhancements })} comp3=${JSON.stringify(comp3 && { b: comp3.baseItemId, e: comp3.enhancements })}`
      );

      // Fortification % V3 defense mode + partial crit Immunity auto-normalization + Forge round-trip + compile
      const sanFort = RuleEngine.sanitizeV3Entry({
        schemaVersion: 3,
        id: 'test_fort_san',
        blueprint: 'armor',
        name: 'Test Fortification Armor',
        effects: [
          { type: 'defense', mode: 'Fortification %', value: 50 },
          { type: 'defense', mode: 'Immunity', what: 'Critical Hits', value: 25 }
        ]
      });
      const fortFromForge = fsSandbox.exportEntry(fsSandbox.fromCanonicalV3(sanFort));
      const compiledFort = RuleEngine.evaluateV3Entry({
        effects: [{ type: 'defense', mode: 'Fortification %', value: 25 }]
      }, { casterLevel: 5, level: 5 });
      check(
        sanFort.effects[0].mode === 'Fortification %' && sanFort.effects[0].value === 50
        && sanFort.effects[1].mode === 'Fortification %' && sanFort.effects[1].value === 25
        && fortFromForge.effects[0].mode === 'Fortification %' && fortFromForge.effects[0].value === 50
        && compiledFort.defenses.some(d => d.kind === 'fortification' && d.value === 25)
        && !compiledFort.defenses.some(d => d.kind === 'immunity'),
        `Fortification % sync check failed: san=${JSON.stringify(sanFort.effects)} rt=${JSON.stringify(fortFromForge.effects)} comp=${JSON.stringify(compiledFort.defenses)}`
      );

      // Layer 2: Hybrid Catalog-Grounded AI Assembly (hallucinated armor + MIC-less hybrid + no token swallow)
      const rmGroundCtx = { window: { SrdCompendium: SC, ItemAssembler: IA, RuleEngine }, globalThis: { SrdCompendium: SC, ItemAssembler: IA, RuleEngine }, console };
      vmMod.createContext(rmGroundCtx);
      vmMod.runInContext(fs.readFileSync(path.join(ROOT, 'rule_master.js'), 'utf8'), rmGroundCtx);
      const rmG = rmGroundCtx.window.RuleMaster;

      const brokenAi = {
        schemaVersion: 3,
        id: 'test_broken_ai_armor',
        blueprint: 'armor',
        name: 'Mithral Chain Mail +5, Fortification (Light)',
        baseItemId: 'chain_shirt',
        material: 'standard',
        enhancementBonus: 0,
        enhancements: [],
        gpValue: 30300,
        item: { subtype: 'Armor', slot: 'Torso', price: 30300 },
        armor: { armorType: 'Light', armorBonus: 4, maxDex: 4, armorCheckPenalty: -2, arcaneSpellFailure: 20, speed: 30 },
        effects: [
          { type: 'stat', mode: 'flat', btype: 'Enhancement', targets: ['ac.armor'], value: 5 },
          { type: 'defense', mode: 'Immunity', what: 'Critical Hits', value: 25 }
        ]
      };
      const grounded1 = rmG.hydrateCompositeAiEntry(brokenAi, 'Mithral Chain Mail +5, Fortification Light (%25)');
      check(
        grounded1._groundedComposite === true
        && grounded1.baseItemId === 'arm-chainmail'
        && grounded1.material === 'mat-mithral'
        && grounded1.enhancementBonus === 5
        && grounded1.enhancements.includes('enh-fortification')
        && grounded1.cost === 40150
        && grounded1.slot === 'Armor'
        && grounded1.armor?.speed === 30
        && !grounded1.effects.some(e => e.type === 'stat' && Array.isArray(e.targets) && e.targets.includes('ac.armor'))
        && !grounded1.effects.some(e => e.type === 'defense' && e.mode === 'Immunity' && /crit/i.test(String(e.what || ''))),
        `hydrateCompositeAiEntry failed to fix broken armor JSON: ${JSON.stringify({ b: grounded1.baseItemId, m: grounded1.material, e: grounded1.enhancementBonus, enhs: grounded1.enhancements, c: grounded1.cost, s: grounded1.slot, fx: grounded1.effects })}`
      );

      const hybridAi = {
        schemaVersion: 3,
        id: 'test_hybrid_soulfire',
        blueprint: 'armor',
        name: '+5 Mithral Chainmail of Soulfire',
        baseItemId: 'chainmail',
        material: 'mithral',
        enhancementBonus: 5,
        enhancements: ['soulfire'],
        gpValue: 50000,
        item: { subtype: 'Armor', slot: 'Body', price: 50000 },
        effects: [{ type: 'defense', mode: 'Immunity', what: 'Death Effects' }]
      };
      const grounded2 = rmG.hydrateCompositeAiEntry(hybridAi, '+5 Mithral Chainmail of Soulfire');
      check(
        grounded2._groundedComposite === true
        && grounded2.baseItemId === 'arm-chainmail'
        && grounded2.material === 'mat-mithral'
        && grounded2.enhancementBonus === 5
        && grounded2.armor?.speed === 30
        && grounded2.armor?.maxDex === 4
        && grounded2.effects.some(e => e.type === 'defense' && e.mode === 'Immunity' && e.what === 'Death Effects'),
        `hydrateCompositeAiEntry failed hybrid MIC-less Soulfire merge: ${JSON.stringify({ b: grounded2.baseItemId, m: grounded2.material, e: grounded2.enhancementBonus, fx: grounded2.effects })}`
      );

      // Sword of Defence +5: hydrateCompositeAiEntry (+5 followed by colon, Adamantine, long sword, Keen, 4 extra effects)
      const swordPromptG = 'Sword of Defence +5: Adamantine +5 long sword, +12 Acid damage, Sharpened, Keen, Collision 5; Major 2( weapon damage dice increase 2 step, 1d8 becomes 3d8); Gain +4 circumstance bonus to AC';
      const rawAiSwordG = {
        schemaVersion: 3, id: 'wpn-sword-of-defence-5', blueprint: 'weapon', name: 'Sword of Defence +5', type: 'Weapon',
        effects: [
          { type: 'stat', mode: 'flat', btype: 'Circumstance', targets: ['ac.total'], value: 4 },
          { type: 'roll', kind: 'Damage', scaling: 'flat', count: 12, die: 'flat', flat: 0, dmgType: 'Acid', combatScope: 'melee' },
          { type: 'stat', mode: 'flat', btype: 'Untyped', targets: ['dmg.melee'], value: 5 },
          { type: 'stat', mode: 'flat', btype: 'Untyped', targets: ['weapon.damageDieStep'], value: 2 }
        ],
        powers: []
      };
      const hydratedSwordG = rmG.hydrateCompositeAiEntry(rawAiSwordG, swordPromptG);
      check(hydratedSwordG
        && hydratedSwordG.baseItemId === 'wpn-longsword'
        && hydratedSwordG.material === 'mat-adamantine'
        && hydratedSwordG.enhancementBonus === 5
        && Array.isArray(hydratedSwordG.enhancements) && hydratedSwordG.enhancements.includes('enh-keen')
        && Array.isArray(hydratedSwordG.effects) && hydratedSwordG.effects.filter(e => e.type === 'stat' || e.type === 'roll').length >= 4,
        `hydrateCompositeAiEntry(Sword of Defence +5) mismatch: base=${hydratedSwordG?.baseItemId} mat=${hydratedSwordG?.material} enh=${hydratedSwordG?.enhancementBonus} enhs=${JSON.stringify(hydratedSwordG?.enhancements)}`);

      // Custom weapon.damageDice explicitly mentioned in query must survive hydrateCompositeAiEntry; unmentioned hallucination must stay grounded
      const custom3d8Sword = rmG.hydrateCompositeAiEntry(
        Object.assign({}, rawAiSwordG, { weapon: { damageDice: '3d8' }, modes: [{ id: 'melee-1h', damageDice: '1d8', weapon: { damageDice: '1d8' } }] }),
        swordPromptG
      );
      check(custom3d8Sword && custom3d8Sword.weapon && custom3d8Sword.weapon.damageDice === '3d8'
        && (!Array.isArray(custom3d8Sword.modes) || custom3d8Sword.modes.every(m => m.damageDice === '3d8' && m.weapon.damageDice === '3d8')),
        `hydrateCompositeAiEntry must preserve explicitly requested 3d8 damageDice, got ${JSON.stringify(custom3d8Sword?.weapon)} modes=${JSON.stringify(custom3d8Sword?.modes)}`);
      const unmentionedDiceSword = rmG.hydrateCompositeAiEntry(
        Object.assign({}, rawAiSwordG, { weapon: { damageDice: '2d8' } }),
        '+2 Keen Adamantine Longsword'
      );
      check(unmentionedDiceSword && unmentionedDiceSword.weapon && unmentionedDiceSword.weapon.damageDice === '1d8',
        `hydrateCompositeAiEntry must ground unmentioned AI damageDice back to 1d8, got ${unmentionedDiceSword?.weapon?.damageDice}`);

      const soulfireZeroTok = rmG.resolveLocalZeroTokenQuery('+5 Mithral Chainmail of Soulfire', 'Equipment');
      check(
        Array.isArray(soulfireZeroTok) && soulfireZeroTok.length === 0,
        `resolveLocalZeroTokenQuery must not swallow unrecognized enhancement tokens (Soulfire), got ${soulfireZeroTok.length} hit(s)`
      );

      // ForgeSandbox round-trip: Mithral Chainmail +5, Light Fortification must preserve exact stats, cost & Fortification %
      const fortRt = fsSandbox.exportEntry(fsSandbox.fromCanonicalV3(comp1));
      check(
        (fortRt.baseItemId === 'chainmail' || fortRt.baseItemId === 'arm-chainmail')
        && fortRt.armor?.armorBonus === 5
        && fortRt.armor?.maxDex === 4
        && fortRt.armor?.armorCheckPenalty === -2
        && fortRt.armor?.arcaneSpellFailure === 20
        && fortRt.armor?.speed === 30
        && fortRt.effects?.[0]?.mode === 'Fortification %'
        && fortRt.effects?.[0]?.value === 25,
        `ForgeSandbox Mithral Chainmail +5 Fortification round-trip failed: ${JSON.stringify({ b: fortRt.baseItemId, cost: fortRt.gpValue, armor: fortRt.armor, fx: fortRt.effects })}`
      );

      // UI.Calm.summarizeBlocks must surface enhancements[] / Fortification 25% even when effects[] is empty
      const uiCtx = { window: { SrdCompendium: SC, RuleEngine }, console };
      uiCtx.globalThis = uiCtx.window;
      vmMod.createContext(uiCtx);
      vmMod.runInContext(fs.readFileSync(path.join(ROOT, 'ui_components.js'), 'utf8'), uiCtx);
      const calmSum = uiCtx.window.UI?.Calm?.summarizeBlocks({
        blueprint: 'armor',
        name: 'Mithral Chainmail +5',
        baseItemId: 'arm-chainmail',
        material: 'mat-mithral',
        enhancementBonus: 5,
        enhancements: ['enh-fortification'],
        armor: { armorBonus: 5, maxDex: 4, armorCheckPenalty: -2, arcaneSpellFailure: 20, speed: 30 },
        effects: []
      }, { kind: 'Item' });
      check(
        Boolean(calmSum && Array.isArray(calmSum.fullChips) && calmSum.fullChips.some(c => /Fortification 25%/i.test(c))),
        `UI.Calm.summarizeBlocks failed to show Fortification 25% for enhancements[]: ${JSON.stringify(calmSum?.fullChips)}`
      );

      // Speed bonus typing & speed.all regression (Dualist Boots Untyped +10 speed.all must stack with Enhancement +15)
      const makeSpeedTestChar = (feetEffects, extraSlots = {}) => ({
        name: 'Speed Probe',
        classes: 'Fighter 5',
        baseSpeed: 30,
        abilities: { str: 14, dex: 14, con: 14, int: 10, wis: 10, cha: 10 },
        buffs: [{
          id: 'buf-speed-enh-15',
          name: 'Enhancement Stride',
          active: true,
          schemaVersion: 3,
          effects: [{ type: 'stat', targets: ['speed.land'], mode: 'flat', value: 15, btype: 'Enhancement' }]
        }],
        bodySlots: Object.assign({
          feet: {
            schemaVersion: 3,
            id: 'mi-dualist-boots-test',
            blueprint: 'wondrous',
            name: 'Dualist Boots',
            item: { subtype: 'Wondrous', slot: 'Feet', consumable: false, price: 12000, casterLevel: 5 },
            effects: feetEffects
          }
        }, extraSlots),
        gearPool: [],
        weapons: [],
        customEntries: {},
        customDb: []
      });
      const spdUntyped = RuleEngine.deriveSheet(makeSpeedTestChar([
        { type: 'stat', targets: ['speed.all'], mode: 'flat', value: 10, btype: 'Untyped' },
        { type: 'stat', targets: ['ac.dodge'], mode: 'flat', value: 4, btype: 'Dodge' }
      ]));
      const spdEnh = RuleEngine.deriveSheet(makeSpeedTestChar([
        { type: 'stat', targets: ['speed.all'], mode: 'flat', value: 10, btype: 'Enhancement' }
      ]));
      const spdFlyChar = makeSpeedTestChar([
        { type: 'stat', targets: ['speed.all'], mode: 'flat', value: 10, btype: 'Untyped' }
      ], {
        shoulders: {
          schemaVersion: 3,
          id: 'mi-wings-test',
          blueprint: 'wondrous',
          name: 'Wings of Flying Test',
          item: { subtype: 'Wondrous', slot: 'Shoulders / Cloak', consumable: false, price: 54000, casterLevel: 10 },
          effects: [{ type: 'stat', targets: ['speed.fly'], mode: 'flat', value: 60, btype: 'Untyped' }]
        }
      });
      spdFlyChar.buffs = [];
      const spdFly = RuleEngine.deriveSheet(spdFlyChar);
      check(
        spdUntyped.combat.speed.land === 55
        && spdEnh.combat.speed.land === 45
        && spdFly.combat.speed.land === 40
        && spdFly.combat.speed.fly === 70
        && spdUntyped.combat.speed.fly === 0,
        `Speed stacking/speed.all check failed: untypedLand=${spdUntyped.combat.speed.land} enhLand=${spdEnh.combat.speed.land} flyCharLand=${spdFly.combat.speed.land} flyCharFly=${spdFly.combat.speed.fly} untypedFly=${spdUntyped.combat.speed.fly}`
      );

      // Canonical target aliases & applyV3Patch (Belt of Guardian: weapon_damage_dice -> weapon.damageDieStep, item.slot)
      check(
        RuleEngine.resolveCanonicalV3Target('weapon_damage_dice').canonical === 'weapon.damageDieStep'
        && RuleEngine.resolveCanonicalV3Target('damage_die_step').canonical === 'weapon.damageDieStep'
        && RuleEngine.resolveCanonicalV3Target('weapon_extra_base_dice').canonical === 'weapon.extraBaseDice'
        && RuleEngine.resolveCanonicalV3Target('extra_base_dice').canonical === 'weapon.extraBaseDice',
        'RuleEngine.resolveCanonicalV3Target must map weapon_damage_dice/damage_die_step to weapon.damageDieStep and weapon_extra_base_dice/extra_base_dice to weapon.extraBaseDice'
      );
      const prevEntryP = fsSandbox.state.entry;
      try {
        fsSandbox.state.entry = fsSandbox.fromCanonicalV3({
          schemaVersion: 3,
          id: 'test_belt_patch',
          blueprint: 'wondrous',
          name: 'Belt of Guardian',
          item: { subtype: 'Wondrous Item', slot: 'Slotless', consumable: false, price: 0, casterLevel: 0 },
          effects: []
        });
        const patchRes = fsSandbox.applyV3Patch({
          item: { slot: 'Belt' },
          effects: [{ type: 'stat', target: 'weapon_damage_dice', bonusType: 'untyped', value: 2 }]
        });
        const patchExp = fsSandbox.exportEntry(fsSandbox.state.entry);
        check(
          patchRes.ok === true
          && fsSandbox.state.entry.item.slot === 'Waist'
          && patchExp.effects?.[0]?.targets?.[0] === 'weapon.damageDieStep'
          && patchExp.effects?.[0]?.target === undefined
          && patchExp.effects?.[0]?.bonusType === undefined,
          `applyV3Patch Belt of Guardian regression failed: ok=${patchRes.ok} slot=${fsSandbox.state.entry.item?.slot} eff=${JSON.stringify(patchExp.effects?.[0])}`
        );
      } finally {
        fsSandbox.state.entry = prevEntryP;
      }

      // Equip/Unequip V3 modes[] preservation + legacy bodySlot hydration (Belt of Guardian)
      const csCtx = { window: { RuleEngine }, console };
      csCtx.globalThis = csCtx.window;
      vmMod.createContext(csCtx);
      vmMod.runInContext(fs.readFileSync(path.join(ROOT, 'char_store.js'), 'utf8'), csCtx);
      const CS = csCtx.window.CharStore;
      check(Boolean(CS && typeof CS.replaceDoc === 'function'), 'CharStore.replaceDoc must be available for equip modes regression');
      if (CS && typeof CS.replaceDoc === 'function') {
        const beltV3 = {
          schemaVersion: 3,
          id: 'mi-belt-guardian-eq',
          blueprint: 'wondrous',
          name: 'Belt of Guardian',
          category: 'Belt',
          slot: 'Waist / Belt',
          item: { subtype: 'Wondrous Item', slot: 'Waist / Belt', consumable: false, price: 0, casterLevel: 0 },
          effects: [],
          powers: [],
          modes: [
            { id: 'off', name: 'Inactive', label: 'Inactive', effects: [] },
            {
              id: 'aoo',
              name: 'AoO Triggered',
              label: 'AoO (+2 Atk, +2 Die Steps)',
              combatScope: 'melee',
              effects: [
                { type: 'stat', mode: 'flat', btype: 'Untyped', targets: ['atk.melee'], value: 2 },
                { type: 'stat', mode: 'flat', btype: 'Untyped', targets: ['weapon.damageDieStep'], value: 2 }
              ]
            }
          ]
        };
        CS.replaceDoc({
          id: 'test_char_belt_modes',
          name: 'Belt Tester',
          classes: 'Fighter 5',
          abilities: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 10 },
          bodySlots: {},
          gearPool: [],
          weapons: [{ id: 'w1', name: 'Longsword', type: 'Melee', dice: '1d8', damage: '1d8', crit: '19-20/x2', equipped: true }],
          buffs: [],
          activeModes: {},
          customEntries: {},
          customDb: []
        });
        CS.dispatch({ type: 'inventory/addPoolItem', payload: { item: beltV3 } });
        const addedBelt = CS.getDoc().gearPool.find(p => p && p.name === 'Belt of Guardian');
        CS.dispatch({ type: 'inventory/equipPoolItem', payload: { itemId: addedBelt.id, forceSlotKey: 'waist' } });
        const eqDoc = CS.getDoc();
        const shOff = RuleEngine.deriveSheet(eqDoc);
        const amOff = RuleEngine.getActivationModes(shOff._workingSnapshot);
        const beltAm = amOff.find(a => a && a.name === 'Belt of Guardian');
        const atkOff = RuleEngine.evaluateWeaponAttack(shOff._workingSnapshot, eqDoc.weapons[0]);
        const atkOffAoO = RuleEngine.evaluateWeaponAttack(shOff._workingSnapshot, eqDoc.weapons[0], { isAoO: true });
        const onDoc = Object.assign({}, eqDoc, { activeModes: { [beltAm?.entryId || addedBelt.id]: 'aoo' } });
        const shOn = RuleEngine.deriveSheet(onDoc);
        const atkOnNormal = RuleEngine.evaluateWeaponAttack(shOn._workingSnapshot, eqDoc.weapons[0]);
        const atkOnAoO = RuleEngine.evaluateWeaponAttack(shOn._workingSnapshot, eqDoc.weapons[0], { isAoO: true });
        check(
          Array.isArray(eqDoc.bodySlots?.waist?.modes) && eqDoc.bodySlots.waist.modes.length === 2
          && Boolean(eqDoc.bodySlots?.waist?.id)
          && Boolean(beltAm && beltAm.modes.some(m => m.id === 'aoo' && m.combatScope === 'melee'))
          && atkOffAoO.netAttackBonus === atkOff.netAttackBonus && atkOffAoO.effectiveDice === '1d8'
          && atkOnNormal.netAttackBonus === atkOff.netAttackBonus && atkOnNormal.effectiveDice === '1d8'
          && atkOnAoO.netAttackBonus === atkOff.netAttackBonus + 2 && atkOnAoO.effectiveDice === '3d6',
          `Belt equip AoO isolation regression failed: waistModes=${eqDoc.bodySlots?.waist?.modes?.length} offAoO=${atkOffAoO.netAttackBonus}/${atkOffAoO.effectiveDice} onNormal=${atkOnNormal.netAttackBonus}/${atkOnNormal.effectiveDice} onAoO=${atkOnAoO.netAttackBonus}/${atkOnAoO.effectiveDice}`
        );

        // Legacy already-equipped recovery: bodySlots.waist stripped of modes[], linked to gearPool item with modes[]
        const legacyDoc = {
          id: 'test_char_belt_legacy',
          name: 'Legacy Belt Tester',
          classes: 'Fighter 5',
          abilities: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 10 },
          bodySlots: { waist: { poolItemId: beltV3.id, name: 'Belt of Guardian', active: true, effects: [] } },
          gearPool: [beltV3],
          weapons: [{ id: 'w1', name: 'Longsword', type: 'Melee', dice: '1d8', damage: '1d8', crit: '19-20/x2', equipped: true }],
          buffs: [],
          activeModes: {},
          customEntries: {},
          customDb: []
        };
        const legacySh = RuleEngine.deriveSheet(legacyDoc);
        const legacyAm = RuleEngine.getActivationModes(legacySh._workingSnapshot).find(a => a && a.name === 'Belt of Guardian');
        check(
          Boolean(legacyAm && legacyAm.modes.some(m => m.id === 'aoo' && m.combatScope === 'melee')),
          `Legacy equipped bodySlot modes hydration failed: ${JSON.stringify(legacyAm)}`
        );

        // Regression A: Waist / Belt wearable wondrous item must NOT be flagged isBelt=true or copied into consumables[]
        CS.replaceDoc({
          id: 'test_char_belt_isbelt',
          name: 'Belt Pouch Tester',
          classes: 'Fighter 5',
          abilities: { str: 14, dex: 12, con: 14, int: 10, wis: 10, cha: 10 },
          bodySlots: {},
          gearPool: [],
          consumables: [],
          weapons: [{ id: 'w1', name: 'Longsword', type: 'Melee', dice: '1d8', damage: '1d8', crit: '19-20/x2', equipped: true }],
          tacticalRiders: [{ id: 'rider-mode-belt-aoo', name: 'AoO Triggered', modeEntryId: beltV3.id, modeId: 'aoo', active: false }],
          buffs: [],
          activeModes: {},
          customEntries: {
            crafted_override_belt: {
              schemaVersion: 3,
              id: 'crafted_override_belt',
              blueprint: 'wondrous',
              name: 'Belt of Guardian',
              modes: beltV3.modes
            }
          },
          customDb: []
        });
        CS.dispatch({ type: 'inventory/addPoolItem', payload: { item: beltV3 } });
        const pouchDoc = CS.getDoc();
        const pooledBelt = pouchDoc.gearPool.find(p => p && p.name === 'Belt of Guardian');
        check(
          Boolean(pooledBelt && pooledBelt.isBelt === false && !pouchDoc.consumables.some(c => c && c.name === 'Belt of Guardian')),
          `Wearable Waist/Belt item misclassified as belt-pouch/consumable: isBelt=${pooledBelt?.isBelt} consumables=${pouchDoc.consumables.length}`
        );

        // Regression B: combat/setActiveMode immediately syncs matching doc.tacticalRiders modeRider.active
        CS.dispatch({ type: 'combat/setActiveMode', payload: { entryId: beltV3.id, modeId: 'aoo' } });
        const riderOnActive = Boolean((CS.getDoc().tacticalRiders || []).find(m => m && m.modeEntryId === beltV3.id && m.modeId === 'aoo')?.active);
        CS.dispatch({ type: 'combat/setActiveMode', payload: { entryId: beltV3.id, modeId: null } });
        const riderOffActive = Boolean((CS.getDoc().tacticalRiders || []).find(m => m && m.modeEntryId === beltV3.id && m.modeId === 'aoo')?.active);
        check(
          riderOnActive === true && riderOffActive === false,
          `combat/setActiveMode failed to sync tacticalRiders: on=${riderOnActive} off=${riderOffActive}`
        );

        // Regression C: resolveCustomEntryOverride finds override stored under customEntryId even when item.id differs
        const ovHit = RuleEngine.resolveCustomEntryOverride(
          { id: 'legacy_pool_item_999', customEntryId: 'crafted_override_belt', name: 'Old Name' },
          pouchDoc
        );
        check(
          Boolean(ovHit && ovHit.id === 'crafted_override_belt'),
          `resolveCustomEntryOverride failed to resolve by customEntryId: ${ovHit?.id}`
        );

        // Regression D: evaluateWeaponAttack skips aooOnly:true modifiers in customModifiers when isAoO=false, applies when isAoO=true
        const aooOnlyCustomMod = {
          id: 'mod_aoo_only_test',
          schemaVersion: 3,
          name: 'AoO Guard',
          active: true,
          modes: [
            {
              id: 'aoo',
              name: 'AoO Triggered',
              effects: [{ type: 'stat', mode: 'flat', btype: 'Untyped', targets: ['atk.melee'], value: 2 }]
            }
          ],
          activeModeId: 'aoo'
        };
        const cmBase = RuleEngine.evaluateWeaponAttack(pouchDoc, pouchDoc.weapons[0], { isAoO: false, customModifiers: [aooOnlyCustomMod] });
        const cmAoO = RuleEngine.evaluateWeaponAttack(pouchDoc, pouchDoc.weapons[0], { isAoO: true, customModifiers: [aooOnlyCustomMod] });
        check(
          cmAoO.netAttackBonus === cmBase.netAttackBonus + 2,
          `aooOnly customModifier leak/miss: normal=${cmBase.netAttackBonus} aoo=${cmAoO.netAttackBonus}`
        );
      }
    }
    // 4-Pillar Dynamic Defense & Active Rules regression checks (run synchronously inside verify_and_sync)
    {
      const vmLocal = require('vm');
      const engineCtx = { window: null, globalThis: null, console };
      engineCtx.window = engineCtx;
      engineCtx.globalThis = engineCtx;
      vmLocal.createContext(engineCtx);
      vmLocal.runInContext(fs.readFileSync(path.join(ROOT, 'rulesets', 'registry.js'), 'utf8'), engineCtx, { filename: 'rulesets/registry.js' });
      vmLocal.runInContext(fs.readFileSync(path.join(ROOT, 'rulesets', '_d20_core.js'), 'utf8'), engineCtx, { filename: 'rulesets/_d20_core.js' });
      vmLocal.runInContext(fs.readFileSync(path.join(ROOT, 'rulesets', 'dnd35.js'), 'utf8'), engineCtx, { filename: 'rulesets/dnd35.js' });
      vmLocal.runInContext(fs.readFileSync(path.join(ROOT, 'rulesets', 'pf1.js'), 'utf8'), engineCtx, { filename: 'rulesets/pf1.js' });
      vmLocal.runInContext(fs.readFileSync(path.join(ROOT, 'rule_engine.js'), 'utf8'), engineCtx, { filename: 'rule_engine.js' });
      const Re4 = engineCtx.RuleEngine;
      const eqDb = JSON.parse(fs.readFileSync(path.join(ROOT, 'database', 'srd_equipment.json'), 'utf8'));
      const eqMap = new Map(eqDb.filter(e => e && e.id).map(e => [e.id, e]));
      Re4.getMasterDbEntry = (id) => eqMap.get(id) || null;

      // Pillar 2: declarative defenseFlagRegistry (both 3.5e & PF1e parity)
      const dndRsObj = Re4.getActiveRuleset({ ruleset: 'dnd35' }, { allowNull: true });
      const pf1RsObj = Re4.getActiveRuleset({ ruleset: 'pf1' }, { allowNull: true });
      const dndReg = (dndRsObj && Array.isArray(dndRsObj.defenseFlagRegistry)) ? dndRsObj.defenseFlagRegistry : [];
      const pf1Reg = (pf1RsObj && Array.isArray(pf1RsObj.defenseFlagRegistry)) ? pf1RsObj.defenseFlagRegistry : [];
      ['noAutoFailFortSaveOnNat1', 'uncannyDodge', 'improvedUncannyDodge', 'shieldToTouchAc', 'evasion', 'improvedEvasion', 'freedomOfMovement', 'seeInvisibility', 'trueSeeing', 'immuneCharm', 'immuneMagicMissile'].forEach((fk) => {
        check(dndReg.some(r => r && r.flag === fk), `dnd35 defenseFlagRegistry missing flag "${fk}"`);
        check(pf1Reg.some(r => r && r.flag === fk), `pf1 defenseFlagRegistry missing flag "${fk}"`);
      });
      const dndUd = dndReg.find(r => r && r.flag === 'uncannyDodge');
      const pf1Ud = pf1Reg.find(r => r && r.flag === 'uncannyDodge');
      check(
        Boolean(dndUd && pf1Ud && !dndUd.supersededBy && !pf1Ud.supersededBy),
        `uncannyDodge must not be supersededBy improvedUncannyDodge in either ruleset: dnd=${JSON.stringify(dndUd)} pf1=${JSON.stringify(pf1Ud)}`
      );
      const pf1PoolRes = Re4.sanitizeV3Entry({
        schemaVersion: 3, id: 'feat-extra-hex-test', blueprint: 'feat', name: 'Extra Hex',
        effects: [{ type: 'effect', effectKind: 'poolPick', pool: 'hex' }]
      }, { ruleset: 'pf1', returnWarnings: true });
      const dndPoolRes = Re4.sanitizeV3Entry({
        schemaVersion: 3, id: 'feat-extra-hex-test', blueprint: 'feat', name: 'Extra Hex',
        effects: [{ type: 'effect', effectKind: 'poolPick', pool: 'hex' }]
      }, { ruleset: 'dnd35', returnWarnings: true });
      check(
        Boolean(pf1PoolRes && pf1PoolRes.entry && pf1PoolRes.entry.effects[0].effectKind === 'poolPick' && !(pf1PoolRes.warnings || []).some(w => /unknownKind:poolPick/.test(w))),
        `sanitizeV3Entry(pf1) must preserve poolPick: ${JSON.stringify(pf1PoolRes)}`
      );
      check(
        Boolean(dndPoolRes && dndPoolRes.entry && dndPoolRes.entry.effects[0].effectKind === 'rule' && (dndPoolRes.warnings || []).some(w => /unknownKind:poolPick/.test(w))),
        `sanitizeV3Entry(dnd35) must downgrade poolPick to rule with warning: ${JSON.stringify(dndPoolRes)}`
      );

      // Pillar 1: Structural Bridge 5 (composite armor enhancements -> defenses.fortification, even when schemaVersion omitted)
      const testArmorDoc = {
        name: 'Fortif Hero', level: 10,
        abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
        levelProgression: [{ level: 1, className: 'Fighter', active: true, feats: [] }],
        bodySlots: {
          armor: {
            id: 'arm_fort_1', name: 'Mithral Chainmail +5', category: 'Armor', type: 'Armor',
            active: true, enhancementBonus: 5, enhancements: ['enh-fortification'], effects: []
          }
        },
        customEntries: {}
      };
      const fortDerived = Re4.deriveSheet(testArmorDoc, []);
      check(
        Number(fortDerived.defenses && fortDerived.defenses.fortification) === 25
        && (fortDerived.defenses.sources.fortification || []).some(s => /Mithral Chainmail \+5 — Light Fortification/i.test(String(s.source || ''))),
        `Bridge 5 failed for enh-fortification: fort=${fortDerived.defenses && fortDerived.defenses.fortification} srcs=${JSON.stringify(fortDerived.defenses && fortDerived.defenses.sources && fortDerived.defenses.sources.fortification)}`
      );

      // Pillar 1 (P0-2): ItemAssembler-copied blocks without eb.id MUST NOT double-stack or emit duplicate defense source rows
      const assembledArmorDoc = {
        schemaVersion: 3, name: 'Assembled Hero', level: 10,
        abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
        levelProgression: [{ level: 1, className: 'Fighter', active: true, feats: [] }],
        bodySlots: {
          armor: {
            schemaVersion: 3, _assembled: true,
            id: 'arm_asm_1', name: 'Assembled Chain Shirt +1', category: 'Armor', type: 'Armor',
            active: true, enhancementBonus: 1,
            enhancements: ['enh-fortification', { id: 'enh-untyped-ac-test', name: 'Ward', appliesTo: 'armor', effects: [{ type: 'stat', targets: ['ac.misc'], mode: 'flat', value: 2, btype: 'Untyped' }] }],
            effects: [
              { value: 25, type: 'defense', defType: 'fortification' },
              { btype: 'Untyped', value: 2, mode: 'flat', targets: ['ac.misc'], type: 'stat' }
            ]
          }
        },
        customEntries: {}
      };
      const asmDerived = Re4.deriveSheet(assembledArmorDoc, []);
      check(
        (asmDerived.defenses.sources.fortification || []).length === 1
        && Number(asmDerived.ac && asmDerived.ac.misc) === 2,
        `Bridge 5 double-applied assembled armor blocks: fortSrcs=${JSON.stringify(asmDerived.defenses.sources.fortification)} ac.misc=${asmDerived.ac && asmDerived.ac.misc}`
      );

      // Pillar 1: passive sub-power source attribution + triggered rule guard
      const pwEval = Re4.evaluateV3Entry({
        schemaVersion: 3, id: 'race-bd-test', blueprint: 'race', name: 'Black Dragon Avatar',
        powers: [{
          id: 'pw-arcane-shield', name: 'Arcane Shield', kind: 'inline', action: 'Passive',
          effects: [{ type: 'effect', effectKind: 'rule', text: 'When saved with Absorb Magic; Gain improved evasion and mettle for 1 round.' }]
        }]
      }, { level: 10 });
      const pwRule = Array.isArray(pwEval.activeRules) ? pwEval.activeRules[0] : null;
      check(
        Boolean(pwRule && pwRule.label === 'Arcane Shield' && pwRule.source === 'Black Dragon Avatar — Arcane Shield' && pwRule.category === 'situational' && /^rule_/.test(pwRule.ruleKey || '')),
        `Passive sub-power attribution/triggered guard failed: ${JSON.stringify(pwRule)}`
      );

      // Pillar 3: explicit surface override + sanitizer (non-rule blocks drop surface)
      const surfEval = Re4.evaluateV3Entry({
        schemaVersion: 3, id: 'feat-surf-test', blueprint: 'feat', name: 'Surface Test Feat',
        effects: [
          { type: 'effect', effectKind: 'rule', label: 'Forced Def', text: 'When attacked gain stance.', surface: 'defense' },
          { type: 'effect', effectKind: 'rule', label: 'Forced Rules', text: 'Take 25% less damage from fire.', surface: 'rules' },
          { type: 'effect', effectKind: 'rule', label: 'Hidden Rule', text: 'Take 50% less damage from cold.', surface: 'hidden' }
        ]
      }, { level: 10 });
      const srList = surfEval.activeRules || [];
      check(
        srList.some(r => r.label === 'Forced Def' && r.category === 'defense')
        && srList.some(r => r.label === 'Forced Rules' && r.category === 'rule')
        && !srList.some(r => r.label === 'Hidden Rule'),
        `Explicit V3 surface override failed: ${JSON.stringify(srList)}`
      );
      const sanSurf = Re4.sanitizeV3Entry({
        schemaVersion: 3, id: 'feat-san-surf', blueprint: 'feat', name: 'San Surface',
        effects: [
          { type: 'effect', effectKind: 'rule', text: 'Keep defense', surface: 'defense' },
          { type: 'effect', effectKind: 'rule', text: 'Drop invalid', surface: 'bogus' },
          { type: 'effect', effectKind: 'ruleSwitch', flag: 'uncannyDodge', surface: 'defense' }
        ]
      });
      check(
        sanSurf.effects[0].surface === 'defense'
        && sanSurf.effects[1].surface === undefined
        && sanSurf.effects[2].surface === undefined,
        `sanitizeV3Entry surface validation failed: ${JSON.stringify(sanSurf.effects)}`
      );

      // Weapon enhancement scope guard: enh-keen & inline weapon enhancement must NOT leak into character ruleFlags or activeRules
      const wepDoc = {
        schemaVersion: 3, name: 'Keen Hero', level: 5,
        abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
        levelProgression: [{ level: 1, className: 'Fighter', active: true, feats: [] }],
        bodySlots: {
          mainHand: {
            schemaVersion: 3,
            id: 'wep_keen_1', name: 'Keen Longsword +1', category: 'Weapon', type: 'Weapon',
            active: true, enhancementBonus: 1,
            enhancements: ['enh-keen', { id: 'enh-inline-wep', name: 'Inline', effects: [{ type: 'effect', effectKind: 'ruleSwitch', flag: 'inlineWepLeak' }] }],
            effects: []
          }
        },
        customEntries: {}
      };
      const wepDerived = Re4.deriveSheet(wepDoc, []);
      const wepFlags = (wepDerived.defenses && wepDerived.defenses.ruleFlags) || {};
      check(
        !wepFlags.keen && !wepFlags.inlineWepLeak
        && !(wepDerived.activeRules || []).some(r => /Doubles Weapon Critical Threat Range/i.test(String(r.text || ''))),
        `Weapon enhancement leaked to character scope: flags=${JSON.stringify(wepFlags)} rules=${JSON.stringify(wepDerived.activeRules)}`
      );
    }
  }

  const elapsedMs = Date.now() - startMs;

  if (failures.length > 0) {
    throw new Error(`AI V3 Contract Gate failed (${failures.length} failure(s)):\n  - ${failures.join('\n  - ')}`);
  }
  return { passed, elapsedMs };
}

async function runAiV3ContractAsyncTests() {
  const vm = require('vm');
  const startMs = Date.now();
  const failures = [];
  let passed = 0;
  const check = (cond, msg) => {
    if (cond) passed++;
    else failures.push(msg);
  };

  // Boot SrdCompendium + RuleMaster in an isolated browser-like context where ONLY index + eager chunks exist initially
  const ctx = {
    window: {},
    globalThis: {},
    console,
    setTimeout,
    clearTimeout,
    AbortController: typeof AbortController === 'function' ? AbortController : function () { this.signal = {}; this.abort = () => {}; },
    URLSearchParams,
    CustomEvent: function (name, opts) { this.type = name; this.detail = opts && opts.detail; },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    document: { readyState: 'loading', getElementById: () => null, querySelectorAll: () => [], addEventListener: () => {} },
    fetch: async (url) => {
      const cleanRel = String(url).replace(/^\/+/, '');
      const fullPath = path.join(ROOT, cleanRel);
      if (!fs.existsSync(fullPath)) return { ok: false, status: 404, json: async () => null };
      const data = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      return { ok: true, status: 200, json: async () => data };
    }
  };
  ctx.window = ctx;
  ctx.self = ctx;
  ctx.global = ctx;
  ctx.RuleEngine = require('../rule_engine.js');
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'srd_compendium.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'rule_master.js'), 'utf8'), ctx);

  await ctx.SrdCompendium.initIndex({ basePath: 'database' });
  await ctx.SrdCompendium.ensureChunkLoaded('srd_spells.json');
  check(ctx.SrdCompendium.isChunkLoaded('srd_powers.json') === false,
    'srd_powers.json must NOT be loaded initially in lazy-resolver async test');

  const forceHits = await ctx.RuleMaster.resolveLocalZeroTokenQueryAsync('Force Screen', 'Power');
  check(Array.isArray(forceHits) && forceHits.length === 1 && forceHits[0].id === 'pwr-force-screen',
    'resolveLocalZeroTokenQueryAsync("Force Screen", "Power") must lazy-load srd_powers.json and resolve pwr-force-screen');

  const scrollFireball = await ctx.RuleMaster.resolveLocalZeroTokenQueryAsync('Scroll of Fireball', 'Magic Item');
  check(Array.isArray(scrollFireball) && scrollFireball.length === 1 && scrollFireball[0].powers?.[0]?.refId === 'spl-fireball',
    'resolveLocalZeroTokenQueryAsync("Scroll of Fireball", "Magic Item") must resolve via OGL spell lookup');

  // Mount a temporary virtual pack (upack:*) to test ItemAssembler DMG2 templates & 0-token upack resolution without disk splat files
  await ctx.SrdCompendium.ensureChunkLoaded('srd_equipment.json');
  const testVirtualDmg2Entries = [
    {
      schemaVersion: 3, id: 'enh-dmg2-feycraft-armor', blueprint: 'item_mod', name: 'Feycraft (Armor/Shield)', type: 'Enhancement',
      cost: 500, targetType: 'Armor', appliesTo: 'armor+shield', enhIncrease: 0, flatCost: 500,
      itemModifier: { kind: 'template', appliesTo: 'armor+shield', costMode: 'gp', enhancementIncrease: 0, flatGp: 500, keen: false, weightMult: 0.9, asfDelta: -5, asfMin: 0, hardnessDelta: -1, hpDelta: -5, constraints: { disallowArmorCategory: ['Heavy'], allowMithralHeavyAsMedium: true, disallowMetalShield: true } },
      effects: [{ type: 'when', flow: 'while', branches: [{ condKind: 'situational', condText: 'Bluff deception', effects: [{ type: 'stat', targets: ['skill.bluff'], mode: 'flat', value: 1, btype: 'Untyped' }] }] }],
      ruleFlags: { template: 'feycraft', weightMult: 0.9, asfDelta: -5, hardnessDelta: -1, hpDelta: -5 }
    },
    {
      schemaVersion: 3, id: 'enh-dmg2-feycraft-weapon', blueprint: 'item_mod', name: 'Feycraft (Weapon)', type: 'Enhancement',
      cost: 1500, targetType: 'Weapon', appliesTo: 'weapon', enhIncrease: 0, flatCost: 1500,
      itemModifier: { kind: 'template', appliesTo: 'weapon', costMode: 'gp', enhancementIncrease: 0, flatGp: 1500, keen: false, weightMult: 0.9, hardnessDelta: -1, damageDieStep: -1, feycraftFinesse: true, constraints: { disallowHandedness: ['2h'] } },
      effects: [{ id: 'enh-dmg2-feycraft-weapon-sw', type: 'effect', effectKind: 'ruleSwitch', flag: 'feycraftWeapon' }],
      ruleFlags: { template: 'feycraft', weightMult: 0.9, hardnessDelta: -1, damageDieStep: -1, feycraftFinesse: true }
    },
    {
      schemaVersion: 3, id: 'enh-dmg2-githcraft-armor', blueprint: 'item_mod', name: 'Githcraft (Armor/Shield)', type: 'Enhancement',
      cost: 600, targetType: 'Armor', appliesTo: 'armor+shield', enhIncrease: 0, flatCost: 600,
      itemModifier: { kind: 'template', appliesTo: 'armor+shield', costMode: 'gp', enhancementIncrease: 0, flatGp: 600, keen: false, asfDelta: -5, asfMin: 0 },
      effects: [{ type: 'stat', targets: ['skill.concentration'], mode: 'flat', value: 1, btype: 'Untyped' }],
      ruleFlags: { template: 'githcraft', asfDelta: -5 }
    },
    {
      schemaVersion: 3, id: 'enh-dmg2-hellforged-armor', blueprint: 'item_mod', name: 'Hellforged (Armor/Shield)', type: 'Enhancement',
      cost: 1000, targetType: 'Armor', appliesTo: 'armor+shield', enhIncrease: 0, flatCost: 1000,
      itemModifier: { kind: 'template', appliesTo: 'armor+shield', costMode: 'gp', enhancementIncrease: 0, flatGp: 1000, keen: false, hardnessDelta: 1, hpDelta: 5, maxDexDelta: -1, acpDelta: 1, acpMin: -1, asfDelta: 5, asfMin: 5 },
      effects: [],
      ruleFlags: { template: 'hellforged', hardnessDelta: 1, hpDelta: 5, maxDexDelta: -1, acpDelta: 1, asfDelta: 5 }
    },
    {
      schemaVersion: 3, id: 'enh-dmg2-pitspawned-weapon', blueprint: 'item_mod', name: 'Pitspawned (Weapon)', type: 'Enhancement',
      cost: 1000, targetType: 'Weapon', appliesTo: 'weapon', enhIncrease: 0, flatCost: 1000,
      itemModifier: { kind: 'template', appliesTo: 'weapon', costMode: 'gp', enhancementIncrease: 0, flatGp: 1000, keen: false },
      effects: [{ type: 'stat', targets: ['atk.critConfirm'], mode: 'flat', value: 2, btype: 'Untyped' }],
      ruleFlags: { template: 'pitspawned' }
    },
    {
      schemaVersion: 3, id: 'enh-dmg2-sudden-stunning', blueprint: 'item_mod', name: 'Sudden Stunning', type: 'Enhancement',
      cost: 2000, targetType: 'Weapon', appliesTo: 'weapon', enhIncrease: 0, flatCost: 2000, casterLevel: 9,
      itemModifier: { kind: 'enchantment', appliesTo: 'weapon', costMode: 'gp', enhancementIncrease: 0, flatGp: 2000, keen: false },
      effects: [{ type: 'resource', name: 'Sudden Stunning Uses', varKey: 'enh_dmg2_sudden_stunning_uses', resMode: 'spend', scaling: 'formula', reset: 'perDay', maxFormula: '@chaMod' }]
    },
    {
      schemaVersion: 3, id: 'enh-dmg2-spell-trapping', blueprint: 'item_mod', name: 'Spell Trapping [Synergy]', type: 'Enhancement',
      cost: 0, targetType: 'Armor', appliesTo: 'armor+shield', enhIncrease: 5, flatCost: 0, casterLevel: 15,
      itemModifier: { kind: 'enchantment', appliesTo: 'armor+shield', costMode: 'plus', enhancementIncrease: 5, flatGp: 0, keen: false, constraints: { requireEnhancementAny: ['enh-spell-resistance', 'enh-spell-resistance-15', 'enh-spell-resistance-17', 'enh-spell-resistance-19'] } },
      effects: [{ type: 'stat', targets: ['sr'], op: 'add', mode: 'flat', value: 2, btype: 'Untyped' }],
      ruleFlags: { synergy: true }
    },
    {
      schemaVersion: 3, id: 'enh-dmg2-fortifying-defense-light', blueprint: 'item_mod', name: 'Fortifying Defense (Light) [Synergy]', type: 'Enhancement',
      cost: 0, targetType: 'Armor', appliesTo: 'armor+shield', enhIncrease: 3, flatCost: 0, casterLevel: 15,
      itemModifier: { kind: 'enchantment', appliesTo: 'armor+shield', costMode: 'plus', enhancementIncrease: 3, flatGp: 0, keen: false, constraints: { requireEnhancementAny: ['enh-fortification'] } },
      effects: [{ id: 'enh-dmg2-fortifying-defense-light-sw', type: 'effect', effectKind: 'ruleSwitch', flag: 'fortifyingDefense' }],
      ruleFlags: { synergy: true }
    },
    {
      schemaVersion: 3, id: 'mi-dmg2-scarf-of-spellcatching', blueprint: 'wondrous', name: 'Scarf of Spellcatching', type: 'MagicItem',
      source: "Dungeon Master's Guide II p.272", slot: 'Neck', cost: 18000, weight: 0,
      effects: [{ type: 'when', flow: 'while', branches: [{ condKind: 'situational', condText: 'Saving throws against spells and spell-like abilities', effects: [{ type: 'stat', targets: ['save.all'], mode: 'flat', value: 2, btype: 'Luck' }] }] }]
    },
    {
      schemaVersion: 3, id: 'mi-dmg2-slippers-of-battledancing', blueprint: 'wondrous', name: 'Slippers of Battledancing', type: 'MagicItem',
      source: "Dungeon Master's Guide II p.272", slot: 'Feet', cost: 33750, weight: 1,
      effects: [{ type: 'when', flow: 'while', branches: [{ condKind: 'state', condText: 'lightOrNoArmor', effects: [{ type: 'stat', targets: ['speed.land'], mode: 'flat', value: 10, btype: 'Enhancement' }, { type: 'stat', targets: ['skill.tumble'], mode: 'flat', value: 5, btype: 'Competence' }] }] }],
      modes: [
        { id: 'off', label: 'Standard', effects: [] },
        { id: 'battledance', label: 'Battledancing', effects: [{ type: 'when', flow: 'while', branches: [{ condKind: 'state', condText: 'lightOrNoArmor', effects: [{ type: 'stat', targets: ['atk.melee.abilityMod'], mode: 'replaceStat', swapTarget: 'atk.melee.abilityMod', subOp: 'max', fromStat: 'str', toStat: 'cha', swapScope: 'one_handed_or_light' }, { type: 'stat', targets: ['dmg.melee.abilityMod'], mode: 'replaceStat', swapTarget: 'dmg.melee.abilityMod', subOp: 'max', fromStat: 'str', toStat: 'cha', swapScope: 'one_handed_or_light' }, { type: 'stat', targets: ['atk.ranged.abilityMod'], mode: 'replaceStat', swapTarget: 'atk.ranged.abilityMod', subOp: 'max', fromStat: 'dex', toStat: 'cha', swapScope: 'one_handed_or_light' }, { type: 'stat', targets: ['dmg.ranged.abilityMod'], mode: 'replaceStat', swapTarget: 'dmg.ranged.abilityMod', subOp: 'max', fromStat: 'dex', toStat: 'cha', swapScope: 'one_handed_or_light' }] }] }] }
      ]
    }
  ];
  ctx.SrdCompendium.syncUserPacks([{ id: 'test-virtual-dmg2', name: 'Test Virtual DMG2', enabled: true, entries: testVirtualDmg2Entries }]);
  const dmg2Sample = ctx.SrdCompendium.getById('mi-dmg2-slippers-of-battledancing');
  check(Boolean(dmg2Sample) && ctx.SrdCompendium.resolveBookCode(dmg2Sample) === 'DMG2',
    `DMG2 entry must resolve and report resolveBookCode === 'DMG2', got ${dmg2Sample && ctx.SrdCompendium.resolveBookCode(dmg2Sample)}`);
  check(ctx.SrdCompendium.resolveBookCode({ source: "Dungeon Master's Guide II p.232" }) === 'DMG2',
    'DMG2 Feat source string must resolve to book code DMG2 (not DMG)');

  const feyChain = ctx.ItemAssembler.assemble({ baseItemId: 'arm-chain-shirt', enhancements: ['enh-dmg2-feycraft-armor'] });
  check(feyChain.cost === 600 && feyChain.spellFailure === 15 && feyChain.weight === 22.5 && feyChain.masterwork === false && feyChain.name === 'Feycraft Chain Shirt',
    `Feycraft Chain Shirt RAW mismatch: cost=${feyChain.cost}, asf=${feyChain.spellFailure}, wt=${feyChain.weight}, mwk=${feyChain.masterwork}, name=${feyChain.name}`);

  const feyMithChain = ctx.ItemAssembler.assemble({ baseItemId: 'arm-chain-shirt', material: 'mat-mithral', enhancements: ['enh-dmg2-feycraft-armor'] });
  check(feyMithChain.cost === 1600 && feyMithChain.spellFailure === 5 && feyMithChain.name === 'Feycraft Mithral Chain Shirt',
    `Feycraft Mithral Chain Shirt RAW mismatch: cost=${feyMithChain.cost}, asf=${feyMithChain.spellFailure}, name=${feyMithChain.name}`);

  const feyShort = ctx.ItemAssembler.assemble({ baseItemId: 'wpn-short-sword', enhancements: ['enh-dmg2-feycraft-weapon'] });
  check(feyShort.damage === '1d4' && feyShort.cost === 1510 && feyShort.ruleFlags?.feycraftAutoFinesse === true,
    `Feycraft Short Sword RAW mismatch: dmg=${feyShort.damage}, cost=${feyShort.cost}, autoFinesse=${feyShort.ruleFlags?.feycraftAutoFinesse}`);

  const githChain = ctx.ItemAssembler.assemble({ baseItemId: 'arm-chain-shirt', enhancements: ['enh-dmg2-githcraft-armor'] });
  check(githChain.spellFailure === 15 && githChain.effects.some(ef => ef.targets?.includes('skill.concentration') && ef.value === 1),
    `Githcraft Chain Shirt RAW mismatch: asf=${githChain.spellFailure}`);

  const hellPlate = ctx.ItemAssembler.assemble({ baseItemId: 'arm-full-plate', enhancements: ['enh-dmg2-hellforged-armor'] });
  check(hellPlate.maxDex === 0 && hellPlate.checkPenalty === -5 && hellPlate.spellFailure === 40 && hellPlate.cost === 2500,
    `Hellforged Full Plate RAW mismatch: maxDex=${hellPlate.maxDex}, acp=${hellPlate.checkPenalty}, asf=${hellPlate.spellFailure}, cost=${hellPlate.cost}`);

  const pitLong = ctx.ItemAssembler.assemble({ baseItemId: 'wpn-longsword', enhancements: ['enh-dmg2-pitspawned-weapon'] });
  check(pitLong.cost === 1015 && pitLong.effects.some(ef => ef.targets?.includes('atk.critConfirm') && ef.value === 2),
    `Pitspawned Longsword RAW mismatch: cost=${pitLong.cost}`);

  const slippersHit = await ctx.RuleMaster.resolveLocalZeroTokenQueryAsync('Slippers of Battledancing', 'Magic Item');
  check(Array.isArray(slippersHit) && slippersHit.some(x => x.id === 'mi-dmg2-slippers-of-battledancing'),
    'resolveLocalZeroTokenQueryAsync("Slippers of Battledancing") must resolve in 0 tokens');
  const stunHit = await ctx.RuleMaster.resolveLocalZeroTokenQueryAsync('Sudden Stunning', 'Enhancement');
  check(Array.isArray(stunHit) && stunHit.some(x => x.id === 'enh-dmg2-sudden-stunning'),
    'resolveLocalZeroTokenQueryAsync("Sudden Stunning") must resolve in 0 tokens');

  // H1: Feycraft Longsword finessable (without counting as TWF light) & Feycraft Short Sword auto-Dex without Weapon Finesse
  const feyLong = ctx.ItemAssembler.assemble({ baseItemId: 'wpn-longsword', enhancements: ['enh-dmg2-feycraft-weapon'] });
  check(ctx.RuleEngine.isFinessable(feyLong) === true && ctx.RuleEngine.isLightWeapon(feyLong) === false && feyLong.damage === '1d6',
    `H1: Feycraft Longsword must be finessable without counting as Light (dmg=${feyLong.damage})`);
  const autoFinesseChar = { schemaVersion: 3, level: 1, classes: 'Fighter 1', abilities: { str: 10, dex: 18, con: 10, int: 10, wis: 10, cha: 10 }, feats: [], weapons: [feyShort] };
  ctx.RuleEngine.recalculateCharacter(autoFinesseChar, []);
  const shortAtk = ctx.RuleEngine.evaluateWeaponAttack(autoFinesseChar, feyShort, {});
  check(shortAtk && shortAtk.netAttackBonus >= 4 && shortAtk.attackStatName === 'DEX (Feycraft)',
    `H1: Feycraft Short Sword must apply DEX (+4) automatically without Weapon Finesse, got atk=${shortAtk && shortAtk.netAttackBonus}, stat=${shortAtk && shortAtk.attackStatName}`);

  // H2: Scarf of Spellcatching save bonus must be situational only (0 always-on save bonus)
  const scarfEntry = ctx.SrdCompendium.getById('mi-dmg2-scarf-of-spellcatching');
  const scarfChar = { schemaVersion: 3, level: 1, classes: 'Fighter 1', abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, inventory: [{ ...scarfEntry, isEquipped: true }] };
  const scarfDer = ctx.RuleEngine.deriveSheet(scarfChar, []);
  check(scarfDer.saves.fort === 0 && scarfDer.saves.ref === 0 && scarfDer.saves.will === 0,
    `H2: Scarf of Spellcatching +2 Luck must not apply unconditionally to saves, got ${JSON.stringify(scarfDer.saves)}`);

  // H3: Slippers of Battledancing Cha swap 1H/light only + light/no armor gate (also regression check: bodySlots.feet with lightOrNoArmor must NOT stack overflow)
  const slippersEntry = ctx.SrdCompendium.getById('mi-dmg2-slippers-of-battledancing');
  const lsBase = ctx.SrdCompendium.getById('wpn-longsword');
  const gsBase = ctx.SrdCompendium.getById('wpn-greatsword');
  const dartBase = ctx.SrdCompendium.getById('wpn-dart');
  const javBase = ctx.SrdCompendium.getById('wpn-javelin');
  const slingBase = ctx.SrdCompendium.getById('wpn-sling');
  const bowBase = ctx.SrdCompendium.getById('wpn-shortbow');
  const slipCharLight = {
    schemaVersion: 3, level: 1, classes: 'Fighter 1',
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 18 },
    bodySlots: { feet: { ...slippersEntry, isEquipped: true } },
    weapons: [lsBase, gsBase, dartBase, javBase, slingBase, bowBase],
    activeModes: { [slippersEntry.id]: 'battledance' }
  };
  ctx.RuleEngine.recalculateCharacter(slipCharLight, []);
  const slipDerLight = ctx.RuleEngine.deriveSheet(slipCharLight, []);
  const lsAtk = ctx.RuleEngine.evaluateWeaponAttack(slipCharLight, lsBase, {});
  const gsAtk = ctx.RuleEngine.evaluateWeaponAttack(slipCharLight, gsBase, {});
  const dartAtk = ctx.RuleEngine.evaluateWeaponAttack(slipCharLight, dartBase, {});
  const javAtk = ctx.RuleEngine.evaluateWeaponAttack(slipCharLight, javBase, {});
  const slingAtk = ctx.RuleEngine.evaluateWeaponAttack(slipCharLight, slingBase, {});
  const bowAtk = ctx.RuleEngine.evaluateWeaponAttack(slipCharLight, bowBase, {});
  check(lsAtk.netAttackBonus === 4 && lsAtk.netFlatDamage === 4
    && gsAtk.netAttackBonus === 0 && gsAtk.netFlatDamage === 0
    && dartAtk.netAttackBonus === 4 && dartAtk.netFlatDamage === 4
    && javAtk.netAttackBonus === 4 && javAtk.netFlatDamage === 4
    && slingAtk.netAttackBonus === 4 && slingAtk.netFlatDamage === 4
    && bowAtk.netAttackBonus === 0 && bowAtk.netFlatDamage === 0
    && slipDerLight.combat?.speed?.land === 40,
    `H3/Med #2: Battledancing must apply CHA (+4 atk/dmg) to Longsword, Dart, Javelin (${javAtk.netAttackBonus}/${javAtk.netFlatDamage}) & Sling (${slingAtk.netAttackBonus}/${slingAtk.netFlatDamage}), not Greatsword or Shortbow (${bowAtk.netAttackBonus}/${bowAtk.netFlatDamage}), spd=${slipDerLight.combat?.speed?.land}`);

  // Med #1: Spell Trapping +2 additive SR on top of Spell Resistance (13) armor -> SR 15; alone -> SR 0
  const srTrappedShirt = ctx.ItemAssembler.assemble({
    baseItemId: 'arm-chain-shirt',
    enhancementBonus: 1,
    enhancements: ['enh-spell-resistance', 'enh-dmg2-spell-trapping']
  });
  const srTrappedChar = { schemaVersion: 3, level: 1, classes: 'Fighter 1', bodySlots: { armor: { ...srTrappedShirt, isEquipped: true } } };
  const srTrappedDer = ctx.RuleEngine.deriveSheet(srTrappedChar, []);
  check(srTrappedDer.defenses.sr === 15,
    `Med #1: Chain Shirt with Spell Resistance (13) + Spell Trapping must derive SR 15, got ${srTrappedDer.defenses.sr}`);
  const trappedOnlyShirt = ctx.ItemAssembler.assemble({
    baseItemId: 'arm-chain-shirt',
    enhancementBonus: 1,
    enhancements: ['enh-dmg2-spell-trapping']
  });
  const trappedOnlyDer = ctx.RuleEngine.deriveSheet({ schemaVersion: 3, level: 1, classes: 'Fighter 1', bodySlots: { armor: { ...trappedOnlyShirt, isEquipped: true } } }, []);
  check(trappedOnlyDer.defenses.sr === 0 && (trappedOnlyShirt.prerequisiteWarnings || []).length === 1,
    `Med #1/H4: Spell Trapping without base SR must stay SR 0 with prerequisite warning, got sr=${trappedOnlyDer.defenses.sr}`);

  // Low #3: Assembled tiered enhancement preserves tier in parentheses while stripping [Synergy]
  const fortLightPlate = ctx.ItemAssembler.assemble({
    baseItemId: 'arm-full-plate',
    enhancementBonus: 1,
    enhancements: ['enh-fortification', 'enh-dmg2-fortifying-defense-light']
  });
  check(fortLightPlate.name.includes('Fortifying Defense (Light)') && !fortLightPlate.name.includes('[Synergy]'),
    `Low #3: Assembled tiered item must preserve (Light) tier and strip [Synergy], got "${fortLightPlate.name}"`);
  const fullPlateBase = ctx.SrdCompendium.getById('arm-full-plate');
  const slipCharHeavy = {
    ...slipCharLight,
    bodySlots: { feet: { ...slippersEntry, isEquipped: true }, armor: { ...fullPlateBase, isEquipped: true } },
    acBreakdown: undefined
  };
  ctx.RuleEngine.recalculateCharacter(slipCharHeavy, []);
  const slipDerHeavy = ctx.RuleEngine.deriveSheet(slipCharHeavy, []);
  const lsAtkHeavy = ctx.RuleEngine.evaluateWeaponAttack(slipCharHeavy, lsBase, {});
  check(lsAtkHeavy.netAttackBonus === 0 && slipDerHeavy.combat?.speed?.land === 20,
    `H3: Heavy Armor must suppress Slippers Battledancing and speed bonus, got atk=${lsAtkHeavy.netAttackBonus}, spd=${slipDerHeavy.combat?.speed?.land}`);

  // H4: ItemAssembler applicability & template constraint enforcement
  const badArmOnWep = ctx.ItemAssembler.assemble({ baseItemId: 'wpn-longsword', enhancements: ['enh-dmg2-feycraft-armor'] });
  const badFeyGs = ctx.ItemAssembler.assemble({ baseItemId: 'wpn-greatsword', enhancements: ['enh-dmg2-feycraft-weapon'] });
  const badFeyPlate = ctx.ItemAssembler.assemble({ baseItemId: 'arm-full-plate', enhancements: ['enh-dmg2-feycraft-armor'] });
  const okFeyMithPlate = ctx.ItemAssembler.assemble({ baseItemId: 'arm-full-plate', material: 'mat-mithral', enhancements: ['enh-dmg2-feycraft-armor'] });
  check(badArmOnWep.enhancements.length === 0 && (badArmOnWep.rejectedEnhancements || []).length === 1
    && badFeyGs.enhancements.length === 0 && (badFeyGs.rejectedEnhancements || []).length === 1
    && badFeyPlate.enhancements.length === 0 && (badFeyPlate.rejectedEnhancements || []).length === 1
    && okFeyMithPlate.enhancements.includes('enh-dmg2-feycraft-armor'),
    'H4: ItemAssembler must enforce enhancement applicability & Feycraft restrictions (rejecting armor-on-wep, 2H weapon, heavy armor; allowing Mithral Heavy)');
  ctx.SrdCompendium.syncUserPacks([]);

  // _postGeminiV3Json Structured Outputs default schema + useSchema:false + HTTP 400 fallback regression tests
  const origCtxFetch = ctx.fetch;
  try {
    const capturedPayloads = [];
    ctx.fetch = async (_url, opts) => {
      capturedPayloads.push(JSON.parse(opts.body));
      return { ok: true, status: 200, clone() { return this; }, json: async () => ({}) };
    };
    await ctx.RuleMaster._postGeminiV3Json('gemini-3.8-flash', 'test-key', 'Probe prompt');
    const p1 = capturedPayloads[0];
    check(Boolean(p1 && p1.generationConfig && p1.generationConfig.responseJsonSchema)
      && JSON.stringify(p1.generationConfig.responseJsonSchema) === JSON.stringify(ctx.RuleMaster.V3_ENTRIES_JSON_SCHEMA)
      && p1.systemInstruction?.parts?.[0]?.text === ctx.RuleMaster.getV3SystemInstruction(),
      '_postGeminiV3Json(useSchema:true) must attach V3_ENTRIES_JSON_SCHEMA and cached getV3SystemInstruction()');

    await ctx.RuleMaster._postGeminiV3Json('gemini-3.8-flash', 'test-key', 'Probe prompt', { useSchema: false });
    const p2 = capturedPayloads[1];
    check(Boolean(p2 && p2.generationConfig) && !Object.prototype.hasOwnProperty.call(p2.generationConfig, 'responseJsonSchema'),
      '_postGeminiV3Json(useSchema:false) must omit responseJsonSchema');

    const fallbackPayloads = [];
    let callIdx = 0;
    ctx.fetch = async (_url, opts) => {
      callIdx++;
      fallbackPayloads.push(JSON.parse(opts.body));
      if (callIdx === 1) {
        return {
          ok: false,
          status: 400,
          clone() { return this; },
          json: async () => ({ error: { message: 'Invalid JSON schema: additionalProperties is not supported' } })
        };
      }
      return { ok: true, status: 200, clone() { return this; }, json: async () => ({ okRetry: true }) };
    };
    const fbResp = await ctx.RuleMaster._postGeminiV3Json('gemini-3.8-flash', 'test-key', 'Probe prompt');
    check(callIdx === 2 && fbResp.ok === true && fbResp.status === 200
      && Boolean(fallbackPayloads[0]?.generationConfig?.responseJsonSchema)
      && !Object.prototype.hasOwnProperty.call(fallbackPayloads[1]?.generationConfig || {}, 'responseJsonSchema'),
      '_postGeminiV3Json must retry once without responseJsonSchema on HTTP 400 schema error and return the HTTP 200 response');

    // refinePartialScribeWithAi: do not lock dummy fallback `rule` blocks on hasRealMech:false & include domain spellLadder hint
    let refPromptSeen = '';
    ctx.fetch = async (url, opts) => {
      if (String(url).includes('/models?')) {
        return { ok: true, status: 200, clone() { return this; }, json: async () => ({ models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }] }) };
      }
      const body = JSON.parse(opts.body);
      refPromptSeen = body?.contents?.[0]?.parts?.[0]?.text || '';
      return {
        ok: true,
        status: 200,
        clone() { return this; },
        json: async () => ({
          candidates: [{
            content: {
              parts: [{
                text: JSON.stringify({
                  entries: [{
                    schemaVersion: 3,
                    id: 'dom-probe',
                    blueprint: 'domain',
                    name: 'Probe Domain',
                    type: 'Domain',
                    effects: [{ type: 'stat', targets: ['skill.spot'], mode: 'flat', value: 2, btype: 'Sacred' }],
                    grants: {
                      grantedPower: { name: 'Probe Power', text: 'Gain +2 Spot.', usage: { mode: 'passive' } },
                      spellLadder: Array.from({ length: 9 }, (_, i) => ({ level: i + 1, spell: `Spell ${i + 1}` }))
                    }
                  }]
                })
              }]
            }
          }]
        })
      };
    };
    const dummyPartial = {
      hasRealMech: false,
      coverage: 'none',
      mechanicalUnparsedClauses: ['1 Spell 1: Desc.'],
      entry: {
        schemaVersion: 3, id: 'dom-probe', blueprint: 'domain', name: 'Probe Domain', type: 'Domain',
        effects: [{ type: 'effect', effectKind: 'rule', label: 'Probe Domain', text: 'Dummy fallback' }]
      }
    };
    const refOut = await ctx.RuleMaster.refinePartialScribeWithAi('Probe Domain text', dummyPartial, 'Domain', 'test-key');
    check(refPromptSeen.includes('DOMAIN REQUIREMENT:') && refPromptSeen.includes('spellLadder')
      && refPromptSeen.includes('"effects":[]'),
      'refinePartialScribeWithAi must omit dummy rule fallback when hasRealMech=false and add DOMAIN REQUIREMENT');
    check(Array.isArray(refOut) && refOut[0] && !refOut[0].effects?.some(b => b.effectKind === 'rule' && b.text === 'Dummy fallback')
      && Array.isArray(refOut[0].grants?.spellLadder) && refOut[0].grants.spellLadder.length === 9,
      'refinePartialScribeWithAi must not re-inject dummy fallback rule block onto refined entry');
  } finally {
    ctx.fetch = origCtxFetch;
  }

  // Faz 4 + P0 Benchmark-driven routing & 0-token categoryHint / offline free-text regressions
  const routing = ctx.RuleMaster.buildDynamicRoutingFromModels([
    'gemini-3.5-flash-lite',
    'gemini-3-flash-preview',
    'gemini-3.8-flash',
    'gemini-2.5-flash'
  ]);
  check(routing.QUICK_SEARCH.primary === 'gemini-3.5-flash-lite',
    `QUICK_SEARCH.primary must be flash-lite, got ${routing.QUICK_SEARCH.primary}`);
  check(routing.IMPORT_BATCH.primary === 'gemini-3.5-flash-lite'
    && routing.IMPORT_BATCH.fallback === 'gemini-3.8-flash'
    && routing.IMPORT_BATCH.tertiary === 'gemini-3-flash-preview',
    `IMPORT_BATCH must follow benchmark-verified ranking (3.5-flash-lite -> 3.8-flash -> 3-flash-preview), got ${JSON.stringify(routing.IMPORT_BATCH)}`);

  const routing4 = ctx.RuleMaster.buildDynamicRoutingFromModels([
    'gemini-4-argon',
    'gemini-4-helium',
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-3.6-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite'
  ]);
  check(routing4.routingVersion === 6
    && routing4.IMPORT_BATCH.primary === 'gemini-4-hydrogen'
    && routing4.IMPORT_BATCH.fallback === 'gemini-3.5-flash-lite'
    && routing4.IMPORT_BATCH.tertiary === 'gemini-3.1-flash-lite'
    && routing4.QUICK_SEARCH.primary === 'gemini-3.1-flash-lite'
    && routing4.QUICK_SEARCH.fallback === 'gemini-3.5-flash-lite'
    && routing4.QUICK_SEARCH.tertiary === 'gemini-4-hydrogen'
    && !Object.values(routing4.IMPORT_BATCH).includes('gemini-4-argon')
    && !Object.values(routing4.IMPORT_BATCH).includes('gemini-4-helium'),
    `P0 benchmark routing mismatch: ${JSON.stringify(routing4)}`);

  check(ctx.RuleMaster.detectProviderFromKey('AQ.Ab8RN6TestAuthKey') === 'gemini'
    && ctx.RuleMaster.detectProviderFromKey('AIzaTestLegacyKey') === 'gemini',
    'detectProviderFromKey must detect both AQ.* auth keys and AIza* keys as gemini');

  check(ctx.RuleMaster.isOfficialTitleLookup('Amulet of Proof Against Detection and Location') === true
    && ctx.RuleMaster.isOfficialTitleLookup('spell: Shivering Touch') === true
    && ctx.RuleMaster.isOfficialTitleLookup('Belt of Giant Strength +4') === true
    && ctx.RuleMaster.isOfficialTitleLookup('One Two Three Four Five Six Seven Eight') === false
    && ctx.RuleMaster.isOfficialTitleLookup('Collar of Pain: Melee weapons deal +2d8 damage to living targets') === false
    && ctx.RuleMaster.isOfficialTitleLookup('Ring of Health +3 HP per level') === false
    && ctx.RuleMaster.isOfficialTitleLookup('Homebrew: Flame Blade') === false
    && ctx.RuleMaster.isOfficialTitleLookup('Line 1\nLine 2') === false,
    'isOfficialTitleLookup must enforce <=7 words and reject rule-prose/homebrew/multi-line queries');

  const fullV3Sys = ctx.RuleMaster.getV3SystemInstruction();
  check(fullV3Sys.includes('ALL 12 BLUEPRINT CHASSIS CONTRACTS')
    && fullV3Sys.includes('classLevels')
    && fullV3Sys.includes('combatScope')
    && fullV3Sys.includes('Fortification %'),
    'getV3SystemInstruction() must include all 12 blueprint chassis contracts (spell.classLevels, combatScope, Fortification %)');

  {
    const prevFetchP0 = ctx.fetch;
    const prevLsP0 = ctx.localStorage;
    const p0Store = new Map();
    ctx.localStorage = {
      getItem: (k) => (p0Store.has(k) ? p0Store.get(k) : null),
      setItem: (k, v) => { p0Store.set(k, String(v)); },
      removeItem: (k) => { p0Store.delete(k); }
    };
    try {
      ctx.fetch = async () => ({
        ok: true,
        status: 200,
        clone() { return this; },
        json: async () => ({
          candidates: [{
            content: {
              parts: [
                { thought: true, text: 'internal reasoning trace' },
                { text: '{"persona":"rulemaster",' },
                { text: '"reply":"Patched!"}' }
              ]
            }
          }]
        })
      });
      ctx.RuleMaster.setAiProvider('gemini');
      ctx.RuleMaster.setApiKey('AQ.Ab8TestChatKey');
      const thoughtChat = await ctx.RuleMaster.askAssistantChat({
        userPrompt: 'Fix collar',
        taskType: 'IMPORT_BATCH',
        responseMimeType: 'application/json'
      });
      check(thoughtChat.text === '{"persona":"rulemaster","reply":"Patched!"}',
        `askAssistantChat must filter thought parts and join multi-part text, got: ${thoughtChat.text}`);
      ctx.RuleMaster.setApiKey('');
    } finally {
      ctx.fetch = prevFetchP0;
      ctx.localStorage = prevLsP0;
    }
  }

  const haloHintText = 'Halo of Sand\nAbjuration\nLevel: Druid 2\nComponents: V, S\nCasting Time: 1 standard action\nRange: Personal\nTarget: You\nDuration: 10 minutes/level\nYou surround yourself with a swirling band of sand that grants a +1 deflection bonus to Armor Class.';
  const haloHintHits = ctx.RuleMaster.resolveLocalZeroTokenQuery(haloHintText, 'Spell');
  check(Array.isArray(haloHintHits) && haloHintHits.length === 1 && haloHintHits[0].blueprint === 'spell',
    `resolveLocalZeroTokenQuery(text, "Spell") must resolve spell in 0 tokens without "spell:" prefix, got ${haloHintHits?.[0]?.blueprint}`);

  const offlineDomText = 'Winter\'s Chill Domain\nGranted Power: You gain a +2 bonus on Fortitude saves.\nDomain Spells:\n1 Obscuring Mist: Fog surrounds you.\n2 Fog Cloud: Fog obscures vision.\n3 Sleet Storm: Hampers vision and movement.\n4 Ice Storm: Hail deals 5d6 damage.\n5 Cone of Cold: 1d6/level cold damage.\n6 Freezing Sphere: Freezes water or deals cold damage.\n7 Control Weather: Changes weather in local area.\n8 Polar Ray: Ranged touch deals 1d6/level cold damage.\n9 Otiluke\'s Telekinetic Sphere: Force globe.';
  const offlineDomRes = await ctx.RuleMaster.queryAiFreeTextRows(offlineDomText, '');
  check(Array.isArray(offlineDomRes) && offlineDomRes[0]?.blueprint === 'domain' && offlineDomRes[0]?.grants?.spellLadder?.length === 9,
    `queryAiFreeTextRows offline Domain must resolve blueprint="domain" with 9-spell ladder, got ${offlineDomRes?.[0]?.blueprint}/${offlineDomRes?.[0]?.grants?.spellLadder?.length}`);

  const offlineRaceText = 'Desert Kobold\nRacial Traits\n+2 Dexterity, -2 Strength.\nBase land speed is 30 feet.';
  const offlineRaceRes = await ctx.RuleMaster.queryAiFreeTextRows(offlineRaceText, '');
  check(Array.isArray(offlineRaceRes) && offlineRaceRes[0]?.blueprint === 'race' && Array.isArray(offlineRaceRes[0]?.effects) && offlineRaceRes[0].effects.length >= 1,
    `queryAiFreeTextRows offline Race must resolve blueprint="race" with stat effects, got ${offlineRaceRes?.[0]?.blueprint}`);

  // Faz 5: Stateless /api/rule-search CORS proxy & RuleMaster optional Tavily BYOK 4-layer routing
  const ruleSearchHandler = require('../api/rule-search.js');
  const mkMockRes = () => {
    const out = { statusCode: 200, headers: {}, body: null, ended: false };
    out.setHeader = (k, v) => { out.headers[k.toLowerCase()] = v; };
    out.status = (code) => {
      out.statusCode = code;
      return {
        json: (obj) => { out.body = obj; },
        end: () => { out.ended = true; }
      };
    };
    return out;
  };

  // 1) Proxy rejects GET (405) & missing key (400)
  const getRes = mkMockRes();
  await ruleSearchHandler({ method: 'GET', headers: { origin: 'https://dndtool35.vercel.app' } }, getRes);
  check(getRes.statusCode === 405 && getRes.headers['access-control-allow-origin'] === 'https://dndtool35.vercel.app',
    `api/rule-search must reject GET with 405 and reflect Origin, got ${getRes.statusCode}`);

  const noKeyRes = mkMockRes();
  await ruleSearchHandler({ method: 'POST', headers: {}, body: { query: 'Wings of Cover', category: 'Spell' } }, noKeyRes);
  check(noKeyRes.statusCode === 400 && /x-tavily-api-key/i.test(noKeyRes.body?.error || ''),
    `api/rule-search must return 400 when x-tavily-api-key header is missing, got ${noKeyRes.statusCode}`);

  // 2) Proxy forwards include_domains whitelist & normalizes combinedText, and never echoes API key on 429
  const origProxyFetch = ruleSearchHandler._fetchImpl;
  try {
    let seenTavilyPayload = null;
    let seenAuthHeader = '';
    ruleSearchHandler._fetchImpl = async (_url, opts) => {
      seenAuthHeader = opts?.headers?.Authorization || '';
      seenTavilyPayload = JSON.parse(opts?.body || '{}');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          results: [
            {
              title: 'Wings of Cover - Spell - D&D Tools',
              url: 'https://dndtools.net/spells/races-of-the-dragon--83/wings-cover--4620/',
              score: 0.96,
              content: 'Wings of Cover Evocation Level: Sorcerer 2 Casting Time: 1 immediate action Range: Personal Target: You Duration: 1 round You wrap yourself in protective wings.'
            }
          ]
        })
      };
    };
    const okRes = mkMockRes();
    await ruleSearchHandler({
      method: 'POST',
      headers: { 'x-tavily-api-key': 'tvly-secret-test-key' },
      body: { query: 'Wings of Cover', category: 'Spell' }
    }, okRes);
    check(okRes.statusCode === 200 && okRes.body?.ok === true
      && seenAuthHeader === 'Bearer tvly-secret-test-key'
      && seenTavilyPayload?.search_depth === 'basic'
      && seenTavilyPayload?.max_results === 5
      && seenTavilyPayload?.include_raw_content === 'markdown'
      && Array.isArray(seenTavilyPayload?.include_domains)
      && seenTavilyPayload.include_domains.includes('d20srd.org')
      && seenTavilyPayload.include_domains.includes('dndtools.net')
      && seenTavilyPayload.include_domains.includes('dnd.arkalseif.info')
      && seenTavilyPayload.include_domains.includes('imarvintpa.com')
      && !seenTavilyPayload.include_domains.includes('realmshelps.net')
      && !seenTavilyPayload.include_domains.includes('dandwiki.com')
      && okRes.body?.results?.[0]?.domain === 'dndtools.net'
      && okRes.body?.combinedText?.includes('Wings of Cover'),
      `api/rule-search must forward trusted 3.5e domains and normalize results, got ${JSON.stringify(okRes.body)}`);

    // 2b) Bulk index pages (allspells.shtml, index.html_page=) must be filtered out; if only index pages exist, combinedText is empty
    ruleSearchHandler._fetchImpl = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        results: [
          { title: 'All Spells', url: 'https://www.realmshelps.net/magic/allspells.shtml', score: 0.99, content: 'Halo of Sand Clr 1, Drd 1, Rgr 1, Sor 1, Wiz 1' },
          { title: 'Spell Compendium Index', url: 'https://dnd.arkalseif.info/spells/spell-compendium--86/index.html_page=49', score: 0.95, content: 'Halo of Sand index listing' }
        ]
      })
    });
    const idxOnlyRes = mkMockRes();
    await ruleSearchHandler({
      method: 'POST',
      headers: { 'x-tavily-api-key': 'tvly-secret-test-key' },
      body: { query: 'Halo of Sand', category: 'Spell' }
    }, idxOnlyRes);
    check(idxOnlyRes.statusCode === 200 && idxOnlyRes.body?.results?.length === 0 && idxOnlyRes.body?.combinedText === '',
      `api/rule-search must drop bulk index pages and return empty combinedText, got ${JSON.stringify(idxOnlyRes.body)}`);

    // 2c) Slug-matching detail page must outrank non-slug pages & bulk chapter dumps; 2-segment book-list URLs dropped
    ruleSearchHandler._fetchImpl = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        results: [
          { title: 'Frostburn Index', url: 'https://dndtools.net/spells/players-handbook-v35--6', score: 0.99, content: 'Shivering Touch book index listing' },
          { title: 'Frostburn Spells', url: 'https://srd.dndtools.org/srd/magic/spells/spells/spellsfrost.html', score: 0.96, content: 'Bulk chapter listing with Shivering Touch near the bottom.' },
          { title: 'Shivering Touch - Spell - D&D Tools', url: 'https://dndtools.net/spells/frostburn--68/shivering-touch--1257/', score: 0.72, content: 'Shivering Touch Necromancy [Cold] Level: Cleric 3, Sorcerer/Wizard 3 Target: Creature touched' }
        ]
      })
    });
    const slugRankRes = mkMockRes();
    await ruleSearchHandler({
      method: 'POST',
      headers: { 'x-tavily-api-key': 'tvly-secret-test-key' },
      body: { query: 'Shivering Touch', category: 'Spell' }
    }, slugRankRes);
    check(slugRankRes.statusCode === 200
      && slugRankRes.body?.results?.every(r => !r.url.endsWith('players-handbook-v35--6'))
      && slugRankRes.body?.results?.[0]?.url.includes('shivering-touch--1257')
      && ruleSearchHandler.buildSearchQuery('Shivering Touch', 'Spell') === 'D&D 3.5e spell "Shivering Touch" "Level"',
      `api/rule-search must drop 2-segment book list, rank single-entry URL above bulk dump, and append "Level" for spells, got ${JSON.stringify(slugRankRes.body?.results?.map(r => r.url))}`);

    ruleSearchHandler._fetchImpl = async () => ({ ok: false, status: 429, json: async () => ({}) });
    const rlRes = mkMockRes();
    await ruleSearchHandler({
      method: 'POST',
      headers: { 'x-tavily-api-key': 'tvly-secret-never-echo' },
      body: { query: 'Halo of Sand', category: 'Spell' }
    }, rlRes);
    check(rlRes.statusCode === 429 && !JSON.stringify(rlRes.body).includes('tvly-secret-never-echo'),
      `api/rule-search must propagate 429 without echoing key, got ${rlRes.statusCode}`);
  } finally {
    ruleSearchHandler._fetchImpl = origProxyFetch;
  }

  // 3) RuleMaster 4-layer routing with mocked /api/rule-search & Gemini
  const origLS = ctx.localStorage;
  const origRmFetch = ctx.fetch;
  const origDiscovered = ctx.RuleMaster._discoveredApiModels;
  const memStore = new Map();
  ctx.localStorage = {
    getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
    setItem: (k, v) => memStore.set(k, String(v)),
    removeItem: (k) => memStore.delete(k)
  };
  ctx.RuleMaster._discoveredApiModels = ['gemini-3.5-flash-lite', 'gemini-3-flash-preview'];
  ctx.RuleMaster._cachedTaskModels = {};
  try {
    // 3a) Without Tavily key: /api/rule-search must NOT be called; Gemini answers directly
    let webCalls = 0;
    let geminiCalls = 0;
    ctx.fetch = async (url) => {
      if (String(url).includes('/api/rule-search')) { webCalls++; return { ok: false, status: 500 }; }
      geminiCalls++;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ entries: [{
            schemaVersion: 3, id: 'spl-obscure-no-tavily', blueprint: 'spell', name: 'Obscure No Tavily Spell',
            type: 'Spell', spell: { system: 'spell', school: 'Abjuration', components: ['V', 'S'], classLevels: [{ class: 'Wizard', level: 1 }] },
            text: 'Grants +1 deflection bonus to AC.', effects: [{ type: 'stat', targets: ['ac.deflection'], mode: 'flat', value: 1, btype: 'Deflection' }]
          }] }) }] } }]
        })
      };
    };
    const noTavilyRes = await ctx.RuleMaster.fetchSingleAiRuleObjects('Obscure No Tavily Spell', 'Spell', 'gemini-test-key');
    check(webCalls === 0 && geminiCalls === 1 && noTavilyRes[0]?.name === 'Obscure No Tavily Spell',
      `Without Tavily key RuleMaster must skip /api/rule-search (webCalls=${webCalls}, geminiCalls=${geminiCalls})`);

    // 3b) With Tavily key + full 0-token web hit: 0 Gemini calls!
    ctx.RuleMaster.setTavilyApiKey('tvly-test-byok-key');
    webCalls = 0;
    geminiCalls = 0;
    ctx.fetch = async (url) => {
      if (String(url).includes('/api/rule-search')) {
        webCalls++;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            results: [{ domain: 'd20srd.org', title: 'Zephyr Ward', url: 'https://d20srd.org/zephyr-ward', content: '' }],
            combinedText: 'Abjuration\nLevel: Druid 2\nCasting Time: 1 standard action\nRange: Personal\nTarget: You\nDuration: 10 minutes/level\nYou surround yourself with wind that grants a +2 deflection bonus to Armor Class.'
          })
        };
      }
      geminiCalls++;
      return { ok: false, status: 500, json: async () => ({}) };
    };
    const webZeroRes = await ctx.RuleMaster.fetchSingleAiRuleObjects('Zephyr Ward', 'Spell', 'gemini-test-key');
    check(webCalls === 1 && geminiCalls === 0
      && webZeroRes[0]?._fromWebSearch === true
      && webZeroRes[0]?.blueprint === 'spell'
      && webZeroRes[0]?.source === 'Web (d20srd.org)',
      `With Tavily key + clean rule text, RuleMaster must resolve in 0 Gemini calls (web=${webCalls}, gem=${geminiCalls}, src=${webZeroRes[0]?.source})`);

    // 3c) With Tavily key + empty/error response: seamlessly falls back to Gemini
    webCalls = 0;
    geminiCalls = 0;
    ctx.fetch = async (url) => {
      if (String(url).includes('/api/rule-search')) {
        webCalls++;
        return { ok: false, status: 502, json: async () => ({ ok: false, error: 'Upstream down' }) };
      }
      geminiCalls++;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ entries: [{
            schemaVersion: 3, id: 'feat-fallback-after-tavily', blueprint: 'feat', name: 'Fallback Splat Feat',
            type: 'Feat', text: 'Gain +2 bonus on Initiative checks.', effects: [{ type: 'stat', targets: ['init'], mode: 'flat', value: 2, btype: 'Untyped' }]
          }] }) }] } }]
        })
      };
    };
    const fbRes = await ctx.RuleMaster.fetchSingleAiRuleObjects('Fallback Splat Feat', 'Feat', 'gemini-test-key');
    check(webCalls === 1 && geminiCalls === 1 && fbRes[0]?.name === 'Fallback Splat Feat',
      `On /api/rule-search failure, RuleMaster must fall back cleanly to Gemini (web=${webCalls}, gem=${geminiCalls})`);

    // 3d) Quota Guard: Tavily spell snippet WITHOUT "Level:" skips Hybrid refine and goes straight to IMPORT_BATCH (1 Gemini call, not 2)
    webCalls = 0;
    geminiCalls = 0;
    ctx.fetch = async (url) => {
      if (String(url).includes('/api/rule-search')) {
        webCalls++;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            results: [{ domain: 'srd.dndtools.org', title: 'Frostburn Spells', url: 'https://srd.dndtools.org/srd/magic/spells/spells/spellsfrost.html', content: '' }],
            combinedText: 'Shivering Touch is a Necromancy spell from Frostburn that deals 3d6 Dexterity damage on a melee touch attack for 1 round/level.'
          })
        };
      }
      geminiCalls++;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ entries: [{
            schemaVersion: 3, id: 'spl-shivering-touch', blueprint: 'spell', name: 'Shivering Touch',
            type: 'Spell', source: 'Frostburn p.104',
            spell: { system: 'spell', school: 'Necromancy', components: ['V', 'S'], classLevels: [{ class: 'Cleric', level: 3 }, { class: 'Sor/Wiz', level: 3 }] },
            text: 'Melee touch attack deals 3d6 Dexterity damage.',
            effects: []
          }] }) }] } }]
        })
      };
    };
    const skipHybridRes = await ctx.RuleMaster.fetchSingleAiRuleObjects('Shivering Touch', 'Spell', 'gemini-test-key');
    check(webCalls === 1 && geminiCalls === 1 && skipHybridRes[0]?.spell?.classLevels?.[0]?.level === 3,
      `Quota guard: spell snippet without Level: must skip Hybrid refine -> single IMPORT_BATCH call (web=${webCalls}, gem=${geminiCalls}, lv=${skipHybridRes[0]?.spell?.classLevels?.[0]?.level})`);

    // 3e) 0-Token Backfill: Tavily snippet WITH "Level: Druid 2, Ranger 2" where Hybrid omits classLevels recovers classLevels in 0 extra calls!
    webCalls = 0;
    geminiCalls = 0;
    ctx.fetch = async (url) => {
      if (String(url).includes('/api/rule-search')) {
        webCalls++;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            results: [{ domain: 'dndtools.net', title: 'Halo of Sand', url: 'https://dndtools.net/spells/sandstorm--85/halo-of-sand--3141/', content: '' }],
            combinedText: 'Halo of Sand\nAbjuration\nLevel: Druid 2, Ranger 2\nComponents: V, S, DF\nThis spell surrounds you with a swirling halo of sand until discharged for 10 min./level.'
          })
        };
      }
      geminiCalls++;
      // Hybrid refine forgets spell.classLevels — 0-token backfill must recover Druid 2 / Ranger 2!
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ entries: [{
            schemaVersion: 3, id: 'spl-halo-backfill', blueprint: 'spell', name: 'Halo of Sand',
            type: 'Spell', text: 'Swirling halo of sand.', effects: [{ type: 'stat', targets: ['ac.deflection'], mode: 'flat', value: 1, btype: 'Deflection' }]
          }] }) }] } }]
        })
      };
    };
    const backfillRes = await ctx.RuleMaster.fetchSingleAiRuleObjects('Halo of Sand', 'Spell', 'gemini-test-key');
    check(webCalls === 1 && geminiCalls === 1 && backfillRes[0]?.spell?.classLevels?.[0]?.level === 2,
      `0-token backfill must recover spell.classLevels from grounded Level: text in 1 Gemini call (web=${webCalls}, gem=${geminiCalls}, cls=${JSON.stringify(backfillRes[0]?.spell?.classLevels)})`);

    // 3f) Layer 4 Repair: If Gemini IMPORT_BATCH returns a spell missing spell.classLevels (and no Level: text), _validateAndRepairAiItems triggers repair to populate it
    ctx.RuleMaster.setTavilyApiKey('');
    webCalls = 0;
    geminiCalls = 0;
    ctx.fetch = async () => {
      geminiCalls++;
      if (geminiCalls === 1) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: JSON.stringify({ entries: [{
              schemaVersion: 3, id: 'spl-missing-lvl-1', blueprint: 'spell', name: 'Unleveled Arcane Spell',
              type: 'Spell', text: 'Fires an icy ray.', effects: []
            }] }) }] } }]
          })
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ entries: [{
            schemaVersion: 3, id: 'spl-missing-lvl-1', blueprint: 'spell', name: 'Unleveled Arcane Spell',
            type: 'Spell', spell: { system: 'spell', school: 'Evocation', components: ['V', 'S'], classLevels: [{ class: 'Sor/Wiz', level: 3 }] },
            text: 'Fires an icy ray.', effects: []
          }] }) }] } }]
        })
      };
    };
    const repairedSpellRes = await ctx.RuleMaster.fetchSingleAiRuleObjects('Unleveled Arcane Spell', 'Spell', 'gemini-test-key');
    check(geminiCalls === 2 && repairedSpellRes[0]?.spell?.classLevels?.[0]?.level === 3,
      `Layer 4 _validateAndRepairAiItems must repair missing spell.classLevels (gem=${geminiCalls}, lv=${repairedSpellRes[0]?.spell?.classLevels?.[0]?.level})`);
  } finally {
    ctx.localStorage = origLS;
    ctx.fetch = origRmFetch;
    ctx.RuleMaster._discoveredApiModels = origDiscovered;
    ctx.RuleMaster._cachedTaskModels = {};
  }

  // Faz 5 Spell Search -> Rule Crafter Draft/Save Precedence regressions (Ghost Touch Armor L3 -> L2)
  const forgeApi = require('../forge_sandbox.js');
  const spCtx = {
    window: null,
    globalThis: null,
    console,
    Date, Math, JSON, RegExp, Object, Array, String, Number, Boolean, Set, Map, Promise, Error,
    setTimeout, clearTimeout,
    Actions: { register: () => {} },
    CalmModals: {
      _bridges: {},
      registerBridge(k, api) { this._bridges[k] = api; },
      isOpen: () => false,
      refreshLearnModal: () => {}
    },
    renderAll: () => {},
    saveStateToStorage: () => {},
    masterDb: [{
      schemaVersion: 3,
      id: 'spl-ghost-touch-armor-ai',
      blueprint: 'spell',
      name: 'Ghost Touch Armor',
      type: 'Spell',
      category: 'Transmutation',
      level: 3,
      learnedAt: { class: { Sorcerer: 3, Wizard: 3 } },
      text: 'Armor gains ghost touch.'
    }],
    character: {
      id: 'char-spell-bug-test',
      name: 'Wizard Tester',
      classes: 'Wizard 5',
      customDb: [{
        schemaVersion: 3,
        id: 'spl-ghost-touch-armor-ai',
        blueprint: 'spell',
        name: 'Ghost Touch Armor',
        type: 'Spell',
        category: 'Transmutation',
        level: 3,
        learnedAt: { class: { Sorcerer: 3, Wizard: 3 } },
        text: 'Armor gains ghost touch.'
      }],
      customEntries: {},
      spellcasting: { knownSpells: [], preparedSpells: [] }
    }
  };
  spCtx.window = spCtx;
  spCtx.globalThis = spCtx;
  spCtx.SrdCompendium = ctx.SrdCompendium;
  vm.createContext(spCtx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'rulesets', 'registry.js'), 'utf8'), spCtx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'rulesets', '_d20_core.js'), 'utf8'), spCtx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'rulesets', 'dnd35.js'), 'utf8'), spCtx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'rule_engine.js'), 'utf8'), spCtx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'char_store.js'), 'utf8'), spCtx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'char_spells.js'), 'utf8'), spCtx);

  spCtx.CharStore.replaceDoc(spCtx.character, { skipHistory: true, persist: false });
  spCtx.character = spCtx.CharStore.getDoc();
  const spellsBridge = spCtx.CalmModals._bridges.spells;

  // Bug 2: V3 spell with missing spell.classLevels (e.g. legacy/AI L3 Ghost Touch Armor or L0 cantrip) preserves actual level in both StudioBridge & forge_sandbox
  const l3Draft = spCtx.CharStore.StudioBridge.toV3CrafterDraft(spCtx.masterDb[0], 'spell');
  check(Array.isArray(l3Draft?.spell?.classLevels) && l3Draft.spell.classLevels[0]?.level === 3,
    `Bug 2: toV3CrafterDraft must backfill L3 classLevels from learnedAt/level instead of 1, got ${JSON.stringify(l3Draft?.spell?.classLevels)}`);
  const forgeL3 = forgeApi.fromCanonicalV3({
    schemaVersion: 3, blueprint: 'spell', name: 'Ghost Touch Armor', level: 3,
    learnedAt: { class: { Sorcerer: 3, Wizard: 3 } }, text: 'Armor gains ghost touch.'
  });
  check(forgeL3?.spell?.classes?.[0]?.lvl === 3 && forgeL3.spell.classes[0].cls === 'Sor/Wiz',
    `Bug 2: forge_sandbox.fromCanonicalV3 must preserve L3 Sor/Wiz instead of defaulting to L1, got ${JSON.stringify(forgeL3?.spell?.classes)}`);
  const cantripDraft = spCtx.CharStore.StudioBridge.toV3CrafterDraft({
    schemaVersion: 3, blueprint: 'spell', name: 'Zero Lvl Cantrip', level: 0, learnedAt: { class: { Sorcerer: 0 } }
  }, 'spell');
  check(cantripDraft?.spell?.classLevels?.[0]?.level === 0,
    `Bug 2: toV3CrafterDraft must preserve Level 0 cantrip, got ${JSON.stringify(cantripDraft?.spell?.classLevels)}`);

  // Bug 3: Editing spell to L2 in Rule Crafter and saving via StudioBridge overrides stale masterDb L3 in Learn Spell catalog & level resolver
  spCtx.CharStore.StudioBridge.saveFromCrafter({
    schemaVersion: 3,
    id: 'spl-ghost-touch-armor-crafted',
    blueprint: 'spell',
    name: 'Ghost Touch Armor',
    type: 'Spell',
    source: 'Spell Compendium p. 103',
    spell: { system: 'spell', school: 'Transmutation', descriptors: [], components: ['V', 'S', 'M'], classLevels: [{ class: 'Sor/Wiz', level: 2 }] },
    text: 'Touched armor gains ghost touch.'
  }, { saveScope: 'character', originalId: 'spl-ghost-touch-armor-ai', context: { kind: 'spell' } });
  const catalogAfterSave = spellsBridge.getCombinedCatalog();
  const ghostItems = catalogAfterSave.filter(s => s && s.name === 'Ghost Touch Armor');
  const resolvedGhostLvl = ghostItems[0] ? spellsBridge.resolveLevel(ghostItems[0], 'spontaneous', 'sor_wiz') : null;
  check(ghostItems.length === 1 && resolvedGhostLvl === 2 && spellsBridge.formatClassLevels(ghostItems[0]).includes('Sor/Wiz 2'),
    `Bug 3: Learn catalog must deduplicate and resolve Crafter L2 Ghost Touch Armor over stale L3 masterDb (count=${ghostItems.length}, lvl=${resolvedGhostLvl}, fmt=${ghostItems[0] ? spellsBridge.formatClassLevels(ghostItems[0]) : ''})`);

  // Carbon High #2: Official SRD spell with both spell.classLevels and learnedAt.domain preserves domain matching & level
  const blessWeapon = ctx.SrdCompendium.getById('spl-bless-weapon') || {
    schemaVersion: 3, id: 'spl-bless-weapon', blueprint: 'spell', name: 'Bless Weapon', type: 'Spell',
    spell: { system: 'spell', classLevels: [{ class: 'Paladin', level: 1 }] },
    learnedAt: { class: { Paladin: 1 }, domain: { Glory: 2 } }
  };
  check(spellsBridge.isMatchingSource(blessWeapon, 'domain') === true && blessWeapon.learnedAt?.domain?.Glory === 2,
    `Carbon High #2: SRD spell with both classLevels and learnedAt.domain must still match 'domain' source filter`);

  // Carbon Medium #5: Null / empty string spell levels must NOT coerce to Level 0 Cantrip (while genuine 0 stays 0)
  const nullDraft = spCtx.CharStore.StudioBridge.toV3CrafterDraft({
    schemaVersion: 3, blueprint: 'spell', name: 'Null Level Spell', spell: { system: 'spell', level: null, classLevels: [] }, level: null
  }, 'spell');
  const nullForge = forgeApi.fromCanonicalV3({ schemaVersion: 3, blueprint: 'spell', name: 'Null Forge Spell', level: '' });
  check(nullDraft?.spell?.classLevels?.[0]?.level === 1 && nullForge?.spell?.classes?.[0]?.lvl === 1,
    `Carbon Medium #5: null/empty spell level must default to 1, got draft=${nullDraft?.spell?.classLevels?.[0]?.level}, forge=${nullForge?.spell?.classes?.[0]?.lvl}`);

  // Last-resort Learn filter level fallback: assigns filter level when specific level selected, leaves empty when 'all'
  const lv5FallbackSpell = { schemaVersion: 3, blueprint: 'spell', name: 'Unverified Homebrew Bolt', type: 'Spell', spell: { system: 'spell', classLevels: [] } };
  const appliedLv5 = spellsBridge.applyLastResortFilterFallback([lv5FallbackSpell], 'Spell', { levelFilter: '5', sourceFilter: 'auto' });
  const allFilterSpell = { schemaVersion: 3, blueprint: 'spell', name: 'Unverified All Spell', type: 'Spell', spell: { system: 'spell', classLevels: [] } };
  const skippedAll = spellsBridge.applyLastResortFilterFallback([allFilterSpell], 'Spell', { levelFilter: 'all', sourceFilter: 'auto' });
  check(appliedLv5?.level === 5 && lv5FallbackSpell.spell.classLevels?.[0]?.level === 5 && lv5FallbackSpell._levelFromFilterFallback === true
    && skippedAll === null && allFilterSpell.spell.classLevels.length === 0,
    `Learn filter last-resort fallback must assign L5 only when levelFilter='5' and never when 'all' (lv5=${JSON.stringify(appliedLv5)}, all=${JSON.stringify(skippedAll)})`);

  // Carbon Medium #6 & Low #9: Single-line Tavily spell snippet re-inserts statblock newlines so scribeRuleText extracts classLevels; non-ASCII key returns 400
  const origProxyFetch2 = ruleSearchHandler._fetchImpl;
  try {
    ruleSearchHandler._fetchImpl = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        results: [{
          title: 'Halo of Sand',
          url: 'https://dndtools.net/spells/sandstorm--85/halo-of-sand--3141/',
          score: 0.95,
          content: 'Halo of Sand Abjuration [Earth] Level: Druid 2, ranger 2 Components: V, S, DF Casting Time: 1 standard action Range: Personal Target: You Duration: 10 min./level You surround yourself with swirling sand that grants a +1 deflection bonus to Armor Class.'
        }]
      })
    });
    const nlRes = mkMockRes();
    await ruleSearchHandler({
      method: 'POST',
      headers: { 'x-tavily-api-key': 'tvly-secret-test-key' },
      body: { query: 'Halo of Sand', category: 'Spell' }
    }, nlRes);
    const scribedFromTavily = ctx.RuleEngine.scribeRuleText(nlRes.body?.combinedText || '', { blueprint: 'spell', name: 'Halo of Sand' });
    check(nlRes.statusCode === 200 && scribedFromTavily?.entry?.spell?.classLevels?.some(cl => /druid/i.test(cl.class) && cl.level === 2),
      `Carbon Medium #6: formatted Tavily snippet must allow 0-token scribeRuleText to extract Druid 2 classLevels, got ${JSON.stringify(scribedFromTavily?.entry?.spell?.classLevels)}`);

    const badHdrRes = mkMockRes();
    await ruleSearchHandler({
      method: 'POST',
      headers: { 'x-tavily-api-key': 'tvly-ünicode-key' },
      body: { query: 'Halo of Sand', category: 'Spell' }
    }, badHdrRes);
    check(badHdrRes.statusCode === 400,
      `Carbon Low #9: non-ASCII x-tavily-api-key must fail with 400, got ${badHdrRes.statusCode}`);

    // Regression: "Arcane Unlock" must NEVER match "Arcane Lock" in Tavily normalizeResults
    ruleSearchHandler._fetchImpl = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        results: [{
          title: 'Arcane Lock - Spell - D&D Tools',
          url: 'https://dndtools.net/spells/players-handbook-v35--6/arcane-lock--200/',
          score: 0.99,
          content: 'Arcane Lock Abjuration Level: Sorcerer/Wizard 2 Magically locks a portal or chest.'
        }]
      })
    });
    const unlockRes = mkMockRes();
    await ruleSearchHandler({
      method: 'POST',
      headers: { 'x-tavily-api-key': 'tvly-secret-test-key' },
      body: { query: 'Arcane Unlock', category: 'Spell' }
    }, unlockRes);
    check(unlockRes.statusCode === 200 && Array.isArray(unlockRes.body?.results) && unlockRes.body.results.length === 0 && unlockRes.body?.combinedText === '',
      `Tavily normalizeResults must reject Arcane Lock when query is Arcane Unlock, got ${JSON.stringify(unlockRes.body)}`);

    // Regression: Single-entry slug match (Tactical Teleportation) must NOT concatenate Teleport (L5) / Greater Teleport (L7)
    ruleSearchHandler._fetchImpl = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        results: [
          {
            title: 'Tactical Teleportation - Spell - D&D Tools',
            url: 'https://dndtools.net/spells/complete-mage--58/tactical-teleportation--836/',
            score: 0.95,
            content: 'Tactical Teleportation Conjuration (Teleportation) Level: Sorcerer/Wizard 6, Knight of the Weave 6 Components: V Casting Time: 1 standard action Range: Medium Target: You and willing allies Duration: Instantaneous You teleport allies short tactical distances across the battlefield.'
          },
          {
            title: 'Teleport - Spell - D&D Tools',
            url: 'https://dndtools.net/spells/players-handbook-v35--6/teleport--2528/',
            score: 0.88,
            content: 'Teleport Conjuration (Teleportation) Level: Sorcerer 5, Wizard 5, Wu Jen 5, Sha\'ir 5, Travel 5 Range: Personal and touch.'
          },
          {
            title: 'Teleport, Greater - Spell - D&D Tools',
            url: 'https://dndtools.net/spells/players-handbook-v35--6/teleport-greater--2529/',
            score: 0.85,
            content: 'Greater Teleport Conjuration (Teleportation) Level: Sorcerer 7, Wizard 7, Wu Jen 7, Sha\'ir 7, Travel 7.'
          }
        ]
      })
    });
    const tactRes = mkMockRes();
    await ruleSearchHandler({
      method: 'POST',
      headers: { 'x-tavily-api-key': 'tvly-secret-test-key' },
      body: { query: 'Tactical Teleportation', category: 'Spell' }
    }, tactRes);
    check(tactRes.statusCode === 200 && tactRes.body?.results?.length === 1
      && !/Wu Jen 5|Travel 7/i.test(tactRes.body?.combinedText || ''),
      `Tavily normalizeResults must isolate single slug-matched spell Tactical Teleportation, got ${JSON.stringify(tactRes.body?.results?.map(r => r.url))}`);
  } finally {
    ruleSearchHandler._fetchImpl = origProxyFetch2;
  }

  // Regression: RuleEngine.scribeRuleText & RuleMaster.normalizeEntry deduplicate spell.classLevels across multi-spell snippets
  const multiLvlScribe = ctx.RuleEngine.scribeRuleText(
    'Tactical Teleportation\nConjuration (Teleportation)\nLevel: Sorcerer 6, Wizard 6, Sorcerer 6\n\nTeleport\nLevel: Sorcerer 5, Wizard 5, Wu Jen 5',
    { blueprint: 'spell', name: 'Tactical Teleportation' }
  );
  check(Array.isArray(multiLvlScribe?.entry?.spell?.classLevels) && multiLvlScribe.entry.spell.classLevels.length === 2
    && multiLvlScribe.entry.spell.classLevels[0].class === 'Sorcerer' && multiLvlScribe.entry.spell.classLevels[0].level === 6,
    `scribeRuleText must only capture and deduplicate the first Level: line, got ${JSON.stringify(multiLvlScribe?.entry?.spell?.classLevels)}`);
  const normDedupSpell = ctx.RuleMaster.normalizeEntry({
    schemaVersion: 3,
    blueprint: 'spell',
    name: 'Tactical Teleportation',
    type: 'Spell',
    spell: {
      system: 'spell',
      school: 'Conjuration',
      classLevels: [
        { class: 'Sorcerer', level: 6 },
        { class: 'Wizard', level: 6 },
        { class: 'Sorcerer', level: 5 },
        { class: 'Wizard', level: 7 }
      ]
    },
    text: 'Teleport allies.'
  });
  check(normDedupSpell?.spell?.classLevels?.length === 2
    && normDedupSpell.spell.classLevels[0].level === 6 && normDedupSpell.spell.classLevels[1].level === 6,
    `RuleMaster.normalizeEntry must deduplicate repeated spell classLevels entries, got ${JSON.stringify(normDedupSpell?.spell?.classLevels)}`);

  // Regression: RuleMaster homebrew prompt detection, Tavily title mismatch guard & targeted prompt preservation
  check(ctx.RuleMaster._isHomebrewRulePrompt('Arcane Unlock: Use Knowladge Arcana check to unlock a magical lock') === true
    && ctx.RuleMaster._isHomebrewRulePrompt('Arcane Lock') === false,
    'RuleMaster._isHomebrewRulePrompt must detect Name: description homebrew queries without flagging official short names');
  check(ctx.RuleMaster._tavilyResultMatchesQuery({
      results: [{ title: 'Arcane Lock', url: 'https://dndtools.net/spells/phb/arcane-lock/', content: 'Arcane Lock PHB p. 200' }]
    }, 'Arcane Unlock') === false
    && ctx.RuleMaster._tavilyResultMatchesQuery({
      results: [{ title: 'Arcane Lock', url: 'https://dndtools.net/spells/phb/arcane-lock/', content: 'Arcane Lock PHB p. 200' }]
    }, 'Arcane Lock') === true,
    'RuleMaster._tavilyResultMatchesQuery must reject Arcane Lock for Arcane Unlock');
  const hbPrompt = ctx.RuleMaster.buildTargetedAiPrompt('Arcane Unlock: Use Knowladge Arcana check to unlock a magical lock', 'Spell');
  check(/CUSTOM \/ HOMEBREW SPELL INPUT/i.test(hbPrompt) && /NEVER rename/i.test(hbPrompt),
    'RuleMaster.buildTargetedAiPrompt must preserve homebrew spell name instead of substituting official PHB spells');

  // Regression: Healing Touch V3 perCL scaling (1d6 per 2 CL, max 10d6) + UI.Calm.summarizeBlocks
  const healingTouchEntry = {
    schemaVersion: 3, id: 'spl-healing-touch', blueprint: 'spell', name: 'Healing Touch', type: 'Spell',
    level: 3, school: 'Necromancy', delivery: { action: 'Standard', range: 'Touch', target: 'Creature touched', spellResistance: 'Yes (harmless)' },
    effects: [{ type: 'roll', kind: 'Healing', count: 1, die: 'd6', flat: 0, dmgType: 'Positive', scaling: 'perCL', amount: 1, per: 2, max: 10 }]
  };
  const htScaled10 = ctx.RuleEngine.resolveSpellDynamicScaling(healingTouchEntry, 10);
  const htScaled20 = ctx.RuleEngine.resolveSpellDynamicScaling(healingTouchEntry, 20);
  check(htScaled10?.diceFormula === '5d6' && htScaled20?.diceFormula === '10d6',
    `Healing Touch must scale 1d6/2 CL (5d6 at CL10, 10d6 at CL20), got ${htScaled10?.diceFormula} / ${htScaled20?.diceFormula}`);
  if (!ctx.UI || !ctx.UI.Calm) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'ui_components.js'), 'utf8'), ctx, { filename: 'ui_components.js' });
  }
  const htSum = ctx.UI?.Calm?.summarizeBlocks?.(healingTouchEntry, { cl: 10, kind: 'Spell' });
  check(Boolean(htSum && /Heal 5d6\b/.test(htSum.text) && !/1d6\+10/.test(htSum.text)),
    `Healing Touch summary at CL10 must render Heal 5d6 (never 1d6+10), got "${htSum?.text}"`);

  // Regression: Ruin Delver's Fortune 4 selectable V3 modes + Reciprocal Gyre perVar scaling
  const rdfEntry = {
    schemaVersion: 3, id: 'spl-ruin-delvers-fortune', blueprint: 'spell', name: "Ruin Delver's Fortune", type: 'Spell',
    level: 4, school: 'Transmutation', buffTargetMode: 'self', effects: [],
    modes: [
      { id: 'mode-off', label: 'Inactive', effects: [] },
      { id: 'fort-poison', label: 'Fortitude (+Cha) & Poison Immunity', effects: [{ type: 'stat', targets: ['save.fort'], mode: 'stat', stat: 'chaMod', mult: 1, value: 0, btype: 'Luck', formula: '@chaMod' }, { type: 'defense', mode: 'Immunity', what: 'Poison' }] },
      { id: 'ref-evasion', label: 'Reflex (+Cha) & Evasion', effects: [{ type: 'stat', targets: ['save.ref'], mode: 'stat', stat: 'chaMod', mult: 1, value: 0, btype: 'Luck', formula: '@chaMod' }, { type: 'defense', mode: 'State Flag', flag: 'evasion', what: 'Evasion' }] },
      { id: 'will-fear', label: 'Will (+Cha) & Fear Immunity', effects: [{ type: 'stat', targets: ['save.will'], mode: 'stat', stat: 'chaMod', mult: 1, value: 0, btype: 'Luck', formula: '@chaMod' }, { type: 'defense', mode: 'Immunity', what: 'Fear' }] },
      { id: 'temp-hp', label: 'Temp HP (4d8 + Cha)', effects: [{ type: 'roll', kind: 'Temp HP', count: 4, die: 'd8', scaling: 'flat', tempHpFormula: '4d8 + @chaMod' }] }
    ]
  };
  const rdfUnselected = ctx.RuleEngine.resolveSpellBuffSpec(rdfEntry, { level: 10, abilities: { cha: 20 } }, 10);
  const rdfRef = ctx.RuleEngine.resolveSpellBuffSpec({ ...rdfEntry, activeModeId: 'ref-evasion' }, { level: 10, abilities: { cha: 20 } }, 10);
  const rdfFort = ctx.RuleEngine.resolveSpellBuffSpec({ ...rdfEntry, activeModeId: 'fort-poison' }, { level: 10, abilities: { cha: 20 } }, 10);
  check(Array.isArray(rdfEntry?.modes) && rdfEntry.modes.length === 5
    && Array.isArray(rdfUnselected?.castModes) && rdfUnselected.castModes.length === 4
    && rdfRef?.isBuffSpell === true && rdfRef?.ruleFlags?.evasion === true && rdfRef?.effects?.some(e => e.targets?.includes('save.ref'))
    && rdfFort?.isBuffSpell === true && rdfFort?.ruleFlags?.immunePoison === true && rdfFort?.effects?.some(e => e.targets?.includes('save.fort')),
    `Ruin Delver's Fortune must expose 4 active castModes (5 modes incl. mode-off) and resolve each chosen mode cleanly`);
  const rdfSum = ctx.UI?.Calm?.summarizeBlocks?.(rdfEntry, { cl: 10, kind: 'Spell' });
  check(Boolean(rdfSum && /Choose 1 of 4 modes/i.test(rdfSum.text)),
    `Ruin Delver's Fortune summary must state "Choose 1 of 4 modes", got "${rdfSum?.text}"`);
  const rgEntry = {
    schemaVersion: 3, id: 'spl-reciprocal-gyre', blueprint: 'spell', name: 'Reciprocal Gyre', type: 'Spell',
    level: 5, school: 'Abjuration',
    effects: [{ type: 'roll', kind: 'Damage', count: 1, die: 'd12', flat: 0, dmgType: 'Untyped', scaling: 'perVar', varKey: 'active_spells_on_target', varMode: 'dice', max: 25 }]
  };
  const rgSum = ctx.UI?.Calm?.summarizeBlocks?.(rgEntry, { cl: 10, kind: 'Spell' });
  check(rgEntry?.effects?.[0]?.scaling === 'perVar' && rgEntry?.effects?.[0]?.max === 25
    && Boolean(rgSum && /1–25d12 Untyped/.test(rgSum.text)),
    `Reciprocal Gyre must declare scaling:"perVar" (max:25) and summarize as "1–25d12 Untyped", got "${rgSum?.text}"`);

  // Wave 1 P0 Regressions: UI.Calm object delivery.save + DR what + when + chassis + rule label
  const objSaveSpell = {
    schemaVersion: 3, blueprint: 'spell', name: 'Wave1 Save Spell',
    delivery: { action: 'Standard', range: 'Medium', area: '20-ft. spread', save: { type: 'Reflex', effect: 'Half' }, spellResistance: 'Yes' },
    effects: [{ type: 'roll', kind: 'Damage', count: 6, die: 'd6', dmgType: 'Fire' }]
  };
  const objSaveSum = ctx.UI?.Calm?.summarizeBlocks?.(objSaveSpell, { cl: 6, kind: 'Spell' });
  check(Boolean(objSaveSum && /6d6 Fire/.test(objSaveSum.text) && !/\[object Object\]/.test(objSaveSum.text) && /Ref half/i.test(objSaveSum.text)),
    `summarizeBlocks must format object delivery.save without [object Object], got "${objSaveSum?.text}"`);
  const drAdamSum = ctx.UI?.Calm?.summarizeBlocks?.({ schemaVersion: 3, blueprint: 'feat', name: 'DR Check', effects: [{ type: 'defense', mode: 'DR', value: 10, what: 'adamantine' }] }, { cl: 10 });
  const whenFeatSum = ctx.UI?.Calm?.summarizeBlocks?.({ schemaVersion: 3, blueprint: 'feat', name: 'When Feat', effects: [{ type: 'when', flow: 'while', branches: [{ condKind: 'situational', condText: 'vs. outsiders', effects: [{ type: 'stat', targets: ['atk.all'], value: 2, btype: 'Untyped' }] }] }] }, { cl: 10 });
  const chassisArmSum = ctx.UI?.Calm?.summarizeBlocks?.({ schemaVersion: 3, blueprint: 'armor', name: 'Stone Plate', armor: { armorType: 'Heavy', armorBonus: 8, maxDex: 1, armorCheckPenalty: -6 }, effects: [] }, { cl: 10 });
  const ruleChipTxt = ctx.UI?.Calm?.Modal?.collectRowChips?.({ effects: [{ type: 'effect', effectKind: 'rule', text: '', label: 'Pounce (Charge)', summary: 'Rule effect (empty)' }] }, 'spell');
  check(/DR 10\/adamantine/i.test(drAdamSum?.text || '') && /\+2.*vs\. outsiders/i.test(whenFeatSum?.text || '') && /AC \+8/i.test(chassisArmSum?.text || '') && ruleChipTxt?.some(c => /Pounce \(Charge\)/.test(c) && !/Rule effect \(empty\)/.test(c)),
    `Wave 1 UI block readers failed: dr="${drAdamSum?.text}", when="${whenFeatSum?.text}", arm="${chassisArmSum?.text}", chips=${JSON.stringify(ruleChipTxt)}`);

  // Wave 1 P0 Regressions: ForgeSchema (Monster facets + hitDice object + Maneuver SR) & Hydrators
  const monsterIn = {
    schemaVersion: 3, id: 'mst-wave1-probe', blueprint: 'monster', name: 'Wave1 Monster', type: 'Monster',
    monster: { size: 'Large', creatureType: 'Construct', hitDice: { count: 8, die: 'd10', bonusHp: 20, formula: '8d10+20' }, hp: 64, ac: { total: 20, touch: 9, flatFooted: 20 }, saves: { fort: 2, ref: 2, will: 2 }, speeds: { land: 20 } },
    effects: []
  };
  const asyncValidate = makeValidator(readJson(SCHEMA_PATH));
  const monsterExp = forgeApi.exportEntry(forgeApi.fromCanonicalV3(monsterIn));
  const mErrs = asyncValidate('RuleMasterEntryV3', monsterExp, monsterExp.id);
  check(mErrs.length === 0 && monsterExp.monster?.hdCount === 8 && monsterExp.monster?.hdDie === 10 && monsterExp.monster?.hdBonus === 20,
    `Monster Forge round-trip must validate against schema and preserve object hitDice (8d10+20), errs=${JSON.stringify(mErrs)}`);
  const manIn = { schemaVersion: 3, id: 'man-wave1', blueprint: 'spell', name: 'Wave1 Strike', type: 'Maneuver', spell: { system: 'maneuver', discipline: 'Iron Heart', level: 2 }, delivery: { action: 'Standard', range: 'Melee', attack: 'melee', spellResistance: null }, effects: [{ type: 'roll', kind: 'Damage', count: 2, die: 'd6' }] };
  const manExp = forgeApi.exportEntry(forgeApi.fromCanonicalV3(manIn));
  const manErrs = asyncValidate('RuleMasterEntryV3', manExp, manExp.id);
  check(manErrs.length === 0 && manExp.spell?.system === 'maneuver',
    `Maneuver Forge round-trip must pass schema without null spellResistance error, errs=${JSON.stringify(manErrs)}`);

  // Wave 1 P0 Regressions: RuleEngine perVar eval + slotted initiative + target aliases + scribeRuleText spMeta/prereq
  const perVarRes = ctx.RuleEngine.evaluateV3Entry(
    { schemaVersion: 3, id: 'pwr-var-probe', blueprint: 'spell', effects: [{ type: 'roll', kind: 'Damage', scaling: 'perVar', varKey: 'augment_pp', count: 2, die: 'd6', max: 10 }] },
    { level: 10, cl: 10, augment_pp: 3 }
  );
  check(perVarRes?.damageParts?.[0]?.dice === '5d6',
    `RuleEngine evaluateV3Entry must evaluate scaling:"perVar" with augment_pp=3 (2+3=5d6), got ${JSON.stringify(perVarRes?.damageParts)}`);
  const slotInitDerived = ctx.RuleEngine.deriveSheet({
    name: 'Init Probe', level: 5, classes: 'Fighter 5', abilities: { str: 14, dex: 10, con: 12, int: 10, wis: 10, cha: 10 },
    bodySlots: { feet: { schemaVersion: 3, id: 'mi-sandals-test', name: 'Sandals Test', blueprint: 'wondrous', effects: [{ type: 'stat', mode: 'flat', btype: 'Competence', targets: ['initiative'], value: 2 }] } }
  }, []);
  check(slotInitDerived?.combat?.initiative === 2,
    `deriveSheet must apply slotted bodySlots initiative modifier (+2), got ${slotInitDerived?.combat?.initiative}`);
  const aliasEntry = ctx.RuleMaster.normalizeEntry({ schemaVersion: 3, blueprint: 'feat', name: 'Alias Probe', effects: [{ type: 'stat', targets: ['cl.all', 'dc.all'], mode: 'flat', value: 1, btype: 'Untyped' }] });
  check(aliasEntry?.effects?.[0]?.targets?.includes('casterLevel') && aliasEntry.effects[0].targets.includes('spell.dc'),
    `cl.all/dc.all aliases must resolve to casterLevel and spell.dc, got ${JSON.stringify(aliasEntry?.effects?.[0]?.targets)}`);
  const fullScribedSpell = ctx.RuleEngine.scribeRuleText(
    'Boreal Wind\nEvocation [Cold]\nLevel: Druid 4, Sorcerer 5, Wizard 5\nComponents: V, S, M\nCasting Time: 1 standard action\nRange: Long (400 ft. + 40 ft./level)\nDuration: 1 round/level\nSaving Throw: Fortitude half\nSpell Resistance: Yes\nThe spell deals 10d4 points of cold damage.',
    { blueprint: 'spell', name: 'Boreal Wind' }
  );
  check(fullScribedSpell?.entry?.delivery?.save?.type === 'Fortitude'
    && fullScribedSpell?.entry?.delivery?.spellResistance === 'Yes'
    && fullScribedSpell?.entry?.lifecycle?.durationText === '1 round/level'
    && Array.isArray(fullScribedSpell?.entry?.spell?.components) && fullScribedSpell.entry.spell.components.length === 3,
    `scribeRuleText must persist save/SR/duration/components metadata, got delivery=${JSON.stringify(fullScribedSpell?.entry?.delivery)}, lifecycle=${JSON.stringify(fullScribedSpell?.entry?.lifecycle)}`);

  // Wave 1 P0 Regressions: RuleMaster prompts (Monster/ItemMod/Power) + _isTrueSpellEntry + variant slug guard
  ['Monster', 'Enhancement', 'Power', 'Vestige', 'Soulmeld'].forEach((catName) => {
    const pTxt = ctx.RuleMaster.buildTargetedAiPrompt('Test ' + catName, catName);
    check(typeof pTxt === 'string' && pTxt.length > 80, `buildTargetedAiPrompt must support category "${catName}" without throwing`);
  });
  check(ctx.RuleMaster._isTrueSpellEntry({ blueprint: 'spell', type: 'Power', spell: { system: 'psionic' } }, 'spell') === false,
    '_isTrueSpellEntry must return false for psionic Power entries');
  const origProxyFetch3 = ruleSearchHandler._fetchImpl;
  try {
    ruleSearchHandler._fetchImpl = async () => ({
      ok: true, status: 200,
      json: async () => ({
        results: [
          { title: 'Mass Lesser Vigor - Spell', url: 'https://dndtools.net/spells/spell-compendium--86/mass-lesser-vigor--4731/', score: 0.96, content: 'Mass Lesser Vigor Conjuration Level: Cleric 3 Fast healing 1 to multiple allies.' },
          { title: 'Vigor - Spell', url: 'https://dndtools.net/spells/spell-compendium--86/vigor--4730/', score: 0.90, content: 'Vigor Conjuration (Healing) Level: Cleric 3, Druid 3 Components: V, S Casting Time: 1 standard action Range: Touch Duration: 10 rounds + 1 round/level Subject gains fast healing 2.' }
        ]
      })
    });
    const vigRes = mkMockRes();
    await ruleSearchHandler({ method: 'POST', headers: { 'x-tavily-api-key': 'tvly-secret-test-key' }, body: { query: 'Vigor', category: 'Spell' } }, vigRes);
    check(vigRes.statusCode === 200 && vigRes.body?.results?.[0]?.url.endsWith('/vigor--4730/'),
      `Tavily must rank exact slug /vigor--4730/ above /mass-lesser-vigor--4731/, got ${JSON.stringify(vigRes.body?.results?.map(r => r.url))}`);
  } finally {
    ruleSearchHandler._fetchImpl = origProxyFetch3;
  }

  // Wave 2 P1 Regressions: DMG2 in splatbooks, resolveBookCode explicit source precedence, _isHomebrewRulePrompt & Tavily-only BYOK
  check(Array.isArray(ctx.RuleMaster.splatbooks) && ctx.RuleMaster.splatbooks.some(b => b && b.code === 'DMG2'),
    'RuleMaster.splatbooks must include DMG2 so Settings can toggle it');
  check(ctx.SrdCompendium.resolveBookCode({ source: "Player's Guide to Faerun p.135" }, 'srd_feats_epic.json') === 'FRCS'
    && ctx.SrdCompendium.resolveBookCode({ source: 'SRD 3.5e' }, 'srd_powers.json') === 'XPH',
    'SrdCompendium.resolveBookCode must prioritize explicit splatbook citations over CHUNK_BOOK_CODE while preserving SRD generic power chunk mapping');
  check(ctx.RuleMaster._isHomebrewRulePrompt('Protection from Positive Energy') === false
    && ctx.RuleMaster._isHomebrewRulePrompt('Ring of Protection from Evil') === false
    && ctx.RuleMaster._isHomebrewRulePrompt('Arcane Unlock: Use Knowledge Arcana check to unlock a magical lock') === true,
    '_isHomebrewRulePrompt must allow multi-word official D&D titles to search Tavily while preserving colon homebrew prompts');

  const origWave2LS = ctx.localStorage;
  const wave2Store = new Map();
  ctx.localStorage = {
    getItem: (k) => (wave2Store.has(k) ? wave2Store.get(k) : null),
    setItem: (k, v) => wave2Store.set(k, String(v)),
    removeItem: (k) => wave2Store.delete(k)
  };
  const prevCtxFetch = ctx.fetch;
  try {
    if (typeof ctx.RuleMaster.setTavilyApiKey === 'function') ctx.RuleMaster.setTavilyApiKey('tvly-wave2-test');
    ctx.fetch = async (url) => {
      if (String(url).includes('/api/rule-search')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            results: [{
              title: 'Wave2 Frost Bolt - Spell',
              url: 'https://dndtools.net/spells/frostburn--68/wave2-frost-bolt--999/',
              domain: 'dndtools.net',
              content: 'Wave2 Frost Bolt\nEvocation [Cold]\nLevel: Sorcerer 2, Wizard 2\nComponents: V, S\nCasting Time: 1 standard action\nRange: Close\nSaving Throw: None\nSpell Resistance: Yes\nYou hurl a shard of ice that deals 3d6 cold damage.'
            }],
            combinedText: 'Wave2 Frost Bolt\nEvocation [Cold]\nLevel: Sorcerer 2, Wizard 2\nComponents: V, S\nCasting Time: 1 standard action\nRange: Close\nSaving Throw: None\nSpell Resistance: Yes\nYou hurl a shard of ice that deals 3d6 cold damage.'
          })
        };
      }
      throw new Error('Unexpected fetch URL: ' + url);
    };
    const tavOnlyEntries = await ctx.RuleMaster.fetchSingleAiRuleObjects('Wave2 Frost Bolt', 'Spell', '', null);
    check(Array.isArray(tavOnlyEntries) && tavOnlyEntries.length === 1 && tavOnlyEntries[0].name === 'Wave2 Frost Bolt'
      && tavOnlyEntries[0].effects?.[0]?.dmgType === 'Cold' && tavOnlyEntries[0].spell?.classLevels?.length === 2,
      `Tavily-only BYOK must resolve complete spell deterministically without Gemini API key, got ${JSON.stringify(tavOnlyEntries)}`);
  } finally {
    ctx.fetch = prevCtxFetch;
    ctx.localStorage = origWave2LS;
  }

  // Wave 3 (P2) checks: srd_index bookCounts telemetry & UI.Calm.Modal diagnostics lifecycle
  {
    const srdIdxRaw = JSON.parse(fs.readFileSync(path.join(ROOT, 'database', 'srd_index.json'), 'utf8'));
    const bc = srdIdxRaw && srdIdxRaw.bookCounts;
    check(Boolean(bc && typeof bc === 'object'), 'srd_index.json must contain deterministic bookCounts map');
    if (bc && typeof bc === 'object') {
      const sum = Object.values(bc).reduce((acc, v) => acc + Number(v || 0), 0);
      check(sum === srdIdxRaw.totalEntries && sum === 3600,
        `srd_index.json bookCounts sum must match totalEntries (3600), got ${sum}`);
      check(Number(bc.PHB || 0) > 1000 && Number(bc.DMG || 0) > 0 && Number(bc.MM || 0) > 0 && Number(bc.XPH || 0) > 0 && Number(bc.UA || 0) > 0
        && Number(bc.MIC || 0) === 0 && Number(bc.DMG2 || 0) === 0 && Number(bc.SpC || 0) === 0 && Number(bc.ToB || 0) === 0 && Number(bc.RC || 0) === 0,
        `srd_index.json bookCounts must report OGL books only (PHB=${bc.PHB} DMG=${bc.DMG} MM=${bc.MM} XPH=${bc.XPH} UA=${bc.UA} MIC=${bc.MIC} DMG2=${bc.DMG2} RC=${bc.RC})`);
    }
    const compCounts = ctx.SrdCompendium.getBookCounts();
    check(compCounts && compCounts.PHB === bc?.PHB && compCounts.XPH === bc?.XPH && compCounts.UA === bc?.UA
      && ctx.SrdCompendium.getBookEntryCount('MIC') === 0 && ctx.SrdCompendium.getBookEntryCount('RC') === 0,
      `SrdCompendium.getBookCounts/getBookEntryCount must match srd_index bookCounts, got ${JSON.stringify(compCounts)}`);

    const prevWin = ctx.window;
    const prevUi = ctx.UI;
    const prevGetDiag = ctx.RuleMaster.getAiArchitectureDiagnostics;
    const prevVerify = ctx.verifySettingsGeminiApiKey;
    const modalEvents = [];
    let modalOpenFlag = false;
    try {
      ctx.window = ctx;
      ctx.verifySettingsGeminiApiKey = async () => true;
      ctx.RuleMaster.getAiArchitectureDiagnostics = async () => ({
        mode: 'auto',
        totalDiscovered: 4,
        isAiOptimized: true,
        dynamicEvaluator: 'test-probe',
        probeResults: [{ model: 'gemini-2.5-flash', ok: true, timedOut: false, latencyMs: 120, score: 100, status: 'OK' }],
        tasks: {
          quickSearch: { title: 'Quick Search', primary: 'gemini-2.5-flash-lite', fallback: 'gemini-2.5-flash', tertiary: 'gemini-2.5-pro' },
          ruleAudit: { title: 'Rule Audit', primary: 'gemini-2.5-flash', fallback: 'gemini-2.5-pro', tertiary: 'gemini-2.5-flash-lite' },
          importBatch: { title: 'Batch Import', primary: 'gemini-2.5-flash', fallback: 'gemini-2.5-pro', tertiary: 'gemini-2.5-flash-lite' }
        }
      });
      ctx.UI = {
        Calm: {
          Modal: {
            open: (opts) => { modalOpenFlag = true; modalEvents.push({ op: 'open', opts }); return null; },
            update: (id, patch) => { modalEvents.push({ op: 'update', id, patch }); return true; },
            close: (id) => { modalOpenFlag = false; modalEvents.push({ op: 'close', id }); return true; },
            isOpen: (id) => modalOpenFlag && id === 'rule-master-diag-modal'
          }
        }
      };
      await ctx.RuleMaster.showDiagnosticsModal('test-gemini-key');
      const openEvt = modalEvents.find(e => e.op === 'open');
      const updEvt = modalEvents.find(e => e.op === 'update');
      check(Boolean(openEvt && openEvt.opts?.id === 'rule-master-diag-modal' && openEvt.opts?.size === 'md'),
        `showDiagnosticsModal must open via UI.Calm.Modal with id=rule-master-diag-modal, size=md, got ${JSON.stringify(openEvt)}`);
      check(Boolean(updEvt && updEvt.id === 'rule-master-diag-modal' && updEvt.patch?.badge === '4 models' && String(updEvt.patch?.bodyHtml || '').includes('gemini-2.5-flash')),
        `showDiagnosticsModal must update UI.Calm.Modal with report & badge, got ${JSON.stringify(updEvt)}`);

      modalEvents.length = 0;
      ctx.RuleMaster.getAiArchitectureDiagnostics = async () => { throw new Error('Simulated diag failure'); };
      await ctx.RuleMaster.showDiagnosticsModal('test-gemini-key');
      const closeEvt = modalEvents.find(e => e.op === 'close');
      check(Boolean(closeEvt && closeEvt.id === 'rule-master-diag-modal'),
        `showDiagnosticsModal must close UI.Calm.Modal cleanly on error, got ${JSON.stringify(modalEvents)}`);
    } finally {
      ctx.window = prevWin;
      ctx.UI = prevUi;
      ctx.RuleMaster.getAiArchitectureDiagnostics = prevGetDiag;
      ctx.verifySettingsGeminiApiKey = prevVerify;
    }
  }

  // Wave 4 (Carbon Audit P0-1..4, P1-1..3, P2-1..2) checks
  {
    // P0-1: Dispel Magic vs comma-inverted "Dispel Magic, Greater" suffix must return Dispel Magic first (never Greater only)
    const origRSFetch = ruleSearchHandler._fetchImpl;
    try {
      ruleSearchHandler._fetchImpl = async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          results: [
            {
              title: 'Dispel Magic, Greater - Spell - D&D Tools',
              url: 'https://dndtools.net/spells/players-handbook-v35--6/dispel-magic-greater--2574/',
              score: 0.96,
              content: 'Dispel Magic, Greater Abjuration Level: Sorcerer/Wizard 6 Casting Time: 1 standard action Range: Medium Target: One spellcaster, creature, or object Duration: Instantaneous Saving Throw: None Spell Resistance: No This spell functions like dispel magic, except up to +20 caster level check.'
            },
            {
              title: 'Dispel Magic - Spell - D&D Tools',
              url: 'https://dndtools.net/spells/players-handbook-v35--6/dispel-magic--2573/',
              score: 0.90,
              content: 'Dispel Magic Abjuration Level: Sorcerer/Wizard 3 Casting Time: 1 standard action Range: Medium Target: One spellcaster, creature, or object Duration: Instantaneous Saving Throw: None Spell Resistance: No You can use dispel magic to end ongoing spells that have been cast on a creature or object.'
            }
          ]
        })
      });
      const dispelRes = mkMockRes();
      await ruleSearchHandler({
        method: 'POST',
        headers: { 'x-tavily-api-key': 'tvly-secret-test-key' },
        body: { query: 'Dispel Magic', category: 'Spell' }
      }, dispelRes);
      check(dispelRes.statusCode === 200
        && dispelRes.body?.results?.length === 1
        && dispelRes.body.results[0].url.includes('dispel-magic--2573')
        && !dispelRes.body.combinedText.includes('dispel-magic-greater'),
        `P0-1: Dispel Magic must outrank & drop unrequested Dispel Magic, Greater, got ${JSON.stringify(dispelRes.body?.results?.map(r => r.url))}`);
    } finally {
      ruleSearchHandler._fetchImpl = origRSFetch;
    }

    // P0-2: Gear deduplication (gearPool + inventory + bodySlots), consumable non-passive guard, casterLevel/spell.dc/spellPen + bodySlots hp.max
    const makeBaseHero = () => ({
      name: 'Carbon Audit Hero',
      level: 5,
      classes: 'Wizard 5',
      levelProgression: Array.from({ length: 5 }, (_, i) => ({ level: i + 1, class: 'Wizard', active: true, hpRoll: 4 })),
      hp: { max: 20, current: 20 },
      abilities: { str: 10, dex: 10, con: 10, int: 16, wis: 10, cha: 10 },
      bodySlots: {},
      gearPool: [],
      inventory: [],
      feats: [],
      buffs: [],
      skills: [],
      spellcasting: {
        preparedClass: 'Wizard',
        preparedSpells: [{ name: 'Fireball', level: 3, school: 'Evocation' }]
      }
    });
    const dedupHero = makeBaseHero();
    const sharedBadge = {
      name: 'Badge of Courage',
      slot: 'Slotless',
      category: 'Wondrous Item',
      equipped: true,
      isEquipped: true,
      effects: [
        { type: 'stat', targets: ['ac.dodge'], value: 1, btype: 'Dodge' },
        { type: 'stat', targets: ['initiative'], value: 2, btype: 'Untyped' }
      ]
    };
    dedupHero.gearPool.push({ ...sharedBadge, id: 1712345678 });
    dedupHero.inventory.push({ ...sharedBadge, id: 'inv-badge' });
    dedupHero.inventory.push({
      id: 'inv-potion',
      name: 'Potion of Shield of Faith',
      type: 'Potion',
      category: 'Consumable',
      equipped: true,
      effects: [{ type: 'stat', targets: ['ac.deflection'], value: 2, btype: 'Deflection' }]
    });
    const derivedDedup = ctx.RuleEngine.deriveSheet(dedupHero);
    check(derivedDedup.ac?.total === 11 && derivedDedup.combat?.initiative === 2,
      `P0-2a/b: gearPool+inventory duplicate & equipped consumable must not double-count AC/Init or leak potion AC (expected AC=11, Init=2), got AC=${derivedDedup.ac?.total}, Init=${derivedDedup.combat?.initiative}`);

    const clHero = makeBaseHero();
    clHero.bodySlots.feet = {
      name: 'Crown of Arcane Power',
      slot: 'Feet',
      effects: [
        { type: 'stat', targets: ['cl.all'], value: 1, btype: 'Untyped' },
        { type: 'stat', targets: ['dc.all'], value: 2, btype: 'Untyped' },
        { type: 'stat', targets: ['caster.spellPenetration'], value: 3, btype: 'Untyped' },
        { type: 'stat', targets: ['hp.max'], value: 7, btype: 'Untyped' }
      ]
    };
    const derivedCl = ctx.RuleEngine.deriveSheet(clHero);
    const derivedBase = ctx.RuleEngine.deriveSheet(makeBaseHero());
    check(derivedCl.spells?.casterStatsView?.prepared?.cl === 6
      && derivedCl.spells?.casterStatsView?.prepared?.baseSaveDc === 15
      && derivedCl.spells?.casterStatsView?.spellResistancePenetrationBonus === 3
      && derivedCl.hp?.max === (derivedBase.hp?.max || 0) + 7,
      `P0-2c: bodySlots extraModifiers cl.all/dc.all/spellPen/hp.max must take effect, got CL=${derivedCl.spells?.casterStatsView?.prepared?.cl}, DC=${derivedCl.spells?.casterStatsView?.prepared?.baseSaveDc}, SP=${derivedCl.spells?.casterStatsView?.spellResistancePenetrationBonus}, HP=${derivedCl.hp?.max} vs base=${derivedBase.hp?.max}`);

    // P0-3: scribeRuleText handles 1 hr./level, 10 rounds + 1 round/level, 24 hours, and Wondrous Price/Body Slot headers
    const mageArmorScribe = ctx.RuleEngine.scribeRuleText(
      'Mage Armor\nConjuration (Creation) [Force]\nLevel: Sorcerer/Wizard 1\nComponents: V, S, F\nCasting Time: 1 standard action\nRange: Touch\nTarget: Creature touched\nDuration: 1 hr./level (D)\nSaving Throw: Will negates (harmless)\nSpell Resistance: No\nAn invisible but tangible field of force surrounds the subject of a mage armor spell, providing a +4 armor bonus to AC.',
      { blueprint: 'spell', name: 'Mage Armor' }
    );
    check(mageArmorScribe?.coverage === 'full' && mageArmorScribe?.entry?.lifecycle?.duration === 'hour' && /1 hr\.\/level/i.test(mageArmorScribe?.entry?.lifecycle?.durationText || ''),
      `P0-3: Mage Armor (1 hr./level) must scribe with coverage="full" and duration="hour", got coverage=${mageArmorScribe?.coverage}, dur=${mageArmorScribe?.entry?.lifecycle?.durationText}`);

    const vigorScribe = ctx.RuleEngine.scribeRuleText(
      'Vigor\nConjuration (Healing)\nLevel: Cleric 3, Druid 3\nComponents: V, S\nCasting Time: 1 standard action\nRange: Touch\nTarget: Living creature touched\nDuration: 10 rounds + 1 round/level (max 25 rounds)\nSaving Throw: Will half (harmless)\nSpell Resistance: Yes (harmless)\nThe subject gains fast healing 2.',
      { blueprint: 'spell', name: 'Vigor' }
    );
    check(vigorScribe?.coverage === 'full' && vigorScribe?.entry?.lifecycle?.duration === 'round',
      `P0-3: Vigor (10 rounds + 1 round/level) must scribe with coverage="full", got coverage=${vigorScribe?.coverage}, unparsed=${JSON.stringify(vigorScribe?.mechanicalUnparsedClauses)}`);

    const endureScribe = ctx.RuleEngine.scribeRuleText(
      'Endure Elements\nAbjuration\nLevel: Cleric 1, Druid 1\nComponents: V, S\nCasting Time: 1 standard action\nRange: Touch\nTarget: Creature touched\nDuration: 24 hours\nSaving Throw: Will negates (harmless)\nSpell Resistance: Yes (harmless)\nGrants cold resistance 5.',
      { blueprint: 'spell', name: 'Endure Elements' }
    );
    check(endureScribe?.coverage === 'full' && endureScribe?.entry?.lifecycle?.duration === 'hour' && /24 hours/i.test(endureScribe?.entry?.lifecycle?.durationText || ''),
      `P0-3: Endure Elements (24 hours) must preserve durationText and coverage="full", got ${JSON.stringify(endureScribe?.entry?.lifecycle)}`);

    const sandalsScribe = ctx.RuleEngine.scribeRuleText(
      'Sandals of the Vagabond\nPrice: 4,000 gp\nBody Slot: Feet\nCaster Level: 3rd\nWeight: 1 lb.\nThese worn leather sandals grant the wearer a +2 luck bonus on Initiative checks.',
      { blueprint: 'wondrous', name: 'Sandals of the Vagabond' }
    );
    check(sandalsScribe?.entry?.item?.slot === 'Feet' && sandalsScribe?.entry?.item?.price === 4000 && sandalsScribe?.entry?.item?.casterLevel === 3 && sandalsScribe?.entry?.weightLb === 1,
      `P0-3: Wondrous statblock headers (Price/Body Slot/CL/Weight) must populate entry.item, got ${JSON.stringify(sandalsScribe?.entry?.item)}`);

    // P0-4: RuleMaster.equipItem writes canonical item.item.slot, item.item.price, and item.text
    const collarChar = makeBaseHero();
    const prevChar = ctx.character;
    const prevChars = ctx.characters;
    const prevIdx = ctx.activeCharIndex;
    const prevSave = ctx.saveStateToStorage;
    const prevRender = ctx.renderAll;
    try {
      ctx.character = collarChar;
      ctx.characters = [collarChar];
      ctx.activeCharIndex = 0;
      ctx.saveStateToStorage = () => {};
      ctx.renderAll = () => {};
      ctx.RuleMaster.equipItem({
        schemaVersion: 3,
        id: 'mi-collar-umbral',
        blueprint: 'wondrous',
        name: 'Collar of Umbral Metamorphosis',
        type: 'MagicItem',
        item: { subtype: 'wondrous', slot: 'Throat', price: 10800, casterLevel: 7, consumable: false },
        effects: [],
        text: 'Grants darkvision 60 ft. and +10 ft. speed.'
      });
      const pooledCollar = collarChar.gearPool && collarChar.gearPool[0];
      check(Boolean(pooledCollar && pooledCollar.slot === 'Throat' && pooledCollar.cost === 10800 && pooledCollar.casterLevel === 7 && pooledCollar.desc.includes('darkvision')),
        `P0-4: RuleMaster.equipItem must preserve V3 item.item.slot/price/CL/text, got ${JSON.stringify(pooledCollar)}`);
    } finally {
      ctx.character = prevChar;
      ctx.characters = prevChars;
      ctx.activeCharIndex = prevIdx;
      ctx.saveStateToStorage = prevSave;
      ctx.renderAll = prevRender;
    }

    // P1-1: buildTargetedAiPrompt category aliases & P1-3 Tavily-only fetchDomainViaAi
    ['Buff', 'Prestige Class', 'Cleric Domain', 'Class Feature', 'Rod', 'Staff', 'Animal Companion', 'Spell / Feat / Item'].forEach((aliasCat) => {
      const promptTxt = ctx.RuleMaster.buildTargetedAiPrompt('Test Entry', aliasCat);
      check(typeof promptTxt === 'string' && promptTxt.includes('OUTPUT JSON SCHEMA'),
        `P1-1: buildTargetedAiPrompt must support category alias "${aliasCat}"`);
    });

    // P2-1: perVar dice mode with b.per & b.amount
    const perVarEv = ctx.RuleEngine.evaluateV3Entry({
      schemaVersion: 3,
      id: 'spl-pervar-step-test',
      blueprint: 'spell',
      name: 'Psionic Step Test',
      type: 'Power',
      effects: [{ type: 'roll', kind: 'Damage', scaling: 'perVar', varKey: 'augmentPP', varLabel: 'PP', count: 2, die: 'd6', per: 2, amount: 1, dmgType: 'Cold' }]
    }, { cl: 5, level: 5, augmentPP: 4 });
    check(perVarEv?.damageParts?.[0]?.dice === '4d6',
      `P2-1: perVar dice scaling (base 2d6 +1d6 per 2 PP at augmentPP=4) must resolve to "4d6", got ${perVarEv?.damageParts?.[0]?.dice}`);

    // Holdout-discovered Tavily/Scribe regressions:
    // 1) "<Name> Domain Spells:" must stay intact in formatRuleContent & never leak domain spell damage into Granted Power
    const stormRs = mkMockRes();
    const origRS2 = ruleSearchHandler._fetchImpl;
    try {
      ruleSearchHandler._fetchImpl = async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          results: [{
            title: 'Storm Domain - Domain - D&D Tools',
            url: 'https://dndtools.net/domains/spell-compendium--86/storm--80/',
            score: 0.95,
            content: 'Storm Domain Granted Power: You gain electricity resistance 5. Storm Domain Spells: 1 Entropic Shield: Deflects attacks. 2 Gust of Wind: Wind blows. 3 Call Lightning: Calls down 3d6 lightning bolts. 4 Sleet Storm: Rain sleet. 5 Ice Storm: Hail deals 5d6 damage. 6 Call Lightning Storm: Calls 5d6 bolts. 7 Control Weather: Changes weather. 8 Whirlwind: Cyclone. 9 Storm of Vengeance: Acid storm.'
          }]
        })
      });
      await ruleSearchHandler({
        method: 'POST',
        headers: { 'x-tavily-api-key': 'tvly-secret-test-key' },
        body: { query: 'Storm Domain', category: 'Domain' }
      }, stormRs);
      const stormScribe = ctx.RuleEngine.scribeRuleText(stormRs.body?.combinedText || '', { blueprint: 'domain', name: 'Storm Domain' });
      check(stormScribe?.coverage === 'full'
        && stormScribe?.entry?.grants?.spellLadder?.length === 9
        && !stormScribe?.entry?.effects?.some(b => b.type === 'roll'),
        `Holdout-1: Storm Domain must strip Domain Spells ladder without leaking 5d6 Ice Storm into domain effects, got cov=${stormScribe?.coverage}, effects=${JSON.stringify(stormScribe?.entry?.effects)}`);
    } finally {
      ruleSearchHandler._fetchImpl = origRS2;
    }

    // 2) Initiation Action: / Discipline: stripped cleanly on Maneuver Tavily scrapes
    const mnvScribe = ctx.RuleEngine.scribeRuleText(
      'Steel Wind, Greater\nDiscipline: Iron Heart\nLevel: Warblade 5\nInitiation Action: 1 standard action\nRange: Melee attack\nTarget: Two creatures\nDuration: Instantaneous\nYou make two melee strikes, each dealing an extra 4d6 slashing damage.',
      { blueprint: 'spell', name: 'Steel Wind, Greater' }
    );
    check(mnvScribe?.coverage === 'full' && mnvScribe?.entry?.delivery?.action === 'Standard' && mnvScribe?.entry?.effects?.[0]?.count === 4,
      `Holdout-2: Maneuver Initiation Action must scribe with coverage="full", got cov=${mnvScribe?.coverage}, unparsed=${JSON.stringify(mnvScribe?.mechanicalUnparsedClauses)}`);

    // 3) Item header Weight: 2 lb. must preserve trailing benefit sentence on same line
    const itemTrailScribe = ctx.RuleEngine.scribeRuleText(
      'Mantle of the Fiery Spirit\nPrice: 20,000 gp\nBody Slot: Shoulders\nCaster Level: 11th\nWeight: 2 lb. Grants resistance to fire 10 and a +2 resistance bonus on Fortitude saves.',
      { blueprint: 'wondrous', name: 'Mantle of the Fiery Spirit' }
    );
    check(itemTrailScribe?.coverage === 'full'
      && itemTrailScribe?.entry?.item?.slot === 'Shoulders'
      && itemTrailScribe?.entry?.item?.price === 20000
      && itemTrailScribe?.entry?.effects?.some(b => b.type === 'defense' && Number(b.value) === 10),
      `Holdout-3: Weight: 2 lb. trailing prose must be preserved & parsed, got cov=${itemTrailScribe?.coverage}, effects=${JSON.stringify(itemTrailScribe?.entry?.effects)}`);

    // Holdout-4: sanitizeV3Entry preserves resistance when mode="resist"/defKind="resistance" (never misclassifying as Immunity)
    const resistSanitized = ctx.RuleEngine.sanitizeV3Entry({
      schemaVersion: 3, id: 'spl-fire-res-san', blueprint: 'spell', name: 'Fire Ward', type: 'Spell',
      effects: [{ type: 'defense', defKind: 'resistance', mode: 'resist', what: 'Fire', value: 10 }]
    });
    check(resistSanitized?.effects?.[0]?.mode === 'Energy Resistance',
      `Holdout-4: sanitizeV3Entry must map defKind="resistance"/mode="resist" to "Energy Resistance", got ${resistSanitized?.effects?.[0]?.mode}`);

    // Free-Text & Homebrew Hardening Regressions (Gap #1, #2, #3):
    // 1) _isHomebrewRulePrompt detects 5-9 word colon-less homebrew rules while leaving official titles & Category: Title untouched
    const hbTrue = [
      'Frost Blade grants +2 cold damage on hit',
      'Iron Skin gives +3 natural armor and DR 2/-',
      'Shadow Step allows teleporting 30 ft as swift action',
      'Blood Pact heals 2d6 hp as a swift action',
      'Arcane Unlock: Use Knowladge Arcana check to unlock a magical lock'
    ];
    hbTrue.forEach((q) => check(ctx.RuleMaster._isHomebrewRulePrompt(q) === true,
      `FreeText Gap#3: _isHomebrewRulePrompt("${q}") must return true`));
    const hbFalse = [
      'Protection from Positive Energy',
      'Ring of Protection from Evil',
      'Belt of Giant Strength +4',
      'Glacial Globe of Invulnerability',
      'Mantle of the Fiery Spirit',
      'Spell: Protection from Positive Energy',
      'Wondrous Item: Belt of Giant Strength +4'
    ];
    hbFalse.forEach((q) => check(ctx.RuleMaster._isHomebrewRulePrompt(q) === false,
      `FreeText Gap#3: _isHomebrewRulePrompt("${q}") must return false (official title / prefix)`));

    // 2) buildTargetedAiPrompt injects CUSTOM / FREE-TEXT INPUT RULE across all blueprint categories for custom inputs, never for official names
    const hbSample = 'Crimson Mantle grants +2 profane bonus to AC and resistance to fire 10';
    const longProseSample = 'The wielder channels shadow flame into the blade, gaining +1d6 cold damage and +2 insight bonus to initiative while standing in dim light or darkness.';
    ['Spell', 'Feat', 'Magic Item', 'Weapon', 'Armor', 'Item Modifier', 'Condition', 'Class', 'Race', 'Deity', 'Domain', 'Monster'].forEach((catName) => {
      const pMed = ctx.RuleMaster.buildTargetedAiPrompt(hbSample, catName);
      const pLong = ctx.RuleMaster.buildTargetedAiPrompt(longProseSample, catName);
      const pOff = ctx.RuleMaster.buildTargetedAiPrompt('Protection from Positive Energy', catName);
      check(/CUSTOM \/ FREE-TEXT INPUT RULE/i.test(pMed) && /NEVER rename or substitute/i.test(pMed),
        `FreeText Gap#1: buildTargetedAiPrompt("${catName}") must guard medium colon-less homebrew`);
      check(/CUSTOM \/ FREE-TEXT INPUT RULE/i.test(pLong),
        `FreeText Gap#1: buildTargetedAiPrompt("${catName}") must guard >100-char free-text prose`);
      check(!/CUSTOM \/ FREE-TEXT INPUT RULE/i.test(pOff),
        `FreeText Gap#1: buildTargetedAiPrompt("${catName}") must NOT inject custom guard on short official name`);
    });

    // 3) _inferFreeTextBlueprint covers all 12 blueprints accurately without collapsing Monster/Class/Weapon/Armor/Deity/Buff/ItemMod to feat
    const bpSamples = [
      ['Storm Domain\nGranted Power: Electricity resistance 5.\nDomain Spells:\n1 Obscuring Mist.', 'domain'],
      ['Shadow Drake\nChallenge Rating: 5\nHit Dice: 6d12+18\nArmor Class: 19', 'monster'],
      ['Voidblade\nHit Die: d8\nBase Attack Bonus: Full\nClass Skills: Concentration, Tumble', 'class'],
      ['Vaelor, Lord of Ash\nAlignment: Neutral\nFavored Weapon: Greatsword\nPortfolio: Forge, Ash\nCleric Domains: Fire, Destruction', 'deity'],
      ['Dusk Elf\nRacial Traits\n+2 Dexterity, -2 Constitution\nBase land speed is 30 feet.\nLevel Adjustment: +0', 'race'],
      ['Mithral Breastplate\nArmor Bonus: +5\nMax Dex: +5\nArmor Check Penalty: -1', 'armor'],
      ['Elven Thinblade\nWeapon Category: Exotic One-Handed Melee\nDamage (M): 1d8\nCritical: 18-20/x2', 'weapon'],
      ['Lesser Crystal of Energy Assault\nAugment Crystal\nWeapon Special Ability: Deals +1d6 fire damage.', 'item_mod'],
      ['Arcane Spark\nEvocation [Fire]\nLevel: Sor/Wiz 2\nCasting Time: 1 standard action\nDeals 3d6 fire damage.', 'spell'],
      ['Boots of Striding\nAura: Faint transmutation\nCaster Level: 5th\nBody Slot: Feet\nPrice: 5,500 gp', 'wondrous'],
      ['Condition: Exhausted\nApplies -6 Strength and -6 Dexterity penalty.', 'buff'],
      ['Iron Will\nBenefit: You get a +2 bonus on all Will saving throws.', 'feat']
    ];
    bpSamples.forEach(([txt, expectedBp]) => {
      const got = ctx.RuleMaster._inferFreeTextBlueprint(txt);
      check(got?.blueprint === expectedBp,
        `FreeText Gap#2: _inferFreeTextBlueprint must classify "${txt.split('\n')[0]}" as "${expectedBp}", got "${got?.blueprint}"`);
    });

    // 4) Bugs A-D regressions: parseStructuredAbilityStatBlock guard, ItemAssembler dice/homebrew skip, Deity weapon string, & Layer 2 Shield aliases
    check(ctx.RuleMaster.parseStructuredAbilityStatBlock('Glacial Burst\nEvocation [Cold]\nLevel: Sor/Wiz 3\nCasting Time: 1 standard action\nRange: 100 ft.\nDeals 5d6 cold damage.') === null
      && ctx.RuleMaster.parseStructuredAbilityStatBlock('Glacier Wyrmling\nChallenge Rating: 4\nHit Dice: 5d12+10\nArmor Class: 18\nSpace/Reach: 5 ft./5 ft.') === null
      && ctx.RuleMaster.parseStructuredAbilityStatBlock('Cinderborn: Medium (+2 Con), 30 ft. speed, +1 Will save.', '', 'Race') === null,
      'FreeText BugA: parseStructuredAbilityStatBlock must not hijack pasted Spell/Monster/Race statblocks');
    check(ctx.RuleMaster.resolveLocalZeroTokenQuery('Stormfang Spear deals +1d6 lightning damage on critical', 'Weapon').length === 0,
      'FreeText BugB: resolveLocalZeroTokenQuery must skip ItemAssembler on homebrew weapon prompt containing +1d6');
    const normDeity = ctx.RuleMaster.normalizeEntry({
      schemaVersion: 3, id: 'deity-test-k', blueprint: 'deity', name: 'Kaelith', type: 'Deity',
      favoredWeapon: 'Quarterstaff', weapon: 'Quarterstaff', domains: ['Travel']
    });
    check(normDeity.favoredWeapon === 'Quarterstaff' && normDeity.grants?.favoredWeapon === 'Quarterstaff' && normDeity.weapon === undefined,
      `FreeText BugC: normalizeEntry must keep deity favoredWeapon string out of object field "weapon", got weapon=${JSON.stringify(normDeity.weapon)}`);
    const rescued = ctx.RuleEngine.sanitizeV3Entry({
      schemaVersion: 3, id: 'spl-rescue-test', blueprint: 'spell', name: 'Rescue Test', type: 'Spell', material: null,
      lifecycle: { usage: { mode: 'encounter' }, duration: 'inst' },
      effects: [
        { type: 'stat', targets: ['ac.deflect', 'spell.penetration', 'ability.con'], value: 2, bonusType: 'deflection' },
        { type: 'roll', kind: 'Heal', count: 2, die: 'd6', dmgType: 'Positive' }
      ]
    });
    check(rescued.material === undefined
      && rescued.lifecycle?.usage?.mode === 'perEncounter'
      && rescued.effects?.[0]?.btype === 'Deflection'
      && deepEqual(rescued.effects?.[0]?.targets, ['ac.deflection', 'caster.spellPenetration', 'con'])
      && rescued.effects?.[1]?.kind === 'Healing',
      `FreeText BugD: sanitizeV3Entry must rescue ac.deflect/spell.penetration/ability.con/Heal/bonusType/encounter/null-material`);

    // 5) Paket B Regressions: Full chassis schema, clean Gemini model allowlist, 5-domain api/rule-search, Tavily category/system guard, OGL Few-Shot, Multi-Provider BYOK & Scribe subsystem tagging
    const schemaProps = ctx.RuleMaster.V3_ENTRIES_JSON_SCHEMA?.properties?.entries?.items?.properties || {};
    ['spell', 'progression', 'grants', 'item', 'weapon', 'armor', 'itemModifier', 'race', 'monster'].forEach((k) => {
      check(Boolean(schemaProps[k]), `PaketB: V3_ENTRIES_JSON_SCHEMA must expose blueprint chassis key "${k}"`);
    });
    ['lyria-3-pro', 'nano-banana-3', 'gemini-transcribe-1', 'gemini-robotics-er-2-preview', 'antigravity-preview-latest', 'deep-research-pro-preview'].forEach((badM) => {
      check(ctx.RuleMaster._isDeprecatedGeminiModel(badM) === true, `PaketB: _isDeprecatedGeminiModel must reject "${badM}"`);
    });
    ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.5-flash-lite'].forEach((goodM) => {
      check(ctx.RuleMaster._isDeprecatedGeminiModel(goodM) === false, `PaketB: _isDeprecatedGeminiModel must allow "${goodM}"`);
    });
    check(['d20srd.org', 'dndtools.net', 'srd.dndtools.org', 'dnd.arkalseif.info', 'imarvintpa.com'].every(d => ruleSearchHandler.DEFAULT_INCLUDE_DOMAINS.includes(d))
      && ruleSearchHandler.isIndexOrListUrl('https://dnd.arkalseif.info/feats/complete-warrior--6/') === true
      && ruleSearchHandler.buildSearchQuery('Shivering Touch', 'Spell') === 'D&D 3.5e spell "Shivering Touch" "Level"'
      && ruleSearchHandler.buildSearchQuery('Caduceus Bracers', 'Magic Item') === 'D&D 3.5e "Caduceus Bracers"'
      && ruleSearchHandler.buildSearchQuery('Commander', 'Item Modifier') === 'D&D 3.5e "Commander" weapon OR armor property',
      'PaketB: api/rule-search must include 5 clean domains, filter 2-segment arkalseif book URLs, and normalize Magic Item / Item Modifier queries');
    check(ctx.RuleMaster._tavilyResultMatchesQuery({ results: [{ title: 'Clarion Commander - Feat', url: 'https://dndtools.net/feats/tome-of-battle--88/clarion-commander--362/', content: 'Tactical feat' }] }, 'Commander', 'Item Modifier') === false
      && ctx.RuleMaster._tavilyResultMatchesQuery({ results: [{ title: 'Twilight-Touched - Pathfinder', url: 'https://www.d20pfsrd.com/feats/twilight-touched', content: 'Pathfinder RPG' }] }, 'Duergar Invisibility', 'Feat') === false,
      'PaketB: _tavilyResultMatchesQuery must reject mismatched dndtools sections, single-token partial modifiers, and Pathfinder/5e hits');
    ['Class', 'Domain', 'Spell', 'Magic Item', 'Maneuver', 'Monster'].forEach((catLabel) => {
      const ex = ctx.RuleMaster.selectFewShotV3Examples('test ' + catLabel, catLabel, 1);
      check(Array.isArray(ex) && ex.length === 1 && ex[0].schemaVersion === 3, `PaketB: selectFewShotV3Examples must return OGL V3 sample for "${catLabel}"`);
    });
    const manScribe = ctx.RuleEngine.scribeRuleText('Punishing Stance\nIron Heart (Stance)\nLevel: Warblade 1\nInitiation Action: 1 swift action\nDeals +1d6 damage with melee attacks and imposes -2 penalty to AC.', { blueprint: 'spell', categoryHint: 'Maneuver' });
    const psiScribe = ctx.RuleEngine.scribeRuleText('Dimensional Pocket\nPsychoportation\nLevel: Psion 1\nGrants +2 deflection bonus to AC.', { blueprint: 'spell', categoryHint: 'Power' });
    const melScribe = ctx.RuleEngine.scribeRuleText('Lucky Dice\nChakra: Hands\nGrants +1 luck bonus on attack rolls.', { blueprint: 'spell', categoryHint: 'Soulmeld' });
    check(manScribe?.entry?.spell?.system === 'maneuver'
      && psiScribe?.entry?.spell?.system === 'psionic'
      && melScribe?.entry?.spell?.system === 'soulmeld',
      `PaketB: scribeRuleText must stamp spell.system from categoryHint, got ${manScribe?.entry?.spell?.system}/${psiScribe?.entry?.spell?.system}/${melScribe?.entry?.spell?.system}`);

    // Mocked Multi-Provider BYOK check (Claude, OpenRouter, Groq, Cerebras) with 0 live network calls
    const prevProvider = ctx.RuleMaster.getAiProvider();
    const prevFetchMulti = ctx.fetch;
    try {
      const sentCalls = [];
      ctx.fetch = async (url, opts) => {
        const hdrs = opts?.headers || {};
        const body = opts?.body ? JSON.parse(opts.body) : {};
        sentCalls.push({ url: String(url), hdrs, body });
        const sampleOut = JSON.stringify({ entries: [{ schemaVersion: 3, id: 'feat-mock-multi', blueprint: 'feat', name: 'Mock Multi', type: 'Feat', effects: [{ type: 'stat', targets: ['initiative'], mode: 'flat', value: 2, btype: 'Untyped' }] }] });
        if (String(url).includes('anthropic.com')) {
          return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: sampleOut }] }) };
        }
        return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: sampleOut } }] }) };
      };
      ctx.RuleMaster.resolveLocalZeroTokenQuery = () => [];
      ctx.RuleMaster.resolveLocalZeroTokenQueryAsync = async () => [];
      const claudeRes = await ctx.RuleMaster.fetchSingleAiRuleObjects('Mock Multi', 'Feat', 'sk-ant-test-123');
      const orRes = await ctx.RuleMaster.fetchSingleAiRuleObjects('Mock Multi', 'Feat', 'sk-or-v1-test-123');
      const groqRes = await ctx.RuleMaster.fetchSingleAiRuleObjects('Mock Multi', 'Feat', 'gsk_test_123');
      const cerRes = await ctx.RuleMaster.fetchSingleAiRuleObjects('Mock Multi', 'Feat', 'csk-test-123');
      check(claudeRes?.[0]?.name === 'Mock Multi'
        && orRes?.[0]?.name === 'Mock Multi'
        && groqRes?.[0]?.name === 'Mock Multi'
        && cerRes?.[0]?.name === 'Mock Multi'
        && sentCalls.some(c => c.url.includes('api.anthropic.com') && c.hdrs['x-api-key'] === 'sk-ant-test-123')
        && sentCalls.some(c => c.url.includes('openrouter.ai') && c.hdrs.Authorization === 'Bearer sk-or-v1-test-123')
        && sentCalls.some(c => c.url.includes('api.groq.com') && c.hdrs.Authorization === 'Bearer gsk_test-123'.replace('test-', 'test_'))
        && sentCalls.some(c => c.url.includes('api.cerebras.ai') && c.hdrs.Authorization === 'Bearer csk-test-123'),
        'PaketB: Multi-Provider BYOK must route Claude, OpenRouter, Groq, and Cerebras with proper headers and parse V3 entries');
    } finally {
      ctx.fetch = prevFetchMulti;
      ctx.RuleMaster.setAiProvider(prevProvider);
    }

    // 6) Step 3 Regressions: Positive URL allowlist, Markdown heading slicer, blueprint micro-schema/micro-prompt, and non-Gemini callAiText/askAssistantChat/fetchDomainViaAi
    check(ruleSearchHandler.isAllowedDetailUrl('https://dndtools.net/spells/players-handbook-v35--6/fireball--2641/', 'Spell') === true
      && ruleSearchHandler.isAllowedDetailUrl('https://dndtools.net/domains/spell-compendium--86/drow--28/', 'Domain') === true
      && ruleSearchHandler.isAllowedDetailUrl('https://d20srd.org/srd/spells/fireball.htm', 'Spell') === true
      && ruleSearchHandler.isAllowedDetailUrl('https://dndtools.net/races/underdark--34/drow--19/', 'Domain') === false
      && ruleSearchHandler.isAllowedDetailUrl('https://dndtools.net/spells/descriptors/acid/', 'Spell') === false
      && ruleSearchHandler.isAllowedDetailUrl('https://dndtools.net/spells/spells-level-7/', 'Spell') === false
      && ruleSearchHandler.isAllowedDetailUrl('https://srd.dndtools.org/srd/magic/maneuvers/maneuvers.html', 'Maneuver') === false
      && ruleSearchHandler.isAllowedDetailUrl('https://dandwiki.com/wiki/Fireball', 'Spell') === false,
      'Step3: api/rule-search isAllowedDetailUrl must allow valid category detail URLs and block wrong-category/list/descriptor URLs');

    const filler = 'Unrelated text block padding '.repeat(350);
    const bigMarkdown = [
      '# Class Directory',
      filler,
      '## Knight',
      '![Knight Icon](https://example.com/knight.png)',
      'The knight fights with [honor](https://dndtools.net/foo) and heavy armor.',
      '| Level | BAB | Fort | Ref | Will | Special |',
      '| --- | --- | --- | --- | --- | --- |',
      '| 1st | +1 | +0 | +0 | +2 | Fighting Challenge +1 |',
      '### Class Features',
      'Knight\'s Code: Never strike a flat-footed foe.',
      '## Marshal',
      'Marshal leads allies with auras.'
    ].join('\n');
    const slicedKnight = ruleSearchHandler.sliceMarkdownSection(bigMarkdown, 'Knight', 4500);
    check(bigMarkdown.length > 8000
      && slicedKnight.length <= 4500
      && slicedKnight.startsWith('## Knight')
      && slicedKnight.includes('| 1st | +1 |')
      && slicedKnight.includes('### Class Features')
      && !slicedKnight.includes('## Marshal')
      && !slicedKnight.includes('![Knight Icon]')
      && !slicedKnight.includes('](https://dndtools.net/foo)'),
      `Step3: sliceMarkdownSection must extract matched section + subheadings + table and stop before next sibling (len=${slicedKnight.length})`);

    const spellSchemaProps = ctx.RuleMaster.getSchemaForBlueprint('spell')?.properties?.entries?.items?.properties || {};
    const classSchemaProps = ctx.RuleMaster.getSchemaForBlueprint('class')?.properties?.entries?.items?.properties || {};
    const fullSysLen = ctx.RuleMaster.getV3SystemInstruction().length;
    const microSpellSys = ctx.RuleMaster.getSystemInstructionForBlueprint('spell');
    check(Boolean(spellSchemaProps.spell && spellSchemaProps.delivery && spellSchemaProps.lifecycle)
      && !spellSchemaProps.monster && !spellSchemaProps.progression && !spellSchemaProps.grants
      && Boolean(classSchemaProps.progression) && !classSchemaProps.spell && !classSchemaProps.monster
      && microSpellSys.length < fullSysLen * 0.55,
      `Step3: getSchemaForBlueprint/getSystemInstructionForBlueprint must prune unrelated schemas & compress prompt (${microSpellSys.length} vs ${fullSysLen})`);

    const raceWithEmptyText = ctx.RuleMaster._enforceCategoryChassis({
      schemaVersion: 3, id: 'race-empty-text', blueprint: 'race', type: 'Race', name: 'Aasimar', size: 'Medium', effects: []
    }, 'Race');
    check(typeof raceWithEmptyText.text === 'string' && raceWithEmptyText.text.trim().length > 0,
      'Step3: _enforceCategoryChassis must backfill non-empty text for race entries when omitted');

    // Micro-prompt & micro-schema routing + non-Gemini callAiText/askAssistantChat/fetchDomainViaAi
    const prevProv3 = ctx.RuleMaster.getAiProvider();
    const prevFetch3 = ctx.fetch;
    const prevLS3 = ctx.localStorage;
    const step3Store = new Map();
    ctx.localStorage = {
      getItem: (k) => (step3Store.has(k) ? step3Store.get(k) : null),
      setItem: (k, v) => { step3Store.set(k, String(v)); },
      removeItem: (k) => { step3Store.delete(k); }
    };
    try {
      ctx.RuleMaster.setApiKey('AIzaSavedGeminiNeverLeak');
      ctx.RuleMaster.setAiProvider('groq');
      check(ctx.RuleMaster.getProviderApiKey('groq') === ''
        && ctx.RuleMaster.detectProviderFromKey('AIzaSavedGeminiNeverLeak') === 'gemini',
        'Carbon P0-1: getProviderApiKey must NEVER leak Gemini key to external providers, and detectProviderFromKey must detect AIza* as gemini');

      const emptyExtRes = await ctx.RuleMaster._postExternalProviderRequest('claude', 'sk-ant-test', { messages: [{ role: 'model', text: 'only assistant' }] });
      check(emptyExtRes.ok === false && emptyExtRes.status === 400,
        'Carbon P0-2: Anthropic request with no valid user turn after stripping leading assistant turns must fail gracefully without fetch');

      const capturedBodies = [];
      ctx.fetch = async (url, opts) => {
        const parsedBody = opts?.body ? JSON.parse(opts.body) : {};
        capturedBodies.push({ url: String(url), body: parsedBody });
        if (String(url).includes('generativelanguage.googleapis.com')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              candidates: [{ content: { parts: [{ text: JSON.stringify({ entries: [{ schemaVersion: 3, id: 'spl-g', blueprint: 'spell', name: 'Test Spell', type: 'Spell', effects: [] }] }) }] } }]
            })
          };
        }
        if (String(url).includes('api.anthropic.com')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ content: [{ type: 'text', text: 'Claude turn reply' }] })
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            choices: [{
              message: {
                content: parsedBody?.response_format
                  ? JSON.stringify({ entries: [{ schemaVersion: 3, id: 'dom-test', blueprint: 'domain', name: 'Sun Domain', type: 'Domain', grants: { grantedPower: { name: 'Greater Turning', text: 'Once per day destroy undead.', usage: { mode: 'perDay', usesFormula: '1' } }, spellLadder: [{ level: 1, spell: 'Endure Elements' }] }, effects: [] }] })
                  : 'Groq plain answer ok'
              }
            }]
          })
        };
      };
      ctx.RuleMaster.setAiProvider('groq');
      ctx.RuleMaster.setProviderConfig('groq', { apiKey: 'gsk_step3_test' });
      await ctx.RuleMaster._callV3AiProvider({ provider: 'groq', apiKey: 'gsk_step3_test', promptText: 'Craft Spell', blueprint: 'spell' });
      await ctx.RuleMaster._callV3AiProvider({ provider: 'gemini', model: 'gemini-3.5-flash-lite', apiKey: 'AIzaTestStep3', promptText: 'Craft Spell', blueprint: 'spell' });
      const groqCall = capturedBodies.find(c => c.url.includes('api.groq.com'));
      const gemCall = capturedBodies.find(c => c.url.includes('generativelanguage.googleapis.com'));
      const domRes = await ctx.RuleMaster.fetchDomainViaAi('Sun Step3 Test Domain');
      const textRes = await ctx.RuleMaster.callAiText('Explain grapple in 3.5e.');
      const chatRes = await ctx.RuleMaster.askAssistantChat({ userPrompt: 'Summarize flanking.', responseMimeType: 'text/plain' });
      const freeTextRes = await ctx.RuleMaster.queryAiFreeTextRows('Custom Boon: Gain +2 dodge AC.', 'gsk_step3_test');

      // Claude alternating turn coalescing test
      ctx.RuleMaster.setAiProvider('claude');
      ctx.RuleMaster.setProviderConfig('claude', { apiKey: 'sk-ant-step3' });
      const claudeChatRes = await ctx.RuleMaster.askAssistantChat({
        messages: [
          { role: 'model', text: 'leading assistant noise' },
          { role: 'user', text: 'First user line' },
          { role: 'user', text: 'Second consecutive user line' }
        ],
        responseMimeType: 'text/plain'
      });
      const claudeCall = capturedBodies.find(c => c.url.includes('api.anthropic.com'));

      check(groqCall?.body?.messages?.[0]?.content === microSpellSys
        && gemCall?.body?.systemInstruction?.parts?.[0]?.text === ctx.RuleMaster.getV3SystemInstruction()
        && !Object.prototype.hasOwnProperty.call(gemCall?.body?.generationConfig || {}, 'responseJsonSchema')
        && !Object.prototype.hasOwnProperty.call(gemCall?.body?.generationConfig || {}, 'temperature')
        && domRes?.name === 'Sun Domain'
        && textRes === 'Groq plain answer ok'
        && chatRes?.text === 'Groq plain answer ok'
        && Array.isArray(freeTextRes) && freeTextRes.length === 1
        && claudeChatRes?.text === 'Claude turn reply'
        && claudeCall?.body?.messages?.length === 1 && claudeCall.body.messages[0].role === 'user'
        && claudeCall.body.messages[0].content.includes('First user line') && claudeCall.body.messages[0].content.includes('Second consecutive user line'),
        'Step3+Carbon+P0: Groq keeps micro-prompt, Gemini gets full constant V3+chassis contract without responseJsonSchema or deprecated temperature, Claude coalesces turns');

    } finally {
      ctx.fetch = prevFetch3;
      ctx.RuleMaster.setProviderConfig('groq', { apiKey: '' });
      ctx.RuleMaster.setProviderConfig('claude', { apiKey: '' });
      ctx.RuleMaster.setApiKey('');
      ctx.RuleMaster.setAiProvider(prevProv3);
      ctx.localStorage = prevLS3;
    }

    // Carbon P0-3 regressions: resolveSpellDynamicScaling perCL (steps-cap, count>1 static bonus, multi-roll flat)
    const blackBlade = {
      schemaVersion: 3, id: 'spl-black-blade-of-disaster', blueprint: 'spell', name: 'Black Blade of Disaster', type: 'Spell',
      effects: [
        { type: 'roll', kind: 'Damage', count: 2, die: 'd6', flat: 0, dmgType: 'Untyped', scaling: 'perCL', amount: 2, per: 1, max: 20 },
        { type: 'roll', kind: 'Damage', count: 5, die: 'd6', flat: 0, dmgType: 'Untyped', scaling: 'flat' }
      ]
    };
    const bb20 = ctx.RuleEngine.resolveSpellDynamicScaling(blackBlade, 20);
    const revStrike = {
      schemaVersion: 3, id: 'tob-maneuver-revitalizing-strike', blueprint: 'spell', name: 'Revitalizing Strike', type: 'Maneuver',
      effects: [{ id: 'tob-maneuver-revitalizing-strike-hl', type: 'roll', kind: 'Healing', count: 3, die: 'd6', flat: 0, dmgType: 'Positive', scaling: 'perCL', crit: 'normal', amount: 1, per: 1, max: 10 }]
    };
    const rev10 = ctx.RuleEngine.resolveSpellDynamicScaling(revStrike, 10);
    const multiRollSpell = {
      schemaVersion: 3, blueprint: 'spell', name: 'Test Multi Roll', type: 'Spell',
      effects: [
        { type: 'roll', kind: 'Healing', count: 1, die: 'd8', flat: 0, dmgType: 'Positive', scaling: 'flat' },
        { type: 'roll', kind: 'Healing', count: 1, die: 'flat', amount: 1, per: 1, max: 10, scaling: 'perCL' }
      ]
    };
    const mr8 = ctx.RuleEngine.resolveSpellDynamicScaling(multiRollSpell, 8);
    check(bb20?.diceFormula === '40d6' && rev10?.diceFormula === '3d6+10' && mr8?.diceFormula === '1d8+8',
      `Carbon P0-3: perCL dynamic scaling failed (blackBlade=${bb20?.diceFormula}, rev=${rev10?.diceFormula}, multi=${mr8?.diceFormula})`);

    // Carbon P1-2 regressions: api/rule-search allowlist (deities/powers/clericDomains/imarvintpa) & Setext/bold heading slicer
    check(ruleSearchHandler.isAllowedDetailUrl('https://dndtools.net/deities/players-handbook-v35--6/pelor--12/', 'Deity') === true
      && ruleSearchHandler.isAllowedDetailUrl('https://dndtools.net/powers/expanded-psionics-handbook--1/vigor--44/', 'Power') === true
      && ruleSearchHandler.isAllowedDetailUrl('https://dndtools.net/classes/complete-warrior--6/hulking-hurler--1/', 'Prestige Class') === true
      && ruleSearchHandler.isAllowedDetailUrl('https://www.d20srd.org/srd/spellLists/clericDomains.htm', 'Domain') === true
      && ruleSearchHandler.isAllowedDetailUrl('https://imarvintpa.com/dndlive/FindSpell.php?id=12', 'Spell') === true
      && ruleSearchHandler.isAllowedDetailUrl('https://imarvintpa.com/dndlive/spells/Fireball', 'Spell') === true
      && ruleSearchHandler.isAllowedDetailUrl('https://imarvintpa.com/dndlive/FindSpell.php', 'Spell') === false,
      'Carbon P1-2: isAllowedDetailUrl allowlist check failed');

    const boldAndSetextMd = [
      'Fireball | Home | Spells',
      'Magic Missile\n===',
      'Shoots missiles.',
      '### **Fireball**',
      'Deals 1d6/level fire damage (max 10d6).',
      '### Lightning Bolt',
      'Deals electricity damage.'
    ].join('\n');
    const slicedFb = ruleSearchHandler.sliceMarkdownSection(boldAndSetextMd, 'Fireball', 4500);
    check(slicedFb.includes('**Fireball**') && slicedFb.includes('10d6') && !slicedFb.includes('Lightning Bolt') && !slicedFb.includes('Shoots missiles'),
      `Carbon P1-2: sliceMarkdownSection bold/setext failed: ${slicedFb}`);

    // Tavily relaxed fallback + Gemini Google Search Grounding + queryAiFreeTextRows regressions
    const prevFetchG = ctx.fetch;
    const prevLSG = ctx.localStorage;
    const origProxyFetchG = ruleSearchHandler._fetchImpl;
    const gStore = new Map();
    ctx.localStorage = {
      getItem: (k) => (gStore.has(k) ? gStore.get(k) : null),
      setItem: (k, v) => { gStore.set(k, String(v)); },
      removeItem: (k) => { gStore.delete(k); }
    };
    try {
      const tavilyCalls = [];
      ruleSearchHandler._fetchImpl = async (_url, opts) => {
        const p = opts?.body ? JSON.parse(opts.body) : {};
        tavilyCalls.push(p);
        if (tavilyCalls.length === 1) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              results: [{ title: 'Dragon Magic Spells', url: 'https://dndtools.net/spells/dragon-magic--62/', score: 0.9, content: 'Index listing' }]
            })
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [{
              title: 'Kiss of Draconic Defiance - Spell - D&D Tools',
              url: 'https://dndtools.net/spells/dragon-magic--62/kiss-of-draconic-defiance--1044/',
              score: 0.98,
              content: 'Kiss of Draconic Defiance Abjuration Level: Sorcerer/Wizard 7 Components: V, S Casting Time: 1 standard action Range: 40 ft. Area: 40-ft.-radius emanation centered on you Duration: Concentration + 1 round or until expended Saving Throw: Fortitude negates Spell Resistance: Yes'
            }]
          })
        };
      };
      const relaxedRes = mkMockRes();
      await ruleSearchHandler({
        method: 'POST',
        headers: { 'x-tavily-api-key': 'tvly-test-key' },
        body: { query: 'Kiss of Draconic Defiance', category: 'Spell' }
      }, relaxedRes);
      check(
        relaxedRes.statusCode === 200 && relaxedRes.body?.ok === true
        && tavilyCalls.length === 2
        && tavilyCalls[0]?.max_results === 5
        && tavilyCalls[1]?.query === 'D&D 3.5e "Kiss of Draconic Defiance"'
        && relaxedRes.body?.combinedText?.includes('Abjuration')
        && relaxedRes.body?.combinedText?.includes('Fortitude'),
        `api/rule-search relaxed fallback failed: calls=${tavilyCalls.length} body=${JSON.stringify(relaxedRes.body)}`
      );

      // Gemini Google Search Grounding + multi-part join + flags
      ctx.RuleMaster.setAiProvider('gemini');
      const groundCalls = [];
      let groundMode = 'grounded';
      ctx.fetch = async (url, opts) => {
        const u = String(url);
        if (u.includes('v1beta/models?')) {
          return { ok: true, status: 200, json: async () => ({ models: [{ name: 'models/gemini-3.5-flash', supportedGenerationMethods: ['generateContent'] }] }) };
        }
        const body = opts?.body ? JSON.parse(opts.body) : {};
        groundCalls.push(body);
        const jsonPart = JSON.stringify({
          entries: [{
            schemaVersion: 3, id: 'spl-kiss-draconic', blueprint: 'spell', name: 'Kiss of Draconic Defiance', type: 'Spell',
            spell: { system: 'spell', school: 'Abjuration', components: ['V', 'S'], classLevels: [{ class: 'Sorcerer', level: 7 }, { class: 'Wizard', level: 7 }] },
            delivery: { action: 'Standard', range: '40 ft.', area: '40-ft.-radius emanation centered on you', save: { type: 'Fortitude', effect: 'Negates' }, spellResistance: 'Yes' },
            lifecycle: { usage: { mode: 'spellSlot', slotLevel: 7 }, duration: 'concentration', durationText: 'Concentration + 1 round' },
            text: 'Any enemy attempting to cast a spell within the area must succeed on a Fortitude saving throw.',
            effects: []
          }]
        });
        const candidate = groundMode === 'grounded'
          ? { content: { parts: [{ thought: true, text: 'ignore thought' }, { text: jsonPart.slice(0, 40) }, { text: jsonPart.slice(40) }] }, groundingMetadata: { groundingChunks: [{ web: { uri: 'https://dndtools.net/' } }] } }
          : { content: { parts: [{ text: jsonPart }] } };
        return { ok: true, status: 200, json: async () => ({ candidates: [candidate] }) };
      };

      const groundedList = await ctx.RuleMaster.fetchSingleAiRuleObjects('Kiss of Draconic Defiance', 'Spell', 'AIzaTestGroundKey');
      const unverifiedList = await (async () => {
        groundMode = 'ungrounded';
        return await ctx.RuleMaster.fetchSingleAiRuleObjects('Rare Obscure Spell', 'Spell', 'AIzaTestGroundKey');
      })();
      const hbCallStart = groundCalls.length;
      const hbList = await ctx.RuleMaster.fetchSingleAiRuleObjects('Homebrew: +4 Ride', 'Feat', 'AIzaTestGroundKey');
      const hbCallBody = groundCalls[hbCallStart];
      check(
        Array.isArray(groundCalls[0]?.tools) && groundCalls[0].tools[0]?.google_search !== undefined
        && groundedList?.[0]?._fromWebSearch === true && groundedList?.[0]?._groundedByGoogle === true && !groundedList?.[0]?._unverifiedAiMemory
        && unverifiedList?.[0]?._unverifiedAiMemory === true && !unverifiedList?.[0]?._groundedByGoogle
        && !hbCallBody?.tools
        && hbList?.length > 0 && !hbList?.[0]?._unverifiedAiMemory,
        `Google Search Grounding check failed: tools0=${JSON.stringify(groundCalls[0]?.tools)} gFlags=${JSON.stringify([groundedList?.[0]?._fromWebSearch, groundedList?.[0]?._groundedByGoogle])} uFlag=${unverifiedList?.[0]?._unverifiedAiMemory} hbTools=${JSON.stringify(hbCallBody?.tools)}`
      );

      // queryAiFreeTextRows with Tavily + fallback to grounded Gemini
      let sawFreeTavily = false;
      ctx.RuleMaster.setTavilyApiKey('tvly-test-key');
      const origFreeFetch = ctx.fetch;
      ctx.fetch = async (url, opts) => {
        if (String(url).includes('/api/rule-search')) {
          sawFreeTavily = true;
          return {
            ok: true,
            status: 200,
            json: async () => ({
              ok: true,
              results: [{ domain: 'dndtools.net', title: 'Kiss of Draconic Defiance', url: 'https://dndtools.net/spells/dragon-magic--62/kiss-of-draconic-defiance--1044/', content: '' }],
              combinedText: 'Abjuration\nLevel: Sorcerer/Wizard 7\nComponents: V, S\nCasting Time: 1 standard action\nRange: 40 ft.\nDuration: 5 rounds\nSaving Throw: Fortitude negates\nSpell Resistance: Yes\nGrants +2 deflection bonus to AC.'
            })
          };
        }
        return await origFreeFetch(url, opts);
      };
      const freeTavilyRes = await ctx.RuleMaster.queryAiFreeTextRows('Kiss of Draconic Defiance', 'AIzaTestGroundKey');
      ctx.RuleMaster.setTavilyApiKey('');
      groundMode = 'grounded';
      const freeGroundStart = groundCalls.length;
      const freeGroundRes = await ctx.RuleMaster.queryAiFreeTextRows('Kiss of Draconic Defiance', 'AIzaTestGroundKey');
      check(
        sawFreeTavily === true
        && freeTavilyRes?.[0]?._fromWebSearch === true
        && freeTavilyRes?.[0]?.spell?.school === 'Abjuration'
        && Array.isArray(groundCalls[freeGroundStart]?.tools) && groundCalls[freeGroundStart].tools[0]?.google_search !== undefined
        && freeGroundRes?.[0]?._groundedByGoogle === true && freeGroundRes?.[0]?._fromWebSearch === true,
        `queryAiFreeTextRows Tavily+Grounding check failed: sawTavily=${sawFreeTavily} freeTav=${JSON.stringify(freeTavilyRes?.[0]?._fromWebSearch)} freeGround=${JSON.stringify(freeGroundRes?.[0]?._groundedByGoogle)}`
      );
      // T4: PF1e systemInstruction contains all 12 chassis + crit/combatScope/Fortification, no MIC/DMG p.28; pf2 throws; BC getter matches dnd35
      const pf1Sys = ctx.RuleMaster.getV3SystemInstruction('pf1');
      const has12Pf1 = ['CHASSIS (Spell', 'CHASSIS (Class', 'CHASSIS (Domain', 'CHASSIS (Magic Item', 'CHASSIS (Weapon', 'CHASSIS (Armor', 'CHASSIS (Item Modifier', 'CHASSIS (Race', 'CHASSIS (Monster', 'CHASSIS (Deity', 'CHASSIS (Feat', 'CHASSIS (Buff'].every(k => pf1Sys.includes(k));
      let pf2SysErr = '';
      try { ctx.RuleMaster.getV3SystemInstruction('pf2'); } catch (e) { pf2SysErr = e.code || ''; }
      const d35Guides = Object.assign({}, ctx.RuleMaster.UNIVERSAL_CHASSIS_GUIDES, ctx.RuleEngine.getActiveRuleset({ ruleset: 'dnd35' }).ruleMaster.chassisGuides);
      check(
        has12Pf1 && pf1Sys.includes('combatScope') && pf1Sys.includes('Fortification %') && pf1Sys.includes('"crit"')
        && !/Magic Item Compendium|DMG p\.28/i.test(pf1Sys)
        && pf2SysErr === 'UNSUPPORTED_RULESET'
        && JSON.stringify(ctx.RuleMaster.BLUEPRINT_CHASSIS_GUIDES) === JSON.stringify(d35Guides),
        `T4: PF1e/PF2e/BC RuleMaster contract failed: has12=${has12Pf1} pf2Err=${pf2SysErr}`
      );
    } finally {
      ruleSearchHandler._fetchImpl = origProxyFetchG;
      ctx.fetch = prevFetchG;
      ctx.localStorage = prevLSG;
    }
  }

  // Default-level attachment for /feat: when no level is specified on a character with active levelProgression rows
  {
    const calls = [];
    const sheetAiCtx = {
      window: null,
      document: { readyState: 'loading', addEventListener: () => {}, querySelector: () => null, getElementById: () => null, body: { dataset: { page: 'sheet' } }, location: { pathname: '/character' } },
      location: { pathname: '/character', search: '', href: 'http://localhost/character' },
      localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
      character: {
        schemaVersion: 3, name: 'Lv8 Boon Hero', level: 8,
        levelProgression: Array.from({ length: 8 }, (_, i) => ({ level: i + 1, className: 'Fighter', active: true, feats: [] })),
        customEntries: {
          'feat-boon-of-elusiveness-lesser': {
            schemaVersion: 3, id: 'feat-boon-of-elusiveness-lesser', blueprint: 'feat',
            name: 'Boon of Elusiveness Lesser', type: 'Homebrew', featKind: 'boon',
            shortDescription: '+2 Dodge AC and 25% less AoE damage.'
          }
        },
        customDb: []
      },
      confirmQuickLevelFeat: async (name, opts) => { calls.push({ name, opts }); },
      console,
      setTimeout: () => 0,
      clearTimeout: () => {},
      setInterval: () => 0
    };
    sheetAiCtx.window = sheetAiCtx;
    sheetAiCtx.globalThis = sheetAiCtx;
    const vmLocal = require('vm');
    vmLocal.createContext(sheetAiCtx);
    vmLocal.runInContext(fs.readFileSync(path.join(ROOT, 'ai_assistant.js'), 'utf8'), sheetAiCtx, { filename: 'ai_assistant.js' });
    const res = await sheetAiCtx.AiAssistant.commands.add_feat('Boon of Elusiveness Lesser');
    check(
      Boolean(
        res && res.ok === true
        && /Lv 8/.test(res.summary) && /Homebrew/.test(res.summary)
        && calls.length === 1
        && calls[0].name === 'Boon of Elusiveness Lesser'
        && calls[0].opts.levelIdx === 7
        && calls[0].opts.category === 'Homebrew'
      ),
      `add_feat default current-level attachment failed: res=${JSON.stringify(res)} calls=${JSON.stringify(calls)}`
    );

    // /remove feat: parsing, autocomplete (marking unassigned), and removal from ch.feats[]
    const rmParsed = sheetAiCtx.AiAssistant.tryParseInstantCommand('/remove feat: Boon of Elusiveness Lesser');
    check(
      Boolean(rmParsed && rmParsed.command === 'remove_feat' && rmParsed.args && rmParsed.args.name === 'Boon of Elusiveness Lesser'),
      `tryParseInstantCommand("/remove feat: ...") failed: ${JSON.stringify(rmParsed)}`
    );
    sheetAiCtx.character.feats = [
      { id: 'feat-boon-of-elusiveness-lesser', name: 'Boon of Elusiveness Lesser', category: 'Homebrew' }
    ];
    const rmSug = sheetAiCtx.AiAssistant.getInstantSuggestions('/remove feat: boon');
    check(
      rmSug.some(s => s.cmd === '/remove feat: Boon of Elusiveness Lesser' && /Unassigned/i.test(s.sub || '')),
      `"/remove feat: boon" suggestion failed: ${JSON.stringify(rmSug)}`
    );
    const rmRes = await sheetAiCtx.AiAssistant.commands.remove_feat('Boon of Elusiveness Lesser');
    check(
      Boolean(rmRes && rmRes.ok === true && sheetAiCtx.character.feats.length === 0),
      `remove_feat failed to remove orphaned boon: res=${JSON.stringify(rmRes)} feats=${JSON.stringify(sheetAiCtx.character.feats)}`
    );

    // Truthful failure reporting when confirmQuickLevelFeat returns false
    sheetAiCtx.confirmQuickLevelFeat = async () => false;
    const blockedAddRes = await sheetAiCtx.AiAssistant.commands.add_feat({ name: 'Boon of Elusiveness Lesser', level: 8 });
    check(
      Boolean(blockedAddRes && blockedAddRes.ok === false && /Could not add/i.test(blockedAddRes.summary)),
      `add_feat lied about success when confirmQuickLevelFeat returned false: ${JSON.stringify(blockedAddRes)}`
    );
    const cpSrcCheck = fs.readFileSync(path.join(ROOT, 'char_progression.js'), 'utf8');
    check(
      /pEvalConfirm\.isAlreadyTaken\s*&&\s*isAssignedToAnyLevel/.test(cpSrcCheck)
      && /return\s+true;\s*\r?\n\s*\}/.test(cpSrcCheck),
      'confirmQuickLevelFeat must allow assigning unassigned feats[] entries (gate duplicate block on isAssignedToAnyLevel) and return boolean'
    );
  }

  if (failures.length > 0) {
    throw new Error(`AI V3 Async Lazy Gate failed (${failures.length} failure(s)):\n  - ${failures.join('\n  - ')}`);
  }
  return { passed, elapsedMs: Date.now() - startMs };
}

module.exports = { runAiV3ContractTests, runAiV3ContractAsyncTests };

if (require.main === module) {
  (async () => {
    try {
      const res = runAiV3ContractTests();
      const asyncRes = await runAiV3ContractAsyncTests();
      console.log(`✅ AI V3 Contract Gate: ${res.passed}/${res.passed} sync + ${asyncRes.passed}/${asyncRes.passed} async checks passed in ${res.elapsedMs + asyncRes.elapsedMs}ms.`);
    } catch (err) {
      console.error(`❌ ${err.message}`);
      process.exit(1);
    }
  })();
}
