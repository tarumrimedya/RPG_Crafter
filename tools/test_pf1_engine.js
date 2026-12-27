#!/usr/bin/env node
'use strict';

/**
 * Deterministic PF1e (OGL 1.0a) RAW Engine Test Suite (`tools/test_pf1_engine.js`)
 * Covers all 20 PF1-1 verification categories across 48 distinct named test cases
 * (zero network, zero LLM tokens).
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
  const scripts = [
    'rulesets/registry.js',
    'rulesets/_d20_core.js',
    'rulesets/dnd35.js',
    'rulesets/pf1.js',
    'srd_compendium.js',
    'rule_engine.js',
    'char_store.js'
  ];
  for (const rel of scripts) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sb, { filename: rel });
  }
  return sb;
}

function basePf1Char(overrides = {}) {
  return Object.assign({
    schemaVersion: 3,
    ruleset: 'pf1',
    id: 'pf1_test_char',
    name: 'Valeros Probe',
    race: 'Human',
    size: 'Medium',
    alignment: 'NG',
    level: 1,
    bab: 1,
    baseSpeed: 30,
    abilities: { str: 16, dex: 14, con: 14, int: 12, wis: 10, cha: 10 },
    baseAbilities: { str: 16, dex: 14, con: 14, int: 12, wis: 10, cha: 10 },
    hp: { current: 12, max: 12, baseMax: 10, conBonusHp: 2, temp: 0, nonlethal: 0 },
    skills: [],
    feats: [],
    traits: [],
    buffs: [],
    weapons: [],
    bodySlots: {},
    gearPool: [],
    customEntries: {},
    customDb: [],
    spellcasting: { cl: 1, ability: 'int', preparedSpells: [], divineSpells: [], knownSpells: [], preparedSlots: [], divineSlots: [], spontaneousSlots: [] },
    tactical: {},
    levelProgression: []
  }, overrides);
}

function runPf1EngineTests() {
  const startMs = Date.now();
  const sb = makeSandbox();
  const RE = sb.RuleEngine;
  const RS = RE.getRuleset('pf1');
  const Reg = sb.RulesetRegistry;
  const CS = sb.CharStore;
  const SC = sb.SrdCompendium;
  let passed = 0;

  function test(name, fn) {
    fn();
    passed++;
  }

  // 0. Manifest & Assistant Guardrails
  test('01. pf1.status is active with neutral OGL §7 labels in PF1-4', () => {
    assert.strictEqual(Reg.isActive('pf1'), true);
    const m = Reg.getManifest('pf1');
    assert.strictEqual(m.status, 'active');
    assert.strictEqual(m.name, 'PF1e');
    assert.strictEqual(m.fullName, 'PF1e (OGL 1.0a)');
    assert.strictEqual(m.shortLabel, 'PF1');
  });

  test('02. PF1Ruleset.assistant contains zero "3.5" or "d20srd" strings', () => {
    const blob = [JSON.stringify(RS.assistant), RS.assistant.stackingSummary(), RS.assistant.actionEconomySummary()].join(' ');
    assert.strictEqual(/3\.5/.test(blob), false, 'Found forbidden "3.5" in PF1Ruleset.assistant');
    assert.strictEqual(/d20srd/i.test(blob), false, 'Found forbidden "d20srd" in PF1Ruleset.assistant');
  });

  // 1. 35 Skills & Absence of 3.5e-only skills
  test('03. PF1 defines exactly 35 CRB skills', () => {
    assert.strictEqual(RS.skills.length, 35);
    const names = new Set(RS.skills.map(s => s[0]));
    for (const pf1Only of ['Acrobatics', 'Fly', 'Linguistics', 'Perception', 'Stealth', 'Knowledge (Arcana)']) {
      assert(names.has(pf1Only), `Missing PF1 skill: ${pf1Only}`);
    }
  });

  test('04. PF1 omits 3.5e-only skills (Spot, Listen, Tumble, Hide, Move Silently, Use Rope, Concentration)', () => {
    const names = new Set(RS.skills.map(s => s[0]));
    for (const dnd35Only of ['Spot', 'Listen', 'Tumble', 'Hide', 'Move Silently', 'Use Rope', 'Concentration', 'Search', 'Open Lock']) {
      assert(!names.has(dnd35Only), `Forbidden 3.5e skill present in PF1: ${dnd35Only}`);
    }
  });

  // 2. +3 Trained Class Skill Bonus
  test('05. Trained class skill grants +3 bonus with >= 1 rank', () => {
    const ch = basePf1Char({ skills: [{ key: 'perception', name: 'Perception', ability: 'WIS', ranks: 1, classSkill: true }] });
    assert.strictEqual(RE.deriveSheet(ch).skillsView[0].total, 4);
  });

  test('06. Untrained class skill (0 ranks) and cross-class skill grant no +3 bonus', () => {
    const ch = basePf1Char({
      skills: [
        { key: 'stealth', name: 'Stealth', ability: 'DEX', ranks: 0, classSkill: true },
        { key: 'acrobatics', name: 'Acrobatics', ability: 'DEX', ranks: 1, classSkill: false }
      ]
    });
    const sh = RE.deriveSheet(ch);
    assert.strictEqual(sh.skillsView.find(s => s.key === 'stealth').total, 2);
    assert.strictEqual(sh.skillsView.find(s => s.key === 'acrobatics').total, 3);
  });

  // 3. Skill Economy
  test('07. Skill rank cap equals level and cost is 1 pt/rank for all skills', () => {
    assert.strictEqual(RS.calcMaxSkillRanks(5, true), 5);
    assert.strictEqual(RS.calcMaxSkillRanks(5, false), 5);
    assert.strictEqual(RS.calcSkillPointCost(true), 1);
    assert.strictEqual(RS.calcSkillPointCost(false), 1);
  });

  test('08. Level 1 skill points do NOT multiply by 4 and Swim ACP is 1x', () => {
    assert.strictEqual(RS.calcLevelSkillPoints(4, 2, 0, true), 6);
    assert.strictEqual(RS.calcLevelSkillPoints(4, 2, 1, false), 7);
    assert.strictEqual(RS.skillModel.hasConsolidationToggle, false);
    assert.strictEqual(RE.computeSkillAcp({ key: 'swim', name: 'Swim', acp: true }, basePf1Char({ acBreakdown: { acp: -3 } })), -3);
  });

  // 4. CMB / CMD
  test('09. Medium CMB uses STR and CMD carries Deflection, Dodge, and Insight', () => {
    const med = RS.resolveCombatManeuvers(basePf1Char(), { bab: 5, strMod: 3, dexMod: 2, sizeKey: 'Medium', acBonuses: { deflection: 2, dodge: 1, insight: 1 } });
    assert.strictEqual(med.cmb, 8);
    assert.strictEqual(med.cmd, 24);
  });

  test('10. Flat-Footed CMD drops Dodge and positive DEX while keeping Deflection/Insight', () => {
    const med = RS.resolveCombatManeuvers(basePf1Char(), { bab: 5, strMod: 3, dexMod: 2, sizeKey: 'Medium', acBonuses: { deflection: 2, dodge: 1, insight: 1 } });
    assert.strictEqual(med.cmdFlatFooted, 21);
  });

  test('11. Tiny creature automatically uses DEX for CMB with -2 size modifier', () => {
    const tiny = RS.resolveCombatManeuvers(basePf1Char(), { bab: 2, strMod: -2, dexMod: 4, sizeKey: 'Tiny' });
    assert.strictEqual(tiny.cmbAbiLabel, 'DEX');
    assert.strictEqual(tiny.cmb, 4);
    assert.strictEqual(tiny.cmd, 12);
  });

  test('12. Large creature uses +1 special size modifier and negative DEX remains in FF CMD', () => {
    const large = RS.resolveCombatManeuvers(basePf1Char(), { bab: 6, strMod: 4, dexMod: -2, sizeKey: 'Large', acBonuses: { deflection: 1 } });
    assert.strictEqual(large.sizeMod, 1);
    assert.strictEqual(large.cmb, 11);
    assert.strictEqual(large.cmd, 20);
    assert.strictEqual(large.cmdFlatFooted, 20);
  });

  test('13. Agile Maneuvers and Dwarf Stability apply cleanly to CMD/CMB', () => {
    const agile = RS.resolveCombatManeuvers(basePf1Char(), { bab: 4, strMod: 0, dexMod: 4, sizeKey: 'Medium', agileManeuvers: true });
    assert.strictEqual(agile.cmb, 8);
    const dwarf = RS.resolveCombatManeuvers(basePf1Char(), { bab: 3, strMod: 2, dexMod: 1, sizeKey: 'Medium', stability: 4, maneuverOffense: { trip: 2 }, maneuverDefense: { trip: 2 }, grounded: true });
    assert.strictEqual(dwarf.cmbByManeuver.trip, 7);
    assert.strictEqual(dwarf.cmdByManeuver.trip, 22);
    assert.strictEqual(dwarf.cmdByManeuver.bullRush, 20);
    assert.strictEqual(dwarf.cmdByManeuver.disarm, 16);
  });

  test('14. deriveSheet integrates CMB/CMD with V3 agileManeuvers, cmb.trip, cmd.stability', () => {
    const ch = basePf1Char({
      bab: 4,
      abilities: { str: 10, dex: 18, con: 14, int: 10, wis: 10, cha: 10 },
      baseAbilities: { str: 10, dex: 18, con: 14, int: 10, wis: 10, cha: 10 },
      feats: [
        { id: 'feat-agile-maneuvers', name: 'Agile Maneuvers', effects: [{ type: 'effect', effectKind: 'ruleSwitch', flag: 'agileManeuvers' }] },
        { id: 'feat-imp-trip', name: 'Improved Trip', effects: [{ type: 'stat', targets: ['cmb.trip', 'cmd.trip'], mode: 'flat', value: 2, btype: 'Untyped' }] },
        { id: 'trait-stab', name: 'Stability', effects: [{ type: 'stat', targets: ['cmd.stability'], mode: 'flat', value: 4, btype: 'Racial' }] }
      ]
    });
    const sh = RE.deriveSheet(ch);
    assert.strictEqual(sh.combat.cmb, 8);
    assert.strictEqual(sh.combat.cmd, 18);
    assert.strictEqual(sh.combat.maneuvers.cmbByManeuver.trip, 10);
    assert.strictEqual(sh.combat.maneuvers.cmdByManeuver.bullRush, 22);
    assert.strictEqual(sh.combat.maneuvers.cmdByManeuver.trip, 24);
  });

  // 5. Power Attack
  test('15. Power Attack scales step automatically with BAB (0/1/4/8/12)', () => {
    for (const [bab, step] of [[0, 0], [1, 1], [3, 1], [4, 2], [8, 3], [12, 4]]) {
      const tac = RS.resolveTacticalCombat({ bab, tactical: { powerAttackActive: true } }, { bab });
      assert.strictEqual(tac.paAttackPenalty, step);
    }
  });

  test('16. Power Attack grip multipliers: 1H +2, 2H +3, Off-Hand +1 per step', () => {
    const tac = RS.resolveTacticalCombat({ bab: 8, tactical: { powerAttackActive: true } }, { bab: 8 });
    assert.strictEqual(tac.paDamageForGrip('1-Hand', false, false, true), 6);
    assert.strictEqual(tac.paDamageForGrip('2-Hand', false, false, true), 9);
    assert.strictEqual(tac.paDamageForGrip('Off-Hand', true, false, true), 3);
  });

  test('17. PF1 weapon evaluation applies Power Attack to 2-Handed Greatsword', () => {
    const ch = basePf1Char({
      bab: 4,
      feats: [{ id: 'feat-power-attack', name: 'Power Attack' }],
      tactical: { powerAttackActive: true },
      weapons: [{ name: 'Greatsword', type: 'Weapon', category: 'Martial', handedness: 'Two-Handed', grip: '2-Hand', damage: '2d6', crit: '19-20/x2' }]
    });
    const gs = RE.deriveSheet(ch).combat.weapons[0].evaluated;
    assert.strictEqual(gs.netAttackBonus, 5);
    assert.strictEqual(gs.netFlatDamage, 10);
  });

  test('18. PF1 allows Power Attack on Light weapons (Dagger)', () => {
    const ch = basePf1Char({
      bab: 4,
      feats: [{ id: 'feat-power-attack', name: 'Power Attack' }],
      tactical: { powerAttackActive: true },
      weapons: [{ name: 'Dagger', type: 'Weapon', category: 'Simple', handedness: 'Light', grip: '1-Hand', damage: '1d4', crit: '19-20/x2' }]
    });
    const dg = RE.deriveSheet(ch).combat.weapons[0].evaluated;
    assert.strictEqual(dg.netAttackBonus, 5);
    assert.strictEqual(dg.netFlatDamage, 7);
  });

  // 6. Deadly Aim
  test('19. Deadly Aim applies -step/+2*step to ranged weapons', () => {
    const ch = basePf1Char({
      bab: 8,
      abilities: { str: 12, dex: 18, con: 14, int: 10, wis: 10, cha: 10 },
      baseAbilities: { str: 12, dex: 18, con: 14, int: 10, wis: 10, cha: 10 },
      feats: [{ id: 'feat-deadly-aim', name: 'Deadly Aim' }],
      tactical: { deadlyAimActive: true },
      weapons: [{ name: 'Longbow', type: 'Ranged Weapon', category: 'Martial', grip: 'Ranged', isRanged: true, damage: '1d8', crit: 'x3' }]
    });
    const bow = RE.deriveSheet(ch).combat.weapons[0].evaluated;
    assert.strictEqual(bow.netAttackBonus, 9);
    assert.strictEqual(bow.netFlatDamage, 6);
  });

  test('20. Deadly Aim does NOT penalize melee weapons', () => {
    const ch = basePf1Char({
      bab: 8,
      abilities: { str: 12, dex: 18, con: 14, int: 10, wis: 10, cha: 10 },
      baseAbilities: { str: 12, dex: 18, con: 14, int: 10, wis: 10, cha: 10 },
      feats: [{ id: 'feat-deadly-aim', name: 'Deadly Aim' }],
      tactical: { deadlyAimActive: true },
      weapons: [{ name: 'Longsword', type: 'Weapon', category: 'Martial', handedness: 'One-Handed', grip: '1-Hand', damage: '1d8', crit: '19-20/x2' }]
    });
    assert.strictEqual(RE.deriveSheet(ch).combat.weapons[0].evaluated.netAttackBonus, 9);
  });

  // 7. Combat Expertise & CharStore toggle mode
  test('21. CharStore toggles PA & CE in auto-scaled PF1 mode', () => {
    const ch = basePf1Char({
      bab: 4,
      feats: [{ id: 'feat-power-attack', name: 'Power Attack' }, { id: 'feat-combat-expertise', name: 'Combat Expertise' }],
      weapons: [{ name: 'Longsword', type: 'Weapon', category: 'Martial', handedness: 'One-Handed', grip: '1-Hand', damage: '1d8', crit: '19-20/x2' }]
    });
    CS.replaceDoc(ch, { skipHistory: true, persist: false });
    CS.dispatch({ type: 'combat/adjustCombatExpertise', payload: { active: true } });
    CS.dispatch({ type: 'combat/adjustPowerAttack', payload: { active: true } });
    const doc = CS.getDoc();
    assert.strictEqual(doc.tactical.combatExpertise, 2);
    assert.strictEqual(doc.tactical.powerAttack, 2);
    const sh = RE.deriveSheet(doc);
    assert.strictEqual(sh.ac.dodge, 2);
    assert.strictEqual(sh.combat.weapons[0].evaluated.netAttackBonus, 3);
  });

  // 8. Acrobatics >= 3
  test('22. Acrobatics < 3 ranks yields +2 FD / +4 TD', () => {
    const two = RS.resolveDefensiveStanceBonus(basePf1Char({ skills: [{ name: 'Acrobatics', ranks: 2 }] }));
    assert.strictEqual(two.fightingDefensivelyDodge, 2);
    assert.strictEqual(two.totalDefenseDodge, 4);
    assert.strictEqual(two.qualified, false);
  });

  test('23. Acrobatics >= 3 ranks upgrades FD (+3) and TD (+6)', () => {
    const three = RS.resolveDefensiveStanceBonus(basePf1Char({ skills: [{ name: 'Acrobatics', ranks: 3 }] }));
    assert.strictEqual(three.fightingDefensivelyDodge, 3);
    assert.strictEqual(three.totalDefenseDodge, 6);
    assert.strictEqual(three.qualified, true);
  });

  // 9. Death threshold Dead <= -CON
  test('24. Death threshold CON 14: -10 and -13 are Dying, -14 is Dead', () => {
    assert.strictEqual(RS.evaluateHpCondition({ current: -10 }, { conScore: 14 }).status, 'dying');
    assert.strictEqual(RS.evaluateHpCondition({ current: -13 }, { conScore: 14 }).status, 'dying');
    assert.strictEqual(RS.evaluateHpCondition({ current: -14 }, { conScore: 14 }).status, 'dead');
  });

  test('25. Death threshold CON 8: -7 is Dying, -8 is Dead', () => {
    assert.strictEqual(RS.evaluateHpCondition({ current: -7 }, { conScore: 8 }).status, 'dying');
    assert.strictEqual(RS.evaluateHpCondition({ current: -8 }, { conScore: 8 }).status, 'dead');
  });

  test('26. deriveSheet does not clamp PF1 CON 14 character HP at -10', () => {
    const sh = RE.deriveSheet(basePf1Char({ hp: { current: -12, max: 12, baseMax: 10, conBonusHp: 2, temp: 0, nonlethal: 0 } }));
    assert.strictEqual(sh.hp.current, -12);
    assert.strictEqual(sh.hp.condition.status, 'dying');
  });

  // 10. Concentration
  test('27. Concentration equals CL + casting ability mod + V3 bonus (ignores skill ranks)', () => {
    const ch = basePf1Char({
      abilities: { str: 10, dex: 12, con: 10, int: 18, wis: 10, cha: 10 },
      baseAbilities: { str: 10, dex: 12, con: 10, int: 18, wis: 10, cha: 10 },
      skills: [{ key: 'concentration', name: 'Concentration', ranks: 99 }],
      feats: [{ id: 'trait-focused-mind', name: 'Focused Mind', effects: [{ type: 'stat', targets: ['concentration'], mode: 'flat', value: 2, btype: 'Trait' }] }],
      spellcasting: { cl: 5, ability: 'int', preparedSpells: [], divineSpells: [], knownSpells: [] }
    });
    assert.strictEqual(RE.deriveSheet(ch).spells.casterStatsView.concentrationBonus, 11);
  });

  // 11. Unlimited Cantrips
  test('28. Cantrips (Lv 0) cast at will without consuming prepared slots', () => {
    const ch = basePf1Char({
      spellcasting: {
        cl: 1, ability: 'int',
        preparedSlots: [{ level: 0, daily: 3, used: 0 }, { level: 1, daily: 1, used: 0 }],
        preparedSpells: [{ name: 'Detect Magic', level: 0, isCast: false }, { name: 'Magic Missile', level: 1, isCast: false }]
      }
    });
    CS.replaceDoc(ch, { skipHistory: true, persist: false });
    CS.dispatch({ type: 'spells/castSpell', payload: { discipline: 'prepared', index: 0, spellLevel: 0 } });
    assert.strictEqual(CS.getDoc().spellcasting.preparedSlots[0].used, 0);
    assert.strictEqual(CS.getDoc().spellcasting.preparedSpells[0].isCast, false);
  });

  test('29. Level 1 prepared spell still consumes slot in PF1', () => {
    const ch = basePf1Char({
      spellcasting: {
        cl: 1, ability: 'int',
        preparedSlots: [{ level: 0, daily: 3, used: 0 }, { level: 1, daily: 1, used: 0 }],
        preparedSpells: [{ name: 'Detect Magic', level: 0, isCast: false }, { name: 'Magic Missile', level: 1, isCast: false }]
      }
    });
    CS.replaceDoc(ch, { skipHistory: true, persist: false });
    CS.dispatch({ type: 'spells/castSpell', payload: { discipline: 'prepared', index: 1, spellLevel: 1 } });
    assert.strictEqual(CS.getDoc().spellcasting.preparedSlots[1].used, 1);
    assert.strictEqual(CS.getDoc().spellcasting.preparedSpells[1].isCast, true);
  });

  // 12. Channel Energy
  test('30. Cleric L1 Channel Energy: 1d6, 3+CHA uses, DC 10+0+CHA', () => {
    const c1 = RS.resolveChannelEnergy(basePf1Char({ classes: 'Cleric 1', abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 14, cha: 16 } }));
    assert.strictEqual(c1.diceFormula, '1d6');
    assert.strictEqual(c1.maxUses, 6);
    assert.strictEqual(c1.dc, 13);
  });

  test('31. Cleric L3/L5 Channel Energy scales dice, alignment energy, DC, and Extra Channel', () => {
    const c3 = RS.resolveChannelEnergy(basePf1Char({ classes: 'Cleric 3', abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 14, cha: 14 } }));
    assert.strictEqual(c3.diceFormula, '2d6');
    const c5 = RS.resolveChannelEnergy(basePf1Char({
      classes: 'Cleric 5', alignment: 'NE',
      abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 14, cha: 14 },
      feats: [{ id: 'feat-extra-channel', name: 'Extra Channel' }]
    }));
    assert.strictEqual(c5.diceFormula, '3d6');
    assert.strictEqual(c5.energyType, 'negative');
    assert.strictEqual(c5.maxUses, 7);
    assert.strictEqual(c5.dc, 14);
  });

  test('32. Paladin L4 unlocks positive Channel Energy via Lay on Hands', () => {
    const p4 = RS.resolveChannelEnergy(basePf1Char({ classes: 'Paladin 4', abilities: { str: 16, dex: 10, con: 14, int: 10, wis: 10, cha: 14 } }));
    assert.strictEqual(p4.active, true);
    assert.strictEqual(p4.usesLayOnHands, true);
    assert.strictEqual(p4.diceFormula, '2d6');
  });

  // 13. Opposition Schools
  test('33. Opposition school spells are NOT prohibited in PF1 and cost 2x slots', () => {
    const ch = basePf1Char({ spellcasting: { oppositionSchools: ['Necromancy'] } });
    assert.strictEqual(RE.isSpellProhibitedForClass({ name: 'Ray of Enfeeblement', school: 'Necromancy' }, ch, 'cls-wizard', 'prepared'), false);
    assert.strictEqual(RE.getSpellSlotCostForClass({ name: 'Ray of Enfeeblement', school: 'Necromancy' }, ch, 'cls-wizard', 'prepared'), 2);
  });

  test('34. Non-opposition and Universal spells cost 1x slot in PF1', () => {
    const ch = basePf1Char({ spellcasting: { oppositionSchools: ['Necromancy'] } });
    assert.strictEqual(RE.getSpellSlotCostForClass({ name: 'Fireball', school: 'Evocation' }, ch, 'cls-wizard', 'prepared'), 1);
    assert.strictEqual(RE.getSpellSlotCostForClass({ name: 'Prestidigitation', school: 'Universal' }, ch, 'cls-wizard', 'prepared'), 1);
  });

  // 14. Alchemist
  test('35. Alchemist Extracts use spellbook and 0% ASF', () => {
    const sh = RE.deriveSheet(basePf1Char({ classes: 'Alchemist 5', level: 5, abilities: { str: 10, dex: 16, con: 14, int: 18, wis: 10, cha: 8 }, baseAbilities: { str: 10, dex: 16, con: 14, int: 18, wis: 10, cha: 8 } }));
    assert(sh.alchemist);
    assert.strictEqual(sh.alchemist.extracts.knownSource, 'spellbook');
    assert.strictEqual(sh.alchemist.extracts.asf, 0);
  });

  test('36. Alchemist Bombs & Mutagen compute exact APG damage, splash, DC, and duration', () => {
    const sh = RE.deriveSheet(basePf1Char({ classes: 'Alchemist 5', level: 5, abilities: { str: 10, dex: 16, con: 14, int: 18, wis: 10, cha: 8 }, baseAbilities: { str: 10, dex: 16, con: 14, int: 18, wis: 10, cha: 8 } }));
    assert.strictEqual(sh.alchemist.bombs.diceCount, 3);
    assert.strictEqual(sh.alchemist.bombs.damageFormula, '3d6+4');
    assert.strictEqual(sh.alchemist.bombs.splashDamage, 7);
    assert.strictEqual(sh.alchemist.bombs.maxPerDay, 9);
    assert.strictEqual(sh.alchemist.bombs.dc, 16);
    assert.strictEqual(sh.alchemist.mutagen.durationMinutes, 50);
    assert.strictEqual(sh.alchemist.mutagen.options.str.bonus.str, 4);
    assert.strictEqual(sh.alchemist.mutagen.options.str.penalty.int, -2);
  });

  // 15. PF1 Polymorph
  test('37. Beast Shape II (Large) applies Size bonuses without overwriting base scores and melds armor only', () => {
    const ch = basePf1Char({
      classes: 'Druid 6', level: 6,
      abilities: { str: 12, dex: 14, con: 14, int: 10, wis: 16, cha: 10 },
      baseAbilities: { str: 12, dex: 14, con: 14, int: 10, wis: 16, cha: 10 },
      bodySlots: {
        armor: { name: 'Hide Armor', armorBonus: 4, type: 'Armor' },
        neck: { name: 'Amulet of Protection', effects: [{ type: 'stat', targets: ['ac.deflection'], mode: 'flat', value: 2, btype: 'Deflection' }] }
      },
      activeForm: { active: true, kind: 'wild_shape', spellKind: 'beast_shape', tier: 2, size: 'Large', name: 'Dire Bear' }
    });
    const sh = RE.deriveSheet(ch);
    assert.strictEqual(sh.abilities.str, 16);
    assert.strictEqual(sh.abilities.dex, 12);
    assert.strictEqual(sh.ac.natural, 4);
    assert.strictEqual(sh.ac.armor, 0);
    assert.strictEqual(sh.ac.deflection, 2);
  });

  test('38. Elemental Body I-IV (air/earth/fire/water) & Plant Shape I-II return exact CRB values + bonusTypes', () => {
    const eAir1 = RS.resolveFormTransformation(basePf1Char(), { active: true, spellKind: 'elemental_body', element: 'air', tier: 1, size: 'Small' }, {});
    const eEarth1 = RS.resolveFormTransformation(basePf1Char(), { active: true, spellKind: 'elemental_body', element: 'earth', tier: 1, size: 'Small' }, {});
    const eFire3 = RS.resolveFormTransformation(basePf1Char(), { active: true, spellKind: 'elemental_body', element: 'fire', tier: 3, size: 'Large' }, {});
    const eWater4 = RS.resolveFormTransformation(basePf1Char(), { active: true, spellKind: 'elemental_body', element: 'water', tier: 4, size: 'Huge' }, {});
    assert.strictEqual(eAir1.abilityAdjustments.dex, 2);
    assert.strictEqual(eAir1.naturalArmorBonus, 2);
    assert.strictEqual(eEarth1.abilityAdjustments.str, 2);
    assert.strictEqual(eEarth1.naturalArmorBonus, 4);
    assert.strictEqual(eFire3.abilityAdjustments.dex, 4);
    assert.strictEqual(eFire3.abilityAdjustments.con, 2);
    assert.strictEqual(eFire3.naturalArmorBonus, 4);
    assert.strictEqual(eWater4.abilityAdjustments.str, 4);
    assert.strictEqual(eWater4.abilityAdjustments.dex, -2);
    assert.strictEqual(eWater4.abilityAdjustments.con, 8);
    assert.strictEqual(eWater4.naturalArmorBonus, 6);

    const plant1Med = RS.resolveFormTransformation(basePf1Char(), { active: true, spellKind: 'plant_shape', tier: 1, size: 'Medium' }, {});
    assert.strictEqual(plant1Med.abilityAdjustments.str, 2);
    assert.strictEqual(plant1Med.abilityAdjustments.con, 2);
    assert.strictEqual(plant1Med.abilityBonusTypes.con, 'Enhancement');
    assert.strictEqual(plant1Med.naturalArmorBonus, 2);

    const plant2Large = RS.resolveFormTransformation(basePf1Char(), { active: true, spellKind: 'plant_shape', tier: 2, size: 'Large' }, {});
    assert.strictEqual(plant2Large.abilityAdjustments.str, 4);
    assert.strictEqual(plant2Large.abilityAdjustments.con, 2);
    assert.strictEqual(plant2Large.naturalArmorBonus, 4);

    // Plant Shape I Large does not exist in CRB tier 1 (falls back to Medium, not Large +4/+4)
    const plant1InvalidLarge = RS.resolveFormTransformation(basePf1Char(), { active: true, spellKind: 'plant_shape', tier: 1, size: 'Large' }, {});
    assert.strictEqual(plant1InvalidLarge.abilityAdjustments.str, 2);
    assert.strictEqual(plant1InvalidLarge.naturalArmorBonus, 2);
  });

  // 16. Animal Companion & Eidolon
  test('39. PF1 Animal Companion matches CRB Table 3-8 at L1, L2, L3, L4, L8, L12, L20', () => {
    const ac1 = RS.resolveCompanionProgression({}, { type: 'animal_companion' }, null, { effectiveLevel: 1 });
    const ac2 = RS.resolveCompanionProgression({}, { type: 'animal_companion' }, null, { effectiveLevel: 2 });
    const ac3 = RS.resolveCompanionProgression({}, { type: 'animal_companion' }, null, { effectiveLevel: 3 });
    const ac4 = RS.resolveCompanionProgression({}, { type: 'animal_companion' }, null, { effectiveLevel: 4 });
    const ac8 = RS.resolveCompanionProgression({}, { type: 'animal_companion' }, null, { effectiveLevel: 8 });
    const ac12 = RS.resolveCompanionProgression({}, { type: 'animal_companion' }, null, { effectiveLevel: 12 });
    const ac20 = RS.resolveCompanionProgression({}, { type: 'animal_companion' }, null, { effectiveLevel: 20 });
    assert.strictEqual(ac1.hd, 2); assert.strictEqual(ac1.naturalArmorBonus, 0); assert.strictEqual(ac1.strDexBonus, 0); assert.strictEqual(ac1.bonusTricks, 1);
    assert.strictEqual(ac2.naturalArmorBonus, 0); assert.strictEqual(ac2.strDexBonus, 0); assert.strictEqual(ac2.bonusTricks, 1);
    assert.strictEqual(ac3.naturalArmorBonus, 2); assert.strictEqual(ac3.strDexBonus, 1); assert.strictEqual(ac3.bonusTricks, 2);
    assert.strictEqual(ac4.hd, 4); assert.strictEqual(ac4.bab, 3); assert.strictEqual(ac4.naturalArmorBonus, 2);
    assert.strictEqual(ac8.hd, 7); assert.strictEqual(ac8.strDexBonus, 2); assert.strictEqual(ac8.naturalArmorBonus, 4); assert.strictEqual(ac8.bonusTricks, 3);
    assert.strictEqual(ac12.naturalArmorBonus, 8); assert.strictEqual(ac12.strDexBonus, 4); assert.strictEqual(ac12.bonusTricks, 5);
    assert.strictEqual(ac20.naturalArmorBonus, 12); assert.strictEqual(ac20.strDexBonus, 6); assert.strictEqual(ac20.bonusTricks, 7);
  });

  test('40. PF1 Eidolon Biped, Quadruped, Serpentine match APG Table 2-9 at L5', () => {
    const sum = basePf1Char({ classes: 'Summoner 5', level: 5 });
    const biped = RE.calculateCompanionStats(sum, { type: 'eidolon', baseForm: 'biped' });
    const quad = RE.calculateCompanionStats(sum, { type: 'eidolon', baseForm: 'quadruped' });
    const serp = RE.calculateCompanionStats(sum, { type: 'eidolon', baseForm: 'serpentine' });
    assert.strictEqual(biped.hd, 4); assert.strictEqual(biped.evolutionPool, 8); assert.strictEqual(biped.maxAttacks, 4); assert.strictEqual(biped.abilities.str, 18);
    assert.strictEqual(quad.speed.land, 40); assert.strictEqual(quad.saves.baseRef, 4); assert.strictEqual(quad.saves.baseWill, 1); assert.strictEqual(quad.saves.ref, 7); assert.strictEqual(quad.saves.will, 1);
    assert.strictEqual(serp.speed.climb, 20); assert.strictEqual(serp.saves.baseFort, 1); assert.strictEqual(serp.saves.baseRef, 4); assert.strictEqual(serp.saves.fort, 2); assert.strictEqual(serp.saves.ref, 8);
  });

  // 17. Odd-level feats
  test('41. PF1 general feats unlock strictly on odd levels (1,3,5,7,9)', () => {
    assert.deepStrictEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].map(l => RS.isGeneralFeatLevel(l)), [true, false, true, false, true, false, true, false, true]);
  });

  // 18. Favored Class Bonus
  test('42. Favored Class Bonus grants +1 HP or +1 Skill Point per active row', () => {
    const ch = basePf1Char({
      level: 3,
      levelProgression: [
        { level: 1, className: 'Fighter', hd: 'd10', hpGain: 10, skillPts: 3, fcb: 'hp', active: true },
        { level: 2, className: 'Fighter', hd: 'd10', hpGain: 6, skillPts: 3, fcb: 'skill', active: true },
        { level: 3, className: 'Fighter', hd: 'd10', hpGain: 6, skillPts: 3, fcb: 'hp', active: true }
      ]
    });
    const sh = RE.deriveSheet(ch);
    assert.strictEqual(sh.progression.progressionSummary.fcbHpBonus, 2);
    assert.strictEqual(sh.progression.progressionSummary.fcbSkillBonus, 1);
    assert.strictEqual(sh.progression.progressionSummary.totalSkillPoints, 10);
    assert.strictEqual(sh.hp.max, 18);
  });

  // 19. Feature Pools + Extra Rage Power
  test('43. Feature Pools count class grants + Extra Rage Power poolPick feat', () => {
    const barbClass = { id: 'cls-barbarian', name: 'Barbarian', hd: 12, bab: 1.0, fort: 'good', ref: 'poor', will: 'poor', skills: 4, features: {}, grants: { featurePools: [{ pool: 'rage_power', label: 'Rage Power', start: 2, every: 2 }] } };
    const superstition = { id: 'cab-rp-superstition', name: 'Superstition', type: 'ClassAbility', pool: 'rage_power', effects: [{ type: 'stat', targets: ['save.will'], mode: 'flat', value: 2, btype: 'Morale' }] };
    const ch = basePf1Char({
      classes: 'Barbarian 4', level: 4, customDb: [barbClass, superstition],
      feats: [{ id: 'feat-extra-rage-power', name: 'Extra Rage Power', effects: [{ type: 'effect', effectKind: 'poolPick', pool: 'rage_power', count: 1 }] }],
      poolPicks: [{ pool: 'rage_power', id: 'cab-rp-superstition', name: 'Superstition' }]
    });
    const sh = RE.deriveSheet(ch);
    assert.strictEqual(sh.featurePools.rage_power.earned, 2);
    assert.strictEqual(sh.featurePools.rage_power.bonusFromFeats, 1);
    assert.strictEqual(sh.featurePools.rage_power.totalAllowed, 3);
    assert.strictEqual(sh.featurePools.rage_power.remaining, 2);
  });

  test('44. Picked poolPick Rage Power applies its V3 Will save bonus through deriveSheet', () => {
    const barbClass = { id: 'cls-barbarian', name: 'Barbarian', hd: 12, bab: 1.0, fort: 'good', ref: 'poor', will: 'poor', skills: 4, features: {}, grants: { featurePools: [{ pool: 'rage_power', label: 'Rage Power', start: 2, every: 2 }] } };
    const superstition = { id: 'cab-rp-superstition', name: 'Superstition', type: 'ClassAbility', pool: 'rage_power', effects: [{ type: 'stat', targets: ['save.will'], mode: 'flat', value: 2, btype: 'Morale' }] };
    const ch = basePf1Char({
      classes: 'Barbarian 4', level: 4, customDb: [barbClass, superstition],
      poolPicks: [{ pool: 'rage_power', id: 'cab-rp-superstition', name: 'Superstition' }]
    });
    assert.strictEqual(RE.deriveSheet(ch).saves.will, 2);
  });

  // 20. Multi-Archetype, Spell Ladder, Non-Stacking Trait, Persistence, Slots, Metamagic
  test('45. Multi-Archetype composes non-conflicting replaces/alters/delay cleanly', () => {
    const fighter = { id: 'cls-fighter', name: 'Fighter', features: { 2: [{ id: 'cab-bravery', name: 'Bravery' }], 3: [{ id: 'cab-armor-training', name: 'Armor Training' }] } };
    const archA = { id: 'arch-a', name: 'Arch A', archetypeOf: 'cls-fighter', replaces: [{ targetId: 'cab-bravery', level: 2 }], features: { 2: [{ id: 'cab-grit', name: 'Grit' }] } };
    const archB = { id: 'arch-b', name: 'Arch B', archetypeOf: 'cls-fighter', alters: [{ targetId: 'cab-armor-training', level: 3, delay: 1 }] };
    const merged = RE.composeClassWithArchetypes(fighter, [archA, archB]);
    assert.strictEqual(merged.features[2].some(f => f.id === 'cab-bravery'), false);
    assert.strictEqual(merged.features[2].some(f => f.id === 'cab-grit'), true);
    assert.strictEqual(merged.features[4].some(f => f.id === 'cab-armor-training'), true);
  });

  test('46. Multi-Archetype rejects conflicting feature overrides with ARCHETYPE_CONFLICT', () => {
    const fighter = { id: 'cls-fighter', name: 'Fighter', features: { 2: [{ id: 'cab-bravery', name: 'Bravery' }] } };
    const archA = { id: 'arch-a', name: 'Arch A', archetypeOf: 'cls-fighter', replaces: [{ targetId: 'cab-bravery', level: 2 }] };
    const archC = { id: 'arch-c', name: 'Arch C', archetypeOf: 'cls-fighter', replaces: [{ targetId: 'cab-bravery', level: 2 }] };
    assert.strictEqual(RE.validateArchetypeStack(fighter, [archA, archC]).valid, false);
    assert.throws(() => RE.composeClassWithArchetypes(fighter, [archA, archC]), /ARCHETYPE_CONFLICT|conflict/i);
  });

  test('47. Shared grants.spellLadder resolves Bloodline, Oracle Mystery (+Cure/Inflict), and Witch Patron', () => {
    const ch = basePf1Char({
      bloodline: { id: 'bld-arcane', name: 'Arcane Bloodline', grants: { spellLadder: [{ level: 1, spell: 'Identify' }] } },
      oracleMystery: { id: 'mys-battle', name: 'Battle Mystery', spontaneousSpellLine: 'cure', grants: { spellLadder: [{ level: 1, spell: 'Enlarge Person' }] } },
      witchPatron: { id: 'pat-agility', name: 'Agility Patron', grants: { spellLadder: [{ level: 2, spell: "Cat's Grace" }] } }
    });
    const names = RE.deriveSheet(ch).spells.bonusLadderSpells.map(x => x.spell);
    assert(names.includes('Identify'));
    assert(names.includes('Enlarge Person'));
    assert(names.includes('Cure Light Wounds'));
    assert(names.includes('Mass Cure Critical Wounds'));
    assert(names.includes("Cat's Grace"));
  });

  test('48. Trait bonuses do NOT stack with each other (highest wins)', () => {
    const ch = basePf1Char({
      traits: [
        { id: 'tr-reactionary', name: 'Reactionary', effects: [{ type: 'stat', targets: ['initiative'], mode: 'flat', value: 2, btype: 'Trait' }] },
        { id: 'tr-warrior-kin', name: 'Warrior of Old', effects: [{ type: 'stat', targets: ['initiative'], mode: 'flat', value: 2, btype: 'Trait' }] }
      ]
    });
    assert.strictEqual(RE.deriveSheet(ch).combat.initiative, 4);
  });

  test('49. PF1 metadata survives stripDerivedFields and compactSnapshotBody', () => {
    const ch = basePf1Char({
      favoredClasses: ['cls-fighter'], classArchetypes: { 'cls-fighter': ['arch-a'] },
      poolPicks: [{ pool: 'rage_power', id: 'cab-rp-superstition', name: 'Superstition' }],
      traits: [{ id: 'tr-reactionary', name: 'Reactionary' }], tactical: { deadlyAimActive: true },
      levelProgression: [{ level: 1, className: 'Fighter', fcb: 'hp', poolPicks: [] }]
    });
    const clean = RE.stripDerivedFields(ch);
    assert.strictEqual(JSON.stringify(clean.favoredClasses), JSON.stringify(['cls-fighter']));
    assert.strictEqual(JSON.stringify(clean.classArchetypes), JSON.stringify({ 'cls-fighter': ['arch-a'] }));
    assert.strictEqual(clean.tactical.deadlyAimActive, true);
    assert.strictEqual(clean.levelProgression[0].fcb, 'hp');
    const snap = SC.compactSnapshotBody({
      id: 'arch-a', ruleset: 'pf1', subCategory: 'Archetype', archetypeOf: 'cls-fighter',
      replaces: [{ targetId: 'cab-bravery', level: 2 }], alters: [], delay: {}, pool: 'rage_power',
      grants: { featurePools: [{ pool: 'rage_power' }] }, text: 'x'.repeat(300)
    });
    assert.strictEqual(snap.ruleset, 'pf1');
    assert.strictEqual(snap.subCategory, 'Archetype');
    assert.strictEqual(snap.archetypeOf, 'cls-fighter');
    assert.strictEqual(snap.pool, 'rage_power');
    assert(snap.grants && Array.isArray(snap.grants.featurePools));
  });

  test('50. PF1 defines 14 bodySlots and Persistent metamagic keeps duration unchanged', () => {
    assert.strictEqual(RS.bodySlots.length, 14);
    assert(RS.bodySlots.includes('Headband'));
    assert(RS.bodySlots.includes('Chest'));
    assert.strictEqual(RS.applyMetamagicToDuration(5, '5 rounds', ['persistent']).durationRounds, 5);
    assert.strictEqual(RS.applyMetamagicToDuration(5, '5 rounds', ['extend']).durationRounds, 10);
  });

  // 21. Carbon PF1-1 Audit Regression Suite
  test('51. Eidolon APG Table 2-9 matches L4/L5/L12/L17/L20 armorBonus, strDex, and ASI milestones', () => {
    const e4 = RS.resolveCompanionProgression({}, { type: 'eidolon', baseForm: 'biped' }, null, { effectiveLevel: 4 });
    const e5 = RS.resolveCompanionProgression({}, { type: 'eidolon', baseForm: 'biped' }, null, { effectiveLevel: 5 });
    const e12 = RS.resolveCompanionProgression({}, { type: 'eidolon', baseForm: 'biped' }, null, { effectiveLevel: 12 });
    const e17 = RS.resolveCompanionProgression({}, { type: 'eidolon', baseForm: 'biped' }, null, { effectiveLevel: 17 });
    const e20 = RS.resolveCompanionProgression({}, { type: 'eidolon', baseForm: 'biped' }, null, { effectiveLevel: 20 });
    assert.strictEqual(e4.special.includes('Ability Score Increase'), false);
    assert.strictEqual(e5.special.includes('Ability Score Increase'), true);
    assert.strictEqual(e12.armorBonus, 10); assert.strictEqual(e12.strDexBonus, 5);
    assert.strictEqual(e17.armorBonus, 14); assert.strictEqual(e17.strDexBonus, 7);
    assert.strictEqual(e20.armorBonus, 16); assert.strictEqual(e20.strDexBonus, 8);
    assert.strictEqual(e20.special.includes('Ability Score Increase'), true);
  });

  test('52. Plant Shape I (Medium) CON Enhancement bonus does not stack with Belt of Mighty Constitution', () => {
    const ch = basePf1Char({
      abilities: { str: 10, dex: 10, con: 12, int: 10, wis: 14, cha: 10 },
      baseAbilities: { str: 10, dex: 10, con: 12, int: 10, wis: 14, cha: 10 },
      bodySlots: {
        belt: { name: 'Belt of Mighty Constitution +2', effects: [{ type: 'stat', targets: ['ability.con'], mode: 'flat', value: 2, btype: 'Enhancement' }] }
      },
      activeForm: { active: true, kind: 'spell', spellKind: 'plant_shape', tier: 1, size: 'Medium', name: 'Shambling Vine' }
    });
    const sh = RE.deriveSheet(ch);
    assert.strictEqual(sh.abilities.str, 12);
    assert.strictEqual(sh.abilities.con, 14); // +2 Enhancement + +2 Enhancement = +2 (NOT +4)
  });

  test('53. Insight, Sacred, and Circumstance AC bonuses from acBreakdown.sources.misc carry into CMD & FF CMD via deriveSheet', () => {
    const ch = basePf1Char({
      bab: 5,
      abilities: { str: 14, dex: 14, con: 10, int: 10, wis: 10, cha: 10 },
      baseAbilities: { str: 14, dex: 14, con: 10, int: 10, wis: 10, cha: 10 },
      buffs: [
        { name: 'Insight Aura', active: true, effects: [{ type: 'stat', targets: ['ac.insight'], mode: 'flat', value: 2, btype: 'Insight' }] },
        { name: 'Insight Aura Lesser', active: true, effects: [{ type: 'stat', targets: ['ac.insight'], mode: 'flat', value: 1, btype: 'Insight' }] },
        { name: 'Sacred Ward', active: true, effects: [{ type: 'stat', targets: ['ac.sacred'], mode: 'flat', value: 1, btype: 'Sacred' }] },
        { name: 'Circumstance Cover A', active: true, effects: [{ type: 'stat', targets: ['ac.circumstance'], mode: 'flat', value: 1, btype: 'Circumstance' }] },
        { name: 'Circumstance Cover B', active: true, effects: [{ type: 'stat', targets: ['ac.circumstance'], mode: 'flat', value: 1, btype: 'Circumstance' }] }
      ]
    });
    const sh = RE.deriveSheet(ch);
    // CMD = 10 + BAB(5) + STR(2) + DEX(2) + Size(0) + Insight(max 2) + Sacred(1) + Circumstance(1+1=2) = 24
    assert.strictEqual(sh.combat.maneuvers.cmd, 24);
    assert.strictEqual(sh.combat.maneuvers.cmdFlatFooted, 22);
  });

  test('54. CharStore Channel Energy reducer increments and resets doc.spellcasting.channelEnergyUsed', () => {
    const ch = basePf1Char({ classes: 'Cleric 3', level: 3, spellcasting: { channelEnergyUsed: 0 } });
    CS.replaceDoc(ch, { skipHistory: true, persist: false });
    const out1 = CS.dispatchWithMeta({ type: 'spells/useTurnOrDomainPower', payload: { id: 'channel_energy', kind: 'channel', maxUses: 2 } }).outcome;
    assert.strictEqual(out1.status, 'power_used');
    assert.strictEqual(CS.getDoc().spellcasting.channelEnergyUsed, 1);
    const out2 = CS.dispatchWithMeta({ type: 'spells/useTurnOrDomainPower', payload: { id: 'channel_energy', kind: 'channel', maxUses: 2 } }).outcome;
    assert.strictEqual(out2.status, 'power_used');
    const out3 = CS.dispatchWithMeta({ type: 'spells/useTurnOrDomainPower', payload: { id: 'channel_energy', kind: 'channel', maxUses: 2 } }).outcome;
    assert.strictEqual(out3.status, 'exhausted_daily');
    CS.dispatch({ type: 'spells/useTurnOrDomainPower', payload: { id: 'channel_energy', kind: 'channel', isReset: true } });
    assert.strictEqual(CS.getDoc().spellcasting.channelEnergyUsed, 0);
  });

  test('55. Trait and PoolPick skill bonuses appear in skillsView and Trait skill bonuses do not stack', () => {
    const ch = basePf1Char({
      classes: 'Rogue 2', level: 2,
      abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      baseAbilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      skills: [{ name: 'Acrobatics', key: 'acrobatics', stat: 'dex', ranks: 1, classSkill: true }],
      traits: [
        { id: 'tr-acro-a', name: 'Acrobat Trait A', effects: [{ type: 'stat', targets: ['skill.acrobatics'], mode: 'flat', value: 1, btype: 'Trait' }] },
        { id: 'tr-acro-b', name: 'Acrobat Trait B', effects: [{ type: 'stat', targets: ['skill.acrobatics'], mode: 'flat', value: 2, btype: 'Trait' }] }
      ],
      poolPicks: [
        { pool: 'rogue_talent', id: 'cab-rt-balance', name: 'Sure Foot', effects: [{ type: 'stat', targets: ['skill.acrobatics'], mode: 'flat', value: 2, btype: 'Competence' }] }
      ]
    });
    const acro = RE.deriveSheet(ch).skillsView.find(s => s.key === 'acrobatics');
    assert(acro);
    // 1 rank + 3 class skill + 0 DEX + max(1, 2) Trait + 2 Competence = 8
    assert.strictEqual(acro.total, 8);
  });

  test('56. Paladin Channel Energy supports Extra Channel, returns 0 uses when LoH < 2, and detects Neutral Evil', () => {
    const palLow = basePf1Char({ classes: 'Paladin 4', level: 4, abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 8 } });
    const pLow = RS.resolveChannelEnergy(palLow);
    assert.strictEqual(pLow.maxUses, 0);
    const palFeat = basePf1Char({ classes: 'Paladin 4', level: 4, abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 14 }, feats: [{ id: 'feat-extra-channel', name: 'Extra Channel' }] });
    const pFeat = RS.resolveChannelEnergy(palFeat);
    // LoH = floor(4/2) + 2 = 4 -> floor(4/2) = 2 channel uses + 2 Extra Channel = 4
    assert.strictEqual(pFeat.maxUses, 4);
    const clericEvil = basePf1Char({ classes: 'Cleric 3', level: 3, alignment: 'Neutral Evil' });
    assert.strictEqual(RS.resolveChannelEnergy(clericEvil).energyType, 'negative');
  });

  test('57. Opposition school spells record slotCost: 2 in spells/prepareSpell outcome and deriveSpellsView', () => {
    const ch = basePf1Char({
      classes: 'Wizard 3', level: 3,
      abilities: { str: 10, dex: 10, con: 10, int: 16, wis: 10, cha: 10 },
      spellcasting: { oppositionSchools: ['Necromancy'], preparedSpells: [], divineSpells: [] }
    });
    CS.replaceDoc(ch, { skipHistory: true, persist: false });
    const out = CS.dispatchWithMeta({ type: 'spells/prepareSpell', payload: { discipline: 'prepared', spellEntry: { name: 'Cause Fear', level: 1, school: 'Necromancy' } } }).outcome;
    assert.strictEqual(out.status, 'spell_prepared');
    assert.strictEqual(out.slotCost, 2);
    assert.strictEqual(out.isOpposition, true);
    const sh = RE.deriveSheet(CS.getDoc());
    const prepRow = sh.spells.spellsByLevelView.preparedSpells.find(s => s.name === 'Cause Fear');
    assert(prepRow);
    assert.strictEqual(prepRow.slotCost, 2);
    assert.strictEqual(prepRow.isOpposition, true);
  });

  test('58. PF1 Polymorph keeps Wild armor AC, applies CON bonus to HP, and applies form speeds', () => {
    const ch = basePf1Char({
      classes: 'Druid 6', level: 6,
      abilities: { str: 12, dex: 14, con: 14, int: 10, wis: 16, cha: 10 },
      baseAbilities: { str: 12, dex: 14, con: 14, int: 10, wis: 16, cha: 10 },
      hp: { current: 42, max: 42, baseMax: 30, conBonusHp: 12 },
      bodySlots: {
        armor: { name: '+1 Wild Hide Armor', armorBonus: 4, enhancementBonus: 1, enhancements: ['Wild'], type: 'Armor' }
      },
      activeForm: {
        active: true, kind: 'wild_shape', spellKind: 'elemental_body', element: 'water', tier: 2, size: 'Medium', name: 'Water Elemental',
        baseMonsterId: 'mon-water-elem',
        monsterSnapshot: { id: 'mon-water-elem', name: 'Water Elemental', monster: { speed: { land: 20, swim: 90 } } }
      }
    });
    const sh = RE.deriveSheet(ch);
    assert.strictEqual(sh.ac.armor, 5); // +1 Wild Hide Armor retained!
    assert.strictEqual(sh.abilities.con, 18); // 14 + 4 Water Elemental II
    assert.strictEqual(sh.hp.max, 54); // 30 base + 6 * (+4 CON mod) = 54
    assert.strictEqual(sh.combat.speed.swim, 90);
  });

  test('59. Pure Alchemist reports 0% ASF while wearing Medium armor', () => {
    const ch = basePf1Char({
      classes: 'Alchemist 4', level: 4,
      bodySlots: { armor: { name: 'Breastplate', armorBonus: 6, category: 'Medium', asf: 25, type: 'Armor' } }
    });
    const sh = RE.deriveSheet(ch);
    assert.strictEqual(sh._workingSnapshot.arcaneSpellFailure.total, 0);
  });

  test('60. Multi-Archetype supports progression.levels[], level-keyed delay, and id/name conflict cross-match', () => {
    const fighter = {
      id: 'cls-fighter', name: 'Fighter',
      progression: {
        levels: [
          { level: 2, features: [{ id: 'cab-bravery', name: 'Bravery' }] },
          { level: 3, features: [{ id: 'cab-armor-training', name: 'Armor Training' }] },
          { level: 7, features: [{ id: 'cab-armor-training', name: 'Armor Training' }] }
        ]
      }
    };
    const archA = { id: 'arch-a', name: 'Arch A', archetypeOf: 'cls-fighter', replaces: [{ targetId: 'cab-bravery', level: 2 }], progression: { levels: [{ level: 2, features: [{ id: 'cab-grit', name: 'Grit' }] }] } };
    const archB = { id: 'arch-b', name: 'Arch B', archetypeOf: 'cls-fighter', alters: [{ targetId: 'cab-armor-training', level: 3, delay: 1 }] };
    const merged = RE.composeClassWithArchetypes(fighter, [archA, archB]);
    const lv2 = merged.progression.levels.find(r => r.level === 2).features;
    const lv4 = merged.progression.levels.find(r => r.level === 4).features;
    const lv7 = merged.progression.levels.find(r => r.level === 7).features;
    assert.strictEqual(lv2.some(f => f.id === 'cab-bravery'), false);
    assert.strictEqual(lv2.some(f => f.id === 'cab-grit'), true);
    assert.strictEqual(lv4.some(f => f.id === 'cab-armor-training'), true);
    assert.strictEqual(lv7.some(f => f.id === 'cab-armor-training'), true); // L7 unaffected by L3 delay

    const archConflictByName = { id: 'arch-c', name: 'Arch C', archetypeOf: 'cls-fighter', replaces: [{ targetId: 'Bravery', level: 2 }] };
    assert.strictEqual(RE.validateArchetypeStack(fighter, [archA, archConflictByName]).valid, false);
  });

  test('61. combat/adjustDeadlyAim toggle reducer & cmd.abilityMod swap slot wire end-to-end', () => {
    const ch = basePf1Char({
      bab: 4,
      abilities: { str: 10, dex: 14, con: 10, int: 10, wis: 18, cha: 10 },
      baseAbilities: { str: 10, dex: 14, con: 10, int: 10, wis: 18, cha: 10 },
      feats: [
        { id: 'feat-deadly-aim', name: 'Deadly Aim' },
        { id: 'feat-cmd-wis', name: 'Iron Stance', effects: [{ type: 'stat', mode: 'replaceStat', swapTarget: 'cmd.abilityMod', targets: ['cmd.abilityMod'], subOp: 'replace', fromStat: 'str', toStat: 'wis', formula: '@wisMod' }] }
      ]
    });
    CS.replaceDoc(ch, { skipHistory: true, persist: false });
    const out = CS.dispatchWithMeta({ type: 'combat/adjustDeadlyAim', payload: { active: true } }).outcome;
    assert.strictEqual(out.status, 'deadly_aim_adjusted');
    assert.strictEqual(CS.getDoc().tactical.deadlyAimActive, true);
    assert.strictEqual(CS.getDoc().tactical.deadlyAim, 2);
    const sh = RE.deriveSheet(CS.getDoc());
    // CMD = 10 + BAB(4) + WIS(4 swapped from STR) + DEX(2) = 20
    assert.strictEqual(sh.combat.maneuvers.cmd, 20);
  });

  test('62. paDamageForGrip treats 2-Hand light weapons as 1H (+2*step) and FCB skips planned rows', () => {
    const ch = basePf1Char({
      bab: 4, level: 2,
      tactical: { powerAttackActive: true },
      levelProgression: [
        { level: 1, className: 'Fighter', hd: 'd10', hpGain: 10, skillPts: 3, fcb: 'hp', active: true },
        { level: 2, className: 'Fighter', hd: 'd10', hpGain: 6, skillPts: 3, fcb: 'skill', active: true },
        { level: 3, className: 'Fighter', hd: 'd10', hpGain: 6, skillPts: 3, fcb: 'hp', active: true, isPlanned: true }
      ]
    });
    const tc = RS.resolveTacticalCombat(ch, { bab: 4 });
    assert.strictEqual(tc.paDamageForGrip('2-Hand', true, false, false), 4); // step=2, light 2H = 2*2=4 (not 6)
    assert.strictEqual(tc.paDamageForGrip('2-Hand', false, false, false), 6); // heavy 2H = 3*2=6
    const sh = RE.deriveSheet(ch);
    assert.strictEqual(sh.progression.progressionSummary.fcbHpBonus, 1);
    assert.strictEqual(sh.progression.progressionSummary.fcbSkillBonus, 1);
  });

  test('63. PF1-3 character/setFavoredClassBonus reducer updates and clears fcb cleanly', () => {
    const ch = basePf1Char({
      level: 2,
      levelProgression: [
        { level: 1, className: 'Fighter', hd: 'd10', hpGain: 10, skillPts: 3, active: true },
        { level: 2, className: 'Fighter', hd: 'd10', hpGain: 6, skillPts: 3, active: true }
      ]
    });
    CS.replaceDoc(ch, { skipHistory: true, persist: false });
    assert.strictEqual(CS.dispatchWithMeta({ type: 'character/setFavoredClassBonus', payload: { levelIdx: 0, fcb: 'hp' } }).outcome.status, 'fcb_updated');
    assert.strictEqual(CS.dispatchWithMeta({ type: 'character/setFavoredClassBonus', payload: { levelIdx: 1, fcb: 'skill' } }).outcome.status, 'fcb_updated');
    assert.strictEqual(CS.getDoc().levelProgression[0].fcb, 'hp');
    assert.strictEqual(CS.getDoc().levelProgression[1].fcb, 'skill');
    assert.strictEqual(CS.dispatchWithMeta({ type: 'character/setFavoredClassBonus', payload: { levelIdx: 0, fcb: '' } }).outcome.status, 'fcb_updated');
    assert.strictEqual(CS.getDoc().levelProgression[0].fcb, undefined);
  });

  test('64. PF1-3 character/toggleTrait enforces 2-trait cap and uniqueCategories', () => {
    const ch = basePf1Char({ traits: [] });
    CS.replaceDoc(ch, { skipHistory: true, persist: false });
    assert.strictEqual(CS.dispatchWithMeta({ type: 'character/toggleTrait', payload: { id: 'tr-reactionary', name: 'Reactionary', category: 'Combat' } }).outcome.status, 'trait_added');
    assert.strictEqual(CS.dispatchWithMeta({ type: 'character/toggleTrait', payload: { id: 'tr-anatomist', name: 'Anatomist', category: 'Combat' } }).outcome.status, 'trait_category_conflict');
    assert.strictEqual(CS.dispatchWithMeta({ type: 'character/toggleTrait', payload: { id: 'tr-adopted', name: 'Adopted', category: 'Social' } }).outcome.status, 'trait_added');
    assert.strictEqual(CS.dispatchWithMeta({ type: 'character/toggleTrait', payload: { id: 'tr-dangerously-curious', name: 'Dangerously Curious', category: 'Magic' } }).outcome.status, 'trait_limit_reached');
    assert.strictEqual(CS.dispatchWithMeta({ type: 'character/toggleTrait', payload: { id: 'tr-adopted', name: 'Adopted', category: 'Social' } }).outcome.status, 'trait_removed');
    assert.strictEqual(CS.getDoc().traits.length, 1);
  });

  test('65. PF1-3 character/setClassArchetypes rejects conflicting stacks and stores valid stacks', () => {
    const ch = basePf1Char({ classArchetypes: {} });
    const cls = { id: 'cls-fighter', name: 'Fighter', progression: { levels: [{ level: 2, features: [{ id: 'cab-bravery', name: 'Bravery' }] }] } };
    const archA = { id: 'arch-a', name: 'Arch A', archetypeOf: 'cls-fighter', replaces: [{ targetId: 'cab-bravery', level: 2 }] };
    const archB = { id: 'arch-b', name: 'Arch B', archetypeOf: 'cls-fighter', replaces: [{ targetId: 'cab-bravery', level: 2 }] };
    const archC = { id: 'arch-c', name: 'Arch C', archetypeOf: 'cls-fighter', replaces: [{ targetId: 'cab-armor-training', level: 3 }] };
    CS.replaceDoc(ch, { skipHistory: true, persist: false });
    assert.strictEqual(CS.dispatchWithMeta({ type: 'character/setClassArchetypes', payload: { classId: 'cls-fighter', archetypes: ['arch-a', 'arch-b'], classEntry: cls, archetypeEntries: [archA, archB] } }).outcome.status, 'archetype_conflict');
    assert.strictEqual(CS.dispatchWithMeta({ type: 'character/setClassArchetypes', payload: { classId: 'cls-fighter', archetypes: ['arch-a', 'arch-c'], classEntry: cls, archetypeEntries: [archA, archC] } }).outcome.status, 'archetypes_updated');
    assert.deepStrictEqual(CS.getDoc().classArchetypes['cls-fighter'], ['arch-a', 'arch-c']);
  });

  test('66. PF1-3 character/togglePoolPick adds and removes pool picks', () => {
    const ch = basePf1Char({ poolPicks: [] });
    CS.replaceDoc(ch, { skipHistory: true, persist: false });
    assert.strictEqual(CS.dispatchWithMeta({ type: 'character/togglePoolPick', payload: { pool: 'rage_power', id: 'cab-superstition', name: 'Superstition' } }).outcome.status, 'pool_pick_added');
    assert.strictEqual(CS.getDoc().poolPicks.length, 1);
    assert.strictEqual(CS.dispatchWithMeta({ type: 'character/togglePoolPick', payload: { pool: 'rage_power', id: 'cab-superstition', name: 'Superstition' } }).outcome.status, 'pool_pick_removed');
    assert.strictEqual(CS.getDoc().poolPicks.length, 0);
  });

  test('67. PF1-3 spells/castSpell consumes 2 slots for opposition school prepared spells & preserves PF1 metadata', () => {
    const ch = basePf1Char({
      level: 3,
      spellcasting: {
        cl: 3, ability: 'int',
        oppositionSchools: ['Necromancy'],
        preparedSpells: [{ id: 'spl-ray', name: 'Ray of Enfeeblement', level: 1, school: 'Necromancy', prepared: 1, cast: 0 }],
        preparedSlots: [{ level: 1, daily: 3, used: 0 }],
        divineSpells: [], knownSpells: [], divineSlots: [], spontaneousSlots: []
      },
      traits: [{ id: 'tr-reactionary', name: 'Reactionary', category: 'Combat' }],
      classArchetypes: { 'cls-wizard': ['arch-test'] },
      poolPicks: [{ pool: 'discovery', id: 'cab-infusion', name: 'Infusion' }],
      levelProgression: [{ level: 1, className: 'Wizard', hd: 'd6', hpGain: 6, skillPts: 3, fcb: 'hp', active: true }]
    });
    CS.replaceDoc(ch, { skipHistory: true, persist: false });
    const castOut = CS.dispatchWithMeta({
      type: 'spells/castSpell',
      payload: { discipline: 'prepared', index: 0, spellLevel: 1, slotCost: 2, school: 'Necromancy' }
    }).outcome;
    assert.strictEqual(castOut.status, 'spell_cast');
    assert.strictEqual(CS.getDoc().spellcasting.preparedSlots[0].used, 2, 'Opposition school spell must consume 2 prepared slots');
    // Verify stripDerivedFields preserves PF1 metadata across persistence round-trip
    const stripped = JSON.parse(JSON.stringify(RE.stripDerivedFields ? RE.stripDerivedFields(CS.getDoc()) : CS.getDoc()));
    assert.deepStrictEqual(stripped.traits, ch.traits);
    assert.deepStrictEqual(stripped.classArchetypes, ch.classArchetypes);
    assert.deepStrictEqual(stripped.poolPicks, ch.poolPicks);
    assert.strictEqual(stripped.levelProgression[0].fcb, 'hp');
    assert.deepStrictEqual(stripped.spellcasting.oppositionSchools, ['Necromancy']);
  });

  test('68. PF1-3 Carbon regressions: setCastState slotCost:2, pool_limit_reached, 14-slot equip routing', () => {
    // a) spells/setCastState honors slotCost: 2 for opposition school prepared spells
    const wz = basePf1Char({
      level: 3,
      spellcasting: {
        cl: 3, ability: 'int',
        oppositionSchools: ['Necromancy'],
        preparedSpells: [{ id: 'spl-ray', name: 'Ray of Enfeeblement', level: 1, school: 'Necromancy', isCast: false, cast: false }],
        preparedSlots: [{ level: 1, daily: 4, used: 0 }],
        divineSpells: [], knownSpells: [], divineSlots: [], spontaneousSlots: []
      }
    });
    CS.replaceDoc(wz, { skipHistory: true, persist: false });
    CS.dispatchWithMeta({ type: 'spells/setCastState', payload: { discipline: 'prepared', index: 0, isCast: true } });
    assert.strictEqual(CS.getDoc().spellcasting.preparedSlots[0].used, 2, 'setCastState(true) must add slotCost=2');
    CS.dispatchWithMeta({ type: 'spells/setCastState', payload: { discipline: 'prepared', index: 0, isCast: false } });
    assert.strictEqual(CS.getDoc().spellcasting.preparedSlots[0].used, 0, 'setCastState(false) must refund slotCost=2');

    // b) character/togglePoolPick enforces maxAllowed
    const barb = basePf1Char({ poolPicks: [] });
    CS.replaceDoc(barb, { skipHistory: true, persist: false });
    assert.strictEqual(CS.dispatchWithMeta({ type: 'character/togglePoolPick', payload: { pool: 'rage_power', id: 'p1', name: 'P1', maxAllowed: 1 } }).outcome.status, 'pool_pick_added');
    assert.strictEqual(CS.dispatchWithMeta({ type: 'character/togglePoolPick', payload: { pool: 'rage_power', id: 'p2', name: 'P2', maxAllowed: 1 } }).outcome.status, 'pool_limit_reached');

    // c) 14-slot PF1 Headband / Body / Chest routing
    const hero = basePf1Char({
      bodySlots: { head: {}, headband: {}, eyes: {}, neck: {}, shoulders: {}, body: {}, chest: {}, belt: {}, bracers: {}, gloves: {}, boots: {}, armor: {}, ring1: {}, ring2: {}, mainHand: {}, offHand: {} },
      gearPool: [
        { id: 'i-hb', name: 'Headband of Vast Intelligence +2', slot: 'Headband', category: 'Headband' },
        { id: 'i-bd', name: 'Robe of the Archmagi', slot: 'Body', category: 'Body' },
        { id: 'i-ch', name: 'Vest of Resistance +1', slot: 'Chest', category: 'Chest' }
      ]
    });
    CS.replaceDoc(hero, { skipHistory: true, persist: false });
    CS.dispatchWithMeta({ type: 'inventory/equipPoolItem', payload: { itemId: 'i-hb' } });
    CS.dispatchWithMeta({ type: 'inventory/equipPoolItem', payload: { itemId: 'i-bd' } });
    CS.dispatchWithMeta({ type: 'inventory/equipPoolItem', payload: { itemId: 'i-ch' } });
    assert.strictEqual(CS.getDoc().bodySlots.headband.name, 'Headband of Vast Intelligence +2');
    assert.strictEqual(CS.getDoc().bodySlots.body.name, 'Robe of the Archmagi');
    assert.strictEqual(CS.getDoc().bodySlots.chest.name, 'Vest of Resistance +1');

    // d) PF1 opposition school is NOT prohibited & Lv 0 cantrip casts at-will
    assert.strictEqual(RE.isSpellProhibitedForClass({ name: 'Ray of Enfeeblement', school: 'Necromancy', level: 1 }, wz, null, 'prepared'), false);
    const wz0 = basePf1Char({
      level: 1,
      spellcasting: {
        cl: 1, ability: 'int',
        preparedSpells: [{ id: 'spl-detect-magic', name: 'Detect Magic', level: 0, school: 'Divination' }],
        preparedSlots: [{ level: 0, daily: 0, used: 0 }],
        divineSpells: [], knownSpells: [], divineSlots: [], spontaneousSlots: []
      }
    });
    CS.replaceDoc(wz0, { skipHistory: true, persist: false });
    assert.strictEqual(CS.dispatchWithMeta({ type: 'spells/castSpell', payload: { discipline: 'prepared', index: 0, spellLevel: 0 } }).outcome.status, 'cast_at_will');
  });

  // 22. Wave 0 regression locks (1/2 BAB 'poor', Divine Grace, Dual Spellcasting per-discipline ability & Concentration)
  test('69. Wave 0: PF1 pr.bab="poor" yields 1/2 BAB (Wizard 4 = +2, Thorgar Lv20 = +16)', () => {
    const pf1Cr = JSON.parse(fs.readFileSync(path.join(ROOT, 'database', 'pf1', 'srd_classes_races.json'), 'utf8'));
    SC.registerVirtualPackEntries && SC.clearVirtualPacks && SC.registerVirtualPackEntries('wave0-test', pf1Cr.filter(e => e.type === 'Class' || e.id === 'cab-divine-grace'), 'pf1');
    const wizRaw = pf1Cr.find(e => e.id === 'cls-wizard');
    const sorcRaw = pf1Cr.find(e => e.id === 'cls-sorcerer');
    const wizDef = RE.normalizeV3ClassDef(wizRaw);
    assert.strictEqual(wizDef.bab, 0.5, 'Wizard BAB rate must be 0.5 (not 0.75)');
    const sorcDef = RE.normalizeV3ClassDef(sorcRaw);
    assert.strictEqual(sorcDef.bab, 0.5, 'Sorcerer BAB rate must be 0.5');
    const prog = [
      ...Array.from({ length: 4 }, (_, i) => ({ level: i + 1, className: 'Barbarian', classId: 'cls-barbarian', hd: 'd12', hpGain: 7, active: true })),
      ...Array.from({ length: 2 }, (_, i) => ({ level: i + 5, className: 'Fighter', classId: 'cls-fighter', hd: 'd10', hpGain: 6, active: true })),
      ...Array.from({ length: 2 }, (_, i) => ({ level: i + 7, className: 'Paladin', classId: 'cls-paladin', hd: 'd10', hpGain: 6, active: true })),
      ...Array.from({ length: 8 }, (_, i) => ({ level: i + 9, className: 'Summoner', classId: 'cls-summoner', hd: 'd8', hpGain: 5, active: true })),
      ...Array.from({ length: 4 }, (_, i) => ({ level: i + 17, className: 'Wizard', classId: 'cls-wizard', hd: 'd6', hpGain: 4, active: true }))
    ];
    const thorgar = basePf1Char({ level: 20, levelProgression: prog, customDb: pf1Cr.filter(e => ['cls-barbarian', 'cls-fighter', 'cls-paladin', 'cls-summoner', 'cls-wizard'].includes(e.id)) });
    delete thorgar.bab;
    assert.strictEqual(RE.deriveSheet(thorgar).progression.progressionSummary.totalBab, 16, 'Bbn4/Ftr2/Pal2/Sum8/Wiz4 must have totalBab +16');
    if (SC.clearVirtualPacks) SC.clearVirtualPacks();
  });

  test('70. Wave 0: Paladin 2 Divine Grace applies +CHA Untyped to all saves and stacks with Cloak', () => {
    const pf1Cr = JSON.parse(fs.readFileSync(path.join(ROOT, 'database', 'pf1', 'srd_classes_races.json'), 'utf8'));
    const dgEntry = pf1Cr.find(e => e.id === 'cab-divine-grace');
    const palEntry = pf1Cr.find(e => e.id === 'cls-paladin');
    assert.ok(dgEntry && Array.isArray(dgEntry.effects) && dgEntry.effects.length > 0, 'cab-divine-grace must have V3 effects');
    const pal = basePf1Char({
      level: 2,
      abilities: { str: 14, dex: 10, con: 10, int: 10, wis: 10, cha: 16 },
      baseAbilities: { str: 14, dex: 10, con: 10, int: 10, wis: 10, cha: 16 },
      saves: { fort: 3, ref: 0, will: 3 },
      customDb: [palEntry, dgEntry],
      levelProgression: [
        { level: 1, className: 'Paladin', classId: 'cls-paladin', hd: 'd10', hpGain: 10, active: true, specialAbilities: ['Aura of Good', 'Detect Evil', 'Smite Evil'] },
        { level: 2, className: 'Paladin', classId: 'cls-paladin', hd: 'd10', hpGain: 6, active: true, specialAbilities: ['Divine Grace', 'Lay on Hands'] }
      ],
      bodySlots: { shoulders: { id: 'itm-cloak-of-resistance-2', name: 'Cloak of Resistance +2', slot: 'Shoulders', equipped: true, effects: [{ type: 'stat', targets: ['save.all'], mode: 'flat', value: 2, btype: 'Resistance' }] } }
    });
    const sh = RE.deriveSheet(pal);
    // Base Pal 2: Fort +3, Ref +0, Will +3 | +3 Divine Grace (CHA 16, Untyped) | +2 Resistance (Cloak)
    assert.strictEqual(sh.saves.bonusFort, 5, `Expected bonusFort 5 (3 DG + 2 Cloak), got ${sh.saves.bonusFort}`);
    assert.strictEqual(sh.saves.bonusRef, 5, `Expected bonusRef 5 (3 DG + 2 Cloak), got ${sh.saves.bonusRef}`);
    assert.strictEqual(sh.saves.bonusWill, 5, `Expected bonusWill 5 (3 DG + 2 Cloak), got ${sh.saves.bonusWill}`);
    assert.ok(sh.saves.sources.fort.some(s => /divine grace/i.test(s.source) && s.val === 3 && s.type === 'Untyped'), 'Divine Grace source must be +3 Untyped');

    // Equip Headband of Alluring Charisma +6 (CHA 16 -> 22, mod +6) and verify Divine Grace updates post-Step-4
    pal.bodySlots.headband = {
      id: 'itm-headband-of-alluring-charisma-6',
      name: 'Headband of Alluring Charisma +6',
      slot: 'Headband',
      equipped: true,
      effects: [{ type: 'stat', targets: ['cha'], mode: 'flat', value: 6, btype: 'Enhancement' }]
    };
    const sh2 = RE.deriveSheet(pal);
    assert.strictEqual(sh2.abilities.cha, 22, `Expected CHA 22 with Headband +6, got ${sh2.abilities.cha}`);
    assert.strictEqual(sh2.saves.bonusFort, 8, `Expected bonusFort 8 (6 DG + 2 Cloak), got ${sh2.saves.bonusFort}`);
    assert.strictEqual(sh2.saves.bonusRef, 8, `Expected bonusRef 8 (6 DG + 2 Cloak), got ${sh2.saves.bonusRef}`);
    assert.strictEqual(sh2.saves.bonusWill, 8, `Expected bonusWill 8 (6 DG + 2 Cloak), got ${sh2.saves.bonusWill}`);
    assert.ok(sh2.saves.sources.fort.some(s => /divine grace/i.test(s.source) && s.val === 6 && s.type === 'Untyped'), 'Divine Grace source must update to +6 Untyped after Headband +6');
  });

  test('71. Wave 0: Dual-casting Summoner 8 / Wizard 4 isolates CHA vs INT and Concentration CL', () => {
    const pf1Cr = JSON.parse(fs.readFileSync(path.join(ROOT, 'database', 'pf1', 'srd_classes_races.json'), 'utf8'));
    const sumEntry = pf1Cr.find(e => e.id === 'cls-summoner');
    const wizEntry = pf1Cr.find(e => e.id === 'cls-wizard');
    const prog = [
      ...Array.from({ length: 8 }, (_, i) => ({ level: i + 1, className: 'Summoner', classId: 'cls-summoner', hd: 'd8', hpGain: 5, active: true })),
      ...Array.from({ length: 4 }, (_, i) => ({ level: i + 9, className: 'Wizard', classId: 'cls-wizard', hd: 'd6', hpGain: 4, active: true }))
    ];
    const dual = basePf1Char({
      level: 12,
      abilities: { str: 10, dex: 12, con: 14, int: 16, wis: 10, cha: 22 },
      baseAbilities: { str: 10, dex: 12, con: 14, int: 16, wis: 10, cha: 22 },
      customDb: [sumEntry, wizEntry],
      levelProgression: prog,
      spellcasting: {
        cl: 0,
        ability: 'int',
        knownSpells: [{ id: 'spl-haste', name: 'Haste', level: 2, classId: 'cls-summoner', className: 'Summoner' }],
        preparedSpells: [{ id: 'spl-shield', name: 'Shield', level: 1, classId: 'cls-wizard', className: 'Wizard' }],
        preparedSlots: [], divineSpells: [], divineSlots: [], spontaneousSlots: []
      }
    });
    const cs = RE.deriveSheet(dual).spells.casterStatsView;
    assert.strictEqual(cs.spontaneous.abilityKey, 'cha', 'Summoner must use CHA');
    assert.strictEqual(cs.spontaneous.baseSaveDc, 16, 'Summoner base DC must be 10 + 6 CHA');
    assert.strictEqual(cs.spontaneous.cl, 8, 'Summoner CL must be 8');
    assert.strictEqual(cs.spontaneous.concentrationBonus, 14, 'Summoner Conc must be 8 + 6 = 14');
    assert.strictEqual(cs.prepared.abilityKey, 'int', 'Wizard must use INT');
    assert.strictEqual(cs.prepared.baseSaveDc, 13, 'Wizard base DC must be 10 + 3 INT');
    assert.strictEqual(cs.prepared.cl, 4, 'Wizard CL must be 4');
    assert.strictEqual(cs.prepared.concentrationBonus, 7, 'Wizard Conc must be 4 + 3 = 7');
    assert.strictEqual(cs.concentrationBonus, 14, 'Primary Concentration must use highest active CL (Summoner 8 + CHA 6 = 14)');
  });

  return { passed, elapsedMs: Date.now() - startMs };
}

if (require.main === module) {
  const res = runPf1EngineTests();
  console.log(`✅ PF1Engine RAW tests: ${res.passed}/${res.passed} PASSED (${res.elapsedMs}ms)`);
}

module.exports = { runPf1EngineTests };
