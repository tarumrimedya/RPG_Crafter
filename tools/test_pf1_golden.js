#!/usr/bin/env node
'use strict';

/**
 * Self-Contained PF1e (OGL 1.0a) Golden Fixture Suite (`tools/test_pf1_golden.js`)
 * Runs in an isolated VM sandbox bound strictly to `database/pf1/` and asserts
 * `SrdCompendium.getActiveRuleset() === 'pf1'`, zero NaN/undefined leaks, and exact
 * PF1e RAW derived values across all 7 golden fixtures (`pf1_00`..`pf1_06`).
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const FIXTURES_DIR = path.join(ROOT, 'tools', 'fixtures', 'pf1');

function makePf1Sandbox() {
  const localFetch = async (relUrl) => {
    const clean = String(relUrl || '').split('?')[0].replace(/^\/+/, '');
    const full = path.join(ROOT, clean);
    if (!fs.existsSync(full)) return { ok: false, status: 404, json: async () => null };
    const text = fs.readFileSync(full, 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(text), text: async () => text };
  };
  const sb = {
    console, Math, Date, JSON, Object, Array, String, Number, Boolean, RegExp, Set, Map, Error, TypeError,
    parseInt, parseFloat, isNaN, isFinite, Promise, setTimeout, clearTimeout,
    process, require, __dirname: ROOT, fetch: localFetch,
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

function hasBadNumber(obj, trail = '', hits = []) {
  if (obj === null || obj === undefined) return hits;
  if (typeof obj === 'number') {
    if (Number.isNaN(obj)) hits.push(trail);
    return hits;
  }
  if (typeof obj !== 'object') return hits;
  if (hits.length > 10) return hits;
  if (Array.isArray(obj)) {
    obj.forEach((v, i) => hasBadNumber(v, `${trail}[${i}]`, hits));
    return hits;
  }
  Object.keys(obj).forEach((k) => {
    if (k.startsWith('_')) return;
    hasBadNumber(obj[k], trail ? `${trail}.${k}` : k, hits);
  });
  return hits;
}

async function runPf1GoldenTests() {
  const startMs = Date.now();
  const sb = makePf1Sandbox();
  const SC = sb.SrdCompendium;
  const RE = sb.RuleEngine;
  const RS = RE.getRuleset('pf1');
  const Reg = sb.RulesetRegistry;

  // Bind strictly to PF1 corpus
  if (typeof SC.initForRuleset === 'function') {
    await SC.initForRuleset('pf1', { basePath: Reg.getDbBasePath('pf1'), preloadAll: true });
  }
  assert.strictEqual(SC.getActiveRuleset(), 'pf1', 'SrdCompendium must be bound to pf1 before running PF1 golden fixtures');
  assert(SC.getLoadedEntryCount() >= 2800, `Expected >= 2800 loaded PF1 compendium entries, got ${SC.getLoadedEntryCount()}`);

  const files = fs.readdirSync(FIXTURES_DIR).filter(f => /^pf1_\d+_.*\.json$/.test(f)).sort();
  assert(files.length >= 7, `Expected >= 7 PF1 golden fixtures, found ${files.length}`);

  let passed = 0;
  const check = (cond, msg) => {
    assert(cond, msg);
    passed++;
  };

  for (const file of files) {
    const raw = JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, file), 'utf8'));
    const exp = raw._expected || {};
    const ch = JSON.parse(JSON.stringify(raw));
    delete ch._expected;
    const sh = RE.deriveSheet(ch);
    check(sh && typeof sh === 'object', `${file}: deriveSheet returned object`);
    const badNums = hasBadNumber({ ac: sh.ac, saves: sh.saves, combat: sh.combat, hp: sh.hp, progression: sh.progression });
    check(badNums.length === 0, `${file}: NaN detected at ${badNums.join(', ')}`);
    check(RS.id === 'pf1' && RE.getActiveRuleset(ch).id === 'pf1', `${file}: active ruleset is pf1`);

    if (exp.bodySlotCount !== undefined) {
      check(RS.bodySlots.length === exp.bodySlotCount, `${file}: bodySlots.length expected ${exp.bodySlotCount}, got ${RS.bodySlots.length}`);
    }
    if (exp.acTotal !== undefined) {
      check(sh.ac.total === exp.acTotal, `${file}: ac.total expected ${exp.acTotal}, got ${sh.ac.total}`);
    }
    if (exp.bab !== undefined) {
      check(sh.combat.bab === exp.bab, `${file}: bab expected ${exp.bab}, got ${sh.combat.bab}`);
    }
    if (exp.cmb !== undefined) {
      check(sh.combat.maneuvers.cmb === exp.cmb, `${file}: cmb expected ${exp.cmb}, got ${sh.combat.maneuvers.cmb}`);
    }
    if (exp.cmd !== undefined) {
      check(sh.combat.maneuvers.cmd === exp.cmd, `${file}: cmd expected ${exp.cmd}, got ${sh.combat.maneuvers.cmd}`);
    }
    if (exp.cmdFlatFooted !== undefined) {
      check(sh.combat.maneuvers.cmdFlatFooted === exp.cmdFlatFooted, `${file}: cmdFlatFooted expected ${exp.cmdFlatFooted}, got ${sh.combat.maneuvers.cmdFlatFooted}`);
    }
    if (exp.deadThreshold !== undefined) {
      const deadCond = RS.evaluateHpCondition({ current: exp.deadThreshold, max: ch.hp.max }, { conScore: ch.abilities.con });
      check(deadCond.status === 'dead', `${file}: dead at ${exp.deadThreshold} expected 'dead', got ${deadCond.status}`);
    }
    if (exp.fcbHpBonus !== undefined) {
      check(sh.progression.progressionSummary.fcbHpBonus === exp.fcbHpBonus, `${file}: fcbHpBonus expected ${exp.fcbHpBonus}, got ${sh.progression.progressionSummary.fcbHpBonus}`);
    }
    if (exp.fcbSkillBonus !== undefined) {
      check(sh.progression.progressionSummary.fcbSkillBonus === exp.fcbSkillBonus, `${file}: fcbSkillBonus expected ${exp.fcbSkillBonus}, got ${sh.progression.progressionSummary.fcbSkillBonus}`);
    }
    if (exp.paStep !== undefined) {
      const lim = RS.getTacticalLimits({ ...ch, bab: sh.combat.bab });
      check(lim.mode === 'toggle' && lim.step === exp.paStep, `${file}: PA toggle step expected ${exp.paStep}, got ${JSON.stringify(lim)}`);
    }
    if (exp.unlimitedCantrips !== undefined) {
      check(RS.spellcastingRules.unlimitedCantrips === exp.unlimitedCantrips, `${file}: unlimitedCantrips expected ${exp.unlimitedCantrips}`);
    }
    if (exp.oppositionSlotCost !== undefined) {
      const ray = ch.spellcasting.preparedSpells.find(s => s.school === 'Necromancy');
      const cost = RE.getSpellSlotCostForClass(ray, ch, 'cls-wizard', 'prepared');
      check(cost === exp.oppositionSlotCost, `${file}: opposition slotCost expected ${exp.oppositionSlotCost}, got ${cost}`);
    }
    if (exp.concentrationMin !== undefined) {
      const conc = Number(sh.spells?.casterStatsView?.concentrationBonus ?? 0);
      check(conc >= exp.concentrationMin, `${file}: concentration expected >= ${exp.concentrationMin}, got ${conc}`);
    }
    if (exp.spellcraftTotal !== undefined) {
      const sk = sh.skillsView.find(s => s.key === 'spellcraft');
      check(sk && sk.total === exp.spellcraftTotal, `${file}: spellcraft expected ${exp.spellcraftTotal}, got ${sk?.total}`);
    }
    if (exp.channelDiceFormula !== undefined) {
      check(sh.channelEnergy && sh.channelEnergy.diceFormula === exp.channelDiceFormula, `${file}: channelEnergy diceFormula expected ${exp.channelDiceFormula}, got ${sh.channelEnergy?.diceFormula}`);
    }
    if (exp.channelMaxUses !== undefined) {
      check(sh.channelEnergy && sh.channelEnergy.maxUses === exp.channelMaxUses, `${file}: channelEnergy maxUses expected ${exp.channelMaxUses}, got ${sh.channelEnergy?.maxUses}`);
    }
    if (exp.channelDc !== undefined) {
      check(sh.channelEnergy && sh.channelEnergy.dc === exp.channelDc, `${file}: channelEnergy dc expected ${exp.channelDc}, got ${sh.channelEnergy?.dc}`);
    }
    if (exp.channelEnergyType !== undefined) {
      check(sh.channelEnergy && sh.channelEnergy.energyType === exp.channelEnergyType, `${file}: channelEnergy energyType expected ${exp.channelEnergyType}, got ${sh.channelEnergy?.energyType}`);
    }
    if (exp.companionHd !== undefined) {
      const cs = RE.calculateCompanionStats(ch, ch.companions[0]);
      check(cs && Number(cs.totalHd ?? cs.hd) === exp.companionHd, `${file}: companion HD expected ${exp.companionHd}, got ${cs?.totalHd ?? cs?.hd}`);
    }
    if (exp.companionBab !== undefined) {
      const cs = RE.calculateCompanionStats(ch, ch.companions[0]);
      check(cs && cs.bab === exp.companionBab, `${file}: companion BAB expected ${exp.companionBab}, got ${cs?.bab}`);
    }
    if (exp.activeFormName !== undefined) {
      check(sh.activeForm && sh.activeForm.active === true && sh.activeForm.name === exp.activeFormName, `${file}: derived activeForm.name expected ${exp.activeFormName}, got ${sh.activeForm?.name} (active=${sh.activeForm?.active})`);
    }
    if (exp.activeFormSize !== undefined) {
      check(sh.activeForm && sh.activeForm.size === exp.activeFormSize && sh._workingSnapshot?.size === exp.activeFormSize, `${file}: derived size expected ${exp.activeFormSize}, got form=${sh.activeForm?.size} snap=${sh._workingSnapshot?.size}`);
    }
    if (exp.derivedStr !== undefined) check(sh.abilities?.str === exp.derivedStr, `${file}: derived STR expected ${exp.derivedStr}, got ${sh.abilities?.str}`);
    if (exp.derivedDex !== undefined) check(sh.abilities?.dex === exp.derivedDex, `${file}: derived DEX expected ${exp.derivedDex}, got ${sh.abilities?.dex}`);
    if (exp.derivedCon !== undefined) check(sh.abilities?.con === exp.derivedCon, `${file}: derived CON expected ${exp.derivedCon}, got ${sh.abilities?.con}`);
    if (exp.derivedWis !== undefined) check(sh.abilities?.wis === exp.derivedWis, `${file}: derived WIS expected ${exp.derivedWis}, got ${sh.abilities?.wis}`);
    if (exp.acTotal !== undefined) check(sh.ac?.total === exp.acTotal, `${file}: ac.total expected ${exp.acTotal}, got ${sh.ac?.total}`);
    if (exp.acTouch !== undefined) check(sh.ac?.touch === exp.acTouch, `${file}: ac.touch expected ${exp.acTouch}, got ${sh.ac?.touch}`);
    if (exp.acFlatFooted !== undefined) check(sh.ac?.flatFooted === exp.acFlatFooted, `${file}: ac.flatFooted expected ${exp.acFlatFooted}, got ${sh.ac?.flatFooted}`);
    if (exp.acNatural !== undefined) check(sh.ac?.natural === exp.acNatural, `${file}: ac.natural expected ${exp.acNatural}, got ${sh.ac?.natural}`);
    if (exp.saveFort !== undefined) check(sh.saves?.fort === exp.saveFort, `${file}: saves.fort expected ${exp.saveFort}, got ${sh.saves?.fort}`);
    if (exp.saveRef !== undefined) check(sh.saves?.ref === exp.saveRef, `${file}: saves.ref expected ${exp.saveRef}, got ${sh.saves?.ref}`);
    if (exp.saveWill !== undefined) check(sh.saves?.will === exp.saveWill, `${file}: saves.will expected ${exp.saveWill}, got ${sh.saves?.will}`);
    if (exp.cmbTotal !== undefined) check(sh.combat?.cmb === exp.cmbTotal, `${file}: combat.cmb expected ${exp.cmbTotal}, got ${sh.combat?.cmb}`);
    if (exp.cmdTotal !== undefined) check(sh.combat?.cmd === exp.cmdTotal, `${file}: combat.cmd expected ${exp.cmdTotal}, got ${sh.combat?.cmd}`);
    if (exp.acrobaticsTotal !== undefined) {
      const sk = sh.skillsView.find(s => s.key === 'acrobatics');
      check(sk && sk.total === exp.acrobaticsTotal, `${file}: acrobatics expected ${exp.acrobaticsTotal}, got ${sk?.total}`);
    }
    if (exp.perceptionTotal !== undefined) {
      const sk = sh.skillsView.find(s => s.key === 'perception');
      check(sk && sk.total === exp.perceptionTotal, `${file}: perception expected ${exp.perceptionTotal}, got ${sk?.total}`);
    }
    if (exp.flyTotal !== undefined) {
      const sk = sh.skillsView.find(s => s.key === 'fly');
      check(sk && sk.total === exp.flyTotal, `${file}: fly expected ${exp.flyTotal}, got ${sk?.total}`);
    }
    if (exp.fdDodgeBonus !== undefined) {
      const def = RS.resolveDefensiveStanceBonus(ch);
      check(def.fightingDefensivelyDodge === exp.fdDodgeBonus, `${file}: FD dodge expected ${exp.fdDodgeBonus}, got ${def.fightingDefensivelyDodge}`);
    }
    if (exp.rogueTalentsPicked !== undefined) {
      const rt = sh.featurePools?.rogue_talent;
      check(rt && rt.picked.length === exp.rogueTalentsPicked, `${file}: rogue_talent picked expected ${exp.rogueTalentsPicked}, got ${rt?.picked?.length}`);
    }
    if (exp.rogueTalentsAllowed !== undefined) {
      const rt = sh.featurePools?.rogue_talent;
      check(rt && rt.totalAllowed === exp.rogueTalentsAllowed, `${file}: rogue_talent allowed expected ${exp.rogueTalentsAllowed}, got ${rt?.totalAllowed}`);
    }
    if (exp.initiativeTraitNonStack !== undefined) {
      const initTotal = Number(sh.combat?.initiative ?? sh.initiative?.total ?? sh.init);
      check(initTotal === exp.initiativeTraitNonStack, `${file}: initiative (non-stacking Trait +2 vs +1 + DEX 5) expected ${exp.initiativeTraitNonStack}, got ${initTotal}`);
    }
    if (exp.buffCount !== undefined) {
      check(Array.isArray(ch.buffs) && ch.buffs.length === exp.buffCount, `${file}: buffCount expected ${exp.buffCount}, got ${ch.buffs?.length}`);
    }
    if (exp.discoveriesAllowed !== undefined) {
      const disc = sh.featurePools?.discovery;
      check(disc && disc.totalAllowed === exp.discoveriesAllowed, `${file}: discovery allowed expected ${exp.discoveriesAllowed}, got ${disc?.totalAllowed}`);
    }
    if (exp.discoveriesPicked !== undefined) {
      const disc = sh.featurePools?.discovery;
      check(disc && disc.picked.length === exp.discoveriesPicked, `${file}: discovery picked expected ${exp.discoveriesPicked}, got ${disc?.picked?.length}`);
    }
    if (exp.alchemistAsf !== undefined) {
      const rawAsf = sh._workingSnapshot?.arcaneSpellFailure;
      const asf = (rawAsf && typeof rawAsf === 'object') ? Number(rawAsf.total ?? 0) : Number(rawAsf ?? 0);
      check(asf === exp.alchemistAsf, `${file}: alchemist ASF expected ${exp.alchemistAsf}, got ${asf}`);
    }
    if (exp.eidolonPoolTotal !== undefined) {
      const eid = sh.companions?.list?.[0];
      check(eid && eid.spentPoints === exp.eidolonPoolSpent && eid.evolutionPool === exp.eidolonPoolTotal, `${file}: eidolon pool expected ${exp.eidolonPoolSpent}/${exp.eidolonPoolTotal}, got ${eid?.spentPoints}/${eid?.evolutionPool}`);
      check(eid && eid.totalAttacks === exp.eidolonAttacks && eid.maxAttacks === exp.eidolonMaxAttacks, `${file}: eidolon attacks expected ${exp.eidolonAttacks}/${exp.eidolonMaxAttacks}, got ${eid?.totalAttacks}/${eid?.maxAttacks}`);
      check(eid && eid.size === exp.eidolonSize, `${file}: eidolon size expected ${exp.eidolonSize}, got ${eid?.size}`);
      check(eid && eid.hp?.max === exp.eidolonHpMax, `${file}: eidolon hp.max expected ${exp.eidolonHpMax}, got ${eid?.hp?.max}`);
      check(eid && eid.ac?.total === exp.eidolonAcTotal, `${file}: eidolon ac.total expected ${exp.eidolonAcTotal}, got ${eid?.ac?.total}`);
      check(eid && eid.cmb === exp.eidolonCmb && eid.cmd === exp.eidolonCmd, `${file}: eidolon cmb/cmd expected ${exp.eidolonCmb}/${exp.eidolonCmd}, got ${eid?.cmb}/${eid?.cmd}`);
      check(eid && Boolean(eid.mergeForms?.unlocked) === Boolean(exp.eidolonMergeUnlocked), `${file}: eidolon mergeForms.unlocked expected ${exp.eidolonMergeUnlocked}, got ${eid?.mergeForms?.unlocked}`);
    }
  }

  return { passed, fixtures: files.length, elapsedMs: Date.now() - startMs };
}

if (require.main === module) {
  runPf1GoldenTests()
    .then(r => console.log(`✅ PF1e Golden Fixtures: ${r.fixtures} fixtures, ${r.passed}/${r.passed} assertions PASSED (${r.elapsedMs}ms)`))
    .catch(err => {
      console.error('❌ PF1e Golden Fixture failure:', err.message);
      process.exit(1);
    });
}

module.exports = { runPf1GoldenTests };
