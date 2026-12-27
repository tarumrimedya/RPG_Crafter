#!/usr/bin/env node
'use strict';

/**
 * Runtime Symbol, DOM ID & Bridge Integrity Gate
 *
 * Catches silent runtime ReferenceError / TypeError regressions caused by
 * pruning helpers, constants, bridge methods, or DOM elements:
 *   1. Unresolved UPPER_SNAKE_CASE constants (e.g. deleted STAT_KEYS / POINT_BUY_COST_TABLE).
 *   2. Unresolved unguarded bare function calls (ident() without typeof guard).
 *   3. CalmModals bridge contract mismatches (sheet_*.js -> char_*.js registerBridge exports).
 *   4. Direct unguarded dereferences of nonexistent DOM IDs (getElementById('x').prop).
 *
 * Usage:
 *   node tools/symbol_integrity_gate.js
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

const HTML_FILES = ['index.html', 'hub.html', 'login.html', 'forge_sandbox.html'];

const RUNTIME_TARGET_FILES = [
  'char_hud.js',
  'char_combat.js',
  'char_spells.js',
  'char_progression.js',
  'char_inventory.js',
  'sheet_shell.js',
  'sheet_spine.js',
  'sheet_play.js',
  'sheet_prep.js',
  'sheet_gear.js',
  'sheet_build.js',
  'sheet_modals.js',
  'ui_shared.js',
  'ui_components.js',
  'rule_engine.js',
  'char_store.js'
];

const JS_KEYWORDS = new Set([
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'catch', 'return',
  'throw', 'new', 'typeof', 'instanceof', 'void', 'delete', 'in', 'of',
  'await', 'async', 'yield', 'function', 'class', 'try', 'finally', 'break',
  'continue', 'default', 'super', 'import', 'export', 'with', 'debugger',
  'let', 'const', 'var'
]);

const BUILTIN_GLOBALS = new Set([
  // ECMAScript built-ins
  'Object', 'Array', 'String', 'Number', 'Boolean', 'Symbol', 'BigInt', 'Math',
  'Date', 'RegExp', 'Error', 'TypeError', 'RangeError', 'ReferenceError',
  'SyntaxError', 'URIError', 'EvalError', 'AggregateError', 'Map', 'Set',
  'WeakMap', 'WeakSet', 'WeakRef', 'FinalizationRegistry', 'Promise', 'Proxy',
  'Reflect', 'JSON', 'Intl', 'Function', 'ArrayBuffer', 'SharedArrayBuffer',
  'DataView', 'Uint8Array', 'Uint8ClampedArray', 'Int8Array', 'Uint16Array',
  'Int16Array', 'Uint32Array', 'Int32Array', 'Float32Array', 'Float64Array',
  'BigInt64Array', 'BigUint64Array', 'TextEncoder', 'TextDecoder',
  // Global values & functions
  'undefined', 'null', 'true', 'false', 'NaN', 'Infinity', 'arguments', 'this',
  'eval', 'isNaN', 'isFinite', 'parseInt', 'parseFloat', 'encodeURI',
  'decodeURI', 'encodeURIComponent', 'decodeURIComponent', 'escape', 'unescape',
  'structuredClone', 'atob', 'btoa', 'queueMicrotask', 'reportError',
  // Browser / Web APIs
  'window', 'document', 'navigator', 'location', 'history', 'localStorage',
  'sessionStorage', 'console', 'performance', 'crypto', 'screen', 'globalThis',
  'self', 'top', 'parent', 'frames', 'indexedDB', 'caches', 'fetch', 'Headers',
  'Request', 'Response', 'AbortController', 'AbortSignal', 'URL',
  'URLSearchParams', 'Blob', 'File', 'FileReader', 'FormData', 'Event',
  'CustomEvent', 'KeyboardEvent', 'MouseEvent', 'PointerEvent', 'InputEvent',
  'FocusEvent', 'MessageEvent', 'StorageEvent', 'ErrorEvent',
  'PromiseRejectionEvent', 'MutationObserver', 'ResizeObserver',
  'IntersectionObserver', 'DOMParser', 'XMLSerializer', 'Image', 'Audio',
  'AudioContext', 'webkitAudioContext', 'HTMLElement', 'Element', 'Node',
  'NodeFilter', 'Document', 'Window', 'CSS', 'Performance', 'Crypto',
  'BroadcastChannel', 'MessageChannel', 'Worker', 'WebSocket', 'EventSource',
  'XMLHttpRequest', 'ClipboardItem', 'DOMException', 'Range', 'Selection',
  'alert', 'confirm', 'prompt', 'setTimeout', 'clearTimeout', 'setInterval',
  'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame',
  'requestIdleCallback', 'cancelIdleCallback', 'getComputedStyle', 'matchMedia',
  'scrollTo', 'scrollBy', 'open', 'close', 'print', 'focus', 'blur',
  'postMessage', 'addEventListener', 'removeEventListener', 'dispatchEvent',
  'getSelection',
  // Node / CJS / UMD / CDN globals
  'global', 'process', 'Buffer', 'module', 'exports', 'require', '__dirname',
  '__filename', 'THREE', 'CANNON', 'supabase', 'lucide', 'marked', 'DOMPurify',
  'Chart', 'Mermaid'
]);

const REGEX_PRECEDERS = new Set([
  '=', '(', '[', ',', ';', ':', '?', '!', '&', '|', '^', '~', '+', '-', '*', '/', '%', '<', '>', '{', '}'
]);
const REGEX_PREV_KEYWORDS = new Set([
  'return', 'typeof', 'void', 'delete', 'throw', 'in', 'of', 'await', 'yield', 'case', 'else'
]);

/**
 * Strips comments, quoted strings, regex literals, and static template text
 * while preserving line count and `${...}` template expressions.
 * @param {string} src
 * @returns {string}
 */
