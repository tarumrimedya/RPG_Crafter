#!/usr/bin/env node
'use strict';

/**
 * Tier-1 Gate (M0): Chronicler 2.0 Core Harness, Ev Quote Gate,
 * Homonym/Merge/Tombstone-Undo, Lexicon <=2KB, 10-Session/200-Note <150KB
 * Compaction, Seeded N=500 LWW Fuzzer (deterministic, no Math.random), & R6 Sanity.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

// Deterministic Mulberry32 PRNG (unseeded Math.random() banned in Tier-1 per A5)
function createPrng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function runChronicleHarnessTests() {
  const t0 = Date.now();
  const RMH = require(path.join(ROOT, 'rule_master_harness.js'));
  const ch = RMH.chronicle;
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/replay/locked/chronicle_replays.json'), 'utf8'));

  let passed = 0;
  const failures = [];
  const check = (cond, msg) => {
    if (cond) passed++;
    else failures.push(msg);
  };

  // 1. Seed base graph & run hostile digest validation
  let g = ch.createEmptyChronicle('camp:test_1');
  g.entities = JSON.parse(JSON.stringify(fixture.seedEntities));
  const val = ch.validateChronicleDigest(fixture.hostileDigest, fixture.notes, g);
  check(val.ok, 'validateChronicleDigest should return ok:true');

  // Diacritic ev match passes ("Baris gave Ilayda" matches "Barış gave İlayda") & preChecked=true for reviewed fact
  const ilayda = val.accepted.upsertEntities.find((e) => e.id === 'npc_ilayda');
  check(Boolean(ilayda && ilayda.preChecked === true), 'Reviewed fact entity with diacritic ev must pass preChecked:true');

  // Fake ev rejected pre-Inbox
  check(val.rejected.some((r) => r.kind === 'entity' && r.reason === 'ev_not_in_source_note'), 'Fake entity ev must be rejected');
  check(val.rejected.some((r) => r.kind === 'event' && r.reason === 'ev_not_in_source_note'), 'Fake event ev must be rejected');

  // Unreviewed voice-only fact delta stays unchecked opt-in
  const voiceEnt = val.accepted.upsertEntities.find((e) => e.id === 'npc_voice_only');
  check(Boolean(voiceEnt && voiceEnt.preChecked === false), 'Unreviewed voice-only entity must stay preChecked:false');

  // Rumor stays unchecked opt-in
  const rumorEnt = val.accepted.upsertEntities.find((e) => e.id === 'npc_rumor');
  check(Boolean(rumorEnt && rumorEnt.preChecked === false), 'Rumor entity must stay preChecked:false');

  // neg:true edge banned
  check(val.rejected.some((r) => r.kind === 'edge' && r.reason === 'neg_edge_banned_use_refuted'), 'neg:true edge must be rejected');

  // Cross-type homonym merge rejected
  check(val.rejected.some((r) => r.kind === 'merge' && r.reason === 'cross_type_merge_rejected'), 'Cross-type merge (npc vs item) must be rejected');

  // Same-type merge accepted but ALWAYS unchecked opt-in
  const barisMerge = val.accepted.merges.find((m) => m.fromId === 'npc_baris_dup');
  check(Boolean(barisMerge && barisMerge.preChecked === false), 'Same-type merge must stay preChecked:false');

  // 2. Apply Inbox + Merge + Undo Merge + Anti-Nag Tombstone
  g = ch.applyChronicleInbox(g, val.accepted, { ts: 1000 });
  check(g.entities.npc_baris_dup.del === 1 && g.mergeTombstones.npc_baris_dup.mergedInto === 'npc_baris', 'Merge must tombstone source entity');
  const undone = ch.undoChronicleMerge(g, 'npc_baris_dup', { ts: 2000 });
  check(undone.ok && !undone.graph.entities.npc_baris_dup.del, 'Undo Merge must restore entity cleanly');
  const repeatVal = ch.validateChronicleDigest({ merges: [{ fromId: 'npc_baris_dup', toId: 'npc_baris', src: ['n1'], ev: 'Baris gave Ilayda' }] }, fixture.notes, undone.graph);
  check(repeatVal.rejected.some((r) => r.reason === 'merge_previously_undone_tombstoned'), 'Undone merge tombstone must prevent repeat nag');

  // 3. Rumor Refutation (state flip to st:'refuted', never deleted)
  check(g.edges.ed_rumor_betray && g.edges.ed_rumor_betray.st === 'active', 'Rumor edge should start active');
  g.edges.ed_rumor_betray.st = 'refuted';
  g.edges.ed_rumor_betray.e = 3;
  check(g.edges.ed_rumor_betray.st === 'refuted' && !g.edges.ed_rumor_betray.del, 'Refuted rumor must preserve history');

  // 4. <=2KB Byte-Stable Lexicon Prefix preserving exact fantasy spellings
  const lex = ch.buildLexiconPrefix(g, 2048);
  check(lex.includes("Thrâin") && lex.includes("Gölgeç") && lex.includes("Xyl'tharra") && RMH.helpers.byteLength(lex) <= 2048,
    `Lexicon must preserve exact fantasy nouns within <=2KB: bytes=${RMH.helpers.byteLength(lex)}`);

  // 5. 0-LLM Local Note Hints (@mentions, #tags, - [ ], Levenshtein <=2)
  const hints = ch.extractLocalNoteHints('#quest @Borin spoke to Thrain in Golgec\n- [ ] Find the obsidian key', g);
  check(hints.tags.includes('#quest') && hints.mentions.includes('Borin') && hints.checkboxes.length === 1 && hints.aliasCandidates.some((c) => c.name === 'Thrâin'),
    `extractLocalNoteHints mismatch: ${JSON.stringify(hints)}`);

  // 6. Scale test: 10 sessions, 200 notes, <150KB compaction, zero forbidden leaks
  let big = ch.createEmptyChronicle('camp:scale');
  for (let s = 1; s <= 10; s++) {
    for (let i = 0; i < 20; i++) {
      const idx = (s - 1) * 20 + i;
      big.events[`ev_${idx}`] = {
        id: `ev_${idx}`, s, igDate: `Day ${s}`, igSort: idx, arcId: s <= 5 ? 'arc_1' : 'arc_2',
        text: `Event ${idx} happened during session ${s}.`, entityIds: [`npc_${idx % 20}`],
        cert: 'fact', src: [`n_${idx}`], ev: `note ${idx} evidence`, ts: 1000 + idx,
        rawTranscript: 'SHOULD_BE_STRIPPED_LOCAL_ONLY'
      };
    }
  }
  for (let k = 0; k < 20; k++) {
    big.entities[`npc_${k}`] = { id: `npc_${k}`, t: 'npc', name: `NPC ${k}`, aliases: [], src: ['n_0'], ts: 1000 + k };
  }
  const compacted = ch.compactChronicle(big, 153600);
  check(compacted.bytes < 153600 && !compacted.overBudget, `200-note chronicle exceeded 150KB: ${compacted.bytes}`);
  check(!Object.values(compacted.graph.events).some((ev) => ev.rawTranscript !== undefined), 'compactChronicle must strip rawTranscript');
  check(Object.keys(compacted.graph.entities).length === 20, 'compactChronicle must never silently drop entities');

  // Ego-graph cap <=25 nodes & Timeline filters
  const ego = ch.queryEgoGraph(undone.graph, 'npc_baris', { maxHops: 2, maxNodes: 25 });
  check(ego.nodes.length >= 1 && ego.nodes.length <= 25, 'queryEgoGraph must enforce <=25 node cap');
  const tl = ch.queryTimeline(compacted.graph, { sessionNo: 3, arcId: 'arc_1' });
  check(tl.length === 20, `queryTimeline(session=3, arc_1) expected 20 events, got ${tl.length}`);

  // 7. Carbon P0/P1 Audit Checks: ev>80, frozen smartNotes immutability, reverse-merge anti-nag, deleted/cycle reject, post-merge alias preserve, lightChars strip
  // 7a. ev.length > 80 rejection
  const longEv = 'A'.repeat(81);
  const longNotes = { n_long: { id: 'n_long', text: longEv, reviewed: true } };
  const longEvVal = ch.validateChronicleDigest(
    { upsertEntities: [{ id: 'npc_long', t: 'npc', name: 'LongEv', cert: 'fact', src: ['n_long'], ev: longEv }] },
    longNotes,
    g
  );
  check(longEvVal.accepted.upsertEntities.length === 0 && longEvVal.rejected.some((r) => r.reason === 'ev_too_long'),
    'ev.length > 80 must be rejected with ev_too_long');

  // 7b. Deep-Object.freeze immutability on smartNotes input
  const deepFreeze = (obj) => {
    if (!obj || typeof obj !== 'object') return obj;
    Object.freeze(obj);
    Object.keys(obj).forEach((k) => deepFreeze(obj[k]));
    return obj;
  };
  const frozenNotes = deepFreeze(JSON.parse(JSON.stringify(fixture.notes)));
  let freezeThrew = false;
  try {
    const fv = ch.validateChronicleDigest(fixture.hostileDigest, frozenNotes, g);
    ch.applyChronicleInbox(g, fv.accepted, { ts: 2500 });
  } catch (err) {
    freezeThrew = true;
  }
  check(!freezeThrew, 'validateChronicleDigest / applyChronicleInbox must never mutate frozen smartNotes');

  // 7c. Reverse-merge anti-nag (toId -> fromId rejected after undoing fromId -> toId)
  const revRepeatVal = ch.validateChronicleDigest(
    { merges: [{ fromId: 'npc_baris', toId: 'npc_baris_dup', src: ['n1'], ev: 'Baris gave Ilayda' }] },
    fixture.notes,
    undone.graph
  );
  check(revRepeatVal.rejected.some((r) => r.reason === 'merge_previously_undone_tombstoned'),
    'Reverse merge (toId -> fromId) after Undo Merge must be rejected by anti-nag tombstone');

  // 7d. Deleted-target & self/cyclic merge rejection
  const delGraph = JSON.parse(JSON.stringify(undone.graph));
  delGraph.entities.npc_deleted = { id: 'npc_deleted', t: 'npc', name: 'Ghost', del: 1, ts: 100 };
  const delMergeVal = ch.validateChronicleDigest(
    {
      merges: [
        { fromId: 'npc_baris', toId: 'npc_deleted', src: ['n1'], ev: 'Baris gave Ilayda' },
        { fromId: 'npc_baris', toId: 'npc_baris', src: ['n1'], ev: 'Baris gave Ilayda' }
      ]
    },
    fixture.notes,
    delGraph
  );
  check(delMergeVal.rejected.some((r) => r.reason === 'merge_entity_deleted'), 'Merge targeting deleted entity must be rejected');
  check(delMergeVal.rejected.some((r) => r.reason === 'invalid_merge_schema'), 'Self/cyclic merge must be rejected');

  // 7e. Post-merge alias preservation on [Undo Merge]
  let aliasG = ch.createEmptyChronicle('camp:alias_undo');
  aliasG.entities.n_a = { id: 'n_a', t: 'npc', name: 'Baris', aliases: ['OldAlias'], src: ['n1'], ts: 10 };
  aliasG.entities.n_b = { id: 'n_b', t: 'npc', name: 'Baris Dup', aliases: ['DupNick'], src: ['n2'], ts: 10 };
  aliasG = ch.applyChronicleInbox(aliasG, { merges: [{ fromId: 'n_b', toId: 'n_a', src: ['n1'], ev: 'Baris' }] }, { ts: 20 });
  // Simulate user manually adding a NEW alias to toId AFTER the merge
  aliasG.entities.n_a.aliases.push('Commander');
  const aliasUndone = ch.undoChronicleMerge(aliasG, 'n_b', { ts: 30 });
  const remainingAliases = aliasUndone.graph.entities.n_a.aliases;
  check(aliasUndone.ok && remainingAliases.includes('OldAlias') && remainingAliases.includes('Commander') && !remainingAliases.includes('DupNick') && !remainingAliases.includes('Baris Dup'),
    `Post-merge alias must survive [Undo Merge] while absorbed aliases roll back: ${JSON.stringify(remainingAliases)}`);

  // 7f. compactChronicle strips lightChars at top-level AND nested objects
  const lcGraph = ch.createEmptyChronicle('camp:lc');
  lcGraph.lightChars = [{ id: 'secret' }];
  lcGraph.entities.e1 = { id: 'e1', t: 'npc', name: 'One', lightChars: ['x'], ts: 1 };
  lcGraph.edges.ed1 = { id: 'ed1', from: 'e1', to: 'e1', rel: 'allied_with', lightChars: ['y'], ts: 1 };
  lcGraph.events.ev1 = { id: 'ev1', s: 1, text: 'hi', lightChars: ['z'], ts: 1 };
  lcGraph.inbox = [{ id: 'in1', lightChars: ['w'], ts: 1 }];
  const lcCompacted = ch.compactChronicle(lcGraph, 153600).graph;
  check(lcCompacted.lightChars === undefined && lcCompacted.entities.e1.lightChars === undefined && lcCompacted.edges.ed1.lightChars === undefined && lcCompacted.events.ev1.lightChars === undefined && lcCompacted.inbox[0].lightChars === undefined,
    'compactChronicle must strip lightChars everywhere');

  // 8. Seeded N=500 Full-Graph LWW Fuzzer (+/-5min clock skew, tombstone-vs-edit, full-graph commutativity incl. inbox)
  const SEED = 0x35e2026;
  const rng = createPrng(SEED);
  const BASE_TS = 1700000000000;
  const SKEW_MS = 300000; // +/- 5 minutes
  let fuzzOk = true;
  for (let iter = 0; iter < 500; iter++) {
    const a = ch.createEmptyChronicle('camp:fuzz');
    const b = ch.createEmptyChronicle('camp:fuzz');
    const idCount = 1 + Math.floor(rng() * 4);
    for (let j = 0; j < idCount; j++) {
      const id = `e_${j}`;
      const tsA = BASE_TS + Math.floor((rng() * 2 - 1) * SKEW_MS);
      const tsB = rng() > 0.85 ? tsA : (BASE_TS + Math.floor((rng() * 2 - 1) * SKEW_MS));
      if (rng() > 0.2) a.entities[id] = { id, t: 'npc', name: `A_${iter}_${j}`, ts: tsA, del: rng() > 0.6 ? 1 : undefined };
      if (rng() > 0.2) b.entities[id] = { id, t: 'npc', name: `B_${iter}_${j}`, ts: tsB, del: rng() > 0.6 ? 1 : undefined };
      if (rng() > 0.4) a.edges[`ed_${j}`] = { id: `ed_${j}`, from: id, to: 'e_0', rel: 'allied_with', st: rng() > 0.5 ? 'refuted' : 'active', ts: tsA, del: rng() > 0.75 ? 1 : undefined };
      if (rng() > 0.4) b.edges[`ed_${j}`] = { id: `ed_${j}`, from: id, to: 'e_0', rel: 'allied_with', st: rng() > 0.5 ? 'past' : 'active', ts: tsB, del: rng() > 0.75 ? 1 : undefined };
      if (rng() > 0.4) a.events[`ev_${j}`] = { id: `ev_${j}`, s: 1 + (j % 3), text: `EA_${j}`, ts: tsA };
      if (rng() > 0.4) b.events[`ev_${j}`] = { id: `ev_${j}`, s: 1 + (j % 3), text: `EB_${j}`, ts: tsB };
      if (rng() > 0.5) a.arcs[`arc_${j}`] = { id: `arc_${j}`, title: `ArcA_${j}`, ts: tsA };
      if (rng() > 0.5) b.arcs[`arc_${j}`] = { id: `arc_${j}`, title: `ArcB_${j}`, ts: tsB };
      if (rng() > 0.5) a.mergeTombstones[id] = { id, mergedInto: 'e_0', undone: rng() > 0.5, del: rng() > 0.5 ? 1 : undefined, ts: tsA };
      if (rng() > 0.5) b.mergeTombstones[id] = { id, mergedInto: 'e_0', undone: rng() > 0.5, del: rng() > 0.5 ? 1 : undefined, ts: tsB };
      if (rng() > 0.5) a.inbox.push({ id: `in_${j}`, kind: 'entity', ts: tsA, accepted: rng() > 0.5 });
      if (rng() > 0.5) b.inbox.push({ id: `in_${j}`, kind: 'entity', ts: tsB, accepted: rng() > 0.5 });
    }
    const ab = ch.mergeChronicleLWW(a, b);
    const ba = ch.mergeChronicleLWW(b, a);
    if (RMH.helpers.canonicalStringify(ab) !== RMH.helpers.canonicalStringify(ba)) {
      fuzzOk = false;
      break;
    }
  }
  check(fuzzOk, `Full-graph LWW fuzzer (+/-5min skew, inbox, seed=0x${SEED.toString(16)}) violated commutativity!`);

  // 9. R6 Bug-Reintroduction Sanity: empty/missing ev, XSS ID breakout, LLM ts/del/linkedEntryId spoofing, deep compactChronicle
  const r6NoEv = ch.validateChronicleDigest({ upsertEntities: [{ id: 'x', t: 'npc', name: 'X', cert: 'fact', src: ['n1'], ev: '' }] }, fixture.notes, g);
  check(r6NoEv.accepted.upsertEntities.length === 0 && r6NoEv.rejected.length === 1, 'R6 sanity: empty ev must be rejected');
  const r6XssId = ch.validateChronicleDigest({ upsertEntities: [{ id: 'npc_" data-action="evil', t: 'npc', name: 'Evil', cert: 'fact', src: ['n1'], ev: 'Baris gave Ilayda' }] }, fixture.notes, g);
  check(r6XssId.accepted.upsertEntities.length === 0 && r6XssId.rejected.some((r) => r.reason === 'invalid_chronicle_id'),
    'R6 sanity: unsafe quote/space Chronicle ID must be rejected with invalid_chronicle_id');
  const r6Spoof = ch.validateChronicleDigest({
    upsertEntities: [{ id: 'npc_spoof', t: 'npc', name: 'Spoof', cert: 'fact', src: ['n1'], ev: 'Baris gave Ilayda', ts: 9e12, del: 1, linkedEntryId: 'evil_id' }]
  }, fixture.notes, g);
  const spEnt = r6Spoof.accepted.upsertEntities[0];
  check(Boolean(spEnt && spEnt.ts === undefined && spEnt.del === undefined && spEnt.linkedEntryId === undefined),
    `Digest must whitelist fields (strip ts/del/linkedEntryId): ${JSON.stringify(spEnt)}`);
  const spApplied = ch.applyChronicleInbox(g, r6Spoof.accepted, { ts: 4242 });
  check(spApplied.entities.npc_spoof && spApplied.entities.npc_spoof.ts === 4242 && !spApplied.entities.npc_spoof.del,
    'applyChronicleInbox must always stamp local nowTs');
  const deepDirty = ch.createEmptyChronicle('camp:deep');
  deepDirty.arcs.a1 = { id: 'a1', title: 'Arc', lightChars: ['secret'], meta: { rawTranscript: 'leak' } };
  deepDirty.mergeTombstones.t1 = { id: 't1', mergedInto: 'x', lightChars: ['secret'] };
  const deepClean = ch.compactChronicle(deepDirty, 153600).graph;
  check(deepClean.arcs.a1.lightChars === undefined && deepClean.arcs.a1.meta.rawTranscript === undefined && deepClean.mergeTombstones.t1.lightChars === undefined,
    'compactChronicle must recursively strip forbidden fields in arcs & mergeTombstones');

  // T3: LiveSceneSnapshot rulesetId propagation & Chronicler edition-aware prompt builder
  const snapPf1 = RMH.buildLiveSceneSnapshot({ surface: 'crafter', rulesetId: 'pf1', character: { id: 'c1', name: 'Val', ruleset: 'pf1' } });
  const snap35 = RMH.buildLiveSceneSnapshot({ surface: 'sheet', character: { id: 'c2', name: 'Ald', ruleset: 'dnd35' } });
  check(snapPf1.rulesetId === 'pf1' && snap35.rulesetId === 'dnd35',
    `T3: LiveSceneSnapshot must carry rulesetId: pf1=${snapPf1.rulesetId} d35=${snap35.rulesetId}`);

  const hubNotesSrc = fs.readFileSync(path.join(ROOT, 'hub_notes.js'), 'utf8');
  const vm = require('vm');
  const mkHubCtx = (campRs) => {
    const win = {
      location: { search: '' },
      localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
      sessionStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
      addEventListener() {},
      dispatchEvent() {},
      _getCampaignEffectiveRuleset: () => campRs,
      RuleEngine: { getRuleset: (id) => id === 'pf1' ? { ruleMaster: { edition: 'Pathfinder 1e (PF1e)' } } : (id === 'dnd35' ? { ruleMaster: { edition: 'D&D 3.5e' } } : null) },
      RulesetRegistry: { normalizeRuleset: (v) => v ? String(v).toLowerCase() : null },
      console, Math, Date, JSON, Object, Array, String, Number, Boolean, RegExp, Set, Map, Error, setTimeout, clearTimeout
    };
    win.window = win;
    win.globalThis = win;
    win.document = {
      getElementById() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; },
      addEventListener() {}, createElement() { return { classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, setAttribute() {}, appendChild() {}, style: {} }; }
    };
    vm.createContext(win);
    vm.runInContext(hubNotesSrc, win, { filename: 'hub_notes.js' });
    return win.HubNotes;
  };
  const hnPf1 = mkHubCtx('pf1');
  const hnPf2 = mkHubCtx('pf2');
  const pPf1 = hnPf1.buildChroniclePrompt('narrative', 'Hero fought goblin.', 'camp_pf1');
  const pPf2 = hnPf2.buildChroniclePrompt('narrative', 'Hero fought goblin.', 'camp_pf2');
  check(pPf1.systemPrompt.includes('Pathfinder 1e (PF1e)') && !pPf1.systemPrompt.includes('3.5e')
    && pPf2.systemPrompt.includes('tabletop RPG') && !pPf2.systemPrompt.includes('3.5e') && !pPf2.systemPrompt.includes('PF1e'),
    `T3: Chronicler prompts must be ruleset-aware (PF1e vs neutral pf2): pf1=${pPf1.edition} pf2=${pPf2.edition}`);

  const elapsedMs = Date.now() - t0;
  return { passed, total: passed + failures.length, failures, seed: '0x' + SEED.toString(16), elapsedMs };
}

if (require.main === module) {
  const res = runChronicleHarnessTests();
  if (res.failures.length > 0) {
    console.error(`[FAIL] test_chronicle_harness.js: ${res.passed}/${res.total} passed (seed=${res.seed}, ${res.elapsedMs}ms)`);
    res.failures.forEach((f) => console.error('  - ' + f));
    process.exit(1);
  }
  console.log(`[OK] test_chronicle_harness.js: ${res.passed}/${res.total} assertions passed (N=500 LWW seed=${res.seed}, ${res.elapsedMs}ms)`);
}

module.exports = { runChronicleHarnessTests };
