#!/usr/bin/env node
'use strict';

/**
 * Deterministic Pure Canonical V3 PF1e (OGL 1.0a) Corpus Builder
 *
 * Reads pinned upstream Foundry PF1 YAML / statblock sources (strictly OUTSIDE repo)
 * and emits 100% Pure V3 (`schemaVersion: 3`, `ruleset: 'pf1'`) JSON chunks into `database/pf1/`.
 *
 * Book whitelist: PZO1110 (CRB), PZO1115 (APG), PZO1112 (Bestiary 1) ONLY.
 * Zero Golarion PI, zero Foundry syntax leftovers (`@UUID`, `@Compendium`, `[[/r`, `@abilities.`, `sizeRoll(`),
 * zero `img` paths, zero disk `modifiers[]` or `damageParts[]`.
 * Public `deity` records: strictly empty (0 Golarion deities).
 *
 * Usage:
 *   node tools/build_pf1_srd.js [--source-dir <path>] [--out-dir <path>] [--overrides <path>] [--dump-hashes]
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');

const PINNED_SOURCES = Object.freeze({
  foundryPf1: {
    url: 'https://gitlab.com/foundryvtt_pathfinder1e/foundryvtt-pathfinder1.git',
    commit: 'bc593ecb3ebd166e488fb588b8c46622b8d40dc4'
  },
  bestiary: {
    url: 'https://gitlab.com/foundryvtt_pathfinder1e/pf1-bestiary.git',
    commit: '6031146c4e588dfc4ee28734c1c3f335c76d3a93'
  },
  content: {
    url: 'https://gitlab.com/foundryvtt_pathfinder1e/pf1-content.git',
    commit: 'c66bf333cafc451d817ead660473dd01d9846fb3'
  },
  statblocks: {
    url: 'https://gitlab.com/foundryvtt_pathfinder1e/pf1-statblock-library.git',
    commit: '8e97cbde64706899fb7ff90e253320c3d559e36c'
  }
});

const DETERMINISTIC_GENERATED_AT = '2026-12-18T00:00:00.000Z';
const DEFAULT_SOURCE_DIR = process.env.PF1_UPSTREAM_DIR || '';
const DEFAULT_OUT_DIR = path.join(ROOT, 'database', 'pf1');
const DEFAULT_OVERRIDES_PATH = path.join(__dirname, 'pf1_overrides.json');

const ALLOWED_BOOKS = new Set(['PZO1110', 'PZO1115', 'PZO1112']);
const ALLOWED_BOOK_ABBREV = Object.freeze({
  PZO1110: 'CRB',
  PZO1115: 'APG',
  PZO1112: 'B1'
});

const ALLOWED_PC_AND_NPC_CLASSES = new Set([
  'Barbarian', 'Bard', 'Cleric', 'Druid', 'Fighter', 'Monk', 'Paladin', 'Ranger', 'Rogue', 'Sorcerer', 'Wizard',
  'Alchemist', 'Antipaladin', 'Cavalier', 'Inquisitor', 'Oracle', 'Summoner', 'Witch',
  'Adept', 'Aristocrat', 'Commoner', 'Expert', 'Warrior'
]);

// Comprehensive Golarion / Paizo Product Identity filter (strictly excluded from public database/pf1/)
const GOLARION_PI_PATTERN = /\b(Golarion|Avistan|Garund|Inner Sea|Absalom|Cheliax|Chelaxian|Varisia|Varisian|Osirion|Ustalav|Taldor|Taldan|Andoran|Andoren|Qadira|Katapesh|Korvosa|Sandpoint|Magnimar|Kaer Maga|Irrisen|Numeria|Rahadoum|Mwangi|Geb|Nex|Razmir|Razmiran|Aroden|Sarenrae|Iomedae|Abadar|Desna|Torag|Pharasma|Cayden Cailean|Gorum|Norgorber|Asmodeus|Calistria|Erastil|Gozreh|Lamashtu|Nethys|Rovagug|Shelyn|Urgathoa|Zon-Kuthon|Irori|Besmara|Brigh|Groetus|Milani|Sivanah|Achaekek|Baphomet|Dagon|Deskari|Orcus|Pazuzu|Whispering Tyrant|Tar-Baphon|Pathfinder Society|Hellknight|Hellknights|Red Mantis|Aspis Consortium|Aldori|Shoanti|Ulfen|Keleshite|Vudrani|Tian Xia|Brevoy|Kyonin|Mendev|Worldwound|Magaambya|Lastwall|Sargava|Shackles|Linnorm Kings|Nexian|Thassilon|Thassilonian|Runelord|Runelords|Aballon|Abendego|Alkenstar|Galt|Isger|Molthune|Nirmathas|Nidal|Oprak|Sodden Lands|Taldane|Polyglot|Osiriani|Skald\s+language|Hallit|Varisi|Jistka|Azlanti|Azlant|Starstone|Sarenite|Iomedaen|Pharasmin|Caydenite|Erastilian|Gozrean|Desnan|Abadarian|Asmodean|Zon-Kuthite|Urgathoan|Calistrian|Toragrim|Kuthite|Darklands|Orv|Druma|Thuvia|Hermea|Jalmeray|Belkzen|Sarkoris|Serpentfolk|Harrow|Sczarni|Technic League|Whispering Way|Decemvirate|Venture-Captain)\b/i;

// ---------------------------------------------------------------------------
// Zero-dependency strict YAML parser for Foundry PF1 js-yaml dump files
// ---------------------------------------------------------------------------
function parseYamlScalar(raw) {
  const s = raw.trim();
  if (s === '' || s === '~' || s === 'null' || s === 'Null' || s === 'NULL') return null;
  if (s === 'true' || s === 'True' || s === 'TRUE') return true;
  if (s === 'false' || s === 'False' || s === 'FALSE') return false;
  if (s === '[]') return [];
  if (s === '{}') return {};
  if ((s.startsWith("'") && s.endsWith("'") && s.length >= 2)) {
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if ((s.startsWith('"') && s.endsWith('"') && s.length >= 2)) {
    try { return JSON.parse(s); } catch {
      return s.slice(1, -1).replace(/\\"/g, '"').replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\\\/g, '\\');
    }
  }
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (Number.isFinite(n)) return n;
  }
  if (s.startsWith('[') && s.endsWith(']')) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    const parts = [];
    let cur = '', q = null, depth = 0;
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if (q) {
        cur += ch;
        if (ch === q && inner[i - 1] !== '\\') q = null;
      } else {
        if (ch === "'" || ch === '"') { q = ch; cur += ch; }
        else if (ch === '[' || ch === '{') { depth++; cur += ch; }
        else if (ch === ']' || ch === '}') { depth--; cur += ch; }
        else if (ch === ',' && depth === 0) { parts.push(parseYamlScalar(cur)); cur = ''; }
        else cur += ch;
      }
    }
    if (cur.trim()) parts.push(parseYamlScalar(cur));
    return parts;
  }
  if (s.startsWith('{') && s.endsWith('}')) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return {};
    const obj = {};
    let cur = '', q = null, depth = 0;
    const items = [];
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if (q) { cur += ch; if (ch === q && inner[i - 1] !== '\\') q = null; }
      else {
        if (ch === "'" || ch === '"') { q = ch; cur += ch; }
        else if (ch === '[' || ch === '{') { depth++; cur += ch; }
        else if (ch === ']' || ch === '}') { depth--; cur += ch; }
        else if (ch === ',' && depth === 0) { items.push(cur); cur = ''; }
        else cur += ch;
      }
    }
    if (cur.trim()) items.push(cur);
    for (const it of items) {
      const idx = it.indexOf(':');
      if (idx > 0) {
        const k = parseYamlScalar(it.slice(0, idx));
        const v = parseYamlScalar(it.slice(idx + 1));
        obj[String(k)] = v;
      }
    }
    return obj;
  }
  return s;
}

function splitYamlKeyVal(content) {
  let q = null;
  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (q) {
      if (ch === "'" && q === "'" && content[i + 1] === "'") { i++; continue; }
      if (ch === q && !(q === '"' && content[i - 1] === '\\')) q = null;
    } else {
      if (ch === "'" || ch === '"') q = ch;
      else if (ch === ':' && (i + 1 === content.length || content[i + 1] === ' ')) {
        const rawKey = content.slice(0, i).trim();
        const rawVal = content.slice(i + 1).trim();
        return { key: String(parseYamlScalar(rawKey)), val: rawVal };
      }
    }
  }
  return null;
}

function parseYaml(text) {
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  let i = 0;

  function indentOf(line) {
    let n = 0;
    while (n < line.length && line[n] === ' ') n++;
    return n;
  }

  function skipEmpty() {
    while (i < lines.length) {
      const t = lines[i].trim();
      if (t === '' || t === '---' || t === '...' || t.startsWith('#')) i++;
      else break;
    }
  }

  function readBlockScalar(style, baseIndent) {
    const folded = style.startsWith('>');
    const chomp = style.endsWith('-') ? 'strip' : (style.endsWith('+') ? 'keep' : 'clip');
    const chunks = [];
    let contentIndent = -1;
    while (i < lines.length) {
      const ln = lines[i];
      if (ln.trim() === '') { chunks.push(''); i++; continue; }
      const ind = indentOf(ln);
      if (ind <= baseIndent) break;
      if (contentIndent === -1) contentIndent = ind;
      chunks.push(ln.slice(Math.min(contentIndent, ind)));
      i++;
    }
    while (chunks.length > 0 && chunks[chunks.length - 1] === '' && chomp === 'strip') chunks.pop();
    if (!folded) {
      const joined = chunks.join('\n');
      return chomp === 'clip' ? (joined ? joined + '\n' : '') : joined;
    }
    // Folded scalar (`>` / `>-`)
    let out = '';
    for (let k = 0; k < chunks.length; k++) {
      const c = chunks[k];
      if (c === '') out += '\n';
      else {
        if (out && !out.endsWith('\n')) out += ' ';
        out += c;
      }
    }
    return chomp === 'strip' ? out.replace(/\n+$/, '') : out;
  }

  function readQuotedMultiline(firstLine, quoteChar, baseIndent) {
    let acc = firstLine;
    while (i < lines.length) {
      const ind = indentOf(lines[i]);
      const trimmed = lines[i].trim();
      if (trimmed === '') { acc += '\n'; i++; continue; }
      if (ind <= baseIndent) break;
      acc += ' ' + trimmed;
      i++;
      if (trimmed.endsWith(quoteChar) && !(quoteChar === "'" && trimmed.endsWith("''") && !trimmed.endsWith("'''"))) break;
    }
    return parseYamlScalar(acc);
  }

  function parseNode(minIndent) {
    skipEmpty();
    if (i >= lines.length) return null;
    const ind = indentOf(lines[i]);
    if (ind < minIndent) return null;
    const trimmed = lines[i].slice(ind);
    if (trimmed === '-' || trimmed.startsWith('- ')) return parseSeq(ind);
    return parseMap(ind);
  }

  function parseSeq(seqIndent) {
    const arr = [];
    while (i < lines.length) {
      skipEmpty();
      if (i >= lines.length) break;
      const ind = indentOf(lines[i]);
      if (ind < seqIndent) break;
      if (ind !== seqIndent) break;
      const rest = lines[i].slice(ind);
      if (rest !== '-' && !rest.startsWith('- ')) break;
      const afterDash = rest === '-' ? '' : rest.slice(2);
      i++;
      if (afterDash.trim() === '') {
        arr.push(parseNode(seqIndent + 1));
        continue;
      }
      if (/^[>|][+-]?$/.test(afterDash.trim())) {
        arr.push(readBlockScalar(afterDash.trim(), seqIndent));
        continue;
      }
      const kv = splitYamlKeyVal(afterDash);
      if (kv && !afterDash.trim().startsWith('{') && !afterDash.trim().startsWith('[')) {
        const obj = {};
        const itemIndent = seqIndent + 2;
        if (kv.val === '') {
          obj[kv.key] = parseNode(itemIndent + 1);
        } else if (/^[>|][+-]?$/.test(kv.val)) {
          obj[kv.key] = readBlockScalar(kv.val, itemIndent);
        } else if ((kv.val.startsWith("'") && !kv.val.endsWith("'")) || (kv.val.startsWith('"') && !kv.val.endsWith('"'))) {
          obj[kv.key] = readQuotedMultiline(kv.val, kv.val[0], itemIndent);
        } else {
          obj[kv.key] = parseYamlScalar(kv.val);
        }
        // Read remaining keys belonging to this sequence-item map
        while (i < lines.length) {
          skipEmpty();
          if (i >= lines.length) break;
          const kInd = indentOf(lines[i]);
          if (kInd < itemIndent) break;
          if (kInd === itemIndent) {
            const kRest = lines[i].slice(kInd);
            if (kRest === '-' || kRest.startsWith('- ')) break;
            const kv2 = splitYamlKeyVal(kRest);
            if (!kv2) { i++; break; }
            i++;
            if (kv2.val === '') obj[kv2.key] = parseNode(kInd + 1);
            else if (/^[>|][+-]?$/.test(kv2.val)) obj[kv2.key] = readBlockScalar(kv2.val, kInd);
            else if ((kv2.val.startsWith("'") && (kv2.val.length === 1 || !kv2.val.endsWith("'"))) || (kv2.val.startsWith('"') && (kv2.val.length === 1 || !kv2.val.endsWith('"')))) {
              obj[kv2.key] = readQuotedMultiline(kv2.val, kv2.val[0], kInd);
            } else {
              obj[kv2.key] = parseYamlScalar(kv2.val);
            }
          } else {
            break;
          }
        }
        arr.push(obj);
        continue;
      }
      if ((afterDash.trim().startsWith("'") && !afterDash.trim().endsWith("'")) || (afterDash.trim().startsWith('"') && !afterDash.trim().endsWith('"'))) {
        arr.push(readQuotedMultiline(afterDash.trim(), afterDash.trim()[0], seqIndent));
      } else {
        arr.push(parseYamlScalar(afterDash));
      }
    }
    return arr;
  }

  function parseMap(mapIndent) {
    const obj = {};
    while (i < lines.length) {
      skipEmpty();
      if (i >= lines.length) break;
      const ind = indentOf(lines[i]);
      if (ind < mapIndent) break;
      if (ind > mapIndent) { i++; continue; }
      const rest = lines[i].slice(ind);
      if (rest === '-' || rest.startsWith('- ')) break;
      const kv = splitYamlKeyVal(rest);
      if (!kv) { i++; continue; }
      i++;
      if (kv.val === '') {
        skipEmpty();
        if (i < lines.length && indentOf(lines[i]) > mapIndent) {
          obj[kv.key] = parseNode(mapIndent + 1);
        } else if (i < lines.length && indentOf(lines[i]) === mapIndent && (lines[i].slice(mapIndent).startsWith('- ') || lines[i].slice(mapIndent) === '-')) {
          obj[kv.key] = parseSeq(mapIndent);
        } else {
          obj[kv.key] = null;
        }
      } else if (/^[>|][+-]?$/.test(kv.val)) {
        obj[kv.key] = readBlockScalar(kv.val, mapIndent);
      } else if ((kv.val.startsWith("'") && (kv.val.length === 1 || !kv.val.endsWith("'"))) || (kv.val.startsWith('"') && (kv.val.length === 1 || !kv.val.endsWith('"')))) {
        obj[kv.key] = readQuotedMultiline(kv.val, kv.val[0], mapIndent);
      } else {
        // Handle plain multiline scalars folded in Foundry YAML
        let valStr = kv.val;
        if (!valStr.startsWith('[') && !valStr.startsWith('{') && !valStr.startsWith("'") && !valStr.startsWith('"')) {
          while (i < lines.length) {
            const nxt = lines[i];
            if (nxt.trim() === '') break;
            const nInd = indentOf(nxt);
            if (nInd <= mapIndent) break;
            const nRest = nxt.slice(nInd);
            if (nRest.startsWith('- ') || splitYamlKeyVal(nRest)) break;
            valStr += ' ' + nRest.trim();
            i++;
          }
        }
        obj[kv.key] = parseYamlScalar(valStr);
      }
    }
    return obj;
  }

  return parseNode(0) || {};
}

// ---------------------------------------------------------------------------
// Helpers: hashing, slugging, HTML/Foundry scrubbing, PI check
// ---------------------------------------------------------------------------
function sha256Hex(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}

function stableJson(obj) {
  if (obj === null || typeof obj !== 'object') return JSON.stringify(obj);
  if (Array.isArray(obj)) return '[' + obj.map(stableJson).join(',') + ']';
  const keys = Object.keys(obj).sort();
  return '{' + keys.map(k => JSON.stringify(k) + ':' + stableJson(obj[k])).join(',') + '}';
}

function recordContentHash(rawObj) {
  const clean = {
    _id: rawObj._id,
    name: rawObj.name,
    type: rawObj.type,
    system: rawObj.system || {}
  };
  return sha256Hex(stableJson(clean));
}

function slugify(name) {
  return String(name || 'entry')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'entry';
}

function decodeHtmlEntities(s) {
  return String(s || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/â€“|–/g, '-')
    .replace(/â€”|—/g, ' - ')
    .replace(/â€™|’/g, "'")
    .replace(/â€œ|â€\x9d|“|”/g, '"')
    .replace(/âˆš|√/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/\uD83C\uDFB2/g, '');
}

function scrubFoundryText(raw, resolveEmbedFn = null) {
  let s = String(raw || '');
  // Replace Foundry inline enrichers cleanly with readable plain text
  s = s.replace(/@Embed\[([^\]]+)\]/gi, (_, inner) => {
    const m = String(inner).match(/Compendium\.pf1\.[^.\s]+\.(?:Item\.)?([A-Za-z0-9]+)/i);
    if (m && typeof resolveEmbedFn === 'function') {
      const resolved = resolveEmbedFn(m[1]);
      if (resolved) return resolved;
    }
    return '';
  });
  s = s.replace(/@Condition\[([^;\]]+)(?:;[^\]]*)?\]/gi, '$1');
  s = s.replace(/@Skill\[([^;\]]+)(?:;[^\]]*)?\]/gi, (_, sk) => {
    const mapped = PF1_SKILL_MAP[String(sk || '').trim().toLowerCase()] || String(sk || '').trim();
    return mapped.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  });
  s = s.replace(/@Source\[[^\]]+\]/gi, '');
  s = s.replace(/@UUID\[[^\]]+\]\{([^}]+)\}/gi, '$1');
  s = s.replace(/@UUID\[[^\]]+\]/gi, '');
  s = s.replace(/@Compendium\[[^\]]+\]\{([^}]+)\}/gi, '$1');
  s = s.replace(/@Compendium\[[^\]]+\]/gi, '');
  s = s.replace(/Compendium\.pf1\.[a-zA-Z0-9_.-]+/gi, '');
  s = s.replace(/\[\[\/r(?:oll)?\s+([^\]]+)\]\](?:\{([^}]+)\})?/gi, (_, expr, lbl) => {
    if (lbl) return lbl;
    const cleaned = String(expr)
      .replace(/sizeRoll\([^)]*\)/gi, 'weapon damage')
      .replace(/@[a-zA-Z0-9_.]+/g, 'level')
      .trim();
    return cleaned || 'roll';
  });
  s = s.replace(/\[\[([^\]]+)\]\]/g, (_, expr) => {
    const t = String(expr).replace(/@[a-zA-Z0-9_.]+/g, 'level').replace(/sizeRoll\([^)]*\)/gi, 'damage').trim();
    return t;
  });
  s = s.replace(/sizeRoll\([^)]*\)/gi, '');
  s = s.replace(/<existing formula>/gi, '');
  s = s.replace(/@(?:abilities|attributes|classes|class|cl|item|resources|skills|saves|details|source)\.[a-zA-Z0-9_.]+/gi, '');
  s = s.replace(/<br\s*\/?>/gi, ' ');
  s = s.replace(/<\/(?:p|div|li|h[1-6]|tr)>/gi, ' ');
  s = s.replace(/<[^>]+>/g, '');
  s = decodeHtmlEntities(s);
  s = s.replace(/\s+/g, ' ').trim();
  // Remove any leftover forbidden tokens
  s = s.replace(/@UUID|@Compendium|@Embed|@Condition|@Skill|@Source|Compendium\.pf1|\[\[\/r|@abilities\.|@attributes\.|sizeRoll\(|<existing formula>/gi, '').replace(/\s+/g, ' ').trim();
  return s;
}

function truncateText(s, maxLen = 220) {
  const t = String(s || '').trim();
  if (t.length <= maxLen) return t;
  const cut = t.slice(0, maxLen).replace(/\s+\S*$/, '').trim();
  return (cut || t.slice(0, maxLen)).replace(/[.,;:]+$/, '') + '…';
}

function walkYamlFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const ent of entries) {
    const fp = path.join(dir, ent.name);
    if (ent.isDirectory()) walkYamlFiles(fp, out);
    else if (ent.name.endsWith('.yaml') || ent.name.endsWith('.yml')) out.push(fp);
  }
  return out;
}

function getAllowedSourceIds(doc) {
  const srcs = doc?.system?.sources;
  if (!Array.isArray(srcs)) return [];
  const hits = [];
  for (const s of srcs) {
    const id = String(s?.id || '').trim().toUpperCase();
    if (ALLOWED_BOOKS.has(id) && !hits.includes(id)) hits.push(id);
  }
  return hits;
}

function formatSourceLabel(allowedIds) {
  const order = ['PZO1110', 'PZO1115', 'PZO1112'];
  const picked = order.find(id => allowedIds.includes(id)) || allowedIds[0] || 'PZO1110';
  return `PF1e ${ALLOWED_BOOK_ABBREV[picked] || 'CRB'} (${picked})`;
}

function isPiClean(text) {
  return !GOLARION_PI_PATTERN.test(String(text || ''));
}

function makeUniqueId(baseId, usedIds, foundryId) {
  if (!usedIds.has(baseId)) {
    usedIds.add(baseId);
    return baseId;
  }
  const suff = slugify(foundryId).slice(0, 6) || '2';
  let cand = `${baseId}-${suff}`;
  let n = 2;
  while (usedIds.has(cand)) { cand = `${baseId}-${n++}`; }
  usedIds.add(cand);
  return cand;
}

// ---------------------------------------------------------------------------
// PF1 Foundry Change / Skill / Target Mappers -> Pure Canonical V3
// ---------------------------------------------------------------------------
const PF1_SKILL_MAP = {
  acr: 'acrobatics', acrobatics: 'acrobatics',
  apr: 'appraise', appraise: 'appraise',
  blf: 'bluff', bluff: 'bluff',
  clm: 'climb', climb: 'climb',
  crf: 'craft', craft: 'craft',
  dip: 'diplomacy', diplomacy: 'diplomacy',
  dev: 'disable-device', disableDevice: 'disable-device', 'disable device': 'disable-device',
  dis: 'disguise', disguise: 'disguise',
  esc: 'escape-artist', escapeArtist: 'escape-artist', 'escape artist': 'escape-artist',
  fly: 'fly',
  han: 'handle-animal', handleAnimal: 'handle-animal', 'handle animal': 'handle-animal',
  hea: 'heal', heal: 'heal',
  int: 'intimidate', intimidate: 'intimidate',
  kar: 'knowledge-arcana', 'knowledge.arcana': 'knowledge-arcana',
  kdu: 'knowledge-dungeoneering', 'knowledge.dungeoneering': 'knowledge-dungeoneering',
  ken: 'knowledge-engineering', 'knowledge.engineering': 'knowledge-engineering',
  kge: 'knowledge-geography', 'knowledge.geography': 'knowledge-geography',
  khi: 'knowledge-history', 'knowledge.history': 'knowledge-history',
  klo: 'knowledge-local', 'knowledge.local': 'knowledge-local',
  kna: 'knowledge-nature', 'knowledge.nature': 'knowledge-nature',
  kno: 'knowledge-nobility', 'knowledge.nobility': 'knowledge-nobility',
  kpl: 'knowledge-planes', 'knowledge.planes': 'knowledge-planes',
  kre: 'knowledge-religion', 'knowledge.religion': 'knowledge-religion',
  lin: 'linguistics', linguistics: 'linguistics',
  per: 'perception', perception: 'perception',
  prf: 'perform', perform: 'perform',
  pro: 'profession', profession: 'profession',
  rid: 'ride', ride: 'ride',
  sen: 'sense-motive', senseMotive: 'sense-motive', 'sense motive': 'sense-motive',
  slt: 'sleight-of-hand', sleightOfHand: 'sleight-of-hand', 'sleight of hand': 'sleight-of-hand',
  spl: 'spellcraft', spellcraft: 'spellcraft',
  ste: 'stealth', stealth: 'stealth',
  sur: 'survival', survival: 'survival',
  swm: 'swim', swim: 'swim',
  umd: 'use-magic-device', useMagicDevice: 'use-magic-device', 'use magic device': 'use-magic-device'
};

const PF1_BTYPE_MAP = {
  untyped: 'Untyped',
  enhancement: 'Enhancement', enh: 'Enhancement',
  morale: 'Morale',
  luck: 'Luck',
  insight: 'Insight',
  sacred: 'Sacred',
  profane: 'Profane',
  competence: 'Competence',
  circumstance: 'Circumstance',
  dodge: 'Dodge',
  deflection: 'Deflection',
  natural: 'Natural Armor', nac: 'Natural Armor',
  armor: 'Armor',
  shield: 'Shield',
  racial: 'Racial',
  resistance: 'Resistance', resist: 'Resistance',
  alchemical: 'Alchemical',
  size: 'Size',
  trait: 'Trait',
  penalty: 'Penalty'
};

function mapFoundryTarget(rawTarget) {
  const t = String(rawTarget || '').trim();
  const map = {
    str: 'str', dex: 'dex', con: 'con', int: 'int', wis: 'wis', cha: 'cha',
    init: 'initiative',
    ac: 'ac.total', aac: 'ac.armor', sac: 'ac.shield', nac: 'ac.natural',
    allSavingThrows: 'save.all', fort: 'save.fort', ref: 'save.ref', will: 'save.will',
    attack: 'atk.all', mattack: 'atk.melee', rattack: 'atk.ranged',
    wdamage: 'dmg.all', mdamage: 'dmg.melee', rdamage: 'dmg.ranged',
    cmb: 'cmb', cmd: 'cmd',
    allSpeeds: 'speed.land', landSpeed: 'speed.land', swimSpeed: 'speed.swim', climbSpeed: 'speed.climb', flySpeed: 'speed.fly', burrowSpeed: 'speed.burrow',
    mhp: 'hp.max',
    sr: 'sr',
    concentration: 'concentration',
    skills: 'skill.all'
  };
  if (map[t]) return map[t];
  if (t.startsWith('skill.')) {
    const skKey = t.slice(6);
    if (PF1_SKILL_MAP[skKey]) return 'skill.' + PF1_SKILL_MAP[skKey];
  }
  return null;
}

function rewriteClampToMinMax(expr) {
  let s = String(expr || '');
  let safety = 0;
  while (/\bclamp\s*\(/i.test(s) && safety++ < 16) {
    const m = s.match(/\bclamp\s*\(/i);
    if (!m) break;
    const start = m.index;
    const openIdx = start + m[0].length - 1;
    let depth = 1;
    let i = openIdx + 1;
    const args = [];
    let argStart = i;
    while (i < s.length && depth > 0) {
      const ch = s[i];
      if (ch === '(') depth++;
      else if (ch === ')') {
        depth--;
        if (depth === 0) args.push(s.slice(argStart, i).trim());
      } else if (ch === ',' && depth === 1) {
        args.push(s.slice(argStart, i).trim());
        argStart = i + 1;
      }
      i++;
    }
    if (depth !== 0 || args.length !== 3) return null;
    const [val, lo, hi] = args;
    s = s.slice(0, start) + `min(${hi}, max(${lo}, ${val}))` + s.slice(i);
  }
  return s;
}

function normalizeClFormula(rawFormula) {
  const raw = String(rawFormula ?? '').trim();
  if (!raw || /^-?\d+$/.test(raw)) return null;
  const withCl = raw.replace(/@item\.level\b/g, '@cl');
  if (/@(?!cl\b)/i.test(withCl)) return null;
  const stripped = withCl.replace(/@cl\b/g, '').replace(/\b(?:floor|ceil|min|max|clamp)\b/gi, '');
  if (!/^[\d\s+\-*/(),.]+$/.test(stripped) || /[A-Za-z_]/.test(stripped)) return null;
  let depth = 0;
  for (let i = 0; i < withCl.length; i++) {
    if (withCl[i] === '(') depth++;
    else if (withCl[i] === ')') {
      depth--;
      if (depth < 0) return null;
    }
  }
  if (depth !== 0) return null;
  const rewritten = rewriteClampToMinMax(withCl);
  if (!rewritten || /\bclamp\b/i.test(rewritten)) return null;
  return rewritten.replace(/\s+/g, ' ').trim();
}