function stripNonCode(src) {
  const out = [];
  let i = 0;
  const n = src.length;
  let lastSigChar = ';';
  let lastIdent = '';

  const canPrecedeRegex = () => REGEX_PRECEDERS.has(lastSigChar) || REGEX_PREV_KEYWORDS.has(lastIdent);

  const pushBlankSlice = (start, end) => {
    let chunk = '';
    for (let k = start; k < end; k++) {
      if (src[k] === '\n') chunk += '\n';
    }
    if (chunk) out.push(chunk);
  };

  const scanString = (quote) => {
    const start = i;
    i++;
    while (i < n && src[i] !== quote) {
      if (src[i] === '\\') { i += 2; continue; }
      i++;
    }
    if (i < n) i++;
    out.push(' ');
    pushBlankSlice(start, i);
    lastSigChar = quote;
    lastIdent = '';
  };

  const scanTemplate = () => {
    i++;
    out.push(' ');
    let segStart = i;
    while (i < n) {
      if (src[i] === '\\') { i += 2; continue; }
      if (src[i] === '`') {
        pushBlankSlice(segStart, i);
        out.push(' ');
        i++;
        lastSigChar = '`';
        lastIdent = '';
        return;
      }
      if (src[i] === '$' && src[i + 1] === '{') {
        pushBlankSlice(segStart, i);
        out.push('  ');
        i += 2;
        lastSigChar = '{';
        lastIdent = '';
        let braceDepth = 1;
        while (i < n && braceDepth > 0) {
          const c2 = src[i];
          const n2 = src[i + 1];
          if (c2 === '/' && n2 === '/') {
            while (i < n && src[i] !== '\n') i++;
            continue;
          }
          if (c2 === '/' && n2 === '*') {
            const cStart = i; i += 2;
            while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
            if (i < n) i += 2;
            pushBlankSlice(cStart, i);
            continue;
          }
          if (c2 === "'" || c2 === '"') { scanString(c2); continue; }
          if (c2 === '`') { scanTemplate(); continue; }
          if (c2 === '/' && canPrecedeRegex()) { scanRegex(); continue; }
          if (c2 === '{') braceDepth++;
          else if (c2 === '}') braceDepth--;
          out.push(braceDepth === 0 ? ' ' : c2);
          if (c2 !== ' ' && c2 !== '\t' && c2 !== '\r' && c2 !== '\n') {
            updateTokenState(c2);
          }
          i++;
        }
        segStart = i;
        continue;
      }
      i++;
    }
    pushBlankSlice(segStart, i);
  };

  const scanRegex = () => {
    const start = i;
    i++;
    let inClass = false;
    while (i < n) {
      const ch = src[i];
      if (ch === '\\') { i += 2; continue; }
      if (ch === '\n' || ch === '\r') break;
      if (ch === '[') inClass = true;
      else if (ch === ']' && inClass) inClass = false;
      else if (ch === '/' && !inClass) {
        i++;
        while (i < n && /[a-z]/i.test(src[i])) i++;
        out.push(' ');
        pushBlankSlice(start, i);
        lastSigChar = 'r';
        lastIdent = '';
        return;
      }
      i++;
    }
    out.push(' ');
    pushBlankSlice(start, i);
    lastSigChar = '/';
    lastIdent = '';
  };

  const updateTokenState = (ch) => {
    if (/[A-Za-z0-9_$]/.test(ch)) {
      lastIdent = (/[A-Za-z0-9_$]/.test(lastSigChar) ? lastIdent + ch : ch);
      lastSigChar = ch;
    } else {
      lastIdent = '';
      lastSigChar = ch;
    }
  };

  let codeStart = 0;
  while (i < n) {
    const ch = src[i];
    const nx = src[i + 1];
    if (ch === '/' && nx === '/') {
      if (i > codeStart) out.push(src.slice(codeStart, i));
      while (i < n && src[i] !== '\n') i++;
      codeStart = i;
      continue;
    }
    if (ch === '/' && nx === '*') {
      if (i > codeStart) out.push(src.slice(codeStart, i));
      const cStart = i;
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
      if (i < n) i += 2;
      pushBlankSlice(cStart, i);
      codeStart = i;
      continue;
    }
    if (ch === "'" || ch === '"') {
      if (i > codeStart) out.push(src.slice(codeStart, i));
      scanString(ch);
      codeStart = i;
      continue;
    }
    if (ch === '`') {
      if (i > codeStart) out.push(src.slice(codeStart, i));
      scanTemplate();
      codeStart = i;
      continue;
    }
    if (ch === '/' && canPrecedeRegex()) {
      if (i > codeStart) out.push(src.slice(codeStart, i));
      scanRegex();
      codeStart = i;
      continue;
    }
    if (ch !== ' ' && ch !== '\t' && ch !== '\r' && ch !== '\n') {
      updateTokenState(ch);
    }
    i++;
  }
  if (n > codeStart) out.push(src.slice(codeStart, n));
  return out.join('');
}

