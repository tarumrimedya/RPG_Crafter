#!/usr/bin/env node
'use strict';

/**
 * Deterministic PF1e Carbon Audit Regression Suite (`tools/test_pf1_audit_regressions.js`)
 * Covers all P0/P1/P2 findings from the independent Carbon Wave 0-4 audit:
 *   01. Multiclass @classLevel isolation (Fighter 10 / Rogue 1, Barbarian 1/7, Paladin 1, Inquisitor 1)
 *   02. 3.5e warm-boot subsystem hydration (null index queues initIndex; PF1 skips; collectRequiredChunks)
 *   03. Evaluated Wave 1 defenses (Fear/Poison/Disease immunities + Extreme Endurance cold 0@Lv3 / 1@Lv6)
 *   04. Real 3/4-BAB Monk Flurry ladder (Lv 1 [+1,+1], Lv 8 [+6,+6,+1,+1], Lv 15 [+13,+13,+8,+8,+3,+3])
 *   05. Brawler Martial Flexibility guardrails (no duplicate Dodge, Combat-only) & enterModeWithCast slot cap
 *   06. Hunter Enhancement/Competence & progression Teamwork + Unchained Eidolon PU pool/Protean flight + WM Lv3 + GSA +4 + Greater Bane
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

function mkRows(pairs) {
  const out = [];
  let lv = 1;
  for (const [name, cnt] of pairs) {
    for (let i = 0; i < cnt; i++) {
      out.push({ level: lv++, className: name, classId: `cls-${name.toLowerCase()}`, active: true, feats: [] });
    }
  }
  return out;
}

function runPf1AuditRegressionTests() {
  const startMs = Date.now();
  const sb = makeSandbox();
  const RE = sb.RuleEngine;
  const CS = sb.CharStore;
  const cr = JSON.parse(fs.readFileSync(path.join(ROOT, 'database', 'pf1', 'srd_classes_races.json'), 'utf8'));
  const byId = id => {
    const f = cr.find(e => e.id === id);
    return f ? JSON.parse(JSON.stringify(f)) : null;
  };

  let passed = 0;
  function test(name, fn) {
    try {
      fn();
      passed++;
    } catch (err) {
      throw new Error(`${name}: ${err.message}`);
    }
  }

  // 01. Multiclass @classLevel isolation
  test('01. Multiclass @classLevel isolates owning class level across Wave 1-3 cab-* entries', () => {
    const f10r1 = {
      schemaVersion: 3, ruleset: 'pf1', id: 'mc-rog', level: 11,
      levelProgression: mkRows([['Fighter', 10], ['Rogue', 1]]),
      abilities: { str: 14, dex: 14, con: 14, int: 10, wis: 10, cha: 10 },
      state: { sneakAttack: true },
      tactical: { sneakAttack: true }
    };
    const saCtx = RE.buildV3FormulaContext(f10r1, byId('cab-sneak-attack'), RE.buildFormulaContext(f10r1));
    assert.strictEqual(saCtx.classLevel, 1, 'Fighter 10 / Rogue 1 Sneak Attack classLevel must be 1');
    assert.strictEqual(RE.evaluateFormula('ceil(@classLevel / 2)', saCtx), 1, '1d6 Sneak Attack, NOT 6d6');

    const f10b1 = {
      schemaVersion: 3, ruleset: 'pf1', id: 'mc-b1', level: 11,
      levelProgression: mkRows([['Fighter', 10], ['Barbarian', 1]]),
      activeModes: { 'cab-rage': 'rage' },
      classFeatures: [byId('cab-rage')]
    };
    const b1Ev = RE.evaluateV3Entry(byId('cab-rage'), Object.assign(RE.buildFormulaContext(f10b1), { character: f10b1 }));
    assert.strictEqual(b1Ev.modifiers.find(m => m.target === 'ability.str')?.value, 4, 'Barbarian 1 Rage STR = +4, NOT +6');
    assert.strictEqual(b1Ev.modifiers.find(m => m.target === 'save.will')?.value, 2, 'Barbarian 1 Rage Will = +2, NOT +3');

    const f10b7 = {
      schemaVersion: 3, ruleset: 'pf1', id: 'mc-b7', level: 17,
      levelProgression: mkRows([['Fighter', 10], ['Barbarian', 7]]),
      classFeatures: [byId('cab-damage-reduction')],
      customDb: [byId('cab-damage-reduction')]
    };
    const b7Lego = RE.evaluateLegoCharacter(f10b7, [byId('cab-damage-reduction')]);
    const drObj = (b7Lego.defenses?.dr || []).find(d => d.bypass === '-');
    assert.strictEqual(drObj?.value, 1, 'Barbarian 7 DR = 1/-, NOT 4/-');

    const f10p1 = {
      schemaVersion: 3, ruleset: 'pf1', id: 'mc-p1', level: 11,
      levelProgression: mkRows([['Fighter', 10], ['Paladin', 1]]),
      classFeatures: [byId('cab-smite-evil')],
      customDb: [byId('cab-smite-evil')]
    };
    const p1Lego = RE.evaluateLegoCharacter(f10p1, [byId('cab-smite-evil')]);
    assert.strictEqual(p1Lego.resources['res-smite-evil']?.max, 1, 'Paladin 1 Smite Evil = 1/day, NOT 4/day');

    const f10i1 = {
      schemaVersion: 3, ruleset: 'pf1', id: 'mc-i1', level: 11,
      levelProgression: mkRows([['Fighter', 10], ['Inquisitor', 1]]),
      legoEvaluation: { entries: [byId('cab-judgment')] },
      customDb: [byId('cab-judgment')]
    };
    const i1Modes = RE.getActivationModes(f10i1);
    const jMode = i1Modes.find(m => m.entryId === 'cab-judgment');
    assert.strictEqual(jMode?.maxActive, 1, 'Inquisitor 1 Judgment maxActive must be 1, NOT 2');
  });

  // 02. 3.5e warm-boot subsystem hydration & PF1 skip
  test('02. ensureSubsystemsHydrated queues initIndex on null 3.5e index, skips PF1, and collectRequiredChunks covers subsystems', () => {
    let initCalls = 0;
    const origComp = sb.window.SrdCompendium;
    sb.window.SrdCompendium = {
      getIndexData() { return null; },
      isChunkLoaded() { return false; },
      initIndex() { initCalls++; return Promise.resolve(false); },
      ensureChunkLoaded() { return Promise.resolve(true); }
    };
    RE._pendingSubsystemIndexInit = false;
    const pf1Res = RE.ensureSubsystemsHydrated({ ruleset: 'pf1', psionics: { powers: [{ name: 'Ego Whip' }] } });
    assert.strictEqual(pf1Res, false);
    assert.strictEqual(initCalls, 0, 'PF1 character must NOT trigger 3.5e subsystem initIndex');

    RE.ensureSubsystemsHydrated({ ruleset: 'dnd35', psionics: { powers: [{ name: 'Ego Whip' }] } });
    assert.strictEqual(initCalls, 1, '3.5e character with null index must queue initIndex once');
    sb.window.SrdCompendium = origComp;

    const req35 = RE.collectRequiredChunks({
      ruleset: 'dnd35',
      psionics: { powers: [{ name: 'Ego Whip' }] },
      incarnum: { soulmelds: [{ name: 'Airstep Sandals' }] },
      pactMagic: { vestiges: [{ name: 'Naberius' }] }
    }, { chunks: { 'srd_powers.json': {}, 'srd_powers_splat.json': {}, 'srd_soulmelds_splat.json': {}, 'srd_vestiges_splat.json': {} } });
    assert.ok(req35.includes('srd_powers.json'));
    assert.ok(req35.includes('srd_soulmelds_splat.json'));
    assert.ok(req35.includes('srd_vestiges_splat.json'));
  });

  // 03. Evaluated Wave 1 defenses (no Immune: Effect / Fire leak)
  test('03. Wave 1 immunities & Extreme Endurance cold resistance evaluate accurately', () => {
    const aoc = RE.evaluateV3Entry(byId('cab-aura-of-courage'), { character: {}, level: 3, classLevel: 3 });
    assert.strictEqual(aoc.defenses[0].target, 'fear');
    assert.strictEqual(aoc.ruleFlags.immuneFear, true);

    const ven = RE.evaluateV3Entry(byId('cab-venom-immunity'), { character: {}, level: 9, classLevel: 9 });
    assert.strictEqual(ven.defenses[0].target, 'poison');
    assert.strictEqual(ven.ruleFlags.immunePoison, true);

    const pob = RE.evaluateV3Entry(byId('cab-purity-of-body'), { character: {}, level: 5, classLevel: 5 });
    assert.strictEqual(pob.defenses[0].target, 'disease');
    assert.strictEqual(pob.ruleFlags.immuneDisease, true);

    const ee3 = RE.evaluateV3Entry(byId('cab-arch-extreme-endurance'), { character: {}, level: 3, classLevel: 3 });
    assert.strictEqual(ee3.defenses[0].target, 'cold', 'Extreme Endurance must be cold, NOT fire');
    assert.strictEqual(ee3.defenses[0].value, 0, 'Lv 3 = endure elements only (0 resistance)');

    const ee6 = RE.evaluateV3Entry(byId('cab-arch-extreme-endurance'), { character: {}, level: 6, classLevel: 6 });
    assert.strictEqual(ee6.defenses[0].value, 1, 'Lv 6 = cold resistance 1');
  });

  // 04. Real 3/4-BAB Monk Flurry ladder (PF1 CRB Table 3-10)
  test('04. Real 3/4-BAB Monk Flurry substitutes Monk level as BAB and applies ITWF/GTWF -5/-10 steps', () => {
    const mkMonk = (lvl, strScore) => {
      const wep = { id: 'w-un', name: 'Unarmed Strike', type: 'Weapon', damage: '1d6', grip: '1-Hand' };
      const flEntry = byId('cab-flurry-of-blows');
      const flEv = RE.evaluateV3Entry(flEntry, { character: { activeModes: { 'cab-flurry-of-blows': 'flurry' } }, level: lvl, classLevel: lvl });
      const ch = {
        schemaVersion: 3, ruleset: 'pf1', id: 'mk' + lvl, level: lvl,
        bab: Math.floor(lvl * 0.75),
        abilities: { str: strScore, dex: 10, con: 12, int: 10, wis: 14, cha: 10 },
        baseAbilities: { str: strScore, dex: 10, con: 12, int: 10, wis: 14, cha: 10 },
        levelProgression: mkRows([['Monk', lvl]]),
        feats: [], buffs: [], weapons: [wep],
        legoEvaluation: { attackProfiles: { flurryProfile: flEv.flurryProfile, spellCombatPenalty: 0 } }
      };
      return RE.evaluateWeaponAttack(ch, wep);
    };
    const m1 = mkMonk(1, 14);
    assert.strictEqual(JSON.stringify(Array.from(m1.iteratives)), '[1,1]', 'Lv 1 STR+2 Flurry = +1/+1');
    const m8 = mkMonk(8, 10);
    assert.strictEqual(JSON.stringify(Array.from(m8.iteratives)), '[6,6,1,1]', 'Lv 8 STR+0 Flurry = +6/+6/+1/+1');
    const m15 = mkMonk(15, 10);
    assert.strictEqual(JSON.stringify(Array.from(m15.iteratives)), '[13,13,8,8,3,3]', 'Lv 15 STR+0 Flurry = +13/+13/+8/+8/+3/+3');
  });

  // 05. Brawler Martial Flexibility guardrails & enterModeWithCast slot cap
  test('05. Brawler rejects duplicate Dodge & non-Combat feats; enterModeWithCast aborts when out of slots', () => {
    const braw = {
      schemaVersion: 3, ruleset: 'pf1', id: 'br-g', level: 6,
      levelProgression: mkRows([['Brawler', 6]]),
      feats: [{ id: 'feat-dodge', name: 'Dodge', category: 'Combat' }],
      buffs: [], weapons: []
    };
    CS.replaceDoc(braw, { skipHistory: true, persist: false });
    const dupOut = CS.dispatchWithMeta({ type: 'combat/setTempFeats', payload: { feats: [{ id: 'feat-dodge', name: 'Dodge', category: 'Combat' }] } });
    assert.strictEqual(dupOut.outcome.status, 'temp_feat_duplicate', 'Must reject already-owned Dodge');
    assert.strictEqual(RE.getEffectiveFeats(CS.getDoc()).length, 1);

    const catOut = CS.dispatchWithMeta({ type: 'combat/setTempFeats', payload: { feats: [{ id: 'feat-iron-will', name: 'Iron Will', category: 'General' }] } });
    assert.strictEqual(catOut.outcome.status, 'temp_feat_not_combat', 'Must reject non-Combat feat by default');

    // getEffectiveFeats also deduplicates direct tempOverlays injection
    const rawDup = Object.assign({}, braw, { tempOverlays: { feats: [{ id: 'feat-dodge', name: 'Dodge', category: 'Combat' }] } });
    assert.strictEqual(RE.getEffectiveFeats(rawDup).length, 1, 'getEffectiveFeats must dedupe owned Dodge');

    // enterModeWithCast atomic slot exhaustion abort
    CS.replaceDoc({
      schemaVersion: 3, ruleset: 'pf1', id: 'br-slot', level: 11,
      activeModes: {},
      buffs: [],
      spellcasting: { cl: 11, spontaneousSlots: [{ level: 1, total: 2, daily: 2, used: 2 }] }
    }, { skipHistory: true, persist: false });
    const castOut = CS.dispatchWithMeta({
      type: 'combat/enterModeWithCast',
      payload: { entryId: 'cab-bloodrage', modeId: 'bloodrage', spell: { id: 'spl-shield', name: 'Shield', level: 1, discipline: 'spontaneous', effects: [{ type: 'stat', targets: ['ac.shield'], value: 4, btype: 'Shield' }] }, consumeSlot: true }
    });
    assert.strictEqual(castOut.outcome.status, 'insufficient_slots', 'Must abort when used + cost > cap');
    assert.strictEqual(CS.getDoc().activeModes['cab-bloodrage'], undefined, 'Mode must NOT activate on insufficient_slots');
    assert.strictEqual(CS.getDoc().spellcasting.spontaneousSlots[0].used, 2, 'Slot used count must NOT increment past cap');
  });

  // 06. Hunter Enhancement/Competence & progression Teamwork + Unchained Eidolon + WM Lv3 + Greater Shield Ally + Greater Bane
  test('06. Hunter bonus types/progression Teamwork, Protean free flight, WM Lv3 +1, Greater Shield Ally +4 & Greater Bane', () => {
    const hunProg = mkRows([['Hunter', 8]]);
    hunProg[2].feats.push({ id: 'feat-pack-flank', name: 'Pack Flanking', category: 'Teamwork' });
    hunProg[5].feats.push({ id: 'feat-custom-tw', name: 'Shielded Caster', category: 'Teamwork' });
    const hun = RE.resolveHunterFocus({
      ruleset: 'pf1', level: 8, levelProgression: hunProg,
      animalFocus: ['bull', 'owl'], feats: []
    }, { id: 'wolf' });
    assert.strictEqual(hun.masterBonuses[0].type, 'Enhancement', 'Bull Animal Focus must be Enhancement (not Inherent)');
    assert.strictEqual(hun.masterBonuses[1].type, 'Competence', 'Owl Animal Focus must be Competence');
    assert.ok(hun.sharedTeamworkFeats.includes('Pack Flanking'), 'Must share progression Teamwork feat');
    assert.ok(hun.sharedTeamworkFeats.includes('Shielded Caster'), 'Must share custom category Teamwork feat from progression');

    const prot = RE.getRuleset('pf1').resolveEidolonBuilder({ ruleset: 'pf1', level: 8, levelProgression: mkRows([['Summoner', 8]]), feats: [] }, {
      baseForm: 'biped', effectiveLevel: 8, unchainedSubtype: 'protean', evolutions: []
    });
    assert.strictEqual(prot.totalPool, 6, 'PU Table 1-6 Lv 8 = 6 pt');
    assert.strictEqual(prot.stats.speed.fly, 30, 'Protean free flight grants 30 ft fly speed');

    const wmt3 = RE.evaluateV3Entry(byId('cab-arch-weapon-master-training'), { character: { activeModes: { 'cab-arch-weapon-master-training': 'wm-weapon-training-active' } }, level: 3, classLevel: 3 });
    assert.strictEqual(wmt3.modifiers.find(m => m.target === 'atk.weapon')?.value, 1, 'Weapon Master Lv 3 Weapon Training = +1');

    const gsa = RE.evaluateV3Entry(byId('cab-greater-shield-ally'), { character: { activeModes: { 'cab-greater-shield-ally': 'greater-shield-ally' } }, level: 12, classLevel: 12 });
    assert.strictEqual(gsa.modifiers.find(m => m.target === 'ac.shield')?.value, 4, 'Greater Shield Ally AC = +4');
    assert.strictEqual(gsa.modifiers.find(m => m.target === 'save.all')?.value, 4, 'Greater Shield Ally Saves = +4');

    const gb = RE.evaluateV3Entry(byId('cab-greater-bane'), { character: { activeModes: { 'cab-greater-bane': 'greater-bane' } }, level: 12, classLevel: 12 });
    assert.ok((gb.weaponOverlays || []).some(o => (o.qualities || []).includes('Greater Bane')));
  });

  // 07. Multiclass Archetype @classLevel Resolution (both sourceClass & archetypeOf fallback, NO explicit classLevel)
  test('07. Archetype @classLevel resolves to parent class in multiclass builds via sourceClass and archetypeOf', () => {
    const f3r9 = {
      schemaVersion: 3, ruleset: 'pf1', id: 'mc-wm', level: 12,
      levelProgression: mkRows([['Fighter', 3], ['Rogue', 9]]),
      activeModes: { 'cab-arch-weapon-master-training': 'wm-weapon-training-active' }
    };
    const wmt = byId('cab-arch-weapon-master-training');
    const wmtEv = RE.evaluateV3Entry(wmt, { character: f3r9 });
    assert.strictEqual(wmtEv.modifiers.find(m => m.target === 'atk.weapon')?.value, 1, 'Ftr3/Rog9 Weapon Master Training must be +1 (NOT +3)');

    // Strip sourceClass to verify archetypeOf fallback directly!
    const wmtNoSrc = Object.assign({}, wmt);
    delete wmtNoSrc.sourceClass;
    const wmArch = byId('arch-weapon-master');
    const f3r9Fb = Object.assign({}, f3r9, { customDb: [wmArch] });
    const wmtFbEv = RE.evaluateV3Entry(wmtNoSrc, { character: f3r9Fb });
    assert.strictEqual(wmtFbEv.modifiers.find(m => m.target === 'atk.weapon')?.value, 1, 'archetypeOf fallback must resolve Ftr3/Rog9 to classLevel 3 (+1)');

    const r4f8 = {
      schemaVersion: 3, ruleset: 'pf1', id: 'mc-sc', level: 12,
      levelProgression: mkRows([['Rogue', 4], ['Fighter', 8]])
    };
    const scCtx = RE.buildV3FormulaContext(r4f8, byId('cab-arch-scouts-charge'), {});
    assert.strictEqual(scCtx.classLevel, 4, 'Rog4/Ftr8 Scout must resolve classLevel to 4 (2d6, NOT 6d6)');

    const b6f6 = {
      schemaVersion: 3, ruleset: 'pf1', id: 'mc-ee', level: 12,
      levelProgression: mkRows([['Barbarian', 6], ['Fighter', 6]])
    };
    const eeEv = RE.evaluateV3Entry(byId('cab-arch-extreme-endurance'), { character: b6f6 });
    assert.strictEqual(eeEv.defenses[0].value, 1, 'Barb6/Ftr6 Extreme Endurance must be 1 (NOT 3)');
  });

  // 08. SrdCompendium async switch race guard (_rulesetGen)
  test('08. SrdCompendium generation guard prevents stale 3.5e initIndex from poisoning IDB after PF1 switch', () => {
    const scCode = fs.readFileSync(path.join(ROOT, 'srd_compendium.js'), 'utf8');
    assert.ok(scCode.includes('let _rulesetGen = 0;'), 'Must declare _rulesetGen');
    assert.ok(scCode.includes('_rulesetGen += 1;'), 'initForRuleset must increment _rulesetGen');
    assert.ok(scCode.includes('if (gen !== _rulesetGen) return false;'), 'initIndex must abort after await on gen mismatch');
    assert.ok(scCode.includes('if (gen !== _rulesetGen || !records) return false;'), 'ensureChunkLoaded must abort stale chunks');
    assert.ok(scCode.includes('if (gen !== _rulesetGen) return null;'), 'fetchJsonChunk must abort before idbSet on gen mismatch');
  });

  // 09. Atomic enterModeWithCast edge cases (missing slot row, missing spellcasting, already-cast prepared, legacy 3.5e tag)
  test('09. enterModeWithCast aborts cleanly on missing slot row, missing spellcasting, or cast prepared spell, and tags legacy docs dnd35', () => {
    // Missing spellcasting
    CS.replaceDoc({ schemaVersion: 3, ruleset: 'pf1', id: 'em-no-sp', level: 11, activeModes: {}, buffs: [] }, { skipHistory: true, persist: false });
    let out = CS.dispatchWithMeta({
      type: 'combat/enterModeWithCast',
      payload: { entryId: 'cab-bloodrage', modeId: 'bloodrage', spell: { id: 'spl-shield', name: 'Shield', level: 1, discipline: 'spontaneous', effects: [{ type: 'stat', targets: ['ac.shield'], value: 4, btype: 'Shield' }] }, consumeSlot: true }
    });
    assert.strictEqual(out.outcome.status, 'no_slot_available');
    assert.strictEqual(CS.getDoc().activeModes['cab-bloodrage'], undefined);

    // Missing slot row for Lv 2
    CS.replaceDoc({ schemaVersion: 3, ruleset: 'pf1', id: 'em-no-row', level: 11, activeModes: {}, buffs: [], spellcasting: { cl: 11, spontaneousSlots: [{ level: 1, total: 2, daily: 2, used: 0 }] } }, { skipHistory: true, persist: false });
    out = CS.dispatchWithMeta({
      type: 'combat/enterModeWithCast',
      payload: { entryId: 'cab-bloodrage', modeId: 'bloodrage', spell: { id: 'spl-bs', name: "Bull's Strength", level: 2, discipline: 'spontaneous', effects: [{ type: 'stat', targets: ['str'], value: 4, btype: 'Enhancement' }] }, consumeSlot: true }
    });
    assert.strictEqual(out.outcome.status, 'no_slot_available');
    assert.strictEqual(CS.getDoc().activeModes['cab-bloodrage'], undefined);

    // Prepared spell already cast
    CS.replaceDoc({
      schemaVersion: 3, ruleset: 'pf1', id: 'em-prep', level: 11, activeModes: {}, buffs: [],
      spellcasting: { cl: 11, preparedSlots: [{ level: 1, total: 2, daily: 2, used: 0 }], preparedSpells: [{ id: 'spl-shield', name: 'Shield', level: 1, isCast: true }] }
    }, { skipHistory: true, persist: false });
    out = CS.dispatchWithMeta({
      type: 'combat/enterModeWithCast',
      payload: { entryId: 'cab-bloodrage', modeId: 'bloodrage', spell: { id: 'spl-shield', name: 'Shield', level: 1, discipline: 'prepared', spellIndex: 0, effects: [{ type: 'stat', targets: ['ac.shield'], value: 4, btype: 'Shield' }] }, consumeSlot: true }
    });
    assert.strictEqual(out.outcome.status, 'spell_already_cast');
    assert.strictEqual(CS.getDoc().activeModes['cab-bloodrage'], undefined);

    // Legacy doc without explicit ruleset defaults buff tag to dnd35 (never pf1)
    CS.replaceDoc({
      schemaVersion: 3, id: 'em-leg', level: 5, activeModes: {}, buffs: [],
      spellcasting: { cl: 5, spontaneousSlots: [{ level: 1, total: 2, daily: 2, used: 0 }] }
    }, { skipHistory: true, persist: false });
    out = CS.dispatchWithMeta({
      type: 'combat/enterModeWithCast',
      payload: { entryId: 'cab-rage', modeId: 'rage', spell: { id: 'spl-shield', name: 'Shield', level: 1, discipline: 'spontaneous', effects: [{ type: 'stat', targets: ['ac.shield'], value: 4, btype: 'Shield' }] }, consumeSlot: true }
    });
    assert.strictEqual(out.outcome.status, 'mode_entered_with_cast');
    assert.strictEqual(CS.getDoc().buffs[0].ruleset, 'dnd35');
  });

  // 10. Monk Flurry fractional BAB & non-monk weapon gate
  test('10. Monk Flurry handles fractional BAB (Monk 2 / Rogue 2 = +1/+1) and skips non-monk weapons', () => {
    const flEntry = byId('cab-flurry-of-blows');
    const flEv2 = RE.evaluateV3Entry(flEntry, { character: { activeModes: { 'cab-flurry-of-blows': 'flurry' } }, level: 4, classLevel: 2 });
    const unWep = { id: 'w-un', name: 'Unarmed Strike', type: 'Weapon', damage: '1d6', grip: '1-Hand' };
    const lsWep = { id: 'w-ls', name: 'Longsword', type: 'Weapon', damage: '1d8', grip: '1-Hand' };
    const m2r2 = {
      schemaVersion: 3, ruleset: 'pf1', id: 'm2r2', level: 4, bab: 3,
      settings: { progressionSystem: 'fractional' },
      abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      baseAbilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      levelProgression: mkRows([['Monk', 2], ['Rogue', 2]]),
      feats: [], buffs: [], weapons: [unWep, lsWep],
      legoEvaluation: { attackProfiles: { flurryProfile: flEv2.flurryProfile, spellCombatPenalty: 0 } }
    };
    const unEval = RE.evaluateWeaponAttack(m2r2, unWep);
    assert.strictEqual(JSON.stringify(Array.from(unEval.iteratives)), '[1,1]', 'Fractional Monk 2/Rogue 2 Flurry must be +1/+1 (not +2/+2)');
    const lsEval = RE.evaluateWeaponAttack(m2r2, lsWep);
    assert.strictEqual(lsEval.iteratives.length, 1, 'Non-monk Longsword must NOT get Flurry extra attack');
    assert.ok(!lsEval.attackBonusItems.some(i => /Flurry/i.test(i.source || '')), 'Non-monk Longsword must NOT get Flurry penalty');
  });

  // 11. 3.5e strict isolation for Wave 4 overlays, tagged duplicate Dodge, and unknown/legacy ruleset hydration
  test('11. 3.5e ignores/rejects PF1 overlays, strips feat tags on dedupe, and blocks pf2/legacy-pf1 hydration', () => {
    const d35 = {
      schemaVersion: 3, ruleset: 'dnd35', id: 'd35-iso', level: 5,
      feats: [{ id: 'f-d', name: 'Dodge' }],
      activePersona: { kind: 'medium_spirit', spirit: 'champion', influence: 3 },
      tempOverlays: { feats: [{ id: 'f-pa', name: 'Power Attack', category: 'Combat' }] }
    };
    assert.strictEqual(RE.resolveActivePersona(d35), null, '3.5e doc must ignore PF1 activePersona');
    assert.strictEqual(RE.getEffectiveFeats(d35).length, 1, '3.5e doc must ignore PF1 tempOverlays.feats');

    CS.replaceDoc(d35, { skipHistory: true, persist: false });
    assert.strictEqual(CS.dispatchWithMeta({ type: 'combat/setActivePersona', payload: { kind: 'medium_spirit', spirit: 'champion' } }).outcome.status, 'ruleset_unsupported');
    assert.strictEqual(CS.dispatchWithMeta({ type: 'combat/setTempFeats', payload: { feats: ['Power Attack'] } }).outcome.status, 'ruleset_unsupported');

    // Tagged duplicate Dodge blocked on PF1
    CS.replaceDoc({ schemaVersion: 3, ruleset: 'pf1', id: 'braw-tag', level: 4, levelProgression: mkRows([['Brawler', 4]]), feats: ['Dodge'] }, { skipHistory: true, persist: false });
    assert.strictEqual(CS.dispatchWithMeta({ type: 'combat/setTempFeats', payload: { feats: ['⚔️ Dodge'] } }).outcome.status, 'temp_feat_duplicate');

    // pf2 unknown ruleset must NOT trigger 3.5e hydration
    let pf2Calls = 0;
    const origComp = sb.window.SrdCompendium;
    sb.window.SrdCompendium = { getIndexData: () => null, isChunkLoaded: () => false, initIndex: () => { pf2Calls++; return Promise.resolve(false); } };
    RE._pendingSubsystemIndexInit = false;
    assert.strictEqual(RE.ensureSubsystemsHydrated({ ruleset: 'pf2', psionics: { powers: [{ name: 'Ego Whip' }] } }), false);
    assert.strictEqual(pf2Calls, 0, 'Unknown ruleset pf2 must NOT trigger 3.5e initIndex');
    sb.window.SrdCompendium = origComp;

    // Legacy rulesetId: 'pf1' must NOT request 3.5e srd_powers.json in collectRequiredChunks
    const legReq = RE.collectRequiredChunks({ rulesetId: 'pf1', psionics: { powers: [{ name: 'Ego Whip' }] } }, { chunks: { 'srd_powers.json': {} } });
    assert.ok(!legReq.includes('srd_powers.json'), 'Legacy rulesetId: pf1 must NOT add srd_powers.json');
  });

  // 12. Default Buff/Debuff Presets, Ruleset Display Name & Death HP Condition Isolation
  test('12. Default buffs/debuffs, display names, and death HP thresholds isolate PF1e from 3.5e', () => {
    const pf1Buffs = RE.getDefaultBuffs({ ruleset: 'pf1' });
    const d35Buffs = RE.getDefaultBuffs({ ruleset: 'dnd35' });
    assert.ok(!pf1Buffs.some(b => /punishing stance/i.test(b.name || '')), 'PF1e must NOT include ToB Punishing Stance');
    assert.ok(d35Buffs.some(b => /punishing stance/i.test(b.name || '')), '3.5e must retain Punishing Stance');
    const pf1Ic1 = pf1Buffs.find(b => b.id === 'buf-inspire-courage-1');
    const d35Ic1 = d35Buffs.find(b => b.id === 'buf-inspire-courage-1');
    assert.ok(/Bard 1-4/i.test(pf1Ic1?.source || ''), 'PF1e Inspire Courage +1 must be Bard 1-4');
    assert.ok(/Bard 1-7/i.test(d35Ic1?.source || ''), '3.5e Inspire Courage +1 must be Bard 1-7');
    const pf1Cat = pf1Buffs.find(b => b.id === 'buf-cats-grace');
    assert.ok(/Belt of Incredible Dexterity/i.test(pf1Cat?.notes || ''), 'PF1e Cat\'s Grace must reference Belt of Incredible Dexterity');

    const pf1Debuffs = RE.getDefaultDebuffs({ ruleset: 'pf1' });
    const d35Debuffs = RE.getDefaultDebuffs({ ruleset: 'dnd35' });
    assert.ok(pf1Debuffs.every(d => !/D&D 3\.5e/i.test(String(d.notes || ''))), 'PF1e debuffs must have zero D&D 3.5e labels');
    const pf1Ed = pf1Debuffs.find(d => /energy drain/i.test(d.name || ''));
    assert.ok(!/Effective Caster Level/i.test(pf1Ed?.notes || ''), 'PF1e Energy Drain must omit 3.5e -4 Effective Caster Level');
    assert.ok(d35Debuffs.some(d => /D&D 3\.5e RAW/i.test(String(d.notes || ''))), '3.5e debuffs must retain D&D 3.5e RAW labels');

    assert.strictEqual(RE.getRulesetDisplayName({ ruleset: 'pf1' }), 'PF1e');
    assert.strictEqual(RE.getRulesetDisplayName({ ruleset: 'dnd35' }), 'D&D 3.5e');

    assert.strictEqual(RE.evaluateHpCondition({ current: -12, max: 30 }, { ruleset: 'pf1', abilities: { con: 16 } }).status, 'dying');
    assert.strictEqual(RE.evaluateHpCondition({ current: -12, max: 30 }, { ruleset: 'dnd35', abilities: { con: 16 } }).status, 'dead');
  });

  return { passed, elapsedMs: Date.now() - startMs };
}

if (require.main === module) {
  const res = runPf1AuditRegressionTests();
  console.log(`✅ PF1AuditRegressions: ${res.passed}/${res.passed} PASSED (${res.elapsedMs}ms)`);
}

module.exports = { runPf1AuditRegressionTests };
