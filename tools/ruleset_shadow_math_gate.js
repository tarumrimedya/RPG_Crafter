#!/usr/bin/env node
'use strict';

/**
 * Shadow-Math Gate (`tools/ruleset_shadow_math_gate.js`)
 * Bans hardcoded D&D 3.5e rules math outside `rulesets/*.js` plugins.
 */
const fs = require('fs');
const path = require('path');

const EXCLUDE_FILES = new Set([
  'character.html',
  'char_modals.js',
  'hero_silhouette_data.js',
  'tailwind.config.js'
]);

const RULES = [
  {
    id: 'skill_max_rank_plus3',
    label: '3.5e max skill rank formula (level + 3)',
    rx: /\b(?:lvl|level|effLvl|charLevel|totalHd|totalCharacterLevel)\s*\+\s*3\b/
  },
  {
    id: 'skill_pts_x4',
    label: '3.5e Lv1 skill points x4 multiplier',
    rx: /\b(?:rawPts|perLvl)\s*\*\s*4\b/
  },
  {
    id: 'inline_good_save',
    label: 'inline good base save formula (use ruleset.calcBaseSave)',
    rx: /Math\.floor\s*\(\s*2\s*\+\s*\(?\s*[\w.]+\s*\/\s*2\s*\)?\s*\)|2\s*\+\s*Math\.floor\s*\(\s*[\w.]+\s*\/\s*2\s*\)/
  },
  {
    id: 'hardcoded_size_table',
    label: 'hardcoded creature size modifier table (use active ruleset)',
    rx: /Fine\s*:\s*-?16\b.*Diminutive\s*:\s*-?12\b|fine\s*:\s*8\b.*diminutive\s*:\s*4\b|Fine\s*:\s*8\b.*Diminutive\s*:\s*4\b/
  },
  {
    id: 'hardcoded_tumble_threshold',
    label: 'hardcoded Tumble >= 5 defensive stance threshold (use resolveDefensiveStanceBonus)',
    rx: /\btumbleRanks\s*>=\s*5\b|\bhasTumble5\b/
  }
];

function isCommentOnlyLine(line) {
  const t = String(line || '').trim();
  return !t || t.startsWith('//') || t.startsWith('/*') || t.startsWith('*') || t.startsWith('<!--');
}

function stripTrailingComment(line) {
  return String(line || '').replace(/^\s*\/\/.*$/, '').replace(/\s+\/\/[^'"]*$/, '');
}

function collectRuntimeFiles(rootDir) {
  const out = [];
  for (const f of fs.readdirSync(rootDir).sort()) {
    if (!/\.(js|html)$/i.test(f) || EXCLUDE_FILES.has(f)) continue;
    const abs = path.join(rootDir, f);
    if (fs.statSync(abs).isFile()) out.push({ rel: f, abs });
  }
  const apiDir = path.join(rootDir, 'api');
  if (fs.existsSync(apiDir)) {
    for (const f of fs.readdirSync(apiDir).sort()) {
      if (!/\.js$/i.test(f)) continue;
      const abs = path.join(apiDir, f);
      if (fs.statSync(abs).isFile()) out.push({ rel: 'api/' + f, abs });
    }
  }
  const smokeDir = path.join(rootDir, 'tools', 'ui_smoke');
  if (fs.existsSync(smokeDir)) {
    for (const f of fs.readdirSync(smokeDir).sort()) {
      if (!/\.js$/i.test(f)) continue;
      const abs = path.join(smokeDir, f);
      if (fs.statSync(abs).isFile()) out.push({ rel: 'tools/ui_smoke/' + f, abs });
    }
  }
  return out;
}

const MULTILINE_RULES = [
  {
    id: 'hardcoded_size_table_multiline',
    label: 'hardcoded multi-line creature size modifier table (use active ruleset)',
    rx: /Fine\s*:\s*-?16[\s\S]{0,120}Diminutive\s*:\s*-?12|fine\s*:\s*8[\s\S]{0,120}diminutive\s*:\s*4|Fine\s*:\s*8[\s\S]{0,120}Diminutive\s*:\s*4/
  }
];

function runShadowMathGate(rootDir = path.resolve(__dirname, '..')) {
  const files = collectRuntimeFiles(rootDir);
  const violations = [];
  for (const { rel, abs } of files) {
    const rawText = fs.readFileSync(abs, 'utf8');
    const lines = rawText.split(/\r?\n/);
    lines.forEach((rawLine, idx) => {
      if (isCommentOnlyLine(rawLine)) return;
      const code = stripTrailingComment(rawLine);
      for (const rule of RULES) {
        if (rule.rx.test(code)) {
          violations.push({
            file: rel,
            line: idx + 1,
            rule: rule.id,
            label: rule.label,
            snippet: code.trim().slice(0, 120)
          });
        }
      }
    });
    for (const mrule of MULTILINE_RULES) {
      const m = rawText.match(mrule.rx);
      if (m) {
        const lineNum = rawText.slice(0, m.index).split(/\r?\n/).length;
        violations.push({
          file: rel,
          line: lineNum,
          rule: mrule.id,
          label: mrule.label,
          snippet: m[0].replace(/\s+/g, ' ').slice(0, 120)
        });
      }
    }
  }
  return { ok: violations.length === 0, scannedFiles: files.length, violations };
}

function formatSummary(res) {
  return `   • Shadow-math gate: ${res.violations.length} violation(s) across ${res.scannedFiles} runtime file(s)`;
}

if (require.main === module) {
  const res = runShadowMathGate();
  console.log(formatSummary(res));
  if (!res.ok) {
    res.violations.forEach((v) => console.error(`   ❌ ${v.file}:${v.line} [${v.rule}] ${v.label}: ${v.snippet}`));
    process.exit(1);
  }
}

module.exports = { runShadowMathGate, formatSummary };
