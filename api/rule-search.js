'use strict';

const DEFAULT_INCLUDE_DOMAINS = [
  'd20srd.org',
  'dndtools.net',
  'srd.dndtools.org',
  'dnd.arkalseif.info',
  'imarvintpa.com'
];

const TAVILY_ENDPOINT = 'https://api.tavily.com/search';
const DEFAULT_TIMEOUT_MS = 12000;
const MAX_RESULTS = 5;
const MAX_COMBINED_CHARS = 4500;
const INDEX_LIST_URL_RX = /(?:allspells|allfeats|spell-?list|feat-?list|index\.html_page=|[?&]page=\d+|\/spells\/?$|\/feats\/?$|\/items\/?$|\/spells\/descriptors\/|\/spells\/schools\/|\/spells-level-\d+|\/feats\/categories\/|\/classes\/categories\/|\/maneuvers\.html?$|\/powers\.html?$)/i;
const DNDTOOLS_BOOK_INDEX_CATS = new Set(['spells', 'feats', 'classes', 'items', 'races', 'monsters', 'magic-items', 'domains', 'weapons', 'armor', 'deities', 'powers', 'psionic-powers', 'maneuvers', 'soulmelds', 'mysteries', 'utterances', 'vestiges']);
const DNDTOOLS_ALL_DETAIL_ROOTS = new Set(['spells', 'feats', 'classes', 'domains', 'deities', 'powers', 'races', 'templates', 'monsters', 'items', 'magic-items', 'weapons', 'armor', 'psionic-powers', 'maneuvers', 'soulmelds', 'mysteries', 'utterances', 'vestiges']);

