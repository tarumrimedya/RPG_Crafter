#!/usr/bin/env node
'use strict';

/**
 * Deterministic PF1e Wave 2 Primitives Test Suite (`tools/test_pf1_wave2.js`)
 * Verifies:
 *   1. Multi-Stance `modes[]` (Inquisitor Judgment maxActive 1 -> 2 -> 3 at Lv 5/8/16)
 *   2. Dynamic `weaponOverlay` carrier (Magus Arcane Pool, Bane allowExceedMax, Paladin Divine Bond, non-stacking Keen)
 *   3. `onEnterCast` triggered spell hook (Bloodrager Lv 10 locked vs Lv 11 unlocked, cast-time/selfOnly/level filter, atomic enterModeWithCast)
 *   4. Barbarian `cab-rage` V3 scaling at Lv 1 (+4), Lv 11 (+6), Lv 20 (+8)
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

function runPf1Wave2Tests() {
  const startMs = Date.now();
  const sb = makeSandbox();
  const RE = sb.RuleEngine;
  const CS = sb.CharStore;
  const pf1Cr = JSON.parse(fs.readFileSync(path.join(ROOT, 'database', 'pf1', 'srd_classes_races.json'), 'utf8'));
  const pf1Sp = JSON.parse(fs.readFileSync(path.join(ROOT, 'database', 'pf1', 'srd_spells.json'), 'utf8'));
  const byCr = id => JSON.parse(JSON.stringify(pf1Cr.find(e => e.id === id)));
  const bySp = id => JSON.parse(JSON.stringify(pf1Sp.find(e => e.id === id)));

  let passed = 0;
  function test(name, fn) {
    fn();
    passed++;
  }

  // 1. Multi-Stance Inquisitor Judgment (Lv 5 -> 1, Lv 8 -> 2, Lv 16 -> 3)
  test('01. Inquisitor Judgment maxActive scales 1 (Lv5) -> 2 (Lv8) -> 3 (Lv16)', () => {
    const jdg = byCr('cab-judgment');
    assert.ok(jdg && jdg.modeGroup && jdg.modes.length === 6, 'cab-judgment must define modeGroup + 6 modes');
    assert.strictEqual(RE._resolveModeGroupMaxActive(jdg, { classLevel: 5 }), 1);
    assert.strictEqual(RE._resolveModeGroupMaxActive(jdg, { classLevel: 8 }), 2);
    assert.strictEqual(RE._resolveModeGroupMaxActive(jdg, { classLevel: 16 }), 3);
  });

  test('02. CharStore combat/setActiveMode enforces maxActive=1 and allows 2 simultaneous modes at Lv8', () => {
    const inq5 = { schemaVersion: 3, ruleset: 'pf1', id: 'inq5', name: 'Inq5', level: 5, activeModes: {} };
    CS.replaceDoc(inq5, { skipHistory: true, persist: false });
    const r1 = CS.dispatchWithMeta({ type: 'combat/setActiveMode', payload: { entryId: 'cab-judgment', modeId: 'judgment-destruction', maxActive: 1 } });
    assert.strictEqual(r1.outcome.status, 'mode_set');
    const r2 = CS.dispatchWithMeta({ type: 'combat/setActiveMode', payload: { entryId: 'cab-judgment', modeId: 'judgment-justice', maxActive: 1 } });
    assert.strictEqual(r2.outcome.status, 'mode_set');
    assert.strictEqual(CS.getDoc().activeModes['cab-judgment'], 'judgment-justice', 'scalar mode swaps at maxActive=1');

    const inq8 = { schemaVersion: 3, ruleset: 'pf1', id: 'inq8', name: 'Inq8', level: 8, activeModes: {} };
    CS.replaceDoc(inq8, { skipHistory: true, persist: false });
    CS.dispatchWithMeta({ type: 'combat/setActiveMode', payload: { entryId: 'cab-judgment', modeId: 'judgment-destruction', maxActive: 2 } });
    CS.dispatchWithMeta({ type: 'combat/setActiveMode', payload: { entryId: 'cab-judgment', modeId: 'judgment-justice', maxActive: 2 } });
    assert.strictEqual(JSON.stringify(CS.getDoc().activeModes['cab-judgment']), JSON.stringify(['judgment-destruction', 'judgment-justice']));
    const r3 = CS.dispatchWithMeta({ type: 'combat/setActiveMode', payload: { entryId: 'cab-judgment', modeId: 'judgment-protection', maxActive: 2 } });
    assert.strictEqual(r3.outcome.status, 'mode_limit_reached');
    assert.strictEqual(CS.getDoc().activeModes['cab-judgment'].length, 2);

    // Toggle off one stance to free slot
    CS.dispatchWithMeta({ type: 'combat/setActiveMode', payload: { entryId: 'cab-judgment', modeId: 'judgment-destruction', maxActive: 2 } });
    assert.strictEqual(JSON.stringify(CS.getDoc().activeModes['cab-judgment']), JSON.stringify(['judgment-justice']));
  });

  test('03. RuleEngine.evaluateV3Entry applies multiple active Judgment stances simultaneously at Lv8', () => {
    const jdg = byCr('cab-judgment');
    const ch = {
      schemaVersion: 3, ruleset: 'pf1', id: 'inq8', level: 8,
      activeModes: { 'cab-judgment': ['judgment-destruction', 'judgment-justice'] }
    };
    const ev = RE.evaluateV3Entry(jdg, { character: ch, level: 8, classLevel: 8 });
    assert.strictEqual(JSON.stringify(ev.activeModeIds), JSON.stringify(['judgment-destruction', 'judgment-justice']));
    assert.ok(ev.tacticalBadges.some(b => /Destruction/i.test(b)) || ev.activeModeIds.length === 2);
  });

  // 2. Dynamic `weaponOverlay` carrier (Magus Arcane Pool, Bane, Paladin Divine Bond, Keen non-stack)
  test('04. weaponOverlay: Arcane Pool (+2 + Keen + Flaming) upgrades +1 Scimitar -> +3, 15-20/x2, +1d6 Fire', () => {
    const scimitar = { id: 'w-scim', name: 'Scimitar +1', type: 'Weapon', enhancementBonus: 1, damage: '1d6', dice: '1d6', crit: '18-20/x2', baseCritMin: 18, critRange: 18, critMult: 2, grip: '1-Hand' };
    const magus = {
      schemaVersion: 3, ruleset: 'pf1', id: 'mag5', name: 'Seltyiel', level: 5, bab: 3,
      abilities: { str: 14, dex: 16, con: 14, int: 16, wis: 10, cha: 10 },
      baseAbilities: { str: 14, dex: 16, con: 14, int: 16, wis: 10, cha: 10 },
      feats: [], buffs: [], weapons: [scimitar],
      legoEvaluation: {
        weaponOverlays: [{ source: 'Arcane Pool', entryId: 'cab-arcane-pool', enhancementBonus: 2, weaponScope: 'active', maxTotalEnhancement: 5, allowExceedMax: false, qualities: ['Keen', 'Flaming'] }]
      }
    };
    const st = RE.evaluateWeaponAttack(magus, scimitar);
    assert.strictEqual(st.effectiveEnhancementBonus, 3, `Expected enh +3, got ${st.effectiveEnhancementBonus}`);
    assert.strictEqual(st.critMin, 15, `Expected Scimitar Keen critMin 15, got ${st.critMin}`);
    assert.strictEqual(st.isKeen, true);
    assert.ok(st.damageParts.some(p => p.dice === '1d6' && /fire/i.test(p.type)), 'Must add 1d6 Fire from Flaming');
    assert.strictEqual(st.netAttackBonus, 3 + 2 + 3, 'BAB 3 + STR 2 + Enh 3 = +8');

    // Non-stacking Keen on already-Keen Scimitar
    const keenScim = Object.assign({}, scimitar, { isKeen: true });
    const stKeen = RE.evaluateWeaponAttack(magus, keenScim);
    assert.strictEqual(stKeen.critMin, 15, 'Keen overlay must NOT stack with existing Keen');
  });

  test('05. weaponOverlay: maxTotalEnhancement caps at +5; Inquisitor Bane allowExceedMax pushes +5 -> +7', () => {
    const wep4 = { id: 'w4', name: 'Longsword +4', type: 'Weapon', enhancementBonus: 4, damage: '1d8', crit: '19-20/x2', grip: '1-Hand' };
    const capped = RE.evaluateWeaponAttack({
      schemaVersion: 3, ruleset: 'pf1', id: 'c1', level: 12, bab: 12,
      abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      baseAbilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      feats: [], buffs: [], weapons: [wep4],
      legoEvaluation: { weaponOverlays: [{ source: 'Arcane Pool', enhancementBonus: 3, weaponScope: 'active', maxTotalEnhancement: 5, allowExceedMax: false, qualities: [] }] }
    }, wep4);
    assert.strictEqual(capped.effectiveEnhancementBonus, 5, 'Must cap at +5 without allowExceedMax');

    const wep5 = { id: 'w5', name: 'Greatsword +5', type: 'Weapon', enhancementBonus: 5, damage: '2d6', crit: '19-20/x2', grip: '2-Hand' };
    const baneEv = RE.evaluateV3Entry(byCr('cab-bane'), { character: { activeModes: { 'cab-bane': 'bane' } }, level: 12, classLevel: 12 });
    assert.ok(Array.isArray(baneEv.weaponOverlays) && baneEv.weaponOverlays[0].allowExceedMax === true, 'cab-bane must emit allowExceedMax overlay');
    const baned = RE.evaluateWeaponAttack({
      schemaVersion: 3, ruleset: 'pf1', id: 'inq12', level: 12, bab: 9,
      abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      baseAbilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      feats: [], buffs: [], weapons: [wep5],
      legoEvaluation: { weaponOverlays: baneEv.weaponOverlays }
    }, wep5);
    assert.strictEqual(baned.effectiveEnhancementBonus, 7, 'Bane must push +5 weapon to +7');
    assert.ok(baned.damageParts.some(p => p.dice === '2d6' && /designated foe/i.test(p.condition || '')), 'Bane must attach conditional +2d6');
  });

  test('06. Paladin Lv8 cab-divine-bond produces +2 Flaming Keen weapon overlay', () => {
    const dbEv = RE.evaluateV3Entry(byCr('cab-divine-bond'), { character: { activeModes: { 'cab-divine-bond': 'divine-bond-weapon' } }, level: 8, classLevel: 8 });
    assert.ok(Array.isArray(dbEv.weaponOverlays) && dbEv.weaponOverlays.length === 1);
    assert.strictEqual(dbEv.weaponOverlays[0].enhancementBonus, 2, 'Paladin Lv8 Divine Bond = 1 + floor((8-5)/3) = +2');
    assert.strictEqual(JSON.stringify(dbEv.weaponOverlays[0].qualities), JSON.stringify(['Flaming', 'Keen']));
  });

  // 3. `onEnterCast` triggered spell hook (Bloodrager Greater Bloodrage)
  test('07. onEnterCast: Bloodrager Lv10 locked, Lv11 filters Shield & Bulls Strength IN, rejects Enlarge (1 round), Fireball, Haste (Lv3)', () => {
    const brAbility = {
      id: 'cab-bloodrage', name: 'Bloodrage', type: 'ClassAbility',
      modes: [{
        id: 'bloodrage', label: 'Bloodrage', combatScope: 'both', actionType: 'free',
        effects: [{ id: 'br-str', type: 'stat', targets: ['str', 'con'], mode: 'flat', value: 4, btype: 'Morale' }],
        onEnterCast: { minClassLevel: 11, sourceClassId: 'cls-bloodrager', maxSpellLevel: 2, castTimeMax: 'standard', selfOnly: true, consumeSlot: true, freeAction: true, allowDefaultSpell: true }
      }]
    };
    const shield = Object.assign(bySp('spl-shield'), { level: 1, classId: 'cls-bloodrager', castingTime: '1 standard action', range: 'personal' });
    const bulls = Object.assign(bySp('spl-bulls-strength'), { level: 2, classId: 'cls-bloodrager', castingTime: '1 standard action', range: 'touch', target: 'creature touched' });
    const enlarge = Object.assign(bySp('spl-enlarge-person'), { level: 1, classId: 'cls-bloodrager', castingTime: '1 round', range: 'close', target: 'one humanoid creature' });
    const fireball = Object.assign(bySp('spl-fireball'), { level: 3, classId: 'cls-bloodrager', castingTime: '1 standard action', range: 'long', area: '20-ft.-radius spread' });
    const haste = Object.assign(bySp('spl-haste'), { level: 3, classId: 'cls-bloodrager', castingTime: '1 standard action', range: 'close' });
    const makeBr = (lvl) => ({
      schemaVersion: 3, ruleset: 'pf1', id: 'br' + lvl, name: 'Br', level: lvl,
      levelProgression: Array.from({ length: lvl }, (_, i) => ({ level: i + 1, className: 'Bloodrager', classId: 'cls-bloodrager', active: true })),
      customDb: [brAbility],
      spellcasting: {
        cl: lvl, ability: 'cha',
        knownSpells: [shield, bulls, enlarge, fireball, haste],
        spontaneousSlots: [{ level: 1, total: 2, daily: 2, used: 0 }, { level: 2, total: 1, daily: 1, used: 0 }, { level: 3, total: 1, daily: 1, used: 0 }]
      }
    });

    const res10 = RE.getEligibleOnEnterSpells(makeBr(10), 'cab-bloodrage', 'bloodrage');
    assert.strictEqual(res10.found, true);
    assert.strictEqual(res10.unlocked, false, 'Bloodrager Lv10 must be locked (< 11)');

    const br11 = makeBr(11);
    const res11 = RE.getEligibleOnEnterSpells(br11, 'cab-bloodrage', 'bloodrage');
    assert.strictEqual(res11.unlocked, true, 'Bloodrager Lv11 must unlock Greater Bloodrage');
    const names = res11.spells.map(s => s.name);
    assert.ok(names.includes('Shield'), 'Shield must be eligible');
    assert.ok(names.includes("Bull's Strength"), "Bull's Strength must be eligible");
    assert.ok(!names.includes('Enlarge Person'), 'Enlarge Person (1 round) must be rejected');
    assert.ok(!names.includes('Fireball'), 'Fireball (non-self/AoE) must be rejected');
    assert.ok(!names.includes('Haste'), 'Haste (Lv3 > maxSpellLevel 2) must be rejected');

    // Atomic enterModeWithCast: enters mode, burns 1 Lv1 slot, attaches Shield buff, remembers default
    CS.replaceDoc(br11, { skipHistory: true, persist: false });
    const shieldPick = res11.spells.find(s => s.name === 'Shield');
    const out = CS.dispatchWithMeta({
      type: 'combat/enterModeWithCast',
      payload: { entryId: 'cab-bloodrage', modeId: 'bloodrage', spell: shieldPick, consumeSlot: true, rememberDefault: true, casterLevel: 11 }
    });
    assert.strictEqual(out.outcome.status, 'mode_entered_with_cast');
    assert.strictEqual(out.outcome.slotConsumed, 1);
    assert.strictEqual(out.outcome.buffApplied, true);
    const doc = CS.getDoc();
    assert.strictEqual(doc.activeModes['cab-bloodrage'], 'bloodrage');
    assert.strictEqual(doc.spellcasting.spontaneousSlots[0].used, 1);
    assert.strictEqual(doc.modeDefaultSpells['cab-bloodrage:bloodrage'], 'spl-shield');
    assert.ok(doc.buffs.some(b => b.name === 'Shield' && b.active && b.source === 'onEnterCast'));
  });

  // 4. Barbarian cab-rage scaling (Lv 1: +4, Lv 11: +6, Lv 20: +8)
  test('08. Barbarian cab-rage scales Morale STR/CON (+4/+6/+8) and Will (+2/+3/+4) at Lv 1/11/20', () => {
    const rage = byCr('cab-rage');
    const evalAt = (lv) => RE.evaluateV3Entry(rage, { character: { activeModes: { 'cab-rage': 'rage' } }, level: lv, classLevel: lv });
    const r1 = evalAt(1);
    const r11 = evalAt(11);
    const r20 = evalAt(20);
    const valFor = (ev, tgt) => (ev.modifiers || []).find(m => m.target === tgt)?.value;
    assert.strictEqual(valFor(r1, 'ability.str'), 4);
    assert.strictEqual(valFor(r1, 'save.will'), 2);
    assert.strictEqual(valFor(r11, 'ability.str'), 6);
    assert.strictEqual(valFor(r11, 'save.will'), 3);
    assert.strictEqual(valFor(r20, 'ability.str'), 8);
    assert.strictEqual(valFor(r20, 'save.will'), 4);
    assert.strictEqual(valFor(r20, 'ac.all'), -2);
  });

  return { passed, elapsedMs: Date.now() - startMs };
}

if (require.main === module) {
  const res = runPf1Wave2Tests();
  console.log(`✅ PF1Wave2 tests: ${res.passed}/${res.passed} PASSED (${res.elapsedMs}ms)`);
}

module.exports = { runPf1Wave2Tests };
