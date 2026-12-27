#!/usr/bin/env node
'use strict';

/**
 * Hardcoded Database Path Gate (`tools/database_path_gate.js`)
 * Bans literal `'database/srd_*'` / `"database/srd_*"` / `` `database/srd_*` `` paths in runtime files.
 */
const fs = require('fs');
const path = require('path');

const EXCLUDE_FILES = new Set([
  'character.html',
  'char_modals.js',
  'hero_silhouette_data.js',
  'tailwind.config.js'
]);

const HARDCODED_DB_PATH_RX = /['"`]database[\\/](?:srd_|lego_patterns\.json|mic_compendium\.json)/;

function collectRuntimeFiles(rootDir) {
  const out = [];
  for (const f of fs.readdirSync(rootDir).sort()) {
    if (!/\.(js|html)$/i.test(f) || EXCLUDE_FILES.has(f)) continue;
    const abs = path.join(rootDir, f);
    if (fs.statSync(abs).isFile()) out.push({ rel: f, abs });
  }
  const rsDir = path.join(rootDir, 'rulesets');
  if (fs.existsSync(rsDir)) {
    for (const f of fs.readdirSync(rsDir).sort()) {
      if (!/\.js$/i.test(f) || f === 'registry.js') continue;
      const abs = path.join(rsDir, f);
      if (fs.statSync(abs).isFile()) out.push({ rel: 'rulesets/' + f, abs });
    }
  }
  const apiDir = path.join(rootDir, 'api');
  if (fs.existsSync(apiDir)) {
    for (const f of fs.readdirSync(apiDir).sort()) {
      if (!/\.js$/i.test(f)) continue;
      const abs = path.join(apiDir, f);
      if (fs.statSync(abs).isFile()) out.push({ rel: 'api/' + f, abs });
    }
  }
  return out;
}

function runDatabasePathGate(rootDir = path.resolve(__dirname, '..')) {
  const files = collectRuntimeFiles(rootDir);
  const violations = [];
  for (const { rel, abs } of files) {
    const lines = fs.readFileSync(abs, 'utf8').split(/\r?\n/);
    lines.forEach((rawLine, idx) => {
      const t = rawLine.trim();
      if (!t || t.startsWith('//') || t.startsWith('/*') || t.startsWith('*') || t.startsWith('<!--')) return;
      if (HARDCODED_DB_PATH_RX.test(rawLine)) {
        violations.push({
          file: rel,
          line: idx + 1,
          snippet: t.slice(0, 120)
        });
      }
    });
  }
  return { ok: violations.length === 0, scannedFiles: files.length, violations };
}

function formatSummary(res) {
  return `   • Database path gate: ${res.violations.length} hardcoded path(s) across ${res.scannedFiles} runtime file(s)`;
}

if (require.main === module) {
  const res = runDatabasePathGate();
  console.log(formatSummary(res));
  if (!res.ok) {
    res.violations.forEach((v) => console.error(`   ❌ ${v.file}:${v.line}: ${v.snippet}`));
    process.exit(1);
  }
}

module.exports = { runDatabasePathGate, formatSummary };