function isIndexOrListUrl(rawUrl) {
  const urlStr = String(rawUrl || '').trim();
  if (!urlStr) return false;
  if (/\/clericdomains\.html?(?:[#?].*)?$/i.test(urlStr) || /\/spelllists\/domains\//i.test(urlStr)) {
    return false;
  }
  if (INDEX_LIST_URL_RX.test(urlStr)) return true;
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (host === 'dndtools.net' || host.endsWith('.dndtools.net') || host === 'dnd.arkalseif.info' || host.endsWith('.dnd.arkalseif.info')) {
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (segments.length <= 2 && DNDTOOLS_BOOK_INDEX_CATS.has(segments[0].toLowerCase())) {
        return true;
      }
    }
  } catch {
    // Fallback for relative or partial URLs
  }
  return false;
}

function isBulkChapterUrl(rawUrl) {
  const pathLow = getPathname(rawUrl);
  return /\/srd\/magic\/spells\/spells\/spells[a-z0-9_-]+\.html?$/i.test(pathLow)
    || /\/spells[a-z0-9_-]+\.html?$/i.test(pathLow);
}

function getPathname(rawUrl) {
  try {
    return new URL(String(rawUrl || '')).pathname.toLowerCase();
  } catch {
    return String(rawUrl || '').toLowerCase();
  }
}

function slugMatchesUrl(rawUrl, rawQuery) {
  const pathLow = getPathname(rawUrl);
  const qLow = String(rawQuery || '').toLowerCase();
  const slug = qLow.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const compact = slug.replace(/-/g, '');
  if (!slug || slug.length < 3) return '';
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const lastSeg = pathLow.split('/').filter(Boolean).pop() || '';
  const variantQualifiers = ['lesser', 'greater', 'mass', 'swift', 'legion', 'superior'];
  const hasUnrequestedVariant = variantQualifiers.some((vq) => {
    if (qLow.includes(vq)) return false;
    if (new RegExp(`(?:^|\\/|-)${vq}-${esc(slug)}(?:--\\d+|\\/|\\.html?|$)`).test(pathLow)) return true;
    if (new RegExp(`(?:^|\\/)${esc(slug)}-${vq}(?:--\\d+|\\/|\\.html?|$)`).test(pathLow)) return true;
    if (new RegExp(`(?:^|\\/)(?:${vq}${esc(compact)}|${esc(compact)}${vq})(?:\\.html?|$)`).test(pathLow)) return true;
    return new RegExp(`(?:^|-)${vq}(?:-|--|\\.|$)`).test(lastSeg);
  });
  if (hasUnrequestedVariant) return '';
  if (new RegExp(`(?:^|\\/)${esc(slug)}(?:--\\d+|\\/|\\.html?|$)`).test(pathLow)) return 'exact';
  if (new RegExp(`(?:^|\\/)${esc(compact)}(?:--\\d+|\\/|\\.html?|$)`).test(pathLow)) return 'exact';
  const words = slug.split('-').filter((w) => w.length >= 4);
  if (words.length >= 2 && words.every((w) => new RegExp(`(?:^|\\/|-)${esc(w)}(?:-|\\/|--|\\.|$)`).test(pathLow))) {
    return 'words';
  }
  return '';
}

const RULESET_SEARCH_CONFIGS = {
  dnd35: {
    queryPrefix: 'D&D 3.5e',
    includeDomains: DEFAULT_INCLUDE_DOMAINS,
    blockedPathPatterns: []
  },
  pf1: {
    queryPrefix: 'Pathfinder 1e',
    includeDomains: ['aonprd.com', 'd20pfsrd.com'],
    blockedPathPatterns: [/\/3rd-party(?:\/|$)/i, /\/extras(?:\/|$)/i]
  }
};

function getRulesetSearchConfig(rulesetId = 'dnd35') {
  if (rulesetId === undefined || rulesetId === null || String(rulesetId).trim() === '') {
    return RULESET_SEARCH_CONFIGS.dnd35;
  }
  const k = String(rulesetId).trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(RULESET_SEARCH_CONFIGS, k) ? RULESET_SEARCH_CONFIGS[k] : null;
}

function buildSearchQuery(query, category = '', rulesetId = 'dnd35') {
  const cleanQuery = String(query || '').trim().replace(/\s+/g, ' ');
  const cleanCat = String(category || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (!cleanQuery) return '';
  const cfg = getRulesetSearchConfig(rulesetId);
  if (!cfg) return '';
  const { queryPrefix } = cfg;
  const catLow = cleanCat.toLowerCase();
  if (catLow === 'spell') {
    return `${queryPrefix} spell "${cleanQuery}" "Level"`;
  }
  if (['magic item', 'wondrous', 'wondrous item', 'item', 'weapon', 'armor', 'shield'].includes(catLow)) {
    return `${queryPrefix} "${cleanQuery}"`;
  }
  if (catLow === 'item modifier' || catLow === 'item_mod') {
    return `${queryPrefix} "${cleanQuery}" weapon OR armor property`;
  }
  if (catLow === 'class ability' || catLow === 'class feature') {
    return `${queryPrefix} "${cleanQuery}" class feature`;
  }
  if (['vestige', 'soulmeld', 'mystery', 'utterance', 'maneuver', 'stance', 'power', 'psionic'].includes(catLow)) {
    return `${queryPrefix} ${catLow} "${cleanQuery}"`;
  }
  if (cleanCat && catLow !== 'all') {
    return `${queryPrefix} ${cleanCat} "${cleanQuery}"`;
  }
  return `${queryPrefix} "${cleanQuery}"`;
}

function normalizeHost(rawUrl) {
  try {
    return new URL(String(rawUrl || '')).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

function isAllowedHost(host, rulesetId = 'dnd35') {
  if (!host) return false;
  const cfg = getRulesetSearchConfig(rulesetId);
  if (!cfg) return false;
  if (String(rulesetId).trim().toLowerCase() === 'pf1' && /^(?:2e|sfrpg)\./i.test(host)) {
    return false;
  }
  return cfg.includeDomains.some((d) => host === d || host.endsWith('.' + d));
}

function getDndtoolsAllowedRoots(category) {
  const catLow = String(category || '').toLowerCase().trim();
  if (!catLow || catLow === 'all') return DNDTOOLS_ALL_DETAIL_ROOTS;
  if (['spell', 'maneuver', 'stance', 'power', 'psionic', 'mystery', 'utterance', 'soulmeld', 'vestige'].includes(catLow)) {
    return new Set(['spells', 'powers', 'psionic-powers', 'maneuvers', 'soulmelds', 'mysteries', 'utterances', 'vestiges']);
  }
  if (['feat', 'flaw', 'trait'].includes(catLow)) return new Set(['feats']);
  if (['class', 'prestige', 'prestige class', 'base class', 'class ability', 'class feature', 'classability'].includes(catLow)) return new Set(['classes']);
  if (['deity', 'god', 'patron'].includes(catLow)) return new Set(['deities']);
  if (catLow === 'domain') return new Set(['domains']);
  if (catLow === 'race' || catLow === 'template') return new Set(['races', 'templates']);
  if (catLow === 'monster') return new Set(['monsters']);
  if (['item', 'magic item', 'wondrous', 'wondrous item', 'weapon', 'armor', 'shield', 'item modifier', 'item_mod'].includes(catLow)) {
    return new Set(['items', 'magic-items', 'weapons', 'armor']);
  }
  return DNDTOOLS_ALL_DETAIL_ROOTS;
}

function isAllowedDetailUrl(rawUrl, category = '', rulesetId = 'dnd35') {
  const urlStr = String(rawUrl || '').trim();
  if (!urlStr || isIndexOrListUrl(urlStr)) return false;
  let parsed;
  try {
    parsed = new URL(urlStr);
  } catch {
    return false;
  }
  const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  if (!isAllowedHost(host, rulesetId)) return false;

  const pathLow = parsed.pathname.toLowerCase();
  const cfg = getRulesetSearchConfig(rulesetId);
  if (!cfg) return false;
  if (cfg.blockedPathPatterns.some((rx) => rx.test(pathLow))) return false;
  const segments = parsed.pathname.split('/').filter(Boolean);
  const catLow = String(category || '').toLowerCase().trim();

  if (host === 'aonprd.com' || host.endsWith('.aonprd.com')) {
    if (String(rulesetId).trim().toLowerCase() === 'pf1' && /^(?:2e|sfrpg)\./i.test(host)) return false;
    return Boolean(parsed.search && /[?&](?:ID|ItemName)=[^&\s]+/i.test(parsed.search)) || /display\.aspx/i.test(pathLow);
  }
  if (host === 'd20pfsrd.com' || host.endsWith('.d20pfsrd.com')) {
    if (segments.length < 2) return false;
    return true;
  }

  if (host === 'dndtools.net' || host.endsWith('.dndtools.net') || host === 'dnd.arkalseif.info' || host.endsWith('.dnd.arkalseif.info')) {
    if (segments.length < 3) return false;
    const rootSeg = segments[0].toLowerCase();
    return getDndtoolsAllowedRoots(catLow).has(rootSeg);
  }

  if (host === 'd20srd.org' || host === 'srd.dndtools.org') {
    if (!/\/srd\/.*\.html?$/i.test(pathLow)) return false;
    if (/\/(?:index|spelllists|allspells|featlist)\.html?$/i.test(pathLow)) return false;
    if (catLow === 'domain') return /\/(?:domains\/|spelllists\/clericdomains)/i.test(pathLow);
    if (catLow === 'monster') return /\/monsters\//i.test(pathLow);
    if (['class', 'prestige', 'prestige class', 'base class'].includes(catLow)) return /\/(?:classes|prestigeclasses|psionic\/classes|epic\/classes)\//i.test(pathLow);
    if (['spell', 'power', 'psionic'].includes(catLow)) return /\/(?:spells|psionic\/powers|domains|spelllists\/clericdomains)\//i.test(pathLow) || /\/spelllists\/clericdomains/i.test(pathLow);
    return true;
  }

  if (host === 'imarvintpa.com') {
    if (!/\/dndlive\//i.test(pathLow)) return false;
    if (/find(?:spell|feat|monster|item|class|domain)\.php/i.test(pathLow)) {
      return /[?&](?:id|name|spell|feat|monster|item|class|domain)=[^&\s]+/i.test(parsed.search || '');
    }
    return /\/dndlive\/(?:spells|feats|monsters|items|classes|domains)\/[^/?#]+/i.test(pathLow);
  }

  return true;
}

function sliceMarkdownSection(rawMarkdown, rawQuery, maxChars = MAX_COMBINED_CHARS) {
  let md = String(rawMarkdown || '').replace(/\r\n/g, '\n');
  if (!md.trim()) return '';
  md = md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^([^\n]+)\n([=]{3,}|[-]{3,})\s*$/gm, (_, title, bar) => `${bar.startsWith('=') ? '# ' : '## '}${title.trim()}`);

  const lines = md
    .split('\n')
    .filter((ln) => {
      const t = ln.trim();
      if (!t) return true;
      if (/^(?:Home\s*\|.*|Back to Top|©\s*\d{4}|Skip to content|Navigation menu)$/i.test(t)) return false;
      return true;
    });

  const cleanQ = String(rawQuery || '').toLowerCase().trim();
  const stopToks = new Set(['the', 'and', 'for', 'with', 'from', 'into', 'spell', 'feat', 'magic', 'item', 'dnd', '35e']);
  const qTokens = cleanQ.split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !stopToks.has(w));
  const normalizeHead = (s) => String(s || '')
    .replace(/^#+\s*/, '')
    .replace(/(\*\*|__|[*`])/g, '')
    .replace(/--\d+\b/g, '')
    .replace(/\s*-\s*(?:D&D Tools|d20srd).*$/i, '')
    .replace(/\[[^\]]+\]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

  let hitIdx = -1;
  let hitLevel = 0;
  let partialIdx = -1;
  let partialLevel = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(#{1,6})\s+(.+)$/);
    if (!m) continue;
    const lvl = m[1].length;
    const hNorm = normalizeHead(m[2]);
    if (!hNorm) continue;
    if (cleanQ && (hNorm === cleanQ || hNorm.startsWith(cleanQ + ' ') || hNorm.startsWith(cleanQ + ' ('))) {
      hitIdx = i;
      hitLevel = lvl;
      break;
    }
    if (partialIdx === -1 && qTokens.length > 0 && qTokens.every((tok) => hNorm.includes(tok))) {
      partialIdx = i;
      partialLevel = lvl;
    }
  }
  if (hitIdx === -1 && partialIdx !== -1) {
    hitIdx = partialIdx;
    hitLevel = partialLevel;
  }

  let sliced = '';
  if (hitIdx !== -1) {
    let endIdx = lines.length;
    for (let j = hitIdx + 1; j < lines.length; j++) {
      const m = lines[j].match(/^(#{1,6})\s+/);
      if (m && m[1].length <= hitLevel) {
        endIdx = j;
        break;
      }
    }
    sliced = lines.slice(hitIdx, endIdx).join('\n');
  } else {
    const joined = lines.join('\n');
    const joinedLow = joined.toLowerCase();
    let qPos = cleanQ ? joinedLow.indexOf(cleanQ) : -1;
    if (qPos >= 0 && qPos <= 80) {
      const nextPos = joinedLow.indexOf(cleanQ, qPos + cleanQ.length);
      if (nextPos > 80) qPos = nextPos;
    }
    sliced = qPos > 80 ? joined.slice(Math.max(0, qPos - 40)) : joined;
  }

  return sliced
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, maxChars)
    .trim();
}

function formatRuleContent(raw) {
  const collapsed = String(raw || '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s+/g, ' ').trim();
  if (!collapsed) return '';
  return collapsed
    .replace(/\s+((?:Abjuration|Conjuration|Divination|Enchantment|Evocation|Illusion|Necromancy|Transmutation|Universal)\b(?:\s*\([^)]+\))?(?:\s*\[[^\]]+\])?)\s+(?=Level:)/i, '\n$1\n')
    .replace(/\s+(Level|Components|Casting Time|Range|Targets?|Area|Effect|Duration|Saving Throw|Spell Resistance|Prerequisites?|Benefit|Normal|Special|Discipline|Initiation Action|Manifesting Time|Power Points|Display|Vestige Level|Binding DC|Price|Body Slot|Caster Level|Aura|Activation|Weight|Hit Die|Requirements|Class Skills|Challenge Rating|Level Adjustment|Granted Power|(?:[A-Z][A-Za-z'’\-]+\s+)?Domain Spells):/gi, '\n$1:')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

function sliceContentAroundQuery(content, rawQuery) {
  let str = String(content || '');
  const q = String(rawQuery || '').trim().toLowerCase();
  if (q) {
    const idx = str.toLowerCase().indexOf(q);
    if (idx > 40) {
      str = str.slice(Math.max(0, idx - 25));
    }
    if (str.length > 260) {
      const nextSpellBoundary = str.slice(220).search(/\n(?:Abjuration|Conjuration|Divination|Enchantment|Evocation|Illusion|Necromancy|Transmutation|Universal)\b(?:\s*\([^)]+\))?(?:\s*\[[^\]]+\])?\s*\nLevel:/i);
      if (nextSpellBoundary > 0) {
        str = str.slice(0, 220 + nextSpellBoundary);
      }
    }
  }
  return str;
}

function normalizeResults(rawResults, rawQuery, category = '', rulesetId = 'dnd35') {
  if (!getRulesetSearchConfig(rulesetId)) return { results: [], combinedText: '' };
  const arr = Array.isArray(rawResults) ? rawResults : [];
  const cleaned = arr
    .map((item) => {
      const url = String(item && item.url ? item.url : '').trim();
      if (!isAllowedDetailUrl(url, category, rulesetId)) return null;
      const hasRaw = typeof (item && item.raw_content) === 'string' && item.raw_content.trim().length > 0;
      const content = hasRaw
        ? sliceMarkdownSection(item.raw_content, rawQuery, MAX_COMBINED_CHARS)
        : sliceContentAroundQuery(formatRuleContent(item && item.content), rawQuery);
      if (!content) return null;
      const title = String(item && item.title ? item.title : '').replace(/\s+/g, ' ').trim();
      const baseScore = Number(item && item.score) || 0;
      const cleanQ = String(rawQuery || '').toLowerCase().trim();
      const titleLow = title.toLowerCase();
      const escTitleRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      let rankBoost = 0;
      const slugMatchKind = slugMatchesUrl(url, rawQuery);
      if (slugMatchKind === 'exact') rankBoost += 14;
      else if (slugMatchKind === 'words') rankBoost += 6;
      if (isBulkChapterUrl(url) && !slugMatchKind) rankBoost -= 3;
      const variantTitleQualifiers = ['lesser', 'greater', 'mass', 'swift', 'legion', 'superior'];
      const hasUnreqTitleVariant = Boolean(cleanQ)
        && new RegExp(`^${escTitleRx(cleanQ)}\\s*,\\s*(?:${variantTitleQualifiers.join('|')})\\b`).test(titleLow)
        && variantTitleQualifiers.some((vq) => !cleanQ.includes(vq) && titleLow.includes(vq));
      if (cleanQ && !hasUnreqTitleVariant && (titleLow.startsWith(cleanQ) || titleLow.includes(cleanQ))) rankBoost += 4;
      return {
        title,
        url,
        domain: normalizeHost(url),
        content,
        score: baseScore,
        _slugMatch: slugMatchKind,
        _rank: rankBoost + baseScore
      };
    })
    .filter(Boolean);

  if (cleaned.length === 0) {
    return { results: [], combinedText: '' };
  }

  const stopTokens = new Set(['the', 'and', 'for', 'with', 'from', 'into', 'spell', 'feat', 'magic', 'item', 'dnd', '35e']);
  const tokens = String(rawQuery || '')
    .split(':')[0]
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !stopTokens.has(w));

  const escRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matched = tokens.length > 0
    ? cleaned.filter((r) => {
        const hay = `${r.title} ${r.url} ${r.content}`.toLowerCase();
        const hits = tokens.filter((tok) => new RegExp(`(?:^|[^a-z0-9])${escRx(tok)}`).test(hay));
        return tokens.length <= 4 ? hits.length === tokens.length : hits.length >= Math.ceil(tokens.length * 0.6);
      })
    : cleaned;

  const ranked = matched.slice().sort((a, b) => b._rank - a._rank);
  const topHit = ranked[0];
  const topHasStatblock = topHit && /\b(?:Level|Benefit|Price|Market Price|Item Slot|Aura|Hit Die|Granted Power):/i.test(topHit.content);
  const narrowed = (topHit && topHit._slugMatch === 'exact' && !isBulkChapterUrl(topHit.url) && topHit.content.length >= 220 && topHasStatblock)
    ? [topHit]
    : (topHit && topHit._slugMatch ? ranked.filter((r) => Boolean(r._slugMatch)).slice(0, 2) : ranked.slice(0, 3));
  const chosen = narrowed.map(({ _rank, _slugMatch, ...rest }) => rest);

  const combinedText = chosen
    .map((r) => (r.title ? `${r.title}\n${r.content}` : r.content))
    .join('\n\n')
    .slice(0, MAX_COMBINED_CHARS)
    .trim();

  return { results: chosen, combinedText };
}

async function parseJsonBody(req) {
  if (req && req.body && typeof req.body === 'object') {
    return req.body;
  }
  if (typeof (req && req.body) === 'string') {
    if (req.body.length > 32768) {
      throw new Error('Request body too large');
    }
    return req.body.trim() ? JSON.parse(req.body) : {};
  }
  if (req && typeof req[Symbol.asyncIterator] === 'function') {
    let raw = '';
    for await (const chunk of req) {
      raw += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk || '');
      if (raw.length > 32768) {
        throw new Error('Request body too large');
      }
    }
    return raw.trim() ? JSON.parse(raw) : {};
  }
  return {};
}

function sendJson(res, statusCode, payload) {
  res.status(statusCode).json(payload);
}

async function handler(req, res) {
  const origin = req && req.headers && req.headers.origin ? String(req.headers.origin) : '';
  res.setHeader('Vary', 'Origin');
  res.setHeader('Cache-Control', 'no-store');
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-tavily-api-key');

  const method = String((req && req.method) || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return;
  }

  const headers = (req && req.headers) || {};
  const apiKey = String(headers['x-tavily-api-key'] || headers['X-Tavily-Api-Key'] || '').trim();
  if (!apiKey) {
    sendJson(res, 400, { ok: false, error: 'Missing x-tavily-api-key header' });
    return;
  }
  if (!/^[\x21-\x7E]{4,256}$/.test(apiKey)) {
    sendJson(res, 400, { ok: false, error: 'Invalid x-tavily-api-key header format' });
    return;
  }

  let body;
  try {
    body = await parseJsonBody(req);
  } catch {
    sendJson(res, 400, { ok: false, error: 'Invalid JSON request body' });
    return;
  }

  const query = String(body && body.query ? body.query : '').trim();
  if (query.length < 2 || query.length > 160) {
    sendJson(res, 400, { ok: false, error: 'Query must be between 2 and 160 characters' });
    return;
  }
  const category = String(body && body.category ? body.category : '').trim().slice(0, 40);
  const rulesetId = String(body && body.ruleset ? body.ruleset : 'dnd35').trim().toLowerCase() || 'dnd35';
  const searchCfg = getRulesetSearchConfig(rulesetId);
  if (!searchCfg) {
    sendJson(res, 400, { ok: false, error: `Unsupported ruleset: ${rulesetId}` });
    return;
  }
  const searchQuery = buildSearchQuery(query, category, rulesetId);

  const fetchFn = typeof handler._fetchImpl === 'function' ? handler._fetchImpl : globalThis.fetch;
  if (typeof fetchFn !== 'function') {
    sendJson(res, 502, { ok: false, error: 'Fetch API unavailable in runtime' });
    return;
  }

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS) : null;

  try {
    const runTavilyOnce = (qStr) => fetchFn(TAVILY_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        query: qStr,
        search_depth: 'basic',
        max_results: MAX_RESULTS,
        include_answer: false,
        include_raw_content: 'markdown',
        include_domains: searchCfg.includeDomains
      }),
      signal: controller ? controller.signal : undefined
    });

    const upstream = await runTavilyOnce(searchQuery);
    if (!upstream || !upstream.ok) {
      const code = upstream && upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502;
      sendJson(res, code, { ok: false, error: `Tavily upstream error (HTTP ${upstream ? upstream.status : 502})` });
      return;
    }

    const data = await upstream.json();
    let out = normalizeResults(data && data.results, query, category, rulesetId);
    if (out.results.length === 0) {
      const relaxedQuery = `${searchCfg.queryPrefix} "${query.replace(/\s+/g, ' ')}"`;
      if (relaxedQuery !== searchQuery) {
        const upstream2 = await runTavilyOnce(relaxedQuery);
        if (upstream2 && upstream2.ok) {
          const data2 = await upstream2.json();
          out = normalizeResults(data2 && data2.results, query, category, rulesetId);
        }
      }
    }
    sendJson(res, 200, { ok: true, results: out.results, combinedText: out.combinedText });
  } catch (err) {
    const isTimeout = err && (err.name === 'AbortError' || /abort|timeout/i.test(String(err.message || '')));
    sendJson(res, isTimeout ? 504 : 502, {
      ok: false,
      error: isTimeout ? 'Web search proxy timed out' : 'Web search proxy request failed'
    });
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

handler.DEFAULT_INCLUDE_DOMAINS = DEFAULT_INCLUDE_DOMAINS;
handler.RULESET_SEARCH_CONFIGS = RULESET_SEARCH_CONFIGS;
handler.getRulesetSearchConfig = getRulesetSearchConfig;
handler.buildSearchQuery = buildSearchQuery;
handler.isIndexOrListUrl = isIndexOrListUrl;
handler.isBulkChapterUrl = isBulkChapterUrl;
handler.isAllowedDetailUrl = isAllowedDetailUrl;
handler.sliceMarkdownSection = sliceMarkdownSection;
handler._fetchImpl = null;

module.exports = handler;