/**
 * Extracts declared symbols from JS code.
 * @param {string} code
 * @param {Set<string>} outSet
 */
function collectDeclarations(code, outSet) {
  for (const m of code.matchAll(/\b(?:async\s+)?function\*?\s+([A-Za-z_$][A-Za-z0-9_$]*)/g)) {
    outSet.add(m[1]);
  }
  for (const m of code.matchAll(/\bclass\s+([A-Za-z_$][A-Za-z0-9_$]*)/g)) {
    outSet.add(m[1]);
  }
  for (const m of code.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)/g)) {
    outSet.add(m[1]);
  }
  for (const m of code.matchAll(/\b(?:const|let|var)\s*\{([^}]{1,300})\}\s*=/g)) {
    for (const k of m[1].matchAll(/\b([A-Za-z_$][A-Za-z0-9_$]*)\b(?!\s*:)/g)) {
      outSet.add(k[1]);
    }
  }
  for (const m of code.matchAll(/\b(?:const|let|var)\s*\[([^\]]{1,200})\]\s*=/g)) {
    for (const k of m[1].matchAll(/\b([A-Za-z_$][A-Za-z0-9_$]*)\b/g)) {
      outSet.add(k[1]);
    }
  }
  for (const m of code.matchAll(/\b(?:window|root|global|globalThis)\.([A-Za-z_$][A-Za-z0-9_$]*)\s*=/g)) {
    outSet.add(m[1]);
  }
  for (const m of code.matchAll(/\bcatch\s*\(\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*\)/g)) {
    outSet.add(m[1]);
  }
}

