#!/usr/bin/env node
'use strict';

/**
 * Deterministic PF1e APG Summoner Eidolon Evolution Pool Builder test suite.
 * Covers APG Table 2-9, pool budgets, maxAttacks cap, limb/head/tail/form prereqs,
 * repeatable 1-4 pt evolutions, Large size math & die stepping, Fast Healing repeatCost,
 * SR/DR, Merge Forms Lv 16 lock/unlock, CharStore reducers, and JSON persistence.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function runPf1EidolonTests() {
  const startMs = Date.now();
  require(path.join(ROOT, 'rulesets', '_d20_core.js'));
  require(path.join(ROOT, 'rulesets', 'registry.js'));
  const RuleEngine = require(path.join(ROOT, 'rule_engine.js'));
  require(path.join(ROOT, 'rulesets', 'pf1.js'));
  const CharStore = require(path.join(ROOT, 'char_store.js'));
  const pf1 = RuleEngine.getRuleset('pf1');
  let passed = 0;

  function check(name, fn) {
    fn();
    passed++;
  }

  function makeSummoner(level, compExtra = {}) {
    return {
      schemaVersion: 3,
      ruleset: 'pf1',
      id: `sum_lvl_${level}`,
      name: `Summoner Lv ${level}`,
      race: 'Human',
      level,
      bab: Math.floor(level * 0.75),
      abilities: { str: 10, dex: 12, con: 12, int: 10, wis: 10, cha: 18 },
      baseAbilities: { str: 10, dex: 12, con: 12, int: 10, wis: 10, cha: 18 },
      hp: { current: 40, max: 40 },
      feats: [],
      buffs: [],
      skills: [],
      weapons: [],
      bodySlots: {},
      gearPool: [],
      customDb: [],
      levelProgression: Array.from({ length: level }, (_, i) => ({
        level: i + 1, className: 'Summoner', classId: 'cls-summoner', hd: 'd8', hpGain: 5, skillPts: 2, active: true
      })),
      companions: [Object.assign({
        id: 'eid-1',
        entityKind: 'eidolon',
        type: 'eidolon',
        baseMonsterId: 'cmp-eidolon-quadruped',
        baseForm: 'quadruped',
        name: 'Kael',
        evolutions: [],
        mergeForms: false
      }, compExtra)]
    };
  }

  // 1-3: Base Evolution Pool & maxAttacks across levels (APG Table 2-9)
  check('Lv 1 pool=3 maxAttacks=3', () => {
    const r = pf1.resolveEidolonBuilder(makeSummoner(1), { baseForm: 'biped', evolutions: [] });
    assert.strictEqual(r.valid, true);
    assert.strictEqual(r.totalPool, 3);
    assert.strictEqual(r.maxAttacks, 3);
    assert.strictEqual(r.totalAttacks, 2); // biped 2 claws
  });
  check('Lv 8 pool=11 maxAttacks=4 hd=6 bab=6', () => {
    const r = pf1.resolveEidolonBuilder(makeSummoner(8), { baseForm: 'quadruped', evolutions: [] });
    assert.strictEqual(r.totalPool, 11);
    assert.strictEqual(r.maxAttacks, 4);
    assert.strictEqual(r.stats.hd, 6);
    assert.strictEqual(r.stats.bab, 6);
  });
  check('Lv 20 pool=26 maxAttacks=7 hd=15 bab=15', () => {
    const r = pf1.resolveEidolonBuilder(makeSummoner(20), { baseForm: 'serpentine', evolutions: [] });
    assert.strictEqual(r.totalPool, 26);
    assert.strictEqual(r.maxAttacks, 7);
    assert.strictEqual(r.stats.hd, 15);
    assert.strictEqual(r.stats.bab, 15);
  });

  // 4: Extra Evolution feat adds +1 pt
  check('Extra Evolution feat adds +1 pool', () => {
    const s = makeSummoner(1);
    s.feats = [{ id: 'feat-extra-evolution', name: 'Extra Evolution' }];
    const r = pf1.resolveEidolonBuilder(s, { baseForm: 'biped', evolutions: [] });
    assert.strictEqual(r.totalPool, 4);
  });

  // 5: Overspend rejection
  check('Overspend triggers EVO_POOL_EXCEEDED', () => {
    const r = pf1.resolveEidolonBuilder(makeSummoner(1), {
      baseForm: 'biped',
      evolutions: [{ id: 'ability_increase', choice: 'str' }, { id: 'ability_increase', choice: 'con' }]
    });
    assert.strictEqual(r.valid, false);
    assert(r.errors.some(e => e.code === 'EVO_POOL_EXCEEDED'));
  });

  // 6: maxAttacks cap enforced (Biped 2 free + 2 pincers = 4 > 3 at Lv 1)
  check('maxAttacks cap enforced on Lv 1', () => {
    const r = pf1.resolveEidolonBuilder(makeSummoner(3), {
      baseForm: 'biped',
      evolutions: [{ id: 'limbs_arms' }, { id: 'pincers' }]
    });
    assert.strictEqual(r.valid, false);
    assert(r.errors.some(e => e.code === 'MAX_ATTACKS_EXCEEDED'));
  });

  // 7: Quadruped buying 1st bite upgrades free bite to 1.5x Str without adding attack count
  check('Quadruped bite upgrade uses 1.5x Str and adds 0 attacks', () => {
    const r = pf1.resolveEidolonBuilder(makeSummoner(1), { baseForm: 'quadruped', evolutions: [{ id: 'bite' }] });
    assert.strictEqual(r.valid, true);
    assert.strictEqual(r.totalAttacks, 1);
    const bite = r.stats.attacks.find(a => a.name === 'Bite');
    assert.strictEqual(bite.damageBonus, 3); // Str 14 (+2) * 1.5 = +3
  });

  // 8: Extra bite/gore without head rejected
  check('Second Gore without extra Head rejected', () => {
    const r = pf1.resolveEidolonBuilder(makeSummoner(8), { baseForm: 'biped', evolutions: [{ id: 'gore' }, { id: 'gore' }] });
    assert.strictEqual(r.valid, false);
    assert(r.errors.some(e => e.code === 'HEAD_REQUIRED'));
  });

  // 9: Extra Head allows Gore + extra Bite
  check('Extra Head unlocks extra Gore/Bite', () => {
    const r = pf1.resolveEidolonBuilder(makeSummoner(8), { baseForm: 'quadruped', evolutions: [{ id: 'head' }, { id: 'gore' }] });
    assert.strictEqual(r.valid, true);
    assert.strictEqual(r.totalAttacks, 2);
  });

  // 10: Biped free claws occupies its free arms pair -> Pincers needs Limbs (Arms)
  check('Pincers on Biped without extra Limbs (Arms) fails', () => {
    const r = pf1.resolveEidolonBuilder(makeSummoner(8), { baseForm: 'biped', evolutions: [{ id: 'pincers' }] });
    assert.strictEqual(r.valid, false);
    assert(r.errors.some(e => e.code === 'LIMBS_REQUIRED'));
  });

  // 11: Quadruped allows Claws on free leg pair
  check('Quadruped allows Claws on free leg pair', () => {
    const r = pf1.resolveEidolonBuilder(makeSummoner(1), { baseForm: 'quadruped', evolutions: [{ id: 'claws' }] });
    assert.strictEqual(r.valid, true);
    assert.strictEqual(r.totalAttacks, 3);
  });

  // 12: Serpentine rejects Pounce (form-locked) & allows Mount
  check('Pounce restricted to Quadruped; Mount allowed on Serpentine', () => {
    const bad = pf1.resolveEidolonBuilder(makeSummoner(4), { baseForm: 'serpentine', evolutions: [{ id: 'pounce' }] });
    assert.strictEqual(bad.valid, false);
    assert(bad.errors.some(e => e.code === 'INVALID_FORM'));
    const ok = pf1.resolveEidolonBuilder(makeSummoner(4), { baseForm: 'serpentine', evolutions: [{ id: 'mount' }] });
    assert.strictEqual(ok.valid, true);
  });

  // 13: Rake on Quadruped does NOT count against maxAttacks (APG p.62)
  check('Rake exempt from maxAttacks cap', () => {
    const r = pf1.resolveEidolonBuilder(makeSummoner(4), {
      baseForm: 'quadruped',
      evolutions: [{ id: 'claws' }, { id: 'claws' }, { id: 'rake' }] // 1 + 2 + 2 = 5 > 4 if rake counted; claws x2=4+bite=5 fails
    });
    assert(r.errors.some(e => e.code === 'MAX_ATTACKS_EXCEEDED'));
    const ok = pf1.resolveEidolonBuilder(makeSummoner(4), {
      baseForm: 'quadruped',
      evolutions: [{ id: 'claws' }, { id: 'rake' }] // 1 bite + 2 claws = 3/4, rake adds 0
    });
    assert.strictEqual(ok.valid, true);
    assert.strictEqual(ok.totalAttacks, 3);
  });

  // 14: Rend requires Claws; Trip requires Bite; Wing Buffet requires Flight; Blindsight requires Blindsense
  check('Prerequisite evolutions enforced (rend/trip/wing_buffet/blindsight)', () => {
    assert(pf1.resolveEidolonBuilder(makeSummoner(8), { baseForm: 'quadruped', evolutions: [{ id: 'rend' }] }).errors.some(e => e.code === 'MISSING_PREREQ'));
    assert(pf1.resolveEidolonBuilder(makeSummoner(4), { baseForm: 'biped', evolutions: [{ id: 'trip' }] }).errors.some(e => e.code === 'MISSING_PREREQ'));
    assert(pf1.resolveEidolonBuilder(makeSummoner(8), { baseForm: 'biped', evolutions: [{ id: 'wing_buffet' }] }).errors.some(e => e.code === 'MISSING_PREREQ'));
    assert(pf1.resolveEidolonBuilder(makeSummoner(12), { baseForm: 'biped', evolutions: [{ id: 'blindsight' }] }).errors.some(e => e.code === 'MISSING_PREREQ'));
  });

  // 15: Level-gated evolutions (Large Lv 8, Flight Lv 5, SR Lv 9, DR 2nd pick Lv 12)
  check('Level gates enforced for Large, Flight, SR, DR', () => {
    assert(pf1.resolveEidolonBuilder(makeSummoner(7), { baseForm: 'quadruped', evolutions: [{ id: 'large' }] }).errors.some(e => e.code === 'MIN_LEVEL'));
    assert(pf1.resolveEidolonBuilder(makeSummoner(4), { baseForm: 'biped', evolutions: [{ id: 'flight' }] }).errors.some(e => e.code === 'MIN_LEVEL'));
    assert(pf1.resolveEidolonBuilder(makeSummoner(8), { baseForm: 'biped', evolutions: [{ id: 'spell_resistance' }] }).errors.some(e => e.code === 'MIN_LEVEL'));
    assert(pf1.resolveEidolonBuilder(makeSummoner(11), { baseForm: 'biped', evolutions: [{ id: 'damage_reduction' }, { id: 'damage_reduction' }] }).errors.some(e => e.code === 'EVOLUTION_CAP'));
  });

  // 16: Repeatable Improved Natural Armor cap = 1 + floor(lvl/5)
  check('Improved Natural Armor repeatable cap', () => {
    const ok = pf1.resolveEidolonBuilder(makeSummoner(8), { baseForm: 'quadruped', evolutions: [{ id: 'improved_natural_armor' }, { id: 'improved_natural_armor' }] });
    assert.strictEqual(ok.valid, true);
    const bad = pf1.resolveEidolonBuilder(makeSummoner(8), { baseForm: 'quadruped', evolutions: [{ id: 'improved_natural_armor' }, { id: 'improved_natural_armor' }, { id: 'improved_natural_armor' }] });
    assert.strictEqual(bad.valid, false);
    assert(bad.errors.some(e => e.code === 'EVOLUTION_CAP'));
  });

  // 17: Fast Healing repeatCost (4 first, 2 each extra up to 5)
  check('Fast Healing uses 4pt first + 2pt repeatCost', () => {
    const r = pf1.resolveEidolonBuilder(makeSummoner(12), {
      baseForm: 'biped',
      evolutions: [{ id: 'fast_healing' }, { id: 'fast_healing' }, { id: 'fast_healing' }]
    });
    assert.strictEqual(r.valid, true);
    assert.strictEqual(r.spentPoints, 8); // 4 + 2 + 2
    assert.strictEqual(r.stats.defenses.fastHealing, 3);
  });

  // 18: Large Quadruped Lv 8 full derived math & die stepping
  check('Lv 8 Large Quadruped derived math (HP/AC/Saves/CMB/CMD/Dice)', () => {
    const s = makeSummoner(8);
    const r = pf1.resolveEidolonBuilder(s, {
      baseForm: 'quadruped',
      evolutions: [
        { id: 'large' },
        { id: 'pounce' },
        { id: 'claws' },
        { id: 'improved_natural_armor' },
        { id: 'improved_natural_armor' },
        { id: 'trip' },
        { id: 'skilled', choice: 'Perception' }
      ]
    });
    assert.strictEqual(r.valid, true);
    assert.strictEqual(r.spentPoints, 11);
    assert.strictEqual(r.totalPool, 11);
    assert.strictEqual(r.totalAttacks, 3);
    assert.strictEqual(r.stats.size, 'Large');
    assert.strictEqual(r.stats.reach, 5); // APG RAW: Large Quadruped (long) stays 5 ft reach
    const bipLarge = pf1.resolveEidolonBuilder(s, { baseForm: 'biped', evolutions: [{ id: 'large' }] });
    assert.strictEqual(bipLarge.stats.reach, 10); // Large Biped (tall) gets 10 ft reach
    assert.strictEqual(r.stats.abilities.str, 25);
    assert.strictEqual(r.stats.abilities.dex, 15);
    assert.strictEqual(r.stats.abilities.con, 17);
    assert.strictEqual(r.stats.hp.max, 51);
    assert.strictEqual(r.stats.ac.total, 25);
    assert.strictEqual(r.stats.ac.touch, 11);
    assert.strictEqual(r.stats.ac.flatFooted, 23);
    assert.strictEqual(r.stats.saves.fort, 8);
    assert.strictEqual(r.stats.saves.ref, 7);
    assert.strictEqual(r.stats.saves.will, 2);
    assert.strictEqual(r.stats.cmb, 14);
    assert.strictEqual(r.stats.cmd, 26);
    assert.strictEqual(r.stats.attacks.find(a => a.name === 'Bite').dice, '1d8');
    assert.strictEqual(r.stats.attacks.find(a => a.name === 'Claws').dice, '1d6');
  });

  // 19: Spell Resistance (11 + effLvl) & DR 10/alignment at Lv 12
  check('SR = 11 + level & DR 10/alignment at Lv 12', () => {
    const r = pf1.resolveEidolonBuilder(makeSummoner(12), {
      baseForm: 'biped',
      evolutions: [{ id: 'spell_resistance' }, { id: 'damage_reduction' }, { id: 'damage_reduction' }]
    });
    assert.strictEqual(r.valid, true);
    assert.strictEqual(r.spentPoints, 9); // SR 4 + DR 3 + DR upgrade 2
    assert.strictEqual(r.stats.defenses.sr, 23);
    assert.deepStrictEqual(r.stats.defenses.dr, [{ value: 10, bypass: 'alignment', source: 'Evolution' }]);
  });

  // 20: Flight speed scaling (30 base, +20 per extra) & Limbs (Legs) land speed (+10)
  check('Flight and Limbs (Legs) speed scaling', () => {
    const r = pf1.resolveEidolonBuilder(makeSummoner(8), {
      baseForm: 'biped',
      evolutions: [{ id: 'flight' }, { id: 'flight' }, { id: 'limbs_legs' }]
    });
    assert.strictEqual(r.valid, true);
    assert.strictEqual(r.stats.speed.fly, 50);
    assert.strictEqual(r.stats.speed.land, 40);
  });

  // 21: Energy Attacks adds suffix to all natural attacks
  check('Energy Attacks appends +1d6 energy to attacks', () => {
    const r = pf1.resolveEidolonBuilder(makeSummoner(5), {
      baseForm: 'biped',
      evolutions: [{ id: 'energy_attacks', choice: 'Cold' }]
    });
    assert.strictEqual(r.valid, true);
    assert(/\+ 1d6 Cold$/.test(r.stats.attacks[0].damageText));
  });

  // 22: Ability Increase cap per ability (1 + floor(lvl/6))
  check('Ability Increase per-ability cap enforced', () => {
    const ok = pf1.resolveEidolonBuilder(makeSummoner(6), {
      baseForm: 'biped',
      evolutions: [{ id: 'ability_increase', choice: 'str' }, { id: 'ability_increase', choice: 'str' }]
    });
    assert.strictEqual(ok.valid, true);
    assert.strictEqual(ok.stats.abilities.str, 16 + 2 + 4); // Lv 6 strDex=+2 + two Ability Increases (+4)
    const bad = pf1.resolveEidolonBuilder(makeSummoner(5), {
      baseForm: 'biped',
      evolutions: [{ id: 'ability_increase', choice: 'str' }, { id: 'ability_increase', choice: 'str' }]
    });
    assert.strictEqual(bad.valid, false);
    assert(bad.errors.some(e => e.code === 'EVOLUTION_CAP'));
  });

  // 23: Merge Forms locked < 16, unlocked >= 16
  check('Merge Forms locked at Lv 15, unlocked at Lv 16', () => {
    const lv15 = pf1.resolveEidolonBuilder(makeSummoner(15, { mergeForms: true }), { baseForm: 'biped', mergeForms: true, evolutions: [] });
    assert.strictEqual(lv15.mergeForms.unlocked, false);
    assert.strictEqual(lv15.mergeForms.active, false);
    const lv16 = pf1.resolveEidolonBuilder(makeSummoner(16, { mergeForms: true }), { baseForm: 'biped', mergeForms: true, evolutions: [] });
    assert.strictEqual(lv16.mergeForms.unlocked, true);
    assert.strictEqual(lv16.mergeForms.active, true);
    assert.strictEqual(lv16.mergeForms.maxRoundsPerDay, 16);
  });

  // 24: CharStore reducers (updateEvolutions valid/invalid + toggleMergeForms lock/unlock)
  check('CharStore companion/updateEvolutions & toggleMergeForms reducers', () => {
    CharStore.replaceDoc(makeSummoner(8));
    CharStore.dispatch({
      type: 'companion/updateEvolutions',
      payload: { compId: 'eid-1', baseForm: 'quadruped', evolutions: [{ id: 'large' }, { id: 'pounce' }] }
    });
    assert.strictEqual(CharStore.getLastOutcome().status, 'eidolon_evolutions_updated');
    assert.strictEqual(CharStore.getDoc().companions[0].evolutions.length, 2);

    // Invalid overspend must NOT mutate doc
    CharStore.dispatch({
      type: 'companion/updateEvolutions',
      payload: { compId: 'eid-1', baseForm: 'quadruped', evolutions: [{ id: 'large' }, { id: 'blindsight' }, { id: 'breath_weapon' }] }
    });
    assert.strictEqual(CharStore.getLastOutcome().status, 'invalid_evolutions');
    assert.strictEqual(CharStore.getDoc().companions[0].evolutions.length, 2);

    // Locked merge forms at Lv 8 must NOT mutate doc
    CharStore.dispatch({ type: 'companion/toggleMergeForms', payload: { compId: 'eid-1', active: true } });
    assert.strictEqual(CharStore.getLastOutcome().status, 'merge_forms_locked');
    assert.strictEqual(CharStore.getDoc().companions[0].mergeForms, false);

    // Unlocked merge forms at Lv 16
    CharStore.replaceDoc(makeSummoner(16));
    CharStore.dispatch({ type: 'companion/toggleMergeForms', payload: { compId: 'eid-1', active: true } });
    assert.strictEqual(CharStore.getLastOutcome().status, 'merge_forms_toggled');
    assert.strictEqual(CharStore.getDoc().companions[0].mergeForms, true);
    assert.strictEqual(CharStore.getSheet().companions.mergedEidolon?.compId, 'eid-1');
  });

  // 25: JSON round-trip persistence preserves baseForm, evolutions, mergeForms
  check('JSON round-trip preserves Eidolon state cleanly', () => {
    const doc = makeSummoner(16, {
      evolutions: [{ id: 'large' }, { id: 'flight' }, { id: 'skilled', choice: 'Stealth' }],
      mergeForms: true
    });
    const reloaded = JSON.parse(JSON.stringify(doc));
    const sh = RuleEngine.deriveSheet(reloaded);
    const comp = sh.companions.list[0];
    assert.strictEqual(comp.baseForm, 'quadruped');
    assert.strictEqual(comp.evolutions.length, 3);
    assert.strictEqual(comp.mergeForms.active, true);
    assert.strictEqual(comp.size, 'Large');
    assert.strictEqual(comp.speed.fly, 30);
    assert.strictEqual(sh.companions.mergedEidolon.maxRoundsPerDay, 16);
  });

  // 26: Golden fixture pf1_07 validates cleanly & RuleEngine honors explicit effectiveLevel
  check('Explicit effectiveLevel override honored for Eidolon', () => {
    const r = RuleEngine.calculateCompanionStats(makeSummoner(10), {
      id: 'eid-x', entityKind: 'eidolon', baseForm: 'biped', effectiveLevel: 4, evolutions: []
    });
    assert.strictEqual(r.effectiveLevel, 4);
    assert.strictEqual(r.evolutionPool, 7);
  });

  // 27: Non-PF1 ruleset parity (default ruleset has resolveEidolonBuilder === null)
  check('default non-PF1 ruleset keeps resolveEidolonBuilder === null', () => {
    const otherId = Object.keys(RuleEngine.rulesets || {}).find(k => k !== 'pf1');
    assert(otherId, 'Expected a non-PF1 ruleset registered');
    assert.strictEqual(RuleEngine.rulesets[otherId].resolveEidolonBuilder, null);
  });

  // 28: Catalog provides live disabledReason when unavailable
  check('Catalog exposes disabledReason for locked evolutions', () => {
    const r = pf1.resolveEidolonBuilder(makeSummoner(2), { baseForm: 'biped', evolutions: [] });
    const large = r.catalog.find(c => c.id === 'large');
    assert.strictEqual(large.canAdd, false);
    assert(/Lv 8/i.test(large.disabledReason));
  });

  // 29-33: Carbon Round 1 P1 regression locks
  check('Head limit blocks 2 Bites on 1-headed Quadruped/Serpentine', () => {
    const r = pf1.resolveEidolonBuilder(makeSummoner(8), { baseForm: 'quadruped', evolutions: [{ id: 'bite' }, { id: 'bite' }] });
    assert.strictEqual(r.valid, false);
    assert(r.errors.some(e => e.code === 'HEAD_REQUIRED'));
  });
  check('Tail limit blocks combined tail_slap + sting exceeding tails', () => {
    const b = pf1.resolveEidolonBuilder(makeSummoner(8), { baseForm: 'biped', evolutions: [{ id: 'tail' }, { id: 'tail_slap' }, { id: 'sting' }] });
    assert.strictEqual(b.valid, false);
    assert(b.errors.some(e => e.code === 'TAIL_REQUIRED'));
    const s = pf1.resolveEidolonBuilder(makeSummoner(8), { baseForm: 'serpentine', evolutions: [{ id: 'tail_slap' }] });
    assert.strictEqual(s.valid, false);
    assert(s.errors.some(e => e.code === 'TAIL_REQUIRED'));
  });
  check('DR (Lv 9+) and Fast Healing (Lv 11+) minLevel enforced', () => {
    assert(pf1.resolveEidolonBuilder(makeSummoner(4), { baseForm: 'biped', evolutions: [{ id: 'damage_reduction' }] }).errors.some(e => e.code === 'MIN_LEVEL'));
    assert(pf1.resolveEidolonBuilder(makeSummoner(1), { baseForm: 'biped', evolutions: [{ id: 'fast_healing' }] }).errors.some(e => e.code === 'MIN_LEVEL'));
  });
  check('Resistances emit lowercase numeric map for spine compatibility', () => {
    const r = pf1.resolveEidolonBuilder(makeSummoner(12), { baseForm: 'biped', evolutions: [{ id: 'resistance', choice: 'Fire' }] });
    assert.strictEqual(r.valid, true);
    assert.deepStrictEqual(r.stats.defenses.resistances, { fire: 15 });
  });
  check('companion/bind rejects invalid evolutions and gates mergeForms < Lv 16', () => {
    CharStore.replaceDoc(makeSummoner(1));
    CharStore.dispatch({
      type: 'companion/bind',
      payload: { entityKind: 'eidolon', baseMonsterId: 'cmp-eidolon-biped', baseForm: 'biped', name: 'Bad', evolutions: [{ id: 'large' }, { id: 'blindsight' }], mergeForms: true }
    });
    assert.strictEqual(CharStore.getLastOutcome().status, 'invalid_evolutions');
    CharStore.dispatch({
      type: 'companion/bind',
      payload: { entityKind: 'eidolon', baseMonsterId: 'cmp-eidolon-biped', baseForm: 'biped', name: 'Locked', evolutions: [], mergeForms: true }
    });
    assert.strictEqual(CharStore.getLastOutcome().status, 'companion_bound');
    assert.strictEqual(CharStore.getDoc().companions[0].mergeForms, false);
  });
  check('resolveEidolonBuilder uses Summoner class level on multiclass chars', () => {
    const mc = makeSummoner(4);
    mc.level = 8;
    mc.levelProgression.push(
      { level: 5, className: 'Fighter', classId: 'cls-fighter', hd: 'd10', hpGain: 6, skillPts: 2, active: true },
      { level: 6, className: 'Fighter', classId: 'cls-fighter', hd: 'd10', hpGain: 6, skillPts: 2, active: true },
      { level: 7, className: 'Fighter', classId: 'cls-fighter', hd: 'd10', hpGain: 6, skillPts: 2, active: true },
      { level: 8, className: 'Fighter', classId: 'cls-fighter', hd: 'd10', hpGain: 6, skillPts: 2, active: true }
    );
    const r = pf1.resolveEidolonBuilder(mc, { baseForm: 'biped', evolutions: [] });
    assert.strictEqual(r.effectiveLevel, 4);
    assert.strictEqual(r.totalPool, 7);
  });

  return { passed, elapsedMs: Date.now() - startMs };
}

if (require.main === module) {
  const res = runPf1EidolonTests();
  console.log(`✅ PF1e Eidolon Builder tests: ${res.passed}/${res.passed} PASSED (${res.elapsedMs}ms)`);
}

module.exports = { runPf1EidolonTests };
