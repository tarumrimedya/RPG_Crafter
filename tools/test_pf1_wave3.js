#!/usr/bin/env node
'use strict';

/**
 * Deterministic PF1e Wave 3 Primitives Test Suite (`tools/test_pf1_wave3.js`)
 * Verifies:
 *   1. P4 Hybrid Attacks: Monk Flurry of Blows (Lv1/Lv8), Magus Spell Combat (-2 atk), Firearm Touch/Misfire/Broken, Alchemist Bomb & Mutagen
 *   2. P5 Hybrid/Psychic Casting: Arcanist hybrid prepared-spontaneous + Reservoir/Potent Magic, Psychic 0% ASF & Thought Concentration (-10 vs centered), Bonus Class Spells
 *   3. P6 Replenishing Resource Pools: Grit/Panache passive threshold (`poolAtLeast:res-panache:1`), spend -> 0 turns OFF, crit/kill regain -> ON, Monk Ki Pool (+4 Dodge AC)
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

function runPf1Wave3Tests() {
  const startMs = Date.now();
  const sb = makeSandbox();
  const RE = sb.RuleEngine;
  const RS = RE.getRuleset('pf1');
  const CS = sb.CharStore;
  const pf1Cr = JSON.parse(fs.readFileSync(path.join(ROOT, 'database', 'pf1', 'srd_classes_races.json'), 'utf8'));
  const byCr = id => JSON.parse(JSON.stringify(pf1Cr.find(e => e.id === id)));

  let passed = 0;
  function test(name, fn) {
    fn();
    passed++;
  }

  // 1. P4 Flurry of Blows & Spell Combat
  test('01. Monk cab-flurry-of-blows adds extra attacks & -2 penalty at Lv1 and scales at Lv8', () => {
    const fl = byCr('cab-flurry-of-blows');
    const ev1 = RE.evaluateV3Entry(fl, { character: { activeModes: { 'cab-flurry-of-blows': 'flurry' } }, level: 1, classLevel: 1 });
    assert.strictEqual(ev1.flurryProfile.count, 1, 'Lv1 flurry = +1 extra attack');
    assert.strictEqual(ev1.flurryProfile.penalty, -2, 'flurry penalty = -2');

    const ev8 = RE.evaluateV3Entry(fl, { character: { activeModes: { 'cab-flurry-of-blows': 'flurry' } }, level: 8, classLevel: 8 });
    assert.strictEqual(ev8.flurryProfile.count, 2, 'Lv8 flurry = +2 extra attacks');

    const wep = { id: 'w-un', name: 'Unarmed Strike', type: 'Weapon', damage: '1d6', grip: '1-Hand' };
    const monk1 = {
      schemaVersion: 3, ruleset: 'pf1', id: 'mk1', level: 1, bab: 1,
      abilities: { str: 14, dex: 14, con: 12, int: 10, wis: 16, cha: 10 },
      baseAbilities: { str: 14, dex: 14, con: 12, int: 10, wis: 16, cha: 10 },
      feats: [], buffs: [], weapons: [wep],
      legoEvaluation: { attackProfiles: { flurryProfile: ev1.flurryProfile, spellCombatPenalty: 0 } }
    };
    const st = RE.evaluateWeaponAttack(monk1, wep);
    assert.strictEqual(st.iteratives.length, 2, 'Lv1 Flurry must produce 2 attacks');
    assert.strictEqual(st.netAttackBonus, 1 + 2 - 2, 'BAB 1 + STR 2 - 2 Flurry = +1');
  });

  test('02. Magus Spell Combat fullAttackCast applies -2 penalty and badge', () => {
    const scEntry = {
      id: 'cab-spell-combat', name: 'Spell Combat', type: 'ClassAbility',
      effects: [{ id: 'sc-1', type: 'carrier', carrierMode: 'fullAttackCast', atkPenalty: -2, offHandFree: true }]
    };
    const ev = RE.evaluateV3Entry(scEntry, { character: {}, level: 5, classLevel: 5 });
    assert.strictEqual(ev.spellCombatPenalty, -2);
    const scim = { id: 'w-sc', name: 'Scimitar', type: 'Weapon', damage: '1d6', grip: '1-Hand' };
    const st = RE.evaluateWeaponAttack({
      schemaVersion: 3, ruleset: 'pf1', id: 'mag5', level: 5, bab: 3,
      abilities: { str: 14, dex: 16, con: 12, int: 16, wis: 10, cha: 10 },
      baseAbilities: { str: 14, dex: 16, con: 12, int: 16, wis: 10, cha: 10 },
      feats: [], buffs: [], weapons: [scim],
      legoEvaluation: { attackProfiles: { flurryProfile: null, spellCombatPenalty: ev.spellCombatPenalty } }
    }, scim);
    assert.strictEqual(st.netAttackBonus, 3 + 2 - 2, 'BAB 3 + STR 2 - 2 Spell Combat = +3');
    assert.ok(st.tacticalBadges.some(b => /Spell Combat/i.test(b)));
  });

  // 2. P4 Firearms, Alchemist Bomb & Mutagen
  test('03. Firearm profile exposes Touch AC range, misfire, and broken -2 atk/dmg penalty', () => {
    const pistol = { id: 'w-pistol', name: 'Pistol', type: 'Weapon', isFirearm: true, range: 20, misfire: 1, damage: '1d8', grip: 'Ranged', isRanged: true };
    const profOk = RS.evaluateFirearmProfile(pistol);
    assert.strictEqual(profOk.resolvesVsTouchAc, true);
    assert.strictEqual(profOk.touchRangeLimitFt, 20);
    assert.strictEqual(profOk.misfireMax, 1);

    const brokenPistol = Object.assign({}, pistol, { broken: true });
    const profBrk = RS.evaluateFirearmProfile(brokenPistol);
    assert.strictEqual(profBrk.misfireMax, 5, 'Broken misfire expands by +4 (1 -> 5)');
    assert.strictEqual(profBrk.brokenPenalty, -2);

    const st = RE.evaluateWeaponAttack({
      schemaVersion: 3, ruleset: 'pf1', id: 'gs5', level: 5, bab: 5,
      abilities: { str: 10, dex: 16, con: 12, int: 10, wis: 14, cha: 10 },
      baseAbilities: { str: 10, dex: 16, con: 12, int: 10, wis: 14, cha: 10 },
      feats: [], buffs: [], weapons: [brokenPistol], legoEvaluation: {}
    }, brokenPistol);
    assert.strictEqual(st.netAttackBonus, 5 + 3 - 2, 'BAB 5 + DEX 3 - 2 Broken = +6');
    assert.ok(st.tacticalBadges.some(b => /Touch AC/i.test(b)));
    assert.ok(st.tacticalBadges.some(b => /Misfire 1–5/i.test(b)));
  });

  test('04. Alchemist Bomb (Lv6) & cab-mutagen (STR +4 / INT -2 / NA +2)', () => {
    const alch = {
      schemaVersion: 3, ruleset: 'pf1', id: 'al6', level: 6, bab: 4,
      abilities: { str: 10, dex: 16, con: 14, int: 18, wis: 10, cha: 10 },
      baseAbilities: { str: 10, dex: 16, con: 14, int: 18, wis: 10, cha: 10 },
      levelProgression: Array.from({ length: 6 }, (_, i) => ({ level: i + 1, className: 'Alchemist', classId: 'cls-alchemist', active: true }))
    };
    const bomb = RE.resolveAlchemistBombAttack(alch);
    assert.strictEqual(bomb.active, true);
    assert.strictEqual(bomb.dice, '3d6');
    assert.strictEqual(bomb.intMod, 4);
    assert.strictEqual(bomb.splashDmg, 7);
    assert.strictEqual(bomb.dc, 17); // 10 + 3 + 4
    assert.strictEqual(bomb.maxPerDay, 10); // 6 + 4
    assert.strictEqual(bomb.atkBonus, 8); // 4 BAB + 3 DEX + 1 Throw Anything

    const mutEv = RE.evaluateV3Entry(byCr('cab-mutagen'), { character: { activeModes: { 'cab-mutagen': 'mutagen-str' } }, level: 6, classLevel: 6 });
    const getMod = (t) => (mutEv.modifiers || []).find(m => m.target === t);
    assert.strictEqual(getMod('ability.str')?.value, 4);
    assert.strictEqual(getMod('ability.str')?.type, 'Alchemical');
    assert.strictEqual(getMod('ability.int')?.value, -2);
    assert.strictEqual(getMod('ac.natural')?.value, 2);
  });

  // 3. P5 Arcanist Hybrid Casting, Psychic Thought Penalty & Bonus Class Spells
  test('05. Arcanist Lv5 hybrid casting & Reservoir (start=5, max=8, Potent Magic boost=2)', () => {
    const arc = {
      schemaVersion: 3, ruleset: 'pf1', id: 'arc5', level: 5,
      abilities: { str: 8, dex: 14, con: 12, int: 18, wis: 10, cha: 12 },
      levelProgression: Array.from({ length: 5 }, (_, i) => ({ level: i + 1, className: 'Arcanist', classId: 'cls-arcanist', active: true })),
      poolPicks: [{ pool: 'exploit', id: 'exp-potent-magic', name: 'Potent Magic' }]
    };
    const res = RE.resolveArcanistCasting(arc);
    assert.strictEqual(res.active, true);
    assert.strictEqual(res.castModel, 'hybrid_prep_spont');
    assert.strictEqual(res.reservoir.max, 8);
    assert.strictEqual(res.reservoir.dailyStart, 5);
    assert.strictEqual(res.reservoir.boostMagnitude, 2);
    assert.strictEqual(res.spellsPerDay[1], 5); // 4 base + 1 INT bonus
    assert.strictEqual(res.spellsPerDay[2], 4); // 3 base + 1 INT bonus
  });

  test('06. Psychic casting has 0% ASF and Thought Concentration applies -10 unless centered', () => {
    const asf = RS.resolveArcaneSpellFailure([{ asf: 35, effectiveCategory: 'heavy' }], [{ tradition: 'psychic' }]);
    assert.strictEqual(asf.total, 0, 'Psychic must ignore armor/shield ASF');
    const cNormal = RS.calcConcentrationBonus({}, { cl: 6, castingAbilityMod: 4 });
    const cThought = RS.calcConcentrationBonus({}, { cl: 6, castingAbilityMod: 4, isThoughtSpell: true, centeredSelf: false });
    const cCentered = RS.calcConcentrationBonus({}, { cl: 6, castingAbilityMod: 4, isThoughtSpell: true, centeredSelf: true });
    assert.strictEqual(cNormal, 10);
    assert.strictEqual(cThought, 0, 'Un-centered Thought spell must take -10 Concentration penalty');
    assert.strictEqual(cCentered, 10, 'Centered Thought spell removes penalty');
  });

  test('07. collectBonusClassSpells unlocks Bloodline/Mystery spells by classLevel', () => {
    const sorc = {
      schemaVersion: 3, ruleset: 'pf1', id: 'sor5', level: 5,
      levelProgression: Array.from({ length: 5 }, (_, i) => ({ level: i + 1, className: 'Sorcerer', classId: 'cls-sorcerer', active: true })),
      customDb: [{
        id: 'bl-draconic', name: 'Draconic Bloodline',
        grants: [
          { grantType: 'bonusSpell', value: { spellId: 'spl-mage-armor', spellName: 'Mage Armor', spellLevel: 1, minClassLevel: 3, classId: 'cls-sorcerer' } },
          { grantType: 'bonusSpell', value: { spellId: 'spl-resist-energy', spellName: 'Resist Energy', spellLevel: 2, minClassLevel: 5, classId: 'cls-sorcerer' } },
          { grantType: 'bonusSpell', value: { spellId: 'spl-fly', spellName: 'Fly', spellLevel: 3, minClassLevel: 7, classId: 'cls-sorcerer' } }
        ]
      }]
    };
    const unlocked = RE.collectBonusClassSpells(sorc).map(s => s.spellName);
    assert.strictEqual(JSON.stringify(unlocked), JSON.stringify(['Mage Armor', 'Resist Energy']));
  });

  // 4. P6 Replenishing Grit/Panache Pool + Passive Threshold & Monk Ki Pool
  test('08. Replenishing Panache/Grit pool toggles passive Deed via poolAtLeast & clamps spend/regain', () => {
    const panacheEntry = {
      id: 'cab-panache', name: 'Panache', type: 'ClassAbility',
      effects: [{
        id: 'res-panache', type: 'resource', name: 'Panache',
        resMode: 'spend', poolKind: 'replenishing', maxFormula: 'max(1, @chaMod)',
        passiveThreshold: 1, regainTriggers: ['critical_hit', 'killing_blow']
      }]
    };
    const ch = {
      schemaVersion: 3, ruleset: 'pf1', id: 'sw3', level: 3,
      abilities: { str: 10, dex: 18, con: 12, int: 10, wis: 10, cha: 16 },
      resourcePools: { 'res-panache': 3 },
      customDb: [panacheEntry]
    };
    CS.replaceDoc(ch, { skipHistory: true, persist: false });
    assert.strictEqual(RE._evalV3Condition('poolAtLeast:res-panache:1', 'when', {}, CS.getDoc()), true, 'Deed active at 3');

    // Spend 3 down to 0
    assert.strictEqual(CS.dispatchWithMeta({ type: 'combat/adjustResourcePool', payload: { poolId: 'res-panache', op: 'spend', amount: 3, max: 3 } }).outcome.status, 'resource_adjusted');
    assert.strictEqual(CS.getDoc().resourcePools['res-panache'], 0);
    assert.strictEqual(RE._evalV3Condition('poolAtLeast:res-panache:1', 'when', {}, CS.getDoc()), false, 'Deed OFF at 0');

    // Spend below 0 refused
    assert.strictEqual(CS.dispatchWithMeta({ type: 'combat/adjustResourcePool', payload: { poolId: 'res-panache', op: 'spend', amount: 1, max: 3 } }).outcome.status, 'insufficient_resource');

    // Regain on crit/kill restores to 1 (re-activates Deed) and caps at max=3
    CS.dispatchWithMeta({ type: 'combat/adjustResourcePool', payload: { poolId: 'res-panache', op: 'regain', amount: 1, max: 3 } });
    assert.strictEqual(RE._evalV3Condition('poolAtLeast:res-panache:1', 'when', {}, CS.getDoc()), true, 'Deed ON again at 1');
    CS.dispatchWithMeta({ type: 'combat/adjustResourcePool', payload: { poolId: 'res-panache', op: 'regain', amount: 10, max: 3 } });
    assert.strictEqual(CS.getDoc().resourcePools['res-panache'], 3, 'Must cap at max=3');

    // Monk Ki Pool scaling & +4 Dodge AC mode
    const kiEv = RE.evaluateV3Entry(byCr('cab-ki-pool'), { character: { activeModes: { 'cab-ki-pool': 'ki-dodge-ac' } }, level: 6, classLevel: 6, wisMod: 3 });
    assert.strictEqual(kiEv.resources[0].max, 6, 'Monk Lv6 WIS +3 Ki Pool = floor(6/2) + 3 = 6');
    assert.strictEqual((kiEv.modifiers || []).find(m => m.target === 'ac.dodge')?.value, 4);
  });

  return { passed, elapsedMs: Date.now() - startMs };
}

if (require.main === module) {
  const res = runPf1Wave3Tests();
  console.log(`✅ PF1Wave3 tests: ${res.passed}/${res.passed} PASSED (${res.elapsedMs}ms)`);
}

module.exports = { runPf1Wave3Tests };
