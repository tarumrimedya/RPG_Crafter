/**
 * Unit tests for Pluggable Sheet Ruleset UI Adapters (`ui_rulesets/`).
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

function createHarness() {
  const sandbox = {
    console,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    JSON,
    Date,
    RegExp,
    Error,
    parseInt,
    parseFloat,
    isFinite,
    isNaN,
    setTimeout,
    clearTimeout,
    globalThis: null,
    window: null,
    localStorage: (() => {
      const store = new Map();
      return {
        getItem: k => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v)),
        removeItem: k => store.delete(k),
        clear: () => store.clear()
      };
    })(),
    UI: {
      escapeHtml: v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
      escapeAttr: v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
    }
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  const ctx = vm.createContext(sandbox);
  for (const rel of [
    'rulesets/registry.js',
    'rulesets/_d20_core.js',
    'rulesets/dnd35.js',
    'rulesets/pf1.js',
    'rule_engine.js',
    'char_store.js',
    'ui_rulesets/registry.js',
    'ui_rulesets/dnd35_ui.js',
    'ui_rulesets/pf1_ui.js'
  ]) {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  return sandbox;
}

function runUiRulesetAdapterTests() {
  const start = Date.now();
  const sb = createHarness();
  const Reg = sb.SheetRulesetUI;
  const RE = sb.RuleEngine;
  const CS = sb.CharStore;
  let passed = 0;

  // 1. Contract parity across dnd35 and pf1
  {
    const ids = Reg.listIds().sort();
    assert.deepStrictEqual(ids, ['dnd35', 'pf1'], `Expected adapters [dnd35, pf1], got ${ids.join(',')}`);
    for (const id of ids) {
      const ad = Reg.get(id);
      assert(ad, `Missing adapter ${id}`);
      for (const k of Reg.CONTRACT_KEYS) {
        assert(k in ad, `Adapter ${id} missing key ${k}`);
      }
      assert.strictEqual(ad.id, id);
    }
    assert.strictEqual(Reg.getActive({ ruleset: 'dnd35' }).id, 'dnd35');
    assert.strictEqual(Reg.getActive({ ruleset: 'pf1' }).id, 'pf1');
    assert.strictEqual(Reg.getActive({ ruleset: 'pf2' }), null);
    passed++;
  }

  // 2. Defensive Casting: 3.5e (15+L, Conc skill + CON) vs PF1e (15+2*L, CL + Casting Mod, Thought -10)
  {
    const doc35 = {
      ruleset: 'dnd35',
      abilities: { con: 16, int: 18 },
      skills: [{ name: 'Concentration', ranks: 9, misc: 2 }]
    };
    const res35 = Reg.get('dnd35').resolveDefensiveCasting(doc35, { spellLevel: 3, cl: 6, castingAbility: 'int' });
    assert.strictEqual(res35.dc, 18);
    assert.strictEqual(res35.bonus, 14); // 9 + 3 + 2
    assert.strictEqual(res35.hintText, 'DC 18 • No AoO');

    const docPf1 = {
      ruleset: 'pf1',
      abilities: { con: 16, int: 18 },
      level: 6,
      spellcasting: { cl: 6, ability: 'int' },
      skills: [{ name: 'Concentration', ranks: 99, misc: 99 }]
    };
    const resPf1 = Reg.get('pf1').resolveDefensiveCasting(docPf1, { spellLevel: 3, cl: 6, castingAbility: 'int' });
    assert.strictEqual(resPf1.dc, 21); // 15 + 2*3
    assert.strictEqual(resPf1.bonus, 10); // CL 6 + INT 4 (ignores skill ranks)
    assert.strictEqual(resPf1.hintText, 'DC 21 • No AoO');

    const resThought = Reg.get('pf1').resolveDefensiveCasting(docPf1, { spellLevel: 3, cl: 6, castingAbility: 'int', isThoughtSpell: true, centeredSelf: false });
    assert.strictEqual(resThought.bonus, 0); // 10 - 10 Thought penalty

    // PF1e WIS/CHA casters (Cleric & Sorcerer) must NOT fall back to INT!
    const clericPf1 = {
      ruleset: 'pf1',
      level: 5,
      abilities: { str: 12, dex: 10, con: 14, int: 8, wis: 18, cha: 12 },
      spellcasting: { cl: 5 }
    };
    const resCleric = Reg.get('pf1').resolveDefensiveCasting(clericPf1, { spellLevel: 2, cl: 5, slotSource: 'divine' });
    assert.strictEqual(resCleric.dc, 19); // 15 + 2*2
    assert.strictEqual(resCleric.bonus, 9, `Cleric should use WIS (+4) + CL5 = 9, got ${resCleric.bonus}`);
    assert.strictEqual(resCleric.castingAbility, 'wis');

    const sorcPf1 = {
      ruleset: 'pf1',
      level: 5,
      abilities: { str: 10, dex: 12, con: 14, int: 8, wis: 10, cha: 18 },
      spellcasting: { cl: 5 }
    };
    const resSorc = Reg.get('pf1').resolveDefensiveCasting(sorcPf1, { spellLevel: 2, cl: 5, slotSource: 'spontaneous' });
    assert.strictEqual(resSorc.dc, 19);
    assert.strictEqual(resSorc.bonus, 9, `Sorcerer should use CHA (+4) + CL5 = 9, got ${resSorc.bonus}`);
    assert.strictEqual(resSorc.castingAbility, 'cha');
    passed++;
  }

  // 3. Off-Hand Power Attack: 3.5e returns 0, PF1e returns paVal and applies -2/+2
  {
    assert.strictEqual(Reg.get('dnd35').resolveOffHandPowerAttack(2), 0);
    assert.strictEqual(Reg.get('pf1').resolveOffHandPowerAttack(2), 2);

    const wep = { id: 'w1', name: 'Short Sword', dice: '1d6', critMin: 19, critMult: 2, isLight: true, dmgType: 'Piercing' };
    const char35 = {
      ruleset: 'dnd35',
      level: 4, bab: 4, size: 'Medium',
      abilities: { str: 16, dex: 14, con: 12, int: 10, wis: 10, cha: 10 },
      feats: [{ id: 'feat-power-attack', name: 'Power Attack' }]
    };
    const charPf1 = JSON.parse(JSON.stringify(char35));
    charPf1.ruleset = 'pf1';

    const base35 = RE.evaluateWeaponAttack(char35, wep, { grip: 'Off-Hand', powerAttack: Reg.get('dnd35').resolveOffHandPowerAttack(2) });
    const pa35 = RE.evaluateWeaponAttack(char35, wep, { grip: 'Off-Hand', powerAttack: 0 });
    assert.strictEqual(base35.netAttackBonus, pa35.netAttackBonus);

    const basePf1 = RE.evaluateWeaponAttack(charPf1, wep, { grip: 'Off-Hand', powerAttack: 0 });
    const paPf1 = RE.evaluateWeaponAttack(charPf1, wep, { grip: 'Off-Hand', powerAttack: Reg.get('pf1').resolveOffHandPowerAttack(2) });
    assert.strictEqual(paPf1.netAttackBonus - basePf1.netAttackBonus, -2, 'PF1e off-hand PA should apply -2 atk');
    assert.strictEqual(paPf1.netFlatDamage - basePf1.netFlatDamage, 2, 'PF1e off-hand PA should apply +2 (0.5x) dmg');
    passed++;
  }

  // 4. Combat Checks: PF1e uses CMB/CMD + no PHB p.158; 3.5e preserves Grapple & PHB notes
  {
    const baseCtx = {
      ops: { trip: 2, sunder: 2 },
      defOps: { trip: 4 },
      grappleTotal: 9,
      strMod: 3,
      bab: 6,
      specialSizeMod: 0,
      atkSizeMod: 0,
      meleeAtkBase: 9,
      wepHandMod: 0,
      featIds: new Set(['feat-improved-trip', 'feat-improved-sunder', 'feat-improved-dirty-trick']),
      getCombatSkillInfo: () => ({ total: 5 }),
      fmtSigned: n => (n >= 0 ? `+${n}` : String(n))
    };
    const pf1Checks = Reg.get('pf1').buildCombatChecks(
      { ruleset: 'pf1' },
      {
        combat: { maneuvers: { cmb: 11, cmd: 24, cmdFlatFooted: 21, stability: 4, cmbAbiLabel: 'STR', sizeMod: 0 } },
        spells: { casterStatsView: { concentrationBonus: 9, classesStatus: { wizard: true } } }
      },
      baseCtx
    );
    const byKeyPf1 = Object.fromEntries(pf1Checks.map(c => [c.key, c]));
    assert.strictEqual(byKeyPf1.cmb.bonus, 11);
    assert.strictEqual(byKeyPf1.cmd.rollable, false);
    assert.strictEqual(byKeyPf1.concentration.bonus, 9);
    assert.strictEqual(byKeyPf1.trip.bonus, 13); // CMB 11 + 2
    assert.strictEqual(byKeyPf1.sunder.bonus, 13); // CMB 11 + 2 (NOT meleeAtkBase 9 + 2)
    assert.strictEqual(byKeyPf1.dirtyTrick.bonus, 11);
    assert.strictEqual(byKeyPf1.cmd_trip.rollable, false);
    assert.strictEqual(byKeyPf1.cmd_trip.bonus, 28); // CMD 24 + 4
    assert(pf1Checks.every(c => !/PHB p\.15[58]/.test(c.note || '') && !/PHB p\.15[58]/.test(c.spark || '')), 'PF1e checks leaked 3.5e PHB ref');

    // Verify PF1e evaluateRuleFlags does NOT leak 3.5e +4 opposedCheckBonus while 3.5e keeps +4
    assert.strictEqual(RE.evaluateRuleFlags({ ruleset: 'pf1', feats: [{ id: 'feat-improved-trip', name: 'Improved Trip' }] }).opposedCheckBonus.trip, 0);
    assert.strictEqual(RE.evaluateRuleFlags({ ruleset: 'dnd35', feats: [{ id: 'feat-improved-trip', name: 'Improved Trip' }] }).opposedCheckBonus.trip, 4);

    // Verify cmbByManeuver (+2) takes precedence cleanly with zero double-count + cmdByManeuver renders CMD vs Trip
    const pf1ManChecks = Reg.get('pf1').buildCombatChecks(
      { ruleset: 'pf1' },
      { combat: { maneuvers: { cmb: 11, cmd: 24, cmdFlatFooted: 21, stability: 0, cmbAbiLabel: 'STR', sizeMod: 0, cmbByManeuver: { trip: 13 }, cmdByManeuver: { trip: 26, bullRush: 28 } } } },
      { ...baseCtx, ops: { trip: 2 }, defOps: {} }
    );
    assert.strictEqual(pf1ManChecks.find(c => c.key === 'trip').bonus, 13);
    assert.strictEqual(pf1ManChecks.find(c => c.key === 'cmd_trip').bonus, 26);
    assert.strictEqual(pf1ManChecks.find(c => c.key === 'cmd_bullRush').name, 'CMD vs Bull Rush');

    // Verify CMB single-pass stacking (Bless +1 Morale + Heroism +2 Morale => +2, NOT +3) + Negative Levels on CMB & CMD
    const cmbDoc = {
      ruleset: 'pf1',
      level: 5, bab: 5, size: 'Medium',
      abilities: { str: 14, dex: 12, con: 12, int: 10, wis: 10, cha: 10 },
      buffs: [
        { name: 'Bless', active: true, modifiers: [{ target: 'attack', value: 1, type: 'Morale' }] },
        { name: 'Heroism', active: true, modifiers: [{ target: 'attack', value: 2, type: 'Morale' }] },
        { name: 'Energy Drain', active: true, negativeLevels: 2 }
      ]
    };
    const cmbDer = RE.deriveSheet(cmbDoc);
    // Base CMB = 5 (BAB) + 2 (STR) = 7; +2 Morale (max of 1,2) - 2 negLvls = 7
    assert.strictEqual(cmbDer.combat.maneuvers.cmb, 7, `Expected CMB 7 (non-stacking Morale +2, -2 negLvl), got ${cmbDer.combat.maneuvers.cmb}`);
    // Base CMD = 10 + 5 + 2 + 1 = 18; -2 negLvls = 16; FF-CMD = 10 + 5 + 2 - 2 = 15
    assert.strictEqual(cmbDer.combat.maneuvers.cmd, 16, `Expected CMD 16 (-2 negLvl), got ${cmbDer.combat.maneuvers.cmd}`);
    assert.strictEqual(cmbDer.combat.maneuvers.cmdFlatFooted, 15, `Expected FF-CMD 15 (-2 negLvl), got ${cmbDer.combat.maneuvers.cmdFlatFooted}`);

    // Verify pf2 doc gets 0 opposedCheckBonus (never leaks 3.5e +4)
    assert.strictEqual(RE.evaluateRuleFlags({ ruleset: 'pf2', feats: [{ id: 'feat-improved-trip', name: 'Improved Trip' }] }).opposedCheckBonus.trip, 0);

    const d35Checks = Reg.get('dnd35').buildCombatChecks({ ruleset: 'dnd35' }, {}, baseCtx);
    const byKey35 = Object.fromEntries(d35Checks.map(c => [c.key, c]));
    assert.strictEqual(byKey35.grapple.bonus, 9);
    assert.strictEqual(byKey35.trip.bonus, 5); // STR 3 + 2
    assert(/PHB p\.158/.test(byKey35.sunder.note));
    assert.strictEqual(byKey35.resist_trip.bonus, 7);
    passed++;
  }

  // 5. Skill Breakdown Meta: PF1e +3 trained class skill & 1 pt/rank; 3.5e Cross-Class 2 pts/rank
  {
    const doc = { abilities: { dex: 14 } };
    const trained = { isClass: true, ranks: 3, stat: 'dex', misc: 1, acpVal: -1, buffMod: 0, untrained: true };
    const cross = { isClass: false, ranks: 2, stat: 'dex', misc: 0, acpVal: 0, buffMod: 0, untrained: false };
    const pf1Tr = Reg.get('pf1').formatSkillBreakdownMeta(trained, doc);
    assert.strictEqual(pf1Tr.classSkillTrainedBonus, 3);
    assert.strictEqual(pf1Tr.total, 8); // 3 + 2 + 3 + 1 - 1
    assert.strictEqual(pf1Tr.swimDoubleAcp, false);
    assert(/1 pt\/rank/.test(pf1Tr.subtitle));
    assert.strictEqual(pf1Tr.extraRows[0].label, 'Class Skill Bonus');

    // Real evaluateSkillBonus path (already includes +3 in buffMod + buffBreakdown): zero double-count!
    const realItem = { isClass: true, ranks: 5, stat: 'dex', misc: 0, acpVal: 0, buffMod: 3, buffBreakdown: ['Class Skill (Trained) +3'], untrained: false };
    const pf1Real = Reg.get('pf1').formatSkillBreakdownMeta(realItem, doc);
    assert.strictEqual(pf1Real.itemBuffsTotal, 0, 'Class Skill +3 must be stripped from Item/Buffs');
    assert.strictEqual(pf1Real.total, 10, `Expected 10 (5+2+3), got ${pf1Real.total}`);

    // PF1e Skill Trick budget cost = 0
    assert.strictEqual(RE.getActiveRuleset({ ruleset: 'pf1' }).skillTrickRules.pointCost, 0);
    assert.strictEqual(RE.getActiveRuleset({ ruleset: 'dnd35' }).skillTrickRules.pointCost, 2);

    const d35Cr = Reg.get('dnd35').formatSkillBreakdownMeta(cross, doc);
    assert.strictEqual(d35Cr.classSkillTrainedBonus, 0);
    assert.strictEqual(d35Cr.swimDoubleAcp, true);
    assert.strictEqual(d35Cr.total, 4); // 2 + 2
    assert(/Cross-Class \(2 pts\/rank\)/.test(d35Cr.subtitle));
    passed++;
  }

  // 6. renderPlayClassMechanicsHtml: '' on 3.5e; escaped, 0 inline on*=, 0 U+1F3B2 on PF1e
  {
    const canary = '<img onerror=alert(1)>';
    const richDoc = {
      ruleset: 'pf1',
      name: 'Multi PF1',
      abilities: { str: 14, dex: 16, con: 16, int: 16, wis: 12, cha: 12 },
      levelProgression: [
        { level: 1, className: 'Kineticist', active: true },
        { level: 2, className: 'Occultist', active: true },
        { level: 3, className: 'Brawler', active: true },
        { level: 4, className: 'Medium', active: true },
        { level: 5, className: 'Alchemist', active: true }
      ],
      resourcePools: { 'res-burn': 1, 'res-alchemist-bombs': 3 },
      resourceAllocations: { 'res-mental-focus': { abjuration: 2 } },
      tempOverlays: { feats: [{ name: canary, category: 'Combat' }] },
      activePersona: { active: true, kind: 'medium_spirit', spirit: 'archmage', name: canary, influence: 6 }
    };
    const d35Html = Reg.get('dnd35').renderPlayClassMechanicsHtml(richDoc, { kineticist: { active: true } });
    assert.strictEqual(d35Html, '', '3.5e must never render PF1 class mechanics strip');

    const pf1Derived = RE.deriveSheet(richDoc);
    const pf1Html = Reg.get('pf1').renderPlayClassMechanicsHtml(richDoc, pf1Derived);
    assert(pf1Html.includes('id="pf1-class-mechanics-strip"'));
    assert(pf1Html.includes('data-pf1-panel="kineticist"'));
    assert(pf1Html.includes('data-pf1-panel="occultist"'));
    assert(pf1Html.includes('data-pf1-panel="brawler"'));
    assert(pf1Html.includes('data-pf1-panel="medium"'));
    assert(pf1Html.includes('data-pf1-panel="alchemist"'));
    assert(pf1Html.includes('NPC Risk'));
    assert(!pf1Html.includes(canary), 'XSS canary was not escaped!');
    assert(pf1Html.includes('&lt;img onerror=alert(1)&gt;'));
    assert(!/\bon(?:click|change|input|error)\s*=/i.test(pf1Html.replace(/&lt;img onerror=alert\(1\)&gt;/g, '')), 'Inline event leaked!');
    assert(!pf1Html.includes('\uD83C\uDFB2'), 'Banned U+1F3B2 leaked!');
    passed++;
  }

  // 7. Registered pf1ui:* actions dispatch cleanly through CharStore
  {
    const handlers = new Map();
    const actionsApi = { register: (name, fn) => handlers.set(name, fn) };
    const count = Reg.registerAllActions(actionsApi);
    assert(count >= 1, 'Expected at least 1 adapter to register actions');
    for (const req of ['pf1ui:pool-adjust', 'pf1ui:pool-allocate', 'pf1ui:temp-feat-toggle', 'pf1ui:temp-feat-clear', 'pf1ui:persona-set', 'pf1ui:persona-inf', 'pf1ui:persona-clear']) {
      assert(handlers.has(req), `Missing registered action ${req}`);
    }

    const doc = {
      id: 'pf1_ui_test',
      ruleset: 'pf1',
      name: 'Adapter Tester',
      abilities: { str: 14, dex: 14, con: 16, int: 16, wis: 10, cha: 10 },
      levelProgression: [
        { level: 1, className: 'Kineticist', active: true },
        { level: 2, className: 'Occultist', active: true },
        { level: 3, className: 'Brawler', active: true },
        { level: 4, className: 'Medium', active: true }
      ],
      resourcePools: { 'res-burn': 0 },
      resourceAllocations: { 'res-mental-focus': { abjuration: 1 } }
    };
    CS.replaceDoc(doc);

    handlers.get('pf1ui:pool-adjust')(null, { poolId: 'res-burn', op: 'regain', max: '6', startVal: '0' });
    assert.strictEqual(CS.getDoc().resourcePools['res-burn'], 1);

    handlers.get('pf1ui:pool-allocate')(null, { poolId: 'res-mental-focus', school: 'abjuration', delta: '1', max: '4' });
    assert.strictEqual(CS.getDoc().resourceAllocations['res-mental-focus'].abjuration, 2);

    handlers.get('pf1ui:temp-feat-toggle')(null, { featName: 'Improved Trip' });
    assert.strictEqual(CS.getDoc().tempOverlays.feats.length, 1);
    handlers.get('pf1ui:temp-feat-clear')(null, {});
    assert.strictEqual(CS.getDoc().tempOverlays.feats.length, 0);

    handlers.get('pf1ui:persona-set')(null, { spirit: 'archmage' });
    assert.strictEqual(CS.getDoc().activePersona.spirit, 'archmage');
    handlers.get('pf1ui:persona-inf')(null, { delta: '2' });
    assert.strictEqual(CS.getDoc().activePersona.influence, 2);
    handlers.get('pf1ui:persona-clear')(null, {});
    assert.strictEqual(CS.getDoc().activePersona, null);
    passed++;
  }

  // 8. Sprint 1B: Feat Cadence (self-healing), Drawback policy, Flurry profile & Secondary Natural PA
  {
    const mkLvls = (rs, n, featMode) => ({
      ruleset: rs,
      level: n,
      settings: featMode ? { featMode } : {},
      abilities: { str: 14, dex: 12, con: 12, int: 10, wis: 10, cha: 10 },
      levelProgression: Array.from({ length: n }, (_, i) => ({
        level: i + 1, className: 'Fighter', classId: 'cls-fighter', hd: 10, hpGain: 6, active: true, feats: i === 0 ? ['⚠️ [Flaw] Murky-Eyed'] : []
      }))
    });
    // PF1e clean & Hub-stamped 'Standard 3.5e...' both self-heal to 10 odd-level feat slots & 0 flawSlotsEarned
    const pf1Clean = RE.deriveSheet(mkLvls('pf1', 20, null)).progression.featSlotsView;
    const pf1HubStamped = RE.deriveSheet(mkLvls('pf1', 20, 'Standard 3.5e (1, 3, 6, 9, 12, 15, 18)')).progression.featSlotsView;
    assert.strictEqual(pf1Clean.regularSlotsEarned, 10, `PF1 Lv20 regular slots expected 10, got ${pf1Clean.regularSlotsEarned}`);
    assert.strictEqual(pf1HubStamped.regularSlotsEarned, 10, `PF1 Hub-stamped Lv20 regular slots expected 10, got ${pf1HubStamped.regularSlotsEarned}`);
    assert.strictEqual(pf1Clean.flawSlotsEarned, 0, 'PF1 Drawback must grant 0 Flaw Bonus Feats');

    // 3.5e stays 7 slots (1,3,6,9,12,15,18) & 1 Flaw Bonus Feat
    const d35View = RE.deriveSheet(mkLvls('dnd35', 20, null)).progression.featSlotsView;
    assert.strictEqual(d35View.regularSlotsEarned, 7, `3.5e Lv20 regular slots expected 7, got ${d35View.regularSlotsEarned}`);
    assert.strictEqual(d35View.flawSlotsEarned, 1, '3.5e Flaw must grant 1 Flaw Bonus Feat');

    // Flurry profiles (copy across VM realm before deepStrictEqual)
    const pf1RsObj = RE.getActiveRuleset({ ruleset: 'pf1' });
    const d35RsObj = RE.getActiveRuleset({ ruleset: 'dnd35' });
    assert.deepStrictEqual(Object.assign({}, pf1RsObj.resolveFlurryProfile({}, 1)), { penalty: -2, extraAttacks: 1, stepPenalty: 5, babDelta: 1 });
    assert.deepStrictEqual(Object.assign({}, pf1RsObj.resolveFlurryProfile({}, 8)), { penalty: -2, extraAttacks: 2, stepPenalty: 5, babDelta: 2 });
    assert.deepStrictEqual(Object.assign({}, pf1RsObj.resolveFlurryProfile({}, 15)), { penalty: -2, extraAttacks: 3, stepPenalty: 5, babDelta: 4 });
    assert.deepStrictEqual(Object.assign({}, d35RsObj.resolveFlurryProfile({}, 1)), { penalty: -2, extraAttacks: 1, stepPenalty: 0, babDelta: 0 });
    assert.deepStrictEqual(Object.assign({}, d35RsObj.resolveFlurryProfile({}, 5)), { penalty: -1, extraAttacks: 1, stepPenalty: 0, babDelta: 0 });
    assert.deepStrictEqual(Object.assign({}, d35RsObj.resolveFlurryProfile({}, 9)), { penalty: 0, extraAttacks: 1, stepPenalty: 0, babDelta: 0 });
    assert.deepStrictEqual(Object.assign({}, d35RsObj.resolveFlurryProfile({}, 11)), { penalty: 0, extraAttacks: 2, stepPenalty: 0, babDelta: 0 });

    // Secondary natural attack PA (naturalRole: 'secondary' => +1xstep, NOT 2xstep)
    const claw = { id: 'nat-claw', name: 'Claw', dice: '1d4', isNaturalWeapon: true, critMin: 20, critMult: 2, dmgType: 'Slashing' };
    const natChar = { ruleset: 'pf1', level: 4, bab: 4, size: 'Medium', abilities: { str: 16, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, feats: [{ id: 'feat-power-attack', name: 'Power Attack' }] };
    const nat0 = RE.evaluateWeaponAttack(natChar, claw, { naturalRole: 'secondary', powerAttack: 0 });
    const nat2 = RE.evaluateWeaponAttack(natChar, claw, { naturalRole: 'secondary', powerAttack: 2 });
    assert.strictEqual(nat2.netFlatDamage - nat0.netFlatDamage, 2, `Secondary natural PA should be +2 (1x step), got ${nat2.netFlatDamage - nat0.netFlatDamage}`);
    passed++;
  }

  // 9. Sprint 2: Floating +2 Race @Choice, DR Enhancement Bypass, Stabilize, Wild Shape Gates/Humanoid, Antipaladin & Domain 3+WIS
  {
    const pf1RsObj = RE.getActiveRuleset({ ruleset: 'pf1' });
    const d35RsObj = RE.getActiveRuleset({ ruleset: 'dnd35' });

    // Load PF1 races & domains for engine checks
    const fs = require('fs');
    const path = require('path');
    const pf1RacesRaw = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'database', 'pf1', 'srd_classes_races.json'), 'utf8'));
    const pf1Races = Array.isArray(pf1RacesRaw) ? pf1RacesRaw : (pf1RacesRaw.entries || []);
    const pf1DomsRaw = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'database', 'pf1', 'srd_domains.json'), 'utf8'));
    const pf1Doms = Array.isArray(pf1DomsRaw) ? pf1DomsRaw : (pf1DomsRaw.entries || []);

    // Floating +2 race ability choice (Human, Half-Elf, Half-Orc)
    for (const rName of ['Human', 'Half-Elf', 'Half-Orc']) {
      const rEntry = pf1Races.find(r => r && r.name === rName);
      assert(rEntry && Array.isArray(rEntry.choices) && rEntry.choices.some(c => c.key === 'ability'), `${rName} missing floating ability choice`);
      const unsetDoc = { ruleset: 'pf1', level: 1, race: rName, abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, customDb: [rEntry] };
      const setDoc = Object.assign({}, unsetDoc, { racialAbilityChoice: 'str' });
      const dUnset = RE.deriveSheet(unsetDoc);
      const dSet = RE.deriveSheet(setDoc);
      assert.strictEqual(dUnset.abilities.str, 10, `${rName} unset should leave STR at 10`);
      assert.strictEqual(dSet.abilities.str, 12, `${rName} racialAbilityChoice=str should boost STR to 12`);
    }

    // DR enhancement bypass (PF1e +1/+3/+4/+5 vs 3.5e +1..+5/+6)
    assert.deepStrictEqual(Array.from(pf1RsObj.resolveDrEnhancementBypass(0)), []);
    assert.deepStrictEqual(Array.from(pf1RsObj.resolveDrEnhancementBypass(1)), ['Magic']);
    assert.deepStrictEqual(Array.from(pf1RsObj.resolveDrEnhancementBypass(3)), ['Magic', 'Cold Iron', 'Silver']);
    assert.deepStrictEqual(Array.from(pf1RsObj.resolveDrEnhancementBypass(4)), ['Magic', 'Cold Iron', 'Silver', 'Adamantine']);
    assert.deepStrictEqual(Array.from(pf1RsObj.resolveDrEnhancementBypass(5)), ['Magic', 'Cold Iron', 'Silver', 'Adamantine', 'Alignment']);
    assert.deepStrictEqual(Array.from(d35RsObj.resolveDrEnhancementBypass(5)), ['Magic']);
    assert.deepStrictEqual(Array.from(d35RsObj.resolveDrEnhancementBypass(6)), ['Magic', 'Epic']);

    const sword5 = { id: 'wpn-longsword', name: '+5 Longsword', dice: '1d8', enhancementBonus: 5, critMin: 19, critMult: 2, dmgType: 'Slashing', material: 'cold iron' };
    const evPf1 = RE.evaluateWeaponAttack({ ruleset: 'pf1', level: 10, bab: 10, abilities: { str: 16, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } }, sword5);
    assert(Array.isArray(evPf1.drBypasses) && evPf1.drBypasses.includes('Alignment') && evPf1.drBypasses.includes('Cold Iron') && evPf1.drBypasses.includes('Adamantine'), 'PF1 +5 weapon drBypasses mismatch: ' + JSON.stringify(evPf1.drBypasses));
    assert(evPf1.tacticalBadges.some(b => /DR Bypass:.*Alignment/.test(b)), 'PF1 +5 weapon missing DR Bypass badge');

    // Stabilize checks
    const stPf1 = pf1RsObj.resolveStabilizeCheck({ currentHp: -4, conScore: 14 });
    assert.strictEqual(stPf1.kind, 'con_check');
    assert.strictEqual(stPf1.dc, 14);
    assert.strictEqual(stPf1.modifier, 2);
    const st35 = d35RsObj.resolveStabilizeCheck({ currentHp: -4, conScore: 14 });
    assert.strictEqual(st35.kind, 'percent');
    assert.strictEqual(st35.targetMax, 10);

    // Wild Shape level gates & Humanoid non-melding exception
    const mkDruid = (lvl) => ({ ruleset: 'pf1', level: lvl, levelProgression: Array.from({ length: lvl }, (_, i) => ({ level: i + 1, className: 'Druid', classId: 'cls-druid', active: true })) });
    assert.strictEqual(pf1RsObj.resolveFormTransformation(mkDruid(3), { active: true, kind: 'wild_shape', size: 'Medium' }, { monster: { creatureType: 'Animal', size: 'Medium' } }).active, false);
    assert.strictEqual(pf1RsObj.resolveFormTransformation(mkDruid(4), { active: true, kind: 'wild_shape', size: 'Medium' }, { monster: { creatureType: 'Animal', size: 'Medium' } }).active, true);
    assert.strictEqual(pf1RsObj.resolveFormTransformation(mkDruid(4), { active: true, kind: 'wild_shape', size: 'Small' }, { monster: { creatureType: 'Elemental', size: 'Small' } }).active, false);
    assert.strictEqual(pf1RsObj.resolveFormTransformation(mkDruid(6), { active: true, kind: 'wild_shape', size: 'Small' }, { monster: { creatureType: 'Elemental', size: 'Small' } }).active, true);
    assert.strictEqual(pf1RsObj.resolveFormTransformation(mkDruid(6), { active: true, kind: 'wild_shape', size: 'Medium' }, { monster: { creatureType: 'Plant', size: 'Medium' } }).active, false);
    assert.strictEqual(pf1RsObj.resolveFormTransformation(mkDruid(8), { active: true, kind: 'wild_shape', size: 'Medium' }, { monster: { creatureType: 'Plant', size: 'Medium' } }).active, true);
    const humForm = pf1RsObj.resolveFormTransformation(mkDruid(8), { active: true, spellKind: 'alter_self', size: 'Medium' }, { monster: { creatureType: 'Humanoid', size: 'Medium' } });
    assert.strictEqual(humForm.active, true);
    assert.deepStrictEqual(Array.from(humForm.meldedSlots), []);
    assert.strictEqual(humForm.gearMelds, false);
    const wieldRes = RE.resolveWieldableGear({ ruleset: 'pf1', _activeFormOverlay: humForm, _activeFormMeldMap: {} });
    assert.strictEqual(wieldRes.mainHandBlocked, false);
    assert.strictEqual(wieldRes.offHandBlocked, false);

    // Antipaladin Channel Negative Energy
    const antiDoc = { ruleset: 'pf1', level: 4, alignment: 'CE', abilities: { str: 16, dex: 10, con: 14, int: 10, wis: 10, cha: 16 }, levelProgression: Array.from({ length: 4 }, (_, i) => ({ level: i + 1, className: 'Antipaladin', classId: 'cls-antipaladin', active: true })) };
    const antiCh = pf1RsObj.resolveChannelEnergy(antiDoc, { chaMod: 3 });
    assert(antiCh && antiCh.source === 'Antipaladin' && antiCh.energyType === 'negative' && antiCh.diceFormula === '2d6' && antiCh.usesTouchOfCorruption === true, 'Antipaladin channel mismatch: ' + JSON.stringify(antiCh));

    // PF1e Domain 3 + WIS fallback
    const airDom = pf1Doms.find(d => d && d.id === 'dom-air-domain');
    assert(airDom, 'Missing dom-air-domain in PF1 domains');
    const clDoc = {
      ruleset: 'pf1',
      level: 5,
      abilities: { str: 10, dex: 10, con: 12, int: 10, wis: 16, cha: 12 },
      spellcasting: { domains: ['Air Domain'] },
      levelProgression: Array.from({ length: 5 }, (_, i) => ({ level: i + 1, className: 'Cleric', classId: 'cls-cleric', active: true })),
      customDb: [airDom]
    };
    const turnDom = RE.getTurnUndeadAndDomainPowers(clDoc);
    assert(turnDom.activeDomainPowers.length >= 1 && turnDom.activeDomainPowers[0].maxUses === 6, 'PF1 Cleric WIS 16 domain uses expected 6, got ' + JSON.stringify(turnDom.activeDomainPowers));
    passed++;
  }

  // 10. Sprint 3: 33 PF1e classes, Core Feat V3 blocks, cab-* choices, Firearms/Agile/Grit/Panache & Spiritualist Phantom
  {
    const pf1RsObj = RE.getActiveRuleset({ ruleset: 'pf1' });
    const d35RsObj = RE.getActiveRuleset({ ruleset: 'dnd35' });
    const dbDir = path.join(__dirname, '..', 'database', 'pf1');
    const loadPf1 = (fname) => {
      const raw = JSON.parse(fs.readFileSync(path.join(dbDir, fname), 'utf8'));
      return Array.isArray(raw) ? raw : (raw.entries || []);
    };
    const pf1ClassesRaces = loadPf1('srd_classes_races.json');
    const pf1Feats = loadPf1('srd_feats.json');
    const pf1Equip = loadPf1('srd_equipment.json');
    const pf1Comps = loadPf1('srd_companions.json');

    // 10a. PF1e class expansion & V3 compliance
    const pf1Classes = pf1ClassesRaces.filter(e => e && e.blueprint === 'class');
    assert(pf1Classes.length >= 61, `Expected >= 61 PF1e classes after Sprint 3A, got ${pf1Classes.length}`);
    for (const cid of ['cls-magus', 'cls-gunslinger', 'cls-swashbuckler', 'cls-spiritualist', 'cls-skald', 'cls-rogue-unchained', 'cls-dragon-disciple', 'cls-arcanist']) {
      const hit = pf1Classes.find(c => c.id === cid);
      assert(hit && hit.schemaVersion === 3 && hit.ruleset === 'pf1', `Missing or invalid PF1e class ${cid}`);
    }

    // 10b. Core feat V3 blocks + Sprint 3B/Carbon feats (feat-piranha-strike removed for PZO9413 PI, replaced by feat-extra-panache) + cab-* choices[]
    assert(!pf1Feats.some(f => f && f.id === 'feat-piranha-strike'), 'feat-piranha-strike (PZO9413 Sargava PI) must not be in PF1 public corpus');
    for (const fid of ['feat-weapon-focus', 'feat-weapon-finesse', 'feat-skill-focus', 'feat-spell-focus', 'feat-extra-panache', 'feat-extra-grit', 'feat-improved-trip']) {
      const ft = pf1Feats.find(f => f && f.id === fid);
      assert(ft && ft.schemaVersion === 3 && Array.isArray(ft.effects) && ft.effects.length > 0, `Feat ${fid} missing V3 effects`);
    }
    for (const fid of ['feat-weapon-focus', 'feat-skill-focus', 'feat-spell-focus']) {
      const ft = pf1Feats.find(f => f && f.id === fid);
      assert(Array.isArray(ft.choices) && ft.choices.length > 0, `Feat ${fid} missing choices[]`);
    }
    for (const cabId of ['cab-favored-enemy', 'cab-magus-arcana', 'cab-arcanist-exploit', 'cab-bloodrager-bloodline', 'cab-phantom', 'cab-rage-powers-unchained']) {
      const cab = pf1ClassesRaces.find(e => e && e.id === cabId);
      assert(cab && Array.isArray(cab.choices) && cab.choices.length > 0, `ClassAbility ${cabId} missing choices[]`);
    }

    // 10c. Firearms, Broken/Misfire, Agile DEX dmg, Grit/Panache & pf1_ui rendering
    const pistolEntry = pf1Equip.find(e => e && e.id === 'wpn-pistol');
    const rifleEntry = pf1Equip.find(e => e && e.id === 'wpn-rifle');
    const agileEntry = pf1Equip.find(e => e && e.id === 'enh-agile');
    assert(pistolEntry && pistolEntry.isFirearm && pistolEntry.misfire === 1 && pistolEntry.range === 20, 'wpn-pistol missing firearm metadata');
    assert(rifleEntry && rifleEntry.isFirearm && rifleEntry.isAdvancedFirearm && rifleEntry.range === 80, 'wpn-rifle missing advanced firearm metadata');
    assert(agileEntry && agileEntry.effects.some(ef => ef.flag === 'agileWeapon'), 'enh-agile missing agileWeapon ruleSwitch');

    const fpNorm = pf1RsObj.evaluateFirearmProfile(pistolEntry);
    assert.strictEqual(fpNorm.touchRangeLimitFt, 20);
    assert.strictEqual(fpNorm.misfireMax, 1);
    assert.strictEqual(fpNorm.isBroken, false);
    const fpRifle = pf1RsObj.evaluateFirearmProfile(rifleEntry);
    assert.strictEqual(fpRifle.touchRangeLimitFt, 400);

    const gunDoc = {
      id: 'pf1_s3_gun',
      ruleset: 'pf1',
      name: 'Sprint 3 Gunslinger',
      level: 5,
      bab: 4,
      abilities: { str: 10, dex: 16, con: 12, int: 10, wis: 16, cha: 12 },
      feats: [{ id: 'feat-extra-grit', name: 'Extra Grit' }, { id: 'feat-weapon-finesse', name: 'Weapon Finesse' }],
      levelProgression: [
        { level: 1, className: 'Gunslinger', classId: 'cls-gunslinger', active: true },
        { level: 2, className: 'Gunslinger', classId: 'cls-gunslinger', active: true },
        { level: 3, className: 'Gunslinger', classId: 'cls-gunslinger', active: true },
        { level: 4, className: 'Spiritualist', classId: 'cls-spiritualist', active: true },
        { level: 5, className: 'Spiritualist', classId: 'cls-spiritualist', active: true }
      ],
      weapons: [Object.assign({}, pistolEntry, { dice: '1d8', critMin: 20, critMult: 4, broken: false })],
      activeWeaponId: 'wpn-pistol',
      resourcePools: {}
    };
    const evNorm = RE.evaluateWeaponAttack(gunDoc, gunDoc.weapons[0]);
    CS.replaceDoc(gunDoc);
    CS.dispatch({ type: 'combat/toggleWeaponBroken', payload: { weaponId: 'wpn-pistol', broken: true }, meta: { label: 'Misfire' } });
    assert.strictEqual(CS.getLastOutcome()?.status, 'weapon_updated', 'toggleWeaponBroken must return status weapon_updated (matches pf1ui:firearm-broken)');
    const brkDoc = CS.getDoc();
    assert.strictEqual(brkDoc.weapons[0].broken, true);
    const fpBrk = pf1RsObj.evaluateFirearmProfile(brkDoc.weapons[0]);
    assert.strictEqual(fpBrk.isBroken, true);
    assert.strictEqual(fpBrk.misfireMax, 5);
    assert.strictEqual(fpBrk.brokenPenalty, -2);
    const evBrk = RE.evaluateWeaponAttack(brkDoc, brkDoc.weapons[0]);
    assert.strictEqual(evBrk.netAttackBonus - evNorm.netAttackBonus, -2, `Broken firearm should apply -2 attack penalty (${evNorm.netAttackBonus} -> ${evBrk.netAttackBonus})`);
    assert.strictEqual(evBrk.critMin, 20, `Broken firearm must clamp critMin to 20, got ${evBrk.critMin}`);
    assert.strictEqual(evBrk.critMult, 2, `Broken firearm must clamp critMult to 2, got ${evBrk.critMult}`);

    // Agile enhancement uses DEX (+3) instead of STR (+0) for finesse melee weapon
    const agileRapier = { id: 'wpn-rapier', name: 'Agile Rapier', dice: '1d6', finesse: true, light: true, critMin: 18, critMult: 2, dmgType: 'Piercing', enhancements: ['Agile'] };
    const evAgile = RE.evaluateWeaponAttack(gunDoc, agileRapier);
    const plainRapier = Object.assign({}, agileRapier, { enhancements: [] });
    const evPlain = RE.evaluateWeaponAttack(gunDoc, plainRapier);
    assert.strictEqual(evAgile.netFlatDamage - evPlain.netFlatDamage, 3, `Agile should replace STR(+0) with DEX(+3), got delta ${evAgile.netFlatDamage - evPlain.netFlatDamage}`);

    // Grit (WIS 16 = +3 + Extra Grit +2 = 5) & Swashbuckler Panache (CHA 16 = +3 + Extra Panache +2 = 5), null on 3.5e
    const gritInfo = pf1RsObj.resolveGritPanache(gunDoc);
    assert(gritInfo && gritInfo.active && gritInfo.kind === 'grit' && gritInfo.max === 5 && gritInfo.poolId === 'res-grit', 'Gunslinger grit mismatch: ' + JSON.stringify(gritInfo));
    const swashDoc = { ruleset: 'pf1', level: 2, abilities: { str: 10, dex: 16, con: 12, int: 10, wis: 10, cha: 16 }, levelProgression: [{ level: 1, className: 'Swashbuckler', classId: 'cls-swashbuckler', active: true }, { level: 2, className: 'Swashbuckler', classId: 'cls-swashbuckler', active: true }] };
    const panInfo = pf1RsObj.resolveGritPanache(swashDoc);
    assert(panInfo && panInfo.active && panInfo.kind === 'panache' && panInfo.max === 3 && panInfo.poolId === 'res-panache', 'Swashbuckler panache mismatch: ' + JSON.stringify(panInfo));
    const panExInfo = pf1RsObj.resolveGritPanache(Object.assign({}, swashDoc, { feats: [{ id: 'feat-extra-panache', name: 'Extra Panache' }] }));
    assert.strictEqual(panExInfo.max, 5, `Extra Panache should boost Swashbuckler panache 3 -> 5, got ${panExInfo.max}`);
    assert.strictEqual(d35RsObj.resolveGritPanache(gunDoc), null, 'dnd35 must return null for resolveGritPanache');

    // UI adapter action + HTML isolation & escaping
    const handlersS3 = new Map();
    Reg.get('pf1').registerActions({ register: (n, fn) => handlersS3.set(n, fn) });
    assert(handlersS3.has('pf1ui:firearm-broken'), 'Missing pf1ui:firearm-broken action');
    const brkDer = RE.deriveSheet(brkDoc);
    const s3Html = Reg.get('pf1').renderPlayClassMechanicsHtml(brkDoc, brkDer);
    assert(s3Html.includes('data-pf1-panel="firearm"') && s3Html.includes('data-pf1-panel="grit"'), 'Missing firearm or grit panel in PF1 strip');
    assert(s3Html.includes('Broken') && s3Html.includes('Misfire 1–5') && s3Html.includes('5/5'), 'Firearm/Grit panel content mismatch');
    assert(!/\bon(?:click|change|input|error)\s*=/i.test(s3Html), 'Inline event leaked in Sprint 3 strip');
    assert(!s3Html.includes('\uD83C\uDFB2'), 'Banned U+1F3B2 leaked in Sprint 3 strip');
    assert.strictEqual(Reg.get('dnd35').renderPlayClassMechanicsHtml(brkDoc, brkDer), '', '3.5e must never render PF1 firearm/grit strip');
    handlersS3.get('pf1ui:firearm-broken')(null, { weaponId: 'wpn-pistol', weaponName: 'Pistol', broken: 'false' });
    assert.strictEqual(CS.getDoc().weapons[0].broken, false, 'pf1ui:firearm-broken should clear broken state');

    // 10d. Spiritualist Phantom (OA table Lv2=2HD/+2BAB, 7 OA focuses incl. fear, CON-aware HP, Lv17 slam 2d8, multiclass effLvl=2, ectoplasmic vs incorporeal, bind & setPhantomConfig)
    assert(pf1Comps.some(c => c && c.id === 'cmp-phantom'), 'Missing cmp-phantom in database/pf1/srd_companions.json');
    const phEctoStats = RE.calculateCompanionStats(gunDoc, { entityKind: 'phantom', baseMonsterId: 'cmp-phantom', name: 'Echo', phase: 'ectoplasmic', emotionalFocus: 'anger' });
    assert(phEctoStats && phEctoStats.phantomStats && phEctoStats.phantomStats.effectiveLevel === 2, `Multiclass Spiritualist 2 Phantom must have effectiveLevel 2 (not 5), got ${phEctoStats?.phantomStats?.effectiveLevel}`);
    assert.strictEqual(phEctoStats.hd, 2, `OA Phantom Lv 2 must have 2 HD, got ${phEctoStats.hd}`);
    assert.strictEqual(phEctoStats.bab, 2, `OA Phantom Lv 2 must have +2 BAB (full), got ${phEctoStats.bab}`);
    assert.deepStrictEqual(phEctoStats.availableFocuses.slice().sort(), ['anger', 'dedication', 'despair', 'fear', 'hatred', 'jealousy', 'zeal'], 'Phantom focuses must match 7 OA focuses');
    assert(phEctoStats.abilities.str > 0 && phEctoStats.ac.naturalArmor > 0 && !phEctoStats.attacks[0].isTouch, 'Ectoplasmic phantom should have STR, natural armor, and non-touch slam');
    assert.strictEqual(phEctoStats.attacks[0].damageBonus, 2, 'Ectoplasmic anger phantom slam damageBonus should be +2 STR');
    const phDedStats = RE.calculateCompanionStats(gunDoc, { entityKind: 'phantom', baseMonsterId: 'cmp-phantom', name: 'Echo', phase: 'ectoplasmic', emotionalFocus: 'dedication' });
    assert.strictEqual(phEctoStats.abilities.str - phDedStats.abilities.str, 2, 'Anger focus should grant +2 STR over Dedication');
    assert.strictEqual(phEctoStats.abilities.dex - phDedStats.abilities.dex, -2, 'Anger focus should apply -2 DEX vs Dedication');
    assert(phDedStats.hp.max > phEctoStats.hp.max, `Dedication (+2 CON) HP (${phDedStats.hp.max}) must exceed Anger HP (${phEctoStats.hp.max})`);
    const phLv17 = pf1RsObj.resolvePhantomStats({ ruleset: 'pf1', level: 17 }, { phase: 'ectoplasmic', emotionalFocus: 'fear' }, { effectiveLevel: 17 });
    assert.strictEqual(phLv17.slamAttack.damage, '2d8', `OA Phantom Lv 17 ectoplasmic slam should be 2d8, got ${phLv17.slamAttack.damage}`);
    assert.strictEqual(phLv17.emotionalFocus, 'fear', 'OA fear emotional focus should be accepted');
    const phIncStats = RE.calculateCompanionStats(gunDoc, { entityKind: 'phantom', baseMonsterId: 'cmp-phantom', name: 'Echo', phase: 'incorporeal', emotionalFocus: 'anger' });
    assert.strictEqual(phIncStats.abilities.str, null, 'Incorporeal phantom STR must be null');
    assert.strictEqual(phIncStats.attacks[0].isTouch, true, 'Incorporeal phantom slam must be touch attack');
    assert(phIncStats.ac.deflection >= 1, 'Incorporeal phantom must gain deflection AC');

    // 10e. P2-1: RulesetRegistry.createCleanCharacter 14-slot PF1e vs 12-slot 3.5e
    const rsReg = sb.RulesetRegistry;
    const cleanPf1 = rsReg.createCleanCharacter({ name: 'PF1 Clean' }, 'pf1');
    const clean35 = rsReg.createCleanCharacter({ name: '35 Clean' }, 'dnd35');
    assert.strictEqual(Object.keys(cleanPf1.bodySlots).length, 14, `PF1e clean char should have 14 bodySlots, got ${Object.keys(cleanPf1.bodySlots).length}`);
    assert.strictEqual(Object.keys(clean35.bodySlots).length, 12, `3.5e clean char should have 12 bodySlots, got ${Object.keys(clean35.bodySlots).length}`);
    assert('headband' in cleanPf1.bodySlots && 'belt' in cleanPf1.bodySlots && !('cloak' in cleanPf1.bodySlots), 'PF1e bodySlots missing headband/belt or leaked cloak');

    // 10f. P1-2: Sprint 3A caster tables & Psychic/Alchemy discipline routing
    const mkCaster5 = (name, cid) => ({
      ruleset: 'pf1', level: 5,
      abilities: { str: 10, dex: 12, con: 12, int: 16, wis: 16, cha: 16 },
      levelProgression: Array.from({ length: 5 }, (_, i) => ({ level: i + 1, className: name, classId: cid, active: true })),
      customDb: [pf1ClassesRaces.find(e => e && e.id === cid)]
    });
    const dMagus = RE.deriveSheet(mkCaster5('Magus', 'cls-magus'));
    assert.strictEqual(Math.max(...dMagus.spells.slotsByLevelView.preparedArray.map(s => s.level)), 2, 'Lv5 Magus max spell level must be 2 (not 3)');
    assert.strictEqual(dMagus.spells.casterStatsView.prepared.cl, 5, 'Lv5 Magus CL must be 5');
    const dBlood = RE.deriveSheet(mkCaster5('Bloodrager', 'cls-bloodrager'));
    assert.strictEqual(Math.max(...dBlood.spells.slotsByLevelView.spontaneousArray.map(s => s.level)), 1, 'Lv5 Bloodrager max spell level must be 1');
    assert(!dBlood.spells.slotsByLevelView.spontaneousArray.some(s => s.level === 0 && s.daily > 0), 'Lv5 Bloodrager must have 0 cantrips');
    const dWarp = RE.deriveSheet(mkCaster5('Warpriest', 'cls-warpriest'));
    assert.strictEqual(dWarp.spells.casterStatsView.divine.cl, 5, `Lv5 PF1e Warpriest CL must be 5 (not 3.5e PrC 2), got ${dWarp.spells.casterStatsView.divine.cl}`);
    assert.strictEqual(Math.max(...dWarp.spells.slotsByLevelView.divineArray.map(s => s.level)), 2, 'Lv5 Warpriest max spell level must be 2');
    assert(dWarp.spells.slotsByLevelView.divineArray.every(s => (Number(s.domainDaily) || 0) === 0), 'NEW-P2-1: PF1e Warpriest must have 0 domain slots');
    assert.strictEqual(dWarp.spells.slotsByLevelView.divineArray.find(s => s.level === 1).daily, 5, 'NEW-P2-1: Lv5 WIS16 PF1e Warpriest L1 daily must be 5 (not 6)');
    assert.strictEqual(RE.hasDomainCapability({ ruleset: 'dnd35', level: 5, classes: 'Warpriest 5', levelProgression: [{ level: 1, className: 'Warpriest', active: true }] }), true, '3.5e Warpriest PrC must retain domain capability');
    const dInv = RE.deriveSheet(mkCaster5('Investigator', 'cls-investigator'));
    assert(dInv.spells.slotsByLevelView.preparedArray.some(s => s.level === 2 && s.daily > 0), 'Lv5 Investigator must derive alchemy extracts up to level 2');
    const dPsy = RE.deriveSheet(mkCaster5('Psychic', 'cls-psychic'));
    assert(dPsy.spells.casterStatsView.spontaneous.cl === 5 && dPsy.spells.slotsByLevelView.spontaneousArray.some(s => s.level === 2 && s.daily > 0), 'Lv5 Psychic must derive CL=5 and level 2 psychic slots');
    const dSp = RE.deriveSheet(mkCaster5('Spiritualist', 'cls-spiritualist'));
    assert(dSp.spells.casterStatsView.spontaneous.cl === 5 && dSp.spells.slotsByLevelView.spontaneousArray.some(s => s.level === 2 && s.daily > 0), 'Lv5 Spiritualist must derive CL=5 and level 2 psychic slots');

    // 10g. NEW-P3-1: Strict RAW ASF (settings.ignoreAsf === false) for PF1e armored/psychic/divine casters
    const lightArmor = { name: 'Studded Leather', type: 'Armor', category: 'Light', armor: { category: 'Light', acBonus: 3, maxDex: 5, acp: -1, arcaneSpellFailure: 15 } };
    const medArmor = { name: 'Breastplate', type: 'Armor', category: 'Medium', armor: { category: 'Medium', acBonus: 6, maxDex: 3, acp: -4, arcaneSpellFailure: 25 } };
    const heavyArmor = { name: 'Full Plate', type: 'Armor', category: 'Heavy', armor: { category: 'Heavy', acBonus: 9, maxDex: 1, acp: -6, arcaneSpellFailure: 35 } };
    const heavyShield = { name: 'Heavy Steel Shield', type: 'Shield', category: 'Heavy', armor: { category: 'Heavy', acBonus: 2, acp: -2, arcaneSpellFailure: 15 } };
    const testAsf = (clsName, cid, lvl, bodySlots) => {
      const d = {
        ruleset: 'pf1', level: lvl,
        settings: { ignoreAsf: false },
        abilities: { str: 14, dex: 12, con: 12, int: 14, wis: 14, cha: 14 },
        levelProgression: Array.from({ length: lvl }, (_, i) => ({ level: i + 1, className: clsName, classId: cid, active: true })),
        bodySlots,
        customDb: [pf1ClassesRaces.find(e => e && e.id === cid)].filter(Boolean)
      };
      return RE.deriveSheet(d)._workingSnapshot.arcaneSpellFailure;
    };
    assert.strictEqual(testAsf('Magus', 'cls-magus', 1, { armor: lightArmor }).total, 0, 'PF1e Magus Lv1 in Light armor => 0% ASF');
    assert.strictEqual(testAsf('Magus', 'cls-magus', 1, { armor: medArmor }).total, 25, 'PF1e Magus Lv1 in Medium armor => 25% ASF');
    assert.strictEqual(testAsf('Magus', 'cls-magus', 7, { armor: medArmor }).total, 0, 'PF1e Magus Lv7 in Medium armor => 0% ASF');
    assert.strictEqual(testAsf('Magus', 'cls-magus', 13, { armor: heavyArmor }).total, 0, 'PF1e Magus Lv13 in Heavy armor => 0% ASF');
    assert.strictEqual(testAsf('Bloodrager', 'cls-bloodrager', 1, { armor: medArmor }).total, 0, 'PF1e Bloodrager Lv1 in Medium armor => 0% ASF');
    assert.strictEqual(testAsf('Skald', 'cls-skald', 1, { armor: medArmor, offHand: heavyShield }).total, 0, 'PF1e Skald Lv1 in Medium + Heavy Shield => 0% ASF');
    assert.strictEqual(testAsf('Summoner (Unchained)', 'cls-summoner-unchained', 1, { armor: lightArmor }).total, 0, 'PF1e Unchained Summoner Lv1 in Light armor => 0% ASF');
    assert.strictEqual(testAsf('Psychic', 'cls-psychic', 1, { armor: heavyArmor }).total, 0, 'PF1e Psychic Lv1 in Heavy armor => 0% ASF');
    assert.strictEqual(testAsf('Warpriest', 'cls-warpriest', 1, { armor: heavyArmor }).total, 0, 'PF1e Warpriest Lv1 in Heavy armor => 0% ASF');

    CS.dispatch({ type: 'companion/bind', payload: { entityKind: 'phantom', name: 'Wisp', phase: 'ectoplasmic', emotionalFocus: 'dedication' }, meta: { label: 'Bind Phantom' } });
    let boundPh = CS.getDoc().companions.find(c => c.entityKind === 'phantom');
    assert(boundPh && boundPh.baseMonsterId === 'cmp-phantom' && boundPh.phase === 'ectoplasmic' && boundPh.emotionalFocus === 'dedication', 'companion/bind failed for phantom');
    assert(CS.getDoc().specialAbilities.some(a => /^🐾\s*Phantom:/i.test(a?.name || '')), 'specialAbilities missing 🐾 Phantom entry');
    CS.dispatch({ type: 'companion/setPhantomConfig', payload: { compId: boundPh.id, phase: 'incorporeal', emotionalFocus: 'anger' }, meta: { label: 'Shift Phantom' } });
    boundPh = CS.getDoc().companions.find(c => c.id === boundPh.id);
    assert.strictEqual(boundPh.phase, 'incorporeal');
    assert.strictEqual(boundPh.emotionalFocus, 'anger');

    // W2-ST1: PF1e buildCombatChecks exposes 2-col breakdownRows for CMB, CMD (with FF note) and Conc
    const pf1Ui = sb.SheetRulesetUI.get('pf1');
    const pf1CheckDerived = {
      bab: 5,
      combat: { maneuvers: { cmb: 9, cmd: 21, cmdFlatFooted: 19, stability: 4, cmbAbiLabel: 'STR', cmbAbiMod: 4, cmdDexMod: 2, sizeMod: 0 } },
      spells: { casterStatsView: { concentrationBonus: 7, concentrationCl: 4, concentrationAbiMod: 3, classesStatus: { Wizard: true } } }
    };
    const pf1Checks = pf1Ui.buildCombatChecks({ ruleset: 'pf1' }, pf1CheckDerived, { fmtSigned: n => (n >= 0 ? `+${n}` : `${n}`) });
    const cmbCk = pf1Checks.find(c => c.key === 'cmb');
    const cmdCk = pf1Checks.find(c => c.key === 'cmd');
    const concCk = pf1Checks.find(c => c.key === 'concentration');
    assert(cmbCk && Array.isArray(cmbCk.breakdownRows) && cmbCk.breakdownRows.some(r => r.isTotal), 'PF1e CMB must include 2-col breakdownRows');
    assert(cmdCk && Array.isArray(cmdCk.breakdownRows) && cmdCk.breakdownRows.some(r => r.isNote && /Flat-Footed CMD:\s*19/.test(r.label)), 'PF1e CMD must include Flat-Footed CMD note row');
    assert(concCk && Array.isArray(concCk.breakdownRows) && concCk.breakdownRows.some(r => r.label === 'Caster Level'), 'PF1e Conc must include Caster Level row');
    passed++;
  }

  const elapsedMs = Date.now() - start;
  console.log(`   • UI Ruleset Adapter tests: ${passed}/${passed} passed (${elapsedMs}ms)`);
  return { passed, elapsedMs };
}

if (require.main === module) {
  runUiRulesetAdapterTests();
}

module.exports = { runUiRulesetAdapterTests };