function translateFoundryChanges(changes, entryId, opts = {}) {
  const effects = [];
  const allowClFormulas = Boolean(opts.allowClFormulas);
  const arr = Array.isArray(changes)
    ? changes
    : (changes && typeof changes === 'object' ? Object.values(changes) : []);
  arr.forEach((ch, idx) => {
    if (!ch || typeof ch !== 'object') return;
    const rawTgt = String(ch.target || ch.subTarget || '').trim();
    const rawType = String(ch.type || 'untyped').trim().toLowerCase();
    const op = String(ch.operator || 'add').toLowerCase();
    if (rawTgt === 'spellResist' ? op !== 'set' : op !== 'add') return;

    const rawF = String(ch.formula ?? '').trim();
    const isFlatInt = /^-?\d+$/.test(rawF);
    let val = null;
    let formula = null;
    if (isFlatInt) {
      val = Number(rawF);
      if (!Number.isFinite(val) || val === 0) return;
    } else if (allowClFormulas) {
      formula = normalizeClFormula(rawF);
      if (!formula) return;
    } else {
      return;
    }

    if (rawTgt === 'spellResist') {
      effects.push({
        id: `${entryId}-ef-${idx + 1}`,
        type: 'defense',
        sr: formula || String(val)
      });
      return;
    }

    let canon = mapFoundryTarget(rawTgt);
    let btype = PF1_BTYPE_MAP[rawType] || 'Untyped';
    if (rawTgt === 'aac' && rawType === 'base') {
      canon = 'ac.armor';
      btype = 'Armor';
    } else if (rawTgt === 'aac' && rawType === 'enh') {
      canon = 'ac.armor';
      btype = 'Armor Enhancement';
    } else if (rawTgt === 'sac' && rawType === 'base') {
      canon = 'ac.shield';
      btype = 'Shield';
    } else if (rawTgt === 'sac' && rawType === 'enh') {
      canon = 'ac.shield';
      btype = 'Shield Enhancement';
    } else if (rawTgt === 'nac' && rawType === 'enh') {
      canon = 'ac.natural';
      btype = 'Natural Armor Enhancement';
    } else if (rawTgt === 'ac' && rawType === 'deflection') {
      canon = 'ac.deflection';
      btype = 'Deflection';
    } else if (rawType === 'haste') {
      if (rawTgt === 'ac') { canon = 'ac.dodge'; btype = 'Dodge'; }
      else if (rawTgt === 'ref') { canon = 'save.ref'; btype = 'Dodge'; }
      else if (rawTgt === 'attack') { canon = 'atk.all'; btype = 'Untyped'; }
      else return;
    } else if (rawType === 'base') {
      if (canon === 'ac.natural') {
        btype = 'Natural Armor';
      } else if (canon && canon.startsWith('speed.')) {
        btype = 'Untyped';
      } else {
        return;
      }
    }

    if (!canon) return;
    if (formula) {
      effects.push({
        id: `${entryId}-ef-${idx + 1}`,
        type: 'stat',
        targets: [canon],
        mode: 'formula',
        value: 0,
        formula,
        btype
      });
    } else {
      effects.push({
        id: `${entryId}-ef-${idx + 1}`,
        type: 'stat',
        targets: [canon],
        mode: 'flat',
        value: val,
        btype
      });
    }
  });
  return effects;
}

function mapClassSkills(list) {
  const out = [];
  const raw = Array.isArray(list) ? list : [];
  for (const s of raw) {
    const k = String(s || '').trim();
    if (k === 'knowledge') {
      ['knowledge-arcana', 'knowledge-dungeoneering', 'knowledge-engineering', 'knowledge-geography', 'knowledge-history', 'knowledge-local', 'knowledge-nature', 'knowledge-nobility', 'knowledge-planes', 'knowledge-religion'].forEach(kk => {
        if (!out.includes(kk)) out.push(kk);
      });
      continue;
    }
    if (k === 'artistry' || k === 'lore') continue; // Background/Unchained optional skills
    const mapped = PF1_SKILL_MAP[k] || PF1_SKILL_MAP[k.toLowerCase()];
    if (mapped && !out.includes(mapped)) out.push(mapped);
  }
  return out;
}

function mapBabProg(v) {
  const k = String(v || 'med').toLowerCase();
  if (k === 'high' || k === 'full') return { key: 'high', canon: 'full' };
  if (k === 'low' || k === 'poor') return { key: 'low', canon: 'poor' };
  return { key: 'med', canon: 'three-quarter' };
}

function mapSaveProg(v) {
  const k = String(v || 'low').toLowerCase();
  return (k === 'high' || k === 'good') ? 'good' : 'poor';
}

function mapBodySlot(rawSlot, subType) {
  const k = String(rawSlot || '').trim().toLowerCase();
  const st = String(subType || '').trim().toLowerCase();
  const m = {
    head: 'Head',
    headband: 'Headband',
    eyes: 'Eyes',
    neck: 'Neck',
    shoulders: 'Shoulders',
    body: 'Body',
    chest: 'Chest',
    belt: 'Belt',
    wrists: 'Wrists',
    hands: 'Hands',
    feet: 'Feet',
    armor: 'Armor',
    shield: 'Off Hand',
    ring: 'Ring 1',
    slotless: 'Slotless'
  };
  if (m[k]) return m[k];
  if (st === 'armor') return 'Armor';
  if (st === 'shield') return 'Off Hand';
  return 'Slotless';
}

function inferKnownSource(className, casting) {
  const low = String(className || '').toLowerCase();
  if (low === 'wizard' || low === 'witch' || low === 'alchemist') return 'spellbook';
  if (low === 'cleric' || low === 'druid' || low === 'paladin' || low === 'ranger' || low === 'antipaladin' || low === 'adept') return 'fullList';
  if (low === 'sorcerer' || low === 'bard' || low === 'oracle' || low === 'summoner' || low === 'inquisitor') return 'knownList';
  if (casting?.type === 'prepared' && casting?.spells === 'arcane') return 'spellbook';
  if (casting?.type === 'prepared') return 'fullList';
  return 'knownList';
}

function splitPf1SpellClasses(rawLearned) {
  const out = {};
  const list = [];
  if (!rawLearned || typeof rawLearned !== 'object') return { map: out, list };
  for (const [k, v] of Object.entries(rawLearned)) {
    const lvl = Number(v);
    if (!Number.isFinite(lvl) || lvl < 0 || lvl > 9) continue;
    const raw = String(k || '').trim();
    if (!raw) continue;
    // Split combined PF1 lists explicitly per Roadmap §4 (`Cleric/Oracle` & `Sorcerer/Wizard`)
    const parts = raw.split('/').map(p => p.trim()).filter(Boolean);
    for (const p of parts) {
      let cName = p.charAt(0).toUpperCase() + p.slice(1);
      if (/^sorc/i.test(p)) cName = 'Sorcerer';
      else if (/^wiz/i.test(p)) cName = 'Wizard';
      else if (/^cler/i.test(p)) cName = 'Cleric';
      else if (/^orac/i.test(p)) cName = 'Oracle';
      else if (/^anti/i.test(p)) cName = 'Antipaladin';
      if (!ALLOWED_PC_AND_NPC_CLASSES.has(cName)) continue;
      if (out[cName] === undefined || lvl < out[cName]) out[cName] = lvl;
    }
  }
  for (const c of Object.keys(out).sort()) list.push({ class: c, level: out[c] });
  return { map: out, list };
}

