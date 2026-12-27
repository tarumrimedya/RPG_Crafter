#!/usr/bin/env node
'use strict';

/**
 * Deterministic PF1e Wave 4 Primitives Test Suite (`tools/test_pf1_wave4.js`)
 * Verifies:
 *   1. P6 Kineticist Burn (nonlethal floor, Elemental Overflow, Blast scaling, Supercharge Gather Power, @burn formula)
 *   2. P6 Occultist Mental Focus morning allocation (`combat/allocateResourcePool`, overflow rejection, Resonant Powers)
 *   3. P7 Brawler Martial Flexibility (`combat/setTempFeats`, maxActive cap, non-mutating `levelProgression`/`feats`)
 *   4. P7 Medium Spirit Channeling + Influence 6 NPC-control warning (`combat/setActivePersona`, V3 effect injection)
 *   5. P7 Vigilante Dual Identity (`combat/setActivePersona`, social/vigilante toggle, Seamless Guise +20)
 *   6. P9 Hunter Animal Focus (master + companion bonuses, tier scaling) & auto-shared Teamwork Feats (Lv 3+)
 *   7. P9 Spiritualist Phantom Ectoplasmic vs Incorporeal phase toggle (nonability STR, CHA deflection AC, touch slam, DR/slashing)
 *   8. P9 Unchained Summoner Eidolon Subtypes (angel/demon overrides vs APG baseline parity)
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

function makeSandbox() {
  const sb = {
    console, Math, Date, JSON, Object, Array, String, Number, Boolean, RegExp, Set, Map, Error, TypeError,
    parseInt, parseFloat, isNaN, isFinite, Promise, setTimeout, clearTimeout,
    localStorage: { _m: {}, getItem(k) { return this._m[k] ?? null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } }
  };
  sb.window = sb;
  sb.globalThis = sb;
  sb.self = sb;
  vm.createContext(sb);
  for (const rel of ['rulesets/registry.js', 'rulesets/_d20_core.js', 'rulesets/dnd35.js', 'rulesets/pf1.js', 'srd_compendium.js', 'rule_engine.js', 'char_store.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sb, { filename: rel });
  }
  return sb;
}

function makeProgRows(className, count) {
  return Array.from({ length: count }, (_, i) => ({
    level: i + 1,
    className,
    classId: `cls-${className.toLowerCase()}`,
    active: true,
    feats: []
  }));
}

function runPf1Wave4Tests() {
  const startMs = Date.now();
  const sb = makeSandbox();
  const RE = sb.RuleEngine;
  const CS = sb.CharStore;

  let passed = 0;
  function test(name, fn) {
    try {
      fn();
      passed++;
    } catch (err) {
      throw new Error(`${name}: ${err.message}`);
    }
  }

  // 1. P6 Kineticist Burn, Nonlethal Floor, Elemental Overflow, Blast, Supercharge & @burn
  test('01. Kineticist Burn enforces nonlethal floor, Elemental Overflow, blast scaling & @burn', () => {
    const kin11 = {
      schemaVersion: 3, ruleset: 'pf1', id: 'kin11', name: 'Kinetix', level: 11, bab: 8,
      abilities: { str: 10, dex: 16, con: 18, int: 10, wis: 12, cha: 10 },
      baseAbilities: { str: 10, dex: 16, con: 18, int: 10, wis: 12, cha: 10 },
      hp: { current: 80, max: 80, baseMax: 80, nonlethal: 10, temp: 0 },
      levelProgression: makeProgRows('Kineticist', 11),
      resourcePools: { 'res-burn': 5 },
      feats: [], buffs: [], weapons: []
    };
    const burnInfo = RE.resolveKineticistBurn(kin11);
    assert.ok(burnInfo && burnInfo.active === true);
    assert.strictEqual(burnInfo.maxBurn, 7, '3 + CON 4 = 7 max burn');
    assert.strictEqual(burnInfo.currentBurn, 5);
    assert.strictEqual(burnInfo.nonlethalFloor, 55, '5 burn * Lv 11 = 55 unhealable nonlethal');
    assert.strictEqual(burnInfo.overflow.attack, 3, 'min(5, floor(11/3)) = +3 atk');
    assert.strictEqual(burnInfo.overflow.damage, 6, '3 * 2 = +6 dmg');
    assert.strictEqual(burnInfo.overflow.sizeBonusTier, 2, 'Lv 11 + 5 burn = Tier 2');
    assert.strictEqual(JSON.stringify(Array.from(burnInfo.overflow.sizeBonuses)), '[4,2,2]');
    assert.strictEqual(burnInfo.blast.physicalFormula, '6d6+10', 'ceil(11/2)=6d6 + (6+4)');
    assert.strictEqual(burnInfo.blast.energyFormula, '6d6+2', '6d6 + floor(4/2)');
    assert.strictEqual(burnInfo.gatherPowerReduction.move, 2, 'Lv 11 Supercharge move = 2');

    const ctx = RE.buildFormulaContext(kin11);
    assert.strictEqual(RE.evaluateFormula('@burn', ctx), 5, '@burn must evaluate to 5');

    const derived = RE.deriveSheet(kin11, { recalc: true });
    assert.strictEqual(derived.hp.nonlethal, 55, 'deriveSheet must clamp nonlethal >= 55');
    assert.strictEqual(derived.hp.nonlethalFloor, 55);
    assert.ok(derived.kineticist && derived.kineticist.active === true);

    // dnd35 parity: returns null cleanly
    const d35Char = Object.assign({}, kin11, { ruleset: 'dnd35' });
    assert.strictEqual(RE.resolveKineticistBurn(d35Char), null);
  });

  // 2. P6 Occultist Mental Focus allocation & overflow guard
  test('02. Occultist Mental Focus allocates via combat/allocateResourcePool and rejects overflow', () => {
    const occ6 = {
      schemaVersion: 3, ruleset: 'pf1', id: 'occ6', name: 'Occulto', level: 6, bab: 4,
      abilities: { str: 10, dex: 12, con: 12, int: 18, wis: 12, cha: 10 },
      baseAbilities: { str: 10, dex: 12, con: 12, int: 18, wis: 12, cha: 10 },
      levelProgression: makeProgRows('Occultist', 6),
      resourceAllocations: {},
      feats: [], buffs: [], weapons: []
    };
    CS.replaceDoc(occ6, { skipHistory: true, persist: false });
    const maxFocus = RE.resolveOccultistMentalFocus(occ6).maxFocus;
    assert.strictEqual(maxFocus, 10, 'Lv 6 + INT 4 = 10 focus');

    let r = CS.dispatchWithMeta({
      type: 'combat/allocateResourcePool',
      payload: { poolId: 'res-mental-focus', allocations: { abjuration: 4, transmutation: 6 }, max: maxFocus }
    });
    assert.strictEqual(r.outcome.status, 'resource_allocated');
    const afterOk = RE.resolveOccultistMentalFocus(CS.getDoc());
    assert.strictEqual(afterOk.allocatedTotal, 10);
    assert.strictEqual(afterOk.genericPool, 0);
    assert.strictEqual(afterOk.overAllocated, false);
    assert.strictEqual(afterOk.schools.abjuration.resistanceBonus, 2, '4 pts Abjuration = +2 Resistance');
    assert.strictEqual(afterOk.schools.transmutation.enhancementBonus, 4, '6 pts Transmutation = +4 Enhancement');

    // Attempt overflow 7 + 5 = 12 > 10
    r = CS.dispatchWithMeta({
      type: 'combat/allocateResourcePool',
      payload: { poolId: 'res-mental-focus', allocations: { abjuration: 7, transmutation: 5 }, max: maxFocus }
    });
    assert.strictEqual(r.outcome.status, 'allocation_exceeds_max');
    const afterFail = RE.resolveOccultistMentalFocus(CS.getDoc());
    assert.strictEqual(afterFail.schools.abjuration.points, 4, 'Prior allocation must stay intact');
    assert.strictEqual(afterFail.schools.transmutation.points, 6);
  });

  // 3. P7 Brawler Martial Flexibility temp feats (non-mutating + cap enforcement)
  test('03. Brawler Martial Flexibility manages temp feats without mutating levelProgression or feats', () => {
    const braw6 = {
      schemaVersion: 3, ruleset: 'pf1', id: 'braw6', name: 'Brawler', level: 6, bab: 6,
      abilities: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10 },
      baseAbilities: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10 },
      levelProgression: makeProgRows('Brawler', 6),
      feats: [{ id: 'feat-dodge', name: 'Dodge', category: 'Combat' }],
      buffs: [], weapons: []
    };
    CS.replaceDoc(braw6, { skipHistory: true, persist: false });

    let r = CS.dispatchWithMeta({
      type: 'combat/setTempFeats',
      payload: {
        feats: [
          { id: 'feat-imp-trip', name: 'Improved Trip', category: 'Combat' },
          { id: 'feat-power-atk', name: 'Power Attack', category: 'Combat', effects: [{ id: 'pa-test', type: 'stat', target: 'damage.melee', value: 2, bonusType: 'Untyped' }] }
        ]
      }
    });
    assert.strictEqual(r.outcome.status, 'temp_feats_set');
    assert.strictEqual(r.outcome.maxActive, 2, 'Lv 6 Brawler allows 2 temp feats');

    const st = CS.getDoc();
    assert.strictEqual(st.feats.length, 1, 'Permanent feats array must NOT be mutated');
    assert.strictEqual(st.levelProgression.length, 6, 'levelProgression must NOT be mutated');
    const effFeats = RE.getEffectiveFeats(st);
    assert.strictEqual(effFeats.length, 3, 'Effective feats = 1 permanent + 2 temporary');
    assert.ok(effFeats.some(f => f.name === 'Improved Trip' && f.temporary === true));
    assert.ok(effFeats.some(f => f.name === 'Power Attack' && f.temporary === true));

    // Attempt 3 feats at Lv 6 -> rejected
    r = CS.dispatchWithMeta({
      type: 'combat/setTempFeats',
      payload: { feats: ['Blind-Fight', 'Combat Expertise', 'Lunge'] }
    });
    assert.strictEqual(r.outcome.status, 'temp_feat_limit_exceeded');
    assert.strictEqual(CS.getDoc().tempOverlays.feats.length, 2, 'Previous 2 temp feats retained');

    // Clear temp feats
    r = CS.dispatchWithMeta({ type: 'combat/setTempFeats', payload: { clear: true } });
    assert.strictEqual(r.outcome.status, 'temp_feats_cleared');
    assert.strictEqual(RE.getEffectiveFeats(CS.getDoc()).length, 1);
  });

  // 4. P7 Medium Spirit Channeling + Influence 6 NPC-control warning
  test('04. Medium Spirit Channeling applies V3 effects and flags Influence 6 NPC control risk', () => {
    const wep = { id: 'w-sw', name: 'Longsword', type: 'Weapon', damage: '1d8', grip: '1-Hand' };
    const med4 = {
      schemaVersion: 3, ruleset: 'pf1', id: 'med4', name: 'Medium', level: 4, bab: 3,
      abilities: { str: 14, dex: 12, con: 12, int: 10, wis: 12, cha: 16 },
      baseAbilities: { str: 14, dex: 12, con: 12, int: 10, wis: 12, cha: 16 },
      levelProgression: makeProgRows('Medium', 4),
      feats: [], buffs: [], weapons: [wep]
    };
    const baseDerived = RE.deriveSheet(med4, { recalc: true });
    const baseAtk = baseDerived.combat.weapons[0].evaluated.netAttackBonus;

    CS.replaceDoc(med4, { skipHistory: true, persist: false });
    let r = CS.dispatchWithMeta({
      type: 'combat/setActivePersona',
      payload: { kind: 'medium_spirit', spirit: 'champion', influence: 0 }
    });
    assert.strictEqual(r.outcome.status, 'persona_updated');
    assert.strictEqual(r.outcome.npcControlRisk, false);

    const channeledDerived = RE.deriveSheet(CS.getDoc(), { recalc: true });
    assert.ok(channeledDerived.activePersona && channeledDerived.activePersona.spirit === 'champion');
    assert.strictEqual(channeledDerived.activePersona.spiritBonus, 2, 'Lv 4 Medium Spirit Bonus = 1 + floor(4/4) = +2');
    assert.strictEqual(channeledDerived.combat.weapons[0].evaluated.netAttackBonus, baseAtk + 2, 'Lv 4 Champion Spirit grants +2 untyped attack');

    // Push Influence to 6 and try pushing beyond 6
    CS.dispatchWithMeta({ type: 'combat/setActivePersona', payload: { influenceDelta: 6 } });
    assert.strictEqual(CS.getDoc().activePersona.influence, 6);
    assert.strictEqual(CS.getDoc().activePersona.npcControlRisk, true, 'Influence 6 flags NPC control risk');

    CS.dispatchWithMeta({ type: 'combat/setActivePersona', payload: { influenceDelta: 3 } });
    assert.strictEqual(CS.getDoc().activePersona.influence, 6, 'Influence must clamp at 6');
  });

  // 5. P7 Vigilante Dual Identity
  test('05. Vigilante Dual Identity toggles social/vigilante with +20 Seamless Guise', () => {
    const vig = {
      schemaVersion: 3, ruleset: 'pf1', id: 'vig5', name: 'Vigilante', level: 5, bab: 5,
      abilities: { str: 14, dex: 16, con: 12, int: 12, wis: 10, cha: 14 },
      baseAbilities: { str: 14, dex: 16, con: 12, int: 12, wis: 10, cha: 14 },
      levelProgression: makeProgRows('Vigilante', 5),
      feats: [], buffs: [], weapons: []
    };
    CS.replaceDoc(vig, { skipHistory: true, persist: false });
    CS.dispatchWithMeta({ type: 'combat/setActivePersona', payload: { kind: 'vigilante_identity', identity: 'social' } });
    let p = RE.resolveActivePersona(CS.getDoc());
    assert.strictEqual(p.identity, 'social');
    assert.strictEqual(p.seamlessGuiseBonus, 20);

    CS.dispatchWithMeta({ type: 'combat/setActivePersona', payload: { kind: 'vigilante_identity', identity: 'vigilante' } });
    p = RE.resolveActivePersona(CS.getDoc());
    assert.strictEqual(p.identity, 'vigilante');
    assert.strictEqual(p.seamlessGuiseBonus, 20);
  });

  // 6. P9 Hunter Animal Focus + Auto-Shared Teamwork Feats
  test('06. Hunter Animal Focus applies to master & companion and shares Teamwork feats at Lv 3+', () => {
    const hun8 = {
      schemaVersion: 3, ruleset: 'pf1', id: 'hun8', name: 'Hunter', level: 8, bab: 6,
      abilities: { str: 14, dex: 14, con: 14, int: 10, wis: 16, cha: 10 },
      baseAbilities: { str: 14, dex: 14, con: 14, int: 10, wis: 16, cha: 10 },
      levelProgression: makeProgRows('Hunter', 8),
      animalFocus: 'bull',
      feats: [
        { id: 'feat-outflank', name: 'Outflank', category: 'Teamwork' },
        { id: 'feat-pa', name: 'Power Attack', category: 'Combat' },
        { id: 'feat-precise-strike', name: 'Precise Strike', category: 'Teamwork' }
      ],
      buffs: [], weapons: []
    };
    const res = RE.resolveHunterFocus(hun8, { id: 'wolf' });
    assert.ok(res && res.active === true);
    assert.strictEqual(res.tier, 2, 'Lv 8 = Tier 2');
    assert.strictEqual(res.statBonus, 4);
    assert.strictEqual(res.skillBonus, 6);
    assert.strictEqual(res.masterBonuses[0].target, 'str');
    assert.strictEqual(res.masterBonuses[0].value, 4);
    assert.strictEqual(res.companionBonuses[0].target, 'str');
    assert.strictEqual(res.companionBonuses[0].value, 4);
    assert.strictEqual(res.teamworkShareActive, true);
    assert.strictEqual(JSON.stringify(Array.from(res.sharedTeamworkFeats)), JSON.stringify(['Outflank', 'Precise Strike']));

    assert.strictEqual(RE.resolveHunterFocus(Object.assign({}, hun8, { ruleset: 'dnd35' }), {}), null);
  });

  // 7. P9 Spiritualist Phantom Ectoplasmic vs Incorporeal
  test('07. Spiritualist Phantom toggles cleanly between Ectoplasmic and Incorporeal phases', () => {
    const spir6 = {
      schemaVersion: 3, ruleset: 'pf1', id: 'spir6', name: 'Spiritualist', level: 6, bab: 4,
      abilities: { str: 10, dex: 12, con: 12, int: 10, wis: 16, cha: 14 },
      levelProgression: makeProgRows('Spiritualist', 6),
      feats: [], buffs: [], weapons: []
    };
    const ecto = RE.resolvePhantomStats(spir6, { phase: 'ectoplasmic', emotionalFocus: 'anger' });
    assert.ok(ecto && ecto.active === true);
    assert.strictEqual(ecto.phase, 'ectoplasmic');
    assert.strictEqual(typeof ecto.abilities.str, 'number', 'Ectoplasmic phantom has physical STR');
    assert.ok(ecto.ac.naturalArmor > 0);
    assert.strictEqual(ecto.ac.deflection, 0);
    assert.strictEqual(ecto.slamAttack.damage, '1d8', 'Lv 6 Ectoplasmic slam = 1d8');
    assert.strictEqual(ecto.slamAttack.isTouch, false);
    assert.strictEqual(ecto.dr.length, 1);
    assert.strictEqual(ecto.dr[0].value, 5);
    assert.strictEqual(ecto.dr[0].bypass, 'slashing');

    const incorp = RE.resolvePhantomStats(spir6, { phase: 'incorporeal', emotionalFocus: 'despair' });
    assert.ok(incorp && incorp.active === true);
    assert.strictEqual(incorp.phase, 'incorporeal');
    assert.strictEqual(incorp.abilities.str, null, 'Incorporeal phantom has STR nonability');
    assert.strictEqual(incorp.ac.naturalArmor, 0);
    assert.strictEqual(incorp.ac.deflection, 7, 'Lv 6 Despair CHA 17 (+3) + OA table Armor Bonus (+4) = +7 deflection');
    assert.strictEqual(incorp.ac.total, incorp.ac.touch);
    assert.strictEqual(incorp.slamAttack.isTouch, true);
    assert.strictEqual(incorp.slamAttack.incorporeal, true);
    assert.strictEqual(incorp.dr.length, 0);

    assert.strictEqual(RE.resolvePhantomStats(Object.assign({}, spir6, { ruleset: 'dnd35' }), {}), null);
  });

  // 8. P9 Unchained Summoner Eidolon Subtypes vs APG baseline parity
  test('08. Unchained Eidolon Subtypes apply resistances/DR without breaking APG baseline', () => {
    const sum8 = {
      schemaVersion: 3, ruleset: 'pf1', id: 'sum8', name: 'Summoner', level: 8,
      levelProgression: makeProgRows('Summoner', 8),
      feats: []
    };
    const apg = RE.getRuleset('pf1').resolveEidolonBuilder(sum8, { baseForm: 'biped', effectiveLevel: 8, evolutions: [] });
    assert.strictEqual(apg.unchainedSubtype, null);
    assert.strictEqual(apg.stats.defenses.dr.length, 0);
    assert.strictEqual(Object.keys(apg.stats.defenses.resistances).length, 0);

    const angel = RE.getRuleset('pf1').resolveEidolonBuilder(sum8, { baseForm: 'biped', effectiveLevel: 8, unchainedSubtype: 'angel', evolutions: [] });
    assert.ok(angel.unchainedSubtype && angel.unchainedSubtype.alignment === 'NG');
    assert.strictEqual(angel.totalPool, 6, 'PU Table 1-6 Lv 8 Unchained Eidolon pool = 6');
    assert.ok(angel.stats.freeEvolutions.includes('skilled'), 'Angel subtype free evolution seeded');
    assert.strictEqual(angel.stats.defenses.resistances.acid, 10);
    assert.strictEqual(angel.stats.defenses.resistances.cold, 10);
    assert.ok(angel.stats.defenses.dr.some(d => d.value === 5 && d.bypass === 'evil'));

    const demon = RE.getRuleset('pf1').resolveEidolonBuilder(sum8, { baseForm: 'biped', effectiveLevel: 8, unchainedSubtype: 'demon', evolutions: [] });
    assert.ok(demon.unchainedSubtype && demon.unchainedSubtype.alignment === 'CE');
    assert.strictEqual(demon.stats.defenses.resistances.fire, 10);
    assert.ok(demon.stats.defenses.dr.some(d => d.value === 5 && d.bypass === 'cold iron or good'));
  });

  const elapsedMs = Date.now() - startMs;
  console.log(`   • PF1 Wave 4 tests: ${passed}/${passed} passed (${elapsedMs}ms)`);
  return { passed, elapsedMs };
}

if (require.main === module) {
  runPf1Wave4Tests();
}

module.exports = { runPf1Wave4Tests };
