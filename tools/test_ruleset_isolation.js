#!/usr/bin/env node
'use strict';

/**
 * 0-Token Multi-Ruleset Isolation Unit Tests (`tools/test_ruleset_isolation.js`)
 * Verifies cross-ruleset pack rejections, Compendium virtual overlay & snapshot isolation,
 * CampaignDb bundle/reconcile/hub-state ruleset invariants, and RuleEngine buff offer checks.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

function makeSandbox(opts = {}) {
  const noopStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const ctx = {
    window: null,
    globalThis: null,
    console,
    Date,
    Math,
    JSON,
    RegExp,
    Object,
    Array,
    String,
    Number,
    Boolean,
    Set,
    Map,
    WeakMap,
    Promise,
    Error,
    URL,
    localStorage: noopStorage,
    sessionStorage: noopStorage,
    location: { search: '', href: 'http://localhost/hub.html' },
    navigator: {},
    document: { addEventListener: () => {}, getElementById: () => null },
    CustomEvent: function CustomEvent(name, detail) {
      this.type = name;
      this.detail = detail && detail.detail;
    },
    setTimeout,
    clearTimeout,
    __dirname: ROOT,
    require,
    module: { exports: {} },
    exports: {}
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;

  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'rulesets', 'registry.js'), 'utf8'), ctx);
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'rulesets', '_d20_core.js'), 'utf8'), ctx);
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'srd_compendium.js'), 'utf8'), ctx);
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'campaign_db.js'), 'utf8'), ctx);
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'rulesets', 'dnd35.js'), 'utf8'), ctx);
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'rule_engine.js'), 'utf8'), ctx);
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'rule_pack_importer.js'), 'utf8'), ctx);
  if (opts.withSupabase) {
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'supabase_auth.js'), 'utf8'), ctx);
  }
  return ctx;
}

function runRulesetIsolationTests() {
  const startMs = Date.now();
  let passed = 0;

  function check(name, cond, detail = '') {
    assert(cond, detail ? `${name}: ${detail}` : name);
    passed++;
  }

  // 1. RulePackImporter: cross-ruleset, inactive, and unknown rejection
  {
    const ctx = makeSandbox();
    const rpi = ctx.RulePackImporter;
    const baseEntry = { id: 'feat-power-attack', name: 'Power Attack', type: 'Feat', effects: [] };

    const pf2Into35 = rpi.normalizePackPayload(
      { format: 'v3-rule-pack', pack: { id: 'pf2-core', name: 'PF2 Core', ruleset: 'pf2' }, entries: [baseEntry] },
      { expectedRuleset: 'dnd35' }
    );
    check('importer.pf2Into35Rejected', pf2Into35.ok === false && (pf2Into35.code === 'INACTIVE_RULESET' || pf2Into35.code === 'RULESET_MISMATCH'));

    const pf2IntoPf1 = rpi.normalizePackPayload(
      { format: 'v3-rule-pack', pack: { id: 'pf2-core', name: 'PF2 Core', ruleset: 'pf2' }, entries: [baseEntry] },
      { expectedRuleset: 'pf1', allowInactive: true }
    );
    check('importer.pf2IntoPf1Rejected', pf2IntoPf1.ok === false && pf2IntoPf1.code === 'RULESET_MISMATCH');

    const pf1ActiveAllowed = rpi.normalizePackPayload(
      { format: 'v3-rule-pack', pack: { id: 'pf1-core', name: 'PF1 Core', ruleset: 'pf1' }, entries: [baseEntry] },
      { expectedRuleset: 'pf1' }
    );
    check('importer.activePf1Allowed', pf1ActiveAllowed.ok === true && pf1ActiveAllowed.pack?.ruleset === 'pf1');
    const pf2DefaultBlocked = rpi.normalizePackPayload(
      { format: 'v3-rule-pack', pack: { id: 'pf2-core', name: 'PF2 Core', ruleset: 'pf2' }, entries: [baseEntry] }
    );
    check('importer.inactivePf2Rejected', pf2DefaultBlocked.ok === false && pf2DefaultBlocked.code === 'INACTIVE_RULESET');

    const unknown5e = rpi.normalizePackPayload(
      { format: 'v3-rule-pack', pack: { id: 'five-e', name: '5e Pack', ruleset: '5e' }, entries: [baseEntry] }
    );
    check('importer.unknown5eRejectedNotDowngraded', unknown5e.ok === false && unknown5e.code === 'UNKNOWN_RULESET' && unknown5e.pack === null);

    const legacyFmtOk = rpi.normalizePackPayload(
      { format: 'dnd35-v3-pack', pack: { id: 'legacy-35', name: 'Legacy 3.5e' }, entries: [baseEntry] },
      { expectedRuleset: 'dnd35' }
    );
    check('importer.legacyDnd35v3PackAccepted', legacyFmtOk.ok === true && legacyFmtOk.pack.ruleset === 'dnd35' && legacyFmtOk.entries[0].ruleset === 'dnd35');

    const modernFmtOk = rpi.normalizePackPayload(
      { format: 'v3-rule-pack', pack: { id: 'modern-35', name: 'Modern 3.5e', ruleset: 'dnd35' }, entries: [baseEntry] },
      { expectedRuleset: 'dnd35' }
    );
    check('importer.v3RulePackAccepted', modernFmtOk.ok === true && modernFmtOk.pack.ruleset === 'dnd35');
  }

  // 2. SrdCompendium: virtual pack filtering & snapshot isolation
  {
    const ctx = makeSandbox();
    const comp = ctx.SrdCompendium;

    const stats = comp.syncUserPacks([
      { id: 'pack-35', name: '3.5e Pack', ruleset: 'dnd35', enabled: true, entries: [{ id: 'f-35', name: 'Pack35 Feat', type: 'Feat', effects: [] }] },
      { id: 'pack-pf2', name: 'PF2 Pack', ruleset: 'pf2', enabled: true, entries: [{ id: 'f-pf2', name: 'PackPF2 Feat', type: 'Feat', effects: [] }] },
      { id: 'pack-5e', name: '5e Pack', ruleset: '5e', enabled: true, entries: [{ id: 'f-5e', name: 'Pack5e Feat', type: 'Feat', effects: [] }] }
    ]);
    check('compendium.mountsOnlyDnd35Pack', stats.packCount === 1 && stats.entryCount === 1);
    check('compendium.resolves35NotPf2', Boolean(comp.getById('f-35')) && !comp.getById('f-pf2') && !comp.getById('f-5e'));

    const pf2Char = { id: 'c_pf2', name: 'PF2 Hero', ruleset: 'pf2', feats: ['Power Attack'], customDb: [] };
    const snapAdded = comp.syncCharacterBootSnapshots(pf2Char);
    check('compendium.skipsForeignSnapshotStamp', Array.isArray(snapAdded) && snapAdded.length === 0 && pf2Char.customDb.length === 0);
  }

  // 3. CampaignDb: pack ruleset checks, shared-ID reconcile isolation, bundle rejection & hub state merge
  {
    const ctx = makeSandbox();
    const cdb = ctx.CampaignDb;

    check('campaignDb.readPackFileRejectsPf2For35', cdb.readPackFile(
      { pack: { id: 'p-pf2', name: 'PF2', ruleset: 'pf2' }, entries: [{ id: 'x', name: 'X', effects: [] }] },
      { expectedRuleset: 'dnd35' }
    ) === null);

    const read35 = cdb.readPackFile(
      { pack: { id: 'p-35', name: 'D35', ruleset: 'dnd35' }, entries: [{ id: 'feat-power-attack', name: 'Power Attack', type: 'Feat', effects: [] }] },
      { expectedRuleset: 'dnd35' }
    );
    check('campaignDb.readPackFileStampsRuleset', Boolean(read35 && read35.ruleset === 'dnd35' && read35.entries[0].ruleset === 'dnd35'));

    // Reconcile: foreign pack skipped; foreign customDb entry with same ID does not collide with 3.5e adoption
    const charCustomDb = [{ id: 'feat-power-attack', name: 'PF1 Power Attack', type: 'Feat', ruleset: 'pf1', pack: 'p-35', effects: [] }];
    const recRes = cdb.reconcile(charCustomDb, [
      { packId: 'p-35', name: 'D35', ruleset: 'dnd35', version: 1, entries: [{ id: 'feat-power-attack', name: 'Power Attack 3.5', type: 'Feat', effects: [] }] },
      { packId: 'p-pf2', name: 'PF2', ruleset: 'pf2', version: 1, entries: [{ id: 'f2', name: 'Strike', type: 'Feat', effects: [] }] }
    ], { campaignId: 'camp_1', characterRuleset: 'dnd35' });
    check('campaignDb.reconcileSkipsMismatchedPack', recRes.skipped.some(s => s.packId === 'p-pf2' && s.reason === 'ruleset mismatch'));
    check('campaignDb.reconcileIsolatesByRuleset', recRes.added === 1 && charCustomDb.length === 2 && charCustomDb[0].ruleset === 'pf1' && charCustomDb[1].ruleset === 'dnd35');

    // Bundle import: reject inactive PF2 bundle by default, reject PF2 bundle into 3.5e campaign, inherit sub-campaign ruleset
    let pf2BundleThrew = false;
    try {
      cdb.importCampaignBundle({ campaigns: [], characters: [] }, {
        format: 'dnd35-campaign-bundle',
        campaign: { id: 'camp_pf2', name: 'PF2 Camp', ruleset: 'pf2', packs: [] },
        subCampaigns: [],
        characters: []
      });
    } catch (_) { pf2BundleThrew = true; }
    check('campaignDb.rejectsInactivePf2Bundle', pf2BundleThrew);

    let mismatchBundleThrew = false;
    try {
      cdb.importCampaignBundle(
        { campaigns: [{ id: 'camp_1', name: '3.5e Camp', ruleset: 'dnd35', packs: [] }], characters: [] },
        {
          format: 'dnd35-campaign-bundle',
          campaign: { id: 'camp_1', name: 'PF2 Camp', ruleset: 'pf2', packs: [] },
          subCampaigns: [],
          characters: []
        },
        { allowInactive: true }
      );
    } catch (_) { mismatchBundleThrew = true; }
    check('campaignDb.rejectsMismatchedExistingCampaignBundle', mismatchBundleThrew);

    const mixedBundleRes = cdb.importCampaignBundle({ campaigns: [], characters: [] }, {
      format: 'v3-campaign-bundle',
      campaign: {
        id: 'camp_35',
        name: 'Greyhawk',
        ruleset: 'dnd35',
        packs: [
          { packId: 'ok-pack', name: 'OK', ruleset: 'dnd35', entries: [{ id: 'e1', name: 'E1', effects: [] }] },
          { packId: 'bad-pack', name: 'Bad', ruleset: 'pf2', entries: [{ id: 'e2', name: 'E2', effects: [] }] }
        ]
      },
      subCampaigns: [{ id: 'sub_1', name: 'Arc', ruleset: 'pf1' }],
      characters: [
        { id: 'ch_35', name: 'Tordek', ruleset: 'dnd35', campaignId: 'camp_35' },
        { id: 'ch_pf2', name: 'Kyra', ruleset: 'pf2', campaignId: 'camp_35' }
      ]
    });
    check('campaignDb.bundleSubInheritsParent', mixedBundleRes.campaigns.find(c => c.id === 'sub_1').ruleset === 'dnd35');
    check('campaignDb.bundleRejectsMixedPackAndChar', mixedBundleRes.report.packsRejectedRuleset === 1 && mixedBundleRes.report.charactersRejectedRuleset === 1 && mixedBundleRes.characters.length === 1);

    // mergeHubCampaignState: ruleset immutable & sub-campaign inherits parent
    const merged = cdb.mergeHubCampaignState(
      [
        { id: 'root_1', name: 'Root', ruleset: 'dnd35' },
        { id: 'sub_1', name: 'Sub', parentId: 'root_1', ruleset: 'pf2' }
      ],
      [],
      {
        campaigns: [{ id: 'root_1', name: 'Root Cloud', ruleset: 'pf1' }],
        deletedCampaignIds: []
      }
    );
    const mRoot = merged.campaigns.find(c => c.id === 'root_1');
    const mSub = merged.campaigns.find(c => c.id === 'sub_1');
    check('campaignDb.mergePreservesRulesetAndInheritance', mRoot.ruleset === 'dnd35' && mSub.ruleset === 'dnd35');
  }

  // 4. RuleEngine: Buff Offer ruleset stamp & cross-ruleset rejection
  {
    const ctx = makeSandbox();
    const re = ctx.RuleEngine;
    const now = Date.now();
    const offer = re.buildOutgoingBuffPayload(
      { id: 'spl-haste', name: 'Haste', type: 'Spell', effects: [{ type: 'stat', targets: ['atk.all'], mode: 'flat', value: 1, btype: 'Haste' }] },
      { id: 'caster_1', name: 'Mialee', ruleset: 'dnd35', level: 5, abilities: { cha: 10 } },
      { targetCharIds: ['target_1'], campaignId: 'camp_1' }
    );
    check('ruleEngine.outgoingOfferStampedDnd35', Boolean(offer && offer.ruleset === 'dnd35'));

    const okRes = re.sanitizeIncomingBuffOffer(offer, { campaignId: 'camp_1', myCharId: 'target_1', now, ruleset: 'dnd35' });
    check('ruleEngine.incomingMatchingOfferAccepted', okRes.ok === true && okRes.offer.ruleset === 'dnd35');

    const badPf2 = re.sanitizeIncomingBuffOffer(Object.assign({}, offer, { ruleset: 'pf2' }), { campaignId: 'camp_1', myCharId: 'target_1', now, ruleset: 'dnd35' });
    check('ruleEngine.incomingPf2OfferRejected', badPf2.ok === false && badPf2.reason === 'ruleset_mismatch');

    const bad5e = re.sanitizeIncomingBuffOffer(Object.assign({}, offer, { ruleset: '5e' }), { campaignId: 'camp_1', myCharId: 'target_1', now, ruleset: 'dnd35' });
    check('ruleEngine.incomingUnknownOfferRejected', bad5e.ok === false && bad5e.reason === 'unknown_ruleset');
  }

  // 5. Sprint M2 Sync Checks: SupabaseAuth helpers + UI/SQL structural contracts
  {
    const ctx = makeSandbox({ withSupabase: true });
    const sa = ctx.SupabaseAuth;
    check('supabaseAuth.resolveRulesetNormalizesAndRejectsUnknown', sa._resolveRuleset({ ruleset: 'PF1' }, false) === 'pf1' && sa._resolveRuleset({ ruleset: '5e' }, true) === null);
    check('supabaseAuth.detectsMissingColumn42703', sa._isMissingColumnError({ code: '42703', message: 'column campaigns.ruleset does not exist' }, 'ruleset') === true);
    check('supabaseAuth.ignoresOtherErrors', sa._isMissingColumnError({ code: '23505', message: 'duplicate key' }, 'ruleset') === false);

    const sql = fs.readFileSync(path.join(ROOT, 'tools', 'supabase', 'ruleset_isolation.sql'), 'utf8');
    check('sql.hasRulesetCheckConstraints', sql.includes("ruleset in ('dnd35', 'pf1', 'pf2')") && sql.includes('campaigns_ruleset_immutable'));
    check('sql.hasTriggersAnd4ArgUrpCanRead', sql.includes('rs_characters_guard') && sql.includes('rs_campaign_packs_guard') && sql.includes('urp_can_read_pack(owner_uid uuid, mode text, cids uuid[], pack_ruleset text)'));
    check('sql.urpCanReadGuardedInsideTableCheck', sql.indexOf("table_name = 'user_rule_packs'") !== -1 && sql.indexOf('urp_can_read_pack(owner_uid uuid, mode text, cids uuid[], pack_ruleset text)') > sql.indexOf("table_name = 'user_rule_packs'"));
    check('sql.charactersGuardHandlesLegacyRulesetId', sql.includes("full_data->>'rulesetId'"));

    const rpiSrc = fs.readFileSync(path.join(ROOT, 'rule_pack_importer.js'), 'utf8');
    check('importer.refreshUsesExpectedRuleset', /function refreshPackFromUrl[\s\S]{0,600}expectedRuleset:\s*existing\.ruleset/.test(rpiSrc));

    const hub = fs.readFileSync(path.join(ROOT, 'hub.html'), 'utf8');
    check('hub.hasRulesetSelectorModals', hub.includes('id="new-char-ruleset-grid"') && hub.includes('id="new-campaign-ruleset-grid"') && hub.includes('id="edit-char-ruleset-badge"') && hub.includes('id="edit-campaign-ruleset-badge"'));
    check('hub.shortLabelMatchesRegistryManifest', hub.includes('m.shortLabel || m.shortName'));

    const hud = fs.readFileSync(path.join(ROOT, 'char_hud.js'), 'utf8');
    check('charHud.hasUnsupportedRulesetGuard', hud.includes('_unsupportedRulesetLock') && hud.includes('_renderUnsupportedRulesetGuard'));
  }

  return { passed, elapsedMs: Date.now() - startMs };
}

async function runRulesetIsolationAsyncTests() {
  const startMs = Date.now();
  let passed = 0;
  function check(name, cond, detail = '') {
    assert(cond, detail ? `${name}: ${detail}` : name);
    passed++;
  }

  const ctx = makeSandbox({ withSupabase: true });
  const sa = ctx.SupabaseAuth;
  sa.isLocalMode = () => false;
  sa.getUser = async () => ({ id: 'user_1', email: 'test@example.com' });
  sa.updateSyncStatusPill = () => {};

  const calls = [];
  let simulateMissingCol = false;
  let mockInviteCampaign = { id: 'camp_pf1', dm_user_id: 'dm_1', name: 'Golarion', invite_code: 'GOL-1111', is_dm_mode: true, ruleset: 'pf1' };

  function makeChain(table) {
    const q = { table, op: null, payload: null, selectCols: null, filters: [] };
    const exec = async () => {
      calls.push({ table: q.table, op: q.op, payload: q.payload, selectCols: q.selectCols, filters: q.filters.slice() });
      if (q.table === 'campaigns' && q.op === 'insert') {
        if (simulateMissingCol && q.payload && 'ruleset' in q.payload) {
          return { data: null, error: { code: '42703', message: 'column campaigns.ruleset does not exist' } };
        }
        return { data: Object.assign({ id: 'camp_new', invite_code: q.payload.invite_code }, q.payload), error: null };
      }
      if (q.table === 'campaigns' && q.op === 'select') {
        const inv = q.filters.find(f => f[0] === 'invite_code');
        if (inv) return { data: mockInviteCampaign, error: null };
        return {
          data: [{ id: 'camp_35', name: 'Greyhawk', ruleset: 'dnd35' }, { id: 'camp_pf1', name: 'Golarion', ruleset: 'pf1' }],
          error: null
        };
      }
      if (q.table === 'campaign_members' && q.op === 'select') {
        return { data: [], error: null };
      }
      if (q.table === 'characters' && q.op === 'upsert') {
        return { data: q.payload, error: null };
      }
      return { data: [], error: null };
    };
    const chain = {
      select(cols) { if (!q.op) q.op = 'select'; q.selectCols = cols; return chain; },
      insert(row) { q.op = 'insert'; q.payload = row; return chain; },
      upsert(row) { q.op = 'upsert'; q.payload = row; return chain; },
      update(row) { q.op = 'update'; q.payload = row; return chain; },
      eq(k, v) { q.filters.push([k, v]); return chain; },
      in(k, v) { q.filters.push([k, v]); return chain; },
      order() { return chain; },
      single() { return exec(); },
      maybeSingle() { return exec(); },
      then(onFulfilled, onRejected) { return exec().then(onFulfilled, onRejected); }
    };
    return chain;
  }
  sa.getClient = () => ({ from: (t) => makeChain(t) });

  // 1. createCloudCampaign rejects inactive ruleset and sends 'dnd35' + falls back on 42703
  let pf2Rejected = false;
  try {
    await sa.createCloudCampaign({ name: 'Bad PF2', ruleset: 'pf2' });
  } catch (_) { pf2Rejected = true; }
  check('supabaseAsync.createRejectsInactivePf2', pf2Rejected && calls.length === 0);

  const created35 = await sa.createCloudCampaign({ name: 'Greyhawk', ruleset: 'dnd35' });
  const insCall = calls.find(c => c.table === 'campaigns' && c.op === 'insert');
  check('supabaseAsync.createSendsRuleset', created35 && created35.ruleset === 'dnd35' && insCall.payload.ruleset === 'dnd35');

  simulateMissingCol = true;
  calls.length = 0;
  const createdFb = await sa.createCloudCampaign({ name: 'LegacyFallback', ruleset: 'dnd35' });
  check('supabaseAsync.create42703FallbackWorks', createdFb && createdFb.ruleset === 'dnd35' && calls.filter(c => c.table === 'campaigns').length === 2);
  simulateMissingCol = false;

  // 2. joinCampaignWithCharacter blocks mismatched ruleset BEFORE touching campaign_members or characters
  calls.length = 0;
  let joinMismatchErr = false;
  try {
    await sa.joinCampaignWithCharacter('GOL-1111', { id: 'c_35', name: 'Regdar', ruleset: 'dnd35' });
  } catch (_) { joinMismatchErr = true; }
  check('supabaseAsync.joinBlocksMismatchBeforeWrites', joinMismatchErr && !calls.some(c => c.table === 'campaign_members' || c.table === 'characters'));

  // 3. fetchAllMyCampaigns preserves per-campaign ruleset
  const myCamps = await sa.fetchAllMyCampaigns();
  check('supabaseAsync.fetchAllMyCampaignsHasRuleset', myCamps.some(c => c.id === 'camp_35' && c.ruleset === 'dnd35') && myCamps.some(c => c.id === 'camp_pf1' && c.ruleset === 'pf1'));

  // 4. migrateLocalCampaignToCloud skips mismatched characters
  calls.length = 0;
  await sa.migrateLocalCampaignToCloud(
    { id: 'loc_1', name: 'Greyhawk', ruleset: 'dnd35', isDmMode: true },
    [
      { id: 'c_ok', name: 'Tordek', ruleset: 'dnd35', hp: { current: 12 } },
      { id: 'c_bad', name: 'Kyra', ruleset: 'pf2', hp: { current: 14 } }
    ]
  );
  const charInserts = calls.filter(c => c.table === 'characters' && c.op === 'insert');
  check('supabaseAsync.migrateSkipsMismatchedChar', charInserts.length === 1 && charInserts[0].payload.id === 'c_ok' && charInserts[0].payload.ruleset === 'dnd35');

  // 5. Strict write rejection (no silent '5e' -> 'dnd35' downgrade on upsertUserCharacter / upsertCampaignPack)
  calls.length = 0;
  const char5e = { id: 'c_5e', name: 'FiveE Hero', ruleset: '5e' };
  const up5eRes = await sa.upsertUserCharacter(char5e);
  check('supabaseAsync.upsertCharRejects5eWithoutDowngrade', up5eRes === null && char5e.ruleset === '5e' && calls.length === 0);

  let pack5eThrew = false;
  try {
    await sa.upsertCampaignPack('camp_35', { packId: 'p_5e', name: '5e Pack', ruleset: '5e', entries: [] });
  } catch (_) { pack5eThrew = true; }
  check('supabaseAsync.upsertPackRejects5e', pack5eThrew && calls.length === 0);

  return { passed, elapsedMs: Date.now() - startMs };
}

if (require.main === module) {
  (async () => {
    const res = runRulesetIsolationTests();
    const asyncRes = await runRulesetIsolationAsyncTests();
    const total = res.passed + asyncRes.passed;
    console.log(`✅ RulesetIsolation tests: ${total}/${total} PASSED (${res.elapsedMs + asyncRes.elapsedMs}ms)`);
  })().catch((err) => {
    console.error('❌ RulesetIsolation tests failed:', err);
    process.exit(1);
  });
}

module.exports = { runRulesetIsolationTests, runRulesetIsolationAsyncTests };