/**
 * Extracts parameter names from functions/arrows/method defs in a stripped JS source.
 * @param {string} strippedCode
 * @returns {Set<string>}
 */
function collectFileParamNames(strippedCode) {
  const params = new Set();
  const extractParamTokens = (rawList) => {
    // Remove default initializers `= ...` conservatively
    const cleaned = rawList.replace(/=\s*[^,)\]}]+/g, '');
    for (const pm of cleaned.matchAll(/\b([A-Za-z_$][A-Za-z0-9_$]*)\b(?!\s*:)/g)) {
      if (!JS_KEYWORDS.has(pm[1])) params.add(pm[1]);
    }
  };
  for (const m of strippedCode.matchAll(/\b(?:async\s+)?function\*?\s*(?:[A-Za-z_$][A-Za-z0-9_$]*)?\s*\(([^)]{0,400})\)\s*\{/g)) {
    extractParamTokens(m[1]);
  }
  for (const m of strippedCode.matchAll(/\(([^()]{0,400})\)\s*=>/g)) {
    extractParamTokens(m[1]);
  }
  for (const m of strippedCode.matchAll(/\b(?:async\s+)?([A-Za-z_$][A-Za-z0-9_$]*)\s*=>/g)) {
    if (!JS_KEYWORDS.has(m[1])) params.add(m[1]);
  }
  for (const m of strippedCode.matchAll(/^\s*(?:async\s+)?([A-Za-z_$][A-Za-z0-9_$]*)\s*\(([^()]{0,400})\)\s*\{/gm)) {
    if (!JS_KEYWORDS.has(m[1])) extractParamTokens(m[2]);
  }
  return params;
}

/**
 * Extracts CalmModals.registerBridge('<name>', { ... }) top-level exported method names.
 * @param {Array<[string, string]>} jsFiles
 * @returns {Record<string, Set<string>>}
 */