function mapSpellSchool(raw) {
  const m = {
    abj: 'Abjuration', con: 'Conjuration', div: 'Divination', enc: 'Enchantment',
    evo: 'Evocation', ill: 'Illusion', nec: 'Necromancy', trs: 'Transmutation', uni: 'Universal'
  };
  const k = String(raw || '').toLowerCase().trim();
  return m[k] || (k ? k.charAt(0).toUpperCase() + k.slice(1) : 'Universal');
}

function mapActivationAction(type) {
  const k = String(type || 'standard').toLowerCase();
  if (k === 'swift') return 'Swift';
  if (k === 'immediate') return 'Immediate';
  if (k === 'move') return 'Move';
  if (k === 'free') return 'Free';
  if (k === 'full' || k === 'full-round') return 'Full-Round';
  if (k === 'passive') return 'Passive';
  return 'Standard';
}

function mapDurationCode(units) {
  const u = String(units || '').toLowerCase();
  if (u === 'inst') return 'instant';
  if (u === 'perm') return 'permanent';
  if (u === 'round') return 'roundLvl';
  if (u === 'minute') return 'minLvl';
  if (u === 'hour') return 'hourLvl';
  if (u === 'day') return 'dayLvl';
  if (u === 'spec') return 'special';
  return 'instant';
}

function mapSizeLabel(raw) {
  const m = { fine: 'Fine', dim: 'Diminutive', tiny: 'Tiny', sm: 'Small', med: 'Medium', lg: 'Large', huge: 'Huge', grg: 'Gargantuan', col: 'Colossal' };
  const k = String(raw || 'med').toLowerCase().trim();
  return m[k] || (k.charAt(0).toUpperCase() + k.slice(1));
}

// ---------------------------------------------------------------------------
// Bestiary 1 (`PFRPG Bestiary`) HTML Statblock Parser -> Pure V3 Monster Chassis
// ---------------------------------------------------------------------------
function parseBestiary1Statblock(doc, usedIds) {
  const page = Array.isArray(doc.pages) && doc.pages[0] ? doc.pages[0] : null;
  const html = String(page?.text?.content || '');
  const srcMatch = html.match(/<strong>Source\s*<\/strong>([^<]+)/i);
  const srcStr = srcMatch ? srcMatch[1].replace(/\s+/g, ' ').trim() : '';
  if (!/^PFRPG Bestiary$/i.test(srcStr)) return null;

  const cleanName = decodeHtmlEntities(String(doc.name || '').replace(/\s*\(CR\s+[^)]+\)\s*$/i, '').trim());
  if (!cleanName || !isPiClean(cleanName)) return null;
  const plain = scrubFoundryText(html);
  if (!isPiClean(plain)) return null;

  const id = makeUniqueId(`mst-${slugify(cleanName)}`, usedIds, doc._id || cleanName);
  const crMatch = plain.match(/\bCR\s+(\d+(?:\/\d+)?)/i) || String(doc.name || '').match(/CR\s+(\d+(?:\/\d+)?)/i);
  const crStr = crMatch ? crMatch[1] : '1';
  const crNum = crStr.includes('/') ? Number(crStr.split('/')[0]) / Number(crStr.split('/')[1]) : Number(crStr);

  // Alignment, Size, Creature Type, Subtypes (handles missing closing ')' & Homunculus 'Any alignment (same as creator)')
  const typeMatch = plain.match(/\b(LG|LN|LE|NG|N|NE|CG|CN|CE|Lawful Good|Lawful Neutral|Lawful Evil|Neutral Good|Neutral Evil|Chaotic Good|Chaotic Neutral|Chaotic Evil|Any alignment(?:\s*\([^)]*\))?)\s+(Fine|Diminutive|Tiny|Small|Medium|Large|Huge|Gargantuan|Colossal)\s+([a-zA-Z ]+?)(?:\s*\(([^)]*?)\)?)?(?=\s+Init\b)/i);
  const alignment = typeMatch ? (typeMatch[1].trim().replace(/\s*\(.*\)$/, '').replace(/^Any alignment$/i, 'Any')) : 'N';
  const size = typeMatch ? typeMatch[2].trim() : 'Medium';
  const creatureTypeRaw = typeMatch ? typeMatch[3].trim() : 'Magical Beast';
  const creatureType = creatureTypeRaw.replace(/\b\w/g, c => c.toUpperCase());
  const subtypes = typeMatch && typeMatch[4] ? typeMatch[4].split(',').map(x => x.trim()).filter(Boolean) : [];

  const initMatch = plain.match(/\bInit\s*([+-]?\d+)/i);
  const init = initMatch ? Number(initMatch[1]) : 0;

  const acMatch = plain.match(/\bAC\s*(\d+),\s*touch\s*(\d+),\s*f\s*lat[\s-]*footed\s*(\d+),?\s*(?:\(([^)]+)\))?/i);
  const acDetails = acMatch && acMatch[4] ? acMatch[4] : '';
  const grabAcPart = (re) => { const m = acDetails.match(re); return m ? Number(m[1]) : 0; };
  const ac = {
    total: acMatch ? Number(acMatch[1]) : 10,
    touch: acMatch ? Number(acMatch[2]) : 10,
    flatFooted: acMatch ? Number(acMatch[3]) : 10,
    naturalArmor: grabAcPart(/([+-]\d+)\s+natural/i),
    armor: grabAcPart(/([+-]\d+)\s+armor/i),
    shield: grabAcPart(/([+-]\d+)\s+shield/i),
    deflection: grabAcPart(/([+-]\d+)\s+deflection/i),
    size: grabAcPart(/([+-]\d+)\s+size/i)
  };

  const hpOuter = plain.match(/\bhp\s*(\d+)\s*\(([^)]+)\)/i);
  const hpDiceM = hpOuter ? hpOuter[2].match(/(\d+)\s*(d\d+)\s*([+-]\s*\d+)?/i) : null;
  const hpBonusClean = hpDiceM && hpDiceM[3] ? Number(hpDiceM[3].replace(/\s+/g, '')) : 0;
  const hitDice = {
    count: hpDiceM ? Number(hpDiceM[1]) : 1,
    die: hpDiceM ? hpDiceM[2].toLowerCase() : 'd8',
    bonusHp: hpBonusClean,
    avgHp: hpOuter ? Number(hpOuter[1]) : 5,
    formula: hpDiceM ? `${hpDiceM[1]}${hpDiceM[2].toLowerCase()}${hpBonusClean > 0 ? '+' + hpBonusClean : (hpBonusClean < 0 ? String(hpBonusClean) : '')}` : '1d8'
  };

  const fortM = plain.match(/\bFort\s*([+-]?\d+)/i);
  const refM = plain.match(/\bRef\s*([+-]?\d+)/i);
  const willM = plain.match(/\bWill\s*([+-]?\d+)/i);
  const saves = {
    fort: fortM ? Number(fortM[1]) : 0,
    ref: refM ? Number(refM[1]) : 0,
    will: willM ? Number(willM[1]) : 0
  };

  const spdM = plain.match(/\b(?:Speed|Spd)\s*([\s\S]+?)(?=\s+(?:Melee|Ranged|Space|Special Attacks|Spell-Like|Spells|STATISTICS|DEFENSE)\b)/i);
  const spdStr = spdM ? spdM[1] : '30 ft.';
  const grabSpd = (re) => { const m = spdStr.match(re); return m ? Number(m[1]) : 0; };
  const flyManM = spdStr.match(/fly\s+\d+\s*ft\.\s*\(([^)]+)\)/i);
  const rawLand = grabSpd(/^(\d+)\s*ft\./i);
  const flySpd = grabSpd(/fly\s+(\d+)\s*ft\./i);
  const swimSpd = grabSpd(/swim\s+(\d+)\s*ft\./i);
  const climbSpd = grabSpd(/climb\s+(\d+)\s*ft\./i);
  const burrowSpd = grabSpd(/burrow\s+(\d+)\s*ft\./i);
  const hasAnySpeed = rawLand > 0 || flySpd > 0 || swimSpd > 0 || climbSpd > 0 || burrowSpd > 0;
  const speeds = {
    land: hasAnySpeed ? rawLand : 30,
    fly: flySpd,
    flyManeuverability: flyManM ? flyManM[1].trim() : null,
    swim: swimSpd,
    climb: climbSpd,
    burrow: burrowSpd
  };

  const statNum = (k) => {
    const m = plain.match(new RegExp(`\\b${k}\\s+(\\d+|-)\\b`, 'i'));
    if (!m || m[1] === '-') return null;
    return Number(m[1]);
  };
  const abilities = {
    str: statNum('Str'),
    dex: statNum('Dex'),
    con: statNum('Con'),
    int: statNum('Int'),
    wis: statNum('Wis'),
    cha: statNum('Cha')
  };

  const babM = plain.match(/\bBase Atk\s*([+-]?\d+)/i);
  const cmbM = plain.match(/\bCMB\s*([+-]?\d+)/i);
  const cmdM = plain.match(/\bCMD\s*(\d+)/i);
  const srM = plain.match(/\bSR\s*(\d+)/i);
  // Case-sensitive DR match requiring whitespace + digits/bypass so prose words ("dragon", "draws", "drow") never match
  const drM = plain.match(/\bDR\s+(\d+\/[a-zA-Z0-9 ,\-]+?)(?=\s*[;]|(?:\s+(?:Immune|Resist|SR|Weaknesses|OFFENSE)\b)|$)/);
  const envM = plain.match(/\bEnvironment\s*([^;]+?)(?=\s+Organization\b)/i);
  const spaceM = plain.match(/\bSpace\s*(\d+)\s*ft\./i);
  const reachM = plain.match(/\bReach\s*(\d+)\s*ft\./i);
  const sensesM = plain.match(/\bSenses\s*([^;]+?)(?=\s+(?:Aura|Perception|DEFENSE)\b)/i);
  const meleeM = plain.match(/\bMelee\s*([^;]+?)(?=\s+(?:Ranged|Space|Special Attacks|Spell-Like|Spells|STATISTICS)\b)/i);
  const rangedM = plain.match(/\bRanged\s*([^;]+?)(?=\s+(?:Space|Special Attacks|Spell-Like|Spells|STATISTICS)\b)/i);

  const attacks = [];
  if (meleeM && meleeM[1].trim()) {
    attacks.push({ mode: 'melee', summary: meleeM[1].trim().slice(0, 200) });
  }
  if (rangedM && rangedM[1].trim()) {
    attacks.push({ mode: 'ranged', summary: rangedM[1].trim().slice(0, 200) });
  }

  return {
    schemaVersion: 3,
    ruleset: 'pf1',
    id,
    blueprint: 'monster',
    name: cleanName,
    type: 'Monster',
    category: creatureType,
    source: 'PF1e B1 (PZO1112)',
    cr: crStr,
    monster: {
      size,
      creatureType,
      subtypes,
      alignment,
      environment: envM ? envM[1].trim().slice(0, 120) : 'Any',
      cr: crStr,
      crNumeric: Number.isFinite(crNum) ? crNum : 1,
      levelAdjustment: null,
      hitDice,
      init,
      speeds,
      ac,
      bab: babM ? Number(babM[1]) : 0,
      cmb: cmbM ? Number(cmbM[1]) : 0,
      cmd: cmdM ? Number(cmdM[1]) : 10,
      saves,
      abilities,
      space: spaceM ? Number(spaceM[1]) : 5,
      reach: reachM ? Number(reachM[1]) : 5,
      senses: sensesM ? sensesM[1].trim().slice(0, 200) : '',
      dr: drM ? drM[1].trim().slice(0, 80) : null,
      sr: srM ? Number(srM[1]) : 0,
      attacks
    },
    effects: [],
    shortDescription: truncateText(`${size} ${creatureType} (CR ${crStr}) — ${hitDice.avgHp} hp, AC ${ac.total}, CMB ${cmbM ? cmbM[1] : '+0'}, CMD ${cmdM ? cmdM[1] : '10'}.`, 200),
    text: truncateText(plain, 900)
  };
}

// ---------------------------------------------------------------------------
// Curated PF1e Feature Pool Definitions attached to CRB + APG classes
// ---------------------------------------------------------------------------
const CLASS_FEATURE_POOLS = {
  Barbarian: [{ pool: 'rage_power', label: 'Rage Power', start: 2, every: 2 }],
  Rogue: [
    { pool: 'rogue_talent', label: 'Rogue Talent', start: 2, every: 2 },
    { pool: 'advanced_rogue_talent', label: 'Advanced Rogue Talent', start: 10, every: 2 }
  ],
  Witch: [
    { pool: 'hex', label: 'Hex', levels: [1, 2, 4, 6, 8, 10, 12, 14, 16, 18] },
    { pool: 'major_hex', label: 'Major Hex', start: 10, every: 2 },
    { pool: 'grand_hex', label: 'Grand Hex', start: 18, every: 2 }
  ],
  Alchemist: [{ pool: 'discovery', label: 'Alchemist Discovery', start: 2, every: 2 }],
  Oracle: [{ pool: 'revelation', label: 'Oracle Revelation', levels: [1, 3, 7, 11, 15, 19] }],
  Paladin: [{ pool: 'mercy', label: 'Mercy', start: 3, every: 3 }],
  Cavalier: [{ pool: 'order_ability', label: 'Order Ability', levels: [2, 8, 15] }]
};

function classifyPoolTag(cabName, tags, associations) {
  const lowTags = (Array.isArray(tags) ? tags : []).map(t => String(t || '').toLowerCase());
  const lowName = String(cabName || '').toLowerCase();
  const assoc = new Set((Array.isArray(associations) ? associations : []).map(a => String(a || '').toLowerCase()));
  if (lowTags.some(t => t.includes('advanced') && t.includes('rogue talent'))) return 'advanced_rogue_talent';
  if (lowTags.some(t => t.includes('rogue talent'))) return 'rogue_talent';
  if (lowTags.some(t => t.includes('rage power'))) return 'rage_power';
  if (lowTags.some(t => t.includes('grand hex'))) return 'grand_hex';
  if (lowTags.some(t => t.includes('major hex'))) return 'major_hex';
  if (lowTags.some(t => t === 'hex')) return 'hex';
  if (lowTags.some(t => t.includes('discovery') || t.includes('bomb discovery'))) return 'discovery';
  if (lowTags.some(t => t.includes('revelation') || t.includes('mystery'))) return 'revelation';
  if (lowTags.some(t => t.includes('order ability')) || (assoc.has('cavalier') && /\border\b/i.test(lowName))) return 'order_ability';
  if (assoc.has('paladin') && lowTags.some(t => t.includes('mercy'))) return 'mercy';
  return null;
}

// ---------------------------------------------------------------------------
// Curated Clean OGL APG Archetypes (PZO1115) — zero Paizo PI
// ---------------------------------------------------------------------------
function buildCuratedApgArchetypes(classByName) {
  const defs = [
    {
      id: 'arch-two-handed-fighter', name: 'Two-Handed Fighter', archetypeOf: 'cls-fighter',
      source: 'PF1e APG (PZO1115)',
      replaces: [
        { targetId: 'cab-bravery', level: 2 },
        { targetId: 'cab-armor-training', level: 3 },
        { targetId: 'cab-armor-training-heavy-armor', level: 7 },
        { targetId: 'cab-armor-mastery', level: 19 }
      ],
      alters: [{ targetId: 'cab-weapon-training', level: 5 }],
      shortDescription: 'Focuses Fighter training on devastating two-handed weapon strikes at the cost of Bravery and Armor Training.'
    },
    {
      id: 'arch-invulnerable-rager', name: 'Invulnerable Rager', archetypeOf: 'cls-barbarian',
      source: 'PF1e APG (PZO1115)',
      replaces: [{ targetId: 'cab-uncanny-dodge', level: 2 }, { targetId: 'cab-trap-sense', level: 3 }, { targetId: 'cab-improved-uncanny-dodge', level: 5 }, { targetId: 'cab-damage-reduction', level: 7 }],
      alters: [],
      shortDescription: 'Trades Uncanny Dodge and Trap Sense for heightened damage reduction (DR equal to half Barbarian level).'
    },
    {
      id: 'arch-scout', name: 'Scout', archetypeOf: 'cls-rogue',
      source: 'PF1e APG (PZO1115)',
      replaces: [{ targetId: 'cab-uncanny-dodge', level: 4 }, { targetId: 'cab-improved-uncanny-dodge', level: 8 }],
      alters: [],
      shortDescription: 'Mobile skirmisher who deals sneak attack damage when charging or moving more than 10 feet in a round.'
    },
    {
      id: 'arch-urban-ranger', name: 'Urban Ranger', archetypeOf: 'cls-ranger',
      source: 'PF1e APG (PZO1115)',
      replaces: [
        { targetId: 'cab-wild-empathy', level: 1 },
        { targetId: 'cab-favored-terrain', level: 3 },
        { targetId: 'cab-swift-tracker', level: 8 },
        { targetId: 'cab-camouflage', level: 12 },
        { targetId: 'cab-hide-in-plain-sight', level: 17 }
      ],
      alters: [{ targetId: 'cab-track', level: 1 }],
      shortDescription: 'Replaces wilderness travel features with city-focused tracking and crowd movement.'
    },
    {
      id: 'arch-weapon-master', name: 'Weapon Master', archetypeOf: 'cls-fighter',
      source: 'PF1e APG (PZO1115)',
      replaces: [
        { targetId: 'cab-bravery', level: 2 },
        { targetId: 'cab-armor-training', level: 3 },
        { targetId: 'cab-armor-training-heavy-armor', level: 7 },
        { targetId: 'cab-weapon-training', level: 5 },
        { targetId: 'cab-armor-mastery', level: 19 },
        { targetId: 'cab-weapon-mastery', level: 20 }
      ],
      alters: [],
      shortDescription: 'Specializes exclusively in a single chosen weapon type with accelerated Weapon Training bonuses.'
    }
  ];
  return defs.filter(d => classByName.has(d.archetypeOf.replace(/^cls-/, ''))).map(d => ({
    schemaVersion: 3,
    ruleset: 'pf1',
    id: d.id,
    blueprint: 'class',
    name: d.name,
    type: 'Class',
    subCategory: 'Archetype',
    category: 'Archetype',
    source: d.source,
    archetypeOf: d.archetypeOf,
    replaces: d.replaces,
    alters: d.alters,
    delay: {},
    features: {},
    effects: [],
    shortDescription: d.shortDescription,
    text: d.shortDescription
  }));
}

