#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

function makeSandbox(opts = {}) {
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
    AbortController,
    CustomEvent: function CustomEvent(name, detail) {
      this.type = name;
      this.detail = detail && detail.detail;
    },
    setTimeout,
    clearTimeout,
    __dirname: ROOT,
    require,
    module: { exports: {} },
    exports: {},
    fetch: opts.fetch || null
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
  return ctx;
}

async function runRulePackImporterTests() {
  let passed = 0;
  function check(name, cond, detail = '') {
    assert(cond, detail ? `${name}: ${detail}` : name);
    passed++;
  }

  // 1. Envelope normalization & V3 migration
  {
    const ctx = makeSandbox();
    const rpi = ctx.RulePackImporter;

    const fencedJson = '```json\n' + JSON.stringify({
      schemaVersion: 3,
      format: 'dnd35-v3-pack',
      pack: { id: 'arcana-test', name: 'Arcana Test Pack', version: 2, ruleset: 'dnd35', license: 'Homebrew' },
      entries: [
        {
          name: 'Radiant Focus',
          type: 'Feat',
          source: 'Complete Divine',
          text: '+2 bonus on Spellcraft checks.',
          modifiers: [{ target: 'skill.Spellcraft', value: 2, type: 'Untyped' }]
        },
        {
          name: 'Arcane Surge',
          type: 'Feat',
          effects: [{ type: 'stat', targets: ['spell.dc.all'], mode: 'flat', value: 1, btype: 'Untyped' }]
        },
        {
          name: 'Arcane Surge',
          id: 'arcana-test:arcane-surge',
          type: 'Feat',
          effects: [{ type: 'stat', targets: ['spell.dc.all'], mode: 'flat', value: 2, btype: 'Untyped' }]
        },
        {
          type: 'Feat'
        }
      ]
    }) + '\n```';

    const parsed = rpi.parseJsonPackText(fencedJson);
    check('parseJsonPackText.ok', parsed.ok === true);
    check('parseJsonPackText.dedupCount', parsed.entries.length === 2, `got ${parsed.entries.length}`);
    check('parseJsonPackText.errorRejected', parsed.stats.errors === 1);
    check('parseJsonPackText.ruleset', parsed.pack.ruleset === 'dnd35');
    check('parseJsonPackText.license', parsed.pack.license === 'Homebrew');
    check('parseJsonPackText.bookCounts', parsed.pack.bookCounts.CD === 1, JSON.stringify(parsed.pack.bookCounts));

    const first = parsed.entries.find(e => e.name === 'Radiant Focus');
    check('normalize.slugId', first && first.id === 'arcana-test:radiant-focus');
    check('normalize.schemaVersion', first && first.schemaVersion === 3);
    check('normalize.noLegacyModifiers', first && first.modifiers === undefined && first.damageParts === undefined);
    check('normalize.migratedEffect', first && Array.isArray(first.effects) && first.effects.length > 0);

    const surge = parsed.entries.find(e => e.name === 'Arcane Surge');
    check('normalize.dedupLastWins', surge && surge.effects[0].value === 2);

    // CampaignDb object and raw array support
    const campParsed = rpi.normalizePackPayload({
      pack: { id: 'dm-gifts', name: 'DM Gifts' },
      entries: [{ name: 'Gift of Courage', type: 'Feat', effects: [] }]
    });
    check('normalize.campaignDbEnvelope', campParsed.ok && campParsed.pack.id === 'dm-gifts' && campParsed.entries.length === 1);

    const arrParsed = rpi.normalizePackPayload([
      { name: 'Iron Strike', type: 'Feat', effects: [] }
    ], { packName: 'Array Pack' });
    check('normalize.rawArray', arrParsed.ok && arrParsed.pack.id === 'array-pack' && arrParsed.entries[0].id === 'array-pack:iron-strike');
  }

  // 2. Pack Store CRUD + SrdCompendium Virtual Overlay + Snapshot/Revalidation Survival + BookCounts + Zero Ghosts
  {
    const ctx = makeSandbox();
    const rpi = ctx.RulePackImporter;
    const comp = ctx.SrdCompendium;
    rpi.resetMemoryStoreForTests();

    const saved = await rpi.savePack([
      {
        id: 'up-feat-keen-mind',
        name: 'Keen Mind',
        type: 'Feat',
        blueprint: 'feat',
        source: 'Complete Mage',
        text: '+2 insight bonus on Concentration checks.',
        effects: [{ type: 'stat', targets: ['skill.Concentration'], mode: 'flat', value: 2, btype: 'Insight' }]
      },
      {
        id: 'up-spl-ruby-ray',
        name: 'Ruby Bolt',
        type: 'Spell',
        blueprint: 'spell',
        source: 'Homebrew',
        text: 'Deals 1d6 fire damage.',
        spell: { system: 'spell', school: 'Evocation', descriptors: ['Fire'], classLevels: [{ className: 'Wizard', level: 1 }] },
        effects: []
      }
    ], { packId: 'cm-homebrew', packName: 'Complete Mage Extract', ruleset: 'dnd35', license: 'Homebrew' });

    check('savePack.saved', saved && saved.id === 'cm-homebrew' && saved.entryCount === 2);

    const list = await rpi.listPacks();
    check('listPacks.count', list.length === 1 && list[0].id === 'cm-homebrew' && list[0].enabled === true);

    // Virtual Compendium lookups (without touching core _indexData)
    check('virtual.getById', comp.getById('up-feat-keen-mind')?.name === 'Keen Mind');
    check('virtual.getByName', comp.getByName('Ruby Bolt', 'Spell')?.id === 'up-spl-ruby-ray');
    check('virtual.getByType', comp.getByType('Feat').some(f => f.id === 'up-feat-keen-mind'));
    const idxHit = comp.findIndexEntry('up-feat-keen-mind');
    check('virtual.findIndexEntry', Boolean(idxHit && idxHit.f === 'upack:cm-homebrew'));
    check('virtual.isLazyChunk', comp.isLazyChunk('upack:cm-homebrew') === true);
    check('virtual.isLazyEntry', comp.isLazyEntry('up-feat-keen-mind') === true);
    check('virtual.isChunkLoaded', comp.isChunkLoaded('upack:cm-homebrew') === true);
    check('virtual.ensureChunkLoadedNo404', (await comp.ensureChunkLoaded('upack:cm-homebrew')) === true);
    check('virtual.bookCountsMerged', Number(comp.getBookCounts().CM || 0) >= 1);

    const searchHits = comp.search('Ruby Bolt', { type: 'Spell' });
    check('virtual.searchHit', searchHits.length > 0 && searchHits[0].id === 'up-spl-ruby-ray');

    // Snapshot creation into customDb
    const customDb = [];
    const snapped = comp.snapshotLazyRefs(customDb, ['Keen Mind'], 'Feat');
    check('virtual.snapshotLazyRefs', snapped.length === 1 && snapped[0] === 'up-feat-keen-mind' && customDb[0]._snapshot.chunk === 'upack:cm-homebrew');

    // CampaignDb export round-trip compatibility
    const exportedJson = await rpi.exportPackJson('cm-homebrew');
    const campaignRead = ctx.CampaignDb.readPackFile(JSON.parse(exportedJson));
    check('export.campaignDbCompat', Boolean(campaignRead && campaignRead.packId === 'cm-homebrew' && campaignRead.entries.length === 2));

    // Toggle disabled -> zero ghost entries
    await rpi.setPackEnabled('cm-homebrew', false);
    check('virtual.disableNoGhostById', comp.getById('up-feat-keen-mind') === null);
    check('virtual.disableNoGhostIndex', comp.findIndexEntry('up-feat-keen-mind') === null);
    check('virtual.disableNoGhostSearch', comp.search('Ruby Bolt', { type: 'Spell' }).length === 0);

    // Re-enable -> restored cleanly
    await rpi.setPackEnabled('cm-homebrew', true);
    check('virtual.reenableRestores', comp.getById('up-feat-keen-mind')?.name === 'Keen Mind');

    // Delete -> zero ghosts
    await rpi.deletePack('cm-homebrew');
    check('virtual.deleteNoGhost', comp.getById('up-feat-keen-mind') === null && (await rpi.listPacks()).length === 0);
  }

  // 3. Bulk Rule Text Splitter & 0-token Scribe
  {
    const ctx = makeSandbox();
    const rpi = ctx.RulePackImporter;
    const bulkText = [
      'Battle Fortitude\nYou gain a +2 bonus on Initiative checks and Fortitude saves.',
      'Iron Concentration\nYou gain a +4 bonus on Concentration checks when casting defensively.'
    ].join('\n---\n');

    const staged = rpi.parseBulkRuleText(bulkText, { categoryHint: 'feat', packName: 'Tactics Pack' });
    check('bulkText.count', staged.items.length === 2);
    check('bulkText.titles', staged.items[0].title === 'Battle Fortitude' && staged.items[1].title === 'Iron Concentration');
    check('bulkText.v3Schema', staged.items[0].entry.schemaVersion === 3 && Array.isArray(staged.items[0].entry.effects));
    check('bulkText.hasMechanicalBlocks', staged.items[0].entry.effects.some(e => e.type === 'stat'));
  }

  // 4. URL Normalization & GitHub blob -> raw rewrite + mocked importFromUrl
  {
    const fetchedUrls = [];
    const mockJson = JSON.stringify({
      schemaVersion: 3,
      format: 'dnd35-v3-pack',
      pack: { id: 'gh-pack', name: 'GitHub Test Pack' },
      entries: [{ name: 'Sunblade Grace', type: 'Feat', effects: [{ type: 'stat', targets: ['initiative'], mode: 'flat', value: 2, btype: 'Untyped' }] }]
    });
    const ctx = makeSandbox({
      fetch: async (url) => {
        fetchedUrls.push(url);
        return { ok: true, status: 200, text: async () => mockJson };
      }
    });
    const rpi = ctx.RulePackImporter;

    const rawUrl = rpi.normalizeRemotePackUrl('https://github.com/user/repo/blob/main/packs/spells.json');
    check('url.githubBlobRewrite', rawUrl === 'https://raw.githubusercontent.com/user/repo/main/packs/spells.json');

    let badRejected = false;
    try { rpi.normalizeRemotePackUrl('javascript:alert(1)'); } catch (_) { badRejected = true; }
    check('url.rejectsJavascript', badRejected);

    let fileRejected = false;
    try { rpi.normalizeRemotePackUrl('file:///C:/secret.json'); } catch (_) { fileRejected = true; }
    check('url.rejectsFileScheme', fileRejected);

    const urlRes = await rpi.importFromUrl('https://github.com/user/repo/blob/main/packs/gh.json');
    check('url.importSuccess', urlRes.ok && urlRes.saved.id === 'gh-pack' && fetchedUrls[0] === 'https://raw.githubusercontent.com/user/repo/main/packs/gh.json');
    check('url.mountedInCompendium', ctx.SrdCompendium.getByName('Sunblade Grace', 'Feat')?.id === 'gh-pack:sunblade-grace');
  }

  // 5. Copyable AI Bulk Converter Prompt hygiene
  {
    const ctx = makeSandbox();
    const rpi = ctx.RulePackImporter;
    const promptAll = rpi.buildAiBulkConverterPrompt({ blueprint: 'all', packName: 'Group Splat' });
    const promptSpell = rpi.buildAiBulkConverterPrompt({ blueprint: 'spell', packName: 'Spell Pack', ruleset: 'dnd35' });
    const promptFeat = rpi.buildAiBulkConverterPrompt({ blueprint: 'feat', packName: 'Feat Pack' });
    const promptClass = rpi.buildAiBulkConverterPrompt({ blueprint: 'class', packName: 'Class Pack' });
    check('prompt.noBannedDieEmoji', !promptAll.includes('\uD83C\uDFB2') && !promptSpell.includes('\uD83C\uDFB2'));
    check('prompt.bansLegacyFields', /FORBIDDEN.*modifiers.*damageParts/i.test(promptAll));
    check('prompt.includesEnvelope', promptAll.includes('"format": "v3-rule-pack"'));
    check('prompt.spellFocus', promptSpell.includes('SPELL') || promptSpell.includes('spellSlot'));
    check('prompt.englishOnly', !/[çğıöşüÇĞİÖŞÜ]/.test(promptAll) && !/[çğıöşüÇĞİÖŞÜ]/.test(promptSpell));
    check('prompt.canonicalWhenNoAtkKindNoThreeQuarter',
      !promptAll.includes('atkKind') && !promptClass.includes('threeQuarter')
      && promptFeat.includes('"type": "when"') && promptFeat.includes('wieldingChosenWeapon'));

    // Canonical 12 blueprints check on TYPE_DEFAULT_BLUEPRINT
    const bpCheck = rpi.normalizePackPayload([
      { name: 'Cloak Test', type: 'Wondrous Item', effects: [] },
      { name: 'ACF Test', type: 'Class Ability', effects: [] },
      { name: 'Flaming Test', type: 'Item Modifier', effects: [] },
      { name: 'Shaken Test', type: 'Condition', effects: [] }
    ], { packName: 'Blueprint Map Pack' });
    check('normalize.canonical12Blueprints',
      bpCheck.entries[0].blueprint === 'wondrous'
      && bpCheck.entries[1].blueprint === 'feat'
      && bpCheck.entries[2].blueprint === 'item_mod'
      && bpCheck.entries[3].blueprint === 'buff');

    // savePack opts.packName override on pre-normalized payload
    rpi.resetMemoryStoreForTests();
    const renamed = await rpi.savePack(bpCheck, { packName: 'Renamed Override Pack' });
    check('savePack.packNameOverride', renamed.name === 'Renamed Override Pack');
  }

  // 6. P1-1 SrdCompendium Snapshot/Boot Parity & Duplicate BookCount Dedup for Virtual Packs
  {
    const ctx = makeSandbox();
    const rpi = ctx.RulePackImporter;
    const comp = ctx.SrdCompendium;
    rpi.resetMemoryStoreForTests();

    const p1 = await rpi.savePack([
      {
        id: 'up-v3-knight-feat',
        name: 'Shield Ally',
        type: 'Feat',
        blueprint: 'feat',
        source: 'Complete Warrior',
        text: 'Grants +2 shield AC to adjacent ally.',
        effects: [{ type: 'stat', targets: ['ac.shield'], mode: 'flat', value: 2, btype: 'Shield', recipient: 'allies' }]
      }
    ], { packId: 'cw-a', packName: 'Pack A' });
    await rpi.savePack([
      {
        id: 'up-v3-knight-feat',
        name: 'Shield Ally',
        type: 'Feat',
        blueprint: 'feat',
        source: 'Complete Warrior',
        text: 'Grants +2 shield AC to adjacent ally.',
        effects: [{ type: 'stat', targets: ['ac.shield'], mode: 'flat', value: 2, btype: 'Shield', recipient: 'allies' }]
      }
    ], { packId: 'cw-b', packName: 'Pack B' });

    const countsBefore = comp.getBookCounts();
    const compactSnap = comp.compactSnapshotLoadedEntry('up-v3-knight-feat');
    check('virtual.compactSnapshot', Boolean(compactSnap && compactSnap._snapshot?.chunk === 'upack:cw-b'));

    const fetched = await comp.fetchEntry('up-v3-knight-feat');
    check('virtual.fetchEntry', Boolean(fetched && fetched.id === 'up-v3-knight-feat'));

    const fakeChar = { name: 'Boot Test', classes: 'Fighter 1', level: 1, feats: ['Shield Ally'], customDb: [] };
    const bootAdded = comp.syncCharacterBootSnapshots(fakeChar);
    check('virtual.syncCharacterBootSnapshots', bootAdded.includes('up-v3-knight-feat') && fakeChar.customDb.some(e => e.id === 'up-v3-knight-feat'));

    const fakeChar2 = { name: 'Rec Boot', classes: 'Fighter 1', level: 1, feats: ['Shield Ally'], customDb: [] };
    const recBoot = await comp.reconcileCharacterBootData(fakeChar2);
    check('virtual.reconcileCharacterBootData', recBoot.added.includes('up-v3-knight-feat'));

    // Verify applySnapshotUpdate refreshes virtual entry
    const snapDb = [comp.snapshotLoadedEntry('up-v3-knight-feat')];
    snapDb[0]._snapshot.srcHash = 'stalehash';
    const updatedSnap = comp.applySnapshotUpdate(snapDb, 'up-v3-knight-feat');
    check('virtual.applySnapshotUpdate', updatedSnap === true && snapDb[0]._snapshot.srcHash !== 'stalehash');

    // Duplicate ID across two packs must NOT double-count CW bookCount
    await rpi.deletePack('cw-b');
    const countsAfter = comp.getBookCounts();
    check('virtual.bookCountsNoDupAcrossPacks', Number(countsBefore.CW || 0) === Number(countsAfter.CW || 0));
    await rpi.deletePack(p1.id);
  }

  // 7. End-to-End External dnd35-v3-pack Envelope Import & BookCount Mount/Unmount (+ local private pack when present)
  {
    const ctx = makeSandbox();
    const rpi = ctx.RulePackImporter;
    const comp = ctx.SrdCompendium;
    rpi.resetMemoryStoreForTests();

    const syntheticEnvelope = JSON.stringify({
      format: 'dnd35-v3-pack',
      schemaVersion: 3,
      pack: { id: 'e2e-splat-envelope', name: 'E2E Splat Envelope', ruleset: 'dnd35', license: 'Private', version: 1 },
      entries: [
        { schemaVersion: 3, id: 'e2e-mic-belt', blueprint: 'wondrous', name: 'E2E Healing Belt', type: 'MagicItem', source: 'Magic Item Compendium p.110', cost: 750, effects: [] },
        { schemaVersion: 3, id: 'e2e-dmg2-item', blueprint: 'item_mod', name: 'E2E Feycraft', type: 'Enhancement', source: "Dungeon Master's Guide II p.275", cost: 500, effects: [] },
        { schemaVersion: 3, id: 'e2e-spc-spell', blueprint: 'spell', name: 'E2E Benign Transposition', type: 'Spell', source: 'Spell Compendium p.27', effects: [] },
        { schemaVersion: 3, id: 'e2e-tob-maneuver', blueprint: 'spell', name: 'E2E Iron Heart Surge', type: 'Maneuver', source: 'ToB p.68', effects: [] }
      ]
    });
    const parsedEnv = rpi.parseJsonPackText(syntheticEnvelope);
    const savedEnv = await rpi.savePack(parsedEnv);
    const bcMounted = comp.getBookCounts();
    check('e2e.envelopeMountBookCounts',
      parsedEnv.ok && savedEnv.entryCount === 4
      && comp.getById('e2e-mic-belt')?.name === 'E2E Healing Belt'
      && Number(bcMounted.MIC || 0) >= 1
      && Number(bcMounted.DMG2 || 0) >= 1
      && Number(bcMounted.SpC || 0) >= 1
      && Number(bcMounted.ToB || 0) >= 1);

    await rpi.deletePack(savedEnv.id);
    const bcUnmounted = comp.getBookCounts();
    check('e2e.envelopeUnmountCleanup',
      !comp.getById('e2e-mic-belt')
      && Number(bcUnmounted.MIC || 0) === 0
      && Number(bcUnmounted.DMG2 || 0) === 0
      && Number(bcUnmounted.SpC || 0) === 0
      && Number(bcUnmounted.ToB || 0) === 0);

    // Local developer verification only: when external private pack exists outside git, verify 5,669-entry mount & bookCounts
    const externalPrivatePack = 'C:\\Users\\tarum\\.gemini\\antigravity\\brain\\b7f9b107-3eaf-41df-b9e7-da1e6deeb30a\\private_packs\\dnd35_splatbooks_private.v3pack.json';
    if (fs.existsSync(externalPrivatePack)) {
      const privRaw = fs.readFileSync(externalPrivatePack, 'utf8');
      const privParsed = rpi.parseJsonPackText(privRaw);
      const privSaved = await rpi.savePack(privParsed);
      const privCounts = comp.getBookCounts();
      check('e2e.localPrivatePackMount',
        privParsed.ok && privSaved.entryCount === 5669 && privParsed.stats.errors === 0
        && Number(privCounts.MIC || 0) > 900 && Number(privCounts.SpC || 0) > 1000
        && Number(privCounts.ToB || 0) > 200 && Number(privCounts.DMG2 || 0) >= 50);
      await rpi.deletePack(privSaved.id);
    }
  }

  // 8. Authorized Cloud Sync, Hash-Skip, Campaign Isolation & Non-Owner Export Lock
  {
    const ctx = makeSandbox();
    const rpi = ctx.RulePackImporter;
    const comp = ctx.SrdCompendium;
    rpi.resetMemoryStoreForTests();

    const ownerUid = 'user-owner-111';
    const playerUid = 'user-player-222';
    let downloadCalls = 0;
    let remoteRows = [];
    const blobs = new Map();

    const mockOwnerAuth = {
      isLocalMode: () => false,
      checkCloudPackUploadAllowed: async () => ({ allowed: true, maxBytes: 52428800, missingTable: false }),
      uploadCloudRulePack: async (env, opts = {}) => {
        const storagePath = `${ownerUid}/${env.pack.id}.json.gz`;
        blobs.set(storagePath, JSON.stringify(env));
        const row = {
          id: `row-${env.pack.id}`,
          ownerUserId: ownerUid,
          packId: env.pack.id,
          name: env.pack.name,
          version: env.pack.version || 1,
          ruleset: env.pack.ruleset || 'dnd35',
          license: env.pack.license || 'Private',
          entryCount: env.entries.length,
          bookCounts: env.pack.bookCounts || {},
          contentHash: env.pack.contentHash || 'hash-v1',
          storagePath,
          byteSize: 512,
          shareMode: opts.shareMode || 'private',
          sharedCampaignIds: opts.sharedCampaignIds || [],
          updatedAt: new Date().toISOString(),
          isOwner: true
        };
        remoteRows = [row];
        return row;
      },
      updateCloudRulePackSharing: async (packId, { shareMode, sharedCampaignIds }) => {
        const target = remoteRows.find(r => r.packId === packId);
        if (target) {
          target.shareMode = shareMode;
          target.sharedCampaignIds = sharedCampaignIds.slice();
        }
        return { packId, shareMode, sharedCampaignIds: sharedCampaignIds.slice(), updatedAt: new Date().toISOString() };
      },
      fetchCloudRulePacks: async () => ({ packs: remoteRows.map(r => Object.assign({}, r, { isOwner: true })), userId: ownerUid, missingTable: false }),
      downloadCloudRulePackBlob: async (storagePath) => {
        downloadCalls++;
        return JSON.parse(blobs.get(storagePath));
      },
      deleteCloudRulePack: async (packId) => {
        remoteRows = remoteRows.filter(r => r.packId !== packId);
        return true;
      }
    };

    const ownerSaved = await rpi.importParsedPack({
      format: 'dnd35-v3-pack',
      schemaVersion: 3,
      pack: { id: 'owner-cloud-pack', name: 'Owner Cloud Pack', ruleset: 'dnd35', license: 'Private' },
      entries: [
        { schemaVersion: 3, id: 'ocp-feat-1', blueprint: 'feat', name: 'Cloud Cleave', type: 'Feat', source: 'SpC', effects: [] }
      ]
    });
    const uploaded = await rpi.uploadPackToCloud(ownerSaved.id, { auth: mockOwnerAuth });
    check('cloud.ownerUploadSucceeded', uploaded.cloudSynced === true && uploaded.shareMode === 'private' && uploaded.byteSize === 512);

    const sharedUpdated = await rpi.updatePackCloudSharing(ownerSaved.id, { shareMode: 'campaigns', sharedCampaignIds: ['camp-A'] }, { auth: mockOwnerAuth });
    check('cloud.ownerUpdateSharing', sharedUpdated.shareMode === 'campaigns' && sharedUpdated.sharedCampaignIds[0] === 'camp-A');

    // Unauthorized user rejected cleanly on upload while local savePack keeps working
    const unauthCtx = makeSandbox();
    const unauthRpi = unauthCtx.RulePackImporter;
    unauthRpi.resetMemoryStoreForTests();
    const unauthSaved = await unauthRpi.importParsedPack({
      format: 'dnd35-v3-pack',
      schemaVersion: 3,
      pack: { id: 'local-only-pack', name: 'Local Only Pack' },
      entries: [{ schemaVersion: 3, id: 'lop-1', blueprint: 'feat', name: 'Local Edge', type: 'Feat', effects: [] }]
    });
    const mockBlockedAuth = {
      isLocalMode: () => false,
      uploadCloudRulePack: async () => { throw new Error('Cloud pack upload is restricted to allowlisted accounts; your pack remains stored locally.'); }
    };
    let unauthRejected = false;
    try {
      await unauthRpi.uploadPackToCloud(unauthSaved.id, { auth: mockBlockedAuth });
    } catch (e) {
      unauthRejected = /allowlisted/i.test(e.message || '');
    }
    check('cloud.unauthorizedRejectedCleanly', unauthRejected && unauthCtx.SrdCompendium.getById('lop-1')?.name === 'Local Edge');

    // Player in camp-A receives shared pack, downloads once, skips on matching hash, re-downloads on hash change, isolates across campaigns, and locks export
    const playerCtx = makeSandbox();
    const pRpi = playerCtx.RulePackImporter;
    const pComp = playerCtx.SrdCompendium;
    pRpi.resetMemoryStoreForTests();
    downloadCalls = 0;

    const mockPlayerAuth = {
      isLocalMode: () => false,
      checkCloudPackUploadAllowed: async () => ({ allowed: false, maxBytes: 0, missingTable: false }),
      fetchCloudRulePacks: async () => ({
        packs: remoteRows.map(r => Object.assign({}, r, { isOwner: false })),
        userId: playerUid,
        missingTable: false
      }),
      downloadCloudRulePackBlob: async (storagePath) => {
        downloadCalls++;
        return JSON.parse(blobs.get(storagePath));
      }
    };

    // Sync while player is on camp-A -> downloads once and mounts
    const s1 = await pRpi.syncCloudPacks({ auth: mockPlayerAuth, activeCampaignId: 'camp-A' });
    check('cloud.playerCampAMounted',
      s1.synced === true && s1.downloaded === 1 && downloadCalls === 1
      && pComp.getById('ocp-feat-1')?.name === 'Cloud Cleave');

    // Second sync with same contentHash -> 0 redundant downloads
    const s2 = await pRpi.syncCloudPacks({ auth: mockPlayerAuth, activeCampaignId: 'camp-A' });
    check('cloud.playerHashSkipZeroDownload', s2.synced === true && s2.downloaded === 0 && downloadCalls === 1);

    // Switch to camp-B -> shared pack from camp-A immediately unmounts
    await pRpi.setActiveCampaignContext('camp-B');
    check('cloud.playerCampBIsolated', !pComp.getById('ocp-feat-1'));

    // Switch to null (campaignless) -> still unmounted
    await pRpi.setActiveCampaignContext(null);
    check('cloud.playerNoCampIsolated', !pComp.getById('ocp-feat-1'));

    // Switch back to camp-A -> mounts again from local cache with 0 downloads
    await pRpi.setActiveCampaignContext('camp-A');
    check('cloud.playerCampARemountedFromCache', pComp.getById('ocp-feat-1')?.name === 'Cloud Cleave' && downloadCalls === 1);

    // Non-owner cannot export or delete shared pack
    const listedPlayer = await pRpi.listPacks();
    const sharedRec = listedPlayer.find(p => p.isOwner === false);
    const sharedExport = sharedRec ? await pRpi.exportPackJson(sharedRec.id) : 'FAIL';
    const sharedDeleted = sharedRec ? await pRpi.deletePack(sharedRec.id) : true;
    check('cloud.nonOwnerExportAndDeleteLocked', Boolean(sharedRec) && sharedExport === null && sharedDeleted === false);

    // Hash change on owner side -> player re-downloads once
    remoteRows[0].contentHash = 'hash-v2';
    const updatedEnv = JSON.parse(blobs.get(remoteRows[0].storagePath));
    updatedEnv.entries[0].name = 'Cloud Cleave II';
    blobs.set(remoteRows[0].storagePath, JSON.stringify(updatedEnv));
    const s3 = await pRpi.syncCloudPacks({ auth: mockPlayerAuth, activeCampaignId: 'camp-A' });
    check('cloud.playerHashChangeRedownloads',
      s3.synced === true && s3.downloaded === 1 && downloadCalls === 2
      && pComp.getById('ocp-feat-1')?.name === 'Cloud Cleave II');

    // Owner revokes sharing -> player sync prunes local shared copy & unmounts
    remoteRows = [];
    const s4 = await pRpi.syncCloudPacks({ auth: mockPlayerAuth, activeCampaignId: 'camp-A' });
    const afterPrune = await pRpi.listPacks();
    check('cloud.revocationPrunedAndUnmounted',
      s4.synced === true && s4.pruned === 1 && !pComp.getById('ocp-feat-1') && afterPrune.length === 0);

    // Also confirm test sandbox #7 cleanup stays intact
    check('cloud.ownerPackStillCleanInOwnerCtx', comp.getById('ocp-feat-1')?.name === 'Cloud Cleave');
  }

  // 9. Carbon Hardening Suite: Offline Safety, Mutex, Cross-Account Isolation, Local Dirty, Non-Owner Locks & Multi-Camp Revoke
  {
    const ctx = makeSandbox();
    const rpi = ctx.RulePackImporter;
    const comp = ctx.SrdCompendium;
    rpi.resetMemoryStoreForTests();

    const uidA = '11111111-1111-4111-8111-111111111111';
    const uidB = '22222222-2222-4222-8222-222222222222';
    let slowDownloads = 0;

    // Seed pure local pack + User A cloud pack + User A shared pack from User B
    await rpi.importParsedPack({
      format: 'dnd35-v3-pack',
      schemaVersion: 3,
      pack: { id: 'pure-local', name: 'Pure Local Pack' },
      entries: [{ schemaVersion: 3, id: 'pl-1', blueprint: 'feat', name: 'Local Toughness', type: 'Feat', effects: [] }]
    });

    const userABlob = JSON.stringify({
      format: 'dnd35-v3-pack',
      schemaVersion: 3,
      pack: { id: 'user-a-priv', name: 'User A Private', contentHash: 'hashA1' },
      entries: [{ schemaVersion: 3, id: 'uap-1', blueprint: 'feat', name: 'User A Secret Feat', type: 'Feat', effects: [] }]
    });
    const sharedFromBBlob = JSON.stringify({
      format: 'dnd35-v3-pack',
      schemaVersion: 3,
      pack: { id: 'b-shared', name: 'B Shared Pack', contentHash: 'hashB1' },
      entries: [{ schemaVersion: 3, id: 'bsp-1', blueprint: 'feat', name: 'B Shared Feat', type: 'Feat', effects: [] }]
    });

    const authUserA = {
      isLocalMode: () => false,
      checkCloudPackUploadAllowed: async () => ({ allowed: true, maxBytes: 52428800, missingTable: false }),
      fetchCloudRulePacks: async () => ({
        ok: true,
        userId: uidA,
        missingTable: false,
        error: null,
        packs: [
          {
            ownerUserId: uidA, packId: 'user-a-priv', name: 'User A Private', version: 1,
            rules: 'dnd35', license: 'Private', entryCount: 1, bookCounts: {}, contentHash: 'hashA1',
            storagePath: `${uidA}/user-a-priv.json.gz`, byteSize: 200,
            shareMode: 'private', sharedCampaignIds: [], isOwner: true
          },
          {
            ownerUserId: uidB, packId: 'b-shared', name: 'B Shared Pack', version: 1,
            ruleset: 'dnd35', license: 'Private', entryCount: 1, bookCounts: {}, contentHash: 'hashB1',
            storagePath: `${uidB}/b-shared.json.gz`, byteSize: 200,
            shareMode: 'campaigns', sharedCampaignIds: ['camp-A', 'camp-B'], isOwner: false
          }
        ]
      }),
      downloadCloudRulePackBlob: async (sp) => {
        slowDownloads++;
        await new Promise((r) => setTimeout(r, 15));
        return JSON.parse(sp.includes(uidA) ? userABlob : sharedFromBBlob);
      }
    };

    // (a) Concurrent syncCloudPacks() single-flight mutex & syncing flag lifecycle
    const pSync1 = rpi.syncCloudPacks({ auth: authUserA, activeCampaignId: 'camp-A' });
    const midStatus = rpi.getCloudStatus();
    const pSync2 = rpi.syncCloudPacks({ auth: authUserA, activeCampaignId: 'camp-A' });
    const [rSync1, rSync2] = await Promise.all([pSync1, pSync2]);
    const endStatus = rpi.getCloudStatus();
    check('carbon.mutexSingleFlight',
      midStatus.syncing === true
      && endStatus.syncing === false
      && rSync1.synced === true && rSync2.synced === true
      && slowDownloads === 2
      && comp.getById('uap-1')?.name === 'User A Secret Feat'
      && comp.getById('bsp-1')?.name === 'B Shared Feat');

    // (b) Multi-campaign partial revocation (['camp-A','camp-B'] -> ['camp-B'])
    const authUserAPartial = {
      ...authUserA,
      fetchCloudRulePacks: async () => ({
        ok: true,
        userId: uidA,
        missingTable: false,
        error: null,
        packs: [
          {
            ownerUserId: uidA, packId: 'user-a-priv', name: 'User A Private', version: 1,
            ruleset: 'dnd35', license: 'Private', entryCount: 1, bookCounts: {}, contentHash: 'hashA1',
            storagePath: `${uidA}/user-a-priv.json.gz`, byteSize: 200,
            shareMode: 'private', sharedCampaignIds: [], isOwner: true
          },
          {
            ownerUserId: uidB, packId: 'b-shared', name: 'B Shared Pack', version: 1,
            ruleset: 'dnd35', license: 'Private', entryCount: 1, bookCounts: {}, contentHash: 'hashB1',
            storagePath: `${uidB}/b-shared.json.gz`, byteSize: 200,
            shareMode: 'campaigns', sharedCampaignIds: ['camp-B'], isOwner: false
          }
        ]
      })
    };
    const rPartial = await rpi.syncCloudPacks({ auth: authUserAPartial, activeCampaignId: 'camp-A' });
    check('carbon.partialRevokeCampAUnmounted', rPartial.synced === true && rPartial.downloaded === 0 && slowDownloads === 2 && !comp.getById('bsp-1'));
    await rpi.setActiveCampaignContext('camp-B');
    check('carbon.partialRevokeCampBStillMounted', comp.getById('bsp-1')?.name === 'B Shared Feat');

    // (c) Non-owner locks across all mutating APIs
    const sharedPackRec = (await rpi.listPacks()).find(p => p.isOwner === false);
    const nonOwnerChecks = [];
    for (const fn of [
      () => rpi.savePack({ format: 'dnd35-v3-pack', schemaVersion: 3, pack: { id: sharedPackRec.id, name: 'Hijack' }, entries: [{ schemaVersion: 3, id: 'x-1', blueprint: 'feat', name: 'X', type: 'Feat', effects: [] }] }),
      () => rpi.uploadPackToCloud(sharedPackRec.id, { auth: authUserA }),
      () => rpi.updatePackCloudSharing(sharedPackRec.id, { shareMode: 'private', sharedCampaignIds: [] }, { auth: authUserA }),
      () => rpi.removePackFromCloud(sharedPackRec.id, { auth: authUserA }),
      () => rpi.refreshPackFromUrl(sharedPackRec.id)
    ]) {
      let threw = false;
      try { await fn(); } catch (_) { threw = true; }
      nonOwnerChecks.push(threw);
    }
    const dlBlocked = await rpi.downloadPackJson(sharedPackRec.id);
    check('carbon.nonOwnerAllMutationsBlocked', nonOwnerChecks.every(Boolean) && dlBlocked === false);

    // (d) Offline / transient error / userId:null preserves cached packs (0 wipe!)
    const authOfflineErr = {
      isLocalMode: () => false,
      checkCloudPackUploadAllowed: async () => ({ allowed: false, maxBytes: 0, missingTable: false }),
      fetchCloudRulePacks: async () => ({ ok: false, packs: [], userId: null, missingTable: false, error: 'Network timeout' })
    };
    const rOffline = await rpi.syncCloudPacks({ auth: authOfflineErr, activeCampaignId: 'camp-B' });
    check('carbon.offlinePreservesCachedPacks',
      rOffline.synced === false
      && comp.getById('uap-1')?.name === 'User A Secret Feat'
      && comp.getById('bsp-1')?.name === 'B Shared Feat'
      && comp.getById('pl-1')?.name === 'Local Toughness');

    // (e) Local edit on cloudSynced pack sets cloudDirty and is NOT clobbered by stale cloud blob
    await rpi.importParsedPack({
      format: 'dnd35-v3-pack',
      schemaVersion: 3,
      pack: { id: 'user-a-priv', name: 'User A Private' },
      entries: [{ schemaVersion: 3, id: 'uap-1', blueprint: 'feat', name: 'User A Edited Locally', type: 'Feat', effects: [] }]
    });
    const dirtyItem = (await rpi.listPacks()).find(p => p.id === 'user-a-priv');
    const rAfterDirtySync = await rpi.syncCloudPacks({ auth: authUserAPartial, activeCampaignId: 'camp-B' });
    check('carbon.localDirtyNotClobbered',
      Boolean(dirtyItem && dirtyItem.cloudDirty)
      && rAfterDirtySync.synced === true && rAfterDirtySync.downloaded === 0
      && comp.getById('uap-1')?.name === 'User A Edited Locally');

    // (f) Cross-account switch (User A -> User B): deletes User A's cached cloud pack instead of hijacking
    const authUserB = {
      isLocalMode: () => false,
      checkCloudPackUploadAllowed: async () => ({ allowed: false, maxBytes: 0, missingTable: false }),
      fetchCloudRulePacks: async () => ({ ok: true, packs: [], userId: uidB, missingTable: false, error: null })
    };
    const rSwitchB = await rpi.syncCloudPacks({ auth: authUserB, activeCampaignId: 'camp-B' });
    const listAfterSwitchB = await rpi.listPacks();
    check('carbon.crossAccountSwitchWipesForeignCloudPacks',
      rSwitchB.synced === true && rSwitchB.pruned >= 2
      && !listAfterSwitchB.some(p => p.id === 'user-a-priv')
      && !comp.getById('uap-1')
      && comp.getById('pl-1')?.name === 'Local Toughness');

    // (g) clearCloudCachesOnSignOut wipes shared/cloudSynced packs while keeping pure local packs
    await rpi.syncCloudPacks({ auth: authUserA, activeCampaignId: 'camp-A' });
    const cleared = await rpi.clearCloudCachesOnSignOut();
    const listAfterSignOut = await rpi.listPacks();
    check('carbon.signOutWipesCloudKeepsLocal',
      cleared.removed >= 2
      && listAfterSignOut.length === 1 && listAfterSignOut[0].id === 'pure-local'
      && !comp.getById('uap-1') && !comp.getById('bsp-1')
      && comp.getById('pl-1')?.name === 'Local Toughness');
  }

  // 10. Real supabase_auth.js helper validation (traversal guard, gzip round-trip, fetchAllMyCampaigns, atomic rollback)
  {
    const memStore = new Map();
    const authCtx = {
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
      Promise,
      Error,
      URL,
      Blob,
      Response,
      TextEncoder,
      TextDecoder,
      Uint8Array,
      CompressionStream: typeof CompressionStream === 'function' ? CompressionStream : undefined,
      DecompressionStream: typeof DecompressionStream === 'function' ? DecompressionStream : undefined,
      localStorage: {
        getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
        setItem: (k, v) => memStore.set(k, String(v)),
        removeItem: (k) => memStore.delete(k)
      },
      sessionStorage: {
        getItem: () => null,
        setItem: () => {},
        removeItem: () => {}
      },
      location: { protocol: 'https:', href: 'https://example.com/' },
      document: {
        addEventListener: () => {},
        getElementById: () => null
      },
      setTimeout,
      clearTimeout
    };
    authCtx.window = authCtx;
    authCtx.globalThis = authCtx;
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'supabase_auth.js'), 'utf8'), authCtx);
    const SA = authCtx.SupabaseAuth;

    const uid = '11111111-1111-4111-8111-111111111111';
    check('auth.storagePathValidation',
      SA._isValidCloudPackStoragePath(`${uid}/my-pack-1.json.gz`) === true
      && SA._isValidCloudPackStoragePath(`${uid}/../../other-bucket/obj.json.gz`) === false
      && SA._isValidCloudPackStoragePath(`${uid}/sub/pack.json.gz`) === false
      && SA._isValidCloudPackStoragePath('not-a-uuid/pack.json.gz') === false);

    // Gzip + gunzip round-trip
    const payload = JSON.stringify({ hello: 'V3-Pack', entries: [1, 2, 3] });
    const gz = await SA._gzipTextToBlob(payload);
    const outText = await SA._gunzipBlobToText(gz.blob);
    check('auth.gzipRoundTrip', outText === payload);

    // Traversal rejection in downloadCloudRulePackBlob + two-step fetchAllMyCampaigns + rollback on DB error
    let removedPaths = [];
    const fakeClient = {
      from: (table) => {
        if (table === 'campaigns') {
          return {
            select: () => ({
              eq: async () => ({ data: [{ id: 'c1', name: 'Alpha DM' }], error: null }),
              in: async () => ({ data: [{ id: 'c2', name: 'Beta Member' }], error: null })
            })
          };
        }
        if (table === 'campaign_members') {
          return {
            select: () => ({
              eq: async () => ({ data: [{ campaign_id: 'c1' }, { campaign_id: 'c2' }], error: null })
            })
          };
        }
        if (table === 'cloud_pack_allowlist') {
          return {
            select: () => ({
              eq: () => ({ maybeSingle: async () => ({ data: { user_id: uid, max_bytes: 52428800 }, error: null }) })
            })
          };
        }
        if (table === 'user_rule_packs') {
          return {
            select: () => ({
              eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) })
            }),
            upsert: () => ({
              select: () => ({ single: async () => ({ data: null, error: new Error('Simulated DB error') }) })
            })
          };
        }
        return {};
      },
      storage: {
        from: () => ({
          upload: async () => ({ error: null }),
          remove: async (paths) => { removedPaths = paths; return { error: null }; },
          download: async () => ({ data: gz.blob, error: null })
        })
      }
    };
    SA.getClient = () => fakeClient;
    SA.getUser = async () => ({ id: uid });
    SA.isLocalMode = () => false;

    let traversalBlocked = false;
    try {
      await SA.downloadCloudRulePackBlob(`${uid}/../victim/secret.json.gz`);
    } catch (_) {
      traversalBlocked = true;
    }
    const validDl = await SA.downloadCloudRulePackBlob(`${uid}/valid-pack.json.gz`);
    const myCamps = await SA.fetchAllMyCampaigns();
    let rollbackRan = false;
    try {
      await SA.uploadCloudRulePack({ pack: { id: 'bad-upload', name: 'Bad' }, entries: [] });
    } catch (_) {
      rollbackRan = removedPaths.includes(`${uid}/bad-upload.json.gz`);
    }
    check('auth.traversalDownloadRollbackAndCampaigns',
      traversalBlocked
      && validDl && validDl.hello === 'V3-Pack'
      && myCamps.length === 2 && myCamps[0].role === 'dm' && myCamps[1].role === 'player'
      && rollbackRan);
  }

  // PF1 <-> D&D 3.5e cross-ruleset pack isolation
  {
    const ctx = makeSandbox();
    const rpi = ctx.RulePackImporter;
    const pf1Pack = {
      schemaVersion: 3,
      format: 'v3-rule-pack',
      pack: { id: 'pf1-private-test', name: 'PF1 Private Test', version: 1, ruleset: 'pf1', license: 'Private' },
      entries: [
        {
          schemaVersion: 3, id: 'tr-test-pf1', blueprint: 'feat', name: 'Test Trait', type: 'Trait', category: 'Combat',
          ruleset: 'pf1', effects: [{ id: 'tr-test-pf1-ef', type: 'stat', targets: ['initiative'], mode: 'flat', value: 2, btype: 'Trait' }]
        }
      ]
    };
    const dndPack = {
      schemaVersion: 3,
      format: 'v3-rule-pack',
      pack: { id: 'dnd35-test-iso', name: '3.5e Test Iso', version: 1, ruleset: 'dnd35', license: 'Private' },
      entries: [
        {
          schemaVersion: 3, id: 'feat-test-35', blueprint: 'feat', name: 'Test 35 Feat', type: 'Feat', category: 'General',
          ruleset: 'dnd35', effects: [{ id: 'feat-test-35-ef', type: 'stat', targets: ['initiative'], mode: 'flat', value: 2, btype: 'Untyped' }]
        }
      ]
    };
    const pf1OnPf1 = rpi.normalizePackPayload(pf1Pack, { expectedRuleset: 'pf1', allowInactive: true });
    let pf1OnDndBlocked = false;
    try {
      const res = rpi.normalizePackPayload(pf1Pack, { expectedRuleset: 'dnd35', allowInactive: true });
      pf1OnDndBlocked = Boolean(res && res.ok === false && /mismatch|incompatible|ruleset/i.test(JSON.stringify(res)));
    } catch (e) { pf1OnDndBlocked = /mismatch|incompatible|ruleset/i.test(String(e && e.message || '')); }
    let dndOnPf1Blocked = false;
    try {
      const res = rpi.normalizePackPayload(dndPack, { expectedRuleset: 'pf1', allowInactive: true });
      dndOnPf1Blocked = Boolean(res && res.ok === false && /mismatch|incompatible|ruleset/i.test(JSON.stringify(res)));
    } catch (e) { dndOnPf1Blocked = /mismatch|incompatible|ruleset/i.test(String(e && e.message || '')); }
    check('iso.pf1PackAcceptedOnPf1', Boolean(pf1OnPf1 && pf1OnPf1.ok !== false && pf1OnPf1.pack && pf1OnPf1.pack.ruleset === 'pf1'));
    check('iso.pf1PackRejectedOnDnd35', pf1OnDndBlocked);
    check('iso.dnd35PackRejectedOnPf1', dndOnPf1Blocked);
  }

  // 11. autoUploadPackIfAllowed (allowlisted auto-upload, non-allowlisted skip, upload error preservation)
  {
    const ctx = makeSandbox();
    const rpi = ctx.RulePackImporter;
    rpi.resetMemoryStoreForTests();
    const autoSaved = await rpi.importParsedPack({
      schemaVersion: 3,
      format: 'v3-rule-pack',
      pack: { id: 'auto-cloud-test', name: 'Auto Cloud Test', ruleset: 'dnd35', license: 'Private' },
      entries: [{ schemaVersion: 3, id: 'feat-auto-1', blueprint: 'feat', type: 'Feat', name: 'Auto Test Feat', effects: [] }]
    });
    const allowAuth = {
      isLocalMode: () => false,
      checkCloudPackUploadAllowed: async () => ({ allowed: true, maxBytes: 52428800, missingTable: false }),
      uploadCloudRulePack: async (env, opts) => ({
        packId: env.pack.id, ownerUserId: 'uid-auto', storagePath: `uid-auto/${env.pack.id}.json.gz`,
        byteSize: 1024, shareMode: opts.shareMode || 'private', sharedCampaignIds: [], updatedAt: new Date().toISOString()
      })
    };
    const autoResOk = await rpi.autoUploadPackIfAllowed(autoSaved.id, { auth: allowAuth });
    check('cloud.autoUploadAllowlisted',
      autoResOk.attempted === true && autoResOk.uploaded === true
      && autoResOk.record && autoResOk.record.cloudSynced === true && autoResOk.record.shareMode === 'private');

    rpi.resetMemoryStoreForTests();
    const localOnlySaved = await rpi.importParsedPack({
      schemaVersion: 3,
      format: 'v3-rule-pack',
      pack: { id: 'auto-deny-test', name: 'Auto Deny Test', ruleset: 'dnd35', license: 'Private' },
      entries: [{ schemaVersion: 3, id: 'feat-auto-2', blueprint: 'feat', type: 'Feat', name: 'Auto Deny Feat', effects: [] }]
    });
    const denyAuth = {
      isLocalMode: () => false,
      checkCloudPackUploadAllowed: async () => ({ allowed: false, maxBytes: 0, missingTable: false }),
      uploadCloudRulePack: async () => { throw new Error('must not be called'); }
    };
    const autoResDeny = await rpi.autoUploadPackIfAllowed(localOnlySaved.id, { auth: denyAuth });
    check('cloud.autoUploadNonAllowlistedSkipped',
      autoResDeny.attempted === false && autoResDeny.uploaded === false && autoResDeny.reason === 'not_allowed');

    rpi.resetMemoryStoreForTests();
    const errSaved = await rpi.importParsedPack({
      schemaVersion: 3,
      format: 'v3-rule-pack',
      pack: { id: 'auto-err-test', name: 'Auto Err Test', ruleset: 'dnd35', license: 'Private' },
      entries: [{ schemaVersion: 3, id: 'feat-auto-3', blueprint: 'feat', type: 'Feat', name: 'Auto Err Feat', effects: [] }]
    });
    const errAuth = {
      isLocalMode: () => false,
      checkCloudPackUploadAllowed: async () => ({ allowed: true, maxBytes: 52428800, missingTable: false }),
      uploadCloudRulePack: async () => { throw new Error('Network quota failure'); }
    };
    const autoResErr = await rpi.autoUploadPackIfAllowed(errSaved.id, { auth: errAuth });
    const stillLocal = await rpi.getPack(errSaved.id);
    check('cloud.autoUploadErrorKeepsLocal',
      autoResErr.attempted === true && autoResErr.uploaded === false
      && /Network quota failure/.test(String(autoResErr.error || ''))
      && Boolean(stillLocal && stillLocal.entries && stillLocal.entries.length === 1));
  }

  return { passed };
}

if (require.main === module) {
  runRulePackImporterTests()
    .then((res) => {
      console.log(`✅ test_rule_pack_importer.js: ${res.passed}/${res.passed} checks PASSED`);
    })
    .catch((err) => {
      console.error('❌ test_rule_pack_importer.js FAILED:', err);
      process.exit(1);
    });
}

module.exports = { runRulePackImporterTests };
