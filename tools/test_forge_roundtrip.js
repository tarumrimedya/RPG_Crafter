#!/usr/bin/env node
'use strict';

/**
 * Tier-1 Gate (R2): Full-Corpus Bidirectional Forge Round-Trip Isomorphism Test
 * Verifies `exportEntry(fromCanonicalV3(e))` across ALL database entries (~3,600):
 *   1. Strict bidirectional mechanical preservation across effects[] (including
 *      table {min,max,blocks}, defense, when, roll.crit, flat:0, formula, tempHpFormula,
 *      targets), powers[] (including refId, effects, save, usage), and modes[] (including
 *      effects, weapon, damageDice). Zero console.warn bypasses!
 *   2. Tightly ratcheted benign-canonicalization allowlist (cannot silently grow).
 *   3. Schema-derived default stripping from rule_master_ai_schema.json (schema.definitions).
 *   4. Fixpoint idempotence: `rt(rt(e)) === rt(e)` for every single entry.
 *   5. R6 bug-reintroduction sanity tests: dropping roll.crit, dropping table.rows[0].blocks,
 *      or dropping powers[0].refId MUST fail the comparator!
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');

// Ratcheted benign legacy canonicalizations (MAX_ALLOWED_BENIGN_CANONICALIZATIONS prevents silent growth)
const BENIGN_BTYPE_ALIASES = Object.freeze({
  'Natural': 'Natural Armor',
  'Natural Enhancement': 'Untyped',
  'Domain': 'Untyped',
  'Replace': 'Untyped',
  'Divine': 'Sacred',
  'Trait': 'Untyped',
  'Haste': 'Untyped'
});
const MAX_ALLOWED_BENIGN_CANONICALIZATIONS = 7;

const BENIGN_TARGET_ALIASES = Object.freeze({
  'speed.all': 'speed.land',
  'init': 'initiative',
  'attack.all': 'atk.all',
  'damage.weapon': 'dmg.all',
  'ability.str': 'str',
  'ability.cha': 'cha'
});
const MAX_ALLOWED_TARGET_ALIASES = 6;

const UI_SYNTHETIC_KEYS = new Set(['id', '_src', '_srcType', '_srcSub', 'summary']);

function extractSchemaDefaults(schema) {
  const defs = (schema && (schema.definitions || schema.$defs)) || {};
  const defaults = new Map();
  Object.values(defs).forEach((def) => {
    if (!def || typeof def !== 'object' || !def.properties) return;
    Object.entries(def.properties).forEach(([k, prop]) => {
      if (prop && typeof prop === 'object' && Object.prototype.hasOwnProperty.call(prop, 'default')) {
        if (!defaults.has(k)) defaults.set(k, new Set());
        defaults.get(k).add(JSON.stringify(prop.default));
      }
    });
  });
  return defaults;
}

function createForgeEnv(search = '') {
  const els = new Map();
  const makeEl = (id) => ({
    id, value: '', checked: false, innerHTML: '', textContent: '', hidden: false,
    className: '', style: {}, dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    setAttribute() {}, getAttribute() { return ''; }, removeAttribute() {},
    addEventListener() {}, appendChild() {}, querySelector() { return null; }, querySelectorAll() { return []; },
    focus() {}, select() {}, remove() {}
  });
  const doc = {
    readyState: 'loading',
    body: makeEl('body'),
    documentElement: makeEl('html'),
    getElementById(id) { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); },
    querySelector(sel) {
      if (typeof sel === 'string' && sel.startsWith('#')) return doc.getElementById(sel.slice(1));
      return makeEl(sel || 'div');
    },
    querySelectorAll() { return []; },
    createElement(tag) { return makeEl(tag); },
    addEventListener() {}
  };
  const win = {
    document: doc,
    location: { search, pathname: '/forge_sandbox.html', origin: 'http://localhost' },
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    sessionStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    navigator: { clipboard: { writeText: async () => {} } },
    addEventListener() {}, removeEventListener() {},
    postMessage() {}, requestAnimationFrame() {}, setTimeout, clearTimeout,
    console, Math, Date, JSON, Object, Array, String, Number, Boolean, RegExp, Set, Map, Error,
    getComputedStyle: () => ({ paddingTop: '0', paddingBottom: '0' }),
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent, URLSearchParams, URL
  };
  win.window = win;
  win.globalThis = win;
  vm.createContext(win);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'rulesets/registry.js'), 'utf8'), win, { filename: 'rulesets/registry.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'rulesets/_d20_core.js'), 'utf8'), win, { filename: 'rulesets/_d20_core.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'rulesets/dnd35.js'), 'utf8'), win, { filename: 'rulesets/dnd35.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'rulesets/pf1.js'), 'utf8'), win, { filename: 'rulesets/pf1.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'rule_engine.js'), 'utf8'), win, { filename: 'rule_engine.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'forge_sandbox.js'), 'utf8'), win, { filename: 'forge_sandbox.js' });
  return win.ForgeSandbox;
}

function canonicalBlock(b, schemaDefaults) {
  if (!b || typeof b !== 'object') return b;
  if (Array.isArray(b)) return b.map((x) => canonicalBlock(x, schemaDefaults));
  const out = {};
  const keys = Object.keys(b).sort();
  for (const k of keys) {
    if (UI_SYNTHETIC_KEYS.has(k)) continue;
    const v = b[k];
    if (v === undefined || v === null || v === '') continue;
    if (Array.isArray(v) && v.length === 0) continue;
    if (typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0) continue;
    if (schemaDefaults && schemaDefaults.has(k) && schemaDefaults.get(k).has(JSON.stringify(v))) continue;
    out[k] = canonicalBlock(v, schemaDefaults);
  }
  return out;
}

function isBenignFieldMutation(pfx, k, origObj, rtObj, va, vb) {
  // 1. Ratcheted legacy btype aliases
  if (k === 'btype' && typeof va === 'string' && BENIGN_BTYPE_ALIASES[va] === vb) return true;
  // 1b. Ratcheted legacy target-key aliases normalized by Forge normTargetKey()
  if (/\.targets\[\d+\]$/.test(pfx + '.' + k) && typeof va === 'string' && BENIGN_TARGET_ALIASES[va] === vb) return true;
  if (pfx.includes('.targets[') && typeof va === 'string' && BENIGN_TARGET_ALIASES[va] === vb) return true;
  // 2. Placeholder count:1, die:'d6' next to explicit dice string parsed accurately by Forge
  if (origObj && origObj.type === 'roll' && typeof origObj.dice === 'string' && origObj.dice.trim()) {
    const simpleM = origObj.dice.trim().match(/^(\d+)\s*d(\d+)(?:\s*([+-]\s*\d+))?$/i);
    const flatM = /^\d+$/.test(origObj.dice.trim());
    if (simpleM) {
      if (k === 'scaling' && va === 'formula' && vb === 'flat') return true;
      if (k === 'die' && vb === 'd' + simpleM[2] && rtObj && rtObj.dice === origObj.dice) return true;
    } else if (flatM) {
      if (k === 'scaling' && va === 'formula' && vb === 'flat') return true;
      if (k === 'die' && vb === 'flat' && rtObj && rtObj.dice === origObj.dice) return true;
    }
  }
  // 3. perCL formula canonicalization: min(MAX, max(MIN, floor(@cl / PER))) -> clamp(...) and @cl -> max(1,floor(@cl/1)*1)
  if (k === 'mode' && va === 'formula' && vb === 'perCL' && rtObj && rtObj.type === 'stat') return true;
  if (k === 'value' && origObj && origObj.mode === 'formula' && rtObj && rtObj.mode === 'perCL' && Number(va) === 0 && Number(vb) > 0) return true;
  if (k === 'formula' && typeof va === 'string' && typeof vb === 'string') {
    const normA = va.replace(/\s+/g, '');
    const normB = vb.replace(/\s+/g, '');
    if (normA === '@cl' && normB === 'max(1,floor(@cl/1)*1)') return true;
    if (/^min\(\d+,max\(\d+,floor\(@cl\/\d+\)(\*\d+)?\)\)$/.test(normA) && /^clamp\(floor\(@cl\/\d+\)\*\d+,\d+,\d+\)$/.test(normB)) return true;
  }
  // 4. Standalone @level -> mode: 'stat', stat: 'level'
  if (origObj && origObj.mode === 'formula' && String(origObj.formula || '').trim() === '@level' && rtObj && rtObj.mode === 'stat' && rtObj.stat === 'level') {
    if (k === 'mode' && va === 'formula' && vb === 'stat') return true;
  }
  // 5. Benign Forge default-additions on orig->rt for fields omitted in legacy corpus (never allowed if dropped!)
  return false;
}

function diffBidirectional(orig, rt, pfx, diffs, schemaDefaults) {
  if (Array.isArray(orig)) {
    const lb = Array.isArray(rt) ? rt : [];
    if (orig.length !== lb.length) {
      diffs.push(`${pfx}.length: ${orig.length} -> ${lb.length}`);
      return;
    }
    for (let i = 0; i < orig.length; i++) {
      diffBidirectional(orig[i], lb[i], `${pfx}[${i}]`, diffs, schemaDefaults);
    }
    return;
  }
  if (!orig || typeof orig !== 'object') {
    if (orig !== rt) {
      if (pfx.includes('.targets[') && typeof orig === 'string' && BENIGN_TARGET_ALIASES[orig] === rt) return;
      diffs.push(`${pfx}: ${JSON.stringify(orig)} -> ${JSON.stringify(rt)}`);
    }
    return;
  }
  const rb = (rt && typeof rt === 'object' && !Array.isArray(rt)) ? rt : {};
  // Check every authored key on orig was preserved or benignly canonicalized in rt
  for (const k of Object.keys(orig)) {
    if (UI_SYNTHETIC_KEYS.has(k)) continue;
    const va = orig[k];
    if (va === undefined || va === null || vIsEmpty(va)) continue;
    if (schemaDefaults && schemaDefaults.has(k) && schemaDefaults.get(k).has(JSON.stringify(va))) continue;
    const vb = rb[k];
    if (va && typeof va === 'object') {
      diffBidirectional(va, vb, `${pfx}.${k}`, diffs, schemaDefaults);
    } else if (va !== vb) {
      if (!isBenignFieldMutation(pfx, k, orig, rb, va, vb)) {
        diffs.push(`${pfx}.${k}: ${JSON.stringify(va)} -> ${JSON.stringify(vb)}`);
      }
    }
  }
  // Check critical mechanical keys weren't unexpectedly injected into rt
  for (const k of ['crit', 'refId', 'blocks', 'formula', 'tempHpFormula']) {
    if (UI_SYNTHETIC_KEYS.has(k)) continue;
    const va = orig[k];
    const vb = rb[k];
    if ((va === undefined || va === null || va === '') && vb !== undefined && vb !== null && vb !== '') {
      if (k === 'tempHpFormula' && orig.kind === 'Temp HP') continue; // Forge derives tempHpFormula from count/die/perCL
      diffs.push(`${pfx}.${k} UNEXPECTEDLY ADDED: undefined -> ${JSON.stringify(vb)}`);
    }
  }
}

function vIsEmpty(v) {
  if (v === '') return true;
  if (Array.isArray(v) && v.length === 0) return true;
  if (typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0) return true;
  return false;
}

function compareMechanicalKeys(orig, roundTripped, schemaDefaults) {
  const diffs = [];
  for (const sec of ['effects', 'powers', 'modes']) {
    const oArr = Array.isArray(orig[sec]) ? orig[sec] : [];
    const rArr = Array.isArray(roundTripped[sec]) ? roundTripped[sec] : [];
    diffBidirectional(oArr, rArr, sec, diffs, schemaDefaults);
  }
  return diffs;
}

function runForgeRoundtripTests() {
  const t0 = Date.now();
  const Forge = createForgeEnv();
  const schemaPath = path.join(ROOT, 'rule_master_ai_schema.json');
  const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
  const schemaDefaults = extractSchemaDefaults(schema);
  const schemaHasRollCrit = Boolean((schema?.$defs?.RollBlockV3 || schema?.definitions?.RollBlockV3)?.properties?.crit);

  const failures = [];
  // Ratchet benign canonicalization allowlist size
  const aliasCount = Object.keys(BENIGN_BTYPE_ALIASES).length;
  if (aliasCount > MAX_ALLOWED_BENIGN_CANONICALIZATIONS) {
    failures.push(`Allowlist ratchet exceeded: ${aliasCount} > ${MAX_ALLOWED_BENIGN_CANONICALIZATIONS}`);
  }
  const targetAliasCount = Object.keys(BENIGN_TARGET_ALIASES).length;
  if (targetAliasCount > MAX_ALLOWED_TARGET_ALIASES) {
    failures.push(`Target alias allowlist ratchet exceeded: ${targetAliasCount} > ${MAX_ALLOWED_TARGET_ALIASES}`);
  }
  if (!schemaHasRollCrit) failures.push('Schema missing RollBlockV3.properties.crit');

  const dbDir = path.join(ROOT, 'database');
  const files = fs.readdirSync(dbDir).filter((f) => f.endsWith('.json') && f !== 'srd_index.json' && f !== 'lego_patterns.json').sort();

  let total = 0;
  let fixpointPassed = 0;
  let mechPassed = 0;

  for (const file of files) {
    const raw = JSON.parse(fs.readFileSync(path.join(dbDir, file), 'utf8'));
    const entries = Array.isArray(raw) ? raw : (raw.entries || raw.items || []);
    if (!Array.isArray(entries)) continue;
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object' || entry.schemaVersion !== 3) continue;
      total++;
      let rt1 = null;
      let rt2 = null;
      try {
        rt1 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(entry))));
        rt2 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(rt1))));
      } catch (err) {
        failures.push(`${file}::${entry.id}: threw ${err.message}`);
        continue;
      }

      // Strict bidirectional mechanical preservation (NO console.warn bypass!)
      const mechDiffs = compareMechanicalKeys(entry, rt1, schemaDefaults);
      if (mechDiffs.length === 0) {
        mechPassed++;
      } else if (failures.length < 30) {
        failures.push(`${file}::${entry.id}: ${mechDiffs.slice(0, 4).join('; ')}`);
      }

      // Fixpoint idempotence rt(rt(e)) === rt(e) on effects[] / powers[] / modes[]
      const c1 = JSON.stringify({
        e: canonicalBlock(rt1.effects || [], schemaDefaults),
        p: canonicalBlock(rt1.powers || [], schemaDefaults),
        m: canonicalBlock(rt1.modes || [], schemaDefaults)
      });
      const c2 = JSON.stringify({
        e: canonicalBlock(rt2.effects || [], schemaDefaults),
        p: canonicalBlock(rt2.powers || [], schemaDefaults),
        m: canonicalBlock(rt2.modes || [], schemaDefaults)
      });
      if (c1 === c2) {
        fixpointPassed++;
      } else if (failures.length < 30) {
        failures.push(`${file}::${entry.id}: fixpoint drift rt(rt(e)) !== rt(e)`);
      }
    }
  }

  // Synthetic round-trip coverage:
  // (a) flat:12 + roll.crit + key-based table {min,max,blocks} + when + defense + powers[*].refId (CAT.spells unloaded)
  const synth = {
    schemaVersion: 3, id: 'rt-synth-sod', blueprint: 'weapon', name: 'Synth Blade', type: 'Weapon',
    baseItemId: 'longsword', material: 'adamantine', enhancementBonus: 5, enhancements: ['enh-keen'],
    weapon: { category: 'Martial', handedness: 'One-Handed', damageDice: '3d8', dmgType: 'Slashing', baseCritRange: 19, critMultiplier: 2 },
    effects: [
      { type: 'roll', kind: 'Damage', scaling: 'flat', count: 12, die: 'flat', flat: 0, dmgType: 'Acid' },
      { type: 'roll', kind: 'Damage', scaling: 'flat', count: 5, die: 'flat', flat: 0, dmgType: 'Untyped', crit: 'multiply' },
      { type: 'roll', kind: 'Damage', scaling: 'flat', count: 1, die: 'd10', flat: 0, dmgType: 'Fire', crit: 'onCritOnly' },
      { type: 'defense', mode: 'Fortification %', value: 25 },
      {
        type: 'when', flow: 'while',
        branches: [{
          condKind: 'situational', condText: 'against undead',
          effects: [{ type: 'stat', mode: 'flat', btype: 'Sacred', targets: ['ac.total'], value: 2 }]
        }]
      },
      {
        type: 'table', key: '@level',
        rows: [
          { min: 1, max: 5, blocks: [{ type: 'stat', mode: 'flat', btype: 'Untyped', targets: ['atk.all'], value: 1 }] },
          { min: 6, max: 20, blocks: [{ type: 'stat', mode: 'flat', btype: 'Untyped', targets: ['atk.all'], value: 2 }] }
        ]
      }
    ],
    powers: [
      {
        id: 'pw-synth-fireball', kind: 'attached', refId: 'spl-fireball', name: 'Fireball',
        action: 'Standard', usage: { mode: 'perDay', uses: 1 }, grantMode: 'sla'
      }
    ],
    modes: [
      { id: 'melee-1h', name: 'One-Handed', label: 'One-Handed', damageDice: '3d8', weapon: { damageDice: '3d8', dmgType: 'Slashing' } }
    ]
  };
  const sRt1 = Forge.exportEntry(Forge.fromCanonicalV3(JSON.parse(JSON.stringify(synth))));
  const sDiffs = compareMechanicalKeys(synth, sRt1, schemaDefaults);
  if (sDiffs.length > 0) failures.push(`synthetic-sod: ${sDiffs.join('; ')}`);

  // R6 Bug-Reintroduction Sanity Tests: comparator MUST catch dropped roll.crit, table.rows[0].blocks, and powers[0].refId!
  const dropCrit = JSON.parse(JSON.stringify(sRt1));
  delete dropCrit.effects[1].crit;
  const r6CritCaught = compareMechanicalKeys(synth, dropCrit, schemaDefaults).some((d) => d.includes('.crit'));

  const dropTableBlocks = JSON.parse(JSON.stringify(sRt1));
  delete dropTableBlocks.effects[5].rows[0].blocks;
  const r6TableCaught = compareMechanicalKeys(synth, dropTableBlocks, schemaDefaults).some((d) => d.includes('.blocks'));

  const dropRefId = JSON.parse(JSON.stringify(sRt1));
  delete dropRefId.powers[0].refId;
  const r6RefIdCaught = compareMechanicalKeys(synth, dropRefId, schemaDefaults).some((d) => d.includes('.refId'));

  if (!r6CritCaught) failures.push('R6 SANITY FAIL: comparator missed dropped roll.crit!');
  if (!r6TableCaught) failures.push('R6 SANITY FAIL: comparator missed dropped table.rows[0].blocks!');
  if (!r6RefIdCaught) failures.push('R6 SANITY FAIL: comparator missed dropped powers[0].refId!');

  // T5: Trait bonus type must round-trip unchanged on PF1e (Trait -> Untyped alias is dnd35-only)
  const pf1Forge = createForgeEnv('?ruleset=pf1');
  const pf1TraitIn = {
    schemaVersion: 3, ruleset: 'pf1', id: 'tr-reactionary-test', blueprint: 'feat', type: 'Trait', name: 'Reactionary',
    effects: [{ type: 'stat', targets: ['initiative'], mode: 'flat', value: 2, btype: 'Trait' }]
  };
  const pf1TraitOut = pf1Forge.exportEntry(pf1Forge.fromCanonicalV3(pf1TraitIn));
  if (pf1TraitOut?.effects?.[0]?.btype !== 'Trait') {
    failures.push(`T5: PF1e Trait btype must round-trip unchanged, got ${pf1TraitOut?.effects?.[0]?.btype}`);
  }

  // T6: Crafter IR compiled chassis round-trip parity (race, deity, domain, spell + uncapped perCL)
  const RMH = require(path.join(ROOT, 'rule_master_harness.js'));
  const irRt = (bp, ops, prompt, rs = 'dnd35') => {
    const comp = RMH.crafter.compileCrafterIR({ ops }, { mode: 'create', rulesetId: rs, blueprint: bp, userPrompt: prompt, draft: { schemaVersion: 3, id: `rt_${bp}`, blueprint: bp, ruleset: rs, effects: [], powers: [], modes: [] } });
    const fEnv = rs === 'pf1' ? pf1Forge : Forge;
    return fEnv.exportEntry(fEnv.fromCanonicalV3(comp.entry));
  };
  const rtRace = irRt('race', [
    { op: 'set_meta', src: 'Frostborn', field: 'name', value: 'Frostborn' },
    { op: 'set_meta', src: 'Small', field: 'size', value: 'Small' },
    { op: 'set_meta', src: 'Humanoid', field: 'creatureType', value: 'Humanoid' },
    { op: 'set_meta', src: '20', field: 'speed', value: 20 },
    { op: 'set_meta', src: 'Barbarian', field: 'favoredClass', value: 'Barbarian' },
    { op: 'set_meta', src: 'LA +1', field: 'levelAdjustment', value: 1 }
  ], 'Frostborn Small Humanoid speed 20 favored class Barbarian LA +1');
  if (!(rtRace.race && rtRace.race.size === 'Small' && rtRace.race.speed === 20 && rtRace.race.favoredClass === 'Barbarian' && rtRace.race.levelAdjustment === 1 && rtRace.race.creatureType === 'Humanoid')) {
    failures.push(`T6 race chassis lost on Forge round-trip: ${JSON.stringify(rtRace.race)}`);
  }
  const rtDeity = irRt('deity', [
    { op: 'set_meta', src: 'Aurelion', field: 'name', value: 'Aurelion' },
    { op: 'set_meta', src: 'Neutral Good', field: 'alignment', value: 'Neutral Good' },
    { op: 'set_meta', src: 'Longsword', field: 'favoredWeapon', value: 'Longsword' },
    { op: 'set_meta', src: 'Dawn', field: 'portfolio', value: 'Dawn' },
    { op: 'set_meta', src: 'Golden Sun', field: 'symbol', value: 'Golden Sun' },
    { op: 'set_meta', src: 'Greater Deity', field: 'rank', value: 'Greater Deity' },
    { op: 'set_meta', src: 'Sun, Good', field: 'domains', value: 'Sun, Good' }
  ], 'Aurelion Neutral Good Longsword Dawn Golden Sun Greater Deity Sun, Good');
  if (!(rtDeity.grants && rtDeity.grants.alignment === 'NG' && rtDeity.grants.favoredWeapon === 'Longsword' && Array.isArray(rtDeity.grants.domains) && rtDeity.grants.domains.every((d) => d.kind === 'ref' && d.refId) && rtDeity.symbol === 'Golden Sun' && rtDeity.rank === 'Greater Deity' && rtDeity.portfolio === 'Dawn')) {
    failures.push(`T6 deity chassis lost on Forge round-trip: ${JSON.stringify({ grants: rtDeity.grants, symbol: rtDeity.symbol, rank: rtDeity.rank, portfolio: rtDeity.portfolio })}`);
  }
  const rtDomain = irRt('domain', [
    { op: 'set_meta', src: 'Vigilance', field: 'name', value: 'Vigilance' },
    { op: 'set_meta', src: 'Watchful Eye', field: 'grantedPowerName', value: 'Watchful Eye' },
    { op: 'set_meta', src: '+2 Spot', field: 'grantedPowerText', value: '+2 Spot checks.' },
    { op: 'set_meta', src: '1: Alarm', field: 'spellLadder', value: '1: Alarm, 2: See Invisibility, 3: Clairaudience, 4: Arcane Eye, 5: Prying Eyes, 6: True Seeing, 7: Greater Arcane Sight, 8: Discern Location, 9: Foresight' }
  ], 'Vigilance Watchful Eye +2 Spot 1: Alarm');
  if (!(rtDomain.grants && rtDomain.grants.grantedPower && rtDomain.grants.grantedPower.name === 'Watchful Eye' && rtDomain.grants.grantedPower.text === '+2 Spot checks.' && Array.isArray(rtDomain.grants.spellLadder) && rtDomain.grants.spellLadder.length === 9)) {
    failures.push(`T6 domain chassis lost on Forge round-trip: ${JSON.stringify(rtDomain.grants)}`);
  }
  const rtSpellCap = irRt('spell', [
    { op: 'set_meta', src: 'Cinder Lance', field: 'name', value: 'Cinder Lance' },
    { op: 'set_meta', src: 'Evocation', field: 'school', value: 'Evocation' },
    { op: 'set_meta', src: 'Sor/Wiz 3', field: 'classLevels', value: 'Sor/Wiz 3' },
    { op: 'set_meta', src: 'V, S, M', field: 'components', value: 'V, S, M' },
    { op: 'set_meta', src: 'Reflex half', field: 'save', value: 'Reflex half' },
    { op: 'set_meta', src: '1 min./level', field: 'duration', value: '1 min./level' },
    { op: 'add_damage', src: '1d6 fire per CL', dice: '1d6', type: 'Fire', scaling: 'perCL', per: 1, max: 10 }
  ], 'Cinder Lance Evocation Sor/Wiz 3 V, S, M Reflex half 1 min./level 1d6 fire per CL');
  if (!(rtSpellCap.spell.school === 'Evocation' && rtSpellCap.spell.classLevels.length === 1 && rtSpellCap.spell.components.join(',') === 'V,S,M' && rtSpellCap.delivery.save && rtSpellCap.delivery.save.type === 'Reflex' && rtSpellCap.delivery.save.effect === 'Half' && rtSpellCap.lifecycle.duration === 'minPerLevel' && rtSpellCap.effects[0].max === 10)) {
    failures.push(`T6 spell capped chassis lost on Forge round-trip: ${JSON.stringify({ spell: rtSpellCap.spell, delivery: rtSpellCap.delivery, lifecycle: rtSpellCap.lifecycle, eff0: rtSpellCap.effects[0] })}`);
  }
  const rtSpellUncap = irRt('spell', [
    { op: 'set_meta', src: 'Astral Dart', field: 'name', value: 'Astral Dart' },
    { op: 'set_meta', src: 'Sor/Wiz 5', field: 'classLevels', value: 'Sor/Wiz 5' },
    { op: 'add_damage', src: '1d4 force per CL', dice: '1d4', type: 'Force', scaling: 'perCL', per: 1 }
  ], 'Astral Dart Sor/Wiz 5 1d4 force per CL');
  if (!rtSpellUncap.effects[0] || ('max' in rtSpellUncap.effects[0])) {
    failures.push(`T6 uncapped perCL roll must NOT fabricate max:10 on Forge round-trip: ${JSON.stringify(rtSpellUncap.effects[0])}`);
  }

  const elapsedMs = Date.now() - t0;
  const r6AllCaught = r6CritCaught && r6TableCaught && r6RefIdCaught;
  return {
    passed: mechPassed === total && fixpointPassed === total ? total : Math.min(mechPassed, fixpointPassed),
    total,
    mechPassed,
    fixpointPassed,
    failures,
    r6Caught: r6AllCaught,
    allowlistSize: aliasCount,
    elapsedMs
  };
}

if (require.main === module) {
  const res = runForgeRoundtripTests();
  if (res.failures.length > 0) {
    console.error(`[FAIL] test_forge_roundtrip.js: mech=${res.mechPassed}/${res.total} fixpoint=${res.fixpointPassed}/${res.total} (${res.elapsedMs}ms)`);
    res.failures.forEach((f) => console.error('  - ' + f));
    process.exit(1);
  }
  console.log(`[OK] test_forge_roundtrip.js: ${res.mechPassed}/${res.total} V3 mech-isomorphic + ${res.fixpointPassed}/${res.total} fixpoint + synth(table/when/defense/refId) + R6(crit/blocks/refId) OK (allowlist=${res.allowlistSize}/${MAX_ALLOWED_BENIGN_CANONICALIZATIONS}, ${res.elapsedMs}ms)`);
}

module.exports = { runForgeRoundtripTests };
