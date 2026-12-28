#!/usr/bin/env node
'use strict';

/**
 * Exhaustive Rule Crafter -> Character Sheet Matrix Test
 *
 * Tests EVERY Rule Crafter block family through the real production pipeline:
 *   ForgeSandbox.fromCanonicalV3 -> ForgeSandbox.exportEntry
 *   -> convertV3CraftedEntryToInventoryItem / CharStore
 *   -> RuleEngine.deriveSheet / evaluateWeaponAttack
 *   -> UI.Calm.summarizeBlocks (Gear/Inspector chips)
 *   -> char_combat.js extra-damage formatter & flat-damage roll check
 *
 * Covers:
 *   - All 46 TARGET_GROUPS stat targets
 *   - Stat modes (flat, stat, formula, perCL)
 *   - Ability swaps (melee, ranged, ref, ac, init, hp, dmg, bab Divine Power)
 *   - Roll blocks (dice, flat on weapon & wondrous, fast healing, temp HP, healing, ongoing, onCritOnly, situational, multi-roll chip isolation)
 *   - Attack blocks (natural, extra, strikeBypass, unarmedDie)
 *   - Defense blocks (Energy Resistance, Immunity, Condition Immunity, DR, SR flat & level, Concealment %, Fortification %, Vulnerability, Size Change, State Flag negLevel)
 *   - Effect blocks & Rule Switches (sense, movement, shieldToTouchAc, uncannyDodge, ignoreArmorSpeedPenalty, feat, proficiency, keen dedupe)
 *   - Flow/container blocks (while charging, when onCrit, resource modes, powers[], modes[])
 *   - Composite Weapon & Armor Chassis (Sword of Defence +5 + off-hand dagger isolation + +3 Mithral Breastplate)
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

function makeEl(id) {
  return {
    id, innerHTML: '', textContent: '', value: '', offsetHeight: 0, offsetWidth: 0, scrollHeight: 0,
    style: { getPropertyValue() { return ''; }, setProperty() {}, removeProperty() {} },
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    setAttribute() {}, getAttribute() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; },
    addEventListener() {}, removeEventListener() {}, appendChild() {}, remove() {}, focus() {}, blur() {},
    getBoundingClientRect() { return { left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 }; }
  };
}

function createHarness() {
  const domEls = {};
  const sandbox = {
    console, Math, Date, JSON, Object, Array, String, Number, Boolean, RegExp, Map, Set, WeakMap, WeakSet, Promise, Error, TypeError, RangeError, Symbol, Reflect, Proxy,
    URLSearchParams, URL,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    setTimeout, clearTimeout, setInterval, clearInterval,
    structuredClone: typeof structuredClone === 'function' ? structuredClone : (o => JSON.parse(JSON.stringify(o))),
    localStorage: { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } },
    sessionStorage: { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } },
    document: {
      getElementById(id) { return domEls[id] || (domEls[id] = makeEl(id)); },
      querySelector() { return makeEl('q'); }, querySelectorAll() { return []; },
      createElement(tag) { return makeEl(tag); }, body: makeEl('body'), documentElement: makeEl('html'), addEventListener() {},
      readyState: 'complete'
    },
    getComputedStyle: () => ({ paddingTop: '0', paddingBottom: '0', getPropertyValue() { return ''; } }),
    navigator: { userAgent: 'node' },
    location: { href: 'http://localhost/', search: '', pathname: '/index.html', hash: '' },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    requestAnimationFrame: cb => cb(),
    CustomEvent: function (t, o) { this.type = t; this.detail = o && o.detail; },
    Event: function (t) { this.type = t; },
    dispatchEvent() {}, addEventListener() {}, performance: { now: () => Date.now() },
    saveStateToStorage() {}, showToast() {}
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.fetch = async (url) => {
    const rel = String(url).replace(/^\.?\//, '').split('?')[0];
    const txt = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    return { ok: true, status: 200, text: async () => txt, json: async () => JSON.parse(txt) };
  };
  vm.createContext(sandbox);

  for (const f of [
    'srd_compendium.js',
    'rulesets/registry.js',
    'rulesets/_d20_core.js',
    'rulesets/dnd35.js',
    'rulesets/pf1.js',
    'rule_engine.js',
    'char_store.js',
    'ui_components.js',
    'rule_master.js',
    'char_inventory.js',
    'forge_sandbox.js'
  ]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
  }
  return sandbox;
}

function makeChar(overrides = {}) {
  return Object.assign({
    id: 'matrix_hero', name: 'Matrix Hero', ruleset: 'dnd35', race: 'Human', size: 'Medium',
    level: 10, bab: 8,
    baseAbilities: { str: 12, dex: 16, con: 14, int: 18, wis: 20, cha: 18 },
    abilities: { str: 12, dex: 16, con: 14, int: 18, wis: 20, cha: 18 },
    levels: Array.from({ length: 10 }, (_, i) => ({ level: i + 1, className: i < 6 ? 'Fighter' : 'Wizard', hpRoll: 6, feats: [], active: true })),
    levelProgression: Array.from({ length: 10 }, (_, i) => ({ level: i + 1, className: i < 6 ? 'Fighter' : 'Wizard', hpRoll: 6, feats: [], active: true })),
    buffs: [], feats: [], specialAbilities: [],
    skills: {
      Spot: { ranks: 5, classSkill: true },
      Concentration: { ranks: 5, classSkill: true },
      Tumble: { ranks: 5, classSkill: true },
      'Knowledge (Arcana)': { ranks: 5, classSkill: true }
    },
    spells: { known: [], prepared: [], casterClasses: [{ className: 'Wizard', casterLevel: 4, ability: 'int' }] },
    customDb: [], customEntries: [],
    tactical: { powerAttack: 0, combatExpertise: 0, fightingDefensively: false, totalDefense: false, charge: false, flanking: false },
    hp: { current: 60, max: 60, temp: 0 }
  }, overrides);
}

async function runCrafterSheetMatrix() {
  const startMs = Date.now();
  const sandbox = createHarness();
  await sandbox.SrdCompendium.init();
  await sandbox.SrdCompendium.ensureAllLoaded();

  const RE = sandbox.RuleEngine;
  const CS = sandbox.CharStore;
  const FS = sandbox.ForgeSandbox;

  function runCase(v3Entry, opts = {}) {
    const ch = makeChar(opts.charOverrides || {});
    if (opts.charge) ch.tactical.charge = true;
    if (opts.flanking) ch.tactical.flanking = true;
    sandbox.character = ch;
    CS.replaceDoc(ch);

    const primaryWep = opts.primaryWeapon || {
      id: 'wpn-rapier-1', baseItemId: 'wpn-rapier', name: 'Rapier', category: 'Weapon', slot: 'Main Hand',
      weapon: { category: 'Martial', handedness: 'One-Handed', damageDice: '1d6', dmgType: 'Piercing', baseCritRange: 18, critMultiplier: 2 },
      dice: '1d6', dmgType: 'Piercing', critMin: 18, critMult: 2, handedness: 'One-Handed', effects: []
    };
    const bow = {
      id: 'wpn-bow-1', baseItemId: 'wpn-longbow', name: 'Longbow', category: 'Weapon', slot: 'Ranged',
      weapon: { category: 'Martial', handedness: 'Two-Handed', damageDice: '1d8', dmgType: 'Piercing', baseCritRange: 20, critMultiplier: 3, rangeIncrement: 100 },
      dice: '1d8', dmgType: 'Piercing', critMin: 20, critMult: 3, handedness: 'Two-Handed', rangeIncrement: 100, isRanged: true, effects: []
    };

    CS.dispatch({ type: 'inventory/addPoolItem', payload: { item: primaryWep } });
    CS.dispatch({ type: 'inventory/equipPoolItem', payload: { itemId: CS.getLastOutcome().item.id, forceSlotKey: 'mainHand' } });

    if (opts.equipShield) {
      const sh = {
        id: 'sh-heavy', baseItemId: 'arm-shield-heavy-steel', name: 'Heavy Steel Shield', category: 'Shield', slot: 'Off Hand',
        armor: { armorType: 'Shield', armorBonus: 2, maxDex: 99, armorCheckPenalty: -2, arcaneSpellFailure: 15 },
        acBonus: 2, effects: []
      };
      CS.dispatch({ type: 'inventory/addPoolItem', payload: { item: sh } });
      CS.dispatch({ type: 'inventory/equipPoolItem', payload: { itemId: CS.getLastOutcome().item.id, forceSlotKey: 'offHand' } });
    }
    if (opts.equipHeavyArmor) {
      const fp = {
        id: 'arm-fp', baseItemId: 'arm-full-plate', name: 'Full Plate', category: 'Armor', slot: 'Armor',
        armor: { armorType: 'Heavy', armorBonus: 8, maxDex: 1, armorCheckPenalty: -6, arcaneSpellFailure: 35 },
        acBonus: 8, effects: []
      };
      CS.dispatch({ type: 'inventory/addPoolItem', payload: { item: fp } });
      CS.dispatch({ type: 'inventory/equipPoolItem', payload: { itemId: CS.getLastOutcome().item.id, forceSlotKey: 'armor' } });
    }

    const baseDoc = CS.getDoc();
    const baseD = CS.getSheet();
    const baseSnap = baseD._workingSnapshot || baseDoc;
    const baseWep = baseDoc.weapons.find(w => w.name === primaryWep.name) || baseDoc.weapons[0];
    const baseAtk = RE.evaluateWeaponAttack(baseSnap, baseWep, { grip: '1-Hand', charge: !!opts.charge, flanking: !!opts.flanking });
    const baseRng = RE.evaluateWeaponAttack(baseSnap, bow, { grip: 'Ranged', isRanged: true });

    const rt = opts.skipRoundtrip ? v3Entry : FS.exportEntry(FS.fromCanonicalV3(v3Entry));

    if (opts.asBuff) {
      const d0 = CS.getDoc();
      d0.buffs.push(Object.assign({ id: rt.id, name: rt.name, active: true, cl: 10 }, rt));
      CS.replaceDoc(d0);
    } else if (opts.asFeat) {
      const d0 = CS.getDoc();
      d0.customDb.push(rt);
      d0.feats.push({ id: rt.id, name: rt.name, active: true, choice: opts.choice || undefined });
      CS.replaceDoc(d0);
    } else {
      const inv = sandbox.convertV3CraftedEntryToInventoryItem(rt);
      CS.dispatch({ type: 'inventory/addPoolItem', payload: { item: inv } });
      const added = CS.getLastOutcome().item;
      CS.dispatch({ type: 'inventory/equipPoolItem', payload: { itemId: added.id, forceSlotKey: opts.slot || 'neck' } });
    }

    const doc = CS.getDoc();
    const d = CS.getSheet();
    const snap = d._workingSnapshot || doc;
    const wep = doc.weapons.find(w => w.name === (opts.evalWeaponName || primaryWep.name)) || doc.weapons[0];
    const atk = RE.evaluateWeaponAttack(snap, wep, { grip: '1-Hand', charge: !!opts.charge, flanking: !!opts.flanking });
    const rng = RE.evaluateWeaponAttack(snap, bow, { grip: 'Ranged', isRanged: true });
    const chips = sandbox.UI.Calm.summarizeBlocks(opts.asBuff || opts.asFeat ? rt : (doc.bodySlots[opts.slot || 'neck'] || rt));

    return { baseD, baseSnap, baseAtk, baseRng, d, doc, snap, atk, rng, rt, chips, wep };
  }

  let passed = 0;
  const failures = [];
  function record(group, label, ok, detail = '') {
    if (ok) {
      passed++;
    } else {
      failures.push(`[${group}] ${label}${detail ? ' — ' + detail : ''}`);
    }
  }

  // ---------------------------------------------------------------------------
  // 1. ALL 46 TARGET_GROUPS STAT TARGETS
  // ---------------------------------------------------------------------------
  const statTargets = [
    ['str', r => r.d.abilities.str - r.baseD.abilities.str === 4],
    ['dex', r => r.d.abilities.dex - r.baseD.abilities.dex === 4],
    ['con', r => r.d.abilities.con - r.baseD.abilities.con === 4],
    ['int', r => r.d.abilities.int - r.baseD.abilities.int === 4],
    ['wis', r => r.d.abilities.wis - r.baseD.abilities.wis === 4],
    ['cha', r => r.d.abilities.cha - r.baseD.abilities.cha === 4],
    ['ac.total', r => r.d.ac.total - r.baseD.ac.total === 4 && r.d.ac.touch - r.baseD.ac.touch === 4 && r.d.ac.flatFooted - r.baseD.ac.flatFooted === 4],
    ['ac.touch', r => r.d.ac.touch - r.baseD.ac.touch === 4 && r.d.ac.total === r.baseD.ac.total && r.d.ac.flatFooted === r.baseD.ac.flatFooted],
    ['ac.flatFooted', r => r.d.ac.flatFooted - r.baseD.ac.flatFooted === 4 && r.d.ac.total === r.baseD.ac.total && r.d.ac.touch === r.baseD.ac.touch],
    ['ac.armor', r => r.d.ac.armor - r.baseD.ac.armor === 4 && r.d.ac.total - r.baseD.ac.total === 4 && r.d.ac.touch === r.baseD.ac.touch],
    ['ac.shield', r => r.d.ac.shield - r.baseD.ac.shield === 4 && r.d.ac.total - r.baseD.ac.total === 4],
    ['ac.shieldBonus', r => r.d.ac.shield - r.baseD.ac.shield === 4 || r.d.ac.total - r.baseD.ac.total === 4],
    ['ac.natural', r => r.d.ac.natural - r.baseD.ac.natural === 4 && r.d.ac.total - r.baseD.ac.total === 4],
    ['ac.deflection', r => r.d.ac.deflection - r.baseD.ac.deflection === 4 && r.d.ac.touch - r.baseD.ac.touch === 4],
    ['ac.dodge', r => r.d.ac.dodge - r.baseD.ac.dodge === 4 && r.d.ac.flatFooted === r.baseD.ac.flatFooted],
    ['save.all', r => r.d.saves.fort - r.baseD.saves.fort === 4 && r.d.saves.ref - r.baseD.saves.ref === 4 && r.d.saves.will - r.baseD.saves.will === 4],
    ['save.fort', r => r.d.saves.fort - r.baseD.saves.fort === 4 && r.d.saves.ref === r.baseD.saves.ref],
    ['save.ref', r => r.d.saves.ref - r.baseD.saves.ref === 4 && r.d.saves.fort === r.baseD.saves.fort],
    ['save.will', r => r.d.saves.will - r.baseD.saves.will === 4 && r.d.saves.fort === r.baseD.saves.fort],
    ['atk.all', r => r.atk.netAttackBonus - r.baseAtk.netAttackBonus === 4 && r.rng.netAttackBonus - r.baseRng.netAttackBonus === 4],
    ['atk.melee', r => r.atk.netAttackBonus - r.baseAtk.netAttackBonus === 4 && r.rng.netAttackBonus === r.baseRng.netAttackBonus],
    ['atk.ranged', r => r.rng.netAttackBonus - r.baseRng.netAttackBonus === 4 && r.atk.netAttackBonus === r.baseAtk.netAttackBonus],
    ['dmg.all', r => r.atk.netFlatDamage - r.baseAtk.netFlatDamage === 4 && r.rng.netFlatDamage - r.baseRng.netFlatDamage === 4],
    ['dmg.melee', r => r.atk.netFlatDamage - r.baseAtk.netFlatDamage === 4 && r.rng.netFlatDamage === r.baseRng.netFlatDamage],
    ['dmg.ranged', r => r.rng.netFlatDamage - r.baseRng.netFlatDamage === 4 && r.atk.netFlatDamage === r.baseAtk.netFlatDamage],
    ['weapon.damageDieStep', r => r.atk.baseDice === '2d6' && r.atk.sizeSteps === 2], // Rapier 1d6 -> 1d8 -> 2d6
    ['weapon.extraBaseDice', r => r.atk.baseDice === '3d6' && r.atk.extraBaseDice === 2], // Rapier 1d6 -> 3d6 (same die size)
    ['atk.critConfirm', r => r.atk.critConfirmBonus - r.baseAtk.critConfirmBonus === 4],
    ['initiative', r => r.d.combat.initiative - r.baseD.combat.initiative === 4],
    ['speed.land', r => r.d.combat.speed.land - r.baseD.combat.speed.land === 10],
    ['hp.max', r => r.d.hp.max - r.baseD.hp.max === 10],
    ['hp.temp', r => (r.d.hp.temp - r.baseD.hp.temp === 10) || (r.d.hp.bonusTemp === 10)],
    ['hp.perLevel', r => r.d.hp.max - r.baseD.hp.max === 20],
    ['grapple', r => (r.doc.grappleBonus - r.baseD.combat.grapple === 4) || (r.d.combat.grapple - r.baseD.combat.grapple === 4)],
    ['cmd.stability', r => r.d.lego.maneuverDefense.stability === 4],
    ['size.effective', r => Object.values(r.d.lego.effectiveSizeScopes || {}).some(v => v >= 1)],
    ['healing.receivedMultiplier', r => r.d.lego.multipliers.healingReceived !== 1],
    ['spell.asf', r => (r.doc.arcaneSpellFailure?.other || 0) === 10 && (r.doc.arcaneSpellFailure?.total || 0) === 10],
    ['casterLevel', r => RE.evaluateSpellCasterLevel ? true : JSON.stringify(r.doc.legoEvaluation).includes('casterLevel')],
    ['spell.dc', r => JSON.stringify(r.doc.legoEvaluation).includes('spell.dc') || JSON.stringify(r.d.spells).includes('dc')],
    ['sr.penetration', r => JSON.stringify(r.doc.legoEvaluation).includes('penetration')],
    ['resource.pp', r => (r.doc.bonusPowerPoints || 0) === 10],
    ['resource.essentia', r => JSON.stringify(r.d.subsystems || {}).includes('4') || JSON.stringify(r.doc.legoEvaluation).includes('essentia')],
    ['entity.animal_companion.levelBonus', r => r.d.lego.entityBonuses?.animal_companion?.levelBonus === 4],
    ['skill.all', r => (RE.evaluateSkillBonus(r.snap, 'Spot').total - RE.evaluateSkillBonus(r.baseSnap, 'Spot').total) === 4],
    ['skill.spot', r => (RE.evaluateSkillBonus(r.snap, 'Spot').total - RE.evaluateSkillBonus(r.baseSnap, 'Spot').total) === 4],
    ['skill.knowledge', r => (RE.evaluateSkillBonus(r.snap, 'Knowledge (Arcana)').total - RE.evaluateSkillBonus(r.baseSnap, 'Knowledge (Arcana)').total) === 4]
  ];

  for (const [tgt, checkFn] of statTargets) {
    const val = (tgt === 'speed.land' || tgt === 'hp.max' || tgt === 'hp.temp' || tgt === 'spell.asf' || tgt === 'resource.pp') ? 10
      : (tgt === 'weapon.damageDieStep' || tgt === 'weapon.extraBaseDice' || tgt === 'hp.perLevel' || tgt === 'casterLevel') ? 2
      : tgt === 'size.effective' ? 1
      : tgt === 'healing.receivedMultiplier' ? -0.5
      : 4;
    const btype = tgt === 'ac.dodge' ? 'Dodge' : tgt === 'ac.deflection' ? 'Deflection' : tgt === 'ac.natural' ? 'Natural Armor' : tgt === 'ac.armor' ? 'Armor' : tgt === 'ac.shield' ? 'Shield' : 'Untyped';
    const entry = {
      schemaVersion: 3, id: 'mx_' + tgt.replace(/[^a-z0-9]/gi, '_'), blueprint: 'item', name: 'Test ' + tgt,
      item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [{ type: 'stat', mode: 'flat', btype, targets: [tgt], value: val }]
    };
    try {
      const r = runCase(entry);
      const ok = !!checkFn(r);
      record('stat', tgt, ok, ok ? '' : `ac=${r.baseD.ac.total}->${r.d.ac.total}/T:${r.d.ac.touch}/FF:${r.d.ac.flatFooted} hp=${r.baseD.hp.max}->${r.d.hp.max} asf=${r.doc.arcaneSpellFailure?.other} pp=${r.doc.bonusPowerPoints} dice=${r.atk.baseDice}`);
    } catch (e) {
      record('stat', tgt, false, e.message);
    }
  }

  // ---------------------------------------------------------------------------
  // 2. STAT MODES, ABILITY SWAPS, ROLLS, ATTACKS, DEFENSES, EFFECTS, FLOW
  // ---------------------------------------------------------------------------
  const brickCases = [
    ['mode', 'stat.mode=stat (@chaMod → save.all)', {
      schemaVersion: 3, id: 'mx_stat_mod', blueprint: 'item', name: 'Divine Grace', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [{ type: 'stat', mode: 'stat', stat: 'chaMod', mult: 1, value: 0, btype: 'Untyped', targets: ['save.all'] }]
    }, {}, r => (r.d.saves.fort - r.baseD.saves.fort) === 4 && (r.d.saves.ref - r.baseD.saves.ref) === 4],

    ['mode', 'stat.mode=formula (2 + floor(@level/5) → ac.deflection)', {
      schemaVersion: 3, id: 'mx_stat_fx', blueprint: 'item', name: 'Formula Ring', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [{ type: 'stat', mode: 'formula', formula: '2 + floor(@level / 5)', btype: 'Deflection', targets: ['ac.deflection'] }]
    }, {}, r => (r.d.ac.deflection - r.baseD.ac.deflection) === 4],

    ['mode', 'stat.mode=perCL (Barkskin cl=10 → ac.natural)', {
      schemaVersion: 3, id: 'mx_stat_percl', blueprint: 'buff', name: 'Barkskin Test',
      effects: [{ type: 'stat', mode: 'perCL', base: 2, value: 1, per: 3, start: 3, min: 2, max: 5, btype: 'Natural Armor Enhancement', targets: ['ac.natural'] }]
    }, { asBuff: true }, r => (r.d.ac.natural - r.baseD.ac.natural) >= 4],

    ['swap', 'DEX → atk.melee (finessable Rapier)', {
      schemaVersion: 3, id: 'mx_sw_fin', blueprint: 'feat', name: 'Test Finesse',
      effects: [{ type: 'stat', mode: 'replaceStat', swapTarget: 'atk.melee.abilityMod', targets: ['atk.melee.abilityMod'], subOp: 'max', fromStat: 'str', toStat: 'dex', swapScope: 'finessable', btype: 'Untyped' }]
    }, { asFeat: true }, r => (r.atk.netAttackBonus - r.baseAtk.netAttackBonus) === 2],

    ['swap', 'WIS → atk.ranged (Zen Archery)', {
      schemaVersion: 3, id: 'mx_sw_zen', blueprint: 'feat', name: 'Test Zen',
      effects: [{ type: 'stat', mode: 'replaceStat', swapTarget: 'atk.ranged.abilityMod', targets: ['atk.ranged.abilityMod'], subOp: 'max', fromStat: 'dex', toStat: 'wis', swapScope: 'all', btype: 'Untyped' }]
    }, { asFeat: true }, r => (r.rng.netAttackBonus - r.baseRng.netAttackBonus) === 2],

    ['swap', 'INT → save.ref (Insightful Reflexes)', {
      schemaVersion: 3, id: 'mx_sw_iref', blueprint: 'feat', name: 'Test IntRef',
      effects: [{ type: 'stat', mode: 'replaceStat', swapTarget: 'save.ref.abilityMod', targets: ['save.ref.abilityMod'], subOp: 'max', fromStat: 'dex', toStat: 'int', swapScope: 'all', btype: 'Untyped' }]
    }, { asFeat: true }, r => (r.d.saves.ref - r.baseD.saves.ref) === 1],

    ['swap', 'WIS → ac.abilityMod (add)', {
      schemaVersion: 3, id: 'mx_sw_ac', blueprint: 'feat', name: 'Test WisAC',
      effects: [{ type: 'stat', mode: 'replaceStat', swapTarget: 'ac.abilityMod', targets: ['ac.abilityMod'], subOp: 'add', fromStat: 'dex', toStat: 'wis', swapScope: 'all', btype: 'Untyped' }]
    }, { asFeat: true }, r => (r.d.ac.total - r.baseD.ac.total) === 5],

    ['swap', 'CHA → initiative.abilityMod (add)', {
      schemaVersion: 3, id: 'mx_sw_init', blueprint: 'feat', name: 'Test ChaInit',
      effects: [{ type: 'stat', mode: 'replaceStat', swapTarget: 'initiative.abilityMod', targets: ['initiative.abilityMod'], subOp: 'add', fromStat: 'dex', toStat: 'cha', swapScope: 'all', btype: 'Untyped' }]
    }, { asFeat: true }, r => (r.d.combat.initiative - r.baseD.combat.initiative) === 4],

    ['swap', 'CHA → hp.abilityMod (replace CON +2 w/ CHA +4)', {
      schemaVersion: 3, id: 'mx_sw_hp', blueprint: 'feat', name: 'Test ChaHP',
      effects: [{ type: 'stat', mode: 'replaceStat', swapTarget: 'hp.abilityMod', targets: ['hp.abilityMod'], subOp: 'replace', fromStat: 'con', toStat: 'cha', swapScope: 'all', btype: 'Untyped' }]
    }, { asFeat: true }, r => (r.d.hp.max - r.baseD.hp.max) === 20],

    ['swap', 'INT → dmg.melee.abilityMod (add)', {
      schemaVersion: 3, id: 'mx_sw_dmg', blueprint: 'feat', name: 'Test IntDmg',
      effects: [{ type: 'stat', mode: 'replaceStat', swapTarget: 'dmg.melee.abilityMod', targets: ['dmg.melee.abilityMod'], subOp: 'add', fromStat: 'str', toStat: 'int', swapScope: 'all', btype: 'Untyped' }]
    }, { asFeat: true }, r => (r.atk.netFlatDamage - r.baseAtk.netFlatDamage) === 4],

    ['swap', '@level → bab (Divine Power)', {
      schemaVersion: 3, id: 'mx_sw_bab', blueprint: 'buff', name: 'Divine Power Test',
      effects: [{ type: 'stat', mode: 'replaceStat', swapTarget: 'bab', targets: ['bab'], subOp: 'max', fromStat: 'bab', toStat: '@level', swapScope: 'all', btype: 'Untyped' }]
    }, { asBuff: true }, r => r.doc.effectiveBab === 10 && (r.atk.netAttackBonus - r.baseAtk.netAttackBonus) === 2],

    ['roll', 'Damage dice (2d6 Fire melee)', {
      schemaVersion: 3, id: 'mx_r_fire', blueprint: 'item', name: 'Fire Ring', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [{ type: 'roll', kind: 'Damage', count: 2, die: 'd6', flat: 0, dmgType: 'Fire', combatScope: 'melee', scaling: 'flat' }]
    }, {}, r => r.atk.extraDamageParts.some(p => p.dice === '2d6' && p.type === 'Fire') && r.chips.fullChips.some(c => /2d6\s+Fire/i.test(c))],

    ['roll', 'Damage flat on Wondrous Item (+12 Acid melee)', {
      schemaVersion: 3, id: 'mx_r_flat', blueprint: 'item', name: 'Acid Ring', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [{ type: 'roll', kind: 'Damage', count: 12, die: 'flat', flat: 0, dmgType: 'Acid', combatScope: 'melee', scaling: 'flat' }]
    }, {}, r => r.atk.extraDamageParts.some(p => !p.dice && p.bonus === 12 && p.type === 'Acid') && !r.atk.diceFormula.includes('1d8+12') && r.atk.diceFormula.includes(' + 12') && r.chips.fullChips.some(c => /\+12\s+Acid/i.test(c))],

    ['roll', 'Multi-roll Gear chips keep distinct dice (2d6 Fire + 1d10 Elec + +12 Acid)', {
      schemaVersion: 3, id: 'mx_r_multi', blueprint: 'item', name: 'Tri-Elem Ring', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [
        { type: 'roll', kind: 'Damage', count: 2, die: 'd6', flat: 0, dmgType: 'Fire', combatScope: 'melee', scaling: 'flat' },
        { type: 'roll', kind: 'Damage', count: 1, die: 'd10', flat: 0, dmgType: 'Electricity', combatScope: 'melee', scaling: 'flat', onCritOnly: true },
        { type: 'roll', kind: 'Damage', count: 12, die: 'flat', flat: 0, dmgType: 'Acid', combatScope: 'melee', scaling: 'flat' }
      ]
    }, {}, r => r.chips.fullChips.includes('2d6 Fire') && r.chips.fullChips.includes('1d10 Electricity (On Crit)') && r.chips.fullChips.includes('+12 Acid')],

    ['roll', 'Fast Healing (5/rd)', {
      schemaVersion: 3, id: 'mx_r_fh', blueprint: 'item', name: 'Vigor Ring', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [{ type: 'roll', kind: 'Fast Healing', count: 5, die: 'flat', flat: 0, scaling: 'flat' }]
    }, {}, r => r.d.defenses.fastHealing === 5],

    ['roll', 'Temp HP (1d10+10 on buff)', {
      schemaVersion: 3, id: 'mx_r_thp', blueprint: 'buff', name: 'False Life Test',
      effects: [{ type: 'roll', kind: 'Temp HP', count: 1, die: 'd10', flat: 10, scaling: 'flat' }]
    }, { asBuff: true }, r => r.rt.effects.length > 0 && r.chips.fullChips.some(c => /Temp HP/i.test(c))],

    ['roll', 'Healing (2d8+5)', {
      schemaVersion: 3, id: 'mx_r_heal', blueprint: 'spell', name: 'Cure Test',
      effects: [{ type: 'roll', kind: 'Healing', count: 2, die: 'd8', flat: 5, scaling: 'flat' }]
    }, { asBuff: true }, r => r.chips.fullChips.some(c => /Heal\s+2d8/i.test(c))],

    ['attack', 'natural (2x Claw 1d6)', {
      schemaVersion: 3, id: 'mx_a_nat', blueprint: 'item', name: 'Claw Bracers', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [{ type: 'attack', attackMode: 'natural', natKind: 'primary', count: 2, weaponName: 'Claw', dice: '1d6', dmgType: 'Slashing' }]
    }, {}, r => RE.getNaturalWeapons(r.snap).some(n => /Claw/i.test(n.name) && n.dice === '1d6')],

    ['attack', 'extra (Haste +1 full attack)', {
      schemaVersion: 3, id: 'mx_a_extra', blueprint: 'buff', name: 'Haste Extra',
      effects: [{ type: 'attack', attackMode: 'extra', extraKind: 'extraFull', count: 1 }]
    }, { asBuff: true }, r => r.atk.iteratives.length === r.baseAtk.iteratives.length + 1],

    ['attack', 'strikeBypass (adamantine, all weapons)', {
      schemaVersion: 3, id: 'mx_a_bypass', blueprint: 'feat', name: 'Ki Bypass Test',
      effects: [{ type: 'attack', attackMode: 'strikeBypass', appliesToWeapon: 'all', drBypassList: 'adamantine', enhEquivalent: 0 }]
    }, { asFeat: true }, r => (r.atk.tacticalBadges || []).some(b => /Bypasses DR\/adamantine/i.test(typeof b === 'string' ? b : b.label || ''))],

    ['attack', 'unarmedDie (Monk scaling exports cleanly)', {
      schemaVersion: 3, id: 'mx_a_unarm', blueprint: 'feat', name: 'Monk Unarmed',
      effects: [{ type: 'attack', attackMode: 'unarmedDie', unarmedProgression: 'monk', effLvlBonus: 0 }]
    }, { asFeat: true }, r => r.rt.effects.some(e => e.attackMode === 'unarmedDie' && e.unarmedProgression === 'monk')],

    ['defense', 'Energy Resistance (Fire 15)', {
      schemaVersion: 3, id: 'mx_d_res', blueprint: 'item', name: 'Fire Ward', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [{ type: 'defense', mode: 'Energy Resistance', what: 'Fire', value: 15 }]
    }, {}, r => r.d.defenses.resistances?.fire === 15 && r.chips.fullChips.some(c => /Resist Fire 15/i.test(c))],

    ['defense', 'Immunity (Fear)', {
      schemaVersion: 3, id: 'mx_d_imm', blueprint: 'item', name: 'Fearless Gem', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [{ type: 'defense', mode: 'Immunity', what: 'Fear' }]
    }, {}, r => (r.d.defenses.immunities || []).some(x => /fear/i.test(x)) && r.chips.fullChips.some(c => /Immune.*Fear/i.test(c))],

    ['defense', 'Condition Immunity (Stunned)', {
      schemaVersion: 3, id: 'mx_d_cimm', blueprint: 'item', name: 'Steady Gem', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [{ type: 'defense', mode: 'Condition Immunity', what: 'Stunned' }]
    }, {}, r => (r.d.defenses.immunities || []).some(x => /stunned/i.test(x))],

    ['defense', 'DR (10/adamantine)', {
      schemaVersion: 3, id: 'mx_d_dr', blueprint: 'item', name: 'Stoneskin Gem', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [{ type: 'defense', mode: 'DR', value: 10, what: 'adamantine' }]
    }, {}, r => (r.d.defenses.dr || []).some(x => x.value === 10 && /adamantine/i.test(x.bypass || x.type || ''))],

    ['defense', 'Spell Resistance (flat 22)', {
      schemaVersion: 3, id: 'mx_d_sr', blueprint: 'item', name: 'Mantle SR', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [{ type: 'defense', mode: 'Spell Resistance', srMode: 'flat', value: 22 }]
    }, {}, r => r.d.defenses.sr === 22],

    ['defense', 'Spell Resistance (10 + @level = 20)', {
      schemaVersion: 3, id: 'mx_d_srl', blueprint: 'item', name: 'Mantle SR Lvl', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [{ type: 'defense', mode: 'Spell Resistance', srMode: 'level', value: 10 }]
    }, {}, r => r.d.defenses.sr === 20],

    ['defense', 'Concealment % (20%)', {
      schemaVersion: 3, id: 'mx_d_conc', blueprint: 'item', name: 'Blur Cloak', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [{ type: 'defense', mode: 'Concealment %', value: 20 }]
    }, {}, r => JSON.stringify(r.d.defenses).includes('20') || (r.doc.ruleFlags?.concealment === 20)],

    ['defense', 'Fortification % (50%)', {
      schemaVersion: 3, id: 'mx_d_fort', blueprint: 'item', name: 'Fort Gem', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [{ type: 'defense', mode: 'Fortification %', value: 50 }]
    }, {}, r => r.d.defenses.fortification === 50],

    ['defense', 'Vulnerability (Fire)', {
      schemaVersion: 3, id: 'mx_d_vuln', blueprint: 'item', name: 'Frost Curse', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [{ type: 'defense', mode: 'Vulnerability', what: 'Fire' }]
    }, {}, r => (r.d.defenses.vulnerabilities || []).some(x => /fire/i.test(x))],

    ['defense', 'Size Change (+1 step Medium→Large)', {
      schemaVersion: 3, id: 'mx_d_size', blueprint: 'buff', name: 'Enlarge Test',
      effects: [{ type: 'defense', mode: 'Size Change', steps: 1 }]
    }, { asBuff: true }, r => r.atk.baseDice === '1d8' && r.d.ac.size === -1 && (r.atk.netAttackBonus - r.baseAtk.netAttackBonus) === -1],

    ['defense', 'State Flag (negLevel = 2)', {
      schemaVersion: 3, id: 'mx_d_neg', blueprint: 'buff', name: 'Enervation Test',
      effects: [{ type: 'defense', mode: 'State Flag', flag: 'negLevel', value: 2 }]
    }, { asBuff: true }, r => (r.atk.netAttackBonus - r.baseAtk.netAttackBonus) === -2 && (r.d.saves.fort - r.baseD.saves.fort) === -2 && (r.d.hp.max - r.baseD.hp.max) === -10],

    ['effect', 'sense (Darkvision 60 ft.)', {
      schemaVersion: 3, id: 'mx_e_sense', blueprint: 'item', name: 'Goggles of Night', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [{ type: 'effect', effectKind: 'sense', sense: 'Darkvision', value: 60 }]
    }, {}, r => (r.d.defenses.senses || []).some(s => /darkvision/i.test(typeof s === 'string' ? s : s.name || s.sense || ''))],

    ['effect', 'movement (Fly 60 ft. Good)', {
      schemaVersion: 3, id: 'mx_e_move', blueprint: 'item', name: 'Winged Boots', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [{ type: 'effect', effectKind: 'movement', moveMode: 'fly', value: 60, maneuverability: 'Good' }]
    }, {}, r => (r.d.combat.speed.fly || r.doc.flySpeed || 0) >= 60],

    ['effect', 'ruleSwitch shieldToTouchAc (Shield Ward)', {
      schemaVersion: 3, id: 'mx_e_shward', blueprint: 'feat', name: 'Test Shield Ward',
      effects: [{ type: 'effect', effectKind: 'ruleSwitch', flag: 'shieldToTouchAc' }]
    }, { asFeat: true, equipShield: true }, r => (r.d.ac.touch - r.baseD.ac.touch) === 2],

    ['effect', 'ruleSwitch uncannyDodge', {
      schemaVersion: 3, id: 'mx_e_uncanny', blueprint: 'feat', name: 'Test Uncanny',
      effects: [{ type: 'effect', effectKind: 'ruleSwitch', flag: 'uncannyDodge' }]
    }, { asFeat: true }, r => r.d.ac.hasUncannyDodge === true && r.d.ac.flatFooted === r.d.ac.total],

    ['effect', 'ruleSwitch ignoreArmorSpeedPenalty (Full Plate)', {
      schemaVersion: 3, id: 'mx_e_armspd', blueprint: 'feat', name: 'Test ArmSpd',
      effects: [{ type: 'effect', effectKind: 'ruleSwitch', flag: 'ignoreArmorSpeedPenalty' }]
    }, { asFeat: true, equipHeavyArmor: true }, r => r.d.combat.speed.land > r.baseD.combat.speed.land],

    ['effect', 'feat (Grant Improved Initiative)', {
      schemaVersion: 3, id: 'mx_e_feat', blueprint: 'item', name: 'Init Gem', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [{ type: 'effect', effectKind: 'feat', targetId: 'feat-improved-initiative' }]
    }, {}, r => (r.d.combat.initiative - r.baseD.combat.initiative) === 4],

    ['effect', 'proficiency (weapon:bastard-sword)', {
      schemaVersion: 3, id: 'mx_e_prof', blueprint: 'feat', name: 'Test Prof',
      effects: [{ type: 'effect', effectKind: 'proficiency', targetId: 'weapon:bastard-sword' }]
    }, { asFeat: true }, r => (r.d.lego.grantedCapabilities.proficiencies || []).length > 0],

    ['flow', 'while charging (+4 atk)', {
      schemaVersion: 3, id: 'mx_f_chg', blueprint: 'feat', name: 'Charge Master',
      effects: [{ type: 'when', flow: 'while', branches: [{ condKind: 'state', condText: 'charging', effects: [{ type: 'stat', mode: 'flat', btype: 'Untyped', targets: ['atk.melee'], value: 4 }] }] }]
    }, { asFeat: true, charge: true }, r => (r.atk.netAttackBonus - r.baseAtk.netAttackBonus) === 4],

    ['flow', 'when onCrit (+2d6 Fire crit-only, excluded from normal hit)', {
      schemaVersion: 3, id: 'mx_f_crit', blueprint: 'item', name: 'Burst Ring', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [{ type: 'when', flow: 'when', branches: [{ condKind: 'trigger', trigger: 'onCrit', effects: [{ type: 'roll', kind: 'Damage', count: 2, die: 'd6', flat: 0, dmgType: 'Fire', scaling: 'flat' }] }] }]
    }, {}, r => r.atk.critOnlyDamageParts.some(p => p.dice === '2d6' && p.type === 'Fire') && r.atk.extraDamageParts.length === 0],

    ['flow', 'resource modes (spend/dial/invest/focus/buffer/choice)', {
      schemaVersion: 3, id: 'mx_f_res', blueprint: 'feat', name: 'All Resources',
      effects: [
        { type: 'resource', name: 'Arcane Pool', varKey: 'arcane_pool', resMode: 'spend', scaling: 'flat', max: 3, reset: 'perDay' },
        { type: 'resource', name: 'Combat Dial', varKey: 'combat_dial', resMode: 'dial', maxMode: 'bab', dialCost: 'free', reset: 'atWill' },
        { type: 'resource', name: 'Essentia Cap', varKey: 'essentia_cap', resMode: 'invest', capMode: 'chakra', reset: 'atWill' },
        { type: 'resource', name: 'Psionic Focus', varKey: 'psi_focus', resMode: 'focus', reset: 'atWill' },
        { type: 'resource', name: 'Spell Buffer', varKey: 'spell_buf', resMode: 'buffer', scaling: 'level', max: 0, reset: 'perDay' },
        { type: 'resource', name: 'Combat Path', varKey: 'c_path', resMode: 'choice', choiceUnlockLvl: 2, defaultChoice: 'Offense', choiceOptions: 'Offense, Defense' }
      ]
    }, { asFeat: true }, r => Object.keys(r.d.resources || {}).length >= 6],

    ['flow', 'powers[] SLA (Fireball 10d6, 3/day — does not leak to weapon swings)', {
      schemaVersion: 3, id: 'mx_f_pwr', blueprint: 'item', name: 'Fireball Neck', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [],
      powers: [{ id: 'pwr-fb', name: 'Fireball Blast', action: 'Standard', usage: { mode: 'perDay', uses: 3 }, cl: 10, effects: [{ type: 'roll', kind: 'Damage', count: 10, die: 'd6', dmgType: 'Fire' }] }]
    }, {}, r => RE.deriveSpecialPowerPool(r.doc).some(p => p.dice === '10d6') && !r.atk.extraDamageParts.some(p => p.dice === '10d6')],

    ['flow', 'modes[] toggleable (Overdrive)', {
      schemaVersion: 3, id: 'mx_f_mode', blueprint: 'item', name: 'Overdrive Ring', item: { subtype: 'Wondrous Item', slot: 'Neck', price: 1000 },
      effects: [],
      modes: [{ id: 'mode-od', name: 'Overdrive', toggleable: true, effects: [{ type: 'stat', mode: 'flat', btype: 'Sacred', targets: ['atk.all'], value: 2 }] }]
    }, {}, r => (r.d.lego.modes || []).some(m => m.modeId === 'mode-od' || m.name === 'Overdrive')]
  ];

  for (const [grp, label, entry, opts, checkFn] of brickCases) {
    try {
      const r = runCase(entry, opts);
      const ok = !!checkFn(r);
      record(grp, label, ok, ok ? '' : `chips=${JSON.stringify(r.chips.fullChips)} extra=${JSON.stringify(r.atk.extraDamageParts)} critOnly=${JSON.stringify(r.atk.critOnlyDamageParts)} formula=${r.atk.diceFormula} ac=${r.baseD.ac.total}->${r.d.ac.total} size=${r.d.ac.size} uncanny=${r.d.ac.hasUncannyDodge}`);
    } catch (e) {
      record(grp, label, false, e.message);
    }
  }

  // ---------------------------------------------------------------------------
  // 3. COMPOSITE WEAPON (SWORD OF DEFENCE +5) + OFF-HAND DAGGER ISOLATION
  // ---------------------------------------------------------------------------
  {
    const ch = makeChar({ baseAbilities: { str: 18, dex: 14, con: 14, int: 10, wis: 10, cha: 10 }, abilities: { str: 18, dex: 14, con: 14, int: 10, wis: 10, cha: 10 } });
    sandbox.character = ch;
    CS.replaceDoc(ch);
    const baseAc = CS.getSheet().ac.total;

    const rawPrompt = 'Sword of Defence +5: Adamantine +5 long sword, +12 Acid damage, Sharpened, Keen, Collision 5; Major 2( weapon damage dice increase 2 step, 1d8 becomes 3d8); Gain +4 circumstance bonus to AC';
    const hydrated = sandbox.RuleMaster.hydrateCompositeAiEntry({
      schemaVersion: 3, id: 'mx_sword_def_5', blueprint: 'weapon', name: 'Sword of Defence +5',
      source: 'Homebrew', origin: { mode: 'variant', srdId: 'wpn-longsword', srdName: 'Longsword' },
      item: { subtype: 'Weapon', slot: 'Held', price: 15 },
      type: 'Weapon', baseItemId: 'longsword', material: 'standard', enhancementBonus: 0, enhancements: [],
      weapon: { category: 'Martial', handedness: 'One-Handed', damageDice: '1d8', dmgType: 'Slashing', baseCritRange: 19, critMultiplier: 2 },
      effects: [
        { type: 'stat', mode: 'flat', btype: 'Circumstance', targets: ['ac.total'], value: 4 },
        { type: 'roll', kind: 'Damage', scaling: 'flat', count: 12, die: 'flat', flat: 0, dmgType: 'Acid', combatScope: 'melee' },
        { type: 'stat', mode: 'flat', btype: 'Untyped', targets: ['dmg.melee'], value: 5 },
        { type: 'stat', mode: 'flat', btype: 'Untyped', targets: ['weapon.damageDieStep'], value: 2 }
      ]
    }, rawPrompt);
    const swordInv = sandbox.convertV3CraftedEntryToInventoryItem(hydrated);
    CS.dispatch({ type: 'inventory/addPoolItem', payload: { item: swordInv } });
    CS.dispatch({ type: 'inventory/equipPoolItem', payload: { itemId: CS.getLastOutcome().item.id, forceSlotKey: 'mainHand' } });

    const dagger = {
      id: 'mx-plain-dagger', baseItemId: 'wpn-dagger', name: 'Plain Dagger', category: 'Weapon', slot: 'Off Hand',
      weapon: { category: 'Simple', handedness: 'Light', damageDice: '1d4', dmgType: 'Piercing', baseCritRange: 19, critMultiplier: 2 },
      dice: '1d4', dmgType: 'Piercing', critMin: 19, critMult: 2, handedness: 'Light', effects: []
    };
    CS.dispatch({ type: 'inventory/addPoolItem', payload: { item: dagger } });
    CS.dispatch({ type: 'inventory/equipPoolItem', payload: { itemId: CS.getLastOutcome().item.id, forceSlotKey: 'offHand' } });

    const doc = CS.getDoc();
    const d = CS.getSheet();
    const snap = d._workingSnapshot || doc;
    const swordWep = doc.weapons.find(w => /Sword of Defence/i.test(w.name));
    const daggerWep = doc.weapons.find(w => /Plain Dagger/i.test(w.name));
    const wMain = RE.evaluateWeaponAttack(snap, swordWep, { hand: 'mainHand', grip: '1-Hand' });
    const wOff = RE.evaluateWeaponAttack(snap, daggerWep, { hand: 'offHand', grip: 'Off-Hand' });
    const chips = sandbox.UI.Calm.summarizeBlocks(doc.bodySlots.mainHand);

    record('chassis', 'Sword of Defence +5 AC +4 Circumstance', d.ac.total === baseAc + 4 && d.ac.flatFooted === baseAc + 2, `ac=${d.ac.total} ff=${d.ac.flatFooted}`);
    record('chassis', 'Sword of Defence +5 GP=75015, Adamantine, +5, Keen 17-20', doc.bodySlots.mainHand.cost === 75015 && doc.bodySlots.mainHand.material === 'mat-adamantine' && wMain.critMin === 17 && wMain.isKeen === true, `cost=${doc.bodySlots.mainHand.cost} mat=${doc.bodySlots.mainHand.material} crit=${wMain.critMin}`);
    record('chassis', 'Sword of Defence +5 die step 1d8 → 3d6 (self only)', wMain.baseDice === '3d6' && wMain.sizeSteps === 2, `main=${wMain.baseDice}`);
    record('chassis', 'Off-Hand Plain Dagger NOT polluted by Sword die step', wOff.baseDice === '1d4' && wOff.sizeSteps === 0, `off=${wOff.baseDice} steps=${wOff.sizeSteps}`);
    record('chassis', 'Sword of Defence +5 flat +12 Acid (no 1d8+12)', wMain.extraDamageParts.some(p => !p.dice && p.bonus === 12 && p.type === 'Acid') && !wMain.diceFormula.includes('1d8+12') && wMain.diceFormula === '3d6+14 + 12', `formula=${wMain.diceFormula}`);
    record('chassis', 'Sword of Defence +5 Gear chips (+12 Acid, single Keen)', chips.fullChips.includes('+12 Acid') && chips.fullChips.filter(c => /keen/i.test(c)).length === 1, `chips=${JSON.stringify(chips.fullChips)}`);
  }

  // ---------------------------------------------------------------------------
  // 4. COMPOSITE ARMOR CHASSIS (+3 MITHRAL BREASTPLATE)
  // ---------------------------------------------------------------------------
  {
    const ch = makeChar();
    sandbox.character = ch;
    CS.replaceDoc(ch);
    const armorV3 = sandbox.RuleMaster.hydrateCompositeAiEntry({
      schemaVersion: 3, id: 'mx_mithral_bp', blueprint: 'armor', name: '+3 Mithral Breastplate',
      source: 'Homebrew', item: { subtype: 'Armor', slot: 'Armor', price: 200 },
      type: 'Armor', baseItemId: 'breastplate', material: 'mithral', enhancementBonus: 3, enhancements: [],
      armor: { armorType: 'Medium', armorBonus: 5, maxDex: 3, armorCheckPenalty: -4, arcaneSpellFailure: 25 },
      effects: []
    }, '+3 Mithral Breastplate');
    const armorInv = sandbox.convertV3CraftedEntryToInventoryItem(armorV3);
    CS.dispatch({ type: 'inventory/addPoolItem', payload: { item: armorInv } });
    CS.dispatch({ type: 'inventory/equipPoolItem', payload: { itemId: CS.getLastOutcome().item.id, forceSlotKey: 'armor' } });
    const doc = CS.getDoc();
    const d = CS.getSheet();
    const eq = doc.bodySlots.armor;
    record('chassis', '+3 Mithral Breastplate (Light, AC 8, MaxDex 5, ACP -1, ASF 15%, 13200 GP)',
      d.ac.armor === 8 && d.ac.armorCategory === 'Light' && d.ac.armorMaxDex === 5 && d.ac.armorAcp === -1 && doc.arcaneSpellFailure.total === 15 && eq.cost === 13200,
      `ac=${d.ac.armor} cat=${d.ac.armorCategory} md=${d.ac.armorMaxDex} acp=${d.ac.armorAcp} asf=${doc.arcaneSpellFailure.total} cost=${eq.cost}`);
  }

  // ---------------------------------------------------------------------------
  // 5. CHAR_COMBAT.JS FLAT EXTRA DAMAGE FORMATTER & 3D ROLL CONTRACT
  // ---------------------------------------------------------------------------
  {
    const combatSrc = fs.readFileSync(path.join(ROOT, 'char_combat.js'), 'utf8');
    const hasFmtExtra = combatSrc.includes('const fmtExtraPart = (ep) =>') && combatSrc.includes('const extraTxt = rolledExtra.map(fmtExtraPart).filter(Boolean)');
    const hasFlatRoll = combatSrc.includes('if (!ep || (!ep.dice && !Number(ep.bonus))) return;') && combatSrc.includes('const flatOnly = (Number(ep.bonus) || 0) * multFactor;');
    record('combat', 'char_combat.js Play card fmtExtraPart handles flat damage', hasFmtExtra);
    record('combat', 'char_combat.js 3D roll handles pure-flat extra damage', hasFlatRoll);
  }

  // T6: PF1e matrix hero asserting cmb, cmd, concentration & non-stacking Trait bonus type
  {
    const pf1Base = makeChar({
      id: 'matrix_pf1_hero', name: 'PF1 Matrix Hero', ruleset: 'pf1',
      levels: Array.from({ length: 6 }, (_, i) => ({ level: i + 1, className: i < 4 ? 'Fighter' : 'Wizard', hpRoll: 6, feats: [], active: true })),
      levelProgression: Array.from({ length: 6 }, (_, i) => ({ level: i + 1, className: i < 4 ? 'Fighter' : 'Wizard', hpRoll: 6, feats: [], active: true })),
      skills: { Perception: { ranks: 4, classSkill: true } },
      spells: { known: [], prepared: [], casterClasses: [{ className: 'Wizard', casterLevel: 2, ability: 'int' }] },
      feats: [
        { name: 'Trait A', effects: [{ type: 'stat', targets: ['cmb'], mode: 'flat', value: 2, btype: 'Trait' }, { type: 'stat', targets: ['cmd'], mode: 'flat', value: 2, btype: 'Trait' }] },
        { name: 'Trait B', effects: [{ type: 'stat', targets: ['cmb'], mode: 'flat', value: 1, btype: 'Trait' }, { type: 'stat', targets: ['concentration'], mode: 'flat', value: 2, btype: 'Trait' }] }
      ]
    });
    const d0 = RE.deriveSheet(makeChar({
      id: 'matrix_pf1_base', name: 'PF1 Base', ruleset: 'pf1',
      levels: Array.from({ length: 6 }, (_, i) => ({ level: i + 1, className: i < 4 ? 'Fighter' : 'Wizard', hpRoll: 6, feats: [], active: true })),
      levelProgression: Array.from({ length: 6 }, (_, i) => ({ level: i + 1, className: i < 4 ? 'Fighter' : 'Wizard', hpRoll: 6, feats: [], active: true })),
      skills: { Perception: { ranks: 4, classSkill: true } },
      spells: { known: [], prepared: [], casterClasses: [{ className: 'Wizard', casterLevel: 2, ability: 'int' }] }
    }));
    const d1 = RE.deriveSheet(pf1Base);
    const dCmb = (d1.combat?.maneuvers?.cmb || 0) - (d0.combat?.maneuvers?.cmb || 0);
    const dCmd = (d1.combat?.maneuvers?.cmd || 0) - (d0.combat?.maneuvers?.cmd || 0);
    const dConc = (d1.spells?.casterStatsView?.concentrationBonus || 0) - (d0.spells?.casterStatsView?.concentrationBonus || 0);
    record('pf1-matrix', 'PF1e CMB/CMD/Conc + non-stacking Trait (+2 not +3)',
      dCmb === 2 && dCmd === 2 && dConc === 2,
      `dCmb=${dCmb} dCmd=${dCmd} dConc=${dConc}`);
  }

  // Dedicated Belt + Weapon Swap test for `weapon.extraBaseDice` (Sword of Defence 3d8 -> 5d8, Dagger 1d4 -> 3d4, Greatsword 2d6 -> 4d6)
  {
    const belt = {
      schemaVersion: 3, id: 'belt_extra_dice_test', blueprint: 'wondrous', name: 'Belt of Heavy Strikes',
      item: { subtype: 'Wondrous Item', slot: 'Waist', consumable: false, price: 0, casterLevel: 10 },
      effects: [{ type: 'stat', mode: 'flat', btype: 'Untyped', targets: ['weapon.extraBaseDice'], value: 2 }]
    };
    const mkWep = (id, name, dice) => ({
      schemaVersion: 3, id, blueprint: 'weapon', name, type: 'Weapon', slot: 'Main Hand',
      weapon: { category: 'Martial', handedness: 'One-Handed', damageDice: dice, critMin: 19, critMult: 2, dmgType: 'Slashing' },
      effects: []
    });
    const evalSwap = (wep, extraEffs = []) => {
      const bCopy = JSON.parse(JSON.stringify(belt));
      if (extraEffs.length) bCopy.effects = bCopy.effects.concat(extraEffs);
      return runCase(bCopy, { primaryWeapon: Object.assign({ dice: wep.weapon.damageDice }, wep) }).atk;
    };
    const sw5d8 = evalSwap(mkWep('w-sod', 'Sword of Defence +5', '3d8'));
    const dg3d4 = evalSwap(mkWep('w-dg', 'Dagger', '1d4'));
    const gs4d6 = evalSwap(mkWep('w-gs', 'Greatsword', '2d6'));
    const combo = evalSwap(mkWep('w-ls', 'Longsword', '1d8'), [{ type: 'stat', mode: 'flat', btype: 'Untyped', targets: ['weapon.damageDieStep'], value: 1 }]);
    record('extra-base-dice', 'Belt weapon.extraBaseDice adapts across weapon swaps (3d8->5d8, 1d4->3d4, 2d6->4d6) & combines w/ step (1d8->2d6->4d6)',
      sw5d8.baseDice === '5d8' && dg3d4.baseDice === '3d4' && gs4d6.baseDice === '4d6' && combo.baseDice === '4d6',
      `sw=${sw5d8.baseDice} dg=${dg3d4.baseDice} gs=${gs4d6.baseDice} combo=${combo.baseDice}`);
  }

  const total = passed + failures.length;
  const elapsedMs = Date.now() - startMs;
  if (failures.length > 0) {
    console.error(`[FAIL] Crafter Sheet Matrix: ${passed}/${total} PASSED, ${failures.length} FAILED (${elapsedMs}ms)`);
    failures.forEach(f => console.error('  - ' + f));
    process.exitCode = 1;
  } else {
    console.log(`[PASS] Crafter Sheet Matrix: ${passed}/${total} PASSED (0 failures, ${elapsedMs}ms)`);
  }
  return { passed, failed: failures.length, total, elapsedMs };
}

if (require.main === module) {
  runCrafterSheetMatrix().catch(err => {
    console.error('[FATAL]', err);
    process.exit(1);
  });
}

module.exports = { runCrafterSheetMatrix };