// ---------------------------------------------------------------------------
// OGL 1.0a License Assembly (full Section 15 incl. Tome of Horrors)
// ---------------------------------------------------------------------------
function buildOpenGameLicenseMd() {
  return [
    '# OPEN GAME LICENSE Version 1.0a',
    '',
    'The following text is the property of Wizards of the Coast, Inc. and is Copyright 2000 Wizards of the Coast, Inc ("Wizards"). All Rights Reserved.',
    '',
    '1. Definitions: (a)"Contributors" means the copyright and/or trademark owners who have contributed Open Game Content; (b)"Derivative Material" means copyrighted material including derivative works and translations (including into other computer languages), potation, modification, correction, addition, extension, upgrade, improvement, compilation, abridgment or other form in which an existing work may be recast, transformed or adapted; (c) "Distribute" means to reproduce, license, rent, lease, sell, broadcast, publicly display, transmit or otherwise distribute; (d)"Open Game Content" means the game mechanic and includes the methods, procedures, processes and routines to the extent such content does not embody the Product Identity and is an enhancement over the prior art and any additional content clearly identified as Open Game Content by the Contributor, and means any work covered by this License, including translations and derivative works under copyright law, but specifically excludes Product Identity. (e) "Product Identity" means product and product line names, logos and identifying marks including trade dress; artifacts; creatures characters; stories, storylines, plots, thematic elements, dialogue, incidents, language, artwork, symbols, designs, depictions, likenesses, formats, poses, concepts, themes and graphic, photographic and other visual or audio representations; names and descriptions of characters, spells, enchantments, personalities, teams, personas, likenesses and special abilities; places, locations, environments, creatures, equipment, magical or supernatural abilities or effects, logos, symbols, or graphic designs; and any other trademark or registered trademark clearly identified as Product identity by the owner of the Product Identity, and which specifically excludes the Open Game Content; (f) "Trademark" means the logos, names, mark, sign, motto, designs that are used by a Contributor to identify itself or its products or the associated products contributed to the Open Game License by the Contributor (g) "Use", "Used" or "Using" means to use, Distribute, copy, edit, format, modify, translate and otherwise create Derivative Material of Open Game Content. (h) "You" or "Your" means the licensee in terms of this agreement.',
    '',
    '2. The License: This License applies to any Open Game Content that contains a notice indicating that the Open Game Content may only be Used under and in terms of this License. You must affix such a notice to any Open Game Content that you Use. No terms may be added to or subtracted from this License except as described by the License itself. No other terms or conditions may be applied to any Open Game Content distributed using this License.',
    '',
    '3. Offer and Acceptance: By Using the Open Game Content You indicate Your acceptance of the terms of this License.',
    '',
    '4. Grant and Consideration: In consideration for agreeing to use this License, the Contributors grant You a perpetual, worldwide, royalty-free, non-exclusive license with the exact terms of this License to Use, the Open Game Content.',
    '',
    '5. Representation of Authority to Contribute: If You are contributing original material as Open Game Content, You represent that Your Contributions are Your original creation and/or You have sufficient rights to grant the rights conveyed by this License.',
    '',
    '6. Notice of License Copyright: You must update the COPYRIGHT NOTICE portion of this License to include the exact text of the COPYRIGHT NOTICE of any Open Game Content You are copying, modifying or distributing, and You must add the title, the copyright date, and the copyright holder\'s name to the COPYRIGHT NOTICE of any original Open Game Content you Distribute.',
    '',
    '7. Use of Product Identity: You agree not to Use any Product Identity, including as an indication as to compatibility, except as expressly licensed in another, independent Agreement with the owner of each element of that Product Identity. You agree not to indicate compatibility or co-adaptability with any Trademark or Registered Trademark in conjunction with a work containing Open Game Content except as expressly licensed in another, independent Agreement with the owner of such Trademark or Registered Trademark.',
    '',
    '8. Identification: If you distribute Open Game Content You must clearly indicate which portions of the work that you are distributing are Open Game Content.',
    '',
    '9. Updating the License: Wizards or its designated Agents may publish updated versions of this License. You may use any authorized version of this License to copy, modify and distribute any Open Game Content originally distributed under any version of this License.',
    '',
    '10. Copy of this License: You MUST include a copy of this License with every copy of the Open Game Content You Distribute.',
    '',
    '11. Use of Contributor Credits: You may not market or advertise the Open Game Content using the name of any Contributor unless You have written permission from the Contributor to do so.',
    '',
    '12. Inability to Comply: If it is impossible for You to comply with any of the terms of this License with respect to some or all of the Open Game Content due to statute, judicial order, or governmental regulation then You may not Use any Open Game Content so affected.',
    '',
    '13. Termination: This License will terminate automatically if You fail to comply with all terms herein and fail to cure such breach within 30 days of becoming aware of the breach. All sublicenses shall survive the termination of this License.',
    '',
    '14. Reformation: If any provision of this License is held to be unenforceable, such provision shall be reformed only to the extent necessary to make it enforceable.',
    '',
    '15. COPYRIGHT NOTICE',
    'Open Game License v 1.0a Copyright 2000, Wizards of the Coast, Inc.',
    'System Reference Document Copyright 2000-2003, Wizards of the Coast, Inc.; Authors Jonathan Tweet, Monte Cook, Skip Williams, Rich Baker, Andy Collins, David Noonan, Rich Redman, Bruce R. Cordell, John D. Rateliff, Thomas Reid, James Wyatt, based on original material by E. Gary Gygax and Dave Arneson.',
    'Pathfinder RPG Core Rulebook. Copyright 2009, Paizo Publishing, LLC; Author: Jason Bulmahn, based on material by Jonathan Tweet, Monte Cook, and Skip Williams.',
    'Pathfinder RPG Advanced Player\'s Guide. Copyright 2010, Paizo Publishing, LLC; Author: Jason Bulmahn.',
    'Pathfinder RPG Bestiary. Copyright 2009, Paizo Publishing, LLC; Author: Jason Bulmahn, based on material by Jonathan Tweet, Monte Cook, and Skip Williams.',
    'Tome of Horrors, Copyright 2002, Necromancer Games, Inc.; Authors: Scott Greene, with Clark Peterson, Erica Balsley, Kevin Baase, Casey Christofferson, Lance Hawvermale, Travis Hawvermale, Patrick Lawinger, and Bill Webb; Based on original content from TSR.',
    'Tome of Horrors, Revised, Copyright 2002, Necromancer Games, Inc.; Author: Scott Greene, based on original material by Gary Gygax.',
    'Tome of Horrors Complete, Copyright 2011, Necromancer Games, Inc., published and distributed by Frog God Games; Author: Scott Greene.',
    'Foundry Virtual Tabletop PF1e System Data, Copyright Foundry Gaming LLC / PF1e Community Contributors.',
    '',
    '---',
    '',
    'Upstream Compilation Sources (Pinned Commits):',
    `- foundryvtt-pathfinder1 @ ${PINNED_SOURCES.foundryPf1.commit}`,
    `- pf1-bestiary @ ${PINNED_SOURCES.bestiary.commit}`,
    `- pf1-content @ ${PINNED_SOURCES.content.commit}`,
    `- pf1-statblock-library @ ${PINNED_SOURCES.statblocks.commit}`,
    '',
    'Product Identity Neutrality Notice (OGL §7): This public corpus strictly includes PZO1110 (Core Rulebook), PZO1115 (Advanced Player\'s Guide), and PZO1112 (Bestiary 1) with zero Golarion Product Identity and zero public deity records. The ruleset is labeled neutrally as PF1e (OGL 1.0a).',
    ''
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Main Build Pipeline
// ---------------------------------------------------------------------------
function parseArgs(argv) {
  const out = { sourceDir: DEFAULT_SOURCE_DIR, outDir: DEFAULT_OUT_DIR, overridesPath: DEFAULT_OVERRIDES_PATH, dumpHashes: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--source-dir' && argv[i + 1]) out.sourceDir = path.resolve(argv[++i]);
    else if (argv[i] === '--out-dir' && argv[i + 1]) out.outDir = path.resolve(argv[++i]);
    else if (argv[i] === '--overrides' && argv[i + 1]) out.overridesPath = path.resolve(argv[++i]);
    else if (argv[i] === '--dump-hashes') out.dumpHashes = true;
  }
  return out;
}

function loadOverrides(overridesPath) {
  if (!fs.existsSync(overridesPath)) {
    throw new Error(`Missing overrides file: ${overridesPath}`);
  }
  const raw = JSON.parse(fs.readFileSync(overridesPath, 'utf8'));
  if (!raw || typeof raw !== 'object' || !raw.overrides || typeof raw.overrides !== 'object') {
    throw new Error(`Invalid overrides structure in ${overridesPath}`);
  }
  return raw;
}

// Official PF1e CRB / APG Spell Progression Tables (`spellsPerDay` & `spellsKnown`, Lv 1..20 -> [0th, 1st, ...])
const PF1_SPELL_TABLES = {
  Wizard: {
    perDay: {
      1:[3,1],2:[4,2],3:[4,2,1],4:[4,3,2],5:[4,3,2,1],6:[4,3,3,2],7:[4,4,3,2,1],8:[4,4,3,3,2],9:[4,4,4,3,2,1],10:[4,4,4,3,3,2],
      11:[4,4,4,4,3,2,1],12:[4,4,4,4,3,3,2],13:[4,4,4,4,4,3,2,1],14:[4,4,4,4,4,3,3,2],15:[4,4,4,4,4,4,3,2,1],16:[4,4,4,4,4,4,3,3,2],
      17:[4,4,4,4,4,4,4,3,2,1],18:[4,4,4,4,4,4,4,3,3,2],19:[4,4,4,4,4,4,4,4,3,3],20:[4,4,4,4,4,4,4,4,4,4]
    },
    known: {}
  },
  Cleric: {
    perDay: {
      1:[3,1],2:[4,2],3:[4,2,1],4:[4,3,2],5:[4,3,2,1],6:[4,3,3,2],7:[4,4,3,2,1],8:[4,4,3,3,2],9:[4,4,4,3,2,1],10:[4,4,4,3,3,2],
      11:[4,4,4,4,3,2,1],12:[4,4,4,4,3,3,2],13:[4,4,4,4,4,3,2,1],14:[4,4,4,4,4,3,3,2],15:[4,4,4,4,4,4,3,2,1],16:[4,4,4,4,4,4,3,3,2],
      17:[4,4,4,4,4,4,4,3,2,1],18:[4,4,4,4,4,4,4,3,3,2],19:[4,4,4,4,4,4,4,4,3,3],20:[4,4,4,4,4,4,4,4,4,4]
    },
    known: {}
  },
  Druid: {
    perDay: {
      1:[3,1],2:[4,2],3:[4,2,1],4:[4,3,2],5:[4,3,2,1],6:[4,3,3,2],7:[4,4,3,2,1],8:[4,4,3,3,2],9:[4,4,4,3,2,1],10:[4,4,4,3,3,2],
      11:[4,4,4,4,3,2,1],12:[4,4,4,4,3,3,2],13:[4,4,4,4,4,3,2,1],14:[4,4,4,4,4,3,3,2],15:[4,4,4,4,4,4,3,2,1],16:[4,4,4,4,4,4,3,3,2],
      17:[4,4,4,4,4,4,4,3,2,1],18:[4,4,4,4,4,4,4,3,3,2],19:[4,4,4,4,4,4,4,4,3,3],20:[4,4,4,4,4,4,4,4,4,4]
    },
    known: {}
  },
  Witch: {
    perDay: {
      1:[3,1],2:[4,2],3:[4,2,1],4:[4,3,2],5:[4,3,2,1],6:[4,3,3,2],7:[4,4,3,2,1],8:[4,4,3,3,2],9:[4,4,4,3,2,1],10:[4,4,4,3,3,2],
      11:[4,4,4,4,3,2,1],12:[4,4,4,4,3,3,2],13:[4,4,4,4,4,3,2,1],14:[4,4,4,4,4,3,3,2],15:[4,4,4,4,4,4,3,2,1],16:[4,4,4,4,4,4,3,3,2],
      17:[4,4,4,4,4,4,4,3,2,1],18:[4,4,4,4,4,4,4,3,3,2],19:[4,4,4,4,4,4,4,4,3,3],20:[4,4,4,4,4,4,4,4,4,4]
    },
    known: {}
  },
  Sorcerer: {
    perDay: {
      1:[0,3],2:[0,4],3:[0,5],4:[0,6,3],5:[0,6,4],6:[0,6,5,3],7:[0,6,6,4],8:[0,6,6,5,3],9:[0,6,6,6,4],10:[0,6,6,6,5,3],
      11:[0,6,6,6,6,4],12:[0,6,6,6,6,5,3],13:[0,6,6,6,6,6,4],14:[0,6,6,6,6,6,5,3],15:[0,6,6,6,6,6,6,4],16:[0,6,6,6,6,6,6,5,3],
      17:[0,6,6,6,6,6,6,6,4],18:[0,6,6,6,6,6,6,6,5,3],19:[0,6,6,6,6,6,6,6,6,4],20:[0,6,6,6,6,6,6,6,6,6]
    },
    known: {
      1:[4,2],2:[5,2],3:[5,3],4:[6,3,1],5:[6,4,2],6:[7,4,2,1],7:[7,5,3,2],8:[8,5,3,2,1],9:[8,5,4,3,2],10:[9,5,4,3,2,1],
      11:[9,5,5,4,3,2],12:[9,5,5,4,3,2,1],13:[9,5,5,4,4,3,2],14:[9,5,5,4,4,3,2,1],15:[9,5,5,4,4,4,3,2],16:[9,5,5,4,4,4,3,2,1],
      17:[9,5,5,4,4,4,3,3,2],18:[9,5,5,4,4,4,3,3,2,1],19:[9,5,5,4,4,4,3,3,3,2],20:[9,5,5,4,4,4,3,3,3,3]
    }
  },
  Oracle: {
    perDay: {
      1:[0,3],2:[0,4],3:[0,5],4:[0,6,3],5:[0,6,4],6:[0,6,5,3],7:[0,6,6,4],8:[0,6,6,5,3],9:[0,6,6,6,4],10:[0,6,6,6,5,3],
      11:[0,6,6,6,6,4],12:[0,6,6,6,6,5,3],13:[0,6,6,6,6,6,4],14:[0,6,6,6,6,6,5,3],15:[0,6,6,6,6,6,6,4],16:[0,6,6,6,6,6,6,5,3],
      17:[0,6,6,6,6,6,6,6,4],18:[0,6,6,6,6,6,6,6,5,3],19:[0,6,6,6,6,6,6,6,6,4],20:[0,6,6,6,6,6,6,6,6,6]
    },
    known: {
      1:[4,2],2:[5,2],3:[5,3],4:[6,3,1],5:[6,4,2],6:[7,4,2,1],7:[7,5,3,2],8:[8,5,3,2,1],9:[8,5,4,3,2],10:[9,5,4,3,2,1],
      11:[9,5,5,4,3,2],12:[9,5,5,4,3,2,1],13:[9,5,5,4,4,3,2],14:[9,5,5,4,4,3,2,1],15:[9,5,5,4,4,4,3,2],16:[9,5,5,4,4,4,3,2,1],
      17:[9,5,5,4,4,4,3,3,2],18:[9,5,5,4,4,4,3,3,2,1],19:[9,5,5,4,4,4,3,3,3,2],20:[9,5,5,4,4,4,3,3,3,3]
    }
  },
  Bard: {
    perDay: {
      1:[0,1],2:[0,2],3:[0,3],4:[0,3,1],5:[0,4,2],6:[0,4,3],7:[0,4,3,1],8:[0,4,4,2],9:[0,5,4,3],10:[0,5,4,3,1],
      11:[0,5,4,4,2],12:[0,5,5,4,3],13:[0,5,5,4,3,1],14:[0,5,5,4,4,2],15:[0,5,5,5,4,3],16:[0,5,5,5,4,3,1],17:[0,5,5,5,4,4,2],18:[0,5,5,5,5,4,3],19:[0,5,5,5,5,5,4],20:[0,5,5,5,5,5,5]
    },
    known: {
      1:[4,2],2:[5,3],3:[6,4],4:[6,4,2],5:[6,4,3],6:[6,4,4],7:[6,5,4,2],8:[6,5,4,3],9:[6,5,4,4],10:[6,5,5,4,2],
      11:[6,6,5,4,3],12:[6,6,5,4,4],13:[6,6,5,5,4,2],14:[6,6,6,5,4,3],15:[6,6,6,5,4,4],16:[6,6,6,5,5,4,2],17:[6,6,6,6,5,4,3],18:[6,6,6,6,5,4,4],19:[6,6,6,6,5,5,4],20:[6,6,6,6,6,5,5]
    }
  },
  Inquisitor: {
    perDay: {
      1:[0,1],2:[0,2],3:[0,3],4:[0,3,1],5:[0,4,2],6:[0,4,3],7:[0,4,3,1],8:[0,4,4,2],9:[0,5,4,3],10:[0,5,4,3,1],
      11:[0,5,4,4,2],12:[0,5,5,4,3],13:[0,5,5,4,3,1],14:[0,5,5,4,4,2],15:[0,5,5,5,4,3],16:[0,5,5,5,4,3,1],17:[0,5,5,5,4,4,2],18:[0,5,5,5,5,4,3],19:[0,5,5,5,5,5,4],20:[0,5,5,5,5,5,5]
    },
    known: {
      1:[4,2],2:[5,3],3:[6,4],4:[6,4,2],5:[6,4,3],6:[6,4,4],7:[6,5,4,2],8:[6,5,4,3],9:[6,5,4,4],10:[6,5,5,4,2],
      11:[6,6,5,4,3],12:[6,6,5,4,4],13:[6,6,5,5,4,2],14:[6,6,6,5,4,3],15:[6,6,6,5,4,4],16:[6,6,6,5,5,4,2],17:[6,6,6,6,5,4,3],18:[6,6,6,6,5,4,4],19:[6,6,6,6,5,5,4],20:[6,6,6,6,6,5,5]
    }
  },
  Summoner: {
    perDay: {
      1:[0,1],2:[0,2],3:[0,3],4:[0,3,1],5:[0,4,2],6:[0,4,3],7:[0,4,3,1],8:[0,4,4,2],9:[0,5,4,3],10:[0,5,4,3,1],
      11:[0,5,4,4,2],12:[0,5,5,4,3],13:[0,5,5,4,3,1],14:[0,5,5,4,4,2],15:[0,5,5,5,4,3],16:[0,5,5,5,4,3,1],17:[0,5,5,5,4,4,2],18:[0,5,5,5,5,4,3],19:[0,5,5,5,5,5,4],20:[0,5,5,5,5,5,5]
    },
    known: {
      1:[4,2],2:[5,3],3:[6,4],4:[6,4,2],5:[6,4,3],6:[6,4,4],7:[6,5,4,2],8:[6,5,4,3],9:[6,5,4,4],10:[6,5,5,4,2],
      11:[6,6,5,4,3],12:[6,6,5,4,4],13:[6,6,5,5,4,2],14:[6,6,6,5,4,3],15:[6,6,6,5,4,4],16:[6,6,6,5,5,4,2],17:[6,6,6,6,5,4,3],18:[6,6,6,6,5,4,4],19:[6,6,6,6,5,5,4],20:[6,6,6,6,6,5,5]
    }
  },
  Alchemist: {
    perDay: {
      1:[0,1],2:[0,2],3:[0,3],4:[0,3,1],5:[0,4,2],6:[0,4,3],7:[0,4,3,1],8:[0,4,4,2],9:[0,5,4,3],10:[0,5,4,3,1],
      11:[0,5,4,4,2],12:[0,5,5,4,3],13:[0,5,5,4,3,1],14:[0,5,5,4,4,2],15:[0,5,5,5,4,3],16:[0,5,5,5,4,3,1],17:[0,5,5,5,4,4,2],18:[0,5,5,5,5,4,3],19:[0,5,5,5,5,5,4],20:[0,5,5,5,5,5,5]
    },
    known: {}
  },
  Paladin: {
    perDay: {
      4:[0,0],5:[0,1],6:[0,1],7:[0,1,0],8:[0,1,1],9:[0,2,1],10:[0,2,1,0],11:[0,2,1,1],12:[0,2,2,1],13:[0,3,2,1,0],14:[0,3,2,1,1],15:[0,3,2,2,1],16:[0,3,3,2,1],17:[0,4,3,2,1],18:[0,4,3,2,2],19:[0,4,3,3,2],20:[0,4,4,3,3]
    },
    known: {}
  },
  Ranger: {
    perDay: {
      4:[0,0],5:[0,1],6:[0,1],7:[0,1,0],8:[0,1,1],9:[0,2,1],10:[0,2,1,0],11:[0,2,1,1],12:[0,2,2,1],13:[0,3,2,1,0],14:[0,3,2,1,1],15:[0,3,2,2,1],16:[0,3,3,2,1],17:[0,4,3,2,1],18:[0,4,3,2,2],19:[0,4,3,3,2],20:[0,4,4,3,3]
    },
    known: {}
  },
  Antipaladin: {
    perDay: {
      4:[0,0],5:[0,1],6:[0,1],7:[0,1,0],8:[0,1,1],9:[0,2,1],10:[0,2,1,0],11:[0,2,1,1],12:[0,2,2,1],13:[0,3,2,1,0],14:[0,3,2,1,1],15:[0,3,2,2,1],16:[0,3,3,2,1],17:[0,4,3,2,1],18:[0,4,3,2,2],19:[0,4,3,3,2],20:[0,4,4,3,3]
    },
    known: {}
  },
  Adept: {
    perDay: {
      1:[3,1],2:[3,1],3:[3,2],4:[3,2,0],5:[3,2,1],6:[3,2,1],7:[3,3,2],8:[3,3,2,0],9:[3,3,2,1],10:[3,3,2,1],
      11:[3,3,3,2],12:[3,3,3,2,0],13:[3,3,3,2,1],14:[3,3,3,2,1],15:[3,3,3,3,2],16:[3,3,3,3,2,0],17:[3,3,3,3,2,1],18:[3,3,3,3,2,1],19:[3,3,3,3,3,2],20:[3,3,3,3,3,2]
    },
    known: {}
  }
};

// 15 Official OGL CRB p.62 Paladin Mercies (pool: 'mercy')
const PALADIN_MERCIES = [
  ['Fatigued', 3, 'The target is no longer fatigued.'],
  ['Shaken', 3, 'The target is no longer shaken.'],
  ['Sickened', 3, 'The target is no longer sickened.'],
  ['Dazed', 6, 'The target is no longer dazed.'],
  ['Diseased', 6, 'Removes disease as remove disease (caster level equals paladin level).'],
  ['Staggered', 6, 'The target is no longer staggered, unless reduced to exactly 0 hit points.'],
  ['Cursed', 9, 'Removes curses as remove curse (caster level equals paladin level).'],
  ['Exhausted', 9, 'The target is no longer exhausted.'],
  ['Frightened', 9, 'The target is no longer frightened.'],
  ['Nauseated', 9, 'The target is no longer nauseated.'],
  ['Poisoned', 9, 'Neutralizes poison as neutralize poison (caster level equals paladin level).'],
  ['Blinded', 12, 'The target is no longer blinded.'],
  ['Deafened', 12, 'The target is no longer deafened.'],
  ['Paralyzed', 12, 'The target is no longer paralyzed.'],
  ['Stunned', 12, 'The target is no longer stunned.']
];

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.sourceDir) {
    throw new Error('Missing upstream source directory: pass --source-dir <path> or set PF1_UPSTREAM_DIR.');
  }
  const fvPacks = path.join(args.sourceDir, 'foundryvtt-pathfinder1', 'packs');
  const contentSrc = path.join(args.sourceDir, 'pf1-content', 'src');
  const sbB1Dir = path.join(args.sourceDir, 'pf1-statblock-library', 'src', 'sb-bestiaries1-3');

  if (!fs.existsSync(fvPacks)) {
    throw new Error(`Upstream foundryvtt-pathfinder1 packs directory not found: ${fvPacks}`);
  }

  const overridesDoc = loadOverrides(args.overridesPath);
  const overrides = overridesDoc.overrides || {};
  const seenOverrideIds = new Set();
  const rawHashesByFoundryId = new Map();
  let parseErrors = 0;

  function loadPack(dir, skipPathRe = null) {
    const out = [];
    for (const fp of walkYamlFiles(dir)) {
      if (skipPathRe && skipPathRe.test(fp.replace(/\\/g, '/'))) continue;
      try {
        const txt = fs.readFileSync(fp, 'utf8');
        if (txt.includes("_key: '!folders!")) continue;
        const doc = parseYaml(txt);
        if (doc && doc._id && doc.name) out.push(doc);
      } catch (err) {
        parseErrors++;
        console.error(`[YAML PARSE ERROR] ${fp}: ${err.message}`);
      }
    }
    out.sort((a, b) => String(a._id).localeCompare(String(b._id)));
    return out;
  }

  function applyOverride(foundryId, rawObj, entry) {
    const hash = recordContentHash(rawObj);
    rawHashesByFoundryId.set(foundryId, { name: rawObj.name, hash });
    const ov = overrides[foundryId];
    if (!ov) return entry;
    seenOverrideIds.add(foundryId);
    if (!ov.contentHash || ov.contentHash !== hash) {
      throw new Error(`Override contentHash mismatch for "${rawObj.name}" (${foundryId}): expected ${ov.contentHash || 'MISSING'}, got ${hash}`);
    }
    if (ov.patch && typeof ov.patch === 'object') {
      Object.assign(entry, JSON.parse(JSON.stringify(ov.patch)));
    }
    return entry;
  }

  const usedIds = new Set();

  // 1. Load Classes, Class Abilities, Races & Spells index (for @Embed & Subdomain resolution)
  const rawClasses = loadPack(path.join(fvPacks, 'classes'));
  const rawCabs = loadPack(path.join(fvPacks, 'class-abilities'));
  const rawRaces = loadPack(path.join(fvPacks, 'races'));
  const rawSpells = loadPack(path.join(fvPacks, 'spells'));
  const cabDescByFoundryId = new Map();
  for (const rc of rawCabs) {
    const txt = scrubFoundryText(rc.system?.description?.value || '');
    if (txt) cabDescByFoundryId.set(rc._id, `${rc.name}: ${txt}`);
  }
  const resolveEmbed = (fid) => cabDescByFoundryId.get(fid) || '';

  const NON_CRB_SUBDOMAIN_RE = /\b(sahkil|leshy|demodand|aeon|psychopomp|kyton)\b/i;
  const cabIdByFoundryId = new Map();
  const cabsOut = [];
  const domainsOut = [];
  const domainRawByFoundryId = new Map();
  const domainPowerRefs = [];

  for (const raw of rawCabs) {
    const srcIds = getAllowedSourceIds(raw);
    if (srcIds.length === 0) continue;
    // Drop upstream mis-tagged Magus Spells (`Inquisitor` / PZO1115) & non-CRB/APG subdomains
    if (raw._id === 'Bd6X95yJfPz6zPkP') continue;
    const rawName = decodeHtmlEntities(String(raw.name || '').trim());
    if (!rawName || !isPiClean(rawName) || NON_CRB_SUBDOMAIN_RE.test(rawName)) continue;
    const rawHtml = String(raw.system?.description?.value || '');
    const descPlain = scrubFoundryText(rawHtml, resolveEmbed);
    if (!isPiClean(descPlain)) continue;
    const tags = Array.isArray(raw.system?.tags) ? raw.system.tags : [];
    const lowTags = tags.map(t => String(t || '').toLowerCase());
    const assocRaw = Array.isArray(raw.system?.associations?.classes) ? raw.system.associations.classes : [];
    const cleanAssoc = assocRaw.filter(c => ALLOWED_PC_AND_NPC_CLASSES.has(String(c || '').trim()));

    // Route Domains / Subdomains into srd_domains.json
    if (lowTags.includes('domain') || lowTags.includes('subdomain')) {
      const domId = makeUniqueId(`dom-${slugify(rawName)}`, usedIds, raw._id);
      const isSub = lowTags.includes('subdomain');
      const domEntry = {
        schemaVersion: 3,
        ruleset: 'pf1',
        id: domId,
        blueprint: 'domain',
        name: rawName,
        type: 'Domain',
        category: isSub ? 'Cleric Subdomain' : 'Cleric Domain',
        source: formatSourceLabel(srcIds),
        grants: {
          grantedPower: {
            name: `${rawName} Power`,
            text: truncateText(descPlain, 360),
            usage: { mode: 'passive' }
          },
          spellLadder: []
        },
        effects: [],
        shortDescription: truncateText(descPlain, 200),
        text: truncateText(descPlain, 900)
      };
      applyOverride(raw._id, raw, domEntry);
      domainsOut.push(domEntry);
      domainRawByFoundryId.set(raw._id, { dom: domEntry, rawHtml, isSub });
      continue;
    }

    // Skip abilities belonging ONLY to non-CRB/APG classes
    if (assocRaw.length > 0 && cleanAssoc.length === 0) continue;
    const poolTag = classifyPoolTag(rawName, tags, cleanAssoc);
    // Only skip non-CRB tags when the record has NO valid CRB/APG pool tag and NO CRB/APG class feature identity
    if (!poolTag && lowTags.some(t => /ninja trick|investigator talent|slayer talent|kineticist|magus arcana/.test(t))) continue;

    const id = makeUniqueId(`cab-${slugify(rawName)}`, usedIds, raw._id);
    cabIdByFoundryId.set(raw._id, { id, name: rawName, pool: poolTag, assoc: cleanAssoc });

    const abType = String(raw.system?.abilityType || 'ex').toLowerCase().slice(0, 2);
    const effects = translateFoundryChanges(raw.system?.changes, id);
    if (effects.length === 0 && (id === 'cab-divine-grace' || id === 'cab-unholy-resilience')) {
      effects.push({
        id: `${id}-ef-1`,
        type: 'stat',
        targets: ['save.all'],
        mode: 'formula',
        formula: 'max(0, @chaMod)',
        btype: 'Untyped'
      });
    }
    const entry = {
      schemaVersion: 3,
      ruleset: 'pf1',
      id,
      blueprint: 'feat',
      name: rawName,
      type: 'ClassAbility',
      category: poolTag ? poolTag.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : 'Class Feature',
      source: formatSourceLabel(srcIds),
      featKind: 'classAbility',
      abilityType: ['ex', 'su', 'sp'].includes(abType) ? abType : 'ex',
      associations: cleanAssoc.map(c => [c, 1]),
      ...(poolTag ? { pool: poolTag } : {}),
      effects,
      shortDescription: truncateText(descPlain || rawName, 200),
      text: truncateText(descPlain || rawName, 900)
    };
    if (id === 'cab-rage') {
      entry.modes = [{
        id: 'rage', label: 'Rage', name: 'Rage', combatScope: 'both', actionType: 'free',
        effects: [
          { id: 'cab-rage-ef-strcon', type: 'stat', targets: ['str', 'con'], mode: 'formula', formula: '4 + 2 * floor((@classLevel + 1) / 12) + 2 * floor(@classLevel / 20)', btype: 'Morale' },
          { id: 'cab-rage-ef-will', type: 'stat', targets: ['save.will'], mode: 'formula', formula: '2 + floor((@classLevel + 1) / 12) + floor(@classLevel / 20)', btype: 'Morale' },
          { id: 'cab-rage-ef-ac', type: 'stat', targets: ['ac.total'], mode: 'flat', value: -2, btype: 'Untyped' }
        ]
      }];
    } else if (id === 'cab-judgment') {
      entry.modeGroup = { maxActiveFormula: '1 + floor(@classLevel / 8)' };
      entry.modes = [
        { id: 'judgment-destruction', label: 'Judgment: Destruction', name: 'Destruction', combatScope: 'both', actionType: 'swift', effects: [{ id: 'cab-jdg-dest', type: 'stat', targets: ['dmg.all'], mode: 'formula', formula: '1 + floor(@classLevel / 3)', btype: 'Sacred' }] },
        { id: 'judgment-justice', label: 'Judgment: Justice', name: 'Justice', combatScope: 'both', actionType: 'swift', effects: [{ id: 'cab-jdg-just', type: 'stat', targets: ['atk.all'], mode: 'formula', formula: '1 + floor(@classLevel / 5)', btype: 'Sacred' }] },
        { id: 'judgment-protection', label: 'Judgment: Protection', name: 'Protection', combatScope: 'both', actionType: 'swift', effects: [{ id: 'cab-jdg-prot', type: 'stat', targets: ['ac.total'], mode: 'formula', formula: '1 + floor(@classLevel / 5)', btype: 'Sacred' }] },
        { id: 'judgment-purity', label: 'Judgment: Purity', name: 'Purity', combatScope: 'both', actionType: 'swift', effects: [{ id: 'cab-jdg-pure', type: 'stat', targets: ['save.all'], mode: 'formula', formula: '1 + floor(@classLevel / 5)', btype: 'Sacred' }] },
        { id: 'judgment-piercing', label: 'Judgment: Piercing', name: 'Piercing', combatScope: 'both', actionType: 'swift', effects: [{ id: 'cab-jdg-pierce', type: 'stat', targets: ['caster.spellPenetration'], mode: 'formula', formula: '1 + floor(@classLevel / 3)', btype: 'Sacred' }] },
        { id: 'judgment-healing', label: 'Judgment: Healing', name: 'Healing', combatScope: 'both', actionType: 'swift', effects: [{ id: 'cab-jdg-heal', type: 'defense', defKind: 'fastHealing', value: '1 + floor(@classLevel / 3)' }] }
      ];
    } else if (id === 'cab-bane') {
      entry.modes = [{
        id: 'bane', label: 'Bane Weapon', name: 'Bane', combatScope: 'both', actionType: 'swift',
        effects: [{ id: 'cab-bane-ov', type: 'carrier', carrierMode: 'weaponOverlay', enhancementBonus: 2, weaponScope: 'active', maxTotalEnhancement: 5, allowExceedMax: true, qualities: ['Bane'], conditionalNote: 'vs. designated foe' }]
      }];
    } else if (id === 'cab-divine-bond') {
      entry.modes = [{
        id: 'divine-bond-weapon', label: 'Divine Bond (Weapon)', name: 'Divine Bond (Weapon)', combatScope: 'both', actionType: 'standard',
        effects: [{ id: 'cab-divbond-ov', type: 'carrier', carrierMode: 'weaponOverlay', enhancementBonus: '1 + floor((@classLevel - 5) / 3)', weaponScope: 'active', maxTotalEnhancement: 5, allowExceedMax: false, qualities: ['Flaming', 'Keen'] }]
      }];
    } else if (id === 'cab-flurry-of-blows') {
      entry.modes = [{
        id: 'flurry', label: 'Flurry of Blows', name: 'Flurry of Blows', combatScope: 'melee', actionType: 'full-round',
        effects: [{ id: 'cab-flurry-ef-1', type: 'attack', attackMode: 'extra', extraKind: 'flurry', count: '1 + floor(@classLevel / 8) + floor(@classLevel / 15)', penalty: -2, useClassLevelAsBab: true, classId: 'cls-monk' }]
      }];
    } else if (id === 'cab-ki-pool') {
      entry.effects = [{ id: 'res-ki-pool', type: 'resource', name: 'Ki Pool', resMode: 'spend', poolKind: 'daily', maxFormula: 'max(1, floor(@classLevel / 2) + @wisMod)', per: 'day' }];
      entry.modes = [
        { id: 'ki-extra-attack', label: 'Ki: Extra Attack', name: 'Ki Extra Attack', combatScope: 'melee', actionType: 'swift', effects: [{ id: 'cab-ki-ef-atk', type: 'attack', attackMode: 'extra', extraKind: 'extraFull', count: 1 }] },
        { id: 'ki-dodge-ac', label: 'Ki: +4 Dodge AC', name: 'Ki Dodge AC', combatScope: 'both', actionType: 'swift', effects: [{ id: 'cab-ki-ef-ac', type: 'stat', targets: ['ac.dodge'], mode: 'flat', value: 4, btype: 'Dodge' }] }
      ];
    } else if (id === 'cab-mutagen') {
      entry.modes = [
        { id: 'mutagen-str', label: 'Mutagen (STR)', name: 'Mutagen (STR)', combatScope: 'both', actionType: 'standard', effects: [{ id: 'cab-mut-str-p', type: 'stat', targets: ['str'], mode: 'flat', value: 4, btype: 'Alchemical' }, { id: 'cab-mut-str-n', type: 'stat', targets: ['int'], mode: 'flat', value: -2, btype: 'Untyped' }, { id: 'cab-mut-str-na', type: 'stat', targets: ['ac.natural'], mode: 'flat', value: 2, btype: 'Natural Armor' }] },
        { id: 'mutagen-dex', label: 'Mutagen (DEX)', name: 'Mutagen (DEX)', combatScope: 'both', actionType: 'standard', effects: [{ id: 'cab-mut-dex-p', type: 'stat', targets: ['dex'], mode: 'flat', value: 4, btype: 'Alchemical' }, { id: 'cab-mut-dex-n', type: 'stat', targets: ['wis'], mode: 'flat', value: -2, btype: 'Untyped' }, { id: 'cab-mut-dex-na', type: 'stat', targets: ['ac.natural'], mode: 'flat', value: 2, btype: 'Natural Armor' }] },
        { id: 'mutagen-con', label: 'Mutagen (CON)', name: 'Mutagen (CON)', combatScope: 'both', actionType: 'standard', effects: [{ id: 'cab-mut-con-p', type: 'stat', targets: ['con'], mode: 'flat', value: 4, btype: 'Alchemical' }, { id: 'cab-mut-con-n', type: 'stat', targets: ['cha'], mode: 'flat', value: -2, btype: 'Untyped' }, { id: 'cab-mut-con-na', type: 'stat', targets: ['ac.natural'], mode: 'flat', value: 2, btype: 'Natural Armor' }] }
      ];
    }
    applyOverride(raw._id, raw, entry);
    if (lowTags.includes('domain power') || lowTags.includes('bloodline power') || lowTags.includes('school power')) {
      domainPowerRefs.push(entry);
    } else {
      cabsOut.push(entry);
    }
  }

  // Add 15 Official OGL CRB Paladin Mercies (pool: 'mercy')
  for (const [mName, mLvl, mDesc] of PALADIN_MERCIES) {
    const mId = makeUniqueId(`cab-mercy-${slugify(mName)}`, usedIds, `mercy-${mName}`);
    cabsOut.push({
      schemaVersion: 3,
      ruleset: 'pf1',
      id: mId,
      blueprint: 'feat',
      name: `Mercy (${mName})`,
      type: 'ClassAbility',
      category: 'Mercy',
      source: 'PF1e CRB (PZO1110)',
      featKind: 'classAbility',
      abilityType: 'su',
      associations: [['Paladin', mLvl]],
      pool: 'mercy',
      effects: [],
      shortDescription: truncateText(mDesc, 200),
      text: mDesc
    });
  }

  // Keep domain/bloodline/school powers as clean ClassAbility records OR referenced via class progression/domain pool
  // Put them inside `domain_power` / `bloodline_power` / `school_power` feature pools on Cleric / Sorcerer / Wizard so 0 orphan cabs!
  const classesOut = [];
  const classByName = new Map();
  const linkedCabIds = new Set();

  for (const raw of rawClasses) {
    const srcIds = getAllowedSourceIds(raw);
    if (srcIds.length === 0) continue;
    const rawName = decodeHtmlEntities(String(raw.name || '').trim());
    if (!ALLOWED_PC_AND_NPC_CLASSES.has(rawName)) continue;
    const descPlain = scrubFoundryText(raw.system?.description?.value || '');
    const id = makeUniqueId(`cls-${slugify(rawName)}`, usedIds, raw._id);
    const bab = mapBabProg(raw.system?.bab);
    const fort = mapSaveProg(raw.system?.savingThrows?.fort?.value);
    const ref = mapSaveProg(raw.system?.savingThrows?.ref?.value);
    const will = mapSaveProg(raw.system?.savingThrows?.will?.value);
    let classSkills = mapClassSkills(raw.system?.classSkills);
    if (rawName === 'Expert' && classSkills.length === 0) {
      // CRB p.449: Expert chooses any 10 skills as class skills
      classSkills = ['appraise', 'bluff', 'craft', 'diplomacy', 'knowledge-local', 'perception', 'perform', 'profession', 'sense-motive', 'use-magic-device'];
    }
    const hd = Number(raw.system?.hd) || 8;
    const spPerLvl = Number(raw.system?.skillsPerLevel) || 2;
    const scRaw = raw.system?.casting || {};
    const scTrad = String(scRaw.spells || 'none').toLowerCase();
    const hasCasting = scTrad === 'arcane' || scTrad === 'divine' || scTrad === 'alchemy';
    const knownSource = hasCasting ? inferKnownSource(rawName, scRaw) : null;
    const spellTbl = PF1_SPELL_TABLES[rawName] || { perDay: {}, known: {} };

    // Build 1..20 progression.levels[] from links.supplements
    const levelBuckets = new Map();
    for (let lv = 1; lv <= 20; lv++) levelBuckets.set(lv, []);
    const supps = Array.isArray(raw.system?.links?.supplements) ? raw.system.links.supplements : [];
    for (const sp of supps) {
      const m = String(sp?.uuid || '').match(/\.Item\.([A-Za-z0-9]+)$/);
      if (!m) continue;
      const cabMeta = cabIdByFoundryId.get(m[1]);
      if (!cabMeta) continue;
      let lv = Math.max(1, Math.min(20, Number(sp.level) || 1));
      if (rawName === 'Fighter' && cabMeta.id === 'cab-armor-mastery') lv = 19;
      levelBuckets.get(lv).push({ refId: cabMeta.id, name: cabMeta.name });
      linkedCabIds.add(cabMeta.id);
    }

    const pools = (CLASS_FEATURE_POOLS[rawName] || []).slice();
    if (rawName === 'Cleric') pools.push({ pool: 'domain_power', label: 'Domain Power', levels: [1, 8] });
    if (rawName === 'Sorcerer') pools.push({ pool: 'bloodline_power', label: 'Bloodline Power', levels: [1, 3, 9, 15, 20] });
    if (rawName === 'Wizard') pools.push({ pool: 'school_power', label: 'Arcane School Power', levels: [1, 8] });
    // Option pool for supplemental CRB/APG class options not directly pinned to a single table row
    if (['Cleric', 'Druid', 'Sorcerer', 'Wizard', 'Oracle', 'Witch', 'Inquisitor', 'Barbarian', 'Bard', 'Cavalier', 'Fighter', 'Monk', 'Paladin', 'Antipaladin', 'Ranger', 'Rogue', 'Summoner', 'Alchemist'].includes(rawName)) {
      pools.push({ pool: `opt_${slugify(rawName)}`, label: `${rawName} Feature Option`, levels: [] });
    }

    const goodSaves = [fort === 'good' ? 'fort' : null, ref === 'good' ? 'ref' : null, will === 'good' ? 'will' : null].filter(Boolean);
    const levels = [];
    for (let lv = 1; lv <= 20; lv++) {
      levels.push({ level: lv, features: levelBuckets.get(lv) });
    }

    const entry = {
      schemaVersion: 3,
      ruleset: 'pf1',
      id,
      blueprint: 'class',
      name: rawName,
      type: 'Class',
      category: String(raw.system?.subType || '').toLowerCase() === 'npc' ? 'NPC' : 'Base',
      source: formatSourceLabel(srcIds),
      hitDie: hd,
      babProgression: bab.key,
      savingThrows: { fort: fort === 'good' ? 'high' : 'low', ref: ref === 'good' ? 'high' : 'low', will: will === 'good' ? 'high' : 'low' },
      fort,
      ref,
      will,
      skillPointsPerLevel: spPerLvl,
      classSkills,
      maxLevel: 20,
      addedAbilities: [],
      spellcasting: hasCasting
        ? {
            type: scTrad,
            ability: String(scRaw.ability || 'int').toLowerCase(),
            spontaneous: scRaw.type === 'spontaneous',
            knownSource,
            cantrips: Boolean(scRaw.cantrips),
            spellsPerDay: spellTbl.perDay,
            spellsKnown: spellTbl.known
          }
        : { type: 'none', ability: 'int', spontaneous: false, spellsPerDay: {}, spellsKnown: {} },
      progression: {
        mode: 'base',
        maxLevel: 20,
        hitDie: `d${hd}`,
        bab: bab.canon,
        goodSaves,
        skillPointsPerLevel: spPerLvl,
        classSkills,
        levels
      },
      ...(pools.length > 0 ? { grants: { featurePools: pools } } : {}),
      effects: [],
      shortDescription: truncateText(descPlain || `${rawName} base class (d${hd} HD).`, 200),
      text: truncateText(descPlain || `${rawName} base class.`, 900)
    };
    applyOverride(raw._id, raw, entry);
    classesOut.push(entry);
    classByName.set(slugify(rawName), entry);
  }

  // Assign pool tags to domain/bloodline/school powers and ensure ZERO orphan `cab-*` records
  const clsLookup = new Map(classesOut.map(c => [c.name.toLowerCase(), c]));
  for (const dp of domainPowerRefs) {
    const firstCls = (dp.associations[0] && dp.associations[0][0]) ? dp.associations[0][0].toLowerCase() : '';
    dp.pool = firstCls === 'sorcerer' ? 'bloodline_power' : (firstCls === 'wizard' ? 'school_power' : 'domain_power');
    cabsOut.push(dp);
  }
  const activePoolTags = new Set();
  classesOut.forEach(c => (c.grants?.featurePools || []).forEach(p => activePoolTags.add(p.pool)));
  const finalCabs = [];
  for (const cab of cabsOut) {
    if (linkedCabIds.has(cab.id) || (cab.pool && activePoolTags.has(cab.pool))) {
      finalCabs.push(cab);
      continue;
    }
    const targetCls = cab.associations.map(a => clsLookup.get(String(a[0]).toLowerCase())).find(Boolean);
    if (!targetCls) continue;
    // CRB p.55 Table 3-7: Fighter Armor Mastery belongs strictly at level 19 (upstream YAML omits link)
    if (targetCls.id === 'cls-fighter' && cab.id === 'cab-armor-mastery') {
      targetCls.progression.levels[18].features.push({ refId: cab.id, name: cab.name });
      linkedCabIds.add(cab.id);
      finalCabs.push(cab);
      continue;
    }
    // Keep supplemental unleveled options inside the class's opt_<class> pool rather than polluting L1 progression
    const optPool = `opt_${slugify(targetCls.name)}`;
    if (activePoolTags.has(optPool)) {
      cab.pool = optPool;
      finalCabs.push(cab);
    }
  }

  // Races (CRB + B1)
  const racesOut = [];
  for (const raw of rawRaces) {
    const srcIds = getAllowedSourceIds(raw);
    if (srcIds.length === 0) continue;
    const rawName = decodeHtmlEntities(String(raw.name || '').trim());
    if (!rawName || !isPiClean(rawName)) continue;
    const descPlain = scrubFoundryText(raw.system?.description?.value || '');
    if (!isPiClean(descPlain)) continue;
    const id = makeUniqueId(`race-${slugify(rawName)}`, usedIds, raw._id);
    const sz = mapSizeLabel(raw.system?.size);
    const spd = Number(raw.system?.speeds?.land) || (sz === 'Small' ? 20 : 30);
    const entry = {
      schemaVersion: 3,
      ruleset: 'pf1',
      id,
      blueprint: 'race',
      name: rawName,
      type: 'Race',
      category: srcIds.includes('PZO1110') ? 'Core Race' : 'Featured Race',
      source: formatSourceLabel(srcIds),
      size: sz,
      baseSpeed: spd,
      race: {
        kind: 'race',
        size: sz,
        creatureType: 'Humanoid',
        speed: spd,
        bonusFeatAt1st: rawName.toLowerCase() === 'human',
        humanBonusSkillPoints: rawName.toLowerCase() === 'human'
      },
      effects: translateFoundryChanges(raw.system?.changes, id),
      shortDescription: truncateText(descPlain || `${rawName} playable race.`, 200),
      text: truncateText(descPlain || `${rawName} playable race.`, 900)
    };
    applyOverride(raw._id, raw, entry);
    racesOut.push(entry);
  }

  // Clean APG Archetypes
  const archetypesOut = buildCuratedApgArchetypes(classByName);

  // 2. Feats (CRB + APG + B1) & Generic APG Traits (PZO1115)
  const rawFeats = loadPack(path.join(fvPacks, 'feats'));
  const featsOut = [];
  for (const raw of rawFeats) {
    const srcIds = getAllowedSourceIds(raw);
    if (srcIds.length === 0) continue;
    const rawName = decodeHtmlEntities(String(raw.name || '').trim());
    if (!rawName || !isPiClean(rawName)) continue;
    const descPlain = scrubFoundryText(raw.system?.description?.value || '');
    if (!isPiClean(descPlain)) continue;
    const tags = Array.isArray(raw.system?.tags) ? raw.system.tags : [];
    const cat = tags[0] ? String(tags[0]) : 'General';
    const isCombat = tags.some(t => /combat/i.test(String(t)));
    const id = makeUniqueId(`feat-${slugify(rawName)}`, usedIds, raw._id);
    const entry = {
      schemaVersion: 3,
      ruleset: 'pf1',
      id,
      blueprint: 'feat',
      name: rawName,
      type: 'Feat',
      category: cat,
      source: formatSourceLabel(srcIds),
      featKind: 'feat',
      isFighterBonusFeat: isCombat,
      benefit: truncateText(scrubFoundryText(raw.system?.description?.summary || '') || descPlain, 320),
      effects: translateFoundryChanges(raw.system?.changes, id),
      shortDescription: truncateText(scrubFoundryText(raw.system?.description?.summary || '') || descPlain, 200),
      text: truncateText(descPlain || rawName, 900)
    };
    applyOverride(raw._id, raw, entry);
    featsOut.push(entry);
  }

  // Generic OGL APG Traits (`PZO1115`, excluding religion/region/campaign/faction & Golarion PI)
  const rawTraits = loadPack(path.join(contentSrc, 'pf-traits'));
  for (const raw of rawTraits) {
    const srcIds = getAllowedSourceIds(raw);
    if (!srcIds.includes('PZO1115')) continue;
    const tType = String(raw.system?.traitType || '').toLowerCase().trim();
    if (!['combat', 'faith', 'magic', 'social'].includes(tType)) continue;
    const rawName = decodeHtmlEntities(String(raw.name || '').trim());
    if (!rawName || !isPiClean(rawName)) continue;
    const descPlain = scrubFoundryText(raw.system?.description?.value || '');
    if (!isPiClean(descPlain)) continue;
    const id = makeUniqueId(`tr-${slugify(rawName)}`, usedIds, raw._id);
    const entry = {
      schemaVersion: 3,
      ruleset: 'pf1',
      id,
      blueprint: 'feat',
      name: rawName,
      type: 'Trait',
      category: tType.charAt(0).toUpperCase() + tType.slice(1),
      source: 'PF1e APG (PZO1115)',
      featKind: 'trait',
      effects: translateFoundryChanges(raw.system?.changes, id),
      shortDescription: truncateText(descPlain || `${rawName} trait.`, 200),
      text: truncateText(descPlain || `${rawName} trait.`, 900)
    };
    applyOverride(raw._id, raw, entry);
    featsOut.push(entry);
  }

  // 3. Spells (CRB + APG, explicit Cleric/Oracle & Sorcerer/Wizard list split)
  const spellsOut = [];
  const spellByFoundryId = new Map();
  for (const raw of rawSpells) {
    const srcIds = getAllowedSourceIds(raw);
    if (srcIds.length === 0) continue;
    const rawName = decodeHtmlEntities(String(raw.name || '').trim());
    if (!rawName || !isPiClean(rawName)) continue;
    const descPlain = scrubFoundryText(raw.system?.description?.value || '');
    if (!isPiClean(descPlain)) continue;
    const school = mapSpellSchool(raw.system?.school);
    const split = splitPf1SpellClasses(raw.system?.learnedAt?.class);
    const minLvl = split.list.length > 0 ? Math.min(...split.list.map(x => x.level)) : (Number(raw.system?.level) || 0);
    const firstAct = raw.system?.actions && typeof raw.system.actions === 'object' ? Object.values(raw.system.actions)[0] : null;
    const comps = [];
    if (raw.system?.components?.verbal) comps.push('V');
    if (raw.system?.components?.somatic) comps.push('S');
    if (raw.system?.components?.material) comps.push('M');
    if (raw.system?.components?.focus) comps.push('F');
    if (raw.system?.components?.divineFocus) comps.push('DF');

    const id = makeUniqueId(`spl-${slugify(rawName)}`, usedIds, raw._id);
    const entry = {
      schemaVersion: 3,
      ruleset: 'pf1',
      id,
      blueprint: 'spell',
      name: rawName,
      type: 'Spell',
      category: school,
      source: formatSourceLabel(srcIds),
      level: minLvl,
      school,
      spell: {
        system: 'spell',
        classLevels: split.list,
        school,
        descriptors: Array.isArray(raw.system?.types) ? raw.system.types : [],
        components: comps
      },
      learnedAt: {
        class: split.map,
        domain: (raw.system?.learnedAt?.domain && typeof raw.system.learnedAt.domain === 'object') ? raw.system.learnedAt.domain : {}
      },
      delivery: {
        action: mapActivationAction(firstAct?.activation?.type),
        castingTime: String(firstAct?.activation?.type || 'standard'),
        range: String(firstAct?.range?.units || 'personal'),
        area: firstAct?.area ? scrubFoundryText(firstAct.area) : null,
        target: firstAct?.target?.value ? scrubFoundryText(firstAct.target.value) : null,
        attack: firstAct?.actionType === 'msak' ? 'meleeTouch' : (firstAct?.actionType === 'rsak' ? 'rangedTouch' : 'none'),
        save: firstAct?.save?.description ? scrubFoundryText(firstAct.save.description) : '',
        spellResistance: raw.system?.sr === false ? 'No' : 'Yes'
      },
      lifecycle: {
        usage: { mode: 'spellSlot', slotLevel: minLvl },
        duration: mapDurationCode(firstAct?.duration?.units),
        durationText: scrubFoundryText(firstAct?.duration?.units || 'instantaneous'),
        dismissible: Boolean(firstAct?.duration?.dismiss)
      },
      effects: [],
      shortDescription: truncateText(scrubFoundryText(raw.system?.description?.summary || '') || descPlain, 200),
      text: truncateText(descPlain || rawName, 900)
    };
    applyOverride(raw._id, raw, entry);
    spellsOut.push(entry);
    spellByFoundryId.set(raw._id, entry);
  }

  // 3b. Attach V3 buff effects from Foundry packs/buffs/spells strictly onto already-accepted CRB/APG spells
  const spellBuffsDir = path.join(fvPacks, 'buffs', 'spells');
  let spellBuffsApplied = 0;
  if (fs.existsSync(spellBuffsDir)) {
    const rawSpellBuffs = loadPack(spellBuffsDir);
    const spellByName = new Map();
    for (const sp of spellsOut) {
      const k = String(sp.name || '').trim().toLowerCase();
      if (k && !spellByName.has(k)) spellByName.set(k, sp);
    }
    for (const rawBuff of rawSpellBuffs) {
      const rawDesc = String(rawBuff.system?.description?.value || '');
      const uuidMatch = rawDesc.match(/@UUID\[Compendium\.pf1\.spells\.Item\.([A-Za-z0-9]+)\]/i);
      let targetSpell = (uuidMatch && spellByFoundryId.get(uuidMatch[1])) || null;
      if (!targetSpell) {
        const bName = decodeHtmlEntities(String(rawBuff.name || '').trim()).toLowerCase();
        targetSpell = spellByName.get(bName) || null;
      }
      if (!targetSpell || (Array.isArray(targetSpell.effects) && targetSpell.effects.length > 0)) continue;
      const effects = translateFoundryChanges(rawBuff.system?.changes, targetSpell.id, { allowClFormulas: true });
      const changeFlags = Array.isArray(rawBuff.system?.changeFlags) ? rawBuff.system.changeFlags.map(f => String(f || '').trim().toLowerCase()) : [];
      if (changeFlags.includes('haste')) {
        effects.push({ id: `${targetSpell.id}-ef-haste-atk`, type: 'attack', attackMode: 'extra', extraKind: 'extraFull', count: 1, penalty: 0 });
        effects.push({ id: `${targetSpell.id}-ef-haste-spd`, type: 'stat', targets: ['speed.land'], mode: 'flat', value: 30, btype: 'Enhancement', capMultiplier: 2 });
      }
      if (targetSpell.id === 'spl-enlarge-person') {
        effects.push({ id: 'spl-enlarge-person-ef-sz-atkac', type: 'stat', targets: ['atk.all', 'ac.total'], mode: 'flat', value: -1, btype: 'Size' });
      } else if (targetSpell.id === 'spl-reduce-person') {
        effects.push({ id: 'spl-reduce-person-ef-sz-atkac', type: 'stat', targets: ['atk.all', 'ac.total'], mode: 'flat', value: 1, btype: 'Size' });
      }
      if (effects.length > 0) {
        targetSpell.effects = effects;
        spellBuffsApplied++;
      }
    }
  }

  // Populate base Domain `grants.spellLadder` from spells' `learnedAt.domain`
  const domainSpellMap = new Map();
  for (const sp of spellsOut) {
    const domMap = sp.learnedAt?.domain;
    if (!domMap || typeof domMap !== 'object') continue;
    for (const [dName, lvRaw] of Object.entries(domMap)) {
      const dk = String(dName || '').toLowerCase().trim().replace(/\s+/g, '');
      const lv = Number(lvRaw);
      if (!dk || !Number.isFinite(lv) || lv < 1 || lv > 9) continue;
      if (!domainSpellMap.has(dk)) domainSpellMap.set(dk, []);
      domainSpellMap.get(dk).push({ level: lv, spell: sp.name, refId: sp.id });
    }
  }
  const domByBaseKey = new Map();
  for (const dom of domainsOut) {
    const meta = Array.from(domainRawByFoundryId.values()).find(v => v.dom === dom);
    if (meta && meta.isSub) continue;
    const baseKey = String(dom.name || '')
      .replace(/\s*\([^)]*\)\s*/g, ' ')
      .replace(/\s+(?:Domain|Subdomain)\s*$/i, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .trim();
    const hits = domainSpellMap.get(baseKey);
    if (hits && hits.length > 0) {
      const byLvl = new Map();
      hits.slice().sort((a, b) => a.level - b.level || a.spell.localeCompare(b.spell)).forEach(item => {
        if (!byLvl.has(item.level)) byLvl.set(item.level, item);
      });
      dom.grants.spellLadder = Array.from(byLvl.values()).sort((a, b) => a.level - b.level);
    }
    domByBaseKey.set(baseKey, dom);
  }
  // Populate ALL APG Subdomain `grants.spellLadder`s by inheriting parent domain + swapping Replacement Domain Spells
  for (const { dom, rawHtml, isSub } of domainRawByFoundryId.values()) {
    if (!isSub) continue;
    const assocM = rawHtml.match(/Associated Domain\s*:?\s*(?:<\/strong>)?\s*:?[\s\S]{0,40}?@UUID\[Compendium\.pf1\.class-abilities\.(?:Item\.)?([A-Za-z0-9]+)\](?:\{([^}]+)\})?/i);
    const plainAssocM = !assocM ? rawHtml.match(/Associated Domain\s*:?\s*(?:<\/strong>)?\s*:?\s*([A-Za-z]+)(?:\s+Domain)?/i) : null;
    let parentDom = assocM && domainRawByFoundryId.get(assocM[1]) ? domainRawByFoundryId.get(assocM[1]).dom : null;
    if (!parentDom && assocM && assocM[2]) {
      const pk = assocM[2].replace(/\s+Domain\s*$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
      parentDom = domByBaseKey.get(pk) || null;
    }
    if (!parentDom && plainAssocM && plainAssocM[1]) {
      const pk = plainAssocM[1].replace(/\s+Domain\s*$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
      parentDom = domByBaseKey.get(pk) || null;
    }
    if (!parentDom) {
      const parenM = String(dom.name || '').match(/\(([^)]+)\)/);
      if (parenM) {
        const pk = parenM[1].replace(/\s+Domain\s*$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
        parentDom = domByBaseKey.get(pk) || null;
      }
    }
    const ladderMap = new Map();
    const resolvedParentKey = (assocM && assocM[2])
      ? assocM[2].replace(/\s+Domain\s*$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '')
      : (plainAssocM && plainAssocM[1] ? plainAssocM[1].replace(/\s+Domain\s*$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '') : '');
    if (parentDom && Array.isArray(parentDom.grants?.spellLadder)) {
      parentDom.grants.spellLadder.forEach(item => ladderMap.set(item.level, Object.assign({}, item)));
    } else if (resolvedParentKey && domainSpellMap.has(resolvedParentKey)) {
      domainSpellMap.get(resolvedParentKey).slice().sort((a, b) => a.level - b.level || a.spell.localeCompare(b.spell)).forEach(item => {
        if (!ladderMap.has(item.level)) ladderMap.set(item.level, Object.assign({}, item));
      });
    }
    const replSec = rawHtml.match(/Replacement Domain Spells<\/h3>([\s\S]*?)(?:<h[23]|$)/i);
    if (replSec) {
      for (const rm of replSec[1].matchAll(/(\d+)(?:st|nd|rd|th)[^@<]{0,20}@UUID\[Compendium\.pf1\.spells\.(?:Item\.)?([A-Za-z0-9]+)\]/gi)) {
        const lv = Number(rm[1]);
        const spObj = spellByFoundryId.get(rm[2]);
        if (lv >= 1 && lv <= 9 && spObj) {
          ladderMap.set(lv, { level: lv, spell: spObj.name, refId: spObj.id });
        }
      }
    }
    dom.grants.spellLadder = Array.from(ladderMap.values()).sort((a, b) => a.level - b.level);
  }

  // 4. Equipment: Weapons, Armor/Shields, Gear, Magic Items, Wondrous Items (CRB + APG)
  const equipOut = [];
  for (const raw of loadPack(path.join(fvPacks, 'weapons-and-ammo'))) {
    const srcIds = getAllowedSourceIds(raw);
    if (srcIds.length === 0) continue;
    const rawName = decodeHtmlEntities(String(raw.name || '').trim());
    if (!rawName || !isPiClean(rawName)) continue;
    const descPlain = scrubFoundryText(raw.system?.description?.unidentified || raw.system?.description?.value || '');
    if (!isPiClean(descPlain)) continue;
    const firstAct = raw.system?.actions && typeof raw.system.actions === 'object' ? Object.values(raw.system.actions)[0] : null;
    const wt = String(raw.system?.weaponSubtype || '').toLowerCase();
    const held = String(raw.system?.held || '').toLowerCase();
    const cat = String(raw.system?.subType || 'martial').toLowerCase();
    const isAmmo = /(arrow|bolt|bullet|dart|sling|ammo)/i.test(cat) || wt.includes('ammo');
    const catLabel = isAmmo ? 'Ammunition' : (cat === 'simple' ? 'Simple' : (cat === 'exotic' ? 'Exotic' : 'Martial'));
    const handedness = isAmmo
      ? 'ammo'
      : ((wt === '2h' || wt.includes('two') || held === '2h')
        ? 'twoHanded'
        : ((wt === 'light' || wt.includes('light')) ? 'light' : ((wt === 'ranged' || wt.includes('ranged')) ? 'ranged' : 'oneHanded')));
    const dmgRaw = isAmmo ? '' : String(firstAct?.damage?.parts?.[0]?.formula || '1d6').replace(/sizeRoll\((\d+),\s*(\d+)[^)]*\)/gi, '$1d$2');
    const cleanDmg = isAmmo ? null : (/^\d+d\d+$/.test(dmgRaw.trim()) ? dmgRaw.trim() : '1d6');
    const critMin = Number(firstAct?.ability?.critRange) || 20;
    const critMult = Number(firstAct?.ability?.critMult) || 2;
    const id = makeUniqueId(`wpn-${slugify(rawName)}`, usedIds, raw._id);
    const price = Number(raw.system?.price?.base ?? raw.system?.price) || 0;
    const weight = Number(raw.system?.weight?.value ?? raw.system?.weight) || 0;
    const entry = {
      schemaVersion: 3,
      ruleset: 'pf1',
      id,
      blueprint: 'weapon',
      name: rawName,
      type: isAmmo ? 'Gear' : 'Weapon',
      category: catLabel,
      source: formatSourceLabel(srcIds),
      slot: isAmmo ? 'Slotless' : 'Main Hand',
      cost: price,
      weight,
      item: { subtype: catLabel, slot: isAmmo ? 'Slotless' : 'Main Hand', consumable: isAmmo, price, casterLevel: 0 },
      ...(isAmmo ? {} : {
        weapon: {
          category: catLabel,
          handedness,
          damageDice: cleanDmg,
          dmgType: Array.isArray(firstAct?.damage?.parts?.[0]?.types) ? firstAct.damage.parts[0].types.join('/') : 'Physical',
          baseCritRange: critMin,
          keen: false,
          effectiveCritRange: critMin,
          critMultiplier: critMult,
          rangeIncrement: Number(firstAct?.range?.value) || null
        },
        handedness,
        critRange: critMin,
        critMult
      }),
      effects: [],
      shortDescription: truncateText(descPlain || (isAmmo ? `${rawName} ammunition.` : `${rawName} (${cleanDmg}, ${critMin === 20 ? '20' : critMin + '-20'}/x${critMult}).`), 200),
      text: truncateText(descPlain || rawName, 900)
    };
    applyOverride(raw._id, raw, entry);
    equipOut.push(entry);
  }

  for (const raw of loadPack(path.join(fvPacks, 'armors-and-shields'))) {
    const srcIds = getAllowedSourceIds(raw);
    if (srcIds.length === 0) continue;
    const rawName = decodeHtmlEntities(String(raw.name || '').trim());
    if (!rawName || !isPiClean(rawName)) continue;
    const descPlain = scrubFoundryText(raw.system?.description?.unidentified || raw.system?.description?.value || '');
    if (!isPiClean(descPlain)) continue;
    const isShield = String(raw.system?.subType || '').toLowerCase() === 'shield';
    const eqSub = String(raw.system?.equipmentSubtype || '').toLowerCase();
    const cat = isShield ? (eqSub.includes('tower') ? 'Tower Shield' : 'Shield') : (eqSub.includes('heavy') ? 'Heavy' : (eqSub.includes('medium') ? 'Medium' : 'Light'));
    const slot = isShield ? 'Off Hand' : 'Armor';
    const id = makeUniqueId(`${isShield ? 'shd' : 'arm'}-${slugify(rawName)}`, usedIds, raw._id);
    const price = Number(raw.system?.price?.base ?? raw.system?.price) || 0;
    const weight = Number(raw.system?.weight?.value ?? raw.system?.weight) || 0;
    const acVal = Number(raw.system?.armor?.value ?? raw.system?.armor) || 0;
    const maxDex = raw.system?.armor?.dex !== undefined && raw.system?.armor?.dex !== null ? Number(raw.system.armor.dex) : null;
    const rawAcp = Number(raw.system?.armor?.acp) || 0;
    const acp = rawAcp > 0 ? -rawAcp : rawAcp;
    const asf = Number(raw.system?.spellFailure) || 0;
    const entry = {
      schemaVersion: 3,
      ruleset: 'pf1',
      id,
      blueprint: 'armor',
      name: rawName,
      type: isShield ? 'Shield' : 'Armor',
      category: cat,
      source: formatSourceLabel(srcIds),
      slot,
      cost: price,
      weight,
      item: { subtype: isShield ? 'Shield' : 'Armor', slot, consumable: false, price, casterLevel: 0 },
      armor: { armorType: cat, armorBonus: acVal, maxDex, armorCheckPenalty: acp, arcaneSpellFailure: asf },
      acBonus: acVal,
      maxDex,
      checkPenalty: acp,
      spellFailure: asf,
      effects: [],
      shortDescription: truncateText(descPlain || `${rawName} (+${acVal} AC, ASF ${asf}%).`, 200),
      text: truncateText(descPlain || rawName, 900)
    };
    applyOverride(raw._id, raw, entry);
    equipOut.push(entry);
  }

  const itemSources = [
    ...loadPack(path.join(fvPacks, 'items'), /\/class-kits\//i),
    ...loadPack(path.join(contentSrc, 'pf-magic-items')),
    ...loadPack(path.join(contentSrc, 'pf-wondrous')),
    ...loadPack(path.join(contentSrc, 'pf-items')),
    ...loadPack(path.join(contentSrc, 'pf-goods-services'))
  ];
  const seenEquipNames = new Set(equipOut.map(e => `${e.type.toLowerCase()}:${e.name.toLowerCase()}`));
  for (const raw of itemSources) {
    const srcIds = getAllowedSourceIds(raw);
    if (srcIds.length === 0) continue;
    const rawName = decodeHtmlEntities(String(raw.name || '').trim());
    if (!rawName || !isPiClean(rawName)) continue;
    const dedupKey = `gear:${rawName.toLowerCase()}`;
    if (seenEquipNames.has(dedupKey)) continue;
    const descPlain = scrubFoundryText(raw.system?.description?.unidentified || raw.system?.description?.value || '');
    if (!isPiClean(descPlain)) continue;
    seenEquipNames.add(dedupKey);
    const rawPrice = raw.system?.price?.base ?? raw.system?.price;
    const price = Number(rawPrice) || 0;
    const rawWt = raw.system?.weight?.value ?? raw.system?.weight;
    const weight = Number(rawWt) || 0;
    const slot = mapBodySlot(raw.system?.slot, raw.system?.subType);
    const id = makeUniqueId(`itm-${slugify(rawName)}`, usedIds, raw._id);
    const effects = translateFoundryChanges(raw.system?.changes, id);
    // Recover structured RAW effects missing from upstream system.changes
    const bracerM = rawName.match(/^Bracers of Armor \+(\d+)$/i);
    if (bracerM && effects.length === 0) {
      effects.push({ id: `${id}-ac`, type: 'stat', targets: ['ac.armor'], mode: 'flat', value: Number(bracerM[1]), btype: 'Armor' });
    }
    const manualM = rawName.match(/^Manual of (Bodily Health|Gainful Exercise|Quickness of Action) \+(\d+)$/i);
    if (manualM && effects.length === 0) {
      const abKey = /bodily/i.test(manualM[1]) ? 'con' : (/gainful/i.test(manualM[1]) ? 'str' : 'dex');
      effects.push({ id: `${id}-inh`, type: 'stat', targets: [abKey], mode: 'flat', value: Number(manualM[2]), btype: 'Inherent' });
    }
    const tomeM = rawName.match(/^Tome of (Clear Thought|Leadership and Influence|Understanding) \+(\d+)$/i);
    if (tomeM && effects.length === 0) {
      const abKey = /clear thought/i.test(tomeM[1]) ? 'int' : (/leadership/i.test(tomeM[1]) ? 'cha' : 'wis');
      effects.push({ id: `${id}-inh`, type: 'stat', targets: [abKey], mode: 'flat', value: Number(tomeM[2]), btype: 'Inherent' });
    }
    const aomfM = rawName.match(/^Amulet of Mighty Fists \+(\d+)$/i);
    if (aomfM && effects.length === 0) {
      effects.push({ id: `${id}-mf`, type: 'stat', targets: ['atk.natural', 'dmg.natural', 'dmg.unarmed'], mode: 'flat', value: Number(aomfM[1]), btype: 'Enhancement' });
    }
    const entry = {
      schemaVersion: 3,
      ruleset: 'pf1',
      id,
      blueprint: 'item',
      name: rawName,
      type: 'Gear',
      category: String(raw.system?.subType || 'Gear').replace(/\b\w/g, c => c.toUpperCase()),
      source: formatSourceLabel(srcIds),
      slot,
      cost: price,
      weight,
      item: { subtype: String(raw.system?.subType || 'Gear'), slot, consumable: String(raw.type || '').toLowerCase() === 'consumable', price, casterLevel: Number(raw.system?.cl) || 0 },
      effects,
      shortDescription: truncateText(descPlain || rawName, 200),
      text: truncateText(descPlain || rawName, 900)
    };
    applyOverride(raw._id, raw, entry);
    equipOut.push(entry);
  }

  // 5. Monsters — Bestiary 1 (`PFRPG Bestiary`, `PZO1112`) from pf1-statblock-library
  const monstersOut = [];
  for (const raw of loadPack(sbB1Dir)) {
    const mon = parseBestiary1Statblock(raw, usedIds);
    if (mon) {
      applyOverride(raw._id, raw, mon);
      monstersOut.push(mon);
    }
  }

  // 6. Templates (Bestiary 1 `PZO1112`)
  const templatesOut = [];
  for (const raw of loadPack(path.join(fvPacks, 'monster-templates'))) {
    const srcIds = getAllowedSourceIds(raw);
    if (!srcIds.includes('PZO1112')) continue;
    const rawName = decodeHtmlEntities(String(raw.name || '').trim());
    if (!rawName || !isPiClean(rawName)) continue;
    const descPlain = scrubFoundryText(raw.system?.description?.value || '');
    if (!isPiClean(descPlain)) continue;
    const id = makeUniqueId(`tpl-${slugify(rawName)}`, usedIds, raw._id);
    const entry = {
      schemaVersion: 3,
      ruleset: 'pf1',
      id,
      blueprint: 'template',
      name: rawName,
      type: 'Template',
      category: 'Monster Template',
      source: 'PF1e B1 (PZO1112)',
      effects: translateFoundryChanges(raw.system?.changes, id),
      shortDescription: truncateText(descPlain || `${rawName} template.`, 200),
      text: truncateText(descPlain || rawName, 900)
    };
    applyOverride(raw._id, raw, entry);
    templatesOut.push(entry);
  }

  // 7. Companions (3 OGL APG Eidolon Base Forms + generic Animal Companion chassis reference)
  const companionsOut = [
    {
      schemaVersion: 3, ruleset: 'pf1', id: 'cmp-eidolon-biped', blueprint: 'monster', name: 'Eidolon (Biped)',
      type: 'Monster', category: 'Outsider', source: 'PF1e APG (PZO1115)', cr: '1',
      monster: { size: 'Medium', creatureType: 'Outsider', subtypes: ['Eidolon'], alignment: 'N', environment: 'Any', cr: '1', crNumeric: 1, levelAdjustment: null, hitDice: { count: 1, die: 'd10', bonusHp: 1, avgHp: 6, formula: '1d10+1' }, init: 1, speeds: { land: 30, fly: 0, flyManeuverability: null, swim: 0, climb: 0, burrow: 0 }, ac: { total: 13, touch: 11, flatFooted: 12, naturalArmor: 2, armor: 0, shield: 0, deflection: 0, size: 0 }, bab: 1, cmb: 4, cmd: 15, saves: { fort: 3, ref: 1, will: 2 }, abilities: { str: 16, dex: 12, con: 13, int: 7, wis: 10, cha: 11 }, space: 5, reach: 5, senses: 'darkvision 60 ft.', dr: null, sr: 0, attacks: [{ mode: 'melee', summary: '2 claws (1d4)' }] },
      effects: [], shortDescription: 'APG Biped Eidolon base form (Str 16, Dex 12, Con 13, 2 claws).', text: 'Biped Eidolon base form (OGL APG Table 2-9).'
    },
    {
      schemaVersion: 3, ruleset: 'pf1', id: 'cmp-eidolon-quadruped', blueprint: 'monster', name: 'Eidolon (Quadruped)',
      type: 'Monster', category: 'Outsider', source: 'PF1e APG (PZO1115)', cr: '1',
      monster: { size: 'Medium', creatureType: 'Outsider', subtypes: ['Eidolon'], alignment: 'N', environment: 'Any', cr: '1', crNumeric: 1, levelAdjustment: null, hitDice: { count: 1, die: 'd10', bonusHp: 1, avgHp: 6, formula: '1d10+1' }, init: 2, speeds: { land: 40, fly: 0, flyManeuverability: null, swim: 0, climb: 0, burrow: 0 }, ac: { total: 14, touch: 12, flatFooted: 12, naturalArmor: 2, armor: 0, shield: 0, deflection: 0, size: 0 }, bab: 1, cmb: 3, cmd: 15, saves: { fort: 3, ref: 4, will: 0 }, abilities: { str: 14, dex: 14, con: 13, int: 7, wis: 10, cha: 11 }, space: 5, reach: 5, senses: 'darkvision 60 ft.', dr: null, sr: 0, attacks: [{ mode: 'melee', summary: 'bite (1d6)' }] },
      effects: [], shortDescription: 'APG Quadruped Eidolon base form (40 ft. land speed, bite).', text: 'Quadruped Eidolon base form (OGL APG Table 2-9).'
    },
    {
      schemaVersion: 3, ruleset: 'pf1', id: 'cmp-eidolon-serpentine', blueprint: 'monster', name: 'Eidolon (Serpentine)',
      type: 'Monster', category: 'Outsider', source: 'PF1e APG (PZO1115)', cr: '1',
      monster: { size: 'Medium', creatureType: 'Outsider', subtypes: ['Eidolon'], alignment: 'N', environment: 'Any', cr: '1', crNumeric: 1, levelAdjustment: null, hitDice: { count: 1, die: 'd10', bonusHp: 1, avgHp: 6, formula: '1d10+1' }, init: 3, speeds: { land: 20, fly: 0, flyManeuverability: null, swim: 0, climb: 20, burrow: 0 }, ac: { total: 15, touch: 13, flatFooted: 12, naturalArmor: 2, armor: 0, shield: 0, deflection: 0, size: 0 }, bab: 1, cmb: 2, cmd: 15, saves: { fort: 1, ref: 5, will: 2 }, abilities: { str: 12, dex: 16, con: 13, int: 7, wis: 10, cha: 11 }, space: 5, reach: 5, senses: 'darkvision 60 ft.', dr: null, sr: 0, attacks: [{ mode: 'melee', summary: 'bite (1d6), tail slap (1d6)' }] },
      effects: [], shortDescription: 'APG Serpentine Eidolon base form (climb 20 ft., bite + tail slap).', text: 'Serpentine Eidolon base form (OGL APG Table 2-9).'
    }
  ];

  // 8. Core Combat Rules (CRB Maneuvers & Key Rules)
  const combatRulesOut = [
    { schemaVersion: 3, ruleset: 'pf1', id: 'cmb-bull-rush', blueprint: 'rule', name: 'Bull Rush', type: 'Rule', category: 'Combat Maneuver', source: 'PF1e CRB (PZO1110)', effects: [], shortDescription: 'Push an opponent back using a CMB check against target CMD.', text: 'Standard action or part of a charge. Compare CMB vs. target CMD (grounded Stability bonus applies).' },
    { schemaVersion: 3, ruleset: 'pf1', id: 'cmb-disarm', blueprint: 'rule', name: 'Disarm', type: 'Rule', category: 'Combat Maneuver', source: 'PF1e CRB (PZO1110)', effects: [], shortDescription: 'Knock a held weapon or item free using CMB vs. CMD.', text: 'Replaces a melee attack. Compare CMB vs. target CMD.' },
    { schemaVersion: 3, ruleset: 'pf1', id: 'cmb-grapple', blueprint: 'rule', name: 'Grapple', type: 'Rule', category: 'Combat Maneuver', source: 'PF1e CRB (PZO1110)', effects: [], shortDescription: 'Restrain a target using CMB vs. CMD.', text: 'Standard action to initiate grapple; both combatants gain grappled condition on success.' },
    { schemaVersion: 3, ruleset: 'pf1', id: 'cmb-overrun', blueprint: 'rule', name: 'Overrun', type: 'Rule', category: 'Combat Maneuver', source: 'PF1e CRB (PZO1110)', effects: [], shortDescription: 'Move through a square occupied by an opponent using CMB vs. CMD.', text: 'Standard action or part of a charge. Compare CMB vs. target CMD.' },
    { schemaVersion: 3, ruleset: 'pf1', id: 'cmb-sunder', blueprint: 'rule', name: 'Sunder', type: 'Rule', category: 'Combat Maneuver', source: 'PF1e CRB (PZO1110)', effects: [], shortDescription: 'Damage a weapon or worn item using CMB vs. CMD.', text: 'Replaces a melee attack. Compare CMB vs. target CMD.' },
    { schemaVersion: 3, ruleset: 'pf1', id: 'cmb-trip', blueprint: 'rule', name: 'Trip', type: 'Rule', category: 'Combat Maneuver', source: 'PF1e CRB (PZO1110)', effects: [], shortDescription: 'Knock an opponent prone using CMB vs. CMD.', text: 'Replaces a melee attack. Compare CMB vs. target CMD (grounded Stability bonus applies).' },
    { schemaVersion: 3, ruleset: 'pf1', id: 'cmb-dirty-trick', blueprint: 'rule', name: 'Dirty Trick', type: 'Rule', category: 'Combat Maneuver', source: 'PF1e APG (PZO1115)', effects: [], shortDescription: 'Inflict a temporary hindering condition (blinded, dazzled, deafened, entangled, shaken, sickened).', text: 'Standard action. Compare CMB vs. target CMD.' },
    { schemaVersion: 3, ruleset: 'pf1', id: 'cmb-drag', blueprint: 'rule', name: 'Drag', type: 'Rule', category: 'Combat Maneuver', source: 'PF1e APG (PZO1115)', effects: [], shortDescription: 'Pull a foe backward along a straight line using CMB vs. CMD.', text: 'Standard action. Compare CMB vs. target CMD.' },
    { schemaVersion: 3, ruleset: 'pf1', id: 'cmb-reposition', blueprint: 'rule', name: 'Reposition', type: 'Rule', category: 'Combat Maneuver', source: 'PF1e APG (PZO1115)', effects: [], shortDescription: 'Move a foe into another square within reach using CMB vs. CMD.', text: 'Standard action. Compare CMB vs. target CMD.' },
    { schemaVersion: 3, ruleset: 'pf1', id: 'cmb-steal', blueprint: 'rule', name: 'Steal', type: 'Rule', category: 'Combat Maneuver', source: 'PF1e APG (PZO1115)', effects: [], shortDescription: 'Take a loose item from an opponent using CMB vs. CMD.', text: 'Standard action. Compare CMB vs. target CMD.' }
  ];

  // Check for dump-hashes flag (used when authoring pf1_overrides.json)
  if (args.dumpHashes) {
    const wanted = /Power Attack|Deadly Aim|Agile Maneuvers|Improved Trip|Combat Expertise|Extra Rage Power|Extra Channel|Reactionary|Dwarf/i;
    for (const [fid, info] of rawHashesByFoundryId.entries()) {
      if (wanted.test(info.name)) console.log(`${fid}\t${info.hash}\t${info.name}`);
    }
    return;
  }

  // Verify every declared override was actually found and matched
  for (const ovId of Object.keys(overrides)) {
    if (!seenOverrideIds.has(ovId)) {
      throw new Error(`Override entry "${ovId}" was NOT found in pinned CRB/APG/B1 upstream sources.`);
    }
  }
  if (parseErrors > 0) {
    throw new Error(`Aborted due to ${parseErrors} YAML parse error(s).`);
  }

  // Sort every output deterministically by immutable id
  const byId = (a, b) => String(a.id).localeCompare(String(b.id));
  const wave1Mod = require('./pf1_wave1_mechanics.js');
  const crCombined = [...classesOut, ...archetypesOut, ...racesOut, ...finalCabs];
  wave1Mod.applyWave1ToCorpus(crCombined);
  const chunksMap = {
    'srd_classes_races.json': { eagerLoad: true, data: crCombined.sort(byId) },
    'srd_feats.json':         { eagerLoad: true, data: featsOut.sort(byId) },
    'srd_spells.json':        { eagerLoad: true, data: spellsOut.sort(byId) },
    'srd_equipment.json':     { eagerLoad: true, data: equipOut.sort(byId) },
    'srd_domains.json':       { eagerLoad: true, data: domainsOut.sort(byId) },
    'srd_combat_rules.json':  { eagerLoad: true, data: combatRulesOut.sort(byId) },
    'srd_companions.json':    { eagerLoad: true, data: companionsOut.sort(byId) },
    'srd_templates.json':     { eagerLoad: true, data: templatesOut.sort(byId) },
    'srd_monsters.json':      { eagerLoad: false, data: monstersOut.sort(byId) }
  };

  fs.mkdirSync(args.outDir, { recursive: true });
  const chunksMeta = {};
  const indexRows = [];
  const bookCounts = {};
  const allHashes = [];

  for (const [chunkName, cfg] of Object.entries(chunksMap)) {
    const outPath = path.join(args.outDir, chunkName);
    const jsonText = JSON.stringify(cfg.data, null, 2) + '\n';
    fs.writeFileSync(outPath, jsonText, 'utf8');
    const hash = sha256Hex(jsonText).slice(0, 16);
    allHashes.push(hash);
    chunksMeta[chunkName] = {
      count: cfg.data.length,
      bytes: Buffer.byteLength(jsonText, 'utf8'),
      hash,
      eagerLoad: cfg.eagerLoad
    };
    for (const rec of cfg.data) {
      const bm = String(rec.source || '').match(/PZO(1110|1115|1112)/);
      const bCode = bm ? ALLOWED_BOOK_ABBREV['PZO' + bm[1]] : 'CRB';
      bookCounts[bCode] = (bookCounts[bCode] || 0) + 1;
      const row = {
        id: rec.id,
        n: rec.name,
        t: rec.type,
        c: rec.category || '',
        s: rec.slot || 'None',
        f: chunkName
      };
      if (rec.type === 'Spell' && rec.level !== undefined) row.l = rec.level;
      else if (rec.type === 'Monster' && rec.cr !== undefined) row.l = rec.cr;
      if (rec.isFighterBonusFeat) row.fb = 1;
      if (rec.subCategory) row.sc = rec.subCategory;
      if (rec.pool) row.p = rec.pool;
      indexRows.push(row);
    }
  }

  indexRows.sort((a, b) => a.id.localeCompare(b.id));
  const sortedBookCounts = {};
  Object.keys(bookCounts).sort().forEach(k => { sortedBookCounts[k] = bookCounts[k]; });
  allHashes.push(sha256Hex(JSON.stringify({ index: indexRows, bookCounts: sortedBookCounts })).slice(0, 16));
  const compendiumHash = sha256Hex(allHashes.join(':')).slice(0, 16);

  const srdIndex = {
    schemaVersion: 3,
    ruleset: 'pf1',
    version: '3.0.0',
    compendiumHash,
    generatedAt: DETERMINISTIC_GENERATED_AT,
    upstreamCommits: Object.fromEntries(Object.entries(PINNED_SOURCES).map(([k, v]) => [k, v.commit])),
    allowedBooks: ['PZO1110', 'PZO1115', 'PZO1112'],
    publicDeities: 0,
    totalEntries: indexRows.length,
    bookCounts: sortedBookCounts,
    chunks: chunksMeta,
    index: indexRows
  };
  fs.writeFileSync(path.join(args.outDir, 'srd_index.json'), JSON.stringify(srdIndex, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(args.outDir, 'OPEN_GAME_LICENSE.md'), buildOpenGameLicenseMd(), 'utf8');

  console.log(`✅ Built Pure V3 PF1e OGL corpus in ${args.outDir} (${indexRows.length} entries, ${Object.keys(chunksMeta).length} chunks):`);
  for (const [k, m] of Object.entries(chunksMeta)) {
    console.log(`   • ${k.padEnd(24)} : ${String(m.count).padStart(4)} entries (${Math.round(m.bytes / 1024)} KB)`);
  }
  console.log(`   • Books                    : ${JSON.stringify(sortedBookCounts)}`);
  console.log(`   • Overrides applied        : ${seenOverrideIds.size}`);
  console.log(`   • Spell buff effects linked: ${spellBuffsApplied}`);
  console.log(`   • compendiumHash           : ${compendiumHash}`);
}

if (require.main === module) {
  try {
    main();
  } catch (err) {
    console.error(`❌ build_pf1_srd FAILED: ${err.message}`);
    process.exit(1);
  }
}

module.exports = { parseYaml, scrubFoundryText, recordContentHash, GOLARION_PI_PATTERN, ALLOWED_BOOKS, PINNED_SOURCES };