function collectBridgeExports(jsFiles) {
  const bridges = {};
  for (const [, raw] of jsFiles) {
    const re = /CalmModals\.registerBridge\(\s*['"]([a-z0-9_-]+)['"]\s*,\s*\{/gi;
    let m;
    while ((m = re.exec(raw)) !== null) {
      const bName = m[1];
      if (!bridges[bName]) bridges[bName] = new Set();
      let depth = 1;
      let pos = m.index + m[0].length;
      const start = pos;
      while (pos < raw.length && depth > 0) {
        const ch = raw[pos];
        if (ch === "'" || ch === '"' || ch === '`') {
          const q = ch;
          pos++;
          while (pos < raw.length && raw[pos] !== q) {
            if (raw[pos] === '\\') pos++;
            pos++;
          }
          pos++;
          continue;
        }
        if (ch === '/' && raw[pos + 1] === '/') {
          while (pos < raw.length && raw[pos] !== '\n') pos++;
          continue;
        }
        if (ch === '/' && raw[pos + 1] === '*') {
          pos += 2;
          while (pos < raw.length && !(raw[pos] === '*' && raw[pos + 1] === '/')) pos++;
          pos += 2;
          continue;
        }
        if (ch === '{') depth++;
        else if (ch === '}') depth--;
        pos++;
      }
      const body = raw.slice(start, pos - 1);
      const bodyStripped = stripNonCode(body);
      let d = 0;
      for (const line of bodyStripped.split(/\r?\n/)) {
        if (d === 0) {
          const km = line.match(/^\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*(?::|\()/);
          if (km) bridges[bName].add(km[1]);
        }
        for (const ch of line) {
          if (ch === '{') d++;
          else if (ch === '}') d--;
        }
      }
    }
  }
  return bridges;
}

/**
 * Collects DOM IDs across HTML and JS sources.
 * @param {Array<[string, string]>} entries
 * @returns {Set<string>}
 */
function collectDomIds(entries) {
  const ids = new Set();
  for (const [, text] of entries) {
    for (const m of text.matchAll(/\bid=["']([A-Za-z0-9_:-]+)["']/g)) {
      if (!m[1].includes('${')) ids.add(m[1]);
    }
    for (const m of text.matchAll(/\.id\s*=\s*['"]([A-Za-z0-9_:-]+)['"]/g)) {
      ids.add(m[1]);
    }
    for (const m of text.matchAll(/Modal\.open\(\s*\{[\s\S]{0,220}?\bid\s*:\s*['"]([A-Za-z0-9_:-]+)['"]/g)) {
      ids.add(m[1]);
    }
    for (const m of text.matchAll(/createPopover\(\s*\{[\s\S]{0,160}?\bid\s*:\s*['"]([A-Za-z0-9_:-]+)['"]/g)) {
      ids.add(m[1]);
    }
  }
  return ids;
}

/**
 * Runs the runtime symbol, bridge, and deleted-DOM-deref integrity gate.
 * @param {string} [rootDir]
 * @param {Record<string, string>} [fileOverrides] Optional map of relative filename -> source text for testing
 */
function runSymbolIntegrityGate(rootDir = ROOT, fileOverrides = null) {
  const overrideMap = fileOverrides ? new Map(Object.entries(fileOverrides)) : null;

  const readRel = (rel) => {
    if (overrideMap && overrideMap.has(rel)) return overrideMap.get(rel);
    const full = path.join(rootDir, rel);
    return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
  };

  const rootJsNames = fs.readdirSync(rootDir)
    .filter((f) => f.endsWith('.js') && f !== 'hero_silhouette_data.js')
    .sort();
  const rulesetsDir = path.join(rootDir, 'rulesets');
  const rulesetJsNames = fs.existsSync(rulesetsDir)
    ? fs.readdirSync(rulesetsDir).filter((f) => f.endsWith('.js')).sort().map((f) => 'rulesets/' + f)
    : [];

  const jsEntries = [...rootJsNames, ...rulesetJsNames].map((f) => [f, readRel(f)]).filter(([, c]) => c !== null);
  const htmlEntries = HTML_FILES.map((f) => [f, readRel(f)]).filter(([, c]) => c !== null);

  const globalDeclared = new Set(BUILTIN_GLOBALS);
  for (const [, raw] of jsEntries) {
    collectDeclarations(stripNonCode(raw), globalDeclared);
  }
  for (const [, html] of htmlEntries) {
    for (const sm of html.matchAll(/<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/gi)) {
      if (sm[1] && sm[1].trim()) {
        collectDeclarations(stripNonCode(sm[1]), globalDeclared);
      }
    }
  }

  const domIds = collectDomIds([...jsEntries, ...htmlEntries]);
  const bridges = collectBridgeExports(jsEntries);
  const bridgeNames = Object.keys(bridges);
  const errors = [];

  for (const rel of RUNTIME_TARGET_FILES) {
    const raw = readRel(rel);
    if (raw === null) continue;
    const stripped = stripNonCode(raw);
    const localParams = collectFileParamNames(stripped);
    const lines = stripped.split(/\r?\n/);
    const rawLines = raw.split(/\r?\n/);

    // Track per-function bridge variable bindings inside sheet_*.js (e.g. const hb = _getBridge('hud'))
    const isSheetModule = rel.startsWith('sheet_');
    const localBridgeVars = new Map();

    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      const rawLn = rawLines[i] || '';
      const prevLn = i > 0 ? lines[i - 1] : '';
      const guardCtx = `${prevLn} ${ln}`;

      // Reset local bridge aliases on top/module-level function boundaries
      if (/^\s{0,4}(?:async\s+)?function\b/.test(ln)) {
        localBridgeVars.clear();
      }
      if (isSheetModule) {
        const bindM = rawLn.match(/\b(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*[^;]*(?:_getBridge|getBridge)\(\s*['"]([a-z0-9_-]+)['"]\s*\)/);
        if (bindM && bridges[bindM[2]]) {
          localBridgeVars.set(bindM[1], bindM[2]);
        }

        // Check direct getBridge('name').method
        for (const gm of rawLn.matchAll(/getBridge\(\s*['"]([a-z0-9_-]+)['"]\s*\)\??\.([A-Za-z_$][A-Za-z0-9_$]*)/g)) {
          const bName = gm[1];
          const meth = gm[2];
          if (bridges[bName] && !bridges[bName].has(meth)) {
            errors.push(`${rel}:${i + 1} missing bridge method getBridge('${bName}').${meth}`);
          }
        }
        // Check aliased bridge var calls (varName.method(...) or varName?.method(...))
        for (const [varName, bName] of localBridgeVars.entries()) {
          const aliasRe = new RegExp(`(?<![.\\w$])${varName}\\??\\.([A-Za-z_$][A-Za-z0-9_$]*)\\b`, 'g');
          for (const am of ln.matchAll(aliasRe)) {
            const meth = am[1];
            if (bridges[bName] && !bridges[bName].has(meth)) {
              errors.push(`${rel}:${i + 1} missing bridge method ${varName}.${meth} (bridge '${bName}')`);
            }
          }
        }
      }

      // 1. Unresolved UPPER_SNAKE_CASE constants (with underscore: e.g. STAT_KEYS, POINT_BUY_COST_TABLE)
      for (const m of ln.matchAll(/(?<![.\w$])([A-Z][A-Z0-9]*_[A-Z0-9_]+)\b(?!\s*:)/g)) {
        const sym = m[1];
        if (globalDeclared.has(sym)) continue;
        if (new RegExp(`typeof\\s+(?:window\\.|root\\.|global\\.)?${sym}\\b`).test(guardCtx)) continue;
        errors.push(`${rel}:${i + 1} unresolved constant "${sym}"`);
      }

      // 2. Unresolved unguarded bare function calls
      for (const m of ln.matchAll(/(?<![.\w$])([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/g)) {
        const fn = m[1];
        if (JS_KEYWORDS.has(fn) || globalDeclared.has(fn) || localParams.has(fn)) continue;
        // Skip method shorthand definitions: `foo(a, b) {` or `get foo() {`
        if (new RegExp(`(?:^|[{,;])\\s*(?:async\\s+|static\\s+|get\\s+|set\\s+)?${fn}\\s*\\([^()]*\\)\\s*\\{`).test(ln)) continue;
        // Skip typeof guards on current or previous 2 lines
        const prev2 = (i > 1 ? lines[i - 2] + ' ' : '') + guardCtx;
        if (new RegExp(`typeof\\s+${fn}\\s*(?:===|!==|==|!=)`).test(prev2)) continue;
        errors.push(`${rel}:${i + 1} unresolved bare call "${fn}()"`);
      }

      // 4. Direct unguarded getElementById('missing').prop deref in original line
      if (rawLn.includes('getElementById')) {
        for (const dm of rawLn.matchAll(/getElementById\(\s*['"]([A-Za-z0-9_:-]+)['"]\s*\)\.([A-Za-z_$])/g)) {
          const domId = dm[1];
          if (!domIds.has(domId)) {
            errors.push(`${rel}:${i + 1} direct unguarded deref of unknown DOM id "#${domId}"`);
          }
        }
      }
    }
  }

  return {
    errors,
    checkedFiles: RUNTIME_TARGET_FILES.filter((f) => readRel(f) !== null).length,
    bridgesChecked: bridgeNames.length,
    symbolsIndexed: globalDeclared.size
  };
}

function formatSummary(res) {
  return `[OK] Symbol & Bridge Integrity Gate: ${res.checkedFiles} modules, ${res.bridgesChecked} CalmModals bridges, ${res.symbolsIndexed} indexed symbols (${res.errors.length} error(s)).`;
}

module.exports = {
  runSymbolIntegrityGate,
  formatSummary,
  stripNonCode
};

if (require.main === module) {
  const res = runSymbolIntegrityGate(ROOT);
  if (res.errors.length > 0) {
    res.errors.forEach((e) => console.error(`[FAIL] ${e}`));
    process.exit(1);
  }
  console.log(formatSummary(res));
}
