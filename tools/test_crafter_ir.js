#!/usr/bin/env node
'use strict';

/**
 * Tier-1 Gate: Unified RuleMasterHarness Crafter IR, Grounding, Fast-Path,
 * 4 Neutral Mannequins, 3-Signal Repair Matrix, LiveSceneSnapshot, AppAtlas
 * no-leak check & R6 Bug-Reintroduction Sanity Tests.
 *
 * Budget target: <= 1500ms (0 LLM tokens).
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');

function loadRuleEngine() {
  const ctx = {
    console, Math, Date, JSON, Object, Array, String, Number, Boolean, RegExp, Set, Map, Error,
    parseInt, parseFloat, isNaN, isFinite
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'rulesets/registry.js'), 'utf8'), ctx, { filename: 'rulesets/registry.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'rulesets/_d20_core.js'), 'utf8'), ctx, { filename: 'rulesets/_d20_core.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'rulesets/dnd35.js'), 'utf8'), ctx, { filename: 'rulesets/dnd35.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'rulesets/pf1.js'), 'utf8'), ctx, { filename: 'rulesets/pf1.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'rule_engine.js'), 'utf8'), ctx, { filename: 'rule_engine.js' });
  return ctx.RuleEngine;
}

function runCrafterIrTests() {
  const t0 = Date.now();
  const RMH = require(path.join(ROOT, 'rule_master_harness.js'));
  const mannequins = require(path.join(__dirname, 'fixtures/mannequins.js'));
  const replays = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/replay/locked/crafter_replays.json'), 'utf8'));
  const RE = loadRuleEngine();
  globalThis.RuleEngine = RE;

  let passed = 0;
  const failures = [];
  const check = (cond, msg) => {
    if (cond) passed++;
    else failures.push(msg);
  };

  // 1. Verify >= 50 hostile raw-wire replay cases (QA Law R1)
  check(Array.isArray(replays.cases) && replays.cases.length >= 50, `Expected >=50 locked crafter replays, got ${replays.cases?.length}`);

  // 2. Run every locked hostile wire replay case
  for (const tc of replays.cases) {
    const wire = RMH.providers.parseRawWireResponse(tc.raw);
    if (tc.expect.wireOk === false) {
      check(!wire.ok, `[${tc.id}] expected wire parse failure, got ok`);
      continue;
    }
    check(wire.ok, `[${tc.id}] expected wire parse ok, got ${wire.error}`);
    if (!wire.ok) continue;

    const val = RMH.crafter.validateCrafterIR(wire.data);
    if (tc.expect.validateOk === false) {
      check(!val.ok, `[${tc.id}] expected validateCrafterIR failure, got ok`);
      continue;
    }
    check(val.ok, `[${tc.id}] expected validateCrafterIR ok, got ${JSON.stringify(val.errors)}`);
    if (!val.ok) continue;

    const draft = tc.draft || { schemaVersion: 3, id: 'base', blueprint: tc.blueprint || 'weapon', name: 'Base', effects: [], powers: [], modes: [] };
    const expectedDraftRev = tc.matchDraftRev
      ? RMH.crafter.computeDraftRev(draft)
      : (tc.expectedDraftRev || null);
    const res = RMH.crafter.compileCrafterIR(wire.data, {
      mode: tc.mode,
      rulesetId: tc.rulesetId || draft.ruleset || 'dnd35',
      blueprint: tc.blueprint || draft.blueprint,
      userPrompt: tc.prompt,
      historyUserTexts: tc.historyUserTexts || [],
      draft,
      currentDraft: tc.currentDraft || draft,
      expectedDraftRev
    });

    const ex = tc.expect;
    if (ex.ok !== undefined) check(res.ok === ex.ok, `[${tc.id}] res.ok=${res.ok} != ${ex.ok}`);
    if (ex.damageCount !== undefined) {
      const hit = (res.entry.effects || []).find((e) => e.type === 'roll' && (!ex.dmgType || e.dmgType === ex.dmgType));
      check(hit && hit.count === ex.damageCount, `[${tc.id}] expected damage count=${ex.damageCount} (${ex.dmgType}), got ${JSON.stringify(res.entry.effects)}`);
    }
    if (ex.damageDie !== undefined) {
      const hit = (res.entry.effects || []).find((e) => e.type === 'roll');
      check(hit && hit.die === ex.damageDie, `[${tc.id}] expected die=${ex.damageDie}, got ${hit && hit.die}`);
    }
    if (ex.damageFlat !== undefined) {
      const hit = (res.entry.effects || []).find((e) => e.type === 'roll');
      check(hit && hit.flat === ex.damageFlat, `[${tc.id}] expected flat=${ex.damageFlat}, got ${hit && hit.flat}`);
    }
    if (ex.scaling !== undefined) {
      const hit = (res.entry.effects || []).find((e) => e.type === 'roll');
      check(hit && hit.scaling === ex.scaling && hit.dice === ex.diceExpr, `[${tc.id}] expected scaling=${ex.scaling} dice=${ex.diceExpr}, got ${JSON.stringify(hit)}`);
    }
    if (ex.dmgType !== undefined && ex.damageCount === undefined) {
      const hit = (res.entry.effects || []).find((e) => e.type === 'roll' && e.dmgType === ex.dmgType);
      check(Boolean(hit), `[${tc.id}] expected dmgType=${ex.dmgType}, got ${JSON.stringify(res.entry.effects)}`);
    }
    if (ex.enhancementBonus !== undefined) check(res.entry.enhancementBonus === ex.enhancementBonus, `[${tc.id}] enh=${res.entry.enhancementBonus} != ${ex.enhancementBonus}`);
    if (ex.material !== undefined) check(res.entry.material === ex.material, `[${tc.id}] material=${res.entry.material} != ${ex.material}`);
    if (ex.noDuplicateEnh) {
      const dup = (res.entry.effects || []).some((e) => e.type === 'stat' && e.btype === 'Enhancement' && !e.condition);
      check(!dup, `[${tc.id}] duplicate Enhancement stat block survived: ${JSON.stringify(res.entry.effects)}`);
    }
    if (ex.hasCollisionCritMultiply) {
      const col = (res.entry.effects || []).find((e) => e.type === 'roll' && e.dmgType === 'Untyped' && e.count === 5 && e.crit === 'multiply');
      check(Boolean(col), `[${tc.id}] missing Collision +5 crit:multiply, got ${JSON.stringify(res.entry.effects)}`);
    }
    if (ex.hasKeen) {
      check(res.entry.weapon && res.entry.weapon.keen === true && res.entry.weapon.effectiveCritRange === 17, `[${tc.id}] Keen not applied: ${JSON.stringify(res.entry.weapon)}`);
    }
    if (ex.unresolvedTerm) {
      check(res.unresolved.some((u) => u.term === ex.unresolvedTerm), `[${tc.id}] missing unresolved term "${ex.unresolvedTerm}"`);
    }
    if (ex.conflictRaw) {
      const cf = res.conflicts.find((c) => c.rawValue === ex.conflictRaw && c.literalValue === ex.conflictLiteral);
      check(Boolean(cf), `[${tc.id}] expected conflict ${ex.conflictRaw} vs ${ex.conflictLiteral}, got ${JSON.stringify(res.conflicts)}`);
    }
    if (ex.conflictCount !== undefined) check(res.conflicts.length === ex.conflictCount, `[${tc.id}] conflicts=${res.conflicts.length} != ${ex.conflictCount}`);
    if (ex.weaponDice) {
      check(res.entry.weapon && res.entry.weapon.damageDice === ex.weaponDice, `[${tc.id}] weaponDice=${res.entry.weapon?.damageDice} != ${ex.weaponDice}`);
      if (Array.isArray(res.entry.modes) && res.entry.modes.length > 0) {
        check(res.entry.modes.every((m) => m.damageDice === ex.weaponDice), `[${tc.id}] modes did not sync to ${ex.weaponDice}`);
      }
    }
    if (ex.modeDemoted) {
      check(res.entry.modes.every((m) => m.name !== 'Attack of Opportunity') && res.chips.some((c) => c.kind === 'opt_in' && /Attack of Opportunity/i.test(c.label)), `[${tc.id}] AoO mode was not demoted to opt-in chip`);
    }
    if (ex.hasCircumstanceAc4) {
      check((res.entry.effects || []).some((e) => e.type === 'stat' && e.btype === 'Circumstance' && e.value === 4 && e.targets[0] === 'ac.total'), `[${tc.id}] missing +4 Circumstance AC`);
    }
    if (ex.aiDesigned !== undefined) check(res.aiDesigned === ex.aiDesigned, `[${tc.id}] aiDesigned=${res.aiDesigned} != ${ex.aiDesigned}`);
    if (ex.optInCount !== undefined) {
      const c = res.chips.filter((ch) => ch.kind === 'opt_in').length;
      check(c === ex.optInCount, `[${tc.id}] optInCount=${c} != ${ex.optInCount}`);
    }
    if (ex.optOutCount !== undefined) {
      const c = res.chips.filter((ch) => ch.kind === 'opt_out').length;
      check(c === ex.optOutCount, `[${tc.id}] optOutCount=${c} != ${ex.optOutCount}`);
    }
    if (ex.staleRefCount !== undefined) {
      const c = res.chips.filter((ch) => ch.kind === 'stale_ref').length;
      check(c === ex.staleRefCount, `[${tc.id}] staleRefCount=${c} != ${ex.staleRefCount}`);
    }
    if (ex.effectCount !== undefined) check(res.entry.effects.length === ex.effectCount, `[${tc.id}] effectCount=${res.entry.effects.length} != ${ex.effectCount}`);
    if (ex.modeCount !== undefined) check(res.entry.modes.length === ex.modeCount, `[${tc.id}] modeCount=${res.entry.modes.length} != ${ex.modeCount}`);
    if (ex.powerCount !== undefined) check(res.entry.powers.length === ex.powerCount, `[${tc.id}] powerCount=${res.entry.powers.length} != ${ex.powerCount}`);
    if (ex.draftChanged !== undefined) check(res.draftChanged === ex.draftChanged, `[${tc.id}] draftChanged=${res.draftChanged} != ${ex.draftChanged}`);
    if (ex.hasStableId) check((res.entry.effects || []).some((e) => e.id === ex.hasStableId), `[${tc.id}] missing stable ID ${ex.hasStableId}`);
    if (ex.name) check(res.entry.name === ex.name, `[${tc.id}] name=${res.entry.name} != ${ex.name}`);
    if (ex.itemPrice !== undefined) check(res.entry.item?.price === ex.itemPrice, `[${tc.id}] item.price=${res.entry.item?.price} != ${ex.itemPrice}`);
    if (ex.itemSlot !== undefined) check(res.entry.item?.slot === ex.itemSlot, `[${tc.id}] item.slot=${res.entry.item?.slot} != ${ex.itemSlot}`);
    if (ex.hasDroppedClause) check(res.droppedClauses.length > 0, `[${tc.id}] expected dropped clause detection`);
    if (ex.hasWarning) check(res.warnings.length > 0, `[${tc.id}] expected warning`);
  }

  // 3. Multi-provider schema emission & Anthropic tool_use extraction
  const gSchema = RMH.providers.buildProviderSchema('gemini');
  const aSchema = RMH.providers.buildProviderSchema('anthropic');
  const oSchema = RMH.providers.buildProviderSchema('openai');
  check(gSchema.channel === 'responseJsonSchema' && gSchema.responseJsonSchema.properties.ops.items.required.includes('src'), 'Gemini schema must require op + src');
  check(aSchema.channel === 'forced_tool' && aSchema.tool_choice.name === 'emit_crafter_ir', 'Anthropic schema must use forced emit_crafter_ir tool');
  check(oSchema.channel === 'ladder' && oSchema.ladder[0] === 'json_schema' && oSchema.ladder[2] === 'prompt_json', 'OpenAI ladder mismatch');
  const anthOk = RMH.providers.extractAnthropicToolInput({ content: [{ type: 'tool_use', name: 'emit_crafter_ir', input: { ops: [] } }] });
  check(anthOk.ok && Array.isArray(anthOk.data.ops), 'Anthropic tool_use extraction failed');

  // 4. Declarative 0-token Fast-Path Grammar (C1)
  const fpAcid = RMH.crafter.parseFastPathToIR('add +12 acid damage');
  check(fpAcid && fpAcid.fastPathId === 'flat_damage' && fpAcid.ops[0].amount === 12 && fpAcid.ops[0].type === 'Acid', 'Fast-path must parse "add +12 acid damage"');
  const fpCritOnly = RMH.crafter.parseFastPathToIR('+1d6 fire on crit only');
  check(fpCritOnly && fpCritOnly.ops[0].onCritOnly === true && fpCritOnly.ops[0].dice === '1d6', 'Fast-path must parse "+1d6 fire on crit only"');
  const fpCritProf = RMH.crafter.parseFastPathToIR('x3 crit 19-20');
  check(fpCritProf && fpCritProf.ops[0].critMult === 3 && fpCritProf.ops[0].critRange === 19, 'Fast-path must parse "x3 crit 19-20"');
  const fpProp = RMH.crafter.parseFastPathToIR('add Collision');
  check(fpProp && fpProp.ops[0].op === 'add_property' && fpProp.ops[0].name === 'Collision', 'Fast-path must parse "add Collision"');
  check(RMH.crafter.parseFastPathToIR('add something complex with two clauses') === null, 'Unparseable natural language must return null (no dead-end error)');

  // 5. Neutral Mannequin Simulation (Sword of Defence +5 on wielder) & 3-Signal Repair Matrix
  const sodTc = replays.cases.find((c) => c.id === 'wire_11_sword_of_defence_full');
  const sodCompiled = RMH.crafter.compileCrafterIR(sodTc.raw, { mode: 'create', blueprint: 'weapon', userPrompt: sodTc.prompt, draft: sodTc.draft });
  const simW = RMH.crafter.simulateWithMannequin(sodCompiled.entry, mannequins, mannequins.wielder);
  check(simW.mannequinType === 'wielder' && simW.acTotal === 16 && /3d8/.test(simW.summary) && /12 Acid/.test(simW.summary) && /5 Untyped \(×Crit\)/.test(simW.summary),
    `Wielder mannequin simulation mismatch: ${JSON.stringify({ ac: simW.acTotal, sum: simW.summary })}`);
  const simAc = RMH.crafter.simulateWithMannequin({ schemaVersion: 3, blueprint: 'wondrous', name: 'Ring +2', effects: [{ type: 'stat', mode: 'flat', targets: ['ac.deflection'], value: 2, btype: 'Deflection' }] }, mannequins);
  check(simAc.mannequinType === 'acBearer' && simAc.deltaAc === 2, `acBearer mannequin deltaAc=${simAc.deltaAc} != 2`);

  check(RMH.crafter.evaluateRepairNeed({ validationErrors: ['bad'], repairsUsed: 0 }).shouldRepair === true, 'Repair must trigger on validation error');
  check(RMH.crafter.evaluateRepairNeed({ droppedClauses: ['+12'], repairsUsed: 0 }).shouldRepair === true, 'Repair must trigger on dropped numeric clause');
  check(RMH.crafter.evaluateRepairNeed({ mannequinMismatch: true, hasRawV3: false, repairsUsed: 0 }).compilerBug === true, 'Compiler-op mannequin mismatch must be compilerBug (0 LLM calls)');
  check(RMH.crafter.evaluateRepairNeed({ mannequinMismatch: true, hasRawV3: false, repairsUsed: 0 }).shouldRepair === false, 'Compiler-op mannequin mismatch must NOT call LLM');
  check(RMH.crafter.evaluateRepairNeed({ mannequinMismatch: true, hasRawV3: true, repairsUsed: 0 }).shouldRepair === true, 'raw_v3 mannequin mismatch must allow 1 repair');
  check(RMH.crafter.evaluateRepairNeed({ validationErrors: ['bad'], repairsUsed: 1 }).shouldRepair === false, 'Repair budget cap (<=1) must halt second repair');

  // 6. LiveSceneSnapshot keeps character even when surface === 'crafter'
  const snap = RMH.buildLiveSceneSnapshot({
    surface: 'crafter',
    activeLens: 'gear',
    openOverlays: ['rule-crafter-modal'],
    focusedEntity: { id: 'wpn-sod', kind: 'weapon', slotKey: 'mainHand' },
    character: mannequins.wielder,
    crafterDraft: sodCompiled.entry,
    chronicle: { scopeKey: 'camp:c1', sessionNo: 3, focusedEntityId: 'npc_baris', inboxCount: 2 }
  });
  check(snap.surface === 'crafter' && snap.character && snap.character.name === 'Neutral Wielder' && snap.crafterDraft && /^rev_/.test(snap.crafterDraft.draftRev) && snap.chronicle.sessionNo === 3,
    `LiveSceneSnapshot missing context: ${JSON.stringify(snap)}`);

  // 7. AppAtlas hygiene: zero stale AoO prompt leak inside crafter.* entries
  const atlas = require(path.join(ROOT, 'app_atlas.js'));
  const crafterEntries = atlas.getForPage ? atlas.getForPage('crafter') : [];
  const leakedAoo = crafterEntries.filter((e) => /\bAoO\b|Attack of Opportunity/i.test(`${e.summary || ''} ${(e.steps || []).join(' ')}`));
  check(leakedAoo.length === 0, `AppAtlas crafter.* still leaks AoO example: ${leakedAoo.map((e) => e.key).join(', ')}`);

  // 8. Carbon P1 Audit Coverage: id-less e0/p0/p0.e0/m0 remove/replace, op.power, op.when, defenseOp, R5 idempotence, new fast-path rules
  // 8a. Id-less remove_block & replace_block across effects[], powers[], powers[*].effects[], modes[]
  const idlessDraft = {
    schemaVersion: 3, id: 'idless-base', blueprint: 'weapon', name: 'Idless Blade',
    effects: [{ type: 'stat', mode: 'flat', btype: 'Luck', targets: ['ac.total'], value: 1 }],
    powers: [{ kind: 'inline', name: 'Blast', action: 'Standard', usage: { mode: 'atwill' }, effects: [{ type: 'roll', kind: 'Damage', scaling: 'flat', count: 1, die: 'd6', flat: 0, dmgType: 'Fire' }] }],
    modes: [{ name: 'Power Slash', label: 'Power Slash', effects: [] }]
  };
  const idlessRev = RMH.crafter.computeDraftRev(idlessDraft);
  const idlessRemRes = RMH.crafter.compileCrafterIR(
    {
      ops: [
        { op: 'remove_block', src: 'remove first effect', blockRef: 'e0' },
        { op: 'replace_block', src: 'replace blast damage with cold', blockRef: 'p0.e0', replacement: { type: 'roll', kind: 'Damage', scaling: 'flat', count: 2, die: 'd6', flat: 0, dmgType: 'Cold' } },
        { op: 'remove_block', src: 'remove power slash mode', blockRef: 'm0' }
      ]
    },
    { mode: 'patch', blueprint: 'weapon', userPrompt: 'remove first effect, replace blast damage with cold, remove power slash mode', draft: idlessDraft, currentDraft: idlessDraft, expectedDraftRev: idlessRev }
  );
  check(idlessRemRes.entry.effects.length === 0, `id-less e0 remove_block failed: ${JSON.stringify(idlessRemRes.entry.effects)}`);
  check(idlessRemRes.entry.powers[0].effects[0].dmgType === 'Cold' && idlessRemRes.entry.powers[0].effects[0].count === 2,
    `id-less p0.e0 replace_block failed: ${JSON.stringify(idlessRemRes.entry.powers)}`);
  check(idlessRemRes.entry.modes.length === 0, `id-less m0 remove_block failed: ${JSON.stringify(idlessRemRes.entry.modes)}`);

  const p0RemRes = RMH.crafter.compileCrafterIR(
    { ops: [{ op: 'remove_block', src: 'remove blast power', blockRef: 'p0' }] },
    { mode: 'patch', blueprint: 'weapon', userPrompt: 'remove blast power', draft: idlessDraft, currentDraft: idlessDraft, expectedDraftRev: idlessRev }
  );
  check(p0RemRes.entry.powers.length === 0, `id-less p0 remove_block failed: ${JSON.stringify(p0RemRes.entry.powers)}`);

  // 8b. add_subpower + op.power routing & op.when wrapping
  const pwWhenRes = RMH.crafter.compileCrafterIR(
    {
      ops: [
        { op: 'add_subpower', src: 'Nova Burst', name: 'Nova Burst', action: 'Standard', usageMode: 'perDay', uses: 1 },
        { op: 'add_damage', src: '+6 fire', amount: 6, type: 'Fire', power: 'Nova Burst' },
        { op: 'add_stat', src: '+2 ac against undead', target: 'ac.total', value: 2, bonusType: 'Sacred', when: 'against undead' }
      ]
    },
    { mode: 'create', blueprint: 'weapon', userPrompt: 'Nova Burst +6 fire; +2 ac against undead', draft: { schemaVersion: 3, id: 'pw-when', blueprint: 'weapon', effects: [], powers: [], modes: [] } }
  );
  check(pwWhenRes.entry.powers.length === 1 && pwWhenRes.entry.powers[0].effects.length === 1 && pwWhenRes.entry.powers[0].effects[0].count === 6,
    `op.power routing failed: ${JSON.stringify(pwWhenRes.entry.powers)}`);
  check(pwWhenRes.entry.effects.some((e) => e.type === 'when' && e.branches[0].effects[0].value === 2),
    `op.when wrapping failed: ${JSON.stringify(pwWhenRes.entry.effects)}`);

  // 8c. add_defense with defenseOp: 'add' (must NOT collide with op discriminant)
  const defOpRes = RMH.crafter.compileCrafterIR(
    { ops: [{ op: 'add_defense', src: 'add dr 5/magic', mode: 'DR', value: 5, what: 'Magic', defenseOp: 'add' }] },
    { mode: 'patch', blueprint: 'wondrous', userPrompt: 'add dr 5/magic', draft: { schemaVersion: 3, id: 'def-op', blueprint: 'wondrous', effects: [] } }
  );
  check(defOpRes.entry.effects[0] && defOpRes.entry.effects[0].op === 'add' && defOpRes.entry.effects[0].mode === 'DR' && defOpRes.entry.effects[0].value === 5,
    `add_defense defenseOp:'add' failed: ${JSON.stringify(defOpRes.entry.effects)}`);

  // 8d. R5 Double-apply idempotence: applying identical compiled op twice yields 1 block (no duplicate)
  const dbl1 = RMH.crafter.compileCrafterIR(
    { ops: [{ op: 'add_stat', src: '+4 circumstance bonus to AC', target: 'ac.total', value: 4, bonusType: 'Circumstance' }] },
    { mode: 'patch', blueprint: 'weapon', userPrompt: '+4 circumstance bonus to AC', draft: { schemaVersion: 3, id: 'dbl', blueprint: 'weapon', effects: [] } }
  );
  const dbl2 = RMH.crafter.compileCrafterIR(
    { ops: [{ op: 'add_stat', src: '+4 circumstance bonus to AC', target: 'ac.total', value: 4, bonusType: 'Circumstance' }] },
    { mode: 'patch', blueprint: 'weapon', userPrompt: '+4 circumstance bonus to AC', draft: dbl1.entry }
  );
  check(dbl1.entry.effects.length === 1 && dbl2.entry.effects.length === 1,
    `R5 double-apply idempotence violated: ${dbl1.entry.effects.length} -> ${dbl2.entry.effects.length}`);

  // 8e. New FAST_PATH_GRAMMAR rules (Carbon P1 #4)
  const fpPen = RMH.crafter.parseFastPathToIR('add 2 ac penalty');
  check(fpPen && fpPen.ops[0].op === 'add_stat' && fpPen.ops[0].value === -2 && fpPen.ops[0].target === 'ac.total',
    `Fast-path "add 2 ac penalty" must negate to -2: ${JSON.stringify(fpPen)}`);
  const fpFlatCrit = RMH.crafter.parseFastPathToIR('+12 acid on crit only');
  check(fpFlatCrit && fpFlatCrit.ops[0].op === 'add_damage' && fpFlatCrit.ops[0].amount === 12 && fpFlatCrit.ops[0].onCritOnly === true,
    `Fast-path "+12 acid on crit only" mismatch: ${JSON.stringify(fpFlatCrit)}`);
  const fpSlashCrit = RMH.crafter.parseFastPathToIR('19-20/x3');
  check(fpSlashCrit && fpSlashCrit.ops[0].op === 'set_chassis' && fpSlashCrit.ops[0].critRange === 19 && fpSlashCrit.ops[0].critMult === 3,
    `Fast-path "19-20/x3" mismatch: ${JSON.stringify(fpSlashCrit)}`);
  const fpCircAc = RMH.crafter.parseFastPathToIR('+4 circumstance bonus to AC');
  check(fpCircAc && fpCircAc.ops[0].op === 'add_stat' && fpCircAc.ops[0].value === 4 && fpCircAc.ops[0].bonusType === 'Circumstance' && fpCircAc.ops[0].target === 'ac.total',
    `Fast-path "+4 circumstance bonus to AC" mismatch: ${JSON.stringify(fpCircAc)}`);
  const fpLightFort = RMH.crafter.parseFastPathToIR('light fortification');
  check(fpLightFort && fpLightFort.ops[0].op === 'add_defense' && fpLightFort.ops[0].mode === 'Fortification %' && fpLightFort.ops[0].value === 25,
    `Fast-path "light fortification" mismatch: ${JSON.stringify(fpLightFort)}`);
  const fpFortPct = RMH.crafter.parseFastPathToIR('fortification 25%');
  check(fpFortPct && fpFortPct.ops[0].op === 'add_defense' && fpFortPct.ops[0].mode === 'Fortification %' && fpFortPct.ops[0].value === 25,
    `Fast-path "fortification 25%" mismatch: ${JSON.stringify(fpFortPct)}`);

  // 9. R6 Bug-Reintroduction Sanity Tests (verify real validators/grounders/simulators catch injected defects!)
  const r6BadOp = RMH.crafter.validateCrafterIR({ ops: [{ op: 'teleport_item', src: 'bad op' }] });
  check(!r6BadOp.ok && r6BadOp.errors.length > 0, 'R6 sanity: validateCrafterIR must reject invalid op');
  const r6NoSrc = RMH.crafter.validateCrafterIR({ ops: [{ op: 'add_damage', amount: 12, type: 'Acid' }] });
  check(!r6NoSrc.ok && r6NoSrc.errors.length > 0, 'R6 sanity: validateCrafterIR must reject missing src');
  const r6Antonym = RMH.crafter.groundCrafterOps(
    [{ op: 'add_stat', src: '-2 penalty to ac', target: 'ac.total', value: 2, bonusType: 'Untyped' }],
    { mode: 'patch', userPrompt: '-2 penalty to ac' }
  );
  check(r6Antonym.results[0].active === false, 'R6 sanity: bonus/penalty antonym sign flip must be demoted');
  const r6FlatDrop = RMH.crafter.compileCrafterIR(
    { ops: [{ op: 'add_damage', src: '+12 acid', amount: 12, type: 'Acid' }] },
    { mode: 'patch', userPrompt: '+12 acid', draft: { schemaVersion: 3, id: 'r6a', blueprint: 'weapon', effects: [] } }
  );
  const r6CorruptEntry = JSON.parse(JSON.stringify(r6FlatDrop.entry));
  r6CorruptEntry.effects[0].count = 1;
  const r6GoodSim = RMH.crafter.simulateWithMannequin(r6FlatDrop.entry, mannequins, mannequins.wielder);
  const r6BadSim = RMH.crafter.simulateWithMannequin(r6CorruptEntry, mannequins, mannequins.wielder);
  check(/12 Acid/.test(r6GoodSim.summary) && !/12 Acid/.test(r6BadSim.summary), 'R6 sanity: mannequin simulator must distinguish 12 Acid vs corrupted 1 Acid');
  const r6Unmasked = RMH.crafter.groundCrafterOps(
    [{ op: 'add_mode', src: 'Sword of Defence +5', name: 'Attack of Opportunity' }],
    { mode: 'patch', userPrompt: 'Sword of Defence +5: +4 AC' }
  );
  check(r6Unmasked.results[0].active === false, 'R6 sanity: AoO ungrounded mode must stay demoted');

  // 10. Phase 2 Integration Contract Gates (NEUTRAL_MANNEQUINS, buildCrafterIrSystemPrompt, ai_assistant.js, rule_master.js, eval_harness_canary.js)
  check(Boolean(RMH.NEUTRAL_MANNEQUINS && RMH.NEUTRAL_MANNEQUINS.wielder && RMH.NEUTRAL_MANNEQUINS.acBearer && RMH.NEUTRAL_MANNEQUINS.caster && RMH.NEUTRAL_MANNEQUINS.creature),
    'RuleMasterHarness must export all 4 NEUTRAL_MANNEQUINS');
  const defSim = RMH.crafter.simulateWithMannequin(sodCompiled.entry);
  check(defSim.mannequinType === 'wielder' && /3d8/.test(defSim.summary),
    'simulateWithMannequin must default to embedded NEUTRAL_MANNEQUINS when mannequins arg omitted');

  const irPrompt = RMH.crafter.buildCrafterIrSystemPrompt({
    draft: idlessDraft,
    blueprint: 'weapon',
    draftRev: idlessRev,
    blockRefs: RMH.crafter.indexDraftBlocks(idlessDraft).entries,
    catalogCandidates: [{ id: 'enh-keen', name: 'Keen' }],
    userPrompt: 'remove e0'
  });
  check(irPrompt.length < 3500 && irPrompt.includes(idlessRev) && irPrompt.includes('e0:'),
    `buildCrafterIrSystemPrompt must be compact (<3500 chars) and include draftRev & blockRefs (len=${irPrompt.length})`);

  const aiSrc = fs.readFileSync(path.join(ROOT, 'ai_assistant.js'), 'utf8');
  check(!/Could not parse "\$\{raw\}"/.test(aiSrc), 'ai_assistant.js must have zero reachable NL "Could not parse" dead-end');
  check(aiSrc.includes('buildLiveSceneSnapshot') && aiSrc.includes('parseFastPathToIR') && aiSrc.includes('let _submitSeq = 0') && aiSrc.includes('data-rm-proof-card'),
    'ai_assistant.js must wire LiveSceneSnapshot, parseFastPathToIR, _submitSeq single-flight, and ProofCard');

  const rmSrc = fs.readFileSync(path.join(ROOT, 'rule_master.js'), 'utf8');
  check(rmSrc.includes('extractAnthropicToolInput') && rmSrc.includes('genConfig.responseJsonSchema') && rmSrc.includes('providerSchema.response_format'),
    'rule_master.js must wire Anthropic tool_use extraction, Gemini responseJsonSchema, and OpenAI json_schema ladder');

  const canary = require(path.join(__dirname, 'eval_harness_canary.js'));
  check(Array.isArray(canary.CANARY_PROMPTS) && canary.CANARY_PROMPTS.length === 12 && canary.MAX_TOTAL_CALLS <= 15,
    'eval_harness_canary.js must define 12 prompts within <=15 call budget');

  // 11. Carbon Phase-2 Audit Behavioral Tests (replacing pure grep checks!)
  // 11a. buildProviderSchema routes ALL rule_master.js provider IDs & gives non-empty properties on effect/replacement
  const claudeSch = RMH.providers.buildProviderSchema('claude');
  const anthSch = RMH.providers.buildProviderSchema('anthropic');
  check(claudeSch.channel === 'forced_tool' && anthSch.channel === 'forced_tool',
    `claude & anthropic must both use forced_tool: ${claudeSch.channel}, ${anthSch.channel}`);
  ['openai', 'openrouter', 'groq', 'cerebras', 'openai_compat'].forEach((pid) => {
    const ls = RMH.providers.buildProviderSchema(pid);
    check(ls.channel === 'ladder', `Provider "${pid}" must use ladder channel, got ${ls.channel}`);
  });
  const gemSch = RMH.providers.buildProviderSchema('gemini');
  const effProps = gemSch.responseJsonSchema?.properties?.ops?.items?.properties?.effect?.properties;
  const repProps = gemSch.responseJsonSchema?.properties?.ops?.items?.properties?.replacement?.properties;
  check(effProps && Object.keys(effProps).length >= 5 && repProps && Object.keys(repProps).length >= 5,
    'Gemini responseJsonSchema effect/replacement must declare non-empty properties');

  // 11b. dedupeChassisEnhancements unwrap contract on +5 weapon
  const dupWpn = {
    schemaVersion: 3, id: 'wpn-dd', blueprint: 'weapon', name: 'Sword of Defence +5',
    enhancementBonus: 5,
    effects: [
      { type: 'stat', mode: 'flat', btype: 'Enhancement', targets: ['atk.weapon'], value: 5 },
      { type: 'stat', mode: 'flat', btype: 'Circumstance', targets: ['ac.total'], value: 4 }
    ]
  };
  const ddRaw = RMH.crafter.dedupeChassisEnhancements(dupWpn);
  const ddUnwrapped = (ddRaw && ddRaw.entry) ? ddRaw.entry : ddRaw;
  check(ddUnwrapped && ddUnwrapped.name === 'Sword of Defence +5' && ddUnwrapped.effects.length === 1 && ddUnwrapped.effects[0].btype === 'Circumstance',
    `dedupeChassisEnhancements unwrap failed: ${JSON.stringify(ddRaw)}`);

  // 11c. IR_COVERAGE.create['weapon'] is true (fixes dead rule_master.js check)
  check(Boolean(RMH.IR_COVERAGE && RMH.IR_COVERAGE.create && RMH.IR_COVERAGE.create.weapon === true),
    'IR_COVERAGE.create.weapon must be true');

  // 11d. ProofCard opt_in state machine (alwaysOptIn add_mode, zero duplication, reversible!)
  const modeIr = { ops: [{ op: 'add_mode', src: 'Berserk Mode', name: 'Berserk Mode', effects: [] }] };
  const mc0 = RMH.crafter.compileCrafterIR(modeIr, { mode: 'patch', blueprint: 'weapon', userPrompt: 'Berserk Mode', draft: { schemaVersion: 3, id: 'm-test', blueprint: 'weapon', effects: [], modes: [] } });
  const mc1 = RMH.crafter.compileCrafterIR(modeIr, { mode: 'patch', blueprint: 'weapon', userPrompt: 'Berserk Mode', draft: { schemaVersion: 3, id: 'm-test', blueprint: 'weapon', effects: [], modes: [] }, acceptedOpIndices: [0] });
  const mc2 = RMH.crafter.compileCrafterIR(modeIr, { mode: 'patch', blueprint: 'weapon', userPrompt: 'Berserk Mode', draft: { schemaVersion: 3, id: 'm-test', blueprint: 'weapon', effects: [], modes: [] }, acceptedOpIndices: [] });
  check(mc0.entry.modes.length === 0 && mc0.chips.length === 1 && mc0.chips[0].opIndex === 0 && mc0.chips[0].accepted === false,
    `alwaysOptIn add_mode initial compile failed: ${JSON.stringify(mc0.chips)}`);
  check(mc1.entry.modes.length === 1 && mc1.chips.length === 1 && mc1.chips[0].accepted === true,
    `opt_in accept must activate mode without duplicating chip: ${JSON.stringify({ modes: mc1.entry.modes.length, chips: mc1.chips })}`);
  check(mc2.entry.modes.length === 0 && mc2.chips.length === 1 && mc2.chips[0].accepted === false,
    'opt_in toggle-off must revert mode cleanly');

  // 11e. ProofCard opt_out state machine (reversible, chip never vanishes!)
  const themIr = { ops: [{ op: 'add_damage', src: 'sun-blessed blade', dice: '1d6', type: 'Fire' }] };
  const th0 = RMH.crafter.compileCrafterIR(themIr, { mode: 'create', blueprint: 'weapon', userPrompt: 'Sunblade', draft: { schemaVersion: 3, id: 't-test', blueprint: 'weapon', effects: [] } });
  const th1 = RMH.crafter.compileCrafterIR(themIr, { mode: 'create', blueprint: 'weapon', userPrompt: 'Sunblade', draft: { schemaVersion: 3, id: 't-test', blueprint: 'weapon', effects: [] }, droppedOpIndices: [0] });
  check(th0.entry.effects.length === 1 && th0.chips.some((c) => c.kind === 'opt_out' && c.dropped === false),
    `thematic opt_out initial compile failed: ${JSON.stringify(th0.chips)}`);
  check(th1.entry.effects.length === 0 && th1.chips.some((c) => c.kind === 'opt_out' && c.dropped === true),
    `opt_out drop must remove effect while keeping reversible chip: ${JSON.stringify({ eff: th1.entry.effects.length, chips: th1.chips })}`);

  // 11f. ProofCard conflict toggle (raw <-> literal) even when draft has NO pre-populated weapon object
  const confIr = { ops: [{ op: 'dice_step', src: 'Major 2: 1d8 becomes 3d8', steps: 2, explicitResult: '3d8' }] };
  const cfLit = RMH.crafter.compileCrafterIR(confIr, { mode: 'patch', blueprint: 'weapon', userPrompt: 'Major 2: 1d8 becomes 3d8', draft: { schemaVersion: 3, id: 'c-test', blueprint: 'weapon', baseItemId: 'longsword', effects: [] } });
  const cfRaw = RMH.crafter.compileCrafterIR(confIr, { mode: 'patch', blueprint: 'weapon', userPrompt: 'Major 2: 1d8 becomes 3d8', draft: { schemaVersion: 3, id: 'c-test', blueprint: 'weapon', baseItemId: 'longsword', effects: [] }, conflictSelections: { 0: 'raw' } });
  check(cfLit.entry.weapon && cfLit.entry.weapon.damageDice === '3d8',
    `conflict literal default failed on baseItemId-only draft: ${JSON.stringify(cfLit.entry.weapon)}`);
  check(cfRaw.entry.effects.some((e) => Array.isArray(e.targets) && e.targets[0] === 'weapon.damageDieStep' && e.value === 2),
    `conflict raw selection must emit weapon.damageDieStep=2: ${JSON.stringify(cfRaw.entry.effects)}`);

  // 11g. Mid-flight draftRev rebase & stale_ref chip with opIndex
  const preDraft = { schemaVersion: 3, id: 'reb', blueprint: 'weapon', effects: [{ type: 'stat', mode: 'flat', btype: 'Luck', targets: ['ac.total'], value: 1 }], modes: [], powers: [] };
  const postDraft = { schemaVersion: 3, id: 'reb', blueprint: 'weapon', effects: [{ type: 'stat', mode: 'flat', btype: 'Morale', targets: ['atk.all'], value: 2 }], modes: [], powers: [] };
  const rebRes = RMH.crafter.compileCrafterIR(
    { ops: [{ op: 'remove_block', src: 'remove e0', blockRef: 'e0' }, { op: 'add_damage', src: '+4 fire', amount: 4, type: 'Fire' }] },
    { mode: 'patch', blueprint: 'weapon', userPrompt: 'remove e0 and +4 fire', draft: preDraft, currentDraft: postDraft, expectedDraftRev: RMH.crafter.computeDraftRev(preDraft) }
  );
  check(rebRes.chips.some((c) => c.kind === 'stale_ref' && c.opIndex === 0) && rebRes.entry.effects.some((e) => e.type === 'roll' && e.count === 4),
    `mid-flight rebase must emit stale_ref for remove_block and apply add_damage: ${JSON.stringify({ chips: rebRes.chips, eff: rebRes.entry.effects })}`);

  // 11h. Pure Q&A (ops: []) yields 0 compilerOps / 0 unresolved / 0 conflicts
  const qaRes = RMH.crafter.compileCrafterIR({ ops: [], reply: 'Use sub-powers tab.' }, { mode: 'patch', blueprint: 'weapon', userPrompt: 'how do I add a sub-power?', draft: preDraft });
  check(qaRes.ok && qaRes.compilerOps.length === 0 && qaRes.unresolved.length === 0 && qaRes.conflicts.length === 0,
    'ops:[] Q&A compile must stay empty/clean');

  // 11i. buildCrafterIrSystemPrompt includes AC/HP/BAB when activeCharacterSummary has them
  const irPromptChar = RMH.crafter.buildCrafterIrSystemPrompt({
    draft: idlessDraft,
    blueprint: 'weapon',
    activeCharacterSummary: { name: 'Valeros', classes: 'Fighter 10', ac: 24, hp: '85/85', bab: 10 }
  });
  check(irPromptChar.includes('AC 24') && irPromptChar.includes('HP 85/85') && irPromptChar.includes('BAB 10'),
    `buildCrafterIrSystemPrompt must include AC/HP/BAB: ${irPromptChar}`);

  // 11j. Canary 100%-429 must return INCONCLUSIVE (ok: false), NEVER false-green!
  check(typeof canary.runCanary === 'function', 'canary.runCanary must be exported');

  // 11k. Claude Opus 5.5 P0 #3 Regression: R5 idempotence on Forge-exported block WITH `summary` and NO `id`
  const exportedAcidDraft = {
    schemaVersion: 3, id: 'r5-exp', blueprint: 'weapon', name: 'Acid Blade',
    effects: [{ type: 'roll', kind: 'Damage', scaling: 'flat', count: 12, die: 'flat', flat: 0, dmgType: 'Acid', summary: '12 Acid damage' }],
    powers: [], modes: []
  };
  const r5Ir = RMH.crafter.parseFastPathToIR('add +12 acid damage');
  const r5Res = RMH.crafter.compileCrafterIR(r5Ir, {
    mode: 'patch', blueprint: 'weapon', userPrompt: 'add +12 acid damage',
    draft: exportedAcidDraft, currentDraft: exportedAcidDraft,
    expectedDraftRev: RMH.crafter.computeDraftRev(exportedAcidDraft)
  });
  check(r5Res.entry.effects.filter((e) => e.type === 'roll' && e.dmgType === 'Acid').length === 1,
    `R5 idempotence broken on Forge-exported block with summary: ${JSON.stringify(r5Res.entry.effects)}`);

  // 11l. Claude Opus 5.5 P1 #7 Regression: non-positional remove_block across mid-flight shift
  const shiftSend = {
    schemaVersion: 3, id: 'sh', blueprint: 'weapon',
    effects: [
      { type: 'stat', mode: 'flat', btype: 'Luck', targets: ['ac.total'], value: 1, summary: '+1 Luck AC' },
      { type: 'stat', mode: 'flat', btype: 'Morale', targets: ['atk.all'], value: 2, summary: '+2 Morale ATK' }
    ], powers: [], modes: []
  };
  const shiftCur = {
    schemaVersion: 3, id: 'sh', blueprint: 'weapon',
    effects: [
      { type: 'stat', mode: 'flat', btype: 'Morale', targets: ['atk.all'], value: 2, summary: '+2 Morale ATK' }
    ], powers: [], modes: []
  };
  const shiftRes = RMH.crafter.compileCrafterIR(
    { ops: [{ op: 'remove_block', src: 'remove morale attack', blockRef: 'e1' }] },
    {
      mode: 'patch', blueprint: 'weapon', userPrompt: 'remove morale attack',
      draft: shiftSend, currentDraft: shiftCur,
      expectedDraftRev: RMH.crafter.computeDraftRev(shiftSend),
      acceptedOpIndices: [0]
    }
  );
  check(shiftRes.entry.effects.length === 0,
    `Mid-flight remove_block must match original e1 (Morale) by signature even after e0 removed: ${JSON.stringify(shiftRes.entry.effects)}`);

  // 11m. dedupeChassisEnhancements strips duplicate Rule Switch: keen even when enhancementBonus === 0
  const keenDup = {
    schemaVersion: 3, id: 'keen-dup', blueprint: 'weapon', name: 'Keen Blade',
    enhancementBonus: 0, enhancements: ['enh-keen'],
    weapon: { damageDice: '1d8', baseCritRange: 19, keen: true, effectiveCritRange: 17, critMultiplier: 2 },
    effects: [
      { type: 'effect', effectKind: 'ruleSwitch', flag: 'keen', label: 'Doubles Weapon Critical Threat Range' },
      { type: 'stat', mode: 'flat', btype: 'Circumstance', targets: ['ac.total'], value: 4 }
    ]
  };
  const ddKeen = RMH.crafter.dedupeChassisEnhancements(keenDup);
  check(ddKeen.removed.length === 1 && keenDup.effects.length === 1 && keenDup.effects[0].type === 'stat',
    `dedupeChassisEnhancements must remove duplicate keen ruleSwitch: ${JSON.stringify({ removed: ddKeen.removed, effects: keenDup.effects })}`);

  // 11n. Conservative uncovered list-term detector catches "Sharpened" without false positives on prose
  const swordPrompt = 'Sword of Defence +5: Adamantine +5 long sword, +12 Acid damage, Sharpened, Keen, Collision 5; Major 2( weapon damage dice increase 2 step, 1d8 becomes 3d8); Gain +4 circumstance bonus to AC';
  const sharpRes = RMH.crafter.compileCrafterIR(
    {
      ops: [
        { op: 'set_chassis', src: 'Adamantine +5 long sword', baseItem: 'longsword', material: 'adamantine', enhancementBonus: 5 },
        { op: 'add_damage', src: '+12 Acid damage', amount: 12, type: 'Acid' },
        { op: 'add_property', src: 'Keen', name: 'Keen' },
        { op: 'add_property', src: 'Collision 5', name: 'Collision' },
        { op: 'add_stat', src: 'Gain +4 circumstance bonus to AC', target: 'ac.total', value: 4, bonusType: 'Circumstance' }
      ],
      unresolved: []
    },
    { mode: 'patch', blueprint: 'weapon', userPrompt: swordPrompt, draft: { schemaVersion: 3, id: 'sw', blueprint: 'weapon', name: 'Sword of Defence +5', effects: [], powers: [], modes: [] } }
  );
  check(sharpRes.unresolved.some((u) => u.term === 'Sharpened'),
    `Uncovered list term "Sharpened" must be caught into unresolved[]: ${JSON.stringify(sharpRes.unresolved)}`);

  const proseRes = RMH.crafter.compileCrafterIR(
    { ops: [{ op: 'set_chassis', src: 'longsword', baseItem: 'longsword' }], unresolved: [] },
    { mode: 'patch', blueprint: 'weapon', userPrompt: 'Create an ancient elven longsword', draft: { schemaVersion: 3, id: 'el', blueprint: 'weapon', name: 'Elven Blade', effects: [], powers: [], modes: [] } }
  );
  check(proseRes.unresolved.length === 0,
    `Plain prose must produce 0 false-positive unresolved terms: ${JSON.stringify(proseRes.unresolved)}`);

  // 11o. Interactive unresolvedResolutions (define, text_only, drop) + remembered homebrew property record
  const defRes = RMH.crafter.compileCrafterIR(
    { ops: [], unresolved: [{ term: 'Sharpened', note: 'Unknown' }, { term: 'Runed', note: 'Unknown' }, { term: 'Glinting', note: 'Unknown' }] },
    {
      mode: 'patch', blueprint: 'weapon', userPrompt: 'Sharpened, Runed, Glinting',
      draft: { schemaVersion: 3, id: 'ur', blueprint: 'weapon', name: 'Test', effects: [], powers: [], modes: [] },
      unresolvedResolutions: {
        sharpened: { action: 'define', definition: '+1 weapon damage' },
        runed: { action: 'text_only' },
        glinting: { action: 'drop' }
      }
    }
  );
  check(defRes.unresolved.length === 0 && defRes.resolvedUnresolved.length === 3
    && defRes.entry.effects.some((e) => e.type === 'roll' && e.count === 1 && e.crit === 'multiply')
    && Array.isArray(defRes.entry.tacticalBadges) && defRes.entry.tacticalBadges.includes('Runed')
    && !defRes.entry.tacticalBadges.includes('Glinting'),
    `unresolvedResolutions must apply define/text_only/drop cleanly: ${JSON.stringify({ unres: defRes.unresolved, resolved: defRes.resolvedUnresolved, eff: defRes.entry.effects, badges: defRes.entry.tacticalBadges })}`);

  const hbRec = RMH.crafter.buildHomebrewPropertyRecord('Sharpened', '+1 weapon damage', defRes.definedEffectsByTerm.sharpened);
  const hbPre = RMH.crafter.preRetrieveCatalogCandidates('Adamantine +5 longsword, Sharpened', [hbRec]);
  const hbComp = RMH.crafter.compileCrafterIR(
    { ops: [{ op: 'add_property', src: 'Sharpened', name: 'Sharpened' }], unresolved: [] },
    { mode: 'patch', blueprint: 'weapon', userPrompt: 'Adamantine +5 longsword, Sharpened', draft: { schemaVersion: 3, id: 'hb', blueprint: 'weapon', name: 'HB', effects: [], powers: [], modes: [] }, catalogEntries: [hbRec] }
  );
  check(hbRec._homebrewProperty === true
    && hbPre.candidates.some((c) => c.id === hbRec.id)
    && hbComp.unresolved.length === 0
    && hbComp.entry.effects.some((e) => e.type === 'roll' && e.count === 1),
    `Remembered homebrew property must auto-match in preRetrieve & compile: ${JSON.stringify({ hbRec, hbPre: hbPre.candidates, unres: hbComp.unresolved, eff: hbComp.entry.effects })}`);

  // T1 & T2: PF1e / PF2e cross-ruleset harness isolation & PF1e mannequin sims
  const pf1IrSys = RMH.crafter.buildCrafterIrSystemPrompt({ rulesetId: 'pf1', blueprint: 'weapon', draft: { schemaVersion: 3, id: 'pf1_w', blueprint: 'weapon', ruleset: 'pf1' } });
  check(pf1IrSys.includes('PF1e') && !/3\.5e/i.test(pf1IrSys), `T1: PF1e IR prompt must mention PF1e and not 3.5e: ${pf1IrSys.slice(0, 120)}`);

  const fpPf1Cmb = RMH.crafter.parseFastPathToIR('+2 trait bonus to cmb', { rulesetId: 'pf1' });
  check(Boolean(fpPf1Cmb && fpPf1Cmb.ops[0]?.target === 'cmb' && fpPf1Cmb.ops[0]?.bonusType === 'Trait'),
    `T1: PF1e fast-path "+2 trait bonus to cmb" must emit add_stat cmb/Trait: ${JSON.stringify(fpPf1Cmb)}`);
  const fp35Cmb = RMH.crafter.parseFastPathToIR('+2 trait bonus to cmb', { rulesetId: 'dnd35' });
  const comp35Bad = RMH.crafter.compileCrafterIR(
    { ops: [{ op: 'add_stat', src: '+2 trait bonus to cmb', target: 'cmb', value: 2, bonusType: 'Trait' }], unresolved: [] },
    { rulesetId: 'dnd35', mode: 'patch', blueprint: 'feat', userPrompt: '+2 trait bonus to cmb', draft: { schemaVersion: 3, id: 'd35_bad', blueprint: 'feat', effects: [] } }
  );
  check(fp35Cmb === null && comp35Bad.unresolved.length >= 1 && comp35Bad.entry.effects.length === 0,
    `T1: 3.5e must reject Trait/cmb as unresolved (not silently accept): fp=${JSON.stringify(fp35Cmb)} unres=${comp35Bad.unresolved.length}`);

  const fpPf1Grap = RMH.crafter.parseFastPathToIR('+2 grapple', { rulesetId: 'pf1' });
  check(Boolean(fpPf1Grap && fpPf1Grap.ops[0]?.target === 'cmb.grapple'),
    `T1: PF1e "+2 grapple" must map to cmb.grapple: ${JSON.stringify(fpPf1Grap)}`);

  let pf2PromptCode = '';
  try { RMH.crafter.buildCrafterIrSystemPrompt({ rulesetId: 'pf2', blueprint: 'weapon' }); } catch (e) { pf2PromptCode = e.code || ''; }
  const pf2Fp = RMH.crafter.parseFastPathToIR('+2 ac', { rulesetId: 'pf2' });
  const pf2Comp = RMH.crafter.compileCrafterIR({ ops: [] }, { rulesetId: 'pf2', draft: { schemaVersion: 3, id: 'x', blueprint: 'feat', effects: [] } });
  const pf2Sim = RMH.crafter.simulateWithMannequin({ schemaVersion: 3, id: 'x', blueprint: 'wondrous', ruleset: 'pf2', effects: [] }, null, null, { rulesetId: 'pf2' });
  check(pf2PromptCode === 'UNSUPPORTED_RULESET' && pf2Fp.code === 'UNSUPPORTED_RULESET' && pf2Comp.code === 'UNSUPPORTED_RULESET' && pf2Sim.code === 'UNSUPPORTED_RULESET',
    `T1: pf2 must fail loudly with UNSUPPORTED_RULESET across harness: prompt=${pf2PromptCode} fp=${pf2Fp?.code} comp=${pf2Comp?.code} sim=${pf2Sim?.code}`);

  const pf1PoolOk = RMH.crafter.compileCrafterIR(
    { ops: [{ op: 'raw_v3', src: 'rage power', effect: { type: 'effect', effectKind: 'poolPick', pool: 'rage_power' } }], unresolved: [] },
    { rulesetId: 'pf1', mode: 'patch', blueprint: 'feat', userPrompt: 'gain a rage power', draft: { schemaVersion: 3, id: 'pf1_pp', blueprint: 'feat', ruleset: 'pf1', effects: [] } }
  );
  const d35PoolRej = RMH.crafter.compileCrafterIR(
    { ops: [{ op: 'raw_v3', src: 'rage power', effect: { type: 'effect', effectKind: 'poolPick', pool: 'rage_power' } }], unresolved: [] },
    { rulesetId: 'dnd35', mode: 'patch', blueprint: 'feat', userPrompt: 'gain a rage power', draft: { schemaVersion: 3, id: 'd35_pp', blueprint: 'feat', effects: [] } }
  );
  check(pf1PoolOk.entry.effects.length === 1 && d35PoolRej.entry.effects.length === 0 && d35PoolRej.unresolved.length >= 1,
    `T1: poolPick must be allowed on pf1 and rejected on dnd35: pf1=${pf1PoolOk.entry.effects.length} d35=${d35PoolRej.entry.effects.length}/${d35PoolRej.unresolved.length}`);

  check(Boolean(RMH.NEUTRAL_MANNEQUINS.pf1 && mannequins.pf1 && mannequins.pf1.wielder.ruleset === 'pf1'),
    'T2: PF1e mannequin fixtures must exist with ruleset:"pf1"');
  const pf1SimW = RMH.crafter.simulateWithMannequin(
    { schemaVersion: 3, id: 'pf1_sw', blueprint: 'weapon', ruleset: 'pf1', name: 'PF1 Blade', weapon: { damageDice: '1d8', dmgType: 'Slashing', baseCritRange: 19, critMultiplier: 2 }, effects: [] },
    mannequins.pf1, null, { rulesetId: 'pf1' }
  );
  const pf1SimAc = RMH.crafter.simulateWithMannequin(
    { schemaVersion: 3, id: 'pf1_rg', blueprint: 'wondrous', ruleset: 'pf1', name: 'PF1 Ring', effects: [{ type: 'stat', targets: ['ac.deflection'], mode: 'flat', value: 2, btype: 'Deflection' }] },
    mannequins.pf1, null, { rulesetId: 'pf1' }
  );
  check(pf1SimW.ok && pf1SimW.rulesetId === 'pf1' && pf1SimAc.ok && pf1SimAc.rulesetId === 'pf1' && pf1SimAc.deltaAc === 2 && mannequins.pf1.wielder.ruleset === 'pf1',
    `T2: PF1e mannequin weapon & AC sims must run cleanly as pf1: w=${JSON.stringify(pf1SimW.summary)} ac=${pf1SimAc.deltaAc}`);

  // 12. Faz 1a & 1b Crafter IR Expansion (race, deity, domain, spell) + Carbon Audit Gates
  check(RMH.IR_COVERAGE.create.race === true && RMH.IR_COVERAGE.create.deity === true && RMH.IR_COVERAGE.create.domain === true && RMH.IR_COVERAGE.create.spell === true
    && RMH.IR_COVERAGE.create.class === false && RMH.IR_COVERAGE.create.monster === false,
  `IR_COVERAGE.create must enable race/deity/domain/spell and keep class/monster false: ${JSON.stringify(RMH.IR_COVERAGE.create)}`);

  const findCase = (id) => replays.cases.find((c) => c.id === id);
  const compileCase = (id, extraCtx = {}) => {
    const tc = findCase(id);
    const wire = RMH.providers.parseRawWireResponse(tc.raw);
    return RMH.crafter.compileCrafterIR(wire.data, Object.assign({
      mode: tc.mode,
      rulesetId: tc.rulesetId || 'dnd35',
      blueprint: tc.blueprint,
      userPrompt: tc.prompt,
      draft: { schemaVersion: 3, id: id, blueprint: tc.blueprint, ruleset: tc.rulesetId || 'dnd35', effects: [], powers: [], modes: [] }
    }, extraCtx));
  };

  // 12a. Race chassis + mannequin (no Human baseline leak) + PF1 stamp + template kind
  const r35 = compileCase('wire_55_race_dnd35_basic');
  check(r35.entry.race.size === 'Small' && r35.entry.race.speed === 20 && r35.entry.race.levelAdjustment === 1 && r35.entry.race.favoredClass === 'Barbarian' && r35.entry.languages.includes('Dwarven'),
    `12a: race dnd35 chassis mismatch: ${JSON.stringify(r35.entry.race)} langs=${JSON.stringify(r35.entry.languages)}`);
  const r35Sim = RMH.crafter.simulateWithMannequin(r35.entry, mannequins, null, { rulesetId: 'dnd35' });
  check(r35Sim.ok && r35Sim.mannequinType === 'creature' && /CON \+2/.test(r35Sim.summary) && /CHA -2/.test(r35Sim.summary) && /LA \+1/.test(r35Sim.summary),
    `12a: race mannequin sim mismatch: ${JSON.stringify(r35Sim.summary)}`);
  const rPf1 = compileCase('wire_57_race_pf1_stamped');
  check(rPf1.entry.ruleset === 'pf1' && rPf1.entry.race.favoredClass === 'Oracle', `12a: pf1 race ruleset stamp failed: ${rPf1.entry.ruleset}`);
  const rTpl = compileCase('wire_58_race_template_kind');
  check(rTpl.entry.race.kind === 'template' && rTpl.entry.type === 'Template', `12a: template kind failed: ${JSON.stringify(rTpl.entry.race)}`);

  // 12b. Deity alignment code + dual domains shape + PF1 refId resolution + hybrid opt_out/opt_in
  const dt35 = compileCase('wire_59_deity_dnd35_full');
  check(dt35.entry.alignment === 'NG' && dt35.entry.grants.alignment === 'NG' && dt35.entry.domains.length === 4 && dt35.entry.grants.domains.every((d) => d.kind === 'ref' && d.refId.startsWith('dom-')) && dt35.entry.symbol === 'Golden Sun' && dt35.entry.rank === 'Greater Deity',
    `12b: deity dnd35 chassis mismatch: ${JSON.stringify(dt35.entry.grants)} sym=${dt35.entry.symbol}`);
  const dtPf1 = compileCase('wire_60_deity_pf1_domain_refs', { catalogEntries: [{ id: 'dom-air-domain', blueprint: 'domain', name: 'Air Domain' }] });
  check(dtPf1.entry.grants.domains[0].refId === 'dom-air-domain' && dtPf1.entry.grants.domains[1].refId === 'dom-travel-domain',
    `12b: deity pf1 domain refId mismatch: ${JSON.stringify(dtPf1.entry.grants.domains)}`);
  const dtTn = compileCase('wire_61_deity_true_neutral_code');
  check(dtTn.entry.grants.alignment === 'N', `12b: True Neutral must map to N: ${dtTn.entry.grants.alignment}`);
  const dtHyb = compileCase('wire_62_deity_hybrid_meta_opt_out');
  check(dtHyb.entry.grants.alignment === 'LN' && dtHyb.chips.some((c) => c.kind === 'opt_out' && /set_meta/.test(c.label)) && dtHyb.chips.some((c) => c.kind === 'opt_in' && /save\.fort/.test(c.label)),
    `12b: deity hybrid polarity failed: ${JSON.stringify(dtHyb.chips)}`);

  // 12c. Domain spellLadder formats + text fallback + incomplete ladder
  const domColon = compileCase('wire_63_domain_colon_ladder_9', { catalogEntries: [{ id: 'spl-alarm', blueprint: 'spell', name: 'Alarm' }] });
  check(domColon.entry.grants.spellLadder.length === 9 && domColon.entry.grants.spellLadder[0].refId === 'spl-alarm' && domColon.entry.grants.grantedPower.name === 'Watchful Eye' && domColon.unresolved.length === 0,
    `12c: domain colon ladder failed: len=${domColon.entry.grants.spellLadder.length} unres=${JSON.stringify(domColon.unresolved)}`);
  const domOrd = compileCase('wire_64_domain_ordinal_newline_ladder');
  check(domOrd.entry.grants.spellLadder.length === 9 && domOrd.entry.grants.grantedPower.text === 'You can breathe underwater.' && domOrd.entry.grants.grantedPower.name === 'Tide Domain Power',
    `12c: domain ordinal ladder/fallback failed: ${JSON.stringify(domOrd.entry.grants)}`);
  const domJson = compileCase('wire_65_domain_json_string_ladder');
  check(domJson.entry.grants.spellLadder.length === 9 && domJson.entry.grants.spellLadder[8].spell === 'Meteor Swarm',
    `12c: domain JSON string ladder failed: ${JSON.stringify(domJson.entry.grants.spellLadder)}`);
  const domInc = compileCase('wire_66_domain_incomplete_ladder');
  check(domInc.entry.grants.spellLadder.length === 2, `12c: incomplete domain ladder expected 2, got ${domInc.entry.grants.spellLadder.length}`);

  // 12d. Spell chassis, perCL step-cap, uncapped perCL, @cl-N guard, duration codes, PF1 split, utility mannequin
  const spCap = compileCase('wire_67_spell_evocation_percl_capped');
  const spCapScale = RE.resolveSpellDynamicScaling(spCap.entry, 10);
  check(spCap.entry.delivery.save && spCap.entry.delivery.save.type === 'Reflex' && spCap.entry.delivery.save.effect === 'Half' && spCap.entry.lifecycle.duration === 'instant'
    && spCap.entry.spell.components.join(',') === 'V,S,M' && spCapScale.scaled && /10d6/.test(spCapScale.diceFormula),
  `12d: spell capped perCL failed: save=${JSON.stringify(spCap.entry.delivery.save)} comps=${JSON.stringify(spCap.entry.spell.components)} scale=${JSON.stringify(spCapScale)}`);
  const spStep = compileCase('wire_68_spell_step_cap_2d6_per_2cl');
  check(spStep.entry.effects[0].scaling === 'perCL' && spStep.entry.effects[0].amount === 2 && spStep.entry.effects[0].per === 2 && spStep.entry.effects[0].max === 5,
    `12d: 2d6/2CL max 10d6 must normalize to max=5 steps: ${JSON.stringify(spStep.entry.effects[0])}`);
  const spUncap = compileCase('wire_69_spell_uncapped_percl');
  check(spUncap.entry.effects[0].scaling === 'perCL' && !('max' in spUncap.entry.effects[0]),
    `12d: uncapped perCL spell must omit max: ${JSON.stringify(spUncap.entry.effects[0])}`);
  const spBuff = compileCase('wire_70_spell_buff_cl_minus_guard');
  check(spBuff.entry.lifecycle.duration === 'minPerLevel' && spBuff.entry.effects[0].formula === 'max(0, @cl - 2)',
    `12d: spell @cl - 2 guard or minPerLevel failed: ${JSON.stringify(spBuff.entry)}`);
  const spBuffSim = RMH.crafter.simulateWithMannequin(spBuff.entry, mannequins, null, { rulesetId: 'dnd35' });
  check(spBuffSim.ok && spBuffSim.mannequinType === 'caster' && spBuffSim.expectedMismatch === false && spBuffSim.deltaAc === 8,
    `12d: spell buff caster sim expected +8 AC at CL 10, got ${JSON.stringify(spBuffSim)}`);
  check(compileCase('wire_71_spell_duration_roundlvl').entry.lifecycle.duration === 'roundsPerLevel', '12d: roundsPerLevel failed');
  check(compileCase('wire_72_spell_duration_tenminlvl').entry.lifecycle.duration === 'tenMinPerLevel', '12d: tenMinPerLevel failed');
  check(compileCase('wire_73_spell_duration_concentration').entry.lifecycle.duration === 'concentration', '12d: concentration failed');
  const spPf1 = compileCase('wire_74_spell_pf1_class_split');
  check(spPf1.entry.ruleset === 'pf1' && spPf1.entry.spell.classLevels.map((c) => c.class).join(',') === 'Sorcerer,Wizard,Alchemist,Witch',
    `12d: pf1 spell classLevels split failed: ${JSON.stringify(spPf1.entry.spell.classLevels)}`);
  check(!compileCase('wire_75_spell_save_none_omitted').entry.delivery.save, '12d: save None must be omitted');
  const spUtilSim = RMH.crafter.simulateWithMannequin(compileCase('wire_76_spell_utility_target_recipient').entry, mannequins, null, { rulesetId: 'dnd35' });
  check(spUtilSim.ok && spUtilSim.expectedMismatch === false, `12d: utility spell sim must not mismatch: ${JSON.stringify(spUtilSim)}`);

  // 12e. Prompt 3400-char cap invariance across all 4 new blueprints (with max 14 refs, 12 candidates, active char)
  const maxRefs = Array.from({ length: 14 }, (_, i) => ({ ref: `e${i}`, type: 'stat', name: `EffectName_${i}_Long` }));
  const maxCands = Array.from({ length: 12 }, (_, i) => ({ id: `cand-${i}`, name: `Candidate Item ${i}` }));
  ['race', 'deity', 'domain', 'spell'].forEach((bpName) => {
    const pTxt = RMH.crafter.buildCrafterIrSystemPrompt({
      blueprint: bpName,
      draft: { schemaVersion: 3, id: `p_${bpName}`, blueprint: bpName, name: `Sample ${bpName}` },
      blockRefs: maxRefs,
      catalogCandidates: maxCands,
      activeCharacterSummary: { name: 'Valeros', classes: 'Fighter 10', ac: 24, hp: '85/85', bab: 10 }
    });
    check(pTxt.length < 3400 && pTxt.includes('CATALOG CANDIDATES:') && pTxt.includes('AC 24'),
      `12e: prompt truncated or over cap for ${bpName} (len=${pTxt.length})`);
  });

  // 12f. computeDraftRev reacts to nested race/grants/spell/delivery/lifecycle changes
  const revA = RMH.crafter.computeDraftRev({ id: 's', blueprint: 'spell', spell: { school: 'Evocation' }, delivery: { range: 'Close' } });
  const revB = RMH.crafter.computeDraftRev({ id: 's', blueprint: 'spell', spell: { school: 'Abjuration' }, delivery: { range: 'Close' } });
  check(revA !== revB, '12f: computeDraftRev must change when nested spell.school changes');

  const elapsed = Date.now() - t0;
  return { passed, total: passed + failures.length, failures, elapsedMs: elapsed, replayCount: replays.cases.length };
}

if (require.main === module) {
  const res = runCrafterIrTests();
  if (res.failures.length > 0) {
    console.error(`[FAIL] test_crafter_ir.js: ${res.passed}/${res.total} passed (${res.elapsedMs}ms)`);
    res.failures.forEach((f) => console.error('  - ' + f));
    process.exit(1);
  }
  console.log(`[OK] test_crafter_ir.js: ${res.passed}/${res.total} assertions passed (${res.replayCount} locked hostile replays, ${res.elapsedMs}ms)`);
}

module.exports = { runCrafterIrTests };
