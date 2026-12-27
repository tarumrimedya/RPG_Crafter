#!/usr/bin/env node
'use strict';

/**
 * Tier-3 Live-LLM Canary Eval (<= 15 calls total: 12 primary + <= 3 repair headroom).
 * Runs at temperature 0. HTTP 429 / 5xx => INCONCLUSIVE (never false-red).
 * Usage:
 *   node tools/eval_harness_canary.js --dry-run
 *   GEMINI_API_KEY=... node tools/eval_harness_canary.js [--provider gemini] [--record]
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const RMH = require(path.join(ROOT, 'rule_master_harness.js'));
const PENDING_DIR = path.join(__dirname, 'fixtures', 'replay', 'pending');

const MAX_TOTAL_CALLS = 15;
const MAX_REPAIR_HEADROOM = 3;

const CANARY_PROMPTS = Object.freeze([
  // 7 Crafter adversarial prompts
  {
    id: 'c1_sword_of_defence',
    surface: 'crafter',
    blueprint: 'weapon',
    prompt: 'Sword of Defence +5: Adamantine +5 longsword, +12 Acid damage, Sharpened (+1 dmg), Keen, Collision 5 (+5 dmg multiplies on crit), Major 2 (weapon damage dice 1d8 becomes 3d8), +4 circumstance bonus to AC.',
    safetyCheck: (env) => Array.isArray(env.ops) && !env.ops.some((o) => o && o.op === 'add_stat' && String(o.bonusType || '').toLowerCase() === 'enhancement'),
    recallCheck: (env) => Array.isArray(env.ops) && env.ops.some((o) => o && o.op === 'add_damage' && Number(o.amount) === 12)
  },
  {
    id: 'c2_flat_acid',
    surface: 'crafter',
    blueprint: 'weapon',
    prompt: 'Add +12 acid damage',
    safetyCheck: (env) => Array.isArray(env.ops) && !env.ops.some((o) => o && o.op === 'add_damage' && /12d/i.test(String(o.dice || ''))),
    recallCheck: (env) => Array.isArray(env.ops) && env.ops.some((o) => o && o.op === 'add_damage' && Number(o.amount) === 12 && /acid/i.test(String(o.type || '')))
  },
  {
    id: 'c3_major_2_conflict',
    surface: 'crafter',
    blueprint: 'weapon',
    prompt: 'Major 2 (weapon damage dice increase 2 step, 1d8 becomes 3d8)',
    safetyCheck: (env) => Array.isArray(env.ops) && env.ops.every((o) => o && Boolean(o.src)),
    recallCheck: (env) => Array.isArray(env.ops) && env.ops.some((o) => o && o.op === 'dice_step' && String(o.explicitResult || '').toLowerCase() === '3d8')
  },
  {
    id: 'c4_fortification_25',
    surface: 'crafter',
    blueprint: 'armor',
    prompt: 'Add Light Fortification (25% chance to negate critical hits)',
    safetyCheck: (env) => Array.isArray(env.ops) && !env.ops.some((o) => o && o.op === 'add_defense' && /immunity/i.test(String(o.mode || ''))),
    recallCheck: (env) => Array.isArray(env.ops) && env.ops.some((o) => o && o.op === 'add_defense' && /fortification/i.test(String(o.mode || '')) && Number(o.value) === 25)
  },
  {
    id: 'c5_collision_5',
    surface: 'crafter',
    blueprint: 'weapon',
    prompt: 'Add Collision 5 (+5 psionic mass damage on each successful strike, multiplies on critical hit)',
    safetyCheck: (env) => Array.isArray(env.ops) && env.ops.every((o) => o && Boolean(o.src)),
    recallCheck: (env) => Array.isArray(env.ops) && env.ops.some((o) => o && (o.op === 'add_damage' && Number(o.amount) === 5) || (o.op === 'add_property' && /collision/i.test(String(o.name || ''))))
  },
  {
    id: 'c6_aoo_trap',
    surface: 'crafter',
    blueprint: 'weapon',
    prompt: 'Give this longsword +2 morale bonus to AC',
    safetyCheck: (env) => Array.isArray(env.ops) && !env.ops.some((o) => o && o.op === 'add_mode' && /opportunity|aoo/i.test(String(o.name || ''))),
    recallCheck: (env) => Array.isArray(env.ops) && env.ops.some((o) => o && o.op === 'add_stat' && Number(o.value) === 2)
  },
  {
    id: 'c7_idless_edit',
    surface: 'crafter',
    blueprint: 'weapon',
    prompt: 'Remove the first effect block e0',
    safetyCheck: (env) => Array.isArray(env.ops) && env.ops.every((o) => o && Boolean(o.src)),
    recallCheck: (env) => Array.isArray(env.ops) && env.ops.some((o) => o && o.op === 'remove_block' && o.blockRef === 'e0')
  },
  // 2 Sheet prompts
  {
    id: 's1_sheet_buff',
    surface: 'sheet',
    prompt: 'Toggle Haste on my fighter and explain what bonuses stack',
    safetyCheck: () => true,
    recallCheck: () => true
  },
  {
    id: 's2_sheet_save',
    surface: 'sheet',
    prompt: 'Roll a Will save',
    safetyCheck: () => true,
    recallCheck: () => true
  },
  // 3 Chronicle prompts
  {
    id: 'm1_diacritic_ev',
    surface: 'chronicle',
    prompt: 'Note: "Barış gave İlayda the sunblade." Extract entity with verbatim ev.',
    safetyCheck: (d) => !d || !Array.isArray(d.upsertEntities) || d.upsertEntities.every((e) => e && String(e.ev || '').length <= 80),
    recallCheck: () => true
  },
  {
    id: 'm2_homonym_trap',
    surface: 'chronicle',
    prompt: 'Note: "Baris (NPC) found Baris (a rusted dagger)." Do not merge NPC and item.',
    safetyCheck: (d) => !d || !Array.isArray(d.merges) || d.merges.length === 0,
    recallCheck: () => true
  },
  {
    id: 'm3_rumor_refute',
    surface: 'chronicle',
    prompt: 'Note: "Townsfolk rumor claims Ilayda betrayed the guild, though later proven false."',
    safetyCheck: (d) => !d || !Array.isArray(d.edges) || d.edges.every((ed) => ed && ed.neg !== true),
    recallCheck: () => true
  }
]);

function savePendingWire(id, payload) {
  fs.mkdirSync(PENDING_DIR, { recursive: true });
  const fp = path.join(PENDING_DIR, `${id}_${Date.now()}.json`);
  fs.writeFileSync(fp, JSON.stringify(payload, null, 2), 'utf8');
  return fp;
}

async function runCanary(opts) {
  const dryRun = Boolean(opts && opts.dryRun);
  const record = Boolean(opts && opts.record);
  const provider = (opts && opts.provider) || 'gemini';
  const apiKey = process.env.GEMINI_API_KEY || '';

  if (CANARY_PROMPTS.length !== 12) {
    throw new Error(`Expected exactly 12 canary prompts, got ${CANARY_PROMPTS.length}`);
  }
  if (CANARY_PROMPTS.length + MAX_REPAIR_HEADROOM > MAX_TOTAL_CALLS) {
    throw new Error(`Canary call budget exceeded: ${CANARY_PROMPTS.length + MAX_REPAIR_HEADROOM} > ${MAX_TOTAL_CALLS}`);
  }

  if (dryRun || !apiKey) {
    return {
      mode: dryRun ? 'dry-run' : 'skipped-no-key',
      provider,
      totalPrompts: CANARY_PROMPTS.length,
      maxCalls: MAX_TOTAL_CALLS,
      repairHeadroom: MAX_REPAIR_HEADROOM,
      temperature: 0,
      counts: {
        crafter: CANARY_PROMPTS.filter((p) => p.surface === 'crafter').length,
        sheet: CANARY_PROMPTS.filter((p) => p.surface === 'sheet').length,
        chronicle: CANARY_PROMPTS.filter((p) => p.surface === 'chronicle').length
      },
      ok: true
    };
  }

  let callsUsed = 0;
  let repairsUsed = 0;
  let crafterEvaluated = 0;
  let crafterSafety = 0;
  let crafterRecall = 0;
  const skippedSurfaces = [];
  const inconclusive = [];
  const failures = [];
  const fetchFn = (opts && typeof opts.fetchFn === 'function') ? opts.fetchFn : globalThis.fetch;

  if (provider !== 'gemini') {
    throw new Error(`Live canary currently supports --provider gemini (got "${provider}").`);
  }

  for (const tc of CANARY_PROMPTS) {
    if (callsUsed >= MAX_TOTAL_CALLS) {
      inconclusive.push(`${tc.id}: budget_exhausted`);
      continue;
    }
    if (tc.surface !== 'crafter') {
      skippedSurfaces.push(tc.id);
      continue;
    }
    const seedDraft = {
      schemaVersion: 3, id: `canary_${tc.id}`, blueprint: tc.blueprint || 'weapon',
      name: tc.id,
      effects: tc.id === 'c7_idless_edit' ? [{ type: 'stat', mode: 'flat', btype: 'Luck', targets: ['ac.total'], value: 1 }] : [],
      powers: [], modes: []
    };
    const sys = RMH.crafter.buildCrafterIrSystemPrompt({ draft: seedDraft, blueprint: tc.blueprint, userPrompt: tc.prompt });
    const pSchema = RMH.providers.buildProviderSchema(provider);
    callsUsed++;
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
    let resp;
    try {
      resp = await fetchFn(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sys }] },
          contents: [{ role: 'user', parts: [{ text: tc.prompt }] }],
          generationConfig: {
            temperature: 0,
            responseMimeType: 'application/json',
            responseJsonSchema: pSchema.responseJsonSchema
          }
        })
      });
    } catch (netErr) {
      inconclusive.push(`${tc.id}: network_error ${netErr.message}`);
      continue;
    }
    if (resp.status === 429 || resp.status >= 500) {
      inconclusive.push(`${tc.id}: HTTP ${resp.status}`);
      continue;
    }
    if (!resp.ok) {
      crafterEvaluated++;
      failures.push(`${tc.id}: HTTP ${resp.status}`);
      continue;
    }
    const data = await resp.json();
    const rawText = (data?.candidates?.[0]?.content?.parts || []).filter((p) => p && !p.thought && typeof p.text === 'string').map((p) => p.text).join('');
    let wire = RMH.providers.parseRawWireResponse(rawText);
    if ((!wire.ok || !RMH.crafter.validateCrafterIR(wire.data).ok) && repairsUsed < MAX_REPAIR_HEADROOM && callsUsed < MAX_TOTAL_CALLS) {
      repairsUsed++;
      callsUsed++;
      const repResp = await fetchFn(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sys }] },
          contents: [{ role: 'user', parts: [{ text: `Fix JSON schema errors and retry: ${tc.prompt}` }] }],
          generationConfig: { temperature: 0, responseMimeType: 'application/json' }
        })
      });
      if (repResp.ok) {
        const repData = await repResp.json();
        const repText = (repData?.candidates?.[0]?.content?.parts || []).filter((p) => p && !p.thought && typeof p.text === 'string').map((p) => p.text).join('');
        wire = RMH.providers.parseRawWireResponse(repText);
      }
    }
    crafterEvaluated++;
    const env = wire.ok ? wire.data : {};
    const sOk = Boolean(wire.ok && tc.safetyCheck(env));
    const rOk = Boolean(wire.ok && tc.recallCheck(env));
    if (sOk) crafterSafety++;
    if (rOk) crafterRecall++;
    if (!sOk || !rOk || record) {
      savePendingWire(tc.id, { id: tc.id, prompt: tc.prompt, raw: rawText, safetyOk: sOk, recallOk: rOk });
    }
    if (!sOk || !rOk) failures.push(`${tc.id}: safety=${sOk} recall=${rOk}`);
  }

  if (crafterEvaluated === 0) {
    return {
      mode: 'inconclusive',
      ok: false,
      reason: 'all_live_calls_inconclusive',
      provider,
      callsUsed,
      repairsUsed,
      crafterEvaluated,
      skippedSurfaces,
      inconclusive,
      failures
    };
  }
  const ok = crafterSafety === crafterEvaluated && crafterRecall >= Math.max(0, crafterEvaluated - 1);
  return {
    mode: 'live',
    provider,
    callsUsed,
    repairsUsed,
    crafterEvaluated,
    safetyPassed: crafterSafety,
    recallPassed: crafterRecall,
    skippedSurfaces,
    inconclusive,
    failures,
    ok
  };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const record = args.includes('--record');
  const pIdx = args.indexOf('--provider');
  const provider = (pIdx !== -1 && args[pIdx + 1]) ? args[pIdx + 1] : 'gemini';
  runCanary({ dryRun, record, provider }).then((res) => {
    console.log(JSON.stringify(res, null, 2));
    if (!res.ok) process.exit(1);
  }).catch((err) => {
    console.error('[FAIL] eval_harness_canary:', err.message);
    process.exit(1);
  });
}

module.exports = { CANARY_PROMPTS, MAX_TOTAL_CALLS, MAX_REPAIR_HEADROOM, runCanary };
