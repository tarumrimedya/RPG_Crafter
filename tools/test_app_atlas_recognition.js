'use strict';

/**
 * Golden 0-Token D&D 3.5e AppAtlas Recognition Regression Suite
 *
 * Verifies:
 *   1. Confident UI hits on real Character Sheet, Hub, and Rule Crafter queries
 *   2. Zero false-positive hijacking of pure D&D 3.5e RAW rule questions / maneuvers
 *      (trip, bull rush, disarm, sunder, grapple, 5-foot step, "how does sneak attack work", etc.)
 *   3. Same-page precedence ("quest log" resolves to hud.quest_notebook on sheet, hub.notes on hub)
 */
const path = require('path');

function runAppAtlasRecognitionTests() {
  const atlas = require(path.join(__dirname, '..', 'app_atlas.js'));
  const failures = [];
  let passed = 0;

  // [query, pageType, expectedKeyOrNull]
  // expectedKeyOrNull === null means MUST NOT produce a confident 0-token match (should fall through to AI)
  const CASES = [
    // --- Character Sheet: HUD & Vitals ---
    ['long rest', 'sheet', 'hud.long_rest'],
    ['take a long rest', 'sheet', 'hud.long_rest'],
    ['sleep', 'sheet', 'hud.long_rest'],
    ['short rest', 'sheet', 'hud.short_rest'],
    ['hp', 'sheet', 'hud.hp'],
    ['take damage', 'sheet', 'hud.hp'],
    ['fast healing', 'sheet', 'hud.periodic_hp'],
    ['bleed', 'sheet', 'hud.periodic_hp'],
    ['initiative', 'sheet', 'hud.initiative'],
    ['roll initiative', 'sheet', 'hud.initiative'],
    ['turn order', 'sheet', 'hud.initiative'],
    ['fortitude', 'sheet', 'hud.saves'],
    ['reflex', 'sheet', 'hud.saves'],
    ['will', 'sheet', 'hud.saves'],
    ['saving throw', 'sheet', 'hud.saves'],
    ['ac breakdown', 'sheet', 'hud.armor_class'],
    ['armor class', 'sheet', 'hud.armor_class'],
    ['touch ac', 'sheet', 'hud.armor_class'],
    ['flat-footed', 'sheet', 'hud.armor_class'],
    ['conditions', 'sheet', 'hud.conditions'],
    ['active conditions', 'sheet', 'hud.conditions'],
    ['effects flyout', 'sheet', 'hud.conditions'],
    ['level up', 'sheet', 'hud.level_up'],
    ['multiclass', 'sheet', 'hud.level_up'],
    ['epic level', 'sheet', 'hud.level_up', 'dnd35'],
    ['quest log', 'sheet', 'hud.quest_notebook'],
    ['quest notebook', 'sheet', 'hud.quest_notebook'],
    ['obsidian', 'sheet', 'hud.settings'],
    ['change theme', 'sheet', 'hud.settings'],
    ['customize layout', 'sheet', 'sheet.customize_layout'],

    // --- Character Sheet: Combat Cockpit ---
    ['next round', 'sheet', 'combat.next_round'],
    ['power attack', 'sheet', 'combat.power_attack'],
    ['combat expertise', 'sheet', 'combat.power_attack'],
    ['full attack', 'sheet', 'combat.attacks'],
    ['attack of opportunity', 'sheet', 'combat.attacks'],
    ['flanking', 'sheet', 'combat.tactical_mods'],
    ['rage', 'sheet', 'combat.tactical_mods'],
    ['smite', 'sheet', 'combat.tactical_mods'],
    ['buffs', 'sheet', 'combat.buffs'],
    ['add buff', 'sheet', 'combat.buffs'],
    ['haste', 'sheet', 'combat.buffs'],
    ['buff routine', 'sheet', 'combat.routines_timers'],
    ['spell timer', 'sheet', 'combat.routines_timers'],
    ['spell matrix', 'sheet', 'combat.routines_timers'],
    ['contingency', 'sheet', 'combat.routines_timers'],
    ['turn undead', 'sheet', 'combat.turn_undead'],
    ['rebuke undead', 'sheet', 'combat.turn_undead'],
    ['channeling', 'sheet', 'combat.turn_undead'],
    ['metamagic', 'sheet', 'combat.metamagic'],
    ['empower spell', 'sheet', 'combat.metamagic'],
    ['quicken spell', 'sheet', 'combat.metamagic'],
    ['shield block', 'sheet', 'combat.shield_block'],
    ['cast spell', 'sheet', 'combat.spells'],
    ['wild shape', 'sheet', 'combat.companions'],
    ['animal companion', 'sheet', 'combat.companions'],
    ['familiar', 'sheet', 'combat.companions'],
    ['switch to companion', 'sheet', 'combat.companions'],
    ['combat profile', 'sheet', 'combat.saved_profiles'],
    ['save profile', 'sheet', 'combat.saved_profiles'],
    ['weapons', 'sheet', 'combat.weapons'],

    // --- Character Sheet: Spells, Dice, Inventory, Core ---
    ['dice tray', 'sheet', 'dice.tray'],
    ['spellbook', 'sheet', 'spells.manage'],
    ['spell slots', 'sheet', 'spells.slots'],
    ['tome of battle', 'sheet', 'spells.maneuvers'],
    ['psionics', 'sheet', 'spells.subsystems'],
    ['inventory', 'sheet', 'inventory.gear'],
    ['add item', 'sheet', 'inventory.add_item'],
    ['item forge', 'sheet', 'inventory.add_item'],
    ['encumbrance', 'sheet', 'inventory.encumbrance'],
    ['carrying capacity', 'sheet', 'inventory.encumbrance'],
    ['gold', 'sheet', 'gear.currency'],
    ['currency', 'sheet', 'gear.currency'],
    ['feats', 'sheet', 'core.feats_skills'],
    ['skills', 'sheet', 'core.skills'],
    ['house rules', 'sheet', 'build.table_rules'],
    ['fractional bab', 'sheet', 'build.table_rules'],

    // --- Pure D&D 3.5e RAW Rules & Maneuvers (MUST fall through to AI, NOT hijack UI) ---
    ['trip', 'sheet', null],
    ['grapple', 'sheet', null],
    ['5-foot step', 'sheet', null],
    ['bull rush', 'sheet', null],
    ['disarm', 'sheet', null],
    ['sunder', 'sheet', null],
    ['feint', 'sheet', null],
    ['withdraw', 'sheet', null],
    ['stabilize', 'sheet', null],
    ['nonlethal', 'sheet', null],
    ['how does sneak attack work', 'sheet', null],
    ['will haste stack with speed', 'sheet', null],
    ['combat log', 'sheet', null],
    ['damage reduction', 'sheet', null],

    // --- Rule Crafter & Hub sanity checks ---
    ['undo', 'crafter', 'crafter.undo_redo'],
    ['live preview', 'crafter', 'crafter.undo_redo'],
    ['rule blocks', 'crafter', 'crafter.blocks'],
    ['formula', 'crafter', 'crafter.blocks'],
    ['import json', 'crafter', 'crafter.examples_json'],
    ['double damage', 'crafter', 'crafter.synergy'],
    ['max spell level', 'crafter', 'crafter.formulas'],
    ['passive power', 'crafter', 'crafter.passive_powers'],
    ['quest log', 'hub', 'hub.notes'],
    ['animal companion', 'hub', 'hub.companions'],
    ['familiar', 'hub', 'hub.companions'],
    ['push buff', 'hub', 'hub.dm_buff_push'],
    ['ack log', 'hub', 'hub.dm_buff_push'],
    ['apply condition from hub', 'hub', 'hub.dm_buff_push'],

    // --- PF1e golden recognition queries (scoped to 'pf1') ---
    ['CMB nerede?', 'sheet', 'pf1.combat_maneuvers', 'pf1'],
    ['archetype nasıl eklenir?', 'sheet', 'pf1.archetypes', 'pf1'],
    ['favored class bonus', 'sheet', 'pf1.favored_class_bonus', 'pf1'],
    ['channel energy', 'sheet', 'pf1.channel_energy', 'pf1'],
    ['traits', 'sheet', 'pf1.traits', 'pf1'],
    ['power attack', 'sheet', 'pf1.tactical_toggles', 'pf1'],
    ['firearm misfire', 'sheet', 'pf1.firearms_grit', 'pf1'],
    ['kineticist burn', 'sheet', 'pf1.class_mechanics', 'pf1'],
    ['spiritualist phantom', 'sheet', 'pf1.phantom', 'pf1'],

    // --- Cross-ruleset isolation: dnd35 rejects PF1e-only entries ---
    ['CMB nerede?', 'sheet', null, 'dnd35'],
    ['archetype nasıl eklenir?', 'sheet', null, 'dnd35'],
    ['traits', 'sheet', null, 'dnd35'],
    ['firearm misfire', 'sheet', null, 'dnd35'],
    ['spiritualist phantom', 'sheet', null, 'dnd35'],

    // --- Cross-ruleset isolation: pf1 rejects 3.5e-only entries ---
    ['tome of battle', 'sheet', null, 'pf1'],
    ['psionics', 'sheet', null, 'pf1'],
    ['turn undead', 'sheet', null, 'pf1'],

    // --- Cross-ruleset isolation: pf2 rejects BOTH 3.5e-only and PF1e-only, resolves shared ---
    ['tome of battle', 'sheet', null, 'pf2'],
    ['turn undead', 'sheet', null, 'pf2'],
    ['CMB nerede?', 'sheet', null, 'pf2'],
    ['channel energy', 'sheet', null, 'pf2'],
    ['firearm misfire', 'sheet', null, 'pf2'],
    ['long rest', 'sheet', 'hud.long_rest', 'pf2']
  ];

  for (const [query, page, expected, rulesetId] of CASES) {
    const rsArg = rulesetId || (['tome of battle', 'psionics', 'turn undead', 'rebuke undead', 'channeling', 'power attack', 'combat expertise'].includes(query) ? 'dnd35' : null);
    const hits = atlas.matchQuery(query, page, 3, rsArg);
    const top = hits[0];
    const actual = (top && top.confident) ? top.entry.key : null;
    if (actual === expected) {
      passed++;
    } else {
      const debugTop = hits.map(h => `${h.entry.key}:${h.score}${h.confident ? '*' : ''}`).join(', ') || 'NONE';
      failures.push(`"${query}" (${page}/${rsArg || 'all'}): expected ${expected || 'AI_FALLTHROUGH'}, got ${actual || 'AI_FALLTHROUGH'} [top: ${debugTop}]`);
    }
  }

  // --- Materialized byRuleset copy & prompt summary isolation checks ---
  const srPf1 = atlas.getByKey('hud.short_rest', 'pf1');
  if (!srPf1 || !/5-minute/i.test(srPf1.summary) || /Tome of Battle/i.test(srPf1.summary)) {
    failures.push('hud.short_rest(pf1) did not materialize PF1e 5-minute copy without Tome of Battle');
  } else passed++;

  const aePf2 = atlas.getByKey('combat.action_economy', 'pf2');
  const srPf2 = atlas.getByKey('hud.short_rest', 'pf2');
  const psPf2 = atlas.buildPromptSummary('sheet', 'pf2');
  if (!aePf2 || !/3-Action/i.test(aePf2.label) || !srPf2 || !/10-minute/i.test(srPf2.summary) || /Tome of Battle/i.test(psPf2) || /PF1e/i.test(psPf2)) {
    failures.push('PF2e byRuleset materialization or buildPromptSummary("sheet", "pf2") leaked foreign edition copy');
  } else passed++;

  const psPf1 = atlas.buildPromptSummary('sheet', 'pf1');
  const psPf1Hub = atlas.buildPromptSummary('hub', 'pf1');
  const psPf1Crafter = atlas.buildPromptSummary('crafter', 'pf1');
  const psPf2Hub = atlas.buildPromptSummary('hub', 'pf2');
  const psPf2Crafter = atlas.buildPromptSummary('crafter', 'pf2');
  const leakRe = /Turn Undead|UA Variant|LA\/ECL|Spot,\s*Listen|Wilding Clasp|Magic Item Compendium|Flaw slots|Fiendish Servant|Tome of Battle/i;
  if (leakRe.test(psPf1) || leakRe.test(psPf1Hub) || leakRe.test(psPf1Crafter) || /spells\.maneuvers/.test(psPf1)) {
    failures.push('buildPromptSummary(pf1) leaked D&D 3.5e-only terms');
  } else passed++;
  if (leakRe.test(psPf2) || leakRe.test(psPf2Hub) || leakRe.test(psPf2Crafter) || /spells\.maneuvers/.test(psPf2)) {
    failures.push('buildPromptSummary(pf2) leaked D&D 3.5e-only terms');
  } else passed++;

  // P2-3: Per-ruleset byRuleset keyword indexing & negative isolation
  const eidolonHits = atlas.matchQuery('eidolon', 'sheet', 3, 'pf1');
  const extractHits = atlas.matchQuery('extracts', 'sheet', 3, 'pf1');
  const percHits = atlas.matchQuery('perception', 'sheet', 3, 'pf1');
  if (eidolonHits[0]?.entry?.key !== 'combat.companions' || !eidolonHits[0]?.confident
      || extractHits[0]?.entry?.key !== 'spells.manage' || !extractHits[0]?.confident
      || percHits[0]?.entry?.key !== 'combat.pinned_skills' || !percHits[0]?.confident) {
    failures.push(`PF1 byRuleset keywords failed: eidolon=${eidolonHits[0]?.entry?.key}/${eidolonHits[0]?.confident}, extracts=${extractHits[0]?.entry?.key}/${extractHits[0]?.confident}, perception=${percHits[0]?.entry?.key}/${percHits[0]?.confident}`);
  } else passed++;

  const mnvrPf1 = atlas.matchQuery('refresh maneuvers', 'sheet', 3, 'pf1');
  const fiendPf1 = atlas.matchQuery('fiendish servant', 'sheet', 3, 'pf1');
  if ((mnvrPf1[0]?.entry?.key === 'hud.short_rest' && mnvrPf1[0]?.confident)
      || (fiendPf1[0]?.entry?.key === 'combat.companions' && fiendPf1[0]?.confident)) {
    failures.push(`PF1 negative isolation failed: refresh maneuvers=${mnvrPf1[0]?.entry?.key}/${mnvrPf1[0]?.confident}, fiendish servant=${fiendPf1[0]?.entry?.key}/${fiendPf1[0]?.confident}`);
  } else passed++;

  // P2-3: Deep-clone immutability check (mutating materialized entry must not leak back into ENTRIES)
  const cloneA = atlas.getByKey('hud.short_rest', 'pf1');
  const origLen = cloneA.steps.length;
  cloneA.steps.push('MUTATION_CANARY');
  const cloneB = atlas.getByKey('hud.short_rest', 'pf1');
  if (cloneB.steps.length !== origLen || cloneB.byRuleset !== undefined) {
    failures.push('AppAtlas _materializeEntry leaked mutable array reference or retained byRuleset');
  } else passed++;

  // NEW-P3-1: Inherited 3.5e aliases/keywords stripped from PF1/PF2 overrides
  const spPf1 = atlas.getByKey('spells.manage', 'pf1');
  const hsPf1 = atlas.getByKey('hub.settings', 'pf1');
  const hsPf2 = atlas.getByKey('hub.settings', 'pf2');
  if (spPf1.aliases.some(a => /epic spell|ritual spell/i.test(a))
      || hsPf1.keywords.some(k => /skill consolidation/i.test(k))
      || hsPf1.aliases.some(a => /consolidated skills/i.test(a))
      || hsPf2.keywords.some(k => /skill consolidation/i.test(k))) {
    failures.push('NEW-P3-1: spells.manage or hub.settings leaked 3.5e aliases/keywords into PF1/PF2');
  } else passed++;

  // T7: crafter.chassis & hub.chronicle.* resolve on dnd35, pf1, pf2; PF1e inventory.add_item has no MIC
  const t7Keys = ['crafter.chassis', 'hub.chronicle.graph', 'hub.chronicle.timeline', 'hub.chronicle.voice'];
  const t7Missing = [];
  ['dnd35', 'pf1', 'pf2'].forEach(rs => {
    t7Keys.forEach(k => {
      if (!atlas.getByKey(k, rs)) t7Missing.push(`${rs}:${k}`);
    });
  });
  const addItemPf1 = atlas.getByKey('inventory.add_item', 'pf1');
  if (t7Missing.length > 0 || !addItemPf1 || /\bMIC\b|Magic Item Compendium/i.test(addItemPf1.summary || '')) {
    failures.push(`T7: missing=${t7Missing.join(',')} pf1AddSummary=${addItemPf1?.summary}`);
  } else passed++;

  return { passed, total: CASES.length + 9, failures };
}

if (require.main === module) {
  const res = runAppAtlasRecognitionTests();
  if (res.failures.length > 0) {
    console.error(`[FAIL] AppAtlas recognition: ${res.passed}/${res.total} passed`);
    res.failures.forEach(f => console.error('  - ' + f));
    process.exit(1);
  } else {
    console.log(`[OK] AppAtlas recognition: ${res.passed}/${res.total} golden 0-token queries passed.`);
  }
}

module.exports = { runAppAtlasRecognitionTests };
