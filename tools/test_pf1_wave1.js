#!/usr/bin/env node
'use strict';

/**
 * Deterministic PF1e Wave 1 Core+APG ClassAbility & Archetype V3 Test Suite (`tools/test_pf1_wave1.js`)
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

function runPf1Wave1Tests() {
  const startMs = Date.now();
  const sb = makeSandbox();
  const RE = sb.RuleEngine;
  const cr = JSON.parse(fs.readFileSync(path.join(ROOT, 'database', 'pf1', 'srd_classes_races.json'), 'utf8'));
  const byId = id => {
    const found = cr.find(e => e.id === id);
    return found ? JSON.parse(JSON.stringify(found)) : null;
  };
  const { WAVE1_CAB_PATCHES, WAVE1_ARCHETYPE_PROGRESSIONS } = require('./pf1_wave1_mechanics.js');

  let passed = 0;
  function test(name, fn) {
    try {
      fn();
      passed++;
    } catch (err) {
      throw new Error(`${name}: ${err.message}`);
    }
  }

  // 1. Corpus coverage check
  test('01. All Wave 1 Core+APG cab-* entries carry V3 effects[] or modes[] (>= 60 active ClassAbilities)', () => {
    for (const id of Object.keys(WAVE1_CAB_PATCHES)) {
      const ent = byId(id);
      assert.ok(ent, `Missing ${id}`);
      const hasMech = (ent.effects || []).length > 0 || (ent.modes || []).length > 0;
      assert.ok(hasMech, `${id} has no V3 effects/modes`);
    }
    const activeCount = cr.filter(e => e.type === 'ClassAbility' && (((e.effects || []).length > 0) || ((e.modes || []).length > 0) || ((e.powers || []).length > 0))).length;
    assert.ok(activeCount >= 60, `Expected >= 60 active PF1 ClassAbilities, got ${activeCount}`);
  });

  // 2. Paladin Smite Evil, Lay on Hands, Aura of Courage
  test('02. Paladin Smite Evil, Lay on Hands & Aura of Courage scale cleanly', () => {
    const se = byId('cab-smite-evil');
    const ev = RE.evaluateV3Entry(se, { character: { activeModes: { 'cab-smite-evil': 'smite-evil' } }, level: 7, classLevel: 7, chaMod: 3 });
    assert.strictEqual(ev.resources[0].max, 3, 'Lv 7 Smite Evil = 3/day');
    assert.strictEqual((ev.modifiers || []).find(m => m.target === 'atk.all')?.value, 3);
    assert.strictEqual((ev.modifiers || []).find(m => m.target === 'dmg.all')?.value, 7);
    assert.strictEqual((ev.modifiers || []).find(m => m.target === 'ac.deflection')?.value, 3);

    const loh = RE.evaluateV3Entry(byId('cab-lay-on-hands'), { character: {}, level: 7, classLevel: 7, chaMod: 3 });
    assert.strictEqual(loh.resources[0].max, 6, 'Lv 7 CHA+3 Lay on Hands = 6/day');

    const aoc = byId('cab-aura-of-courage');
    const aocEv = RE.evaluateV3Entry(aoc, { character: {}, level: 3, classLevel: 3 });
    assert.strictEqual(aocEv.defenses[0].target, 'fear');
    assert.strictEqual(aocEv.ruleFlags.immuneFear, true);
  });

  // 3. Bard Bardic Performance & Inspire Courage
  test('03. Bard Bardic Performance pool & Inspire Courage scaling', () => {
    const bp = RE.evaluateV3Entry(byId('cab-bardic-performance'), { character: {}, level: 5, classLevel: 5, chaMod: 3 });
    assert.strictEqual(bp.resources[0].max, 15, 'Lv 5 CHA+3 Bardic Performance = 15 rounds');

    const ic5 = RE.evaluateV3Entry(byId('cab-inspire-courage'), { character: { activeModes: { 'cab-inspire-courage': 'inspire-courage' } }, level: 5, classLevel: 5 });
    assert.strictEqual((ic5.modifiers || []).find(m => m.target === 'atk.all')?.value, 2, 'Lv 5 Inspire Courage = +2');
    const ic11 = RE.evaluateV3Entry(byId('cab-inspire-courage'), { character: { activeModes: { 'cab-inspire-courage': 'inspire-courage' } }, level: 11, classLevel: 11 });
    assert.strictEqual((ic11.modifiers || []).find(m => m.target === 'atk.all')?.value, 3, 'Lv 11 Inspire Courage = +3');
  });

  // 4. Barbarian Fast Movement, DR, Uncanny Dodge
  test('04. Barbarian Fast Movement, DR scaling & Uncanny Dodge', () => {
    const fm = byId('cab-fast-movement');
    assert.ok(fm.effects.length > 0 && fm.effects[0].type === 'when');
    const dr7 = RE.evaluateV3Entry(byId('cab-damage-reduction'), { character: {}, level: 7, classLevel: 7 });
    const dr10 = RE.evaluateV3Entry(byId('cab-damage-reduction'), { character: {}, level: 10, classLevel: 10 });
    assert.ok(dr7 && dr10);
    const ud = byId('cab-uncanny-dodge');
    assert.ok(ud.effects.some(e => e.flag === 'uncannyDodge'));
  });

  // 5. Monk AC Bonus, Fast Movement & Diamond Soul
  test('05. Monk AC Bonus, Fast Movement & Diamond Soul SR', () => {
    const ac = RE.evaluateV3Entry(byId('cab-ac-bonus-mnk'), { character: { activeModes: { 'cab-ac-bonus-mnk': 'monk-ac-unarmored' } }, level: 8, classLevel: 8, wisMod: 3 });
    assert.strictEqual((ac.modifiers || []).find(m => m.target === 'ac.dodge')?.value, 5, 'Lv 8 WIS+3 Monk AC = +5');

    const spd = RE.evaluateV3Entry(byId('cab-fast-movement-mnk'), { character: { activeModes: { 'cab-fast-movement-mnk': 'monk-fast-movement' } }, level: 9, classLevel: 9 });
    assert.strictEqual((spd.modifiers || []).find(m => m.target === 'speed.land')?.value, 30, 'Lv 9 Monk Fast Movement = +30 ft');

    const ds = RE.evaluateV3Entry(byId('cab-diamond-soul'), { character: {}, level: 13, classLevel: 13 });
    assert.strictEqual((ds.modifiers || []).find(m => m.target === 'sr')?.value, 23, 'Lv 13 Diamond Soul = SR 23');
  });

  // 6. Rogue Sneak Attack, Evasion, Trapfinding
  test('06. Rogue Sneak Attack, Evasion & Trapfinding', () => {
    const sa = byId('cab-sneak-attack');
    assert.strictEqual(sa.effects[0].type, 'when');
    assert.ok(sa.effects[0].branches[0].effects[0].dice.includes('d6'));
    assert.ok(byId('cab-evasion').effects.some(e => e.flag === 'evasion'));
    const tf = RE.evaluateV3Entry(byId('cab-trapfinding'), { character: { activeModes: { 'cab-trapfinding': 'trapfinding-traps' } }, level: 6, classLevel: 6 });
    assert.strictEqual((tf.modifiers || []).find(m => m.target === 'skill.perception')?.value, 3, 'Lv 6 Trapfinding = +3');
  });

  // 7. Inquisitor, Cavalier, Alchemist
  test('07. Inquisitor Cunning Initiative/Stern Gaze, Cavalier Challenge & Alchemist Bombs', () => {
    const ci = RE.evaluateV3Entry(byId('cab-cunning-initiative'), { character: {}, level: 4, classLevel: 4, wisMod: 3 });
    assert.strictEqual((ci.modifiers || []).find(m => m.target === 'init')?.value, 3);

    const sg = RE.evaluateV3Entry(byId('cab-stern-gaze'), { character: {}, level: 6, classLevel: 6 });
    assert.strictEqual((sg.modifiers || []).find(m => m.target === 'skill.intimidate')?.value, 3);

    const ch = RE.evaluateV3Entry(byId('cab-challenge-cav'), { character: { activeModes: { 'cab-challenge-cav': 'challenge-active' } }, level: 7, classLevel: 7 });
    assert.strictEqual(ch.resources[0].max, 3, 'Lv 7 Challenge = 3/day');
    assert.strictEqual((ch.modifiers || []).find(m => m.target === 'dmg.melee')?.value, 7);
    assert.strictEqual((ch.modifiers || []).find(m => m.target === 'ac.all')?.value, -2);

    const bm = RE.evaluateV3Entry(byId('cab-bomb'), { character: {}, level: 8, classLevel: 8, intMod: 4 });
    assert.strictEqual(bm.resources[0].max, 12, 'Lv 8 INT+4 Bombs = 12/day');
  });

  // 8. 5 Core+APG Archetype progressions & resolved refIds
  test('08. All 5 Core+APG Archetypes have populated progression.levels[] with valid refIds', () => {
    for (const archId of Object.keys(WAVE1_ARCHETYPE_PROGRESSIONS)) {
      const arch = byId(archId);
      assert.ok(arch, `Missing archetype ${archId}`);
      assert.ok(arch.progression && Array.isArray(arch.progression.levels) && arch.progression.levels.length >= 2, `${archId} needs >= 2 levels`);
      for (const lv of arch.progression.levels) {
        for (const f of lv.features) {
          assert.ok(byId(f.refId), `Unresolved archetype feature refId ${f.refId} on ${archId}`);
        }
      }
    }
    const inv = byId('cab-arch-invulnerability');
    assert.ok(inv && inv.effects.length > 0);
  });

  return { passed, elapsedMs: Date.now() - startMs };
}

if (require.main === module) {
  const res = runPf1Wave1Tests();
  console.log(`✅ PF1Wave1 tests: ${res.passed}/${res.passed} PASSED (${res.elapsedMs}ms)`);
}

module.exports = { runPf1Wave1Tests };
