#!/usr/bin/env node
'use strict';

/**
 * Rule Master V3 Evaluation Harness (tools/eval_rule_master_v3.js)
 * Evaluates Rule Master V3 synthesis across complex D&D 3.5e rules:
 *   - Default / `--dry-run`: 0-token evaluation via RuleEngine.scribeRuleText
 *   - `--live` (requires GEMINI_API_KEY env var): live Gemini V3 JSON synthesis
 *     constrained by rule_master_ai_schema.json
 *
 * Every prompt is scored on:
 *   1. Pure Canonical V3 contract (schemaVersion: 3, zero legacy modifiers/damageParts)
 *   2. Closed `when` condition vocabulary (RuleEngine.resolveV3WhenCondition(..., { strict: true }))
 *   3. Engine validation (RuleEngine.validateV3Entry)
 *   4. Live sheet derivation round-trip (RuleEngine.deriveSheet deltas & 0 new NaN)
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FIXTURES_DIR = path.join(ROOT, 'tools', 'fixtures');
const SCHEMA_PATH = path.join(ROOT, 'rule_master_ai_schema.json');

const RuleEngine = require(path.join(ROOT, 'rule_engine.js'));

const args = process.argv.slice(2);
const isLive = args.includes('--live');
const modelArgIdx = args.indexOf('--model');
const tierArgIdx = args.indexOf('--tier');
const EXPLICIT_MODEL = modelArgIdx !== -1 && args[modelArgIdx + 1]
  ? String(args[modelArgIdx + 1])
  : (process.env.GEMINI_EVAL_MODEL || '');
const PREFERRED_TIER = tierArgIdx !== -1 && args[tierArgIdx + 1]
  ? String(args[tierArgIdx + 1]).toLowerCase()
  : 'lite';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';

const clone = (x) => JSON.parse(JSON.stringify(x));
const loadFixture = (name) => clone(JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, name), 'utf8')));

function hasLegacyKeys(node) {
  if (!node || typeof node !== 'object') return false;
  if (Array.isArray(node)) return node.some(hasLegacyKeys);
  if (Object.prototype.hasOwnProperty.call(node, 'modifiers') ||
      Object.prototype.hasOwnProperty.call(node, 'damageParts')) {
    return true;
  }
  return Object.keys(node).some((k) => hasLegacyKeys(node[k]));
}

function collectInvalidConditions(entry) {
  const invalid = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if ((node.type === 'when' || node.type === 'while') && Array.isArray(node.branches)) {
      node.branches.forEach((br) => {
        if (!br || typeof br !== 'object') return;
        const kind = String(br.condKind || 'toggle').trim();
        const kLow = kind.toLowerCase();
        if (kLow === 'note' || kLow === 'else' || RuleEngine.V3_DESCRIPTIVE_COND_KINDS.has(kLow)) return;
        const text = br.condText !== undefined ? br.condText : br.condition;
        if (text && typeof text === 'object') return;
        const res = RuleEngine.resolveV3WhenCondition(kind, text == null ? '' : String(text), 'when', {}, {}, {}, { useNamedKind: true, strict: true });
        if (res === 'unrecognized') invalid.push(`${kind}|${String(text || '')}`);
      });
    }
    Object.keys(node).forEach((k) => walk(node[k]));
  };
  walk(entry);
  return invalid;
}

function injectEntry(baseDoc, entry, slot) {
  const doc = clone(baseDoc);
  if (slot === 'wondrous') {
    doc.bodySlots = Object.assign({}, doc.bodySlots || {}, {
      shoulders: Object.assign({}, entry, { isEquipped: true, active: true })
    });
  } else if (slot === 'buff') {
    doc.buffs = (doc.buffs || []).concat([Object.assign({}, entry, { active: true })]);
  } else {
    doc.feats = (doc.feats || []).concat([entry]);
  }
  return doc;
}

const EVAL_CASES = [
  {
    id: 'eval_acid_ward_saves',
    blueprint: 'wondrous',
    slot: 'wondrous',
    fixture: '01_fighter_lvl1.json',
    prompt: 'Cloak of Acid Ward: Grants resistance to acid 10 and a +2 resistance bonus on all saving throws.',
    verify(entry, baseDoc) {
      const d0 = RuleEngine.deriveSheet(baseDoc, []);
      const d1 = RuleEngine.deriveSheet(injectEntry(baseDoc, entry, 'wondrous'), []);
      return (d1.defenses?.resistances?.acid || 0) >= 10
        && (d1.saves.fort - d0.saves.fort === 2)
        && (d1.saves.ref - d0.saves.ref === 2)
        && (d1.saves.will - d0.saves.will === 2);
    }
  },
  {
    id: 'eval_draconic_hide_dr',
    blueprint: 'feat',
    slot: 'feat',
    fixture: '01_fighter_lvl1.json',
    prompt: 'Draconic Hide: You gain a +3 natural armor bonus to AC and DR 3/-.',
    verify(entry, baseDoc) {
      const d0 = RuleEngine.deriveSheet(baseDoc, []);
      const d1 = RuleEngine.deriveSheet(injectEntry(baseDoc, entry, 'feat'), []);
      return (d1.ac.total - d0.ac.total === 3)
        && (d1.ac.natural - d0.ac.natural === 3)
        && Array.isArray(d1.defenses?.dr)
        && d1.defenses.dr.some((r) => r && Number(r.value) === 3);
    }
  },
  {
    id: 'eval_astral_duelist_swap_flank',
    blueprint: 'feat',
    slot: 'feat',
    fixture: '04_wizard_archmage_lvl15.json',
    prompt: 'Blade of the Astral Duelist: You may use your Intelligence modifier instead of Strength on melee attack rolls. While flanking, you deal an extra 2d6 force damage on melee attacks.',
    verify(entry, baseDoc) {
      const c0 = clone(baseDoc);
      c0.weapons = [{ id: 'eval-dag', name: 'Masterwork Dagger', baseItemId: 'wpn-dagger', damage: '1d4', equipped: true, isEquipped: true, grip: '1-Hand', enh: 1 }];
      const c1 = injectEntry(c0, entry, 'feat');
      const d0 = RuleEngine.deriveSheet(c0, []);
      const d1 = RuleEngine.deriveSheet(c1, []);
      const w0 = d0.combat?.weapons?.[0]?.evaluated;
      const w1 = d1.combat?.weapons?.[0]?.evaluated;
      const flank = RuleEngine.evaluateWeaponAttack(c1, c1.weapons[0], { flanking: true });
      return Boolean(w0 && w1 && (w1.netAttackBonus > w0.netAttackBonus)
        && Array.isArray(flank.extraDamageParts)
        && flank.extraDamageParts.some((p) => /2d6/i.test(String(p.dice || '')) && /force/i.test(String(p.type || ''))));
    }
  },
  {
    id: 'eval_stormcaller_breath',
    blueprint: 'feat',
    slot: 'feat',
    fixture: '01_fighter_lvl1.json',
    prompt: "Stormcaller's Breath: As a standard action 3/day, you exhale a 60-foot line dealing 6d6 electricity damage (Reflex DC 18 half). You also gain resistance to electricity 10 and a +4 insight bonus on Initiative.",
    verify(entry, baseDoc) {
      const d0 = RuleEngine.deriveSheet(baseDoc, []);
      const d1 = RuleEngine.deriveSheet(injectEntry(baseDoc, entry, 'feat'), []);
      const sp = (d1.combat?.specialAttacks || [])[0];
      return Boolean(
        (d1.combat.initiative - d0.combat.initiative === 4)
        && (d1.defenses?.resistances?.electricity || 0) >= 10
        && sp && sp.dc === 18 && sp.usesMax === 3 && /6d6/i.test(String(sp.dice || ''))
      );
    }
  },
  {
    id: 'eval_ember_aegis_raging_when',
    blueprint: 'wondrous',
    slot: 'wondrous',
    fixture: '01_fighter_lvl1.json',
    prompt: 'Aegis of the Ember Guard: While raging, you gain a +2 deflection bonus to AC and resistance to fire 10. You also gain DR 5/magic.',
    verify(entry, baseDoc) {
      const cNorm = injectEntry(baseDoc, entry, 'wondrous');
      const cRageOnly = clone(baseDoc);
      cRageOnly.buffs = (cRageOnly.buffs || []).concat([{ id: 'buff-eval-rage', name: 'Rage', active: true, effects: [] }]);
      const cRage = injectEntry(cRageOnly, entry, 'wondrous');
      const dNorm = RuleEngine.deriveSheet(cNorm, []);
      const dRageOnly = RuleEngine.deriveSheet(cRageOnly, []);
      const dRage = RuleEngine.deriveSheet(cRage, []);
      return Boolean(
        dNorm.ac.deflection === 0
        && !(dNorm.defenses?.resistances?.fire)
        && Array.isArray(dNorm.defenses?.dr) && dNorm.defenses.dr.some((r) => Number(r.value) === 5)
        && dRage.ac.deflection === 2
        && (dRage.ac.total - dRageOnly.ac.total === 2)
        && (dRage.defenses?.resistances?.fire || 0) === 10
      );
    }
  },
  {
    id: 'eval_iron_mind_immunity_skills',
    blueprint: 'feat',
    slot: 'feat',
    fixture: '04_wizard_archmage_lvl15.json',
    prompt: 'Bastion of Clear Thought: Gain immunity to acid, immunity to fear, and a +4 competence bonus on Concentration checks.',
    verify(entry, baseDoc) {
      const skillTotal = (d, rx) => {
        const hit = Array.isArray(d.skillsView) ? d.skillsView.find((s) => rx.test(String(s.name || ''))) : null;
        return Number(hit?.total ?? 0);
      };
      const d0 = RuleEngine.deriveSheet(baseDoc, []);
      const d1 = RuleEngine.deriveSheet(injectEntry(baseDoc, entry, 'feat'), []);
      const imms = (d1.defenses?.immunities || []).map((x) => String(x).toLowerCase());
      const conc0 = skillTotal(d0, /^concentration$/i);
      const conc1 = skillTotal(d1, /^concentration$/i);
      return imms.some((x) => x.includes('acid')) && imms.some((x) => x.includes('fear')) && (conc1 - conc0 === 4);
    }
  },
  {
    id: 'eval_arcane_tactician_attacks',
    blueprint: 'feat',
    slot: 'feat',
    fixture: '03_twf_rogue_swashbuckler_lvl12.json',
    prompt: 'Battlefield Tactician: You gain a +2 competence bonus on Attack rolls and a +4 competence bonus on Tumble checks.',
    verify(entry, baseDoc) {
      const skillTotal = (d, rx) => {
        const hit = Array.isArray(d.skillsView) ? d.skillsView.find((s) => rx.test(String(s.name || ''))) : null;
        return Number(hit?.total ?? 0);
      };
      const d0 = RuleEngine.deriveSheet(baseDoc, []);
      const d1 = RuleEngine.deriveSheet(injectEntry(baseDoc, entry, 'feat'), []);
      const atk0 = d0.combat?.weapons?.[0]?.evaluated?.netAttackBonus ?? 0;
      const atk1 = d1.combat?.weapons?.[0]?.evaluated?.netAttackBonus ?? 0;
      const t0 = skillTotal(d0, /^tumble$/i);
      const t1 = skillTotal(d1, /^tumble$/i);
      return (atk1 - atk0 === 2) && (t1 - t0 === 4);
    }
  },
  {
    id: 'eval_midnight_veil_stealth',
    blueprint: 'wondrous',
    slot: 'wondrous',
    fixture: '03_twf_rogue_swashbuckler_lvl12.json',
    prompt: 'Cloak of Midnight Veil: Grants concealment 20% and a +5 competence bonus on Hide and Move Silently checks.',
    verify(entry, baseDoc) {
      const skillTotal = (d, rx) => {
        const hit = Array.isArray(d.skillsView) ? d.skillsView.find((s) => rx.test(String(s.name || ''))) : null;
        return Number(hit?.total ?? 0);
      };
      const d0 = RuleEngine.deriveSheet(baseDoc, []);
      const d1 = RuleEngine.deriveSheet(injectEntry(baseDoc, entry, 'wondrous'), []);
      const h0 = skillTotal(d0, /^hide$/i);
      const h1 = skillTotal(d1, /^hide$/i);
      const ms0 = skillTotal(d0, /^move silently$/i);
      const ms1 = skillTotal(d1, /^move silently$/i);
      return (h1 - h0 === 5) && (ms1 - ms0 === 5);
    }
  }
];

async function discoverEvalModel(apiKey) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`, {
      signal: controller.signal
    });
    if (!resp.ok) {
      return { model: FALLBACK_MODEL, discovered: false, poolSize: 0 };
    }
    const data = await resp.json().catch(() => ({}));
    const pool = (data.models || [])
      .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map(m => String(m.name || '').replace(/^models\//, ''))
      .filter(m => {
        const lower = m.toLowerCase();
        if (!lower) return false;
        if (/^gemini-(?:1\.0|1\.5|2\.0|2\.5)(?:-|$)/i.test(lower)) return false;
        if (/^gemini-3\.0-flash(?:-|$)/i.test(lower)) return false;
        if (/(?:^|-)(?:exp|vision|aqa|live-preview|customtools)(?:-|$)/i.test(lower)) return false;
        if (/(?:tts|image|audio|embedding|realtime|live|bison|omni|gemma)/i.test(lower)) return false;
        if (/-\d{2}-\d{2}$/.test(lower)) return false;
        return /^gemini-/i.test(lower);
      });
    if (pool.length === 0) {
      return { model: FALLBACK_MODEL, discovered: false, poolSize: 0 };
    }
    const parseVer = (name) => {
      const m = String(name || '').match(/gemini-(\d+(?:\.\d+)?)-/i);
      return m ? parseFloat(m[1]) : 0.0;
    };
    const sorted = pool.slice().sort((a, b) => parseVer(b) - parseVer(a));
    const flash = sorted.filter(m => /flash/i.test(m) && !/lite/i.test(m));
    const lite = sorted.filter(m => /flash/i.test(m) && /lite/i.test(m));
    const pro = sorted.filter(m => /pro/i.test(m));
    const picked = PREFERRED_TIER === 'flash'
      ? (flash[0] || lite[0] || pro[0] || sorted[0] || FALLBACK_MODEL)
      : PREFERRED_TIER === 'pro'
        ? (pro[0] || flash[0] || lite[0] || sorted[0] || FALLBACK_MODEL)
        : (lite[0] || flash[0] || pro[0] || sorted[0] || FALLBACK_MODEL);
    return { model: picked, discovered: true, poolSize: pool.length };
  } catch (_) {
    return { model: FALLBACK_MODEL, discovered: false, poolSize: 0 };
  } finally {
    clearTimeout(timer);
  }
}

function buildThinkingConfig(modelName) {
  const lower = String(modelName || '').toLowerCase();
  if (/^gemini-(?:3|4)(?:[.-]|$)/i.test(lower)) {
    return { thinkingLevel: 'low' };
  }
  if (lower.includes('2.5')) {
    return { thinkingBudget: 0 };
  }
  return null;
}

const EVAL_V3_ENTRIES_JSON_SCHEMA = {
  type: 'object',
  properties: {
    entries: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          schemaVersion: { type: 'integer', enum: [3] },
          id: { type: 'string' },
          blueprint: { type: 'string', enum: ['feat', 'spell', 'weapon', 'armor', 'wondrous', 'buff', 'class', 'item_mod', 'race', 'deity', 'domain', 'monster'] },
          name: { type: 'string' },
          type: { type: 'string' },
          source: { type: 'string' },
          prereq: { type: 'string' },
          benefit: { type: 'string' },
          text: { type: 'string' },
          description: { type: 'string' },
          effects: { type: 'array', items: { type: 'object', additionalProperties: true } },
          powers: { type: 'array', items: { type: 'object', additionalProperties: true } },
          choices: { type: 'array', items: { type: 'object', additionalProperties: true } },
          modes: { type: 'array', items: { type: 'object', additionalProperties: true } }
        },
        required: ['schemaVersion', 'id', 'blueprint', 'name', 'type', 'effects'],
        additionalProperties: true
      }
    }
  },
  required: ['entries']
};

async function generateWithGemini(evalCase, apiKey, schemaSummary, modelName) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`;
  const sysPrompt = [
    'You are the D&D 3.5e Rule Master V3 Compiler.',
    'Convert the user rule description into a single Pure Canonical V3 JSON object using this EXACT outer envelope:',
    '{"entries":[{"schemaVersion":3,"id":"<slug>","blueprint":"' + evalCase.blueprint + '","name":"<Title>","type":"<Type>","effects":[...],"powers":[...]}]}',
    'STRICT: schemaVersion must be 3 and blueprint must be "' + evalCase.blueprint + '" inside the entry object. Never use legacy modifiers[] or damageParts[].',
    'All closed `when` branch condKind values MUST use "state" with canonical condText ("raging", "flanking", "charging") and put conditional effects INSIDE branches[0].effects (NEVER on top-level when.effects).',
    'SCOPING RULE: Only place effects explicitly governed by a conditional clause ("While raging...", "When flanking...") inside when.branches[].effects. Any separate unconditional sentence ("You also gain DR 5/magic.") MUST be a top-level sibling in effects[] OUTSIDE the when block.',
    'ACTIVATED POWERS RULE: Any activated ability with an action cost, uses/day, area, save DC, or damage roll (e.g., breath weapons) MUST go in top-level powers[] (NOT as a resource block inside effects[]).',
    'Canonical V3 block syntax examples (use these EXACT field names):',
    '- stat flat: {"type":"stat","targets":["save.all"|"ac.natural"|"ac.deflection"|"atk.all"|"initiative"|"skill.concentration"|"skill.tumble"|"skill.hide"|"skill.move-silently"],"mode":"flat","value":N,"btype":"Resistance"|"Natural"|"Deflection"|"Enhancement"|"Insight"|"Competence"|"Untyped"}',
    '- ability swap (replaceStat): {"type":"stat","mode":"replaceStat","swapTarget":"atk.melee.abilityMod","targets":["atk.melee.abilityMod"],"subOp":"max","fromStat":"str","toStat":"int","swapScope":"all","btype":"Untyped"}',
    '- defense: {"type":"defense","mode":"Energy Resistance"|"DR"|"Immunity"|"Concealment %","what":"Acid"|"Fire"|"Electricity"|"Fear"|"-"|"magic","value":N}',
    '- when: {"type":"when","flow":"while","branches":[{"condKind":"state","condText":"raging"|"flanking","effects":[...]}]}',
    '- roll: {"type":"roll","kind":"Damage","count":2,"die":"d6","flat":0,"dmgType":"Force","scaling":"flat","combatScope":"melee"}',
    '- powers[]: [{"id":"pw-1","kind":"inline","name":"...","action":"Standard","usage":{"mode":"perDay","uses":3},"area":"60-ft. Line","saveDC":18,"save":{"type":"Reflex","effect":"Half"},"effects":[{"type":"roll","kind":"Damage","count":6,"die":"d6","flat":0,"dmgType":"Electricity","scaling":"flat","save":"Reflex half"}]}]',
    'Schema summary: ' + schemaSummary
  ].join('\n');

  const runOnce = async () => {
    const genConfig = { temperature: 0.1, responseMimeType: 'application/json' };
    const tc = buildThinkingConfig(modelName);
    if (tc) genConfig.thinkingConfig = tc;
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sysPrompt }] },
        contents: [{ role: 'user', parts: [{ text: evalCase.prompt }] }],
        generationConfig: genConfig
      })
    });
  };

  let res = await runOnce();
  if (!res.ok && (res.status === 503 || res.status === 429)) {
    await new Promise(r => setTimeout(r, 1200));
    res = await runOnce();
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini HTTP ${res.status}: ${errText.slice(0, 180)}`);
  }
  const data = await res.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const parsed = JSON.parse(raw);
  const rawEntry = Array.isArray(parsed.entries) ? parsed.entries[0] : parsed;
  const entry = RuleEngine.sanitizeV3Entry(rawEntry, { defaultBlueprint: evalCase.blueprint, fallbackName: evalCase.id });
  return { entry, rawEntry };
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY || '';
  if (isLive && !apiKey) {
    console.error('❌ --live requires GEMINI_API_KEY in environment (or run default --dry-run for 0-token evaluation).');
    process.exit(1);
  }

  let resolvedModel = EXPLICIT_MODEL || FALLBACK_MODEL;
  let discoveryNote = '';
  if (isLive && !EXPLICIT_MODEL) {
    const info = await discoverEvalModel(apiKey);
    resolvedModel = info.model;
    discoveryNote = info.discovered ? `, auto-discovered from ${info.poolSize} active models` : ', fallback';
  }
  const tcSummary = isLive ? buildThinkingConfig(resolvedModel) : null;
  const thinkLabel = tcSummary ? `, thinking=${tcSummary.thinkingLevel ?? tcSummary.thinkingBudget}` : '';
  const modeLabel = isLive
    ? `LIVE Gemini (${resolvedModel}${discoveryNote}${thinkLabel})`
    : 'DRY-RUN (0-token RuleEngine.scribeRuleText)';

  let schemaSummary = '';
  if (isLive && fs.existsSync(SCHEMA_PATH)) {
    const schema = JSON.parse(fs.readFileSync(SCHEMA_PATH, 'utf8'));
    schemaSummary = `defs=[${Object.keys(schema.definitions || {}).slice(0, 14).join(', ')}]`;
  }

  const concurrency = isLive ? 4 : 1;
  console.log(`🔮 Rule Master V3 Evaluation Suite — Mode: ${modeLabel} (${EVAL_CASES.length} cases, concurrency=${concurrency})`);

  const runCase = async (tc) => {
    const t0 = Date.now();
    try {
      let entry = null;
      let rawEntry = null;
      if (isLive) {
        const gen = await generateWithGemini(tc, apiKey, schemaSummary, resolvedModel);
        entry = gen && gen.entry;
        rawEntry = gen && gen.rawEntry;
      } else {
        entry = (RuleEngine.scribeRuleText(tc.prompt, { blueprint: tc.blueprint }) || {}).entry;
      }
      if (!entry) throw new Error('null entry returned');

      const v3Check = RuleEngine.validateV3Entry(entry);
      const legacyBad = hasLegacyKeys(entry);
      const badConds = collectInvalidConditions(entry);
      const baseDoc = loadFixture(tc.fixture);
      const mechOk = tc.verify(entry, baseDoc);

      const ok = Boolean(entry.schemaVersion === 3 && v3Check.ok && !legacyBad && badConds.length === 0 && mechOk);
      const ms = Date.now() - t0;
      if (ok) {
        return { ok: true, line: `  PASS  ${tc.id} (${ms}ms)` };
      }
      const preview = JSON.stringify({ effects: entry.effects, powers: entry.powers }).slice(0, 260);
      const rawNote = (isLive && rawEntry) ? `\n        raw=${JSON.stringify({ effects: rawEntry.effects, powers: rawEntry.powers }).slice(0, 260)}` : '';
      const errMsg = JSON.stringify({ v3Ok: v3Check.ok, v3Errs: v3Check.errors, legacyBad, badConds, mechOk });
      return { ok: false, line: `  FAIL  ${tc.id} (${ms}ms): ${errMsg}\n        preview=${preview}${rawNote}` };
    } catch (e) {
      return { ok: false, line: `  FAIL  ${tc.id} (${Date.now() - t0}ms): ${e.message}` };
    }
  };

  const results = new Array(EVAL_CASES.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, EVAL_CASES.length) }, async () => {
    while (cursor < EVAL_CASES.length) {
      const idx = cursor++;
      results[idx] = await runCase(EVAL_CASES[idx]);
    }
  });
  await Promise.all(workers);

  let passed = 0;
  for (const r of results) {
    console.log(r.line);
    if (r.ok) passed++;
  }

  console.log(`EVAL_RESULT: ${passed}/${EVAL_CASES.length} passed (${modeLabel})`);
  if (passed !== EVAL_CASES.length) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
