#!/usr/bin/env node
'use strict';

/**
 * PF1e OGL 1.0a Product Identity, Source Whitelist, Foundry Leftover & ID-Closure Gate (0 tokens).
 *
 * Verifies `database/pf1/` satisfies every Roadmap §2/§5 requirement:
 *   1. Non-empty `srd_index.json` and chunks (`minEntries > 0`, `publicDeities === 0`).
 *   2. Every entry's `source` strictly matches `PZO1110`, `PZO1115`, or `PZO1112`.
 *   3. Zero Golarion Product Identity terms across all JSON strings.
 *   4. Zero `deity` records in public `database/pf1/`.
 *   5. Zero Foundry syntax leftovers (`@UUID`, `@Compendium`, `[[/r`, `@abilities.`, `@attributes.`, `sizeRoll(`) and zero `img` keys.
 *   6. Zero disk `modifiers[]` or `damageParts[]` arrays.
 *   7. 100% ID closure (`refId`, `archetypeOf`, `replaces[].targetId`, `alters[].targetId`, `pool`).
 *   8. `database/pf1/OPEN_GAME_LICENSE.md` includes OGL v1.0a, §15, CRB, APG, Bestiary 1, and Tome of Horrors.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_DB_DIR = path.join(ROOT, 'database', 'pf1');
const { GOLARION_PI_PATTERN } = require(path.join(__dirname, 'build_pf1_srd.js'));

const FOUNDRY_LEFTOVER_RE = /@UUID|@Compendium|@Embed|@Condition|@Skill|@Source|Compendium\.pf1|\[\[\/r|@abilities\.|@attributes\.|sizeRoll\(|<existing formula>/i;
const ALLOWED_SOURCE_RE = /\b(?:PZO1110|PZO1115|PZO1112|PZO1117|PZO1118|PZO1129|PZO1131|PZO1132)\b/;

function runPf1PiGate(dbDir = DEFAULT_DB_DIR) {
  const errors = [];
  const idxPath = path.join(dbDir, 'srd_index.json');
  const oglPath = path.join(dbDir, 'OPEN_GAME_LICENSE.md');

  if (!fs.existsSync(idxPath)) {
    return { ok: false, errors: [`Missing ${idxPath}`], stats: { totalEntries: 0 } };
  }
  const idx = JSON.parse(fs.readFileSync(idxPath, 'utf8'));
  const chunkNames = Object.keys(idx.chunks || {});
  if (chunkNames.length === 0) errors.push('srd_index.json has zero chunks');
  if (idx.publicDeities !== 0) errors.push(`Expected publicDeities === 0, got ${idx.publicDeities}`);

  const allEntries = [];
  const allIds = new Set();
  const declaredPools = new Set();

  for (const cn of chunkNames) {
    const fp = path.join(dbDir, cn);
    if (!fs.existsSync(fp)) {
      errors.push(`Missing chunk file: ${cn}`);
      continue;
    }
    const raw = JSON.parse(fs.readFileSync(fp, 'utf8'));
    const list = Array.isArray(raw) ? raw : (raw.entries || []);
    for (const e of list) {
      if (!e || typeof e !== 'object') continue;
      allEntries.push(e);
      if (e.id) {
        if (allIds.has(e.id)) errors.push(`Duplicate ID: ${e.id}`);
        allIds.add(e.id);
      }
      if (Array.isArray(e.grants?.featurePools)) {
        e.grants.featurePools.forEach(p => { if (p && p.pool) declaredPools.add(String(p.pool).trim()); });
      }
    }
  }

  if (allEntries.length === 0) errors.push('Empty PF1 corpus (minEntries > 0 required)');

  let piHits = 0;
  let foundryHits = 0;
  let imgHits = 0;
  let sourceViolations = 0;
  let deityCount = 0;
  let legacyArrays = 0;
  let brokenRefs = 0;

  function scanNode(node, entryId, keyPath) {
    if (Array.isArray(node)) {
      node.forEach((v, i) => scanNode(v, entryId, `${keyPath}[${i}]`));
      return;
    }
    if (!node || typeof node !== 'object') {
      if (typeof node === 'string') {
        if (GOLARION_PI_PATTERN.test(node)) {
          piHits++;
          if (piHits <= 10) errors.push(`Golarion PI hit in ${entryId}.${keyPath}: "${node.match(GOLARION_PI_PATTERN)[0]}"`);
        }
        if (FOUNDRY_LEFTOVER_RE.test(node)) {
          foundryHits++;
          if (foundryHits <= 10) errors.push(`Foundry leftover in ${entryId}.${keyPath}: "${node.match(FOUNDRY_LEFTOVER_RE)[0]}"`);
        }
      }
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'img') {
        imgHits++;
        if (imgHits <= 10) errors.push(`Forbidden img key in ${entryId}.${keyPath}`);
      }
      if ((k === 'modifiers' || k === 'damageParts') && Array.isArray(v)) {
        legacyArrays++;
        if (legacyArrays <= 10) errors.push(`Forbidden disk ${k}[] in ${entryId}.${keyPath}`);
      }
      if ((k === 'refId' || k === 'archetypeOf' || k === 'targetId') && typeof v === 'string' && /^(cls|cab|feat|spl|wpn|arm|shd|itm|mst|race|dom|tr|arch)-/.test(v)) {
        if (!allIds.has(v)) {
          brokenRefs++;
          if (brokenRefs <= 15) errors.push(`Broken ${k} in ${entryId}: "${v}" not found in corpus`);
        }
      }
      if (k === 'pool' && typeof v === 'string' && v.trim() && !keyPath.includes('featurePools')) {
        if (!declaredPools.has(v.trim())) {
          brokenRefs++;
          if (brokenRefs <= 15) errors.push(`Unlinked pool in ${entryId}.${keyPath}: "${v}" not declared in any class grants.featurePools`);
        }
      }
      scanNode(v, entryId, keyPath ? `${keyPath}.${k}` : k);
    }
  }

  for (const e of allEntries) {
    if (String(e.type || '').toLowerCase() === 'deity' || String(e.blueprint || '').toLowerCase() === 'deity') {
      deityCount++;
      errors.push(`Forbidden public deity record: ${e.id}`);
    }
    if (!ALLOWED_SOURCE_RE.test(String(e.source || ''))) {
      sourceViolations++;
      if (sourceViolations <= 10) errors.push(`Source outside PF1e 8-book OGL whitelist (CRB/APG/B1/UM/UC/ACG/PU/OA) on ${e.id}: "${e.source}"`);
    }
    scanNode(e, e.id || '?', '');
  }

  if (!fs.existsSync(oglPath)) {
    errors.push('Missing database/pf1/OPEN_GAME_LICENSE.md');
  } else {
    const oglText = fs.readFileSync(oglPath, 'utf8');
    const checks = [
      ['Open Game License', /OPEN GAME LICENSE/i],
      ['Section 15', /15\.\s*COPYRIGHT NOTICE/i],
      ['Core Rulebook (PZO1110)', /Core Rulebook/i],
      ["Advanced Player's Guide (PZO1115)", /Advanced Player['’]s Guide/i],
      ['Bestiary (PZO1112)', /Pathfinder RPG Bestiary/i],
      ['Ultimate Magic (PZO1117)', /Ultimate Magic/i],
      ['Ultimate Combat (PZO1118)', /Ultimate Combat/i],
      ['Advanced Class Guide (PZO1129)', /Advanced Class Guide/i],
      ['Pathfinder Unchained (PZO1131)', /Pathfinder Unchained/i],
      ['Occult Adventures (PZO1132)', /Occult Adventures/i],
      ['Tome of Horrors', /Tome of Horrors/i]
    ];
    for (const [label, re] of checks) {
      if (!re.test(oglText)) errors.push(`OPEN_GAME_LICENSE.md missing required credit: ${label}`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    stats: {
      totalEntries: allEntries.length,
      chunks: chunkNames.length,
      deityCount,
      sourceViolations,
      piHits,
      foundryHits,
      imgHits,
      legacyArrays,
      brokenRefs
    }
  };
}

if (require.main === module) {
  const idxArg = process.argv.indexOf('--db-dir');
  const dbDir = (idxArg >= 0 && process.argv[idxArg + 1]) ? path.resolve(process.argv[idxArg + 1]) : DEFAULT_DB_DIR;
  const res = runPf1PiGate(dbDir);
  if (!res.ok) {
    console.error(`❌ PF1 PI/OGL Gate FAILED (${res.errors.length} error(s)):`);
    res.errors.slice(0, 30).forEach(e => console.error(`   • ${e}`));
    process.exit(1);
  }
  console.log(`✅ PF1 PI/OGL Gate PASSED (${res.stats.totalEntries} entries, ${res.stats.chunks} chunks, 0 PI, 0 deities, 0 Foundry leftovers, 0 img, 0 broken refs, full OGL §15).`);
}

module.exports = { runPf1PiGate };
