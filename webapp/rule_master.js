/** Central sink for errors that a catch block deliberately survives. Logs; never throws. */
function reportError(context, err) {
  try {
    const log = (reportError._log = reportError._log || []);
    log.push({ context: String(context), message: err && err.message ? String(err.message) : String(err), at: Date.now() });
    if (log.length > 50) log.shift();
    if (typeof console !== 'undefined' && console.warn) console.warn('[reportError] ' + context, err);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const last = log[log.length - 1];
        const stored = readStoredErrorLog();
        stored.push({ context: last.context, message: last.message, at: last.at, page: (typeof location !== 'undefined' && location.pathname) || '' });
        localStorage.setItem('dnd_error_log', JSON.stringify(stored.slice(-50)));
      }
    } catch (_) { /* storage may be full or blocked */ }
  } catch (_) { /* reporting must never throw */ }
}
/** Persisted error entries (survive reloads, shared by the sheet and the Hub). */
function readStoredErrorLog() {
  try {
    const raw = (typeof window !== 'undefined' && window.localStorage) ? localStorage.getItem('dnd_error_log') : null;
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (_) { return []; }
}
function errorLogAsText() {
  return readStoredErrorLog().map(e => [new Date(e.at).toISOString(), e.page || '', e.context, e.message].join(' | ')).join('\n');
}
/** Renders the Settings "Error Log" list; all entry text goes through textContent. */
function renderErrorLog() {
  const section = document.getElementById('error-log-section');
  if (!section) return;
  const list = section.querySelector('[data-error-log-list]');
  const entries = readStoredErrorLog().slice().reverse();
  list.textContent = '';
  if (!entries.length) {
    const empty = document.createElement('div');
    empty.className = 'text-[10px] text-slate-400';
    empty.textContent = 'No errors recorded.';
    list.appendChild(empty);
  }
  entries.forEach(e => {
    const row = document.createElement('div');
    row.className = 'text-[10px] text-slate-300 border-b border-slate-800 pb-1.5';
    row.style.overflowWrap = 'anywhere';
    const d = new Date(e.at);
    const time = document.createElement('span');
    time.className = 'text-slate-400 font-mono';
    time.textContent = d.toLocaleTimeString([], { hour12: false }) + ' ' + d.toLocaleDateString() + ' ';
    const ctx = document.createElement('b');
    ctx.className = 'text-white';
    ctx.textContent = String(e.context);
    row.appendChild(time);
    row.appendChild(ctx);
    row.appendChild(document.createElement('br'));
    row.appendChild(document.createTextNode(String(e.message)));
    list.appendChild(row);
  });
  if (section.dataset.wired) return;
  section.dataset.wired = '1';
  section.querySelector('[data-error-log-copy]').addEventListener('click', () => {
    const text = errorLogAsText();
    const done = () => notify('Error log copied', 'success');
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, () => copyErrorLogFallback(text, done));
    } else copyErrorLogFallback(text, done);
  });
  section.querySelector('[data-error-log-clear]').addEventListener('click', async () => {
    const ok = typeof DnDUI !== 'undefined' && DnDUI.confirm ? await DnDUI.confirm('Clear the error log?') : true;
    if (!ok) return;
    try { localStorage.removeItem('dnd_error_log'); } catch (_) { /* storage blocked */ }
    reportError._log = [];
    renderErrorLog();
  });
}
function copyErrorLogFallback(text, done) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    done();
  } catch (_) { notify('Could not copy the error log', 'error'); }
}
/** Short user message: sheet toast, shared DnDUI/Hub toast, or non-blocking inline banner (never native alert). */
function notify(message, type) {
  const text = String(message == null ? '' : message).replace(/^(?:[\u26A0\u274C\u2705\u2139]\uFE0F?\s*)+/, '');
  if (typeof showToast === 'function') {
    showToast(text, type || 'info', { wrap: true });
    return;
  }
  if (typeof showHubToast === 'function') {
    showHubToast(text, type || 'info');
    return;
  }
  if (typeof DnDUI !== 'undefined' && DnDUI && typeof DnDUI.toast === 'function') {
    DnDUI.toast(text, type || 'info');
    return;
  }
  if (typeof document !== 'undefined' && document.body) {
    const banner = document.createElement('div');
    banner.setAttribute('role', 'status');
    banner.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:10080;max-width:420px;padding:10px 14px;border-radius:10px;background:#0f172a;border:1px solid rgba(139,92,246,.55);color:#f8fafc;font-size:12px;box-shadow:0 12px 28px rgba(0,0,0,.5);white-space:pre-line';
    banner.textContent = text;
    document.body.appendChild(banner);
    setTimeout(() => { try { banner.remove(); } catch (_) { /* ignore */ } }, 4200);
  }
}
/**
 * D&D 3.5e Rule Master & Master_DB Management Engine
 * Features:
 * 1. Full CRUD for Master_DB with 29-column architecture
 * 2. Parent-Child relationship management & child power linking
 * 3. Quick & AI Rule Parser (Gemini API / Heuristic fallback)
 * 4. Prioritized Knowledge Base sources & Splatbook catalog
 * 5. Direct equip / learn into active Character state
 */

const RuleMaster = {
  // Knowledge base sources
  sourcesCatalog: [
    {
      priority: 1,
      name: "Local OGL/SRD Compendium & Parametric AI Engine",
      scope: "Local active ruleset OGL/SRD Compendium + installed Custom Rule Packs (Zero latency, 100% RAW)",
      url: "#",
      type: "Local JSON & LLM",
      status: "Active",
      role: "Instant local Spotlight search and parametric rule generation engine"
    }
  ],

  // Dynamic ruleset-scoped Sourcebooks Catalog (delegates to rulesets/<id>.js ruleMaster.sourceCatalog)
  get splatbooks() {
    return this.getSourcebooksForRuleset();
  },

  getSourcebooksForRuleset(explicitRsId = null) {
    const rm = this._getRuleMasterProfile(explicitRsId, { allowFallback: true });
    return (rm && Array.isArray(rm.sourceCatalog)) ? rm.sourceCatalog : [];
  },

  // Utility to derive standardized actionType for the active ruleset's Action Economy
  deriveActionType(actionStr, type = '', explicitRsId = null) {
    const rm = this._getRuleMasterProfile(explicitRsId, { allowFallback: true });
    if (rm && typeof rm.deriveActionType === 'function') {
      return rm.deriveActionType(actionStr, type);
    }
    const act = String(actionStr || '').toLowerCase().trim();
    const t = String(type || '').toLowerCase().trim();
    if (act.includes('immediate')) return 'Immediate';
    if (act.includes('swift')) return 'Swift';
    if (act.includes('full-round') || act.includes('full attack') || act.includes('full')) return 'Full-Round';
    if (act.includes('standard') || act.includes('attack') || act.includes('cast')) return 'Standard';
    if (act.includes('move')) return 'Move';
    if (act.includes('free')) return 'Free';
    if (act.includes('passive') || act.includes('continuous') || act.includes('none')) return 'Passive';
    if (t === 'spell') return 'Standard';
    return 'Passive';
  },

  // Capitalizes words and handles underscores (e.g. "natural_armor_ench" -> "Natural_Armor_Ench", "magic item" -> "Magic Item")
  capitalizeIdentifier(val) {
    if (!val || typeof val !== 'string') return val;
    const str = val.trim();
    if (!str) return str;

    // Handle underscore-separated tokens (e.g., natural_armor_ench -> Natural_Armor_Ench)
    if (str.includes('_')) {
      return str.split('_').map(part => {
        if (!part) return '';
        return part.charAt(0).toUpperCase() + part.slice(1);
      }).join('_');
    }

    // Handle space, slash, dash, or bracket separated tokens
    return str.replace(/(^|[\s\/\(\[\-])([a-zğüşıöç])/gi, (match, sep, ch) => sep + ch.toUpperCase());
  },

  // Standardizes any rule, feat, class, item, or Homebrew name into canonical D&D 3.5e Title Case & punctuation
  standardizeName(val, categoryHint = '') {
    if (!val || typeof val !== 'string') return val;
    let str = val.trim();
    if (!str) return str;

    const prefix = str.startsWith('↳') ? '↳ ' : '';
    let cleanStr = str.replace(/^↳\s*/, '').trim();

    // 1. Strip leading/trailing ellipses, stray dashes, colons, commas
    cleanStr = cleanStr
      .replace(/^[\s\-–—:;,\.…]+/, '')
      .replace(/[\s\-–—:;,\.…]+$/, '')
      .replace(/\.{2,}|…+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanStr) return prefix;

    // 2. Check if this is a Homebrew entry / Grant that can be synthesized deterministically
    const isTitledBoon = /^boon\s+of\b/i.test(cleanStr);
    const isBoonQuery = !isTitledBoon && (
      String(categoryHint || '').toLowerCase().includes('boon')
      || /^(?:homebrew|dm\s*grant)\b/i.test(cleanStr)
      || /^(?:boon|grant)\s*[:,]\s*/i.test(cleanStr)
      || /\bskill\s*:/i.test(cleanStr)
    );

    if (isBoonQuery && typeof window !== 'undefined' && typeof window.synthesizeHomebrewFromQuery === 'function') {
      const synth = window.synthesizeHomebrewFromQuery(cleanStr, '', 'Homebrew');
      if (synth && synth.name && !/^homebrew$/i.test(synth.name.trim())) {
        return prefix + synth.name;
      }
    }

    // 3. Targetable Weapon / Skill Feat punctuation normalization (e.g. "weapon focus - longsword" -> "Weapon Focus (Longsword)")
    const targetFeatMatch = cleanStr.match(/^(weapon focus|greater weapon focus|weapon specialization|greater weapon specialization|improved critical|exotic weapon proficiency|martial weapon proficiency|skill focus)\s*[-–—:,\.]+\s*([^\(\)]+)$/i);
    if (targetFeatMatch) {
      cleanStr = `${targetFeatMatch[1].trim()} (${targetFeatMatch[2].trim()})`;
    }

    const _rmAcro = (typeof this._getRuleMasterProfile === 'function')
      ? this._getRuleMasterProfile(null, { allowFallback: true })
      : null;

    // 4. Class Variant normalization (D&D 3.5e only; PF1e uses archetypes without "Variant" suffix)
    const classVarMatch = cleanStr.match(/^(barbarian|bard|cleric|druid|fighter|monk|paladin|ranger|rogue|sorcerer|wizard|warblade|swordsage|crusader|warlock|scout|swashbuckler|duskblade|beguiler|factotum)\s*[-–—:,]+\s*([a-z\s]+?)(?:\s+variant)?$/i);
    if (classVarMatch && (_rmAcro ? _rmAcro.edition === 'D&D 3.5e' : this._resolveRulesetId() === 'dnd35') && (String(categoryHint || '').toLowerCase().includes('class') || /adventurer|thug|cloistered|urban|martial|wildshape|whirling/i.test(classVarMatch[2]))) {
      const baseCls = classVarMatch[1].trim();
      const varPart = classVarMatch[2].trim();
      cleanStr = `${baseCls} (${varPart}${/variant|cleric/i.test(varPart) ? '' : ' Variant'})`;
    }

    // 5. Extract and normalize Homebrew prefix if present
    let boonPrefix = '';
    if (isBoonQuery) {
      cleanStr = cleanStr
        .replace(/^(?:homebrew|dm\s*grant|boon|grant)[\s:\-–—,\.]*/i, '')
        .replace(/^(?:skill|stat|ability|save)[\s:\-–—,\.]*/i, '')
        .trim();
      boonPrefix = 'Homebrew: ';
      // Convert trailing bare "+4" or "-2" (when not after "=") into "(+4)"
      if (!cleanStr.includes('(') && !cleanStr.includes('=')) {
        const trailingSign = cleanStr.match(/^([a-z\s]+?)\s*([+-]\d+)$/i);
        const leadingSign = cleanStr.match(/^([+-]\d+)\s+([a-z\s]+?)$/i);
        if (trailingSign) {
          cleanStr = `${trailingSign[1].trim()} (${trailingSign[2]})`;
        } else if (leadingSign) {
          cleanStr = `${leadingSign[2].trim()} (${leadingSign[1]})`;
        }
      }
    }

    // 6. Normalize spaced hyphens/colons ("flaw - shaky" -> "Flaw: Shaky")
    cleanStr = cleanStr.replace(/^(flaw|trait|acf|variant)\s*[-–—:]+\s*/i, (_, tag) => `${tag}: `);
    cleanStr = cleanStr.replace(/\s+[-–—]+\s+/g, ' — ');

    const ACRONYMS = (_rmAcro && _rmAcro.acronyms) ? _rmAcro.acronyms : {
      'dm': 'DM', 'gm': 'GM', 'pc': 'PC', 'npc': 'NPC', 'ac': 'AC', 'hp': 'HP', 'xp': 'XP',
      'cl': 'CL', 'dc': 'DC', 'sr': 'SR', 'dr': 'DR', 'bab': 'BAB',
      'str': 'STR', 'dex': 'DEX', 'con': 'CON', 'int': 'INT', 'wis': 'WIS', 'cha': 'CHA',
      'fort': 'Fort', 'ref': 'Ref', 'will': 'Will', 'hd': 'HD', 'cr': 'CR',
      'i': 'I', 'ii': 'II', 'iii': 'III', 'iv': 'IV', 'v': 'V',
      'vi': 'VI', 'vii': 'VII', 'viii': 'VIII', 'ix': 'IX', 'x': 'X'
    };
    const LOWER_WORDS = new Set(['of', 'the', 'and', 'in', 'on', 'to', 'for', 'with', 'from', 'by', 'at', 'or', 'into', 'upon', 'vs', 'vs.']);
    const ABILITY_TAGS = { 'ex': 'Ex', 'su': 'Su', 'sp': 'Sp', 'ps': 'Ps' };

    const formatSingleWord = (w, isFirstWord) => {
      if (!w) return w;
      const low = w.toLowerCase();
      // Dice notation like 1d6, 2d8+4
      if (/^\d+d\d+(?:[+-]\d+)?$/i.test(w)) return low;
      // Signed numbers like +4, -2
      if (/^[+-]\d+$/.test(w)) return w;
      // Units like ft.
      if (/^ft\.?$/i.test(w)) return 'ft.';
      // Ability type tags like Ex, Su, Sp
      if (ABILITY_TAGS[low]) return ABILITY_TAGS[low];
      // Official D&D 3.5e acronyms
      if (ACRONYMS[low]) return ACRONYMS[low];
      // Lowercase articles/prepositions in mid-title
      if (!isFirstWord && LOWER_WORDS.has(low)) return low;
      // Standard Title Case
      return low.charAt(0).toUpperCase() + low.slice(1);
    };

    const tokens = cleanStr.split(' ');
    const formattedTokens = tokens.map((token, idx) => {
      const prevToken = idx > 0 ? tokens[idx - 1] : '';
      const followsBreak = idx === 0 || /[:\(\[—\/]$/.test(prevToken) || prevToken === '—' || prevToken === '=';

      // Preserve leading/trailing brackets/parentheses/punctuation around the token
      return token.replace(/^([\(\[\+"']*)([a-zA-Z0-9ğüşıöçĞÜŞİÖÇ\/\-]+)([\)\]\.,:;!"']*)$/, (m, lead, core, trail) => {
        const lowCore = core.toLowerCase();
        // Inside parentheses e.g. (ex) -> (Ex)
        if (lead.includes('(') && trail.includes(')') && ABILITY_TAGS[lowCore]) {
          return `${lead}${ABILITY_TAGS[lowCore]}${trail}`;
        }
        // Handle slash-separated or hyphen-separated compounds (e.g. "Two-Weapon", "1/Day", "Half-Orc")
        if (core.includes('-')) {
          const parts = core.split('-').map((p, pIdx) => formatSingleWord(p, followsBreak || pIdx === 0 || !LOWER_WORDS.has(p.toLowerCase())));
          return `${lead}${parts.join('-')}${trail}`;
        }
        if (core.includes('/')) {
          const parts = core.split('/').map(p => formatSingleWord(p, true));
          return `${lead}${parts.join('/')}${trail}`;
        }
        return `${lead}${formatSingleWord(core, followsBreak || Boolean(lead))}${trail}`;
      });
    });

    const finalBody = formattedTokens.join(' ').replace(/\s+/g, ' ').trim();
    return prefix + boonPrefix + finalBody;
  },

  capitalizeTitle(val, categoryHint = '') {
    return this.standardizeName(val, categoryHint);
  },

  // Default Item Schema (Pure Canonical V3 Schema: effects[], powers[], choices[], modes[])
  createEmptyEntry(type = 'Weapon') {
    const isWep = type === 'Weapon';
    const isShield = type === 'Shield';
    const isArmor = type === 'Armor';
    const tLow = String(type || 'Feat').toLowerCase();
    const bp = isWep ? 'weapon'
      : ((isArmor || isShield) ? 'armor'
      : (tLow === 'spell' || tLow === 'maneuver' || tLow === 'stance' ? 'spell'
      : (tLow === 'race' || tLow === 'template' ? 'race'
      : (tLow === 'deity' ? 'deity'
      : (tLow === 'domain' ? 'domain'
      : (tLow === 'condition' ? 'buff'
      : (tLow === 'class' ? 'class'
      : (['wondrous item', 'ring', 'potion', 'scroll', 'wand', 'slotless item', 'magic item'].includes(tLow) ? 'wondrous' : 'feat'))))))));
    return {
      schemaVersion: 3,
      id: `custom_${tLow.replace(/[^a-z0-9]+/g, '_')}_${Date.now()}`,
      blueprint: bp,
      name: '',
      type: type,
      slot: isWep ? 'Main Hand' : (isShield ? 'Off-Hand/Shield' : (isArmor ? 'Armor' : 'None')),
      prereq: '-',
      source: 'Homebrew',
      benefit: '',
      text: '',
      description: '',
      action: isWep || type === 'Spell' || type === 'Maneuver' ? 'Standard Action' : 'Passive',
      actionType: this.deriveActionType(isWep || type === 'Spell' || type === 'Maneuver' ? 'Standard Action' : 'Passive', type),
      duration: type === 'Spell' ? 'Instantaneous' : 'Continuous',
      weight: isWep || isArmor || isShield ? 4 : 0,
      cost: isWep || isArmor || isShield ? 10 : 0,
      priceGp: isWep || isArmor || isShield ? 10 : 0,
      weightLb: isWep || isArmor || isShield ? 4 : 0,
      role: isWep ? 'Offense / Weapon' : (isArmor || isShield ? 'Defense / Armor' : 'General'),
      choices: [],
      effects: [],
      powers: [],
      modes: [],
      weapon: isWep ? {
        category: 'Martial',
        handedness: 'One-Handed',
        damageDice: '1d8',
        dmgType: 'Slashing',
        baseCritRange: 20,
        critMultiplier: 2,
        rangeIncrement: null
      } : null,
      armor: (isArmor || isShield) ? {
        armorType: isShield ? 'Shield' : 'Light',
        armorBonus: isShield ? 2 : 4,
        maxDex: isShield ? null : 4,
        acp: isShield ? -1 : -2,
        arcaneSpellFailure: isShield ? 5 : 20,
        speed30: 30,
        speed20: 20
      } : null,
      spellStats: null,
      ruleFlags: {},
      tacticalBadges: [],
      school: '',
      level: '',
      discipline: '',
      tags: []
    };
  },

  // Helper: Ensure any external/AI entry is upgraded to Pure Canonical V3 (schemaVersion: 3)
  ensureV2(entry) {
    if (!entry || typeof entry !== 'object') return entry;
    const CANONICAL_UA_FLAWS = new Set([
      'feeble', 'frail', 'inattentive', 'meager fortitude', 'murky-eyed',
      'noncombatant', 'pathetic', 'poor reflexes', 'shaky', 'slow',
      'unreactive', 'vulnerable'
    ]);
    let v2 = entry;
    if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.sanitizeV3Entry === 'function' && (entry.schemaVersion === 3 || Array.isArray(entry.effects))) {
      v2 = RuleEngine.sanitizeV3Entry(entry);
    } else if (typeof window !== 'undefined' && window.SchemaMigrator && typeof window.SchemaMigrator.migrateEntryToV3 === 'function') {
      v2 = window.SchemaMigrator.migrateEntryToV3(entry);
    } else if (entry.schemaVersion !== 3) {
      v2 = Object.assign({}, entry, { schemaVersion: 3 });
      if (!v2.id) {
        v2.id = `entry_${String(v2.name || 'item').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`;
      }
      if (!Array.isArray(v2.effects)) v2.effects = [];
      if (!Array.isArray(v2.modes)) v2.modes = [];
      if (!Array.isArray(v2.choices)) v2.choices = [];
      if (!v2.ruleFlags || typeof v2.ruleFlags !== 'object') v2.ruleFlags = {};
      delete v2.modifiers;
      delete v2.damageParts;
    }
    if (!Array.isArray(v2.effects)) v2.effects = [];
    if (!Array.isArray(v2.choices)) v2.choices = Array.isArray(entry.choices) ? entry.choices.slice() : [];
    if (entry.requires !== undefined && v2.requires === undefined) v2.requires = entry.requires;
    if (entry.overrides !== undefined && v2.overrides === undefined) v2.overrides = entry.overrides;
    if (entry.pack !== undefined && v2.pack === undefined) v2.pack = entry.pack;
    if (entry.stacks !== undefined && v2.stacks === undefined) v2.stacks = entry.stacks;
    if (entry.invested !== undefined && v2.invested === undefined) v2.invested = entry.invested;
    if (entry.autoUnlock !== undefined && v2.autoUnlock === undefined) v2.autoUnlock = entry.autoUnlock;
    if (entry.isSynergy !== undefined && v2.isSynergy === undefined) v2.isSynergy = entry.isSynergy;
    if (entry.isSynergyGrant !== undefined && v2.isSynergyGrant === undefined) v2.isSynergyGrant = entry.isSynergyGrant;
    if (entry.sourceCategory !== undefined && v2.sourceCategory === undefined) v2.sourceCategory = entry.sourceCategory;
    if (entry.maxRanks !== undefined && v2.maxRanks === undefined) v2.maxRanks = entry.maxRanks;
    if (entry.stackable !== undefined && v2.stackable === undefined) v2.stackable = entry.stackable;
    if (entry.targetRepeatable !== undefined && v2.targetRepeatable === undefined) v2.targetRepeatable = entry.targetRepeatable;
    if (Array.isArray(entry.featTags) && !Array.isArray(v2.featTags)) v2.featTags = entry.featTags.slice();
    if (entry.isFighterBonusFeat !== undefined && v2.isFighterBonusFeat === undefined) v2.isFighterBonusFeat = entry.isFighterBonusFeat;
    const cleanName = String(v2.name || '').replace(/^flaw:\s*/i, '').trim().toLowerCase();
    const isFlaw = String(v2.type || '').toLowerCase() === 'flaw'
      || String(v2.category || '').toLowerCase() === 'flaw'
      || Boolean(v2.ruleFlags && v2.ruleFlags.isFlaw)
      || CANONICAL_UA_FLAWS.has(cleanName);
    if (isFlaw) {
      v2.type = 'Flaw';
      v2.category = 'Flaw';
      if (v2.slotDiff === undefined || Number(v2.slotDiff) <= 0) v2.slotDiff = 1;
      if (!v2.ruleFlags || typeof v2.ruleFlags !== 'object') v2.ruleFlags = {};
      v2.ruleFlags.isFlaw = true;
      v2.ruleFlags.grantsBonusFeat = 1;
    }
    if (cleanName.includes('steadfast determination')) {
      if (!v2.ruleFlags || typeof v2.ruleFlags !== 'object') v2.ruleFlags = {};
      v2.ruleFlags.conToWillSave = true;
      v2.ruleFlags.noAutoFailFortSaveOnNat1 = true;
    }
    if (cleanName.includes('agile shield fighter') || cleanName.includes('agile shiled fighter')) {
      v2.name = 'Agile Shield Fighter';
      v2.type = 'Feat';
      v2.category = 'Fighter';
      v2.isFighterBonusFeat = true;
      v2.source = "Player's Handbook II, p. 74";
      v2.prereq = 'Shield Proficiency, Improved Shield Bash, Shield Specialization';
      v2.prerequisites = 'Shield Proficiency, Improved Shield Bash, Shield Specialization';
      v2.benefit = 'When making a shield bash and armed strike attack as part of a full attack action, you take a -2 penalty on each attack. These penalties replace the normal ones you incur for fighting with two weapons.';
      v2.description = 'You are skilled in combining your shield bash attack with an armed strike. When you use your shield in unison with a weapon, your training allows you to score telling blows with both. Prerequisites: Proficiency with shields, Improved Shield Bash, Shield Specialization. Benefit: When making a shield bash and armed strike attack as part of a full attack action, you take a -2 penalty on each attack. These penalties replace the normal ones you incur for fighting with two weapons. Special: A fighter can select Agile Shield Fighter as one of his fighter bonus feats.';
      v2.special = 'A fighter can select Agile Shield Fighter as one of his fighter bonus feats.';
      if (!v2.ruleFlags || typeof v2.ruleFlags !== 'object') v2.ruleFlags = {};
      v2.ruleFlags.agileShieldFighter = true;
    }
    return v2;
  },

  // Helper: Extract Canonical V2 Stat & Damage Summary Pills for UI rendering
  /**
   * Escapes a value for HTML text or a quoted attribute. This file is loaded by both the sheet and
   * the Hub, and the Hub has no `UI` helpers, so entry names and descriptions are escaped here.
   */
  escapeHtml(val) {
    if (val === null || val === undefined || val === false) return '';
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  /** Compact cobalt-blue pointed-hat wizard SVG icon matching the Rule Master persona (no <defs> IDs). */
  getWizardIconSvg(cls = 'rm-wiz-ico') {
    const safeCls = String(cls || 'rm-wiz-ico').replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'rm-wiz-ico';
    return `<svg class="${safeCls}" viewBox="0 0 24 24" width="16" height="16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M12.8 2.2 6.8 13.4h10.4L12.8 2.2Z" fill="#4f46e5" stroke="#312e81" stroke-width="1.2" stroke-linejoin="round"/><path d="M7.6 11.4h8.8l.6 2H7l.6-2Z" fill="#eab308"/><ellipse cx="12" cy="14" rx="8.6" ry="2.2" fill="#3730a3" stroke="#1e1b4b" stroke-width="1.1"/><path d="M8.4 15.6c0 2 1.6 3.5 3.6 3.5s3.6-1.5 3.6-3.5" fill="#f3bd88"/><path d="M7.6 17.6c1.2 2.9 3.1 4.4 4.4 4.4s3.2-1.5 4.4-4.4c-1.4.8-2.9 1.1-4.4 1.1s-3-.3-4.4-1.1Z" fill="#e2e8f0"/><circle cx="10.4" cy="16.4" r=".75" fill="#1e293b"/><circle cx="13.6" cy="16.4" r=".75" fill="#1e293b"/><path d="M12.5 5.4l.45 1.1 1.15.1-.88.75.26 1.12-.98-.6-.98.6.26-1.12-.88-.75 1.15-.1.45-1.1Z" fill="#fde047"/></svg>`;
  },

  /**
   * Escapes a value for a quoted JavaScript string inside an inline handler attribute, as in
   * `RuleMaster.fn('${RuleMaster.escapeJsString(name)}')`. Every character outside a
   * small safe set becomes a `\uXXXX` escape, so neither the HTML attribute nor the JS string can
   * be broken out of, and the handler receives the original text.
   */
  escapeJsString(val) {
    if (val === null || val === undefined || val === false) return '';
    return String(val).replace(/[^A-Za-z0-9 _.,:;!?()\[\]@#%^*+=|~\/-]/g, ch => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'));
  },

  _cloneV3Mechanics(src) {
    const v3 = this.ensureV2(src) || {};
    const deep = (val, fallback) => {
      if (val === undefined || val === null) return fallback;
      try { return JSON.parse(JSON.stringify(val)); } catch (_) { return fallback; }
    };
    return {
      schemaVersion: 3,
      effects: Array.isArray(v3.effects) ? deep(v3.effects, []) : [],
      powers: Array.isArray(v3.powers) ? deep(v3.powers, []) : [],
      choices: Array.isArray(v3.choices) ? deep(v3.choices, []) : [],
      modes: Array.isArray(v3.modes) ? deep(v3.modes, []) : [],
      ruleFlags: (v3.ruleFlags && typeof v3.ruleFlags === 'object') ? deep(v3.ruleFlags, {}) : {}
    };
  },

  _collectV3Blocks(entry, out = []) {
    if (!entry || typeof entry !== 'object') return out;
    const walk = (arr) => {
      if (!Array.isArray(arr)) return;
      for (const b of arr) {
        if (!b || typeof b !== 'object') continue;
        if (b.type === 'when' && Array.isArray(b.branches)) {
          for (const br of b.branches) {
            if (br && Array.isArray(br.effects)) walk(br.effects);
          }
        } else {
          out.push(b);
        }
      }
    };
    walk(entry.effects);
    if (Array.isArray(entry.powers)) {
      for (const p of entry.powers) {
        if (p && Array.isArray(p.effects)) walk(p.effects);
      }
    }
    return out;
  },

  _getPrimaryBonusType(item, fallback = 'Untyped') {
    if (!item || typeof item !== 'object') return fallback;
    const blocks = this._collectV3Blocks(item);
    const statBlk = blocks.find(b => b.type === 'stat' && b.btype);
    if (statBlk && statBlk.btype) return statBlk.btype;
    if (item.type === 'Weapon' && item.enhancementBonus) return 'Enhancement';
    if (item.type === 'Armor') return 'Armor';
    if (item.type === 'Shield') return 'Shield';
    return fallback;
  },

  _getPrimaryRollSummary(item) {
    if (!item || typeof item !== 'object') return { dice: '', dmgType: '' };
    const blocks = this._collectV3Blocks(item);
    const rollBlk = blocks.find(b => b.type === 'roll' && (b.count || b.die || b.dice || b.formula));
    if (rollBlk) {
      let dice = '';
      if (rollBlk.formula) {
        dice = String(rollBlk.formula);
      } else if (rollBlk.dice) {
        dice = String(rollBlk.dice);
      } else if (rollBlk.count && rollBlk.die) {
        const dieStr = String(rollBlk.die).startsWith('d') ? String(rollBlk.die) : `d${rollBlk.die}`;
        const flatNum = Number(rollBlk.flat) || 0;
        const flatStr = flatNum ? (flatNum > 0 ? `+${flatNum}` : `${flatNum}`) : '';
        dice = `${rollBlk.count}${dieStr}${flatStr}`;
      }
      return { dice, dmgType: rollBlk.dmgType || rollBlk.type || 'Untyped' };
    }
    const wObj = item.weapon || item.weaponStats || {};
    const baseDmg = wObj.damage || wObj.baseDamage || '';
    const dTypes = Array.isArray(wObj.damageType) ? wObj.damageType.join('/')
      : (Array.isArray(wObj.damageTypes) ? wObj.damageTypes.join('/') : (wObj.damageType || ''));
    return { dice: baseDmg, dmgType: dTypes };
  },

  getEntrySummaryPills(entry) {
    if (!entry || typeof entry !== 'object') return [];
    const v3 = this.ensureV2(entry);
    const pills = [];
    const blocks = this._collectV3Blocks(v3);
    const statBlocks = blocks.filter(b => b.type === 'stat');
    const rollBlocks = blocks.filter(b => b.type === 'roll');
    const defBlocks = blocks.filter(b => b.type === 'defense');
    const modes = Array.isArray(v3.modes) ? v3.modes : [];

    const targetLabelMap = {
      'ability.str': 'STR', 'str': 'STR',
      'ability.dex': 'DEX', 'dex': 'DEX',
      'ability.con': 'CON', 'con': 'CON',
      'ability.int': 'INT', 'int': 'INT',
      'ability.wis': 'WIS', 'wis': 'WIS',
      'ability.cha': 'CHA', 'cha': 'CHA',
      'ac': 'AC', 'ac.total': 'AC', 'ac.armor': 'Armor AC', 'ac.shield': 'Shield AC', 'ac.deflection': 'Defl AC', 'ac.natural': 'Nat AC', 'ac.dodge': 'Dodge AC', 'ac.insight': 'Insight AC', 'ac.sacred': 'Sacred AC',
      'attack.all': 'Atk', 'atk.all': 'Atk', 'attack.melee': 'Melee Atk', 'atk.melee': 'Melee Atk', 'attack.ranged': 'Ranged Atk', 'atk.ranged': 'Ranged Atk', 'atk.weapon': 'Weapon Atk', 'atk': 'Atk',
      'damage.all': 'Dmg', 'dmg.all': 'Dmg', 'damage.melee': 'Melee Dmg', 'dmg.melee': 'Melee Dmg', 'damage.ranged': 'Ranged Dmg', 'dmg.ranged': 'Ranged Dmg', 'dmg': 'Dmg',
      'save.all': 'All Saves', 'save.fort': 'Fort', 'save.ref': 'Ref', 'save.will': 'Will', 'fort': 'Fort', 'ref': 'Ref', 'will': 'Will',
      'init': 'Init', 'initiative': 'Init', 'speed.land': 'ft Speed', 'speed': 'ft Speed', 'hp': 'HP', 'hp.max': 'Max HP', 'casterlevel': 'CL', 'casterLevel': 'CL', 'skill.all': 'Skills', 'grapple': 'Grapple'
    };

    const armorBaseAc = Number((v3.armor && v3.armor.ac) || (v3.armorStats && v3.armorStats.baseAc)) || 0;
    if (armorBaseAc > 0) {
      const enh = Number(v3.enhancementBonus) || 0;
      const totalAc = armorBaseAc + enh;
      const hasAcMod = statBlocks.some(b => (Array.isArray(b.targets) ? b.targets : [b.target]).some(t => String(t || '').toLowerCase().startsWith('ac')));
      if (!hasAcMod) {
        pills.push(`+${totalAc} ${v3.type === 'Shield' ? 'Shield' : 'Armor'} AC`);
      }
    }

    statBlocks.forEach(b => {
      const targets = Array.isArray(b.targets) && b.targets.length ? b.targets : (b.target ? [b.target] : []);
      if (b.mode === 'replaceStat' && b.toStat) {
        const tgt = targets[0] || b.swapTarget || 'Stat';
        const lbl = targetLabelMap[tgt] || targetLabelMap[String(tgt).toLowerCase()] || this.capitalizeTitle(String(tgt).replace(/\.abilityMod$/i, ''));
        pills.push(`${String(b.toStat).toUpperCase()} ➔ ${lbl}`);
        return;
      }
      targets.forEach(rawT => {
        const rawTarget = String(rawT || '').trim();
        if (!rawTarget) return;
        let label = targetLabelMap[rawTarget] || targetLabelMap[rawTarget.toLowerCase()];
        if (!label) {
          if (rawTarget.toLowerCase().startsWith('skill.')) {
            label = this.capitalizeTitle(rawTarget.slice(6).replace(/[_-]/g, ' '));
          } else {
            label = this.capitalizeTitle(rawTarget);
          }
        }
        if (b.mode === 'formula' && b.formula) {
          pills.push(`${label}: ${b.formula}`);
        } else if (b.mode === 'perCL' && b.value) {
          pills.push(`+${b.value}/${b.per || 1} CL ${label}`);
        } else if (b.value !== undefined && b.value !== null && Number(b.value) !== 0) {
          const v = Number(b.value);
          const sign = v > 0 ? '+' : '';
          pills.push(`${sign}${v} ${label}`);
        }
      });
    });

    rollBlocks.forEach(rb => {
      const diePart = rb.formula
        ? String(rb.formula)
        : (rb.count && rb.die ? `${rb.count}${String(rb.die).startsWith('d') ? rb.die : 'd' + rb.die}` : (rb.dice || ''));
      if (!diePart) return;
      const flatNum = Number(rb.flat) || 0;
      const bonusStr = flatNum ? (flatNum > 0 ? `+${flatNum}` : `${flatNum}`) : '';
      const typeStr = rb.dmgType && rb.dmgType !== 'Untyped' ? ` ${rb.dmgType}` : '';
      const kindIcon = rb.kind === 'Healing' || rb.kind === 'Fast Healing' ? '💚' : '⚔️';
      pills.push(`${kindIcon} ${diePart}${bonusStr}${typeStr}`);
    });

    defBlocks.forEach(db => {
      if (!db.mode) return;
      const valStr = db.value ? ` ${db.value}` : '';
      const whatStr = db.what ? ` (${db.what})` : '';
      pills.push(`🛡️ ${db.mode}${valStr}${whatStr}`);
    });

    const v2 = v3;

    if (v2.save || v2.dcFormula) {
      const saveLabel = v2.save && v2.save !== 'None' ? v2.save : 'Save';
      if (v2.dcFormula) {
        const activeChar = (typeof character !== 'undefined' && character) ? character : (typeof window !== 'undefined' ? window.character : null);
        const dcEval = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateAbilitySaveDc === 'function')
          ? RuleEngine.evaluateAbilitySaveDc(v2, activeChar)
          : null;
        if (dcEval && dcEval.dc !== null) {
          pills.push(`🛡️ ${saveLabel} DC ${dcEval.dc} (${v2.dcFormula})`);
        } else {
          pills.push(`🛡️ ${saveLabel} DC: ${v2.dcFormula}`);
        }
      } else if (v2.save && v2.save !== 'None') {
        pills.push(`🛡️ Save: ${v2.save}`);
      }
    }

    if (v2.range) {
      pills.push(`📏 ${v2.range}`);
    }

    if (v2.recharge) {
      pills.push(`⏳ Recharge: ${v2.recharge}`);
    }

    if (modes.length > 0) {
      pills.push(`⚡ ${modes.length} Mod`);
    }

    const lowType = String(v2.type || '').toLowerCase();
    if (lowType === 'deity') {
      if (v2.alignment) pills.push(`⚖️ ${v2.alignment}`);
      if (v2.favoredWeapon || v2.weapon) pills.push(`⚔️ ${v2.favoredWeapon || v2.weapon}`);
      if (Array.isArray(v2.domains) && v2.domains.length > 0) {
        const preview = v2.domains.slice(0, 4).join(', ');
        pills.push(`✨ Domains: ${preview}${v2.domains.length > 4 ? ` (+${v2.domains.length - 4})` : ''}`);
      }
    } else if (lowType === 'domain') {
      if (v2.grantedPower?.grantedFeats?.[0]) {
        pills.push(`🎖️ Feat: ${v2.grantedPower.grantedFeats[0]}`);
      }
      if (v2.grantedPower?.spellLikeAbilities?.[0]?.name) {
        const sla = v2.grantedPower.spellLikeAbilities[0];
        pills.push(`⚡ ${sla.name}${sla.uses && sla.uses !== 'None' ? ` (${sla.uses})` : ''}`);
      }
      if (Array.isArray(v2.spells) && v2.spells.length > 0) {
        pills.push(`📜 ${v2.spells.length} Domain Spells`);
      }
    } else if (lowType === 'race') {
      if (v2.size) pills.push(`📏 ${v2.size}`);
      if (v2.baseSpeed) pills.push(`👟 ${v2.baseSpeed} ft.`);
    }

    return pills;
  },

  /**
   * Deterministic 0ms Parser for Structured Ability / Breath Weapon / SLA Stat Blocks.
   * Example input (multi-line, pipe-separated, or single-line):
   *   Breath Weapon
   *   4d8 Acid
   *   Save Reflex, DC:10+lvl+Con
   *   60ft, Recharge 1d4+1 turn
   */
  parseStructuredAbilityStatBlock(rawText, benefitText = '', categoryHint = '') {
    const rawMain = String(rawText || '').trim();
    const rawBen = String(benefitText || '').trim();
    const combinedRaw = rawBen ? `${rawMain}\n${rawBen}` : rawMain;
    if (!combinedRaw || combinedRaw.length < 6) return null;
    if (categoryHint && !/^(?:|all|auto|feat|special\s*ability|racial\s*trait|class\s*feature|homebrew|boon|dm\s*grant|trait|ability)$/i.test(String(categoryHint).trim())) {
      return null;
    }
    if (/\b(?:Challenge\s+Rating|Hit\s+Dice\s*:|Armor\s+Class\s*:|Space\/Reach\s*:|Casting\s+Time\s*:|Initiation\s+Action\s*:|Manifesting\s+Time\s*:|Domain\s+Spells|Granted\s+Power\s*:|Racial\s+Traits|Base\s+land\s+speed|Favored\s+Weapon\s*:|Portfolio\s*:|Weapon\s+Category\s*:|Armor\s+Bonus\s*:|Shield\s+Bonus\s*:|Price\s*:|Body\s+Slot\s*:|Prestige\s+Class|Hit\s+Die\s*:)/i.test(combinedRaw)) {
      return null;
    }
    // Never hijack boon directives, titled Boons, named equipment/magic items, or multi-mechanic percentage/resistance prose
    if (/\b(?:at\s+(?:lvl|level)\s*\d+|add\s+(?:a|an)\s+(?:boon|feat|power|trait|ability))\b/i.test(combinedRaw) || /^boon\s+of\b/im.test(combinedRaw)) {
      return null;
    }
    if (/\b(?:necklace|ring|cloak|boots|belt|amulet|bracers|gloves|helm|goggles|mantle|periapt|wand|staff|rod|scroll|potion|sword|longsword|greatsword|bow|longbow|shortbow|mace|hammer|axe|dagger|scythe|shield|armor|plate|chain\s*shirt|breastplate|leather)\b/i.test(combinedRaw) || /\b\d[\d,]*\s*gp\b/i.test(combinedRaw)) {
      return null;
    }
    if (/%|\b(?:resist(?:ance)?|immun(?:e|ity)|less\s+damage|half\s+damage|reduce[sd]?\s+(?:all\s+|any\s+)?damage|cantrip|spell\s+slot|dodge\s+ac)\b/i.test(combinedRaw)) {
      return null;
    }

    let working = combinedRaw;
    const markerIndices = [];
    const recordMarkerIndex = (matchObj, sourceStr) => {
      if (matchObj && typeof matchObj.index === 'number' && sourceStr === combinedRaw) {
        markerIndices.push(matchObj.index);
      }
    };

    // 1. EXTRACT RECHARGE / COOLDOWN FIRST (so "1d4+1" is never mistaken for damage dice!)
    let recharge = '';
    let rechargeDice = '';
    const rechargeRx = /\b(?:recharge|cooldown|usable\s+every|once\s+every|wait)\s*[:=]?\s*(\d+d\d+(?:\s*[+-]\s*\d+)?|\d+)\s*(turn|turns|round|rounds|min|minute|minutes|hour|hours|day|days)?\b/i;
    const rechargeAltRx = /\b(\d+d\d+(?:\s*[+-]\s*\d+)?)\s*(turn|turns|round|rounds)\s*(?:recharge|cooldown)\b/i;
    const recMatch = combinedRaw.match(rechargeRx) || combinedRaw.match(rechargeAltRx);
    if (recMatch) {
      recordMarkerIndex(recMatch, combinedRaw);
      const expr = String(recMatch[1] || '').replace(/\s+/g, '');
      const rawUnit = String(recMatch[2] || 'rounds').toLowerCase();
      let normUnit = 'rounds';
      if (rawUnit.startsWith('min')) normUnit = 'minutes';
      else if (rawUnit.startsWith('hour')) normUnit = 'hours';
      else if (rawUnit.startsWith('day')) normUnit = 'days';
      else normUnit = 'rounds';
      recharge = `${expr} ${normUnit}`;
      if (/\d+d\d+/i.test(expr)) {
        rechargeDice = expr;
      }
      working = working.replace(recMatch[0], ' ');
    }

    // 2. EXTRACT SAVE TYPE & DC FORMULA
    let saveType = '';
    let dcFormula = '';
    const saveExplicitRx = /\bsave\s*[:=]?\s*(fortitude|fort|reflex|ref|will)(?:\s*(half|negates|partial|none))?\b/i;
    const saveReverseRx = /\b(fortitude|fort|reflex|ref|will)\s+save(?:\s*(half|negates|partial))?\b/i;
    const saveMatch = working.match(saveExplicitRx) || working.match(saveReverseRx);
    if (saveMatch) {
      const idxInCombined = combinedRaw.indexOf(saveMatch[0]);
      if (idxInCombined >= 0) markerIndices.push(idxInCombined);
      const rawSave = saveMatch[1].toLowerCase();
      if (rawSave.startsWith('fort')) saveType = 'Fortitude';
      else if (rawSave.startsWith('ref')) saveType = 'Reflex';
      else if (rawSave === 'will') saveType = 'Will';
      working = working.replace(saveMatch[0], ' ');
    }

    const dcRx = /\bdc\s*[:=]?\s*([0-9a-zA-Z_@+\-*/().\s]+?)(?=\s*(?:[,;|•\r\n]|\b\d+\s*(?:-?\s*)?(?:ft\.?|feet|foot)\b|\b(?:range|area|recharge|cooldown|action|duration|save|reflex|fortitude|will|acid|fire|cold|electricity|electric|sonic|force|slashing|piercing|bludgeoning)\b|$))/i;
    const dcMatch = working.match(dcRx);
    if (dcMatch) {
      const idxInCombined = combinedRaw.indexOf(dcMatch[0]);
      if (idxInCombined >= 0) markerIndices.push(idxInCombined);
      const rawDcExpr = String(dcMatch[1] || '').trim();
      if (rawDcExpr) {
        dcFormula = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.normalizeFormulaTokens === 'function')
          ? RuleEngine.normalizeFormulaTokens(rawDcExpr)
          : rawDcExpr
              .replace(/\b(?:1\/2|half)\s*(?:lvl|level|hd)\b/gi, 'floor(@level / 2)')
              .replace(/\b(?:lvl|level|hd)\b/gi, '@level')
              .replace(/\bstr(?:ength)?(?:\s*mod)?\b/gi, '@strMod')
              .replace(/\bdex(?:terity)?(?:\s*mod)?\b/gi, '@dexMod')
              .replace(/\bcon(?:stitution)?(?:\s*mod)?\b/gi, '@conMod')
              .replace(/\bint(?:elligence)?(?:\s*mod)?\b/gi, '@intMod')
              .replace(/\bwis(?:dom)?(?:\s*mod)?\b/gi, '@wisMod')
              .replace(/\bcha(?:risma)?(?:\s*mod)?\b/gi, '@chaMod')
              .replace(/\s*([+\-*/])\s*/g, ' $1 ')
              .replace(/\s+/g, ' ')
              .trim();
      }
      working = working.replace(dcMatch[0], ' ');
    }

    // Fallback save detection if DC is present and a save name is standalone
    if (!saveType && dcFormula) {
      const standaloneSave = working.match(/\b(fortitude|reflex|will)\b/i);
      if (standaloneSave) {
        const sLow = standaloneSave[1].toLowerCase();
        saveType = sLow === 'fortitude' ? 'Fortitude' : (sLow === 'reflex' ? 'Reflex' : 'Will');
        working = working.replace(standaloneSave[0], ' ');
      }
    }

    // 3. EXTRACT RANGE / AREA
    let range = '';
    const rangeRx = /\b(\d+)\s*(?:-?\s*)?(?:ft\.?|feet|foot)(?:\s*(cone|line|burst|emanation|spread|radius))?\b/i;
    const rangeMatch = working.match(rangeRx);
    if (rangeMatch) {
      const idxInCombined = combinedRaw.indexOf(rangeMatch[0]);
      if (idxInCombined >= 0) markerIndices.push(idxInCombined);
      const dist = rangeMatch[1];
      const shape = rangeMatch[2] ? ` ${rangeMatch[2].toLowerCase()}` : '';
      range = `${dist} ft.${shape}`;
      working = working.replace(rangeMatch[0], ' ');
    }

    // 3b. EXTRACT ACTION TYPE IF SPECIFIED IN TEXT (Move, Swift, Free, Immediate, Full-Round, Standard)
    let parsedActionLabel = 'Standard Action';
    let parsedActionType = 'standard';
    const actRx = /\b(move|swift|free|immediate|full[-\s]*round|standard)\s*(?:action)?\b/i;
    const actMatch = working.match(actRx);
    if (actMatch) {
      const idxInCombined = combinedRaw.indexOf(actMatch[0]);
      if (idxInCombined >= 0) markerIndices.push(idxInCombined);
      const aLow = actMatch[1].toLowerCase().replace(/[-\s]+/g, '');
      if (aLow === 'move') { parsedActionLabel = 'Move Action'; parsedActionType = 'move'; }
      else if (aLow === 'swift') { parsedActionLabel = 'Swift Action'; parsedActionType = 'swift'; }
      else if (aLow === 'free') { parsedActionLabel = 'Free Action'; parsedActionType = 'free'; }
      else if (aLow === 'immediate') { parsedActionLabel = 'Immediate Action'; parsedActionType = 'immediate'; }
      else if (aLow === 'fullround') { parsedActionLabel = 'Full-Round Action'; parsedActionType = 'full'; }
      else { parsedActionLabel = 'Standard Action'; parsedActionType = 'standard'; }
      working = working.replace(actMatch[0], ' ');
    }

    // 4. EXTRACT DAMAGE DICE & ENERGY/DAMAGE TYPE (from recharge-stripped working text!)
    const damageParts = [];
    const dmgTypeCanonicalMap = {
      acid: 'Acid', fire: 'Fire', cold: 'Cold',
      electricity: 'Electricity', electric: 'Electricity', lightning: 'Electricity',
      sonic: 'Sonic', force: 'Force',
      'positive energy': 'Positive Energy', positive: 'Positive Energy',
      'negative energy': 'Negative Energy', negative: 'Negative Energy',
      divine: 'Divine', holy: 'Holy', unholy: 'Unholy',
      slashing: 'Slashing', piercing: 'Piercing', bludgeoning: 'Bludgeoning',
      nonlethal: 'Nonlethal', untyped: 'Untyped'
    };
    const dmgRx = /\b(\d+d\d+)(?:\s*([+-]\s*\d+))?\s*(acid|fire|cold|electricity|electric|lightning|sonic|force|positive(?:\s+energy)?|negative(?:\s+energy)?|divine|holy|unholy|untyped|slashing|piercing|bludgeoning|nonlethal)?(?:\s*(?:damage|dmg))?\b/gi;
    const matchedDmgStrings = [];
    let dmgMatch;
    while ((dmgMatch = dmgRx.exec(working)) !== null) {
      const fullMatched = dmgMatch[0];
      matchedDmgStrings.push(fullMatched);
      const idxInCombined = combinedRaw.indexOf(fullMatched);
      if (idxInCombined >= 0) markerIndices.push(idxInCombined);
      const diceCore = dmgMatch[1].toLowerCase();
      const bonusNum = dmgMatch[2] ? parseInt(dmgMatch[2].replace(/\s+/g, ''), 10) || 0 : 0;
      const rawTypeKey = (dmgMatch[3] || 'untyped').toLowerCase().replace(/\s+/g, ' ').trim();
      const normDmgType = dmgTypeCanonicalMap[rawTypeKey] || 'Untyped';
      damageParts.push({
        dice: diceCore,
        bonus: bonusNum,
        type: normDmgType,
        multiplyOnCrit: false,
        onCritOnly: false,
        source: 'Ability'
      });
    }
    matchedDmgStrings.forEach(s => {
      working = working.replace(s, ' ');
    });
    working = working
      .replace(/\b(?:damage|dmg)\s*[:=-]?\s*/gi, ' ')
      .replace(/\bdeals?\b/gi, ' ');

    // Verify we have enough structured ability markers to qualify (at least 2 markers, or Save/DC + Dice/Recharge)
    const hasDamage = damageParts.length > 0;
    const hasSaveOrDc = Boolean(saveType || dcFormula);
    const hasRange = Boolean(range);
    const hasRecharge = Boolean(recharge);
    const markerCount = (hasDamage ? 1 : 0) + (hasSaveOrDc ? 1 : 0) + (hasRange ? 1 : 0) + (hasRecharge ? 1 : 0);

    if (markerCount < 2) {
      return null;
    }

    // 5. EXTRACT CLEAN ABILITY NAME
    let rawTitle = '';
    if (rawMain && rawBen && !/\d+d\d+|\b(?:save|dc|recharge|deals?|damage|dmg)\b/i.test(rawMain)) {
      rawTitle = rawMain;
    } else {
      const segments = rawMain.split(/(?:\r?\n|\||—| - |:)+/).map(s => s.trim()).filter(Boolean);
      if (segments.length > 1) {
        const firstSeg = segments[0];
        if (!/^\d+d\d+/i.test(firstSeg) && !/^(?:save|dc|recharge|cooldown)\b/i.test(firstSeg)) {
          rawTitle = firstSeg;
        }
      }
      if (!rawTitle && markerIndices.length > 0) {
        const earliestIdx = Math.min(...markerIndices);
        if (earliestIdx > 0) {
          rawTitle = combinedRaw.slice(0, earliestIdx).replace(/[\r\n|,;:\-•]+$/g, '').trim();
        }
      }
      if (!rawTitle) {
        rawTitle = working.replace(/[,;|•\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
      }
    }
    rawTitle = rawTitle
      .replace(/^(?:special\s*ability|racial\s*trait|class\s*feature|feat|homebrew|boon)\s*:\s*/i, '')
      .replace(/\b(?:deals?|dealing|damage|dmg|takes?|taking|suffers?|usable\s+every|usable\s+once|in\s+a\s+\d|cone\s+of|line\s+of|range\s*:|save\s*:|dc\s*:|recharge\s*:|cooldown\s*:)\b[\s\S]*$/i, '')
      .replace(/[\r\n|,;:\-•]+$/g, '')
      .trim();
    // Preserve balanced parenthetical suffixes like "Necklace of Fireballs (Type III)"
    if (/\)$/.test(rawTitle)) {
      const openCnt = (rawTitle.match(/\(/g) || []).length;
      const closeCnt = (rawTitle.match(/\)/g) || []).length;
      if (closeCnt > openCnt) rawTitle = rawTitle.replace(/\)+$/, '').trim();
    } else if (/\($/.test(rawTitle)) {
      rawTitle = rawTitle.replace(/\(+$/, '').trim();
    }
    if (!rawTitle || /^\d+$/.test(rawTitle)) {
      rawTitle = 'Special Ability';
    }

    const effectiveCat = (categoryHint && ['Special Ability', 'Racial Trait', 'Homebrew', 'Class Feature', 'Feat'].includes(categoryHint))
      ? categoryHint
      : 'Special Ability';
    const cleanName = this.standardizeName(rawTitle, effectiveCat === 'Homebrew' ? '' : effectiveCat);

    damageParts.forEach(dp => {
      dp.source = cleanName;
    });

    // Build concise D&D 3.5e RAW English benefit summary
    const summarySegments = [];
    if (damageParts.length > 0) {
      const dmgDesc = damageParts.map(dp => {
        const bStr = dp.bonus ? (dp.bonus > 0 ? `+${dp.bonus}` : `${dp.bonus}`) : '';
        const tStr = dp.type && dp.type !== 'Untyped' ? ` ${dp.type}` : '';
        return `${dp.dice}${bStr}${tStr}`;
      }).join(' + ');
      summarySegments.push(`Deals ${dmgDesc} damage`);
    }
    const metaParts = [];
    if (range) metaParts.push(`Range: ${range}`);
    if (saveType || dcFormula) {
      const sPart = saveType ? `${saveType}` : 'Save';
      const dcPart = dcFormula ? `DC: ${dcFormula}` : '';
      metaParts.push(`Save: ${[sPart, dcPart].filter(Boolean).join(', ')}`);
    }
    if (recharge) metaParts.push(`Recharge: ${recharge}`);

    let benefitSummary = '';
    if (summarySegments.length > 0 && metaParts.length > 0) {
      benefitSummary = `${summarySegments.join(', ')} (${metaParts.join(' | ')}).`;
    } else if (summarySegments.length > 0) {
      benefitSummary = `${summarySegments.join(', ')}.`;
    } else {
      benefitSummary = `${metaParts.join(' | ')}.`;
    }

    const tacticalBadges = [];
    if (saveType || dcFormula) {
      tacticalBadges.push({
        label: `Save: ${saveType || 'Save'}${dcFormula ? ` (DC ${dcFormula})` : ''}`,
        Category: 'save'
      });
    }
    if (recharge) {
      tacticalBadges.push({
        label: `Recharge: ${recharge}`,
        Category: 'recharge'
      });
    }

    const v3Effects = damageParts.map(dp => {
      const m = String(dp.dice || '').match(/^(\d+)d(\d+)$/i);
      if (m) {
        return {
          type: 'roll',
          kind: 'Damage',
          count: parseInt(m[1], 10) || 1,
          die: `d${parseInt(m[2], 10) || 6}`,
          flat: Number(dp.bonus) || 0,
          dmgType: dp.type || 'Untyped',
          scaling: 'flat'
        };
      }
      return {
        type: 'roll',
        kind: 'Damage',
        formula: dp.dice + (dp.bonus ? (dp.bonus > 0 ? `+${dp.bonus}` : `${dp.bonus}`) : ''),
        dmgType: dp.type || 'Untyped',
        scaling: 'flat'
      };
    });

    const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'special_ability';
    return this.ensureV2({
      schemaVersion: 3,
      blueprint: 'feat',
      id: `ability_${slug}`,
      name: cleanName,
      type: effectiveCat === 'Homebrew' ? 'Homebrew' : (effectiveCat === 'Racial Trait' ? 'Racial Trait' : 'Special Ability'),
      category: effectiveCat,
      slot: 'None',
      prereq: '-',
      source: effectiveCat === 'Homebrew' ? 'Homebrew / Campaign Grant' : `${(typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRulesetDisplayName === 'function') ? RuleEngine.getRulesetDisplayName() : 'D&D 3.5e'} Special Ability`,
      benefit: benefitSummary,
      description: benefitSummary,
      text: benefitSummary,
      action: parsedActionLabel,
      actionType: parsedActionType,
      duration: 'Instantaneous',
      range: range || undefined,
      save: saveType || undefined,
      dcFormula: dcFormula || undefined,
      recharge: recharge || undefined,
      rechargeDice: rechargeDice || undefined,
      weight: 0,
      cost: 0,
      role: 'Offense / Special Ability',
      effects: v3Effects,
      powers: [],
      choices: [],
      modes: [],
      ruleFlags: {
        isStructuredAbility: true
      },
      tacticalBadges: tacticalBadges
    });
  },

  // Save new or updated entry (Pure Canonical V3)
  saveEntry(entryData, editIndex = -1) {
    if (!entryData || !entryData.name || !entryData.name.trim()) {
      notify('⚠️ Please enter a valid Rule / Item Name.', 'error');
      return false;
    }

    if (entryData.name) entryData.name = this.capitalizeTitle(this.cleanArrow(entryData.name));
    if (entryData.type) entryData.type = this.capitalizeIdentifier(entryData.type);
    if (entryData.slot) entryData.slot = this.capitalizeIdentifier(entryData.slot);
    if (entryData.role) entryData.role = this.capitalizeIdentifier(entryData.role);
    if (entryData.actionType) entryData.actionType = String(entryData.actionType).toLowerCase();
    if (entryData.discipline) entryData.discipline = this.capitalizeIdentifier(entryData.discipline);
    if (entryData.school) entryData.school = this.capitalizeIdentifier(entryData.school);

    let v2Entry = this.ensureV2(entryData);

    // Check if user linked this entry as an embedded mode onto a parent item in masterDb
    const linkedParentName = (entryData._linkedParentName && entryData._linkedParentName !== '-')
      ? this.cleanArrow(entryData._linkedParentName).toLowerCase().trim()
      : '';

    if (linkedParentName && editIndex < 0) {
      const parentIdx = masterDb.findIndex(m => this.cleanArrow(m.name || '').toLowerCase().trim() === linkedParentName);
      if (parentIdx >= 0) {
        const parentObj = this.ensureV2(masterDb[parentIdx]);
        if (!Array.isArray(parentObj.modes)) parentObj.modes = [];
        const modeMech = this._cloneV3Mechanics(v2Entry);
        const modeObj = {
          id: `mode_${v2Entry.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`,
          name: entryData._modeButtonLabel || v2Entry.name,
          label: entryData._modeButtonLabel || v2Entry.name,
          actionType: v2Entry.actionType || 'standard',
          benefit: v2Entry.benefit || v2Entry.description || '',
          effects: modeMech.effects
        };
        if (modeMech.powers.length) modeObj.powers = modeMech.powers;
        const existingModeIdx = parentObj.modes.findIndex(m => m.id === modeObj.id || (m.name || '').toLowerCase() === modeObj.name.toLowerCase());
        if (existingModeIdx >= 0) parentObj.modes[existingModeIdx] = modeObj;
        else parentObj.modes.push(modeObj);
        masterDb[parentIdx] = parentObj;
        this.syncMasterDbEditToCharacter(parentObj.name, parentObj);
        if (typeof saveStateToStorage === 'function') saveStateToStorage(true);
        this.renderTable();
        if (typeof renderAll === 'function') renderAll();
        return true;
      }
    }

    delete v2Entry._linkedParentName;
    delete v2Entry._modeButtonLabel;

    let oldName = null;
    if (editIndex >= 0 && editIndex < masterDb.length) {
      const oldEntry = this.ensureV2(masterDb[editIndex]);
      oldName = oldEntry.name;
      if (!v2Entry.id || v2Entry.id.startsWith('custom_')) {
        v2Entry.id = oldEntry.id || v2Entry.id;
      }
      if ((!v2Entry.modes || v2Entry.modes.length === 0) && Array.isArray(oldEntry.modes) && oldEntry.modes.length > 0) {
        v2Entry.modes = oldEntry.modes;
      }
      masterDb[editIndex] = v2Entry;
    } else {
      masterDb.unshift(v2Entry);
    }

    let syncCount = this.syncMasterDbEditToCharacter(oldName || v2Entry.name, v2Entry);

    if (typeof saveStateToStorage === 'function') {
      saveStateToStorage(true);
    }
    this.renderTable();
    if (typeof renderAll === 'function') {
      renderAll();
    }

    if (oldName && syncCount > 0) {
      notify(`✅ "${v2Entry.name}" updated in Master DB and synced across ${syncCount} character record(s)!`, 'success');
    }

    return true;
  },

  // Synchronize Master DB edits into character inventory and equipped items (Pure Canonical V3)
  syncMasterDbEditToCharacter(oldName, updatedEntry) {
    if (!oldName || !updatedEntry || typeof character === 'undefined' || !character) return 0;
    const v3 = this.ensureV2(updatedEntry);
    const applyV3Fields = (target) => {
      const mech = this._cloneV3Mechanics(v3);
      target.schemaVersion = 3;
      if (v3.blueprint) target.blueprint = v3.blueprint;
      target.effects = mech.effects;
      target.powers = mech.powers;
      target.choices = mech.choices;
      target.modes = mech.modes;
      target.ruleFlags = mech.ruleFlags;
      delete target.modifiers;
      delete target.damageParts;
    };
    let changesCount = 0;
    const cleanOld = oldName.toLowerCase().trim();
    const cleanNew = (v3.name || '').toLowerCase().trim();

    // 1. Sync character.gearPool
    if (Array.isArray(character.gearPool)) {
      character.gearPool.forEach(item => {
        const itemClean = (item.name || '').toLowerCase().trim();
        const masterDbRef = (item.masterDbName || '').toLowerCase().trim();
        if (item.id === v3.id || itemClean === cleanOld || masterDbRef === cleanOld || itemClean === cleanNew) {
          applyV3Fields(item);
          item.id = v3.id || item.id;
          item.baseItemId = v3.baseItemId || item.baseItemId || null;
          item.name = v3.name;
          item.masterDbName = v3.name;
          if (typeof mapEntryToGearCategory === 'function') {
            item.category = mapEntryToGearCategory(v3);
          } else if (v3.type) {
            item.category = v3.type;
          }
          if (v3.slot && v3.slot !== 'None' && v3.slot !== '-') {
            item.slot = v3.slot;
          }
          item.tags = Array.isArray(v3.tags) ? [...v3.tags] : [];
          item.weight = Number(v3.weight) || 0;
          item.cost = Number(v3.cost) || 0;
          item.desc = v3.benefit || v3.description || '';
          item.tacticalBadges = Array.isArray(v3.tacticalBadges) ? [...v3.tacticalBadges] : [];
          if (v3.weapon) item.weapon = JSON.parse(JSON.stringify(v3.weapon));
          if (v3.armor) item.armor = JSON.parse(JSON.stringify(v3.armor));
          if (v3.weaponStats) item.weaponStats = JSON.parse(JSON.stringify(v3.weaponStats));
          if (v3.armorStats) item.armorStats = JSON.parse(JSON.stringify(v3.armorStats));
          changesCount++;
        }
      });
    }

    // 2. Sync character.bodySlots (Equipped 14 body slots)
    if (character.bodySlots && typeof character.bodySlots === 'object') {
      Object.keys(character.bodySlots).forEach(slotKey => {
        const slotObj = character.bodySlots[slotKey];
        if (slotObj && slotObj.name) {
          const slotClean = slotObj.name.toLowerCase().trim();
          if (slotObj.id === v3.id || slotClean === cleanOld || slotClean === cleanNew) {
            applyV3Fields(slotObj);
            slotObj.id = v3.id || slotObj.id;
            slotObj.baseItemId = v3.baseItemId || slotObj.baseItemId || null;
            slotObj.name = v3.name;
            slotObj.masterDbName = v3.name;
            slotObj.weight = Number(v3.weight) || 0;
            slotObj.cost = Number(v3.cost) || 0;
            slotObj.desc = v3.benefit || v3.description || '';
            slotObj.actionType = v3.actionType || slotObj.actionType;
            slotObj.tacticalBadges = Array.isArray(v3.tacticalBadges) ? [...v3.tacticalBadges] : [];
            if (v3.armor) slotObj.armor = JSON.parse(JSON.stringify(v3.armor));
            if (v3.armorStats) slotObj.armorStats = JSON.parse(JSON.stringify(v3.armorStats));
            changesCount++;
          }
        }
      });
    }

    // 3. Sync character.weapons
    if (Array.isArray(character.weapons)) {
      character.weapons.forEach(w => {
        const wepClean = (w.name || '').toLowerCase().trim();
        if (w.id === v3.id || wepClean === cleanOld || wepClean === cleanNew) {
          applyV3Fields(w);
          w.id = v3.id || w.id;
          w.baseItemId = v3.baseItemId || w.baseItemId || null;
          w.name = v3.name;
          if (v3.slot) w.slot = v3.slot;
          if (v3.tags) w.tags = Array.isArray(v3.tags) ? [...v3.tags] : [];
          w.enhancementBonus = Number(v3.enhancementBonus) || w.enhancementBonus || 0;
          if (v3.weapon) w.weapon = JSON.parse(JSON.stringify(v3.weapon));
          w.weaponStats = v3.weaponStats ? JSON.parse(JSON.stringify(v3.weaponStats)) : w.weaponStats;
          w.tacticalBadges = Array.isArray(v3.tacticalBadges) ? [...v3.tacticalBadges] : [];
          changesCount++;
        }
      });
      if (character.activeWeapon && (character.activeWeapon.toLowerCase().trim() === cleanOld || character.activeWeapon.toLowerCase().trim() === cleanNew)) {
        character.activeWeapon = v3.name;
      }
    }

    // 4. Sync character.consumables
    if (Array.isArray(character.consumables)) {
      character.consumables.forEach(c => {
        const cClean = (c.name || '').toLowerCase().trim();
        if (cClean === cleanOld || cClean === cleanNew) {
          c.name = v3.name;
          c.effect = v3.benefit || v3.description || c.effect;
          changesCount++;
        }
      });
    }

    // 5. Sync character.feats & character.specialAbilities
    const stripTag = (str) => String(str || '').replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/, '').trim().toLowerCase();
    if (Array.isArray(character.feats)) {
      character.feats = character.feats.map(f => {
        if (typeof f === 'string') {
          if (stripTag(f) === cleanOld || stripTag(f) === cleanNew) {
            changesCount++;
            return v3.name;
          }
          return f;
        } else if (f && f.name) {
          const fClean = stripTag(f.name);
          if (f.id === v3.id || fClean === cleanOld || fClean === cleanNew) {
            applyV3Fields(f);
            f.id = v3.id || f.id;
            f.name = v3.name;
            f.benefit = v3.benefit || f.benefit;
            if (v3.action) f.action = v3.action;
            if (v3.actionType) f.actionType = v3.actionType;
            if (v3.save) f.save = v3.save;
            if (v3.dcFormula) f.dcFormula = v3.dcFormula;
            if (v3.range) f.range = v3.range;
            if (v3.recharge) f.recharge = v3.recharge;
            if (v3.rechargeDice) f.rechargeDice = v3.rechargeDice;
            changesCount++;
          }
          return f;
        }
        return f;
      });
    }
    if (Array.isArray(character.specialAbilities)) {
      character.specialAbilities = character.specialAbilities.map(a => {
        if (typeof a === 'string') {
          if (stripTag(a) === cleanOld || stripTag(a) === cleanNew) {
            changesCount++;
            const mech = this._cloneV3Mechanics(v3);
            return {
              schemaVersion: 3,
              blueprint: v3.blueprint || 'feat',
              id: v3.id,
              name: v3.name,
              type: v3.type || 'Special Ability',
              benefit: v3.benefit || v3.description || '',
              action: v3.action || 'Standard Action',
              actionType: v3.actionType || 'standard',
              effects: mech.effects,
              powers: mech.powers,
              choices: mech.choices,
              modes: mech.modes,
              ruleFlags: mech.ruleFlags,
              save: v3.save || '',
              dcFormula: v3.dcFormula || '',
              range: v3.range || '',
              recharge: v3.recharge || '',
              rechargeDice: v3.rechargeDice || ''
            };
          }
          return a;
        } else if (a && a.name) {
          const aClean = stripTag(a.name);
          if (a.id === v3.id || aClean === cleanOld || aClean === cleanNew) {
            applyV3Fields(a);
            a.id = v3.id || a.id;
            a.name = v3.name;
            a.benefit = v3.benefit || a.benefit;
            if (v3.action) a.action = v3.action;
            if (v3.actionType) a.actionType = v3.actionType;
            if (v3.save) a.save = v3.save;
            if (v3.dcFormula) a.dcFormula = v3.dcFormula;
            if (v3.range) a.range = v3.range;
            if (v3.recharge) a.recharge = v3.recharge;
            if (v3.rechargeDice) a.rechargeDice = v3.rechargeDice;
            changesCount++;
          }
          return a;
        }
        return a;
      });
    }

    // 6. Sync character.spellcasting.knownSpells
    if (character.spellcasting && Array.isArray(character.spellcasting.knownSpells)) {
      character.spellcasting.knownSpells.forEach(s => {
        if (s.id === v3.id || (s.name || '').toLowerCase().trim() === cleanOld || (s.name || '').toLowerCase().trim() === cleanNew) {
          applyV3Fields(s);
          s.id = v3.id || s.id;
          s.name = v3.name;
          s.benefit = v3.benefit || s.benefit;
          if (v3.school) s.school = v3.school;
          changesCount++;
        }
      });
    }

    // 7. Sync character.tomeOfBattle
    if (character.tomeOfBattle) {
      if (Array.isArray(character.tomeOfBattle.readiedManeuvers)) {
        character.tomeOfBattle.readiedManeuvers.forEach(m => {
          if ((m.name || '').toLowerCase().trim() === cleanOld || (m.name || '').toLowerCase().trim() === cleanNew) {
            applyV3Fields(m);
            m.name = v3.name;
            m.notes = v3.benefit || m.notes;
            changesCount++;
          }
        });
      }
      if (Array.isArray(character.tomeOfBattle.stancesKnown)) {
        character.tomeOfBattle.stancesKnown.forEach(st => {
          if ((st.name || '').toLowerCase().trim() === cleanOld || (st.name || '').toLowerCase().trim() === cleanNew) {
            applyV3Fields(st);
            st.name = v3.name;
            st.benefit = v3.benefit || st.benefit;
            changesCount++;
          }
        });
      }
      if (character.activeStance && (character.activeStance.toLowerCase().trim() === cleanOld || character.activeStance.toLowerCase().trim() === cleanNew)) {
        character.activeStance = v3.name;
      }
    }

    return changesCount;
  },

  getCanonicalSkillsForRuleset(ch = null) {
    const activeChar = ch || (typeof character !== 'undefined' ? character : null);
    const rs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
      ? RuleEngine.getActiveRuleset(activeChar, { allowNull: true })
      : null;
    if (rs && Array.isArray(rs.skills) && rs.skills.length > 0) {
      return ['All Skills'].concat(rs.skills.map(s => s[0]).filter(Boolean));
    }
    return this.DND35_CANONICAL_SKILLS.slice();
  },

  DND35_CANONICAL_SKILLS: [
    "All Skills", "Appraise", "Autohypnosis", "Balance", "Bluff", "Climb", "Concentration",
    "Craft (Alchemy)", "Craft (Armorsmithing)", "Craft (Bowmaking)", "Craft (Weaponsmithing)", "Craft (Trapmaking)",
    "Decipher Script", "Diplomacy", "Disable Device", "Disguise", "Escape Artist", "Forgery",
    "Gather Information", "Handle Animal", "Heal", "Hide", "Intimidate", "Jump",
    "Knowledge (Arcana)", "Knowledge (Architecture and Engineering)", "Knowledge (Dungeoneering)",
    "Knowledge (Geography)", "Knowledge (History)", "Knowledge (Local)", "Knowledge (Nature)",
    "Knowledge (Nobility and Royalty)", "Knowledge (Religion)", "Knowledge (The Planes)",
    "Listen", "Move Silently", "Open Lock", "Perform (Act)", "Perform (Comedy)", "Perform (Dance)",
    "Perform (Keyboard)", "Perform (Oratory)", "Perform (Percussion)", "Perform (String Instruments)",
    "Perform (Sing)", "Perform (Wind Instruments)", "Profession", "Psicraft", "Ride", "Search",
    "Sense Motive", "Sleight of Hand", "Speak Language", "Spellcraft", "Spot", "Survival",
    "Swim", "Tumble", "Use Magic Device", "Use Psionic Device", "Use Rope"
  ],

  evaluateEntryEligibilityForCharacter(item, ch = null) {
    const activeChar = ch || (typeof character !== 'undefined' ? character : null);
    if (!item || typeof item !== 'object') return { status: 'ELIGIBLE', isSynergy: false, met: true };
    const hasV25Req = Boolean(item.requires && typeof item.requires === 'object' && Object.keys(item.requires).length > 0);
    const catStr = String(item.type || item.category || item.sourceCategory || '').toLowerCase().trim();
    const isSynergy = Boolean(
      item.autoUnlock === true
      || item.isSynergy === true
      || item.isSynergyGrant === true
      || catStr === 'synergy'
    );
    let met = true;
    if (hasV25Req && typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluatePredicate === 'function') {
      const ctx = typeof RuleEngine.getFormulaContext === 'function' ? RuleEngine.getFormulaContext(activeChar || {}) : {};
      const ownedIds = typeof RuleEngine.buildCharacterOwnedIdsSet === 'function'
        ? RuleEngine.buildCharacterOwnedIdsSet(activeChar || {})
        : undefined;
      met = RuleEngine.evaluatePredicate(item.requires, activeChar || {}, Object.assign({}, ctx, { ownedIds }));
    } else if (item.prereq && item.prereq !== '-' && typeof checkFeatPrerequisites === 'function' && activeChar) {
      const pEval = checkFeatPrerequisites(item, 0, Math.max(0, (Number(activeChar.level) || 1) - 1));
      met = Boolean(pEval && pEval.allMet);
    }
    if (!met) return { status: 'PREREQ_MISSING', isSynergy, met: false };
    if (isSynergy && hasV25Req) return { status: 'SYNERGY_READY', isSynergy: true, met: true };
    return { status: 'ELIGIBLE', isSynergy, met: true };
  },

  // Weapon stats: legacy entries keep them in `weaponStats`; Canonical V2 SRD records keep them in
  // top-level fields (category, critRange, critMult, rangeIncrement, isLight, finessable). Read both,
  // so an equipped SRD exotic weapon is not silently recorded as Martial with a 20/x2 critical.
  resolveWeaponStats(item) {
    const w = (item && item.weaponStats) || {};
    const rf = (item && item.ruleFlags) || {};
    const v2Cat = item && ['Simple', 'Martial', 'Exotic'].includes(item.category) ? item.category : null;
    return Object.assign({}, w, {
      category: w.category || v2Cat || 'Martial',
      critMin: Number(w.critMin) || Number(item && item.critRange) || 20,
      critMult: Number(w.critMult) || Number(item && item.critMult) || 2,
      rangeIncrement: Number(w.rangeIncrement) || Number(item && item.rangeIncrement) || 0,
      finessable: w.finessable !== undefined ? Boolean(w.finessable) : Boolean(item && (item.finessable || rf.finessable)),
      isLight: w.isLight !== undefined ? Boolean(w.isLight) : Boolean(item && (item.isLight || rf.isLight))
    });
  },

  // Tier-2 SRD snapshot metadata (entries copied into customDb from lazy compendium chunks)
  getSnapshotMeta(entry) {
    const s = entry && entry._snapshot;
    return s && s.origin === 'srd-snapshot' ? s : null;
  },

  // Campaign DB copies (campaign_db.js): entries the character gets from its campaign's rule packs
  getCampaignPackBadgeHtml(entry) {
    const t = entry && entry._campaignPack;
    if (!t || typeof t !== 'object' || !t.packId) return '';
    const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    if (t.status === 'removed') {
      return `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-950/90 text-amber-300 border border-amber-600/60" title="The DM removed this entry from rule pack ${esc(t.packId)}; it is kept because this character uses it">⚠️ Removed by DM</span>`;
    }
    if (t.status === 'detached') {
      return `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-600/60" title="This character is no longer in the campaign; the copy is kept and no longer updated">📴 Campaign DB (Detached)</span>`;
    }
    return `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-950/80 text-indigo-300 border border-indigo-700/50" title="From the campaign's rule pack ${esc(t.packId)} v${esc(t.version)}; follows the DM's updates">🏰 Campaign DB</span>`;
  },

  async applySnapshotUpdate(id) {
    if (!id || typeof SrdCompendium === 'undefined' || typeof SrdCompendium.applySnapshotUpdate !== 'function') return;
    const db = (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) ? masterDb : null;
    const entry = db ? db.find(e => e && e.id === id) : null;
    if (!entry) return;
    if (!(await DnDUI.confirm(`Replace "${entry.name}" with the current SRD version? Your edits to this copy will be discarded.`, { tone: 'danger' }))) return;
    if (masterDb !== db) return;
    if (SrdCompendium.applySnapshotUpdate(db, id)) {
      if (typeof CharStore !== 'undefined' && typeof CharStore.recompute === 'function') CharStore.recompute();
      if (typeof saveStateToStorage === 'function') saveStateToStorage();
      this.renderTable();
    }
  },

  renderTable() {},

  // Initialize RuleMaster
  init() {
    this.updateApiKeyUi();
  },

  // ====================================================
  // GEMINI AI RULE IMPORTER (DYNAMIC MODEL AUTO-DISCOVERY)
  // ====================================================
  _cachedModels: null,

  // Backward-compatible ES5 getters delegating to rulesets/<id>.js ruleMaster contracts
  get DND35_RAW_GUARDRAIL() {
    const rs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRuleset === 'function') ? RuleEngine.getRuleset(this._getDefaultRulesetId()) : null;
    return (rs && rs.ruleMaster && rs.ruleMaster.rawGuardrail) || '';
  },

  get V3_MECHANICS_CONTRACT() {
    const rs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRuleset === 'function') ? RuleEngine.getRuleset(this._getDefaultRulesetId()) : null;
    return (rs && rs.ruleMaster && rs.ruleMaster.v3MechanicsContract) || '';
  },

  get PF1_RAW_GUARDRAIL() {
    const rs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRuleset === 'function') ? RuleEngine.getRuleset('pf1') : null;
    return (rs && rs.ruleMaster && rs.ruleMaster.rawGuardrail) || '';
  },

  get PF1_V3_MECHANICS_CONTRACT() {
    const rs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRuleset === 'function') ? RuleEngine.getRuleset('pf1') : null;
    return (rs && rs.ruleMaster && rs.ruleMaster.v3MechanicsContract) || '';
  },

  UNIVERSAL_CHASSIS_GUIDES: {
    spell: 'CHASSIS (Spell): Include "spell":{"system":"spell","school","components":[],"classLevels":[{"class":"...","level":1}]}, "delivery":{"action","range","target","attack","save":{"type","effect"},"spellResistance"}, "lifecycle":{"usage":{"mode":"spellSlot","slotLevel":1},"duration","durationText"}. Guard CL scaling with max(0,@cl - N). Timed retaliation/recurring spells (Fire Shield, Call Lightning) put repeatable damage in powers[] (kind:"inline", action:"Free"|"Standard", usage:{"mode":"atwill"}) rather than top-level effects[]; cast-time extra-slot sacrifice uses top-level effects[] {"type":"resource","name":"Sacrifice Spell Slot","varKey":"sacrificed_slot","resMode":"dial","maxMode":"spellLvl","dialCost":"spellSlot","reset":"atWill"} referenced via @sacrificed_slot.',
    class: 'CHASSIS (Class): Include "progression":{"mode":"base"|"prestige","maxLevel":10,"hitDie":8,"bab":"good"|"average"|"poor","saves":{"fort","ref","will"},"skillPointsPerLevel":2,"classSkills":[],"levels":[{"level":1,"features":[{"name":"...","featureType":"Ex"|"Su"|"Sp","effects":[]}]}]}. Keep top-level effects:[] unless unconditional passive.',
    domain: 'CHASSIS (Domain): Include "grants":{"grantedPower":{"name","text","usage":{"mode":"passive"|"perDay"}},"spellLadder":[{"level":1,"spell":"..."},...,{"level":9,"spell":"..."}]} with exact spells 1-9.',
    wondrous: 'CHASSIS (Magic Item): Include "slot","priceGp","weightLb","casterLevel","item":{"subtype":"wondrous"|"ring"|"rod"|"staff"|"consumable","slot","price","casterLevel","consumable":false}. Continuous/passive bonuses and weapon damage riders (roll with "combatScope") belong in top-level "effects[]" (NEVER wrap passive effects in "powers[]"); ONLY explicitly activated, command-word, or charged uses belong in "powers[]".',
    weapon: 'CHASSIS (Weapon): Include composite recipe fields "baseItemId","material","enhancementBonus","enhancements":[] when built from a catalog base weapon (put ONLY non-catalog/homebrew extras in "effects[]"/"powers[]", never duplicate weapon enhancement bonus in "effects[]"), plus "priceGp","weightLb","weapon":{"category","handedness","damageDice","critMin","critMult","dmgType","rangeIncrement"},"item":{"subtype":"Weapon","slot":"Weapon","price","consumable":false}. Use "weapon.damageDieStep" for official size-step progressions of the active ruleset; when a custom/homebrew weapon explicitly specifies a non-RAW target base die, set "weapon.damageDice" directly instead of "weapon.damageDieStep".',
    armor: 'CHASSIS (Armor/Shield): Include composite recipe fields "baseItemId","material","enhancementBonus","enhancements":[] when built from a catalog base armor/shield (put ONLY non-catalog/homebrew extras in "effects[]"/"powers[]", never duplicate armor enhancement bonus in "effects[]", and use "Fortification %" instead of partial "Immunity"), plus "priceGp","weightLb","armor":{"category","acBonus","maxDex","acp","asf","speed30","speed20"},"item":{"subtype":"Armor","slot":"Body"|"Shield","price","consumable":false}.',
    item_mod: 'CHASSIS (Item Modifier): Include "itemModifier":{"kind","appliesTo","costMode","enhancementIncrease"|"bonusEquivalent"|"flatGp","prerequisite"}.',
    race: 'CHASSIS (Race/Template): Include non-empty "text" summary, "size","baseSpeed", and "race":{"kind":"race"|"template","size","speed","favoredClass"} plus racial ability/skill/AC stat effects.',
    monster: 'CHASSIS (Monster): Include "monster":{"size","creatureType","subtypes":[],"cr","hitDice","hdCount","hdDie","hdBonus","hp","init","speeds":{},"ac":{},"bab","saves":{"fort","ref","will"},"abilities":{"str","dex","con","int","wis","cha"},"attacks":[],"specialAbilities":[]}.',
    deity: 'CHASSIS (Deity): Include "alignment","domains":[],"favoredWeapon","portfolio","symbol".',
    feat: 'CHASSIS (Feat/Ability): Include "prereq","text","effects[]". Put triggered/daily abilities in "powers[]" and toggleable sheet modes in "modes[]".',
    buff: 'CHASSIS (Buff/Condition): Include "text","effects[]" with proper "btype" and "recipient":"self"|"allies"|"target".'
  },

  get BLUEPRINT_CHASSIS_GUIDES() {
    const rs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRuleset === 'function') ? RuleEngine.getRuleset(this._getDefaultRulesetId()) : null;
    return Object.assign({}, this.UNIVERSAL_CHASSIS_GUIDES, (rs && rs.ruleMaster && rs.ruleMaster.chassisGuides) || {});
  },

  _getDefaultRulesetId() {
    if (typeof RulesetRegistry !== 'undefined' && RulesetRegistry.DEFAULT_RULESET) {
      return String(RulesetRegistry.DEFAULT_RULESET).toLowerCase();
    }
    return 'dnd35';
  },

  // Constant systemInstruction prefix (auto-cached by Gemini 2.5+ Implicit Context Caching)
  _resolveRulesetId(explicitRsId = null) {
    if (explicitRsId && typeof explicitRsId === 'string') {
      const k = explicitRsId.trim().toLowerCase();
      if (k) return k;
    }
    try {
      const activeChar = (typeof window !== 'undefined' && window.character) || null;
      if (activeChar) {
        const rawCharRs = (activeChar.ruleset !== undefined && activeChar.ruleset !== null && String(activeChar.ruleset).trim() !== '')
          ? activeChar.ruleset
          : activeChar.rulesetId;
        if (rawCharRs !== undefined && rawCharRs !== null && String(rawCharRs).trim() !== '') {
          const normCharRs = (typeof RulesetRegistry !== 'undefined' && typeof RulesetRegistry.normalizeRuleset === 'function')
            ? RulesetRegistry.normalizeRuleset(rawCharRs, { allowLegacyDefault: false })
            : null;
          return normCharRs || String(rawCharRs).trim().toLowerCase();
        }
        if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function') {
          const rs = RuleEngine.getActiveRuleset(activeChar, { allowNull: true });
          if (rs && rs.id) return String(rs.id).toLowerCase();
        }
      }
      if (typeof window !== 'undefined') {
        const sbRs = window.ForgeSandbox && window.ForgeSandbox.state && window.ForgeSandbox.state.entry && window.ForgeSandbox.state.entry.ruleset;
        if (sbRs !== undefined && sbRs !== null && String(sbRs).trim() !== '') {
          const normSb = (typeof RulesetRegistry !== 'undefined' && typeof RulesetRegistry.normalizeRuleset === 'function')
            ? RulesetRegistry.normalizeRuleset(sbRs, { allowLegacyDefault: false })
            : null;
          return normSb || String(sbRs).trim().toLowerCase();
        }
        if (window.location && window.location.search && typeof URLSearchParams === 'function') {
          const urlRs = new URLSearchParams(window.location.search).get('ruleset');
          if (urlRs && String(urlRs).trim() !== '') {
            const normUrl = (typeof RulesetRegistry !== 'undefined' && typeof RulesetRegistry.normalizeRuleset === 'function')
              ? RulesetRegistry.normalizeRuleset(urlRs, { allowLegacyDefault: false })
              : null;
            return normUrl || String(urlRs).trim().toLowerCase();
          }
        }
      }
      if (typeof SrdCompendium !== 'undefined' && typeof SrdCompendium.getActiveRuleset === 'function') {
        const rsId = SrdCompendium.getActiveRuleset();
        if (rsId) return String(rsId).toLowerCase();
      }
    } catch (_) {
      // Fallback to default ruleset when outside sheet context
    }
    return this._getDefaultRulesetId();
  },

  _getRuleMasterProfile(explicitRsId = null, opts = {}) {
    const rsId = this._resolveRulesetId(explicitRsId);
    const rs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRuleset === 'function')
      ? RuleEngine.getRuleset(rsId)
      : null;
    if (rs && rs.ruleMaster) return rs.ruleMaster;
    if (opts && opts.allowFallback) {
      return null;
    }
    const err = new Error(`UNSUPPORTED_RULESET: RuleMaster contract missing for ruleset "${rsId}".`);
    err.code = 'UNSUPPORTED_RULESET';
    err.rulesetId = rsId;
    throw err;
  },

  _getAssistantMeta(explicitRsId = null, opts = {}) {
    const rsId = this._resolveRulesetId(explicitRsId);
    const rs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRuleset === 'function')
      ? RuleEngine.getRuleset(rsId)
      : null;
    const rm = (rs && rs.ruleMaster) || (opts && opts.allowFallback ? this._getRuleMasterProfile(rsId, { allowFallback: true }) : null);
    const asst = (rs && rs.assistant) || null;
    return {
      rsId,
      rm,
      displayName: (rm && rm.edition) || (asst && asst.displayName) || rsId.toUpperCase(),
      books: (asst && Array.isArray(asst.bookAbbrevs) && asst.bookAbbrevs.length)
        ? asst.bookAbbrevs
        : ((rm && Array.isArray(rm.sourceCatalog)) ? rm.sourceCatalog.map(b => b.code) : []),
      appTitle: (rm && rm.appTitle) || `Joyful-Fermi ${rsId.toUpperCase()}`
    };
  },

  getV3SystemInstruction(explicitRsId = null) {
    const rsId = this._resolveRulesetId(explicitRsId);
    const rm = this._getRuleMasterProfile(rsId);
    if (!this._cachedV3SystemInstructionByRs) this._cachedV3SystemInstructionByRs = Object.create(null);
    if (!this._cachedV3SystemInstructionByRs[rsId]) {
      const guides = Object.assign({}, this.UNIVERSAL_CHASSIS_GUIDES || {}, rm.chassisGuides || {});
      const order = ['spell', 'wondrous', 'weapon', 'armor', 'item_mod', 'feat', 'buff', 'class', 'domain', 'race', 'monster', 'deity'];
      const chassisBlock = [
        'ALL 12 BLUEPRINT CHASSIS CONTRACTS (include the matching chassis object for the entry blueprint):',
        ...order.map(k => guides[k] ? `- ${guides[k]}` : '').filter(Boolean)
      ].join('\n');
      this._cachedV3SystemInstructionByRs[rsId] = `You are the ${rm.edition} Rule Master & Pure Canonical V3 Architect.\n\n${rm.rawGuardrail}\n\n${rm.v3MechanicsContract}\n\n${chassisBlock}`;
    }
    return this._cachedV3SystemInstructionByRs[rsId];
  },

  _normalizeSchemaBlueprintKey(blueprint) {
    const b = String(blueprint || '').trim().toLowerCase();
    if (!b) return '';
    if (['spell', 'power', 'maneuver', 'stance', 'soulmeld', 'mystery', 'utterance', 'vestige', 'psionic'].includes(b)) return 'spell';
    if (['item', 'wondrous', 'wondrous_item', 'magic_item', 'magic item', 'wondrous item', 'equipment', 'gear', 'ring', 'rod', 'staff', 'consumable'].includes(b)) return 'wondrous';
    if (b === 'shield') return 'armor';
    if (['item_mod', 'itemmodifier', 'item_modifier', 'enhancement'].includes(b)) return 'item_mod';
    if (['classability', 'class_ability', 'feat', 'flaw', 'trait'].includes(b)) return 'feat';
    if (b === 'prestige') return 'class';
    if (b === 'template') return 'race';
    return ['class', 'domain', 'weapon', 'armor', 'race', 'monster', 'deity', 'buff'].includes(b) ? b : 'feat';
  },

  // Compact blueprint-scoped system instruction to avoid TPM/OTPM bottlenecks on external free-tier models
  getSystemInstructionForBlueprint(blueprint, explicitRsId = null) {
    const rsId = this._resolveRulesetId(explicitRsId);
    const bpKey = this._normalizeSchemaBlueprintKey(blueprint);
    if (!bpKey) return this.getV3SystemInstruction(rsId);
    const rm = this._getRuleMasterProfile(rsId);
    if (!this._microSysCacheByRs) this._microSysCacheByRs = Object.create(null);
    if (!this._microSysCacheByRs[rsId]) this._microSysCacheByRs[rsId] = Object.create(null);
    if (this._microSysCacheByRs[rsId][bpKey]) return this._microSysCacheByRs[rsId][bpKey];

    const chassisGuide = Object.assign({}, this.UNIVERSAL_CHASSIS_GUIDES, rm.chassisGuides || {});

    const headerLine = `You are a ${rm.edition} Rule Master & Pure Canonical V3 Architect.`;
    const rawLine = rm.rawLine;
    const btypes = rm.bonusTypesList;
    const effectKinds = rm.effectKindsList || '"ruleSwitch"|"rule"';
    const prompt = [
      headerLine,
      rawLine,
      'BANNED LEGACY KEYS: NEVER emit "modifiers", "damageParts", "defenses", or "resources".',
      `Return ONLY valid JSON matching {"entries":[...]} with schemaVersion:3${rm.includeRulesetField ? `, ruleset:"${rsId}"` : ''}, id, blueprint, name, type, source, text, effects[].`,
      'V3 EFFECTS:',
      `- stat: {"type":"stat","targets":[...],"mode":"flat"|"perCL"|"formula"|"replaceStat","value":2,"formula":"...","btype":${btypes},"recipient":"self"|"allies"|"target"} (for mode:"perCL" or scaling:"perCL", include "max" ONLY when the rule explicitly states a maximum cap; omit "max" when uncapped)`,
      '- roll: {"type":"roll","kind":"Damage"|"Healing"|"Temp HP"|"Fast Healing","count":2,"die":"d6"|"flat","flat":0,"dmgType":"...","scaling":"flat"|"perCL","combatScope":"melee"|"ranged"|"both"} (use "combatScope" when a feat/item adds bonus damage to melee/ranged/all weapon attacks)',
      '- defense: {"type":"defense","mode":"DR"|"Spell Resistance"|"Energy Resistance"|"Immunity"|"Condition Immunity"|"Sense / Movement"|"Concealment %"|"Fortification %","what":"...","value":10} (Fortification % ONLY for crit/sneak negation; Concealment % ONLY for miss chance — NEVER for AoE % reduction or Cover; emit those as effectKind:"rule")',
      `- effect/when: {"type":"effect","effectKind":${effectKinds},"flag":"...","label":"Short Chip Title","text":"...","surface":"auto"|"defense"|"rules"|"hidden"} or {"type":"when","flow":"while","branches":[{"condKind":"state"|"situational","condText":"...","effects":[...]}]} (only closed-vocabulary states use condKind:"state"; all other conditions MUST use condKind:"situational"; emit every non-numeric mechanical clause as effectKind:"rule"; optional surface overrides Defense strip vs Active Rules; preserve user titles verbatim).`,
      chassisGuide[bpKey] || chassisGuide.feat
    ].join('\n');

    this._microSysCacheByRs[rsId][bpKey] = prompt;
    return prompt;
  },

  // Compact Gemini-compatible JSON Schema for Pure Canonical V3 {"entries": [...]} Structured Outputs
  V3_ENTRIES_JSON_SCHEMA: {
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
            category: { type: 'string' },
            source: { type: 'string' },
            prereq: { type: 'string' },
            normal: { type: 'string' },
            special: { type: 'string' },
            benefit: { type: 'string' },
            shortDescription: { type: 'string' },
            text: { type: 'string' },
            description: { type: 'string' },
            spell: {
              type: 'object',
              properties: {
                system: { type: 'string' },
                school: { type: 'string' },
                subschool: { type: 'string' },
                descriptors: { type: 'array', items: { type: 'string' } },
                components: { type: 'array', items: { type: 'string' } },
                discipline: { type: 'string' },
                maneuverType: { type: 'string' },
                level: { type: 'integer' },
                ppCost: { type: 'integer' },
                augmentable: { type: 'boolean' },
                tier: { type: 'string' },
                path: { type: 'string' },
                lexicon: { type: 'string' },
                bindingDc: { type: 'integer' },
                sign: { type: 'string' },
                chakraSlots: { type: 'array', items: { type: 'string' } },
                classLevels: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      class: { type: 'string' },
                      level: { type: 'integer' }
                    },
                    additionalProperties: true
                  }
                }
              },
              additionalProperties: true
            },
            delivery: {
              type: 'object',
              properties: {
                action: { type: 'string' },
                castingTime: { type: 'string' },
                range: { type: 'string' },
                target: { type: 'string' },
                area: { type: 'string' },
                attack: { type: 'string' },
                spellResistance: { type: 'string' },
                save: {
                  type: 'object',
                  properties: {
                    type: { type: 'string' },
                    effect: { type: 'string' }
                  },
                  additionalProperties: true
                }
              },
              additionalProperties: true
            },
            lifecycle: {
              type: 'object',
              properties: {
                duration: { type: 'string' },
                durationText: { type: 'string' },
                dismissible: { type: 'boolean' },
                usage: {
                  type: 'object',
                  properties: {
                    mode: { type: 'string' },
                    slotLevel: { type: 'integer' },
                    uses: { type: 'integer' }
                  },
                  additionalProperties: true
                }
              },
              additionalProperties: true
            },
            progression: {
              type: 'object',
              properties: {
                mode: { type: 'string' },
                maxLevel: { type: 'integer' },
                hitDie: { type: 'string' },
                bab: { type: 'string' },
                goodSaves: { type: 'array', items: { type: 'string' } },
                saves: {
                  type: 'object',
                  properties: {
                    fort: { type: 'string' },
                    ref: { type: 'string' },
                    will: { type: 'string' }
                  },
                  additionalProperties: true
                },
                skillPointsPerLevel: { type: 'integer' },
                classSkills: { type: 'array', items: { type: 'string' } },
                spellcasting: { type: 'object', additionalProperties: true },
                levels: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      level: { type: 'integer' },
                      features: { type: 'array', items: { type: 'object', additionalProperties: true } }
                    },
                    additionalProperties: true
                  }
                }
              },
              additionalProperties: true
            },
            grants: {
              type: 'object',
              properties: {
                favoredWeapon: { type: 'string' },
                domains: { type: 'array', items: { type: 'object', additionalProperties: true } },
                grantedPower: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    text: { type: 'string' },
                    classSkills: { type: 'array', items: { type: 'string' } },
                    grantedFeats: { type: 'array', items: { type: 'string' } },
                    spellLikeAbilities: { type: 'array', items: { type: 'object', additionalProperties: true } },
                    usage: { type: 'object', additionalProperties: true }
                  },
                  additionalProperties: true
                },
                spellLadder: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      level: { type: 'integer' },
                      spell: { type: 'string' },
                      refId: { type: 'string' }
                    },
                    additionalProperties: true
                  }
                }
              },
              additionalProperties: true
            },
            item: {
              type: 'object',
              properties: {
                subtype: { type: 'string' },
                slot: { type: 'string' },
                consumable: { type: 'boolean' },
                price: { type: 'number' },
                weight: { type: 'number' },
                casterLevel: { type: 'integer' },
                aura: { type: 'string' },
                activation: { type: 'string' }
              },
              additionalProperties: true
            },
            weapon: {
              type: 'object',
              properties: {
                category: { type: 'string' },
                handedness: { type: 'string' },
                damageDice: { type: 'string' },
                damage: { type: 'string' },
                dmgType: { type: 'string' },
                damageType: { type: 'string' },
                baseCritRange: { type: 'integer' },
                critMultiplier: { type: 'integer' },
                crit: { type: 'string' },
                enh: { type: 'integer' },
                rangeIncrement: { type: 'number' }
              },
              additionalProperties: true
            },
            armor: {
              type: 'object',
              properties: {
                armorType: { type: 'string' },
                category: { type: 'string' },
                armorBonus: { type: 'integer' },
                acBonus: { type: 'integer' },
                maxDex: { type: 'integer' },
                armorCheckPenalty: { type: 'integer' },
                acp: { type: 'integer' },
                arcaneSpellFailure: { type: 'integer' },
                asf: { type: 'integer' },
                enh: { type: 'integer' },
                speed: { type: 'integer' }
              },
              additionalProperties: true
            },
            itemModifier: {
              type: 'object',
              properties: {
                kind: { type: 'string' },
                appliesTo: { type: 'string' },
                costMode: { type: 'string' },
                enhancementIncrease: { type: 'integer' },
                bonusEquivalent: { type: 'integer' },
                flatGp: { type: 'number' },
                flatCost: { type: 'number' },
                crystalTier: { type: 'string' },
                prerequisite: { type: 'string' }
              },
              additionalProperties: true
            },
            race: {
              type: 'object',
              properties: {
                kind: { type: 'string' },
                size: { type: 'string' },
                creatureType: { type: 'string' },
                speed: { type: 'integer' },
                favoredClass: { type: 'string' },
                levelAdjustment: { type: 'integer' },
                vision: { type: 'string' }
              },
              additionalProperties: true
            },
            monster: {
              type: 'object',
              properties: {
                size: { type: 'string' },
                creatureType: { type: 'string' },
                subtypes: { type: 'array', items: { type: 'string' } },
                alignment: { type: 'string' },
                environment: { type: 'string' },
                cr: { type: 'string' },
                hitDice: { type: 'string' },
                hdCount: { type: 'integer' },
                hdDie: { type: 'integer' },
                hdBonus: { type: 'integer' },
                hp: { type: 'integer' },
                init: { type: 'integer' },
                speeds: { type: 'object', additionalProperties: true },
                ac: { type: 'object', additionalProperties: true },
                bab: { type: 'integer' },
                grapple: { type: 'integer' },
                space: { type: 'string' },
                reach: { type: 'string' },
                abilities: { type: 'object', additionalProperties: true },
                nonabilities: { type: 'array', items: { type: 'string' } },
                saves: { type: 'object', additionalProperties: true },
                attacks: { type: 'array', items: { type: 'object', additionalProperties: true } },
                skills: { type: 'array', items: { type: 'object', additionalProperties: true } },
                feats: { type: 'array', items: { type: 'string' } },
                specialAbilities: { type: 'array', items: { type: 'object', additionalProperties: true } }
              },
              additionalProperties: true
            },
            size: { type: 'string' },
            baseSpeed: { type: 'integer' },
            vision: { type: 'string' },
            favoredClass: { type: 'string' },
            levelAdjustment: { type: 'integer' },
            domains: { type: 'array', items: { type: 'string' } },
            favoredWeapon: { type: 'string' },
            alignment: { type: 'string' },
            rank: { type: 'string' },
            portfolio: { type: 'string' },
            symbol: { type: 'string' },
            requiredAlignment: { type: 'array', items: { type: 'string' } },
            prerequisites: { type: 'array', items: { type: 'object', additionalProperties: true } },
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
  },

  getSchemaForBlueprint(blueprint) {
    const bpKey = this._normalizeSchemaBlueprintKey(blueprint);
    if (!bpKey) return this.V3_ENTRIES_JSON_SCHEMA;
    if (!this._microSchemaCache) this._microSchemaCache = {};
    if (this._microSchemaCache[bpKey]) return this._microSchemaCache[bpKey];

    const fullProps = this.V3_ENTRIES_JSON_SCHEMA?.properties?.entries?.items?.properties || {};
    const baseKeys = ['schemaVersion', 'id', 'blueprint', 'name', 'type', 'category', 'source', 'prereq', 'normal', 'special', 'benefit', 'shortDescription', 'text', 'description', 'effects', 'choices', 'powers', 'modes'];
    const bpExtraKeys = {
      spell: ['spell', 'delivery', 'lifecycle'],
      class: ['progression'],
      domain: ['grants'],
      wondrous: ['slot', 'priceGp', 'weightLb', 'aura', 'casterLevel', 'item'],
      weapon: ['slot', 'priceGp', 'weightLb', 'item', 'weapon'],
      armor: ['slot', 'priceGp', 'weightLb', 'item', 'armor'],
      item_mod: ['itemModifier'],
      race: ['size', 'baseSpeed', 'vision', 'favoredClass', 'levelAdjustment', 'race'],
      monster: ['monster'],
      deity: ['domains', 'favoredWeapon', 'alignment', 'rank', 'portfolio', 'symbol', 'requiredAlignment'],
      feat: ['prerequisites'],
      buff: []
    };
    const allowed = new Set([...baseKeys, ...(bpExtraKeys[bpKey] || [])]);
    const filteredProps = {};
    Object.keys(fullProps).forEach((k) => {
      if (allowed.has(k)) filteredProps[k] = fullProps[k];
    });
    const microSchema = {
      type: 'object',
      properties: {
        entries: {
          type: 'array',
          items: {
            type: 'object',
            properties: filteredProps,
            required: ['schemaVersion', 'id', 'blueprint', 'name', 'type', 'effects'],
            additionalProperties: true
          }
        }
      },
      required: ['entries']
    };
    this._microSchemaCache[bpKey] = microSchema;
    return microSchema;
  },

  V3_AUDIT_JSON_SCHEMA: {
    type: 'object',
    properties: {
      results: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            status: { type: 'string', enum: ['APPROVED', 'WARNING', 'HOMEBREW'] },
            issues: { type: 'array', items: { type: 'string' } },
            recommendedAction: { type: 'string', enum: ['KEEP', 'MODIFY', 'REMOVE'] }
          },
          required: ['name', 'status', 'issues', 'recommendedAction']
        }
      }
    },
    required: ['results']
  },

  V3_CLASS_JSON_SCHEMA: {
    type: 'object',
    properties: {
      name: { type: 'string' },
      type: { type: 'string', enum: ['Base Class', 'Prestige Class'] },
      maxLevel: { type: 'integer' },
      hd: { type: 'integer', enum: [4, 6, 8, 10, 12] },
      bab: { type: 'number', enum: [1.0, 0.75, 0.5] },
      fort: { type: 'string', enum: ['good', 'poor'] },
      ref: { type: 'string', enum: ['good', 'poor'] },
      will: { type: 'string', enum: ['good', 'poor'] },
      skills: { type: 'integer' },
      classSkills: { type: 'array', items: { type: 'string' } },
      source: { type: 'string' },
      role: { type: 'string' },
      description: { type: 'string' },
      featuresSummary: { type: 'string' },
      bonusFeatLevels: { type: 'array', items: { type: 'integer' } },
      prerequisites: { type: 'array', items: { type: 'object', additionalProperties: true } },
      features: { type: 'object', additionalProperties: true },
      effects: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            type: { type: 'string', enum: ['stat', 'roll', 'attack', 'defense', 'effect', 'resource', 'when', 'carrier', 'table'] }
          },
          required: ['type'],
          additionalProperties: true
        }
      }
    },
    required: ['name', 'type', 'hd', 'bab', 'fort', 'ref', 'will', 'skills']
  },

  // Omit deprecated sampling parameters (temperature) on Gemini 3.5+ / 4.x / Helium models
  _shouldOmitDeprecatedTemperature(model) {
    return /^(?:models\/)?gemini-(?:3\.[5-9]|4|helium)(?:[.-]|$)/i.test(String(model || '').trim());
  },

  // Resolve low-latency thinkingConfig across Gemini 3.x/4.x/Helium and legacy 2.5
  // Benchmark-verified: minimal is supported & fastest on 3.1/3.5-flash-lite for QUICK_SEARCH;
  // Gemini 4 Hydrogen & V3 crafting tasks use low (10/10 accuracy, ~4.5s median).
  _buildThinkingConfig(model, taskType = 'DEFAULT') {
    const lower = String(model || '').replace(/^models\//i, '').toLowerCase().trim();
    const isMinimalQuickModel = /^gemini-(?:3\.1|3\.5)-flash-lite(?:-|$)/i.test(lower);
    if (taskType === 'QUICK_SEARCH' && isMinimalQuickModel) {
      return { thinkingLevel: 'minimal' };
    }
    if (/^gemini-(?:3|4|helium)(?:[.-]|$)/i.test(lower)) {
      return { thinkingLevel: 'low' };
    }
    if (lower.includes('2.5')) {
      return { thinkingBudget: 0 };
    }
    return null;
  },

  // Shared Gemini V3 JSON caller: constant systemInstruction (implicit cache) + optional Google Search Grounding + HTTP 400 fallback + busy cooldown
  async _postGeminiV3Json(model, apiKey, userPrompt, { temperature = 0.1, timeoutMs = 10000, useSchema = true, schema = null, systemInstruction = null, useGoogleSearch = false, taskType = 'DEFAULT' } = {}) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const activeSchema = schema || (useSchema ? this.V3_ENTRIES_JSON_SCHEMA : null);
    const sysText = systemInstruction || this.getV3SystemInstruction();
    const omitTemp = this._shouldOmitDeprecatedTemperature(model);
    const runOnce = async (attachSchema, attachSearch = useGoogleSearch, useJsonMime = true) => {
      const genConfig = {};
      if (!omitTemp) genConfig.temperature = temperature;
      if (useJsonMime) genConfig.responseMimeType = 'application/json';
      if (attachSchema && activeSchema && useJsonMime) {
        genConfig.responseJsonSchema = activeSchema;
      }
      const tc = this._buildThinkingConfig(model, taskType);
      if (tc) genConfig.thinkingConfig = tc;
      const payload = {
        systemInstruction: { parts: [{ text: sysText }] },
        contents: [{ parts: [{ text: userPrompt }] }],
        generationConfig: genConfig
      };
      if (attachSearch) {
        payload.tools = [{ google_search: {} }];
      }
      const controller = new AbortController();
      const tId = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        clearTimeout(tId);
        return resp;
      } catch (err) {
        clearTimeout(tId);
        if (err && err.name === 'AbortError') this.markGeminiModelBusy(model);
        throw err;
      }
    };

    let resp = await runOnce(useSchema, useGoogleSearch, true);
    if (!resp.ok && resp.status === 400 && (useSchema || useGoogleSearch)) {
      const errPeek = await resp.clone().json().catch(() => ({}));
      const em = String(errPeek?.error?.message || '').toLowerCase();
      if (useSchema && activeSchema && (em.includes('schema') || em.includes('additionalproperties') || em.includes('responsejsonschema'))) {
        resp = await runOnce(false, useGoogleSearch, true);
      }
      if (!resp.ok && resp.status === 400 && useGoogleSearch) {
        const em2 = String((await resp.clone().json().catch(() => ({})))?.error?.message || '').toLowerCase();
        if (em2.includes('mime') || em2.includes('json') || em2.includes('tool') || em2.includes('search')) {
          resp = await runOnce(false, useGoogleSearch, false);
        }
      }
    }
    if (!resp.ok && resp.status === 429 && useGoogleSearch) {
      resp = await runOnce(useSchema, false, true);
    }
    if (!resp.ok) {
      const ej = await resp.clone().json().catch(() => ({}));
      const msg = ej?.error?.message || `HTTP ${resp.status}`;
      if (this.isGeminiModelRetiredError(resp.status, msg)) this.markGeminiModelRetired(model);
      else if (this.isGeminiModelBusyError(resp.status, msg)) this.markGeminiModelBusy(model);
    }
    return resp;
  },

  getAiModelMode() {
    return localStorage.getItem('dnd35_ai_model_mode') || 'auto';
  },

  setAiModelMode(mode) {
    if (['auto', 'flash', 'pro'].includes(mode)) {
      localStorage.setItem('dnd35_ai_model_mode', mode);
      this._cachedModels = null;
      this.updateApiKeyUi();
    }
  },

  _failedGeminiModels: new Set(),
  _busyGeminiModels: new Map(),
  _BUSY_GEMINI_MODEL_TTL_MS: 3 * 60 * 1000,
  _ROUTING_MATRIX_VERSION: 6,
  _PROBE_POLICY: {
    maxCandidates: 4,
    hardTimeoutMs: 10000,
    quickLatencyQuotaMs: 5000,
    batchLatencyQuotaMs: 9000,
    minPassScore: 60,
    matrixTtlMs: 7 * 24 * 3600 * 1000
  },
  _MINI_PROBE_PROMPT: 'Ember Drake Ward (Wondrous Item): While raging, you gain a +2 deflection bonus to AC. You also gain DR 5/magic. As a standard action 3/day, exhale a 30-ft. cone dealing 4d6 fire damage (Reflex DC 16 half).',
  _retiredGeminiModelsLoaded: false,
  _RETIRED_GEMINI_MODELS_KEY: 'dnd35_gemini_retired_models',
  _RETIRED_GEMINI_MODEL_TTL_MS: 7 * 24 * 60 * 60 * 1000,
  // Used only when the live model list cannot be fetched (benchmark-verified order).
  _fallbackGeminiModels: ['gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],

  markGeminiModelBusy(model) {
    const lower = String(model || '').toLowerCase().trim();
    if (!lower) return;
    this._busyGeminiModels.set(lower, Date.now() + this._BUSY_GEMINI_MODEL_TTL_MS);
  },

  isGeminiModelBusy(model) {
    const lower = String(model || '').toLowerCase().trim();
    if (!lower || !this._busyGeminiModels.has(lower)) return false;
    const exp = this._busyGeminiModels.get(lower);
    if (Date.now() >= exp) {
      this._busyGeminiModels.delete(lower);
      return false;
    }
    return true;
  },

  isGeminiModelBusyError(status, message) {
    const lower = String(message || '').toLowerCase();
    return status === 503 || status === 429 ||
      lower.includes('high demand') ||
      lower.includes('overloaded') ||
      lower.includes('resource_exhausted') ||
      lower.includes('unavailable') ||
      lower.includes('timeout') ||
      lower.includes('aborterror');
  },

  // Models the API refused as retired are remembered for a week, so they are not tried first again
  // after every reload. The API can still list a model it no longer serves to this key.
  _loadRetiredGeminiModels() {
    if (this._retiredGeminiModelsLoaded) return;
    this._retiredGeminiModelsLoaded = true;
    try {
      const saved = JSON.parse(localStorage.getItem(this._RETIRED_GEMINI_MODELS_KEY) || '{}');
      const now = Date.now();
      Object.keys(saved || {}).forEach(model => {
        if (now - Number(saved[model]) < this._RETIRED_GEMINI_MODEL_TTL_MS) this._failedGeminiModels.add(model);
      });
    } catch (e) {
      console.warn('Could not read the retired Gemini model list:', e.message);
    }
  },

  markGeminiModelRetired(model) {
    const lower = String(model || '').toLowerCase().trim();
    if (!lower) return;
    this._loadRetiredGeminiModels();
    this._failedGeminiModels.add(lower);
    this._discoveredApiModels = null;
    this._cachedTaskModels = {};
    try {
      const saved = JSON.parse(localStorage.getItem(this._RETIRED_GEMINI_MODELS_KEY) || '{}') || {};
      saved[lower] = Date.now();
      localStorage.setItem(this._RETIRED_GEMINI_MODELS_KEY, JSON.stringify(saved));
      localStorage.removeItem('dnd35_gemini_discovered_models');
      localStorage.removeItem('dnd35_gemini_routing_matrix');
    } catch (e) {
      console.warn('Could not save the retired Gemini model list:', e.message);
    }
  },

  isGeminiModelRetiredError(status, message) {
    const lower = String(message || '').toLowerCase();
    return status === 404 ||
      lower.includes('not found') ||
      lower.includes('no longer available') ||
      lower.includes('deprecated') ||
      lower.includes('is not supported') ||
      lower.includes('developer instruction is not enabled') ||
      lower.includes('limit: 0');
  },

  // Benchmark-driven model ranking per task role (higher = preferred)
  _rankGeminiModelForRole(name, role = 'IMPORT_BATCH') {
    const l = String(name || '').replace(/^models\//i, '').toLowerCase().trim();
    if (!l) return -1;
    const verMatch = l.match(/gemini-(\d+(?:\.\d+)?)-/);
    const ver = verMatch ? parseFloat(verMatch[1]) : 0;
    const isHelium = /^gemini-(?:4-)?helium(?:-|$)/.test(l);
    const isHydrogen = /^gemini-4-hydrogen(?:-|$)/.test(l);
    const isPaidTier = /^gemini-4-(?:neon|carbon)(?:-|$)/.test(l) || l.includes('pro');
    const isLite = l.includes('flash') && l.includes('lite');
    const isFlash = l.includes('flash') && !isLite;

    if (role === 'QUICK_SEARCH') {
      if (/^gemini-3\.1-flash-lite(?:-|$)/.test(l)) return 100;
      if (/^gemini-3\.5-flash-lite(?:-|$)/.test(l)) return 95;
      if (isLite) return 88 + ver;
      if (isHydrogen) return 85;
      if (isFlash) return 55 + ver;
      if (/^gemini-4-/.test(l) && !isHelium && !isPaidTier) return 65;
      if (isHelium) return 20;
      if (isPaidTier) return 15;
      return 30;
    }
    if (role === 'RULE_AUDIT') {
      if (isPaidTier) return 100 + ver;
      if (isHydrogen) return 90;
      if (/^gemini-3\.5-flash-lite(?:-|$)/.test(l)) return 75;
      if (/^gemini-3\.1-flash-lite(?:-|$)/.test(l)) return 70;
      if (isFlash) return 50 + ver;
      if (isLite) return 60 + ver;
      if (isHelium) return 30;
      return 25;
    }
    // IMPORT_BATCH (V3 Rule Crafting — 153-call benchmark verified order)
    if (isHydrogen) return 100;
    if (/^gemini-3\.5-flash-lite(?:-|$)/.test(l)) return 85;
    if (/^gemini-3\.1-flash-lite(?:-|$)/.test(l)) return 80;
    if (isLite) return 75 + ver;
    if (/^gemini-4-/.test(l) && !isHelium && !isPaidTier) return 70;
    if (/^gemini-3\.8-flash(?:-|$)/.test(l)) return 50;
    if (/^gemini-3\.6-flash(?:-|$)/.test(l)) return 45;
    if (/^gemini-3\.5-flash(?:-|$)/.test(l)) return 40;
    if (/^gemini-3-flash-preview(?:-|$)/.test(l)) return 35;
    if (isFlash) return 32 + ver;
    if (isHelium) return 20;
    if (isPaidTier) return 15;
    return 10;
  },

  // Task models first, then the other usable models of the live list ranked for V3 accuracy/speed,
  // pushing temporarily busy/overloaded models to the back without deleting them.
  _expandGeminiCandidates(taskModels, maxModels = 6) {
    const out = [];
    (taskModels || []).forEach(m => { if (m && !this._isDeprecatedGeminiModel(m) && !out.includes(m)) out.push(m); });
    let discovered = Array.isArray(this._discoveredApiModels) ? this._discoveredApiModels : null;
    if (!discovered) {
      try {
        const parsed = JSON.parse(localStorage.getItem('dnd35_gemini_discovered_models') || 'null');
        if (Array.isArray(parsed)) discovered = parsed;
      } catch (e) {
        discovered = null;
      }
    }
    (discovered || [])
      .filter(m => m && !this._isDeprecatedGeminiModel(m) && !out.includes(m))
      .sort((a, b) => (this._rankGeminiModelForRole(b, 'IMPORT_BATCH') - this._rankGeminiModelForRole(a, 'IMPORT_BATCH')) || String(a).localeCompare(String(b)))
      .forEach(m => out.push(m));
    const fresh = [];
    const busy = [];
    out.forEach(m => {
      if (this.isGeminiModelBusy(m)) busy.push(m);
      else fresh.push(m);
    });
    return fresh.concat(busy).slice(0, maxModels);
  },

  // One readable message for a failed query: the real failure first, retired models as a note.
  _summarizeGeminiErrors(attempts) {
    const list = Array.isArray(attempts) ? attempts : [];
    if (list.length === 0) return '';
    const norm = list.map(a => (typeof a === 'string'
      ? { model: '', message: a, retired: false }
      : { model: a?.model || '', message: a?.message || String(a || ''), retired: Boolean(a?.retired) }
    ));
    const retired = norm.filter(a => a.retired).map(a => a.model).filter(Boolean);
    const other = norm.filter(a => !a.retired);
    if (other.length === 0) {
      return `Every model that was tried is retired for this API key (${retired.join(', ')}). Open Settings and refresh the Gemini model list.`;
    }
    const last = other[other.length - 1];
    const note = retired.length > 0 ? ` Skipped retired models: ${retired.join(', ')}.` : '';
    return `${last.message || 'Unknown Gemini API error'}${note}`;
  },

  _isDeprecatedGeminiModel(m) {
    if (!m || typeof m !== 'string') return true;
    const lower = m.toLowerCase().trim();
    this._loadRetiredGeminiModels();
    if (this._failedGeminiModels && this._failedGeminiModels.has(lower)) return true;
    if (!/^gemini-/i.test(lower)) return true;
    if (/(?:tts|image|audio|embedding|realtime|live|customtools|bison|omni|gemma|lyria|banana|transcribe|robotics|research|computer-use|antigravity)/i.test(lower)) return true;
    return /^gemini-(?:1\.0|1\.5|2\.0|2\.5)(?:-|$)/i.test(lower) ||
           /^gemini-3\.0-flash(?:-|$)/i.test(lower) ||
           /^gemini-4-argon(?:-|$)/i.test(lower) ||
           /(?:^|-)(?:exp|vision|aqa|live-preview)(?:-|$)/i.test(lower);
  },

  // Helper: Sanitize and deduplicate models cascade, using pure dynamic models when available and fallbackList only when empty
  _sanitizeModelList(list) {
    const fallbackList = this._fallbackGeminiModels;
    let discovered = Array.isArray(this._discoveredApiModels) ? this._discoveredApiModels : null;
    if (!discovered) {
      try {
        const raw = localStorage.getItem('dnd35_gemini_discovered_models');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) discovered = parsed;
        }
      } catch (e) { reportError('rule_master:_sanitizeModelList', e); }
    }
    const cleanDiscovered = Array.isArray(discovered)
      ? discovered.filter(m => m && !this._isDeprecatedGeminiModel(m))
      : [];
    let validInput = (list || []).filter(m => m && !this._isDeprecatedGeminiModel(m));
    if (cleanDiscovered.length > 0) {
      const inDiscovered = validInput.filter(m => cleanDiscovered.includes(m));
      validInput = inDiscovered.length > 0 ? inDiscovered : cleanDiscovered;
    }
    return [...new Set(validInput.length > 0 ? validInput : fallbackList.filter(m => !this._isDeprecatedGeminiModel(m)))];
  },

  // Dynamically builds the 3-tier / 9-slot routing matrix strictly from live discovered API models (falls back to static list only if apiModels is empty)
  buildDynamicRoutingFromModels(apiModels = []) {
    const fallbackList = this._fallbackGeminiModels;
    const cleanedModels = (Array.isArray(apiModels) ? apiModels.slice() : [])
      .filter(m => m && !this._isDeprecatedGeminiModel(m));
    const sourceModels = cleanedModels.length > 0 ? cleanedModels : fallbackList;

    const sortByRole = (role) => sourceModels.slice().sort((a, b) =>
      (this._rankGeminiModelForRole(b, role) - this._rankGeminiModelForRole(a, role)) || String(a).localeCompare(String(b))
    );
    const quickCandidates = sortByRole('QUICK_SEARCH');
    const batchCandidates = sortByRole('IMPORT_BATCH');
    const auditCandidates = sortByRole('RULE_AUDIT');

    const pick3 = (candidates) => {
      const pool = [...candidates, ...sourceModels];
      const uniq = [];
      pool.forEach(m => {
        if (m && !this._isDeprecatedGeminiModel(m) && !uniq.includes(m)) uniq.push(m);
      });
      return {
        primary: uniq[0] || fallbackList[0],
        fallback: uniq[1] || uniq[0] || fallbackList[1],
        tertiary: uniq[2] || uniq[1] || uniq[0] || fallbackList[2]
      };
    };

    return {
      routingVersion: this._ROUTING_MATRIX_VERSION,
      QUICK_SEARCH: pick3(quickCandidates),
      RULE_AUDIT: pick3(auditCandidates),
      IMPORT_BATCH: pick3(batchCandidates)
    };
  },

  // Returns the dynamically discovered/AI-optimized routing matrix from live API models
  getActiveTaskRouting() {
    try {
      const discoveredRaw = this._discoveredApiModels || JSON.parse(localStorage.getItem('dnd35_gemini_discovered_models') || 'null');
      const hasValidDiscovered = Array.isArray(discoveredRaw) && discoveredRaw.length > 0 && !discoveredRaw.some(m => this._isDeprecatedGeminiModel(m));
      const saved = localStorage.getItem('dnd35_gemini_routing_matrix');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object' && parsed.routingVersion === this._ROUTING_MATRIX_VERSION && parsed.QUICK_SEARCH && parsed.RULE_AUDIT && parsed.IMPORT_BATCH) {
          const allModels = [
            parsed.QUICK_SEARCH.primary, parsed.QUICK_SEARCH.fallback, parsed.QUICK_SEARCH.tertiary,
            parsed.RULE_AUDIT.primary, parsed.RULE_AUDIT.fallback, parsed.RULE_AUDIT.tertiary,
            parsed.IMPORT_BATCH.primary, parsed.IMPORT_BATCH.fallback, parsed.IMPORT_BATCH.tertiary
          ].filter(Boolean);
          const matrixExpired = Number(parsed.probedAt) > 0 && (Date.now() - Number(parsed.probedAt)) > this._PROBE_POLICY.matrixTtlMs;
          const hasInvalidModel = matrixExpired || allModels.some(m => this._isDeprecatedGeminiModel(m) || (hasValidDiscovered && !discoveredRaw.includes(m)));
          if (hasInvalidModel) {
            localStorage.removeItem('dnd35_gemini_routing_matrix');
          } else if (hasValidDiscovered) {
            return parsed;
          }
        }
      }
      if (Array.isArray(discoveredRaw) && discoveredRaw.length > 0) {
        if (discoveredRaw.some(m => this._isDeprecatedGeminiModel(m))) {
          try {
            localStorage.removeItem('dnd35_gemini_routing_matrix');
            localStorage.removeItem('dnd35_gemini_discovered_models');
          } catch (e) { reportError('rule_master:getActiveTaskRouting', e); }
          this._discoveredApiModels = null;
        } else {
          return this.buildDynamicRoutingFromModels(discoveredRaw);
        }
      }
    } catch (e) { reportError('rule_master:getActiveTaskRouting', e); }
    return this.buildDynamicRoutingFromModels([]);
  },

  getModelsForTask(taskType = 'DEFAULT') {
    const routing = this.getActiveTaskRouting();
    const userPref = this.getAiModelMode();
    let cfg = routing.QUICK_SEARCH;
    if (userPref === 'pro' || (userPref === 'auto' && (taskType === 'RULE_AUDIT' || taskType === 'COMPLEX_TACTICAL'))) {
      cfg = routing.RULE_AUDIT;
    } else if (userPref === 'auto' && taskType === 'IMPORT_BATCH') {
      cfg = routing.IMPORT_BATCH;
    }
    return this._sanitizeModelList([cfg.primary, cfg.fallback, cfg.tertiary].filter(Boolean));
  },

  // Sanal Flash Ailesi Çözümleyicisi: Canlı modeller arasından en güncel ve kararlı Flash modelini dinamik seçer
  findDynamicDiagnosticModel(apiModels = []) {
    if (Array.isArray(apiModels) && apiModels.length > 0) {
      function parseVer(name) {
        const match = (name || '').match(/gemini-(\d+(?:\.\d+)?)-/i);
        return match ? parseFloat(match[1]) : 0.0;
      }
      // 1. Standart Flash modelleri (preview veya lite olmayan, kararlı evaluator için)
      const standardFlash = apiModels
        .filter(m => {
          const l = m.toLowerCase();
          return l.includes('flash') && !l.includes('lite') && !l.includes('preview');
        })
        .sort((a, b) => parseVer(b) - parseVer(a));
      if (standardFlash.length > 0) return standardFlash[0];

      // 2. Herhangi bir Flash modeli (lite veya preview dahil)
      const anyFlash = apiModels
        .filter(m => m.toLowerCase().includes('flash'))
        .sort((a, b) => parseVer(b) - parseVer(a));
      if (anyFlash.length > 0) return anyFlash[0];

      // 3. Herhangi bir Pro modeli
      const anyPro = apiModels
        .filter(m => m.toLowerCase().includes('pro'))
        .sort((a, b) => parseVer(b) - parseVer(a));
      if (anyPro.length > 0) return anyPro[0];

      // 4. Listenin ilk modeli
      return apiModels[0];
    }
    return '';
  },

  // Canlı modelleri Gemini Flash ile analiz edip D&D 3.5e görevlerine en uygun 3 kademeli matrisi üreten AI Optimizatörü
  async optimizeModelsWithAi(apiKey, apiModels = []) {
    if (!apiKey || !Array.isArray(apiModels) || apiModels.length === 0) {
      return { success: false, reason: 'Missing API key or model list' };
    }

    const evaluatorModel = this.findDynamicDiagnosticModel(apiModels);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${evaluatorModel}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const promptText = `You are a Google Gemini API optimization and AI model architecture specialist.
The following official models are currently active, accessible, and support generateContent on the user's API key:
${JSON.stringify(apiModels)}

Classify these models across 3 core task domains for our tabletop RPG web application and select the optimal 3-tier cascade (primary, fallback, tertiary) for each task:
1. QUICK_SEARCH: Low latency, high RPM, Spotlight search, D&D SRD spell/item/feat lookup, and Level-Up Copilot (prioritize Flash-Lite or Flash models).
2. RULE_AUDIT: Deep RAW rules reasoning, complex mechanical audits, and V2 schema validation (prioritize Pro models, or highest-reasoning Flash).
3. IMPORT_BATCH: Structured JSON extraction, monster statblocks, tables, and free-text parsing (balanced Flash/Pro hybrid).

MANDATORY RULES:
1. Select ONLY model names from the active list provided above. Never invent model names!
2. Return ONLY a valid JSON object without Markdown formatting or backticks.
Schema:
{
  "QUICK_SEARCH": {"primary": "model_name", "fallback": "model_name", "tertiary": "model_name"},
  "RULE_AUDIT": {"primary": "model_name", "fallback": "model_name", "tertiary": "model_name"},
  "IMPORT_BATCH": {"primary": "model_name", "fallback": "model_name", "tertiary": "model_name"}
}`;

    const evalGenConfig = {
      temperature: 0.1,
      responseMimeType: "application/json"
    };
    const evalTc = this._buildThinkingConfig(evaluatorModel);
    if (evalTc) evalGenConfig.thinkingConfig = evalTc;
    const payload = {
      contents: [{ parts: [{ text: promptText }] }],
      generationConfig: evalGenConfig
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8500);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      const rawAiText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawAiText) throw new Error('Empty AI response');

      let parsed = null;
      try {
        parsed = JSON.parse(this.cleanJsonText(rawAiText));
      } catch (pe) {
        const match = rawAiText.match(/\{[\s\S]*\}/);
        if (match) parsed = JSON.parse(match[0]);
        else throw new Error('Invalid JSON');
      }

      // Whitelist doğrulama & Temizlik
      const validatedMatrix = {};
      const requiredTasks = ['QUICK_SEARCH', 'RULE_AUDIT', 'IMPORT_BATCH'];
      let isValid = true;

      for (const task of requiredTasks) {
        const group = parsed[task];
        if (!group || typeof group !== 'object') {
          isValid = false;
          break;
        }
        const primary = apiModels.includes(group.primary) ? group.primary : null;
        const fallback = apiModels.includes(group.fallback) ? group.fallback : null;
        const tertiary = apiModels.includes(group.tertiary) ? group.tertiary : null;

        if (!primary) {
          isValid = false;
          break;
        }

        validatedMatrix[task] = {
          primary: primary,
          fallback: fallback || primary,
          tertiary: tertiary || fallback || primary
        };
      }

      if (!isValid) {
        throw new Error('AI model selections failed whitelist validation');
      }

      // Enforce deterministic flash-lite -> flash ordering for QUICK_SEARCH, non-lite flash -> flash-lite for IMPORT_BATCH & stamp routingVersion
      const deterministicMatrix = this.buildDynamicRoutingFromModels(apiModels);
      validatedMatrix.routingVersion = this._ROUTING_MATRIX_VERSION;
      validatedMatrix.QUICK_SEARCH = deterministicMatrix.QUICK_SEARCH;
      validatedMatrix.IMPORT_BATCH = deterministicMatrix.IMPORT_BATCH;

      try {
        localStorage.setItem('dnd35_gemini_routing_matrix', JSON.stringify(validatedMatrix));
      } catch (e) { reportError('rule_master:optimizeModelsWithAi', e); }

      this._cachedTaskModels = {};
      return { success: true, matrix: validatedMatrix, evaluatorModel };
    } catch (err) {
      clearTimeout(timeoutId);
      console.warn('AI model optimization failed, using heuristic:', err.message);
      return { success: false, error: err.message, evaluatorModel };
    }
  },

  async getAvailableGeminiModels(apiKey, forceRefresh = false, taskType = 'DEFAULT') {
    const defaultList = this.getModelsForTask(taskType);
    if (!apiKey) return defaultList;

    if (forceRefresh) {
      this._cachedTaskModels = {};
      this._discoveredApiModels = null;
      try { localStorage.removeItem('dnd35_gemini_discovered_models'); } catch (e) { reportError('rule_master:getAvailableGeminiModels', e); }
    }

    const cacheKey = `${taskType}_${this.getAiModelMode()}`;
    if (!forceRefresh && this._cachedTaskModels && this._cachedTaskModels[cacheKey]) {
      return this._cachedTaskModels[cacheKey];
    }

    // Eğer önceden kaydedilmiş ve canlı keşfedilmiş modellerle doğrulanmış bir AI yönlendirme matrisi varsa doğrudan kullan (0ms gecikme)
    const rawMatrix = localStorage.getItem('dnd35_gemini_routing_matrix');
    if (rawMatrix && !forceRefresh) {
      try {
        const discoveredRaw = this._discoveredApiModels || JSON.parse(localStorage.getItem('dnd35_gemini_discovered_models') || 'null');
        const hasValidDiscovered = Array.isArray(discoveredRaw) && discoveredRaw.length > 0 && !discoveredRaw.some(m => this._isDeprecatedGeminiModel(m));
        const parsedM = JSON.parse(rawMatrix);
        const allM = parsedM ? [
          parsedM.QUICK_SEARCH?.primary, parsedM.QUICK_SEARCH?.fallback, parsedM.QUICK_SEARCH?.tertiary,
          parsedM.RULE_AUDIT?.primary, parsedM.RULE_AUDIT?.fallback, parsedM.RULE_AUDIT?.tertiary,
          parsedM.IMPORT_BATCH?.primary, parsedM.IMPORT_BATCH?.fallback, parsedM.IMPORT_BATCH?.tertiary
        ].filter(Boolean) : [];
        const matrixExpired = parsedM && Number(parsedM.probedAt) > 0 && (Date.now() - Number(parsedM.probedAt)) > this._PROBE_POLICY.matrixTtlMs;
        if (!hasValidDiscovered || matrixExpired || allM.some(m => this._isDeprecatedGeminiModel(m) || !discoveredRaw.includes(m))) {
          localStorage.removeItem('dnd35_gemini_routing_matrix');
          if (!hasValidDiscovered) {
            localStorage.removeItem('dnd35_gemini_discovered_models');
            this._discoveredApiModels = null;
          }
        } else {
          const activeRouting = this.getActiveTaskRouting();
          let taskCfg = activeRouting.QUICK_SEARCH;
          if (taskType === 'RULE_AUDIT' || taskType === 'COMPLEX_TACTICAL' || this.getAiModelMode() === 'pro') {
            taskCfg = activeRouting.RULE_AUDIT;
          } else if (taskType === 'IMPORT_BATCH' && this.getAiModelMode() === 'auto') {
            taskCfg = activeRouting.IMPORT_BATCH;
          }
          const customList = this._sanitizeModelList([taskCfg.primary, taskCfg.fallback, taskCfg.tertiary]);
          if (customList.length > 0) {
            if (!this._cachedTaskModels) this._cachedTaskModels = {};
            this._cachedTaskModels[cacheKey] = customList;
            return customList;
          }
        }
      } catch (e) { reportError('rule_master:getAvailableGeminiModels', e); }
    }

    try {
      let apiModels = (!forceRefresh && this._discoveredApiModels) ? this._discoveredApiModels : null;
      if (Array.isArray(apiModels) && apiModels.some(m => this._isDeprecatedGeminiModel(m))) {
        apiModels = null;
        this._discoveredApiModels = null;
        try {
          localStorage.removeItem('dnd35_gemini_routing_matrix');
          localStorage.removeItem('dnd35_gemini_discovered_models');
        } catch (e) { reportError('rule_master:getAvailableGeminiModels', e); }
      }
      if (!apiModels && !forceRefresh) {
        try {
          const cachedJson = localStorage.getItem('dnd35_gemini_discovered_models');
          if (cachedJson) {
            const parsed = JSON.parse(cachedJson);
            if (Array.isArray(parsed) && parsed.length > 0) {
              if (parsed.some(m => this._isDeprecatedGeminiModel(m))) {
                localStorage.removeItem('dnd35_gemini_routing_matrix');
                localStorage.removeItem('dnd35_gemini_discovered_models');
                this._discoveredApiModels = null;
              } else {
                apiModels = parsed;
                this._discoveredApiModels = parsed;
              }
            }
          }
        } catch (e) { reportError('rule_master:getAvailableGeminiModels', e); }
      }

      if (!apiModels) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`, {
          signal: controller.signal
        });
        clearTimeout(timer);

        if (resp.ok) {
          const data = await resp.json();
          apiModels = (data.models || [])
            .filter(m => m.supportedGenerationMethods && m.supportedGenerationMethods.includes('generateContent'))
            .map(m => m.name.replace(/^models\//, ''))
            .filter(m => {
              const lower = m.toLowerCase();
              return !this._isDeprecatedGeminiModel(m) && !/-\d{2}-\d{2}$/.test(lower);
            });
          this._discoveredApiModels = apiModels;
          try {
            localStorage.setItem('dnd35_gemini_discovered_models', JSON.stringify(apiModels));
          } catch (e) { reportError('rule_master:getAvailableGeminiModels', e); }
        }
      }

      if (apiModels && apiModels.length > 0) {
        const dynamicRouting = this.buildDynamicRoutingFromModels(apiModels);
        if (!localStorage.getItem('dnd35_gemini_routing_matrix')) {
          try {
            localStorage.setItem('dnd35_gemini_routing_matrix', JSON.stringify(dynamicRouting));
          } catch (e) { reportError('rule_master:getAvailableGeminiModels', e); }
        }
        const userPref = this.getAiModelMode();
        let cfg = dynamicRouting.QUICK_SEARCH;
        if (userPref === 'pro' || (userPref === 'auto' && (taskType === 'RULE_AUDIT' || taskType === 'COMPLEX_TACTICAL'))) {
          cfg = dynamicRouting.RULE_AUDIT;
        } else if (userPref === 'auto' && taskType === 'IMPORT_BATCH') {
          cfg = dynamicRouting.IMPORT_BATCH;
        }
        const resultList = this._sanitizeModelList([cfg.primary, cfg.fallback, cfg.tertiary]);
        if (!this._cachedTaskModels) this._cachedTaskModels = {};
        this._cachedTaskModels[cacheKey] = resultList;
        return resultList;
      }
    } catch (e) {
      console.warn('API model list discovery skipped:', e.message);
    }

    return this._sanitizeModelList(defaultList);
  },

  // Declarative candidate selection ruleset: filter non-text/retired/dated models and pick max 4 balanced across lite/flash/pro
  selectProbeCandidates(apiModels = []) {
    const maxCandidates = (this._PROBE_POLICY && this._PROBE_POLICY.maxCandidates) || 4;
    const parseVer = (name) => {
      const m = String(name || '').match(/gemini-(\d+(?:\.\d+)?)-/i);
      return m ? parseFloat(m[1]) : 0.0;
    };
    const pool = (Array.isArray(apiModels) ? apiModels : [])
      .filter(Boolean)
      .filter(m => !this._isDeprecatedGeminiModel(m))
      .filter(m => {
        const lower = String(m).toLowerCase();
        if (/(?:tts|image|audio|embedding|realtime|live|bison|omni|gemma)/i.test(lower)) return false;
        if (/-\d{2}-\d{2}$/.test(lower)) return false;
        return /^gemini-/i.test(lower);
      })
      .sort((a, b) => (parseVer(b) - parseVer(a)) || String(b).localeCompare(String(a)));

    const source = pool.length > 0 ? pool : this._fallbackGeminiModels.slice();
    const hydrogen = source.filter(m => /^gemini-4-hydrogen(?:-|$)/i.test(m));
    const lite = source.filter(m => /flash/i.test(m) && /lite/i.test(m));
    const flash = source.filter(m => /flash/i.test(m) && !/lite/i.test(m));
    const pro = source.filter(m => /pro|^gemini-4-(?:carbon|neon)/i.test(m));
    const roundRobin = [hydrogen[0], lite[0], flash[0], lite[1], pro[0], flash[1], ...source];
    const picked = [];
    roundRobin.forEach(m => {
      if (m && !picked.includes(m) && picked.length < maxCandidates) picked.push(m);
    });
    return picked;
  },

  // Zero-token V3 mechanical accuracy scorer (0..100) for mini-probe entries
  _scoreV3ProbeEntry(rawEntry) {
    const checks = { pureV3: false, engineValid: false, ragingWhen: false, topLevelDr: false, activePower: false };
    if (!rawEntry || typeof rawEntry !== 'object') return { score: 0, checks };

    const hasLegacy = (node) => {
      if (!node || typeof node !== 'object') return false;
      if (Array.isArray(node)) return node.some(hasLegacy);
      if (Object.prototype.hasOwnProperty.call(node, 'modifiers') || Object.prototype.hasOwnProperty.call(node, 'damageParts')) return true;
      return Object.keys(node).some(k => hasLegacy(node[k]));
    };

    const re = (typeof RuleEngine !== 'undefined' && RuleEngine) || (typeof window !== 'undefined' && window.RuleEngine) || null;
    const entry = (re && typeof re.sanitizeV3Entry === 'function')
      ? re.sanitizeV3Entry(rawEntry, { defaultBlueprint: 'wondrous', fallbackName: 'Ember Drake Ward' })
      : rawEntry;

    if (entry.schemaVersion === 3 && !hasLegacy(rawEntry) && !hasLegacy(entry)) {
      checks.pureV3 = true;
    }
    if (re && typeof re.validateV3Entry === 'function') {
      const vRes = re.validateV3Entry(entry);
      checks.engineValid = Boolean(vRes && vRes.ok);
    } else {
      checks.engineValid = Boolean(entry.schemaVersion === 3 && Array.isArray(entry.effects));
    }

    const effs = Array.isArray(entry.effects) ? entry.effects : [];
    const whenBlocks = effs.filter(e => e && e.type === 'when' && Array.isArray(e.branches));
    checks.ragingWhen = whenBlocks.some(wb => wb.branches.some(br => {
      const cond = String(br?.condText || '').toLowerCase();
      const sub = Array.isArray(br?.effects) ? br.effects : [];
      return cond.includes('raging') && sub.some(se =>
        se && se.type === 'stat' && Array.isArray(se.targets) && se.targets.includes('ac.deflection') && Number(se.value) === 2
      );
    }));

    checks.topLevelDr = effs.some(e =>
      e && e.type === 'defense' && /^(?:dr|damage reduction)$/i.test(String(e.mode || '')) && Number(e.value) === 5
    );

    const pwrs = Array.isArray(entry.powers) ? entry.powers : [];
    checks.activePower = pwrs.some(pw => {
      if (!pw || typeof pw !== 'object') return false;
      const pwEffs = Array.isArray(pw.effects) ? pw.effects : [];
      const hasFireDmg = pwEffs.some(pe =>
        pe && pe.type === 'roll' && /damage/i.test(String(pe.kind || 'Damage'))
        && (Number(pe.count) === 4 && /^d6$/i.test(String(pe.die || '')) || /4d6/i.test(String(pe.dice || '')))
        && /fire/i.test(String(pe.dmgType || ''))
      );
      const hasDcOrUses = Number(pw.saveDC ?? pw.dc) === 16 || Number(pw.usage?.uses ?? pw.usesMax) === 3;
      return hasFireDmg && hasDcOrUses;
    });

    const score = (checks.pureV3 ? 20 : 0)
      + (checks.engineValid ? 20 : 0)
      + (checks.ragingWhen ? 20 : 0)
      + (checks.topLevelDr ? 20 : 0)
      + (checks.activePower ? 20 : 0);
    return { score, checks };
  },

  // Convert live mini-probe measurements + latency quotas into 3-tier task routing matrix
  buildRoutingFromProbeResults(probeResults = [], apiModels = []) {
    const policy = this._PROBE_POLICY;
    const base = this.buildDynamicRoutingFromModels(apiModels);
    const results = Array.isArray(probeResults) ? probeResults.slice() : [];
    const failedSet = new Set(results.filter(r => r && (!r.ok || r.timedOut)).map(r => r.model));

    const tierWeight = (m) => {
      const s = String(m || '').toLowerCase();
      if (/pro|^gemini-4-(?:carbon|argon|neon|hydrogen)/.test(s)) return 3;
      if (s.includes('flash') && !s.includes('lite')) return 2;
      if (s.includes('flash') && s.includes('lite')) return 1;
      return 0;
    };

    const passing = results.filter(r => r && r.ok && !r.timedOut && Number(r.score) >= policy.minPassScore);
    const anyOk = results.filter(r => r && r.ok && !r.timedOut)
      .slice()
      .sort((a, b) => (Number(b.score) - Number(a.score)) || (Number(a.latencyMs) - Number(b.latencyMs)));

    const quickTier = passing
      .filter(r => Number(r.latencyMs) <= policy.quickLatencyQuotaMs)
      .sort((a, b) => (Number(a.latencyMs) - Number(b.latencyMs)) || (Number(b.score) - Number(a.score)));
    const quickOverflow = passing
      .filter(r => Number(r.latencyMs) > policy.quickLatencyQuotaMs && Number(r.latencyMs) <= policy.hardTimeoutMs)
      .sort((a, b) => (Number(a.latencyMs) - Number(b.latencyMs)) || (Number(b.score) - Number(a.score)));

    const batchTier = passing
      .filter(r => Number(r.latencyMs) <= policy.batchLatencyQuotaMs)
      .sort((a, b) => (Number(b.score) - Number(a.score)) || (Number(a.latencyMs) - Number(b.latencyMs)));
    const auditTier = passing
      .filter(r => Number(r.latencyMs) <= policy.hardTimeoutMs)
      .sort((a, b) => (Number(b.score) - Number(a.score)) || (tierWeight(b.model) - tierWeight(a.model)) || (Number(a.latencyMs) - Number(b.latencyMs)));

    const buildSlots = (preferredRows, baseCfg) => {
      const baseList = [baseCfg?.primary, baseCfg?.fallback, baseCfg?.tertiary]
        .filter(m => m && !this._isDeprecatedGeminiModel(m) && !failedSet.has(m));
      const cleanDiscovered = (Array.isArray(apiModels) ? apiModels : [])
        .filter(m => m && !this._isDeprecatedGeminiModel(m) && !failedSet.has(m));
      const pool = [
        ...preferredRows.map(r => r.model),
        ...anyOk.map(r => r.model),
        ...baseList,
        ...cleanDiscovered,
        ...this._fallbackGeminiModels.filter(m => !failedSet.has(m)),
        ...this._fallbackGeminiModels
      ];
      const uniq = [];
      pool.forEach(m => { if (m && !this._isDeprecatedGeminiModel(m) && !uniq.includes(m)) uniq.push(m); });
      return {
        primary: uniq[0] || this._fallbackGeminiModels[0],
        fallback: uniq[1] || uniq[0] || this._fallbackGeminiModels[1],
        tertiary: uniq[2] || uniq[1] || uniq[0] || this._fallbackGeminiModels[2]
      };
    };

    return {
      routingVersion: this._ROUTING_MATRIX_VERSION,
      probedAt: Date.now(),
      probePolicy: Object.assign({}, policy),
      probeResults: results,
      QUICK_SEARCH: buildSlots([...quickTier, ...quickOverflow], base.QUICK_SEARCH),
      RULE_AUDIT: buildSlots(auditTier, base.RULE_AUDIT),
      IMPORT_BATCH: buildSlots([...batchTier, ...auditTier], base.IMPORT_BATCH)
    };
  },

  // Run parallel mini-probe across selected candidates under strict latency timeout quota
  async benchmarkProbeCandidates(apiKey, apiModels = []) {
    const candidates = this.selectProbeCandidates(apiModels);
    const hardTimeoutMs = this._PROBE_POLICY.hardTimeoutMs;

    const probeOne = async (model) => {
      const t0 = Date.now();
      try {
        const resp = await this._postGeminiV3Json(model, apiKey, this._MINI_PROBE_PROMPT, {
          temperature: 0.1,
          timeoutMs: hardTimeoutMs,
          useSchema: false,
          taskType: 'IMPORT_BATCH'
        });
        const latencyMs = Date.now() - t0;
        if (!resp.ok) {
          return { model, ok: false, timedOut: false, httpStatus: resp.status, latencyMs, score: 0, status: `HTTP ${resp.status}` };
        }
        const data = await resp.json().catch(() => ({}));
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const cleaned = this.cleanJsonText(rawText);
        let parsed = null;
        try {
          parsed = JSON.parse(cleaned);
        } catch (_) {
          return { model, ok: false, timedOut: false, httpStatus: 200, latencyMs, score: 0, status: 'INVALID JSON' };
        }
        const rawEntry = Array.isArray(parsed?.entries) ? parsed.entries[0] : parsed;
        const { score, checks } = this._scoreV3ProbeEntry(rawEntry);
        const withinQuick = latencyMs <= this._PROBE_POLICY.quickLatencyQuotaMs;
        const status = score >= this._PROBE_POLICY.minPassScore
          ? (withinQuick ? 'PASS (FAST)' : 'PASS (SLOW)')
          : 'LOW V3 SCORE';
        return { model, ok: true, timedOut: false, httpStatus: 200, latencyMs, score, checks, status };
      } catch (err) {
        const latencyMs = Date.now() - t0;
        const isTimeout = Boolean(err && err.name === 'AbortError');
        return {
          model,
          ok: false,
          timedOut: isTimeout,
          httpStatus: 0,
          latencyMs,
          score: 0,
          status: isTimeout ? `TIMEOUT (>${Math.round(hardTimeoutMs / 1000)}s)` : (err?.message || 'ERROR')
        };
      }
    };

    const results = await Promise.all(candidates.map(probeOne));
    const routing = this.buildRoutingFromProbeResults(results, apiModels);
    try {
      localStorage.setItem('dnd35_gemini_routing_matrix', JSON.stringify(routing));
      this._cachedTaskModels = {};
    } catch (e) { reportError('rule_master:benchmarkProbeCandidates', e); }

    return {
      success: results.some(r => r.ok),
      candidates,
      results,
      routing
    };
  },

  async getAiArchitectureDiagnostics(apiKey) {
    const key = apiKey || this.getApiKey();
    if (!key) return null;

    // 1. Discover live models for this API key
    await this.getAvailableGeminiModels(key, true, 'QUICK_SEARCH');
    const apiModels = this._discoveredApiModels || [];

    // 2. Fallback evaluator name for display context
    const dynamicFlash = this.findDynamicDiagnosticModel(apiModels);

    // 3. Run parallel V3 mini-probe across candidate pool under strict latency quotas
    let probeRes = { success: false, candidates: [], results: [], routing: null };
    if (apiModels.length > 0) {
      probeRes = await this.benchmarkProbeCandidates(key, apiModels);
    }

    const dynFallback = probeRes.routing || this.buildDynamicRoutingFromModels(apiModels);
    const quickModels = await this.getAvailableGeminiModels(key, false, 'QUICK_SEARCH');
    const auditModels = await this.getAvailableGeminiModels(key, false, 'RULE_AUDIT');
    const batchModels = await this.getAvailableGeminiModels(key, false, 'IMPORT_BATCH');

    return {
      mode: this.getAiModelMode(),
      dynamicEvaluator: dynamicFlash,
      isAiOptimized: probeRes.success,
      probePolicy: this._PROBE_POLICY,
      probeCandidates: probeRes.candidates,
      probeResults: probeRes.results,
      totalDiscovered: apiModels.length,
      tasks: {
        quickSearch: {
          title: 'Quick Search & Rule Crafter (Fastest Qualified <=5s)',
          primary: quickModels[0] || dynFallback.QUICK_SEARCH.primary,
          fallback: quickModels[1] || dynFallback.QUICK_SEARCH.fallback,
          tertiary: quickModels[2] || dynFallback.QUICK_SEARCH.tertiary
        },
        ruleAudit: {
          title: 'Compendium & RAW Rule Audit (Highest V3 Accuracy <=10s)',
          primary: auditModels[0] || dynFallback.RULE_AUDIT.primary,
          fallback: auditModels[1] || dynFallback.RULE_AUDIT.fallback,
          tertiary: auditModels[2] || dynFallback.RULE_AUDIT.tertiary
        },
        importBatch: {
          title: 'Batch Import & Free-Text Parsing (Best V3 <=9s)',
          primary: batchModels[0] || dynFallback.IMPORT_BATCH.primary,
          fallback: batchModels[1] || dynFallback.IMPORT_BATCH.fallback,
          tertiary: batchModels[2] || dynFallback.IMPORT_BATCH.tertiary
        }
      }
    };
  },

  async showDiagnosticsModal(apiKey) {
    const key = (apiKey || this.getApiKey() || '').trim();
    if (!key) {
      notify('⚠️ Please enter and save a Gemini API Key first.', 'error');
      return;
    }

    const hasCalmModal = (typeof window !== 'undefined' && window.UI && window.UI.Calm && window.UI.Calm.Modal
      && typeof window.UI.Calm.Modal.open === 'function'
      && typeof window.UI.Calm.Modal.update === 'function'
      && typeof window.UI.Calm.Modal.close === 'function');
    const renderDiagBody = (text) => `<div class="calm-modal-scroll"><pre class="rm-diag-pre" style="margin:0;white-space:pre-wrap;font-family:var(--font-mono,ui-monospace,monospace);font-size:12px;line-height:1.5;max-height:60vh;overflow-y:auto;padding:12px;border-radius:8px;background:var(--calm-inset);border:1px solid var(--calm-border);color:var(--calm-text);">${RuleMaster.escapeHtml(text)}</pre></div>`;

    try {
      let diagModal = null;
      if (hasCalmModal) {
        const openedEl = window.UI.Calm.Modal.open({
          id: 'rule-master-diag-modal',
          size: 'md',
          icon: '🩺',
          title: 'Gemini API Diagnostics & Smart Model Matrix',
          badge: 'Probing…',
          ariaLabel: 'Gemini API Diagnostics and Smart Model Matrix',
          bodyHtml: renderDiagBody('⏳ Running Live V3 Mini-Probe across top candidate models (10s latency quota)...'),
          footerLeftHtml: '<span class="calm-muted" style="font-size:11px;">Live model router &amp; latency benchmark</span>',
          footerRightHtml: '<button type="button" class="calm-m-btn" data-action="rm:close-diag-modal">Close</button>'
        });
        if (openedEl) openedEl.classList.remove('hidden');
      } else if (typeof document !== 'undefined' && document.body) {
        diagModal = document.getElementById('rule-master-diag-modal');
        if (!diagModal) {
          diagModal = document.createElement('div');
          diagModal.id = 'rule-master-diag-modal';
          diagModal.setAttribute('data-calm-shared-modal', '1');
          diagModal.setAttribute('data-hub-calm-modal', '1');
          diagModal.setAttribute('role', 'dialog');
          diagModal.setAttribute('aria-modal', 'true');
          diagModal.className = 'fixed inset-0 bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm';
          diagModal.style.zIndex = '10060';
          diagModal.addEventListener('click', (ev) => {
            if (ev && ev.target === diagModal) diagModal.classList.add('hidden');
          });
          document.body.appendChild(diagModal);
        }
        diagModal.innerHTML = `
          <div class="rm-diag-card bg-slate-900 border border-purple-500/60 rounded-2xl max-w-xl w-full p-5 space-y-3 shadow-2xl text-white">
            <div class="rm-diag-hdr flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h3 class="rm-diag-title font-bold text-sm text-purple-300">🩺 Gemini API Diagnostics &amp; Smart Model Matrix</h3>
              <button type="button" data-action="rm:close-diag-modal" class="rm-diag-close text-slate-400 hover:text-white text-xs font-bold px-2.5 py-1 rounded bg-slate-800 cursor-pointer">✕ Close</button>
            </div>
            <pre class="rm-diag-pre text-xs text-slate-200 font-mono max-h-96 overflow-y-auto bg-slate-950/90 p-3 rounded-xl border border-slate-800" style="white-space: pre-wrap;">⏳ Running Live V3 Mini-Probe across top candidate models (10s latency quota)...</pre>
          </div>
        `;
        diagModal.classList.remove('hidden');
      }

      if (typeof verifySettingsGeminiApiKey === 'function') {
        const ok = await verifySettingsGeminiApiKey(true);
        if (!ok) {
          if (hasCalmModal) window.UI.Calm.Modal.close('rule-master-diag-modal');
          else if (diagModal) diagModal.classList.add('hidden');
          notify('❌ Could not connect to Gemini API. Please verify your API key.', 'error');
          return;
        }
      }

      const diag = await this.getAiArchitectureDiagnostics(key);
      const modeName = diag.mode === 'auto'
        ? 'Auto (Smart Task Router)'
        : (diag.mode === 'pro' ? 'Manual Gemini Pro (Deep RAW Reasoning)' : 'Manual Gemini Flash (Ultra-Low Latency)');

      const pol = diag.probePolicy || this._PROBE_POLICY;
      const optStatus = diag.isAiOptimized
        ? `🧪 Live Mini-Probe Verified (${(diag.probeResults || []).filter(r => r.ok && !r.timedOut).length}/${(diag.probeResults || []).length} models qualified)`
        : `🛡️ Deterministic Heuristic Fallback Active (Evaluator: ${diag.dynamicEvaluator})`;

      const probeLines = (diag.probeResults || []).map(r => {
        const lat = r.timedOut ? `>${Math.round(pol.hardTimeoutMs / 1000)}s` : `${r.latencyMs}ms`;
        const icon = (r.ok && !r.timedOut && r.score >= pol.minPassScore) ? '✅' : (r.timedOut ? '⏱️' : '❌');
        return `   ${icon} ${String(r.model).padEnd(24, ' ')} | ${lat.padStart(7, ' ')} | V3 ${String(r.score).padStart(3, ' ')}/100 | ${r.status}`;
      }).join('\n');

      const report = `🩺 GEMINI API DIAGNOSTICS & LIVE BENCHMARK ROUTER\n\n` +
        `🟢 Connection Verified! (${diag.totalDiscovered} Active Models Discovered)\n` +
        `Optimization Status: ${optStatus}\n` +
        `Operating Mode: ${modeName}\n` +
        `Selection Ruleset: Max ${pol.maxCandidates} candidates (balanced Flash-Lite / Flash / Pro, newest first)\n` +
        `Latency Quotas: Quick <=${pol.quickLatencyQuotaMs / 1000}s · Batch <=${pol.batchLatencyQuotaMs / 1000}s · Hard Timeout ${pol.hardTimeoutMs / 1000}s (disqualifies Primary)\n\n` +
        (probeLines ? `📊 LIVE MINI-PROBE RESULTS (Single-Shot V3 Mechanics Test):\n${probeLines}\n\n` : '') +
        `⚡ ${diag.tasks.quickSearch.title}:\n` +
        `   ⭐ 1. Primary: ${diag.tasks.quickSearch.primary}\n` +
        `   🔄 2. Fallback: ${diag.tasks.quickSearch.fallback}\n` +
        `   🛡️ 3. Tertiary: ${diag.tasks.quickSearch.tertiary}\n\n` +
        `🔮 ${diag.tasks.ruleAudit.title}:\n` +
        `   ⭐ 1. Primary: ${diag.tasks.ruleAudit.primary}\n` +
        `   🔄 2. Fallback: ${diag.tasks.ruleAudit.fallback}\n` +
        `   🛡️ 3. Tertiary: ${diag.tasks.ruleAudit.tertiary}\n\n` +
        `📋 ${diag.tasks.importBatch.title}:\n` +
        `   ⭐ 1. Primary: ${diag.tasks.importBatch.primary}\n` +
        `   🔄 2. Fallback: ${diag.tasks.importBatch.fallback}\n` +
        `   🛡️ 3. Tertiary: ${diag.tasks.importBatch.tertiary}\n\n` +
        `The engine tries Primary first (cached for 7 days) and cascades automatically to Fallback and Tertiary on >${pol.hardTimeoutMs / 1000}s timeout, 503, or 429.`;

      if (hasCalmModal) {
        const badgeLabel = `${Number(diag.totalDiscovered || 0)} models`;
        const stillOpen = typeof window.UI.Calm.Modal.isOpen === 'function'
          ? window.UI.Calm.Modal.isOpen('rule-master-diag-modal')
          : Boolean(typeof document !== 'undefined' && document.getElementById('rule-master-diag-modal'));
        if (stillOpen) {
          window.UI.Calm.Modal.update('rule-master-diag-modal', {
            badge: badgeLabel,
            bodyHtml: renderDiagBody(report),
            footerLeftHtml: `<span class="calm-muted" style="font-size:11px;">${RuleMaster.escapeHtml(modeName)}</span>`,
            footerRightHtml: '<button type="button" class="calm-m-btn" data-action="rm:close-diag-modal">Close</button>'
          });
        }
      } else if (diagModal) {
        diagModal.innerHTML = `
          <div class="rm-diag-card bg-slate-900 border border-purple-500/60 rounded-2xl max-w-xl w-full p-5 space-y-3 shadow-2xl text-white">
            <div class="rm-diag-hdr flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h3 class="rm-diag-title font-bold text-sm text-purple-300">🩺 Gemini API Diagnostics &amp; Smart Model Matrix</h3>
              <button type="button" data-action="rm:close-diag-modal" class="rm-diag-close text-slate-400 hover:text-white text-xs font-bold px-2.5 py-1 rounded bg-slate-800 cursor-pointer">✕ Close</button>
            </div>
            <pre class="rm-diag-pre text-xs text-slate-200 font-mono max-h-96 overflow-y-auto bg-slate-950/90 p-3 rounded-xl border border-slate-800" style="white-space: pre-wrap;">${RuleMaster.escapeHtml(report)}</pre>
          </div>
        `;
        diagModal.classList.remove('hidden');
      } else {
        notify(report, 'info');
      }
    } catch (err) {
      if (hasCalmModal) {
        window.UI.Calm.Modal.close('rule-master-diag-modal');
      } else {
        const m = typeof document !== 'undefined' ? document.getElementById('rule-master-diag-modal') : null;
        if (m) m.classList.add('hidden');
      }
      notify(`❌ Diagnostics Error: ${err.message}`, 'error');
    }
  },

  cleanJsonText(raw) {
    if (!raw) return '';
    let cleaned = String(raw).trim();
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    return cleaned;
  },

  getApiKey() {
    return localStorage.getItem('gemini_api_key') || '';
  },

  setApiKey(key) {
    if (!key || !key.trim()) {
      localStorage.removeItem('gemini_api_key');
      localStorage.removeItem('dnd35_gemini_discovered_models');
      localStorage.removeItem('dnd35_gemini_routing_matrix');
      this._cachedTaskModels = {};
      this._discoveredApiModels = null;
      this._cachedModels = null;
    } else {
      localStorage.setItem('gemini_api_key', key.trim());
      localStorage.removeItem('dnd35_gemini_discovered_models');
      localStorage.removeItem('dnd35_gemini_routing_matrix');
      this._cachedTaskModels = {};
      this._discoveredApiModels = null;
      this._cachedModels = null;
    }
    this.updateApiKeyUi();
    if (typeof verifySettingsGeminiApiKey === 'function') {
      verifySettingsGeminiApiKey(true);
    }
  },

  updateApiKeyUi() {
    if (typeof window !== 'undefined' && window.Sheet && window.Sheet.modals && typeof window.Sheet.modals.refreshSettingsModal === 'function') {
      window.Sheet.modals.refreshSettingsModal();
    }
  },

  promptApiKey() {
    if (typeof window !== 'undefined' && typeof window.openSettingsModal === 'function') {
      window.openSettingsModal('ai');
    } else {
      notify('⚠️ Please configure your Gemini API key in Settings.', 'error');
    }
  },

  async clearApiKey() {
    if ((await DnDUI.confirm('Are you sure you want to remove the Gemini API key from local storage?', { tone: 'danger' }))) {
      this.setApiKey('');
    }
  },

  TAVILY_STORAGE_KEY: 'tavily_api_key',
  AI_PROVIDER_STORAGE_KEY: 'dnd35_ai_provider',
  AI_PROVIDER_CONFIG_STORAGE_KEY: 'dnd35_ai_provider_config',

  AI_PROVIDER_PRESETS: {
    gemini: { id: 'gemini', label: 'Google Gemini', kind: 'gemini', defaultModel: 'gemini-3.5-flash-lite' },
    claude: { id: 'claude', label: 'Anthropic Claude', kind: 'anthropic', endpoint: 'https://api.anthropic.com/v1/messages', defaultModel: 'claude-sonnet-4-5', fastModel: 'claude-haiku-4-5' },
    openrouter: { id: 'openrouter', label: 'OpenRouter', kind: 'openai_compat', endpoint: 'https://openrouter.ai/api/v1/chat/completions', defaultModel: 'deepseek/deepseek-chat-v3-0324:free' },
    groq: { id: 'groq', label: 'Groq', kind: 'openai_compat', endpoint: 'https://api.groq.com/openai/v1/chat/completions', defaultModel: 'llama-3.3-70b-versatile' },
    cerebras: { id: 'cerebras', label: 'Cerebras', kind: 'openai_compat', endpoint: 'https://api.cerebras.ai/v1/chat/completions', defaultModel: 'llama-3.3-70b' },
    openai_compat: { id: 'openai_compat', label: 'OpenAI-Compatible', kind: 'openai_compat', endpoint: '', defaultModel: '' }
  },

  getAiProvider() {
    try {
      if (typeof localStorage === 'undefined') return 'gemini';
      const raw = (localStorage.getItem(this.AI_PROVIDER_STORAGE_KEY) || 'gemini').trim().toLowerCase();
      return this.AI_PROVIDER_PRESETS[raw] ? raw : 'gemini';
    } catch (_) {
      return 'gemini';
    }
  },

  setAiProvider(provider) {
    const clean = String(provider || 'gemini').trim().toLowerCase();
    const target = this.AI_PROVIDER_PRESETS[clean] ? clean : 'gemini';
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(this.AI_PROVIDER_STORAGE_KEY, target);
    } catch (err) {
      if (typeof reportError === 'function') reportError('rule_master:setAiProvider', err);
    }
    this.updateApiKeyUi();
    return target;
  },

  getProviderConfig(provider = null) {
    const p = String(provider || this.getAiProvider() || 'gemini').toLowerCase();
    const preset = this.AI_PROVIDER_PRESETS[p] || this.AI_PROVIDER_PRESETS.gemini;
    let stored = {};
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = JSON.parse(localStorage.getItem(this.AI_PROVIDER_CONFIG_STORAGE_KEY) || '{}');
        if (raw && typeof raw === 'object' && raw[p]) stored = raw[p];
      }
    } catch (_) {}
    return {
      id: preset.id,
      label: preset.label,
      kind: preset.kind,
      endpoint: String(stored.endpoint || preset.endpoint || '').trim(),
      model: String(stored.model || preset.defaultModel || '').trim(),
      apiKey: String(stored.apiKey || '').trim()
    };
  },

  setProviderConfig(provider, cfg = {}) {
    const p = String(provider || this.getAiProvider() || 'gemini').toLowerCase();
    try {
      if (typeof localStorage !== 'undefined') {
        const all = JSON.parse(localStorage.getItem(this.AI_PROVIDER_CONFIG_STORAGE_KEY) || '{}') || {};
        all[p] = Object.assign({}, all[p] || {}, cfg);
        localStorage.setItem(this.AI_PROVIDER_CONFIG_STORAGE_KEY, JSON.stringify(all));
      }
    } catch (err) {
      if (typeof reportError === 'function') reportError('rule_master:setProviderConfig', err);
    }
  },

  detectProviderFromKey(apiKey) {
    const k = String(apiKey || '').trim();
    if (/^(?:AIza|AQ\.)/i.test(k)) return 'gemini';
    if (/^sk-ant-/i.test(k)) return 'claude';
    if (/^sk-or-/i.test(k)) return 'openrouter';
    if (/^gsk_/i.test(k)) return 'groq';
    if (/^csk-/i.test(k)) return 'cerebras';
    return this.getAiProvider();
  },

  getProviderApiKey(provider = null) {
    const p = String(provider || this.getAiProvider() || 'gemini').toLowerCase();
    if (p === 'gemini') return this.getApiKey();
    const cfg = this.getProviderConfig(p);
    return String(cfg.apiKey || '').trim();
  },

  setProviderApiKey(provider, key) {
    const p = String(provider || this.getAiProvider() || 'gemini').toLowerCase();
    if (p === 'gemini') {
      this.setApiKey(key);
      return;
    }
    this.setProviderConfig(p, { apiKey: String(key || '').trim() });
    this.updateApiKeyUi();
  },

  async _postExternalProviderRequest(providerId, apiKey, { systemPrompt = '', messages = [], temperature = 0.1, timeoutMs = 22000, model = null, endpoint = null, wantJson = true, jsonHint = 'Return ONLY valid JSON matching {"entries":[...]}.', providerSchema = null } = {}) {
    const cfg = this.getProviderConfig(providerId);
    const activeModel = String(model || cfg.model || '').trim();
    const activeEndpoint = String(endpoint || cfg.endpoint || '').trim();
    const sysText = systemPrompt || this.getV3SystemInstruction();
    if (!activeEndpoint || !activeModel) {
      return { ok: false, status: 400, text: '', model: activeModel, error: `Provider ${providerId} is missing endpoint or model.` };
    }
    const cleanTurns = (Array.isArray(messages) ? messages : [])
      .map((m) => {
        const text = String(m?.text ?? m?.content ?? '').trim();
        const role = (m?.role === 'model' || m?.role === 'assistant') ? 'assistant' : 'user';
        return text ? { role, content: text } : null;
      })
      .filter(Boolean);
    const mergedTurns = [];
    for (let i = 0; i < cleanTurns.length; i++) {
      const turn = cleanTurns[i];
      const prev = mergedTurns[mergedTurns.length - 1];
      if (prev && prev.role === turn.role) {
        prev.content += `\n\n${turn.content}`;
      } else {
        mergedTurns.push({ role: turn.role, content: turn.content });
      }
    }
    if (cfg.kind === 'anthropic') {
      while (mergedTurns.length > 0 && mergedTurns[0].role !== 'user') {
        mergedTurns.shift();
      }
    }
    if (mergedTurns.length === 0) {
      return { ok: false, status: 400, text: '', model: activeModel, error: 'Empty prompt messages.' };
    }
    if (wantJson && jsonHint) {
      for (let i = mergedTurns.length - 1; i >= 0; i--) {
        if (mergedTurns[i].role === 'user') {
          mergedTurns[i].content += `\n\n${jsonHint}`;
          break;
        }
      }
    }

    const RMH = (typeof window !== 'undefined' && window.RuleMasterHarness) || (typeof globalThis !== 'undefined' && globalThis.RuleMasterHarness) || null;
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const tId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      if (cfg.kind === 'anthropic') {
        const useForcedTool = Boolean(providerSchema && providerSchema.channel === 'forced_tool' && Array.isArray(providerSchema.tools) && providerSchema.tools.length > 0);
        const anthBody = {
          model: activeModel,
          max_tokens: 4096,
          temperature,
          system: sysText,
          messages: mergedTurns
        };
        if (useForcedTool) {
          anthBody.tools = providerSchema.tools;
          if (providerSchema.tool_choice) anthBody.tool_choice = providerSchema.tool_choice;
        }
        const resp = await fetch(activeEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
            'anthropic-dangerous-direct-browser-access': 'true'
          },
          body: JSON.stringify(anthBody),
          signal: controller ? controller.signal : undefined
        });
        if (!resp.ok) {
          const ej = await resp.json().catch(() => ({}));
          return { ok: false, status: resp.status, text: '', model: activeModel, error: ej?.error?.message || `HTTP ${resp.status}` };
        }
        const data = await resp.json();
        let text = '';
        if (useForcedTool && RMH && RMH.providers && typeof RMH.providers.extractAnthropicToolInput === 'function') {
          const extTool = RMH.providers.extractAnthropicToolInput(data);
          if (extTool && extTool.ok && extTool.data) text = JSON.stringify(extTool.data);
        }
        if (!text) {
          text = (Array.isArray(data?.content) ? data.content.filter(c => c && c.type === 'text').map(c => c.text).join('') : '').trim();
        }
        return { ok: Boolean(text), status: resp.status, text, model: activeModel, error: text ? '' : 'Empty Anthropic response' };
      }

      const headers = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      };
      if (cfg.id === 'openrouter') {
        headers['HTTP-Referer'] = 'https://dndtools35.local';
        const _orMeta = this._getAssistantMeta(null, { allowFallback: true });
        headers['X-Title'] = _orMeta.appTitle;
      }
      const sendOpenAi = async (rfObj) => fetch(activeEndpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: activeModel,
          temperature,
          ...(rfObj ? { response_format: rfObj } : {}),
          messages: [
            ...(sysText ? [{ role: 'system', content: sysText }] : []),
            ...mergedTurns
          ]
        }),
        signal: controller ? controller.signal : undefined
      });
      const useLadder = Boolean(wantJson && providerSchema && providerSchema.channel === 'ladder' && providerSchema.response_format);
      let resp = useLadder
        ? await sendOpenAi(providerSchema.response_format)
        : await sendOpenAi(wantJson ? { type: 'json_object' } : null);
      if (!resp.ok && resp.status === 400 && useLadder) {
        resp = await sendOpenAi({ type: 'json_object' });
      }
      if (!resp.ok && resp.status === 400 && wantJson) {
        resp = await sendOpenAi(null);
      }
      if (!resp.ok) {
        const ej = await resp.json().catch(() => ({}));
        return { ok: false, status: resp.status, text: '', model: activeModel, error: ej?.error?.message || `HTTP ${resp.status}` };
      }
      const data = await resp.json();
      const text = String(data?.choices?.[0]?.message?.content || '').trim();
      return { ok: Boolean(text), status: resp.status, text, model: activeModel, error: text ? '' : 'Empty provider response' };
    } catch (err) {
      return { ok: false, status: 0, text: '', model: activeModel, error: err?.name === 'AbortError' ? `Timeout (${timeoutMs}ms)` : (err?.message || 'Request failed') };
    } finally {
      if (tId) clearTimeout(tId);
    }
  },

  async _postExternalProviderV3Json(providerId, apiKey, userPrompt, { temperature = 0.1, timeoutMs = 22000, systemInstruction = null, model = null, endpoint = null } = {}) {
    return this._postExternalProviderRequest(providerId, apiKey, {
      systemPrompt: systemInstruction || this.getV3SystemInstruction(),
      messages: [{ role: 'user', content: userPrompt }],
      temperature,
      timeoutMs,
      model,
      endpoint,
      wantJson: true,
      jsonHint: 'Return ONLY raw valid JSON matching {"entries":[...]}. No markdown fences.'
    });
  },

  OGL_FEW_SHOT_V3_BANK: [
    {
      bp: 'spell', subsys: 'spell', kw: ['spell', 'ac', 'deflection', 'shield', 'resistance', 'save'],
      sample: { schemaVersion: 3, id: 'spl-shield-of-faith', blueprint: 'spell', name: 'Shield of Faith', type: 'Spell', spell: { system: 'spell', school: 'Abjuration', components: ['V', 'S', 'M'], classLevels: [{ class: 'Cleric', level: 1 }] }, delivery: { action: 'Standard', range: 'Touch', save: { type: 'Will', effect: 'Negates (harmless)' }, spellResistance: 'Yes (harmless)' }, lifecycle: { usage: { mode: 'spellSlot', slotLevel: 1 }, duration: 'min', durationText: '1 min./level' }, effects: [{ type: 'stat', targets: ['ac.deflection'], mode: 'formula', formula: '2 + min(3, floor(@cl / 6))', btype: 'Deflection' }] }
    },
    {
      bp: 'class', subsys: 'class', kw: ['class', 'prestige', 'hitdie', 'bab', 'saves', 'levels', 'progression'],
      sample: { schemaVersion: 3, id: 'cls-duelist', blueprint: 'class', name: 'Duelist', type: 'Class', progression: { mode: 'prestige', maxLevel: 10, hitDie: 'd10', bab: 'good', goodSaves: ['ref'], saves: { fort: 'poor', ref: 'good', will: 'poor' }, skillPointsPerLevel: 4, classSkills: ['tumble', 'balance', 'bluff'], levels: [{ level: 1, features: [{ name: 'Canny Defense (Ex)' }] }, { level: 2, features: [{ name: 'Improved Reaction +2 (Ex)' }] }] }, effects: [] }
    },
    {
      bp: 'domain', subsys: 'domain', kw: ['domain', 'cleric', 'spellladder', 'grantedpower'],
      sample: { schemaVersion: 3, id: 'dom-fire', blueprint: 'domain', name: 'Fire', type: 'Domain', grants: { grantedPower: { name: 'Turn or Destroy Water / Rebuke Fire', text: 'Turn or destroy water creatures as a good cleric turns undead, or rebuke/command fire creatures.', usage: { mode: 'perDay', uses: 3 } }, spellLadder: [{ level: 1, spell: 'Burning Hands' }, { level: 2, spell: 'Produce Flame' }, { level: 3, spell: 'Resist Energy' }, { level: 4, spell: 'Wall of Fire' }, { level: 5, spell: 'Fire Shield' }, { level: 6, spell: 'Fire Seeds' }, { level: 7, spell: 'Fire Storm' }, { level: 8, spell: 'Incendiary Cloud' }, { level: 9, spell: 'Elemental Swarm' }] }, effects: [] }
    },
    {
      bp: 'wondrous', subsys: 'wondrous', kw: ['wondrous', 'item', 'ring', 'cloak', 'boots', 'slot', 'price', 'resistance', 'save'],
      sample: { schemaVersion: 3, id: 'mi-cloak-of-resistance-2', blueprint: 'wondrous', name: 'Cloak of Resistance +2', type: 'MagicItem', item: { subtype: 'Wondrous', slot: 'Shoulders', price: 4000, casterLevel: 5, consumable: false }, effects: [{ type: 'stat', targets: ['save.all'], mode: 'flat', value: 2, btype: 'Resistance' }] }
    },
    {
      bp: 'weapon', subsys: 'weapon', kw: ['weapon', 'sword', 'dagger', 'hammer', 'whip', 'damage', 'crit'],
      sample: { schemaVersion: 3, id: 'wpn-longsword', blueprint: 'weapon', name: 'Longsword', type: 'Weapon', item: { subtype: 'Weapon', slot: 'Main Hand', price: 15, weight: 4, consumable: false }, weapon: { category: 'Martial', handedness: 'One-Handed', damageDice: '1d8', dmgType: 'Slashing', baseCritRange: 19, critMultiplier: 2 }, effects: [] }
    },
    {
      bp: 'armor', subsys: 'armor', kw: ['armor', 'shield', 'plate', 'ac', 'acp', 'asf'],
      sample: { schemaVersion: 3, id: 'arm-chain-shirt', blueprint: 'armor', name: 'Chain Shirt', type: 'Armor', item: { subtype: 'Armor', slot: 'Body', price: 100, weight: 25, consumable: false }, armor: { armorType: 'Light', armorBonus: 4, maxDex: 4, armorCheckPenalty: -2, arcaneSpellFailure: 20, speed: 30 }, effects: [] }
    },
    {
      bp: 'item_mod', subsys: 'item_mod', kw: ['item_mod', 'enhancement', 'crystal', 'material', 'property', 'plus'],
      sample: { schemaVersion: 3, id: 'mod-flaming', blueprint: 'item_mod', name: 'Flaming', type: 'Enhancement', itemModifier: { kind: 'enchantment', appliesTo: 'weapon', costMode: 'plus', enhancementIncrease: 1, flatGp: 0 }, effects: [{ type: 'roll', kind: 'Damage', count: 1, die: 'd6', flat: 0, dmgType: 'Fire', scaling: 'flat' }] }
    },
    {
      bp: 'feat', subsys: 'feat', kw: ['feat', 'swap', 'instead', 'save', 'when', 'raging', 'flanking', 'dr'],
      sample: { schemaVersion: 3, id: 'feat-insightful-reflexes', blueprint: 'feat', name: 'Insightful Reflexes', type: 'Feat', prereq: '-', effects: [{ type: 'stat', mode: 'replaceStat', swapTarget: 'save.ref.abilityMod', targets: ['save.ref.abilityMod'], subOp: 'replace', fromStat: 'dex', toStat: 'int', swapScope: 'all', btype: 'Untyped' }] }
    },
    {
      bp: 'spell', subsys: 'maneuver', kw: ['maneuver', 'stance', 'strike', 'boost', 'counter', 'discipline'],
      sample: { schemaVersion: 3, id: 'man-punishing-stance', blueprint: 'spell', name: 'Punishing Stance', type: 'Stance', spell: { system: 'maneuver', maneuverType: 'Stance', discipline: 'Iron Heart', level: 1 }, delivery: { action: 'Swift', range: 'Personal' }, lifecycle: { usage: { mode: 'perEncounter', uses: 1 }, duration: 'perm' }, effects: [{ type: 'roll', kind: 'Damage', count: 1, die: 'd6', flat: 0, dmgType: 'Untyped', scaling: 'flat', combatScope: 'melee' }, { type: 'stat', targets: ['ac.total'], mode: 'flat', value: -2, btype: 'Penalty' }] }
    },
    {
      bp: 'spell', subsys: 'psionic', kw: ['power', 'psionic', 'pp', 'augment', 'vigor', 'temp hp'],
      sample: { schemaVersion: 3, id: 'pwr-vigor', blueprint: 'spell', name: 'Vigor', type: 'Power', spell: { system: 'psionic', discipline: 'Psychometabolism', level: 1, ppCost: 1, augmentable: true }, delivery: { action: 'Standard', range: 'Personal' }, effects: [{ type: 'roll', kind: 'Temp HP', count: 5, die: 'flat', flat: 0, dmgType: 'Untyped', scaling: 'perVar', varKey: 'augment_pp', per: 1 }] }
    },
    {
      bp: 'race', subsys: 'race', kw: ['race', 'template', 'darkvision', 'speed', 'size', 'ability'],
      sample: { schemaVersion: 3, id: 'race-dwarf', blueprint: 'race', name: 'Dwarf', type: 'Race', race: { kind: 'race', size: 'Medium', speed: 20, favoredClass: 'Fighter', levelAdjustment: 0 }, effects: [{ type: 'stat', targets: ['con'], mode: 'flat', value: 2, btype: 'Racial' }, { type: 'stat', targets: ['cha'], mode: 'flat', value: -2, btype: 'Racial' }, { type: 'defense', mode: 'Sense / Movement', what: 'Darkvision 60 ft.' }] }
    },
    {
      bp: 'monster', subsys: 'monster', kw: ['monster', 'hd', 'cr', 'ac', 'attacks', 'sr'],
      sample: { schemaVersion: 3, id: 'mst-ogre', blueprint: 'monster', name: 'Ogre', type: 'Monster', monster: { size: 'Large', creatureType: 'Giant', cr: '3', hitDice: '4d8+11', hdCount: 4, hdDie: 8, hdBonus: 11, hp: 29, init: -1, speeds: { land: 30 }, ac: { total: 16, touch: 8, flatFooted: 16, naturalArmor: 5 }, bab: 3, grapple: 12, abilities: { str: 21, dex: 8, con: 15, int: 6, wis: 10, cha: 7 }, saves: { fort: 6, ref: 0, will: 1 }, attacks: [{ name: 'Greatclub', bonus: 8, damage: '2d8+7' }], specialAbilities: [] }, effects: [] }
    }
  ],

  selectFewShotV3Examples(query, effectiveCategory, limit = 2) {
    const bp = this._mapCategoryToBlueprint(effectiveCategory || 'feat');
    const catLow = String(effectiveCategory || '').toLowerCase();
    const qWords = String(query || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 3);
    const subHint = /maneuver|stance/.test(catLow) ? 'maneuver'
      : (/power|psionic/.test(catLow) ? 'psionic'
      : (/soulmeld|vestige|mystery|utterance|invocation/.test(catLow) ? catLow : bp));

    const scored = this.OGL_FEW_SHOT_V3_BANK.map((ex) => {
      let score = 0;
      if (ex.subsys === subHint) score += 12;
      else if (ex.bp === bp) score += 6;
      for (const w of qWords) {
        if (ex.kw.some(k => k.includes(w) || w.includes(k))) score += 2;
      }
      return { score, sample: ex.sample };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored.filter(s => s.score > 0).slice(0, limit).map(s => s.sample);
  },

  _enforceCategoryChassis(entry, effectiveCategory) {
    if (!entry || typeof entry !== 'object') return entry;
    const catLow = String(effectiveCategory || '').toLowerCase().trim();
    const isExplicitCat = Boolean(catLow && catLow !== 'all' && catLow !== 'auto');
    const bp = isExplicitCat ? this._mapCategoryToBlueprint(catLow) : String(entry.blueprint || '').toLowerCase();

    if (isExplicitCat && (bp === 'wondrous' || bp === 'weapon' || bp === 'armor' || bp === 'item_mod')) {
      if (!entry.blueprint || entry.blueprint === 'feat') {
        entry.blueprint = bp;
      }
      if (!entry.type || /^feat$/i.test(String(entry.type).trim())) {
        entry.type = bp === 'weapon' ? 'Weapon'
          : (bp === 'armor' ? (catLow === 'shield' ? 'Shield' : 'Armor')
          : (bp === 'item_mod' ? 'Enhancement' : 'Wondrous Item'));
      }
    }
    if (isExplicitCat && bp === 'buff') {
      if (!entry.blueprint || entry.blueprint === 'feat') {
        entry.blueprint = 'buff';
      }
      if (!entry.type || /^feat$/i.test(String(entry.type).trim())) {
        entry.type = catLow === 'condition' ? 'Condition' : 'Buff';
      }
    }

    if (bp === 'spell') {
      const subsys = /maneuver|stance/.test(catLow) ? 'maneuver'
        : (/power|psionic/.test(catLow) ? 'psionic'
        : (/soulmeld/.test(catLow) ? 'soulmeld'
        : (/mystery/.test(catLow) ? 'mystery'
        : (/utterance/.test(catLow) ? 'utterance'
        : (/vestige/.test(catLow) ? 'vestige'
        : (catLow.includes('invocation') ? 'invocation' : null))))));
      if (subsys) {
        if (!entry.spell || typeof entry.spell !== 'object') entry.spell = {};
        entry.spell.system = subsys;
        if (!entry.type) {
          const SUBSYS_TYPES = {
            maneuver: catLow.includes('stance') ? 'Stance' : 'Maneuver',
            psionic: 'Power',
            soulmeld: 'Soulmeld',
            mystery: 'Mystery',
            utterance: 'Utterance',
            vestige: 'Vestige',
            invocation: 'Invocation'
          };
          entry.type = SUBSYS_TYPES[subsys] || 'Spell';
        }
      } else {
        if (!entry.spell || typeof entry.spell !== 'object') entry.spell = { system: 'spell' };
        else if (!entry.spell.system) entry.spell.system = 'spell';
        if (!entry.type || !String(entry.type).toLowerCase().includes('spell')) {
          entry.type = 'Spell';
        }
      }
    }

    if (bp === 'race') {
      if (!entry.blueprint || entry.blueprint === 'feat') entry.blueprint = 'race';
      if (!entry.type || /^feat$/i.test(String(entry.type).trim())) {
        entry.type = catLow === 'template' ? 'Template' : 'Race';
      }
      if (!entry.text) {
        entry.text = entry.benefit || entry.shortDescription || entry.description || `${entry.name || 'Race'} (${entry.size || 'Medium'} race)`;
      }
      if (!entry.description && (entry.text || entry.benefit)) entry.description = entry.text || entry.benefit;
      if (!entry.race || typeof entry.race !== 'object') {
        entry.race = {
          kind: catLow === 'template' ? 'template' : 'race',
          size: entry.size || 'Medium',
          speed: Number(entry.baseSpeed) || 30,
          favoredClass: entry.favoredClass || 'Any',
          levelAdjustment: Number(entry.levelAdjustment) || 0
        };
      }
    }

    if (bp === 'domain') {
      if (!entry.blueprint || entry.blueprint === 'feat') entry.blueprint = 'domain';
      if (!entry.type || /^feat$/i.test(String(entry.type).trim())) entry.type = 'Domain';
      if (!entry.grants || typeof entry.grants !== 'object') entry.grants = {};
      if (!entry.grants.grantedPower || typeof entry.grants.grantedPower !== 'object') {
        entry.grants.grantedPower = {
          name: `${String(entry.name || 'Custom').replace(/\s+Domain$/i, '').trim()} Domain Power`,
          text: entry.text || entry.benefit || '',
          usage: { mode: 'passive' }
        };
      }
      if (!Array.isArray(entry.grants.spellLadder)) entry.grants.spellLadder = [];
    }

    if (bp === 'deity') {
      if (!entry.blueprint || entry.blueprint === 'feat') entry.blueprint = 'deity';
      if (!entry.type || /^feat$/i.test(String(entry.type).trim())) entry.type = 'Deity';
      if (!entry.grants || typeof entry.grants !== 'object') entry.grants = {};
      if (entry.alignment && !entry.grants.alignment) entry.grants.alignment = entry.alignment;
      if (entry.grants.alignment && !entry.alignment) entry.alignment = entry.grants.alignment;
      if (entry.favoredWeapon && !entry.grants.favoredWeapon) entry.grants.favoredWeapon = entry.favoredWeapon;
      if (entry.grants.favoredWeapon && !entry.favoredWeapon) entry.favoredWeapon = entry.grants.favoredWeapon;
      if (entry.portfolio && !entry.grants.portfolio) entry.grants.portfolio = entry.portfolio;
      if (entry.grants.portfolio && !entry.portfolio) entry.portfolio = entry.grants.portfolio;
      if (Array.isArray(entry.domains) && entry.domains.length > 0 && !Array.isArray(entry.grants.domains)) {
        entry.grants.domains = entry.domains.map(d => {
          const nm = typeof d === 'string' ? d.trim() : String((d && d.name) || '').trim();
          const sl = nm.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
          return { kind: 'ref', name: nm, refId: sl ? `dom-${sl}` : '' };
        }).filter(x => x.name);
      } else if (Array.isArray(entry.grants.domains) && entry.grants.domains.length > 0 && !Array.isArray(entry.domains)) {
        entry.domains = entry.grants.domains.map(d => typeof d === 'string' ? d : (d && d.name)).filter(Boolean);
      }
    }

    if (bp === 'class') {
      if (!entry.progression || typeof entry.progression !== 'object') entry.progression = {};
      const p = entry.progression;
      if (!p.hitDie && entry.hd) p.hitDie = typeof entry.hd === 'number' ? `d${entry.hd}` : String(entry.hd);
      if (typeof p.hitDie === 'string' && /^d\d+$/i.test(p.hitDie)) {
        p.hitDie = Number(p.hitDie.slice(1));
      }
      if (!p.bab && entry.bab) p.bab = entry.bab;
      if (!p.saves && Array.isArray(p.goodSaves)) {
        const gs = new Set(p.goodSaves.map(s => String(s).toLowerCase()));
        p.saves = {
          fort: gs.has('fort') ? 'good' : 'poor',
          ref: gs.has('ref') ? 'good' : 'poor',
          will: gs.has('will') ? 'good' : 'poor'
        };
      }
      if (!Array.isArray(p.levels) && Array.isArray(entry.levels)) p.levels = entry.levels;
    }

    if ((bp === 'wondrous' || bp === 'weapon' || bp === 'armor') && (!entry.item || typeof entry.item !== 'object')) {
      entry.item = {
        subtype: bp === 'weapon' ? 'Weapon' : (bp === 'armor' ? 'Armor' : 'Wondrous'),
        slot: entry.slot || 'Slotless',
        price: Number(entry.priceGp || entry.cost || 0) || 0,
        consumable: false
      };
    }
    return entry;
  },

  async _callV3AiProvider({ provider = null, model = null, apiKey, promptText, systemInstruction = null, blueprint = null, schema = null, temperature = 0.1, timeoutMs = 22000, useSchema = false, useGoogleSearch = false, taskType = 'IMPORT_BATCH' } = {}) {
    const activeProvider = provider || this.detectProviderFromKey(apiKey);
    // External low-TPM providers keep compact blueprint-scoped micro-prompts;
    // Gemini ALWAYS receives the full constant V3 + 12-blueprint chassis contract (10/10 benchmark accuracy + Implicit Cache).
    const resolvedSys = systemInstruction || (activeProvider === 'gemini'
      ? this.getV3SystemInstruction()
      : (blueprint ? this.getSystemInstructionForBlueprint(blueprint) : null));
    const resolvedSchema = schema || (useSchema && blueprint ? this.getSchemaForBlueprint(blueprint) : null);
    if (activeProvider !== 'gemini') {
      const ext = await this._postExternalProviderV3Json(activeProvider, apiKey, promptText, {
        temperature,
        timeoutMs,
        systemInstruction: resolvedSys,
        model
      });
      return {
        ok: ext.ok,
        status: ext.status,
        text: ext.text,
        model: ext.model,
        grounded: false,
        error: ext.error,
        retired: false
      };
    }
    const resp = await this._postGeminiV3Json(model, apiKey, promptText, {
      temperature,
      timeoutMs,
      useSchema,
      schema: resolvedSchema,
      systemInstruction: resolvedSys,
      useGoogleSearch,
      taskType
    });
    if (resp.ok) {
      const data = await resp.json();
      const parts = Array.isArray(data?.candidates?.[0]?.content?.parts) ? data.candidates[0].content.parts : [];
      const text = parts.filter(p => p && !p.thought && typeof p.text === 'string').map(p => p.text).join('').trim();
      const gm = data?.candidates?.[0]?.groundingMetadata;
      const grounded = Boolean(gm && ((Array.isArray(gm.groundingChunks) && gm.groundingChunks.length > 0) || (Array.isArray(gm.webSearchQueries) && gm.webSearchQueries.length > 0)));
      return { ok: Boolean(text), status: resp.status, text, model, grounded, error: text ? '' : 'Empty Gemini response', retired: false };
    }
    const errJson = await resp.json().catch(() => ({}));
    const msg = errJson.error?.message || `HTTP ${resp.status} (${model})`;
    const retired = this.isGeminiModelRetiredError(resp.status, msg);
    if (retired) this.markGeminiModelRetired(model);
    return { ok: false, status: resp.status, text: '', model, error: msg, retired };
  },

  getTavilyApiKey() {
    try {
      if (typeof localStorage === 'undefined') return '';
      return (localStorage.getItem(this.TAVILY_STORAGE_KEY) || '').trim();
    } catch (err) {
      return '';
    }
  },

  setTavilyApiKey(key) {
    try {
      if (typeof localStorage !== 'undefined') {
        const clean = String(key || '').trim();
        if (!clean) localStorage.removeItem(this.TAVILY_STORAGE_KEY);
        else localStorage.setItem(this.TAVILY_STORAGE_KEY, clean);
      }
    } catch (err) {
      if (typeof reportError === 'function') reportError('rule_master:setTavilyApiKey', err);
    }
    this.updateApiKeyUi();
  },

  async clearTavilyApiKey() {
    if ((await DnDUI.confirm('Are you sure you want to remove the Tavily Web Search API key from local storage?', { tone: 'danger' }))) {
      this.setTavilyApiKey('');
    }
  },

  // ====================================================
  // CANONICAL D&D 3.5E LOCAL COMPENDIUM & TYPO RESOLVER
  // Prevents LLM hallucinations for misspelled or iconic rules
  // ====================================================
  canonicalDictionary: {
    // Aliases & Typo mappings
    'clave': 'cleave',
    'cleav': 'cleave',
    'cleve': 'cleave',
    'gret cleve': 'great cleave',
    'great cleve': 'great cleave',
    'power atac': 'power attack',
    'power atack': 'power attack',
    'finesse': 'weapon finesse',
    'weapon fines': 'weapon finesse',
    'shok trooper': 'shock trooper',
    'shock troper': 'shock trooper',
    'leap atac': 'leap attack',
    'shadow blad': 'shadow blade',
    'flometong': 'flametongue',
    'flametong': 'flametongue',
    'belt of batle': 'belt of battle',
    'boots of sped': 'boots of speed',
    'hast': 'haste',
    'moutain hamer': 'mountain hammer',
    'agile shiled fighter': 'agile shield fighter',
    'agile shield figther': 'agile shield fighter',

    // Canonical Name Aliases (resolved directly from Pure V3 SrdCompendium)
    'cleave': 'Cleave',
    'great cleave': 'Great Cleave',
    'power attack': 'Power Attack',
    'weapon finesse': 'Weapon Finesse',
    'shock trooper': 'Shock Trooper',
    'shadow blade': 'Shadow Blade',
    'leap attack': 'Leap Attack',
    'steadfast determination': 'Steadfast Determination',
    'agile shield fighter': 'Agile Shield Fighter',
    'haste': 'Haste',
    'mountain hammer': 'Mountain Hammer'
  },


  cleanArrow(str) {
    if (!str) return '';
    return String(str)
      .replace(/â†³/g, '')
      .replace(/â†’/g, '')
      .replace(/^[\u21B3\u2192\s\u00E2\u2020\u00B3\?]+\s*/, '')
      .replace(/Ä°/g, 'İ')
      .replace(/Ä±/g, 'ı')
      .replace(/ÅŸ/g, 'ş')
      .replace(/Åž/g, 'Ş')
      .replace(/Ã§/g, 'ç')
      .replace(/Ã‡/g, 'Ç')
      .replace(/Ã¶/g, 'ö')
      .replace(/Ã–/g, 'Ö')
      .replace(/Ã¼/g, 'ü')
      .replace(/Ãœ/g, 'Ü')
      .replace(/ÄŸ/g, 'ğ')
      .replace(/Äž/g, 'Ğ')
      .trim();
  },

  formatChildName(str) {
    const clean = this.cleanArrow(str);
    return clean ? `\u21B3 ${clean}` : '';
  },

  // Normalize any AI or raw payload object into Canonical V2 Entry (schemaVersion: 2)
  normalizeEntry(raw, isRowArray = false) {
    if (!raw) return null;

    if (isRowArray && Array.isArray(raw)) {
      if (typeof window !== 'undefined' && window.SchemaMigrator && typeof window.SchemaMigrator.convertRowArrayToV2 === 'function') {
        return this.ensureV2(window.SchemaMigrator.convertRowArrayToV2(raw));
      }
      const cleanName = this.capitalizeTitle(this.cleanArrow(String(raw[0] || '').trim()));
      const normType = this.capitalizeIdentifier(String(raw[1] || 'Feat').trim());
      const diceStr = String(raw[24] || '').trim();
      const rowEffects = [];
      if (diceStr) {
        const dm = diceStr.match(/^(\d+)d(\d+)(?:\s*([+-]\s*\d+))?$/i);
        if (dm) {
          rowEffects.push({
            type: 'roll',
            kind: 'Damage',
            count: parseInt(dm[1], 10) || 1,
            die: `d${parseInt(dm[2], 10) || 6}`,
            flat: dm[3] ? parseInt(dm[3].replace(/\s+/g, ''), 10) || 0 : 0,
            dmgType: 'Untyped',
            scaling: 'flat'
          });
        } else {
          rowEffects.push({ type: 'roll', kind: 'Damage', formula: diceStr, dmgType: 'Untyped', scaling: 'flat' });
        }
      }
        const _defSrcRm = this._getRuleMasterProfile(null, { allowFallback: true });
        return this.ensureV2({
        schemaVersion: 3,
        name: cleanName,
        type: normType,
        slot: this.capitalizeIdentifier(String(raw[2] || 'None').trim()),
        source: String(raw[4] || (_defSrcRm ? _defSrcRm.defaultSource : 'Core')).trim(),
        benefit: String(raw[5] || '').trim(),
        description: String(raw[5] || '').trim(),
        text: String(raw[5] || '').trim(),
        scope: this.capitalizeIdentifier(String(raw[7] || 'None / General').trim()),
        action: String(raw[25] || 'Passive').trim(),
        actionType: this.deriveActionType(raw[25], normType).toLowerCase(),
        duration: String(raw[26] || 'Continuous').trim(),
        weight: Number(raw[27]) || 0,
        cost: Number(raw[28]) || 0,
        effects: rowEffects,
        powers: [],
        choices: [],
        modes: []
      });
    }

    const cloned = JSON.parse(JSON.stringify(raw));
    if (cloned.name) {
      cloned.name = this.standardizeName(this.cleanArrow(cloned.name), cloned.category || cloned.type || '');
    }

    let res = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.sanitizeV3Entry === 'function')
      ? RuleEngine.sanitizeV3Entry(cloned)
      : this.ensureV2(cloned);

    if (res && res.name) {
      res.name = this.standardizeName(this.cleanArrow(res.name), res.category || res.type || '');
    }

    if (cloned.type === 'Deity' || res.blueprint === 'deity' || cloned.domains || cloned.portfolio || cloned.rank) {
      res.type = 'Deity';
      res.blueprint = 'deity';
      if (cloned.favoredWeapon && !res.favoredWeapon) res.favoredWeapon = cloned.favoredWeapon;
      if (!res.favoredWeapon && typeof cloned.weapon === 'string' && cloned.weapon.trim()) res.favoredWeapon = cloned.weapon.trim();
      if (typeof res.weapon === 'string') delete res.weapon;
      if (res.favoredWeapon) {
        res.grants = Object.assign({}, res.grants || {}, { favoredWeapon: res.favoredWeapon });
      }
      if (cloned.domains && !res.domains) res.domains = cloned.domains;
      if (!Array.isArray(res.domains) && res.grants && Array.isArray(res.grants.domains)) {
        res.domains = res.grants.domains.map(d => typeof d === 'string' ? d : (d && d.name) || '').filter(Boolean);
      }
      if (!Array.isArray(res.domains)) res.domains = [];
      res.alignment = res.alignment || cloned.alignment || 'Any';
      if (cloned.rank && !res.rank) res.rank = cloned.rank;
      if (cloned.portfolio && !res.portfolio) res.portfolio = cloned.portfolio;
      if (cloned.title && !res.title) res.title = cloned.title;
      if (cloned.icon && !res.icon) res.icon = cloned.icon;
      if (cloned.symbol && !res.symbol) res.symbol = cloned.symbol;
      if (cloned.category && !res.category) res.category = cloned.category;
      if (cloned.source && !res.source) res.source = cloned.source;
      if (cloned.description && !res.description) res.description = cloned.description;
    }

    if (cloned.type === 'Domain' || res.blueprint === 'domain' || (cloned.category && String(cloned.category).toLowerCase().includes('domain'))) {
      res.type = 'Domain';
      res.blueprint = 'domain';
      res.category = cloned.category || res.category || 'Cleric Domain';
      res.source = cloned.source || res.source || 'Spell Compendium';

      const gpFromV3 = res.grants && res.grants.grantedPower;
      if (cloned.grantedPower && typeof cloned.grantedPower === 'object') {
        res.grantedPower = {
          description: cloned.grantedPower.description || (gpFromV3 && gpFromV3.text) || cloned.description || '',
          classSkills: Array.isArray(cloned.grantedPower.classSkills) ? cloned.grantedPower.classSkills : ((gpFromV3 && gpFromV3.classSkills) || []),
          grantedFeats: Array.isArray(cloned.grantedPower.grantedFeats) ? cloned.grantedPower.grantedFeats : ((gpFromV3 && gpFromV3.grantedFeats) || []),
          spellLikeAbilities: Array.isArray(cloned.grantedPower.spellLikeAbilities) ? cloned.grantedPower.spellLikeAbilities : ((gpFromV3 && gpFromV3.spellLikeAbilities) || [])
        };
      } else {
        const descStr = typeof cloned.grantedPower === 'string'
          ? cloned.grantedPower
          : ((gpFromV3 && gpFromV3.text) || cloned.description || (typeof res.text === 'string' ? res.text : '') || '');
        res.grantedPower = {
          description: descStr,
          classSkills: (gpFromV3 && Array.isArray(gpFromV3.classSkills)) ? gpFromV3.classSkills : [],
          grantedFeats: (gpFromV3 && Array.isArray(gpFromV3.grantedFeats)) ? gpFromV3.grantedFeats : [],
          spellLikeAbilities: (gpFromV3 && Array.isArray(gpFromV3.spellLikeAbilities)) ? gpFromV3.spellLikeAbilities : []
        };
      }

      const ladder = (res.grants && Array.isArray(res.grants.spellLadder) && res.grants.spellLadder.length)
        ? res.grants.spellLadder
        : (Array.isArray(cloned.spells) ? cloned.spells : (Array.isArray(cloned.domainSpells) ? cloned.domainSpells : []));
      res.spells = ladder.map((s, idx) => {
        const lvl = Number(s && s.level) || (idx + 1);
        const name = String((s && (s.spell || s.name)) || '').trim();
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        return { level: lvl, id: (s && (s.refId || s.id)) || (slug ? `spl-${slug}` : `spl-unknown-${lvl}`), name };
      });
      if (!res.grants || typeof res.grants !== 'object') res.grants = {};
      if (!Array.isArray(res.grants.spellLadder) || res.grants.spellLadder.length === 0) {
        res.grants.spellLadder = res.spells.map(s => ({ level: s.level, spell: s.name, refId: s.id }));
      }
      if (!res.grants.grantedPower) {
        res.grants.grantedPower = {
          name: `${res.name.replace(/\s+Domain$/i, '')} Domain Power`,
          text: res.grantedPower.description || '',
          usage: { mode: 'passive' }
        };
      }
      res.requiredAlignment = Array.isArray(cloned.requiredAlignment) ? cloned.requiredAlignment : [];
      if (cloned.description && !res.description) res.description = cloned.description;
      if (!res.id || res.id.startsWith('entry_')) {
        const domSlug = (res.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        res.id = `dom-${domSlug}`;
      }
      delete res.modifiers;
      delete res.damageParts;
    }

    if (res && res.spell && Array.isArray(res.spell.classLevels)) {
      res.spell.classLevels = this._dedupeSpellClassLevels(res.spell.classLevels);
    }

    return res;
  },

  // Dynamic Targeted AI Prompt Builder (Category-Specific Micro-Prompts & Pure Canonical V3 Schema)
  buildTargetedAiPrompt(cleanQuery, effectiveCategory, explicitRsId = null) {
    const _rm = this._getRuleMasterProfile(explicitRsId);
    const _rsId = this._resolveRulesetId(explicitRsId);
    const _CAT_ALIAS = {
      'effect': 'condition',
      'prestige class': 'class', 'base class': 'class', 'variant class': 'class', 'archetype': 'class',
      'cleric domain': 'domain',
      'class feature': 'feat', 'class ability': 'feat', 'skill trick': 'feat', 'trait': 'feat', 'drawback': 'feat', 'flaw': 'feat', 'spell / feat / item': 'feat',
      'hex': 'feat', 'discovery': 'feat', 'rage power': 'feat', 'revelation': 'feat', 'mercy': 'feat', 'rogue talent': 'feat',
      'rod': 'magic item', 'staff': 'magic item', 'wondrous': 'magic item', 'item': 'magic item',
      'animal companion': 'monster', 'familiar': 'monster', 'companion': 'monster', 'creature': 'monster', 'npc': 'monster',
      'pact magic': 'vestige', 'incarnum': 'soulmeld', 'shadow magic': 'mystery', 'truenaming': 'utterance',
      'psionic': 'power', 'psionics': 'power', 'psionic power': 'power', 'warlock invocation': 'invocation', 'stance': 'maneuver'
    };
    const rawCat = String(effectiveCategory || 'ALL').trim().toLowerCase();
    const cat = _CAT_ALIAS[rawCat] || rawCat;
    const _bannedCats = new Set(Array.isArray(_rm.bannedCategories) ? _rm.bannedCategories : []);
    if (_bannedCats.has(cat)) {
      throw new Error(`Category "${effectiveCategory || cat}" is not available in the ${_rm.edition} (${_rsId}) ruleset.`);
    }
    const _p = {
      edition: _rm.edition,
      official: _rm.official,
      officialLow: _rm.officialLow,
      rulesetLine: _rm.rulesetJsonFragment,
      sourceHint: _rm.sourceHint,
      defaultSource: _rm.defaultSource,
      classSourceHint: _rm.classSourceHint,
      classSkills: _rm.classSkillsExample,
      monsterCombatField: _rm.monsterCombatField,
      monsterCombatNote: _rm.monsterCombatNote,
      books: _rm.books
    };
    const isCustomFreeText = (typeof this._isHomebrewRulePrompt === 'function' && this._isHomebrewRulePrompt(cleanQuery))
      || String(cleanQuery || '').length > 100
      || String(cleanQuery || '').includes('\n');
    const customFreeTextHeader = isCustomFreeText
      ? `CUSTOM / FREE-TEXT INPUT RULE (HIGHEST PRIORITY): The user provided a custom, homebrew, or pasted free-text rule description. Preserve the user's exact rule name and concept (fix only obvious typos in body prose if needed; NEVER rename or substitute it with a different official sourcebook entry), set "source" to "Custom / Homebrew" unless an explicit ${_p.sourceHint} appears in the text, and faithfully encode every described mechanic in Pure Canonical V3.\n\n`
      : '';
    const corePrompt = (() => {
    // 1. DEITY / DRACONIC PATRON / CULT POWER / PHILOSOPHY
    if (cat === 'deity' || cat === 'god' || cat === 'patron') {
      return `You are an expert ${_p.edition} Lore & Faith Architect (${_p.books.deity}).
Target query: "${cleanQuery}" (Category: "Deity / Patron").

CRITICAL RULE: NEVER return an empty entries array! Always return 1 complete Pure Canonical V3 Deity/Patron entry in "entries". Infer exact ${_p.edition} Alignment, Favored Weapon, Rank, Icon, Portfolio, and 3 to 5 official Cleric Domains if the figure is a Dragon, Archfiend, or campaign Patron.
NEVER include the 6-sided die emoji (U+1F3B2) anywhere. NEVER emit "modifiers" or "damageParts".

OUTPUT JSON SCHEMA (Pure Canonical V3):
{
  "entries": [
    {
      "schemaVersion": 3,${_p.rulesetLine}
      "id": "deity-unique-slug",
      "blueprint": "deity",
      "name": "${_p.official} Name",
      "type": "Deity",
      "title": "Official Epithets / Aliases",
      "category": "Pantheon / Classification",
      "icon": "🐉",
      "rank": "Greater Deity | Intermediate Deity | Lesser Deity | Demigod | Dragon Patron / Cult Power",
      "alignment": "Lawful Good | Chaotic Evil | Neutral Good | Lawful Evil | True Neutral | Any",
      "favoredWeapon": "Longsword",
      "domains": ["Chaos", "Destruction", "Dragon", "Evil", "Water"],
      "grants": {
        "favoredWeapon": "Longsword",
        "domains": [
          { "kind": "ref", "name": "Chaos", "refId": "dom-chaos" }
        ]
      },
      "portfolio": "Summary of portfolio",
      "symbol": "Holy or unholy symbol description",
      "source": "${_p.defaultSource}",
      "effects": [],
      "description": "Full official lore and description in English"
    }
  ]
}`;
    }

    // 2. DOMAIN / CLERIC DOMAIN
    if (cat === 'domain' || cat === 'cleric domain') {
      return `You are an expert ${_p.edition} Domain & Divine Magic Arbiter (${_p.books.domain}).
Target query: "${cleanQuery}" (Category: "Domain").

CRITICAL RULE: NEVER return an empty entries array! Return 1 complete Pure Canonical V3 Cleric Domain entry in "entries" with its full 1st–9th spell ladder and granted power mechanics.

Follow the ${_p.edition} RAW guardrails and Pure Canonical V3 mechanics contract in systemInstruction.

OUTPUT JSON SCHEMA (Pure Canonical V3):
{
  "entries": [
    {
      "schemaVersion": 3,${_p.rulesetLine}
      "id": "dom-unique-slug",
      "blueprint": "domain",
      "name": "${_p.official} Domain Name",
      "type": "Domain",
      "category": "Cleric Domain",
      "source": "${_p.defaultSource}",
      "text": "Full RAW granted power description in English",
      "description": "Full RAW granted power description in English",
      "requiredAlignment": [],
      "grants": {
        "grantedPower": {
          "name": "Domain Power Name",
          "text": "Full RAW granted power text in English",
          "classSkills": [],
          "grantedFeats": [],
          "spellLikeAbilities": [],
          "usage": { "mode": "passive" }
        },
        "spellLadder": [
          { "level": 1, "spell": "1st-level domain spell", "refId": "spl-1st-spell" },
          { "level": 2, "spell": "2nd-level domain spell", "refId": "spl-2nd-spell" },
          { "level": 3, "spell": "3rd-level domain spell", "refId": "spl-3rd-spell" },
          { "level": 4, "spell": "4th-level domain spell", "refId": "spl-4th-spell" },
          { "level": 5, "spell": "5th-level domain spell", "refId": "spl-5th-spell" },
          { "level": 6, "spell": "6th-level domain spell", "refId": "spl-6th-spell" },
          { "level": 7, "spell": "7th-level domain spell", "refId": "spl-7th-spell" },
          { "level": 8, "spell": "8th-level domain spell", "refId": "spl-8th-spell" },
          { "level": 9, "spell": "9th-level domain spell", "refId": "spl-9th-spell" }
        ]
      },
      "effects": []
    }
  ]
}`;
    }

    // 3. SPELL (Arcane / Divine)
    if (cat === 'spell') {
      const isHomebrewSpell = typeof this._isHomebrewRulePrompt === 'function' && this._isHomebrewRulePrompt(cleanQuery);
      return `You are a master ${_p.edition} Rule Arbiter.
Target query: "${cleanQuery}" (Category: "Spell").

Follow the ${_p.edition} RAW guardrails and Pure Canonical V3 mechanics contract in systemInstruction.

SPELL V3 RULES:
1. ${isHomebrewSpell ? 'CUSTOM / HOMEBREW SPELL INPUT: The user provided a custom spell name and description. Keep the user\'s exact spell name (fix only obvious typos in body text if needed; NEVER rename or substitute it with a different official spell), set "source" to "Custom / Homebrew", and encode their described effect faithfully in Pure Canonical V3.' : `Consult ${_p.books.spell}. Correct misspellings to ${_p.officialLow} English names.`}
2. Put buff/debuff bonuses, defenses, or direct spell dice inside "effects" (and selectable cast variants inside "modes" or energy pickers inside "choices"). Purely narrative utility spells (like Teleport) keep "effects": [].
3. Populate ALL official "spell.classLevels", "spell.school", "spell.components", "delivery", and "lifecycle.usage": {"mode": "spellSlot", "slotLevel": <minLevel>} (NEVER emit legacy spellStats or "usage.mode": "atwill" for slotted spells).

OUTPUT JSON SCHEMA (Pure Canonical V3):
{
  "entries": [
    {
      "schemaVersion": 3,${_p.rulesetLine}
      "id": "spl-unique-slug",
      "blueprint": "spell",
      "name": "${_p.official} Name",
      "type": "Spell",
      "spell": {
        "system": "spell",
        "classLevels": [
          { "class": "Sorcerer", "level": 3 },
          { "class": "Wizard", "level": 3 }
        ],
        "school": "Evocation",
        "descriptors": [],
        "components": ["V", "S", "M"]
      },
      "delivery": {
        "action": "Standard",
        "castingTime": "1 standard action",
        "range": "Medium (100 ft. + 10 ft./level)",
        "area": "20-ft.-radius spread",
        "target": null,
        "attack": "none",
        "save": { "type": "Reflex", "effect": "Half" },
        "spellResistance": "Yes"
      },
      "lifecycle": {
        "usage": { "mode": "spellSlot", "slotLevel": 3 },
        "duration": "instant",
        "durationText": "Instantaneous",
        "dismissible": false
      },
      "choices": [],
      "effects": [],
      "modes": [],
      "source": "${_p.defaultSource}",
      "shortDescription": "Concise mechanical summary in English",
      "text": "Full official RAW description in English"
    }
  ]
}`;
    }

    // 3b. NON-SPELL SUBSYSTEMS (Psionic Power, Invocation, Vestige, Soulmeld, Mystery, Utterance)
    if (['power', 'psionic', 'psionic power', 'invocation', 'warlock invocation', 'vestige', 'soulmeld', 'mystery', 'utterance'].includes(cat)) {
      const sysKey = (cat === 'power' || cat === 'psionic' || cat === 'psionic power') ? 'psionic'
        : (cat.includes('invocation') ? 'invocation' : cat);
      return `You are a master D&D 3.5e Rule Arbiter.
Target query: "${cleanQuery}" (Category: "${effectiveCategory || sysKey}").

Follow the D&D 3.5e RAW guardrails and Pure Canonical V3 mechanics contract in systemInstruction.

SUBSYSTEM (${sysKey.toUpperCase()}) V3 RULES:
1. Consult Expanded Psionics Handbook, Complete Psionic, Complete Arcane, Dragon Magic, Tome of Magic, or Magic of Incarnum. Correct misspellings to official D&D 3.5e English names.
2. Always set "blueprint": "spell" and "spell": {"system": "${sysKey}", ...} using canonical subsystem keys (psionic: discipline/level/ppCost/augmentable; vestige: level/bindingDc/sign; soulmeld: chakraSlots/meldshaperList; mystery: tier/path/level; utterance: lexicon/level; invocation: grade/kind/effectiveLevel/school).
3. Encode passive/augmentable scaling using V3 "effects" (use "scaling": "perVar" with "varKey": "augment_pp" or "essentia" when augmentable). NEVER emit legacy modifiers or damageParts.

OUTPUT JSON SCHEMA (Pure Canonical V3):
{
  "entries": [
    {
      "schemaVersion": 3,
      "id": "${sysKey.slice(0, 3)}-unique-slug",
      "blueprint": "spell",
      "name": "Official 3.5e Name",
      "type": "${effectiveCategory || 'Power'}",
      "spell": {
        "system": "${sysKey}",
        "discipline": "Psychometabolism",
        "level": 2,
        "ppCost": 3,
        "augmentable": false,
        "descriptors": []
      },
      "delivery": {
        "action": "Standard",
        "range": "Personal",
        "area": null,
        "target": "You",
        "attack": "none",
        "spellResistance": "No"
      },
      "lifecycle": {
        "usage": { "mode": "spellSlot", "slotLevel": 2 },
        "duration": "round",
        "durationText": "1 round/level",
        "dismissible": false
      },
      "effects": [],
      "modes": [],
      "source": "Official 3.5e book and page",
      "shortDescription": "Concise mechanical summary in English",
      "text": "Full official RAW description in English"
    }
  ]
}`;
    }

    // 4. FEAT / HOMEBREW / SPECIAL ABILITY / RACIAL TRAIT / FLAW
    if (['feat', 'homebrew', 'boon', 'special ability', 'ability', 'racial trait', 'flaw', 'class bonus feat'].includes(cat)) {
      const isBoonQuery = cat === 'homebrew' || cat === 'boon' || /\b(boon|grant|custom)\b/i.test(cleanQuery) || /\bskill\s*:/i.test(cleanQuery) || /^[+-]\d+\s+[a-z]/i.test(cleanQuery) || (typeof this._isHomebrewRulePrompt === 'function' && this._isHomebrewRulePrompt(cleanQuery));
      return `You are a master ${_p.edition} Rule Arbiter & Pure Canonical V3 Architect.
Target query: "${cleanQuery}" (Category: "${effectiveCategory || 'Feat'}").

Follow the ${_p.edition} RAW guardrails and Pure Canonical V3 mechanics contract in systemInstruction.

FEAT / ABILITY / HOMEBREW V3 RULES:
1. Consult ${_p.books.feat}.
2. ${isBoonQuery ? 'THIS IS A HOMEBREW / CUSTOM GRANT REQUEST:' : 'If the query describes a Homebrew, Skill/Stat Grant, or custom feature:'} NEVER map it to an unrelated core feat. Build exact V3 "effects" / "powers" / "choices" / "modes" blocks for every benefit described.
3. For weapon/skill/school choice feats (e.g. Weapon Focus), emit "choices" + a "when" block using "wieldingChosenWeapon" or "castingChosenSchool". For ability substitutions (e.g. Zen Archery, Force of Personality, Intuitive Attack), emit a "stat" block with "mode": "replaceStat" and "swapScope". For activated breath weapons or per-day SLAs, emit "powers" (with "dcFormula", "save", "usage", and "effects").

OUTPUT JSON SCHEMA (Pure Canonical V3):
{
  "entries": [
    {
      "schemaVersion": 3,${_p.rulesetLine}
      "id": "feat-unique-slug",
      "blueprint": "feat",
      "name": "${_p.official} Name or Homebrew Title",
      "type": "${cat === 'special ability' || cat === 'ability' ? 'Special Ability' : (cat === 'flaw' ? 'Flaw' : (isBoonQuery ? 'Homebrew' : 'Feat'))}",
      "prereq": "Prerequisites or '-'",
      "benefit": "Concise mechanical summary in English",
      "normal": "What a character without this feat can do, or '-'",
      "special": "Special rules or '-'",
      "choices": [],
      "effects": [],
      "powers": [],
      "modes": [],
      "source": "${_p.defaultSource} or 'Homebrew / Campaign Grant'",
      "text": "Full official RAW or Homebrew description in English",
      "description": "Full official RAW or Homebrew description in English"
    }
  ]
}`;
    }

    // 5. WEAPON / ARMOR / SHIELD / WONDROUS ITEM / RING / MAGIC ITEM / EQUIPMENT
    if (['weapon', 'armor', 'shield', 'armor / shield', 'wondrous item', 'ring', 'magic item', 'item', 'equipment', 'potion', 'scroll', 'wand', 'consumable'].includes(cat)) {
      const bp = cat === 'weapon' ? 'weapon' : ((cat === 'armor' || cat === 'shield' || cat === 'armor / shield') ? 'armor' : 'wondrous');
      const isConsumableCat = ['potion', 'scroll', 'wand', 'consumable'].includes(cat);
      const itemSubtype = cat === 'weapon' ? 'Weapon'
        : ((cat === 'armor' || cat === 'shield' || cat === 'armor / shield') ? 'Armor'
        : (cat === 'potion' ? 'Potion / Oil'
        : (cat === 'scroll' ? 'Scroll'
        : (cat === 'wand' ? 'Wand'
        : (cat === 'consumable' ? 'Consumable' : 'Wondrous')))));
      const itemType = cat === 'weapon' ? 'Weapon'
        : (cat === 'shield' ? 'Shield'
        : ((cat === 'armor' || cat === 'armor / shield') ? 'Armor'
        : (cat === 'ring' ? 'Ring'
        : (cat === 'potion' ? 'Potion'
        : (cat === 'scroll' ? 'Scroll'
        : (cat === 'wand' ? 'Wand' : 'MagicItem'))))));
      return `You are a master ${_p.edition} Rule Arbiter.
Target query: "${cleanQuery}" (Category: "${effectiveCategory}").

Follow the ${_p.edition} RAW guardrails and Pure Canonical V3 mechanics contract in systemInstruction.

ITEM / EQUIPMENT V3 RULES:
1. Consult ${_p.books.item}. Correct misspellings to ${_p.officialLow} English names.
2. Always populate "item": {"subtype": "${itemSubtype}", "slot": "None", "consumable": ${isConsumableCat}, "price": 0, "casterLevel": 1} with canonical slot and gp price.
3. Weapon ("blueprint": "weapon"): populate "weapon": {"category": "Simple"|"Martial"|"Exotic", "handedness": "Unarmed"|"Light"|"One-Handed"|"Two-Handed"|"Ranged", "damageDice": "1d8", "dmgType": "Slashing", "baseCritRange": 19, "critMultiplier": 2, "rangeIncrement": null}; put extra magic riders in "effects" / "powers".
4. Armor / Shield ("blueprint": "armor"): populate "armor": {"armorType": "Light"|"Medium"|"Heavy"|"Shield", "armorBonus": 4, "maxDex": 4, "armorCheckPenalty": -2, "arcaneSpellFailure": 20, "speed": 30}; put special properties in "effects" / "powers".
5. Wondrous Items / Rings / Scrolls / Wands / Potions: put continuous bonuses in "effects" and activated abilities in "powers". NEVER emit "modifiers" or "damageParts".

OUTPUT JSON SCHEMA (Pure Canonical V3):
{
  "entries": [
    {
      "schemaVersion": 3,${_p.rulesetLine}
      "id": "${bp === 'weapon' ? 'wpn' : (bp === 'armor' ? 'arm' : 'mi')}-unique-slug",
      "blueprint": "${bp}",
      "name": "${_p.official} Name",
      "type": "${itemType}",
      "item": {
        "subtype": "${itemSubtype}",
        "slot": "Slotless",
        "consumable": ${isConsumableCat},
        "price": 0,
        "casterLevel": 1
      },
      "weapon": null,
      "armor": null,
      "choices": [],
      "effects": [],
      "powers": [],
      "modes": [],
      "source": "${_p.defaultSource}",
      "benefit": "Concise mechanical summary in English",
      "text": "Full official RAW description in English",
      "description": "Full official RAW description in English"
    }
  ]
}`;
    }

    // 5b. ITEM MODIFIER (Enhancement / Special Material / Augment Crystal)
    if (['item_mod', 'item modifier', 'enhancement', 'material', 'special material', 'augment crystal'].includes(cat)) {
      const modKind = cat.includes('material') ? 'material' : (cat.includes('crystal') ? 'crystal' : 'enchantment');
      return `You are a master ${_p.edition} Rule Arbiter.
Target query: "${cleanQuery}" (Category: "${effectiveCategory || 'Item Modifier'}").

Follow the ${_p.edition} RAW guardrails and Pure Canonical V3 mechanics contract in systemInstruction.

ITEM MODIFIER V3 RULES:
1. Consult ${_p.books.item_mod}.
2. Emit "blueprint": "item_mod" and "itemModifier": {"kind": "${modKind}", "appliesTo": "weapon"|"armor"|"shield", "costMode": "plus"|"gp", "enhancementIncrease": 1, "flatGp": 0} plus "effects" and "powers".

OUTPUT JSON SCHEMA (Pure Canonical V3):
{
  "entries": [
    {
      "schemaVersion": 3,${_p.rulesetLine}
      "id": "mod-unique-slug",
      "blueprint": "item_mod",
      "name": "${_p.official} Property Name",
      "type": "${modKind === 'crystal' ? 'Augment Crystal' : (modKind === 'material' ? 'Material' : 'Enhancement')}",
      "itemModifier": {
        "kind": "${modKind}",
        "appliesTo": "weapon",
        "costMode": "plus",
        "enhancementIncrease": 1,
        "flatGp": 0
      },
      "effects": [],
      "powers": [],
      "source": "${_p.defaultSource}",
      "text": "Full official RAW description in English"
    }
  ]
}`;
    }

    // 6. RACE / TEMPLATE
    if (cat === 'race' || cat === 'template') {
      return `You are a master ${_p.edition} Rule Arbiter.
Target query: "${cleanQuery}" (Category: "Race").

Follow the ${_p.edition} RAW guardrails and Pure Canonical V3 mechanics contract in systemInstruction.

RACE / TEMPLATE V3 RULES:
1. Consult ${_p.books.race}.
2. Put racial ability adjustments ("targets": ["dex"], "btype": "Racial"), skill bonuses, natural armor, Darkvision/Low-Light ("defense" mode "Sense / Movement"), immunities, resistances, and SLA resource pools inside "effects", and activated breath weapons / SLAs inside "powers".

OUTPUT JSON SCHEMA (Pure Canonical V3):
{
  "entries": [
    {
      "schemaVersion": 3,${_p.rulesetLine}
      "id": "race-unique-slug",
      "blueprint": "race",
      "name": "${_p.official} Name",
      "type": "${cat === 'template' ? 'Template' : 'Race'}",
      "size": "Medium",
      "baseSpeed": 30,
      "vision": "Normal",
      "favoredClass": "Any",${_rm.raceLevelAdjField}
      "race": {
        "kind": "${cat === 'template' ? 'template' : 'race'}",
        "size": "Medium",
        "speed": 30,
        "favoredClass": "Any"${_rm.raceInnerLevelAdjField}
      },
      "choices": [],
      "effects": [],
      "powers": [],
      "source": "${_p.defaultSource}",
      "benefit": "Concise summary of racial traits and ability modifiers",
      "text": "Full official RAW description and racial lore in English",
      "description": "Full official RAW description and racial lore in English"
    }
  ]
}`;
    }

    // 7. MANEUVER / STANCE
    if (cat === 'maneuver' || cat === 'stance') {
      return `You are a master D&D 3.5e Rule Arbiter.
Target query: "${cleanQuery}" (Category: "Maneuver / Stance").

Follow the D&D 3.5e RAW guardrails and Pure Canonical V3 mechanics contract in systemInstruction.

MANEUVER / STANCE V3 RULES:
1. Consult Tome of Battle: The Book of Nine Swords. Correct misspellings to official D&D 3.5e English names.
2. Put stance bonuses or strike extra damage dice ("roll" block) inside "effects". NEVER emit "modifiers" or "damageParts".

OUTPUT JSON SCHEMA (Pure Canonical V3):
{
  "entries": [
    {
      "schemaVersion": 3,
      "id": "man-unique-slug",
      "blueprint": "spell",
      "name": "Official 3.5e Name",
      "type": "${cat === 'stance' ? 'Stance' : 'Maneuver'}",
      "spell": {
        "system": "maneuver",
        "maneuverType": "${cat === 'stance' ? 'Stance' : 'Strike'}",
        "discipline": "Stone Dragon",
        "level": 1,
        "prereqManeuvers": 0,
        "descriptors": []
      },
      "delivery": {
        "action": "Standard",
        "range": "Melee",
        "attack": "melee"
      },
      "lifecycle": {
        "usage": { "mode": "perEncounter", "uses": 1 },
        "duration": "${cat === 'stance' ? 'perm' : 'inst'}",
        "durationText": "${cat === 'stance' ? 'Stance' : 'Instantaneous'}"
      },
      "prereq": "None",
      "effects": [],
      "modes": [],
      "source": "Tome of Battle p.XX",
      "benefit": "Concise mechanical summary in English",
      "text": "Full official RAW description in English",
      "description": "Full official RAW description in English"
    }
  ]
}`;
    }

    // 8a. BUFF (Positive Active Effect / Aura / Homebrew Buff)
    if (cat === 'buff') {
      return `You are a master ${_p.edition} Rule Arbiter.
Target query: "${cleanQuery}" (Category: "Buff").

Follow the ${_p.edition} RAW guardrails and Pure Canonical V3 mechanics contract in systemInstruction.

BUFF V3 RULES:
1. Encode positive bonuses using canonical V3 "stat" blocks with proper ${_p.edition} bonus types (${_rm.bonusTypesList}). Do NOT invent spell classLevels unless the query explicitly names a spell.
2. Include "lifecycle": { "duration", "durationText" } when a duration is described. Put defensive grants in "defense" blocks and triggered/activated extras in "powers[]". NEVER emit "modifiers".

OUTPUT JSON SCHEMA (Pure Canonical V3):
{
  "entries": [
    {
      "schemaVersion": 3,${_p.rulesetLine}
      "id": "buff-unique-slug",
      "blueprint": "buff",
      "name": "Official or Custom Buff Name",
      "type": "Buff",
      "effects": [
        { "type": "stat", "targets": ["atk.all"], "mode": "flat", "value": 2, "btype": "Morale" }
      ],
      "lifecycle": {
        "duration": "rounds",
        "durationText": "1 round/level"
      },
      "source": "Custom / Homebrew or cited ${_p.defaultSource}",
      "benefit": "Concise mechanical summary of active bonuses",
      "text": "Full rule description in English",
      "description": "Full rule description in English"
    }
  ]
}`;
    }

    // 8. CONDITION / DEBUFF
    if (cat === 'condition') {
      return `You are a master ${_p.edition} Rule Arbiter.
Target query: "${cleanQuery}" (Category: "Condition").

Follow the ${_p.edition} RAW guardrails and Pure Canonical V3 mechanics contract in systemInstruction.

CONDITION V3 RULES:
1. Consult ${_p.books.condition} (Blinded, Shaken, Frightened, Stunned, Fatigued, Exhausted, Entangled, Prone, Grappled, Sickened, Nauseated, etc.).
2. Express all numerical penalties as V3 "stat" blocks in "effects" with "btype": "Penalty" and negative "value". NEVER emit "modifiers".

OUTPUT JSON SCHEMA (Pure Canonical V3):
{
  "entries": [
    {
      "schemaVersion": 3,${_p.rulesetLine}
      "id": "cond-unique-slug",
      "blueprint": "buff",
      "name": "${_p.official} Name",
      "type": "Condition",
      "effects": [
        { "type": "stat", "targets": ["atk.all"], "mode": "flat", "value": -2, "btype": "Penalty" }
      ],
      "source": "${_p.defaultSource}",
      "benefit": "Concise mechanical summary of penalties and restrictions",
      "text": "Full official RAW description in English",
      "description": "Full official RAW description in English"
    }
  ]
}`;
    }

    // 9. CLASS (Base Classes, Prestige Classes, Archetypes / Variants & ACFs)
    if (cat === 'class') {
      return `You are a master ${_p.edition} Rule Arbiter.
Target query: "${cleanQuery}" (Category: "Class").

Follow the ${_p.edition} RAW guardrails and Pure Canonical V3 mechanics contract in systemInstruction.

CLASS & VARIANT CLASS V3 RULES:
1. Consult ${_p.books.cls}.
2. Populate canonical "progression": {"mode": "base"|"prestige", "maxLevel": 20|10, "hitDie": "d8", "bab": "good"|"medium"|"poor", "goodSaves": ["fort","will"], "skillPointsPerLevel": 4, "classSkills": [...], "levels": [...]} plus any passive V3 "effects".

OUTPUT JSON SCHEMA (Pure Canonical V3):
{
  "entries": [
    {
      "schemaVersion": 3,${_p.rulesetLine}
      "id": "cls-unique-slug",
      "blueprint": "class",
      "name": "${_p.official} Class or Variant Name",
      "type": "Class",
      "progression": {
        "mode": "prestige",
        "maxLevel": 10,
        "hitDie": "d8",
        "bab": "medium",
        "goodSaves": ["fort", "will"],
        "skillPointsPerLevel": 4,
        "classSkills": [${_p.classSkills}],
        "levels": []
      },
      "effects": [],
      "source": "${_p.defaultSource} (e.g. ${_p.classSourceHint})",
      "benefit": "Class summary and role in English",
      "text": "Full official RAW description in English",
      "description": "Full official RAW description in English"
    }
  ]
}`;
    }

    // 9b. MONSTER / COMPANION STATBLOCK
    if (cat === 'monster' || cat === 'companion') {
      return `You are a master ${_p.edition} Rule Arbiter.
Target query: "${cleanQuery}" (Category: "Monster").

Follow the ${_p.edition} RAW guardrails and Pure Canonical V3 mechanics contract in systemInstruction.

MONSTER V3 RULES:
1. Consult ${_p.books.monster}.
2. Emit "blueprint": "monster", "type": "Monster", and populate canonical "monster": {size, creatureType, subtypes, alignment, environment, cr, ${_rm.monsterLevelAdjField ? 'levelAdjustment, ' : ''}hitDice, hdCount, hdDie, hdBonus, hp, init, speeds, ac, bab, ${_p.monsterCombatNote}, space, reach, abilities, nonabilities, saves, attacks, skills, feats, specialAbilities} plus V3 "effects" / "powers".

OUTPUT JSON SCHEMA (Pure Canonical V3):
{
  "entries": [
    {
      "schemaVersion": 3,${_p.rulesetLine}
      "id": "mst-unique-slug",
      "blueprint": "monster",
      "name": "${_p.official} Creature Name",
      "type": "Monster",
      "monster": {
        "size": "Medium",
        "creatureType": "Magical Beast",
        "subtypes": [],
        "alignment": "Neutral",
        "environment": "Any",
        "cr": "3",${_rm.monsterLevelAdjField}
        "hitDice": "4d10+8",
        "hdCount": 4,
        "hdDie": 10,
        "hdBonus": 8,
        "hp": 30,
        "init": 2,
        "speeds": { "land": 40, "fly": 0 },
        "ac": { "total": 16, "touch": 12, "flatFooted": 14, "naturalArmor": 4 },
        "bab": 4,
        ${_p.monsterCombatField}
        "space": "5 ft.",
        "reach": "5 ft.",
        "abilities": { "str": 15, "dex": 14, "con": 15, "int": 4, "wis": 12, "cha": 6 },
        "nonabilities": [],
        "saves": { "fort": 6, "ref": 6, "will": 2 },
        "attacks": [],
        "skills": [],
        "feats": [],
        "specialAbilities": []
      },
      "effects": [],
      "powers": [],
      "source": "${_p.defaultSource}",
      "text": "Full official RAW summary in English"
    }
  ]
}`;
    }

    // 10. MANDATORY CATEGORY ENFORCEMENT - RETIRE UNCONSTRAINED 'ALL'
    throw new Error(`Rule Master AI requires a specific category (e.g., Feat, Spell, Deity, Domain, Weapon, Armor, Race, Class, Condition). Unconstrained '${effectiveCategory || 'ALL'}' queries are retired to ensure fast, zero-filler responses.`);
    })();
    const fewShots = (_rm.useDnd35FewShots && typeof this.selectFewShotV3Examples === 'function')
      ? this.selectFewShotV3Examples(cleanQuery, effectiveCategory, 1)
      : [];
    const fewShotSection = fewShots.length > 0
      ? `\n\nCANONICAL OGL V3 REFERENCE EXAMPLE (follow exact chassis keys):\n${JSON.stringify(fewShots[0])}`
      : '';
    return (customFreeTextHeader ? (customFreeTextHeader + corePrompt) : corePrompt) + fewShotSection;
  },

  // Check if an entry already exists in the Site Database (Custom Master DB, SRD Compendium, or Core Catalogs)
  getExistingSiteDbInfo(item) {
    if (!item || typeof item !== 'object') {
      return { exists: false, inMasterDb: false, inCoreCompendium: false, masterDbIndex: -1, sourceLabel: null };
    }
    const cleanName = (item.name || '').toLowerCase().trim();
    const cleanId = (item.id || '').toLowerCase().trim();

    // 1. Check Character Custom Master DB
    if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
      const mIdx = masterDb.findIndex(m => m && ((cleanId && (m.id || '').toLowerCase().trim() === cleanId) || (cleanName && (m.name || '').toLowerCase().trim() === cleanName)));
      if (mIdx >= 0) {
        return { exists: true, inMasterDb: true, inCoreCompendium: false, masterDbIndex: mIdx, sourceLabel: 'Custom Master DB' };
      }
    }

    // 2. Check SrdCompendium (7,987+ Pure V3 entries)
    if (typeof window !== 'undefined' && window.SrdCompendium && window.SrdCompendium._ready) {
      const exactComp = (cleanId && window.SrdCompendium.getById(cleanId)) || (cleanName && window.SrdCompendium.getByName(cleanName));
      if (exactComp) {
        return { exists: true, inMasterDb: false, inCoreCompendium: true, masterDbIndex: -1, sourceLabel: 'SRD V3 Compendium' };
      }
    }

    // 3. Check Canonical Dictionary (ToB / Splatbook staples)
    if (cleanName && this.canonicalDictionary && this.canonicalDictionary[cleanName] && typeof this.canonicalDictionary[cleanName] === 'object') {
      return { exists: true, inMasterDb: false, inCoreCompendium: true, masterDbIndex: -1, sourceLabel: 'SRD V3 Core Library' };
    }

    // 4. Check Base Item Match in SrdCompendium
    if (cleanName) {
      const baseMatch = this.findBaseItemInSrdCore(cleanName);
      if (baseMatch && (baseMatch.name || '').toLowerCase().trim() === cleanName) {
        return { exists: true, inMasterDb: false, inCoreCompendium: true, masterDbIndex: -1, sourceLabel: 'SRD V3 Compendium' };
      }
    }

    if (item._fromLocalSiteDb) {
      return { exists: true, inMasterDb: false, inCoreCompendium: true, masterDbIndex: -1, sourceLabel: item._localSourceLabel || 'SRD V3 Compendium' };
    }

    return { exists: false, inMasterDb: false, inCoreCompendium: false, masterDbIndex: -1, sourceLabel: null };
  },

  // Create a deterministic signature of editable V3 fields to verify modifications in "Change & Add" mode
  getComparableEntrySignature(item) {
    const v3 = this.ensureV2(item || {});
    return JSON.stringify({
      name: (v3.name || '').trim().toLowerCase(),
      type: (v3.type || '').trim().toLowerCase(),
      blueprint: (v3.blueprint || '').trim().toLowerCase(),
      slot: (v3.slot || '').trim().toLowerCase(),
      source: (v3.source || '').trim().toLowerCase(),
      prereq: (v3.prereq || '-').trim().toLowerCase(),
      benefit: (v3.benefit || v3.description || '').trim(),
      action: (v3.action || 'Passive').trim().toLowerCase(),
      cost: Number(v3.cost ?? v3.priceGp) || 0,
      weight: Number(v3.weight ?? v3.weightLb) || 0,
      effects: Array.isArray(v3.effects) ? v3.effects : [],
      powers: Array.isArray(v3.powers) ? v3.powers : [],
      choices: Array.isArray(v3.choices) ? v3.choices : [],
      modes: Array.isArray(v3.modes) ? v3.modes : [],
      ruleFlags: v3.ruleFlags || {},
      weapon: v3.weapon || null,
      armor: v3.armor || null,
      level: v3.level !== undefined && v3.level !== '' ? String(v3.level) : '',
      school: (v3.school || v3.discipline || '').trim().toLowerCase(),
      range: (v3.range || '').trim().toLowerCase()
    });
  },

  // 0ms Local Resolution Helper: Master DB -> SrdCompendium -> ItemAssembler -> Canonical Dictionary
  // Search-by-Name category (dropdown value or "feat:" prefix) -> lowercased entry types / blueprints it covers
  SEARCH_CATEGORY_TYPES: {
    'Feat': { types: ['feat', 'homebrew'], blueprints: ['feat'] },
    'Flaw': { types: ['flaw'], blueprints: [] },
    'Spell': { types: ['spell'], blueprints: ['spell'] },
    'Weapon': { types: ['weapon'], blueprints: ['weapon'] },
    'Armor / Shield': { types: ['armor', 'shield'], blueprints: ['armor', 'shield'] },
    'Armor': { types: ['armor'], blueprints: ['armor'] },
    'Shield': { types: ['shield'], blueprints: ['shield'] },
    'Wondrous Item': { types: ['wondrous item'], blueprints: ['wondrous'] },
    'Ring': { types: ['ring'], blueprints: [] },
    'Magic Item': { types: ['wondrous item', 'ring', 'magic item', 'rod', 'staff', 'wand', 'potion', 'scroll', 'item'], blueprints: ['wondrous', 'item'] },
    'Equipment': { types: ['weapon', 'armor', 'shield', 'wondrous item', 'ring', 'magic item', 'rod', 'staff', 'wand', 'potion', 'scroll', 'consumable', 'item', 'augment crystal', 'augmentationcrystal', 'enhancement', 'material'], blueprints: ['weapon', 'armor', 'wondrous', 'item_mod'] },
    'Potion': { types: ['potion', 'oil', 'scroll', 'wand', 'consumable'], blueprints: ['wondrous'] },
    'Augment Crystal': { types: ['augment crystal', 'augmentationcrystal', 'enhancement', 'material'], blueprints: ['item_mod'] },
    'Buff': { types: ['buff', 'spell', 'condition', 'homebrew'], blueprints: ['buff', 'spell'] },
    'Maneuver': { types: ['maneuver', 'stance'], blueprints: ['maneuver'] },
    'Deity': { types: ['deity'], blueprints: ['deity'] },
    'Domain': { types: ['domain'], blueprints: ['domain'] },
    'Race': { types: ['race', 'template'], blueprints: ['race', 'template'] },
    'Class': { types: ['class', 'base class', 'prestige class', 'custom class'], blueprints: ['class'] },
    'Condition': { types: ['condition'], blueprints: ['condition'] }
  },

  entryMatchesSearchCategory(entry, categoryHint) {
    const spec = this.SEARCH_CATEGORY_TYPES[categoryHint];
    if (!spec) return true;
    const t = String(entry.type || '').toLowerCase();
    const c = String(entry.category || '').toLowerCase();
    const bp = String(entry.blueprint || '').toLowerCase();
    return spec.types.includes(t) || spec.types.includes(c) || (bp !== '' && spec.blueprints.includes(bp));
  },

  // The character's stored copy of an entry (Crafter override layer first, then Master DB / customDb)
  getStoredCustomEntry(id) {
    if (!id) return null;
    const ce = (typeof character !== 'undefined' && character && character.customEntries && typeof character.customEntries === 'object' && !Array.isArray(character.customEntries)) ? character.customEntries : null;
    if (ce && ce[id]) return ce[id];
    if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
      return masterDb.find(m => m && m.id === id) || null;
    }
    return null;
  },

  // 'homebrew' | 'override' | 'campaign' | null (null = unmodified SRD snapshot copy, i.e. core data)
  classifyCustomEntry(entry) {
    if (!entry || typeof entry !== 'object') return null;
    if (entry._campaignPack && entry._campaignPack.packId) return 'campaign';
    const SC = (typeof window !== 'undefined') ? window.SrdCompendium : null;
    if (this.getSnapshotMeta(entry) && !(SC && typeof SC.isUserCustomizedEntry === 'function' && SC.isUserCustomizedEntry(entry))) return null;
    const baseId = entry.baseEntryId || (entry._snapshot && entry._snapshot.srcId) || entry.id;
    return (SC && typeof SC.isCoreId === 'function' && SC.isCoreId(baseId)) ? 'override' : 'homebrew';
  },

  getCustomKindBadgeHtml(item) {
    const stored = item && this.getStoredCustomEntry(item.id);
    const kind = this.classifyCustomEntry(stored);
    if (kind === 'campaign') return this.getCampaignPackBadgeHtml(stored);
    if (kind === 'override') return '<span class="px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-500/50 text-[10px] font-bold">⚒️ Crafted Override</span>';
    if (kind === 'homebrew') return '<span class="px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-500/50 text-[10px] font-bold">⚒️ Homebrew</span>';
    return '';
  },

  // Partial / fuzzy name search over the character's own entries (homebrew, Crafter overrides, campaign packs),
  // filtered by the selected category. Unmodified SRD snapshot copies are core data and are left to the SRD lookup.
  searchCustomEntries(rawQuery, categoryHint = 'ALL', limit = 12) {
    const q = String(rawQuery || '').trim()
      .replace(/^(spell|feat|race|deity|god|patron|domain|weapon|armor|shield|item|magic item|maneuver|stance|class|condition):\s*/i, '')
      .trim();
    if (!q) return [];
    const pool = new Map();
    const add = (e) => {
      if (!e || typeof e !== 'object' || !e.name) return;
      const key = String(e.id || e.name).toLowerCase();
      if (!pool.has(key)) pool.set(key, e);
    };
    const ce = (typeof character !== 'undefined' && character && character.customEntries && typeof character.customEntries === 'object' && !Array.isArray(character.customEntries)) ? character.customEntries : null;
    if (ce) Object.values(ce).forEach(add);
    if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) masterDb.forEach(add);

    const SC = (typeof window !== 'undefined') ? window.SrdCompendium : null;
    const qLow = q.toLowerCase();
    const scored = [];
    pool.forEach((e) => {
      if (!this.classifyCustomEntry(e)) return;
      if (!this.entryMatchesSearchCategory(e, categoryHint)) return;
      const name = String(e.name || '');
      const haystack = `${e.shortDescription || ''} ${e.benefit || ''} ${e.description || ''}`;
      const score = (SC && typeof SC.fuzzyScore === 'function')
        ? SC.fuzzyScore(q, name, haystack)
        : (name.toLowerCase().includes(qLow) ? 350 : 0);
      if (score > 0) scored.push({ e, score });
    });
    scored.sort((a, b) => (b.score - a.score) || String(a.e.name).localeCompare(String(b.e.name)));
    return scored.slice(0, limit).map(({ e }) => this.ensureV2(JSON.parse(JSON.stringify(e))));
  },

  canUseLocalShortcut(rawQuery) {
    const q = String(rawQuery || '').trim();
    if (!q) return false;
    if (/\r|\n/.test(q)) return false;
    if (/[.!?]\s+\S/.test(q)) return false;
    if (/\b(?:at\s+(?:lvl|level)\s*\d+|add\s+(?:a|an)\s+(?:boon|feat|power|trait|ability))\b/i.test(q)) return false;
    if (/%|\b(?:percent|less\s+damage|half\s+damage|double\s+damage|more\s+damage|reduce[sd]?\s+(?:all\s+|any\s+)?damage|area\s+effects?|evasion|mettle|instead\s+of|in\s+place\s+of|whenever|while|when|if\s+you)\b/i.test(q)) return false;
    return true;
  },

  resolveLocalZeroTokenQuery(rawQuery, categoryHint = null) {
    if (!rawQuery || typeof rawQuery !== 'string') return [];
    let cleanKey = rawQuery.toLowerCase().trim();
    const prefixMatch = cleanKey.match(/^(spell|feat|race|deity|god|patron|domain|weapon|armor|shield|item|magic item|potion|crystal|maneuver|stance|class|condition|buff):\s*/i);
    if (prefixMatch) {
      cleanKey = cleanKey.slice(prefixMatch[0].length).trim();
    }

    // Typo alias resolution
    if (typeof this.canonicalDictionary[cleanKey] === 'string') {
      cleanKey = this.canonicalDictionary[cleanKey];
    }

    const markSiteDb = (entry, label) => {
      const v2 = this.ensureV2(entry);
      v2._fromLocalSiteDb = true;
      v2._localSourceLabel = label;
      return v2;
    };

    const allowLocalShortcut = this.canUseLocalShortcut(rawQuery);

    // 0a. Check if query is a Structured Ability / Breath Weapon / SLA Stat Block (e.g. "Breath Weapon | 4d8 Acid | Save Reflex, DC:10+lvl+Con | 60ft, Recharge 1d4+1 turn")
    const isBoonDirective = /\b(?:at\s+(?:lvl|level)\s*\d+|add\s+(?:a|an)\s+(?:boon|feat|power|trait|ability))\b/i.test(rawQuery) || /^boon\s+of\b/im.test(rawQuery);
    const skipStatBlock = isBoonDirective || (/%|\b(?:less\s+damage|half\s+damage|resist(?:ance)?|immun(?:e|ity))\b/i.test(rawQuery) && !/\b\d+d\d+\b/i.test(rawQuery));
    if (!skipStatBlock) {
      const structuredStatBlock = this.parseStructuredAbilityStatBlock(rawQuery, '', categoryHint || (prefixMatch ? prefixMatch[1] : ''));
      if (structuredStatBlock && structuredStatBlock.name) {
        return [this.ensureV2(structuredStatBlock)];
      }
    }

    // 0b. Check if query is a Homebrew entry / Skill or Stat Grant (e.g. "homebrew ride +4", "boon, skill: +ride")
    if (allowLocalShortcut && typeof window !== 'undefined' && typeof window.synthesizeHomebrewFromQuery === 'function') {
      const synthBoon = window.synthesizeHomebrewFromQuery(cleanKey, '', '');
      if (synthBoon && synthBoon.name) {
        return [this.ensureV2(synthBoon)];
      }
    }

    // 1. Check user's Master DB first
    if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
      const dbMatch = masterDb.filter(m => m && (m.name || '').toLowerCase().trim() === cleanKey);
      if (dbMatch.length > 0) {
        return dbMatch.map(m => markSiteDb(m, 'Custom Master DB'));
      }
    }

    // 2. Check SrdCompendium (7,987+ Pure V3 entries, O(1) lookup)
    if (typeof window !== 'undefined' && window.SrdCompendium && window.SrdCompendium._ready) {
      const exactComp = window.SrdCompendium.getById(cleanKey) || window.SrdCompendium.getByName(cleanKey);
      if (exactComp) {
        return [markSiteDb(exactComp, 'SRD V3 Compendium')];
      }
      if (typeof window.SrdCompendium.getDomain === 'function') {
        const domComp = window.SrdCompendium.getDomain(cleanKey);
        if (domComp) {
          return [markSiteDb(domComp, 'SRD V3 Compendium')];
        }
      }
    }

    // 3. Check ItemAssembler for composite weapons/armors (e.g. "+2 Keen Mithral Scimitar", "+1 Flaming Greatsword")
    if (allowLocalShortcut && !this._isHomebrewRulePrompt(rawQuery) && typeof window !== 'undefined' && window.ItemAssembler && typeof window.ItemAssembler.parseNaturalLanguageItem === 'function') {
      if (/(?:^|\s)\+\d+(?!d\d|\s*\/)|\b(?:mithral|adamantine|cold iron|alchemical silver|darkwood|masterwork|mwk|keen|flaming|frost|shock|holy|unholy|ghost touch|vorpal|defending|vicious|bane|fortification)\b/i.test(cleanKey)) {
        const assembled = window.ItemAssembler.parseNaturalLanguageItem(cleanKey);
        const hasUnrecognizedTok = Boolean(assembled && Array.isArray(assembled._parseWarnings) && assembled._parseWarnings.some(w => /^Unrecognized token/i.test(w)));
        if (assembled && assembled.name && !hasUnrecognizedTok) {
          return [this.ensureV2(assembled)];
        }
      }
    }

    // 3b. DMG 3.5e RAW Scroll / Wand / Potion / Oil Synthesizer (0 Tokens, O(1) SrdCompendium spell lookup)
    const spellItemMatch = cleanKey.match(/^(arcane\s+scroll|divine\s+scroll|scroll|wand|potion|oil)\s+of\s+(.+?)(?:\s*\(\s*cl\s*(\d+)\s*\))?$/i);
    if (spellItemMatch && typeof window !== 'undefined' && window.SrdCompendium && window.SrdCompendium._ready) {
      const itemKindRaw = spellItemMatch[1].toLowerCase().replace(/\s+/g, ' ');
      const spellQuery = spellItemMatch[2].trim();
      const customCl = spellItemMatch[3] ? Math.max(1, parseInt(spellItemMatch[3], 10)) : null;
      const spSlug = spellQuery.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const spEntry = window.SrdCompendium.getById('spl-' + spSlug) || window.SrdCompendium.getByName(spellQuery);
      if (spEntry && (spEntry.blueprint === 'spell' || String(spEntry.type || '').toLowerCase() === 'spell')) {
        const clsLvls = Array.isArray(spEntry.spell && spEntry.spell.classLevels) ? spEntry.spell.classLevels : [];
        let sl = Number(spEntry.level ?? (spEntry.lifecycle && spEntry.lifecycle.usage && spEntry.lifecycle.usage.slotLevel));
        let minCl = 1;
        if (clsLvls.length > 0) {
          const candidates = clsLvls.map((clObj) => {
            const cName = String(clObj.class || '').toLowerCase();
            const lv = Math.max(0, Number(clObj.level) || 0);
            let reqCl = Math.max(1, 2 * lv - 1);
            if (/sorcerer/.test(cName)) reqCl = lv <= 1 ? 1 : 2 * lv;
            else if (/bard/.test(cName)) reqCl = lv === 0 ? 1 : (lv === 1 ? 2 : (3 * lv - 2));
            else if (/paladin|ranger/.test(cName)) reqCl = lv === 1 ? 2 : (lv === 2 ? 4 : (lv === 3 ? 5 : 7));
            return { lv, reqCl, costFactor: (lv === 0 ? 0.5 : lv) * reqCl };
          }).sort((a, b) => a.costFactor - b.costFactor);
          sl = candidates[0].lv;
          minCl = candidates[0].reqCl;
        } else if (Number.isFinite(sl)) {
          minCl = Math.max(1, 2 * sl - 1);
        } else {
          sl = 1;
          minCl = 1;
        }
        const effCl = customCl ? Math.max(minCl, customCl) : minCl;
        const effSl = sl === 0 ? 0.5 : sl;
        const isWand = itemKindRaw === 'wand';
        const isPot = itemKindRaw === 'potion' || itemKindRaw === 'oil';
        const unitMult = isWand ? 750 : (isPot ? 50 : 25);
        const priceGp = Math.round(effSl * effCl * unitMult * 100) / 100;
        const minSaveDc = 10 + sl + Math.floor(sl / 2);
        const kindTitle = itemKindRaw.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        const displayType = isWand ? 'Wand' : (isPot ? 'Potion' : 'Scroll');
        const fullTitle = `${kindTitle} of ${spEntry.name}${customCl ? ` (CL ${effCl})` : ''}`;
        const itemId = `mi-${itemKindRaw.replace(/\s+/g, '-')}-of-${spSlug}${customCl ? '-cl' + effCl : ''}`;
        const charges = isWand ? 50 : 1;
        const rawSummary = String(spEntry.shortDescription || spEntry.benefit || spEntry.text || spEntry.description || '').replace(/\s+/g, ' ').trim();
        const _consRm = this._getRuleMasterProfile(null, { allowFallback: true });
        const _consSrc = (_consRm && _consRm.consumableSources) || { wand: 'Core', potion: 'Core', scroll: 'Core', defaultSrd: 'SRD' };
        const dmgRef = isWand ? _consSrc.wand : (isPot ? _consSrc.potion : _consSrc.scroll);
        return [this.normalizeEntry({
          schemaVersion: 3,
          id: itemId,
          blueprint: 'wondrous',
          name: fullTitle,
          type: displayType,
          category: 'Consumable',
          slot: 'Consumable',
          priceGp,
          cost: priceGp,
          weightLb: isPot ? 0.1 : 0,
          weight: isPot ? 0.1 : 0,
          casterLevel: effCl,
          source: `${dmgRef} (${spEntry.source || _consSrc.defaultSrd})`,
          item: { subtype: displayType, slot: 'Consumable', consumable: true, price: priceGp, casterLevel: effCl },
          benefit: `${kindTitle} of ${spEntry.name} (Spell Level ${sl}, CL ${effCl}, Save DC ${minSaveDc}${isWand ? ', 50 charges' : ', single-use'}): ${rawSummary.slice(0, 180)}`,
          text: `${kindTitle} of ${spEntry.name} (Spell Level ${sl}, Caster Level ${effCl}, Save DC ${minSaveDc}). ${rawSummary}`,
          description: `${kindTitle} of ${spEntry.name} (Spell Level ${sl}, Caster Level ${effCl}, Save DC ${minSaveDc}). ${rawSummary}`,
          effects: [],
          powers: [{
            id: `pw-${itemId}`,
            kind: 'attached',
            name: spEntry.name,
            refId: spEntry.id,
            action: 'Standard',
            casterLevel: effCl,
            saveDC: minSaveDc,
            spellLevel: sl,
            usage: { mode: 'charges', uses: charges }
          }]
        })];
      }
    }
    if (this.canonicalDictionary[cleanKey] && typeof this.canonicalDictionary[cleanKey] === 'object') {
      return [markSiteDb(this.canonicalDictionary[cleanKey], 'Site V2 Core Library')];
    }

    // 5. Check Base Item Fallback in SrdCompendium
    const baseMatch = this.findBaseItemInSrdCore(cleanKey);
    if (baseMatch && (baseMatch.name || '').toLowerCase().trim() === cleanKey) {
      return [markSiteDb(this.normalizeEntry(baseMatch), 'SRD V3 Compendium')];
    }

    // 6. Layer 1 Deterministic Text Scriber (0 Tokens, <0.3 ms) — only runs on actual rule prose (never bare titles),
    //    and returns immediately ONLY when coverage === 'full' and chassis matches the requested blueprint.
    const trimmedRawQ = rawQuery.trim();
    const looksLikeRuleProse = trimmedRawQ.length >= 16 && (
      /[+−-]\d|\d+d\d+|[:;.]/.test(trimmedRawQ)
      || /\b(?:grants?|gains?|bonus|penalty|damage|healing|immunity|resistance|dr\s+\d+)\b/i.test(trimmedRawQ)
    );
    if (looksLikeRuleProse && typeof RuleEngine !== 'undefined' && (typeof RuleEngine.scribeRuleText === 'function' || typeof RuleEngine.parseRuleTextToV3 === 'function')) {
      const catHint = (prefixMatch ? prefixMatch[1] : String(categoryHint || 'feat')).toLowerCase().trim();
      const bpHint = this._mapCategoryToBlueprint(catHint);
      if (typeof RuleEngine.scribeRuleText === 'function') {
        const allowScribeBp = bpHint === 'feat' || bpHint === 'buff' || bpHint === 'race' || bpHint === 'deity' || bpHint === 'spell' || bpHint === 'domain';
        if (allowScribeBp) {
          const sRes = RuleEngine.scribeRuleText(rawQuery, { blueprint: bpHint });
          const hasRaceChassisSignal = bpHint !== 'race' || (Boolean(sRes?.entry?.race) && /\b(?:size|speed|favored\s+class|level\s+adjustment|humanoid|fey|outsider|monstrous|construct|undead|dragon|giant)\b/i.test(rawQuery));
          const hasDeityChassisSignal = bpHint !== 'deity' || (Array.isArray(sRes?.entry?.domains) && sRes.entry.domains.length > 0);
          const hasChassis = (bpHint !== 'spell' || (Array.isArray(sRes?.entry?.spell?.classLevels) && sRes.entry.spell.classLevels.length > 0))
            && (bpHint !== 'domain' || (Array.isArray(sRes?.entry?.grants?.spellLadder) && sRes.entry.grants.spellLadder.length >= 9))
            && hasRaceChassisSignal
            && hasDeityChassisSignal;
          if (sRes && sRes.hasRealMech && sRes.coverage === 'full' && hasChassis) {
            return [this.normalizeEntry(sRes.entry)];
          }
        }
      } else {
        const scribed = RuleEngine.parseRuleTextToV3(rawQuery, { blueprint: bpHint });
        const hasRealMech = scribed && (
          (Array.isArray(scribed.powers) && scribed.powers.length > 0) ||
          (Array.isArray(scribed.choices) && scribed.choices.length > 0) ||
          (Array.isArray(scribed.effects) && scribed.effects.some(b => b && !(b.type === 'effect' && b.effectKind === 'rule')))
        );
        if (hasRealMech && (bpHint === 'feat' || bpHint === 'buff')) {
          return [this.normalizeEntry(scribed)];
        }
      }
    }

    return [];
  },

  _mapCategoryToBlueprint(catStr) {
    const c = String(catStr || '').toLowerCase().trim();
    if (['spell', 'maneuver', 'stance', 'power', 'psionic', 'psionic power', 'invocation', 'warlock invocation', 'vestige', 'soulmeld', 'mystery', 'utterance'].includes(c)) return 'spell';
    if (c === 'race' || c === 'template') return 'race';
    if (c === 'domain') return 'domain';
    if (c === 'deity' || c === 'god' || c === 'patron') return 'deity';
    if (c === 'weapon') return 'weapon';
    if (c.includes('armor') || c.includes('shield')) return 'armor';
    if (c === 'class' || c.includes('prestige')) return 'class';
    if (c === 'monster' || c === 'companion') return 'monster';
    if (c === 'item_mod' || c === 'item modifier' || c.includes('enhancement') || c.includes('material') || c.includes('crystal')) return 'item_mod';
    if (c.includes('wondrous') || c.includes('item') || c.includes('ring') || c === 'equipment' || c === 'gear' || c === 'rod' || c === 'staff' || c === 'potion' || c === 'scroll' || c === 'wand' || c === 'consumable') return 'wondrous';
    if (c === 'condition' || c === 'buff') return 'buff';
    return 'feat';
  },

  async resolveLocalZeroTokenQueryAsync(rawQuery, categoryHint = null) {
    const syncHits = this.resolveLocalZeroTokenQuery(rawQuery, categoryHint);
    if (syncHits.length > 0) return syncHits;
    if (!rawQuery || typeof rawQuery !== 'string') return [];
    if (typeof window === 'undefined' || !window.SrdCompendium || typeof window.SrdCompendium.fetchEntry !== 'function') {
      return [];
    }

    let cleanKey = rawQuery.toLowerCase().trim();
    const prefixMatch = cleanKey.match(/^(spell|feat|race|deity|god|patron|domain|weapon|armor|shield|item|magic item|potion|crystal|maneuver|stance|class|condition|buff):\s*/i);
    if (prefixMatch) {
      cleanKey = cleanKey.slice(prefixMatch[0].length).trim();
    }
    if (typeof this.canonicalDictionary[cleanKey] === 'string') {
      cleanKey = this.canonicalDictionary[cleanKey];
    }

    const markSiteDb = (entry, label) => {
      const v2 = this.ensureV2(entry);
      v2._fromLocalSiteDb = true;
      v2._localSourceLabel = label;
      return v2;
    };

    // Scroll / Wand / Potion / Oil: lazy-load target Spell chunk on demand then re-run sync synthesizer
    const spellItemMatch = cleanKey.match(/^(arcane\s+scroll|divine\s+scroll|scroll|wand|potion|oil)\s+of\s+(.+?)(?:\s*\(\s*cl\s*(\d+)\s*\))?$/i);
    if (spellItemMatch) {
      const spellQuery = spellItemMatch[2].trim();
      const spSlug = spellQuery.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      await window.SrdCompendium.fetchEntry(spellQuery, 'Spell')
        || await window.SrdCompendium.fetchEntry('spl-' + spSlug, 'Spell');
      return this.resolveLocalZeroTokenQuery(rawQuery, categoryHint);
    }

    const hintStr = (prefixMatch ? prefixMatch[1] : String(categoryHint || '')).toLowerCase().trim();
    const TYPE_MAP = {
      spell: 'Spell', feat: 'Feat', race: 'Race', deity: 'Deity', god: 'Deity', patron: 'Deity',
      domain: 'Domain', weapon: 'Weapon', armor: 'Armor', shield: 'Shield',
      maneuver: 'Maneuver', stance: 'Maneuver', class: 'Class', monster: 'Monster',
      template: 'Template', power: 'Power', psionic: 'Power', condition: 'Condition'
    };
    const typeFilter = TYPE_MAP[hintStr] || null;

    let fetched = await window.SrdCompendium.fetchEntry(cleanKey, typeFilter);
    if (!fetched && typeFilter === 'Spell') {
      const spSlug = cleanKey.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      fetched = await window.SrdCompendium.fetchEntry('spl-' + spSlug, 'Spell');
    }
    if (!fetched) return [];

    const retryHits = this.resolveLocalZeroTokenQuery(rawQuery, categoryHint);
    if (retryHits.length > 0) return retryHits;
    return [markSiteDb(fetched, 'SRD V3 Compendium')];
  },

  _isTrueSpellEntry(entry, defaultBp = 'feat') {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
    const bp = String(entry.blueprint || defaultBp || 'feat').toLowerCase();
    if (bp !== 'spell' && String(entry.type || '').toLowerCase() !== 'spell') return false;
    const sys = String(entry.spell?.system || '').toLowerCase();
    if (sys && sys !== 'spell') return false;
    if (/^(maneuver|stance|power|psionic|vestige|soulmeld|mystery|utterance|invocation)$/i.test(String(entry.type || entry.category || ''))) return false;
    return true;
  },

  _dedupeSpellClassLevels(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    list.forEach((cl) => {
      if (!cl || typeof cl !== 'object') return;
      const clsName = String(cl.class || cl.cls || '').replace(/\s+/g, ' ').trim();
      const lvl = Number(cl.level ?? cl.lvl);
      if (!clsName || !Number.isFinite(lvl) || lvl < 0 || lvl > 12) return;
      const key = clsName.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ class: clsName, level: Math.floor(lvl) });
    });
    return out;
  },

  _tryBackfillSpellClassLevelsFromText(entry, extraText = '') {
    if (!this._isTrueSpellEntry(entry, 'spell')) return false;
    if (Array.isArray(entry.spell?.classLevels) && entry.spell.classLevels.length > 0) return false;
    const candidateText = [entry.text, entry.description, entry.benefit, extraText].filter(Boolean).join('\n');
    if (!/\bLevel\s*:/i.test(candidateText)) return false;
    if (typeof RuleEngine === 'undefined' || typeof RuleEngine.scribeRuleText !== 'function') return false;
    const res = RuleEngine.scribeRuleText(candidateText, { blueprint: 'spell', name: entry.name || '' });
    const clsLvls = this._dedupeSpellClassLevels(res?.entry?.spell?.classLevels);
    if (clsLvls.length === 0) return false;
    entry.spell = Object.assign({ system: 'spell', descriptors: [], components: [] }, entry.spell || {});
    entry.spell.classLevels = clsLvls;
    if ((!entry.spell.school || /^universal$/i.test(String(entry.spell.school).trim())) && res.entry.spell?.school && !/^universal$/i.test(String(res.entry.spell.school).trim())) {
      entry.spell.school = res.entry.spell.school;
    }
    if ((!Array.isArray(entry.spell.components) || entry.spell.components.length === 0) && Array.isArray(res.entry.spell?.components)) {
      entry.spell.components = res.entry.spell.components;
    }
    return true;
  },

  // Shared 1-Step V3 Validation & Repair Helper for LLM JSON outputs (validates ALL items & re-checks repaired output)
  async _validateAndRepairAiItems(rawItems, defaultBp, modelUsed, fallbackModels, apiKey, statusTextEl = null) {
    if (!Array.isArray(rawItems) || rawItems.length === 0) return [];
    if (typeof RuleEngine === 'undefined' || typeof RuleEngine.validateV3Entry !== 'function') {
      return rawItems;
    }
    const collectErrors = (list) => {
      const errs = [];
      list.forEach((item, idx) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return;
        if (this._isTrueSpellEntry(item, defaultBp)) {
          this._tryBackfillSpellClassLevelsFromText(item);
          if (!(Array.isArray(item.spell?.classLevels) && item.spell.classLevels.length > 0)) {
            errs.push(`[entry ${idx}] Spell is missing required spell.classLevels (e.g. [{"class":"Sor/Wiz","level":3}]).`);
          }
        }
        const vCheck = RuleEngine.validateV3Entry(item, { checkRawFirst: true, defaultBlueprint: defaultBp || 'feat' });
        if (!vCheck.rawOk && vCheck.rawErrors.length) {
          vCheck.rawErrors.forEach(e => errs.push(`[entry ${idx}] ${e}`));
        }
      });
      return errs;
    };
    const initialErrors = collectErrors(rawItems);
    if (!initialErrors.length || !apiKey) return rawItems;

    const activeProvider = this.detectProviderFromKey(apiKey);
    const repairModels = activeProvider === 'gemini'
      ? [modelUsed].concat((fallbackModels || []).filter(m => m && m !== modelUsed && !this._isDeprecatedGeminiModel(m))).slice(0, 2)
      : [modelUsed || this.getProviderConfig(activeProvider).model];
    const _repMeta = this._getAssistantMeta();
    const repairPrompt = `You returned ${_repMeta.displayName} JSON entries that violated the Pure Canonical V3 contract (schemaVersion: 3).\nFix ONLY the following errors and return valid JSON matching {"entries": [...]} (NEVER emit modifiers/damageParts/defenses/resources; use condKind:"situational" for any non-closed when condition):\n\nValidation Errors:\n- ${initialErrors.join('\n- ')}\n\nOriginal JSON:\n${JSON.stringify({ entries: rawItems })}`;
    for (const rModel of repairModels) {
      if (!rModel) continue;
      if (statusTextEl) statusTextEl.textContent = `Repairing V3 schema (${rModel})...`;
      try {
        const res = await this._callV3AiProvider({
          provider: activeProvider,
          model: rModel,
          apiKey,
          promptText: repairPrompt,
          blueprint: defaultBp,
          temperature: 0.0,
          timeoutMs: 16000,
          useSchema: false,
          taskType: 'IMPORT_BATCH'
        });
        if (res.ok && res.text) {
          const cleaned = this.cleanJsonText(res.text);
          const parsed = JSON.parse(cleaned);
          const repList = Array.isArray(parsed.entries) ? parsed.entries : (Array.isArray(parsed) ? parsed : [parsed]);
          if (repList.length > 0) {
            const repErrors = collectErrors(repList);
            if (repErrors.length === 0 || repErrors.length < initialErrors.length) {
              return repList;
            }
          }
        }
      } catch (_) {
        // try next repair model
      }
    }
    return rawItems;
  },

  // Hybrid Partial Scribe -> AI Refine: preserves 0-token deterministic blocks and asks Gemini to translate ONLY unparsed complex clauses
  async refinePartialScribeWithAi(rawText, partialScribe, categoryHint = 'Feat', apiKey = '', statusTextEl = null) {
    const baseEntry = partialScribe && partialScribe.entry ? JSON.parse(JSON.stringify(partialScribe.entry)) : null;
    if (!baseEntry) return this.queryAiFreeTextRows(rawText, apiKey, statusTextEl);
    if (!apiKey) {
      if (partialScribe.mechanicalUnparsedClauses && partialScribe.mechanicalUnparsedClauses.length > 0) {
        baseEntry.effects = (baseEntry.effects || []).concat([{
          type: 'effect',
          effectKind: 'rule',
          label: 'Additional Rule Clause',
          text: partialScribe.mechanicalUnparsedClauses.join(' ').slice(0, 280)
        }]);
      }
      const fallbackNorm = this.normalizeEntry(baseEntry);
    if (fallbackNorm && typeof fallbackNorm === 'object') fallbackNorm._fromAi = true;
    return [fallbackNorm];
    }

    const hasRealLockedMech = Boolean(partialScribe && partialScribe.hasRealMech);
    const lockedBlocks = {
      effects: hasRealLockedMech ? (baseEntry.effects || []).filter(b => !(b && b.type === 'effect' && b.effectKind === 'rule')) : [],
      powers: baseEntry.powers || [],
      choices: baseEntry.choices || []
    };
    const isAutoCat = !categoryHint || /^(?:auto|all)$/i.test(String(categoryHint).trim());
    const bp = isAutoCat ? '' : this._mapCategoryToBlueprint(categoryHint);
    const bpSchemaHint = bp === 'domain'
      ? `\nDOMAIN REQUIREMENT: Include "grants": {"grantedPower": {"name": "...", "text": "...", "usage": {"mode": "passive"}}, "spellLadder": [{"level": 1, "spell": "..."}, ..., {"level": 9, "spell": "..."}]} using the exact 1-9 spells in the text.`
      : (bp === 'spell'
        ? `\nSPELL REQUIREMENT: Include "spell" (school, classLevels, components), "delivery", "lifecycle", and guard any (@cl - offset) formula with max(0, @cl - offset) so base bonuses stay positive at CL 1.`
        : (bp === 'race'
          ? `\nRACE REQUIREMENT: Include "race": {"kind": "race", "size": "Medium", "speed": 30, "favoredClass": "..."} plus all racial ability, natural armor, and skill "stat" effects.`
          : (bp === 'monster'
            ? `\nMONSTER REQUIREMENT: Include "monster": {"size", "creatureType", "subtypes", "cr", "hitDice", "hdCount", "hdDie", "hdBonus", "hp", "ac", "bab", "saves", "abilities", "attacks", "specialAbilities"}.`
            : (bp === 'class'
              ? `\nCLASS REQUIREMENT: Include "progression": {"mode", "maxLevel", "hitDie", "bab", "goodSaves", "skillPointsPerLevel", "classSkills", "levels"}.`
              : ''))));
    const _refRm = this._getRuleMasterProfile();
    const _bpSchemaHint = (bp === 'monster' && _refRm.monsterSchemaHint)
      ? _refRm.monsterSchemaHint
      : bpSchemaHint;
    const fewShots = (_refRm.useDnd35FewShots && typeof this.selectFewShotV3Examples === 'function')
      ? this.selectFewShotV3Examples(rawText, categoryHint, 1)
      : [];
    const fewShotStr = fewShots.length > 0 ? `\n\nCANONICAL OGL V3 REFERENCE EXAMPLE:\n${JSON.stringify(fewShots[0])}` : '';
    const promptText = `${hasRealLockedMech
      ? `Our deterministic 0-token V3 Scriber already extracted verified blocks from part of this rule text, leaving ${partialScribe.mechanicalUnparsedClauses.length} complex clause(s) unparsed.`
      : `Translate the following full ${_refRm.edition} rule text into a complete Pure Canonical V3 entry.`}
Preserve custom/homebrew names and mechanics faithfully — NEVER rename or substitute with a different official sourcebook entry unless an explicit book citation appears.
${_refRm.rawLine}

FULL RULE TEXT:
'''
${rawText}
'''

LOCKED 0-TOKEN V3 BLOCKS (KEEP THESE SEMANTICALLY INTACT):
${JSON.stringify(lockedBlocks)}

REMAINING UNPARSED COMPLEX CLAUSE(S) TO TRANSLATE:
${JSON.stringify(partialScribe.mechanicalUnparsedClauses)}

TASK:
Return 1 complete Pure Canonical V3 entry inside {"entries": [...]} (${isAutoCat ? 'auto-detect the most accurate blueprint across all 12 V3 blueprints: spell, feat, weapon, armor, wondrous, buff, class, item_mod, race, deity, domain, monster' : `blueprint: "${bp}", category: "${categoryHint}"`}) that retains the locked blocks AND translates the remaining unparsed clause(s) into canonical V3 "effects", "powers", "choices", or "modes" (with proper "swapScope", "recipient", and closed "when" conditions).${_bpSchemaHint}${fewShotStr}`;

    const activeProvider = this.detectProviderFromKey(apiKey);
    const modelsToTry = activeProvider === 'gemini'
      ? this._expandGeminiCandidates(this._sanitizeModelList(await this.getAvailableGeminiModels(apiKey, false, 'IMPORT_BATCH')))
      : [this.getProviderConfig(activeProvider).model];
    for (const model of modelsToTry) {
      if (activeProvider === 'gemini' && this._isDeprecatedGeminiModel(model)) continue;
      if (statusTextEl) statusTextEl.textContent = `Refining complex clause(s) ➔ ${model}...`;
      try {
        const res = await this._callV3AiProvider({
          provider: activeProvider,
          model,
          apiKey,
          promptText,
          blueprint: bp || null,
          temperature: 0.1,
          timeoutMs: 22000,
          useSchema: false,
          taskType: 'IMPORT_BATCH'
        });
        if (res.ok && res.text) {
          const parsed = JSON.parse(this.cleanJsonText(res.text));
          let rawList = Array.isArray(parsed.entries) ? parsed.entries : (Array.isArray(parsed) ? parsed : [parsed]);
          if (bp === 'spell') {
            rawList.forEach(item => this._tryBackfillSpellClassLevelsFromText(item, rawText));
          }
          const repairBp = bp || (rawList[0] && rawList[0].blueprint) || 'feat';
          rawList = await this._validateAndRepairAiItems(rawList, repairBp, model, modelsToTry, apiKey, statusTextEl);
          const normRaw = this._enforceCategoryChassis(this.normalizeEntry(rawList[0]), isAutoCat ? '' : categoryHint);
          const norm = normRaw ? this.hydrateCompositeAiEntry(normRaw, rawText) : null;
            if (norm) {
              const semSig = (b) => {
                if (!b || typeof b !== 'object') return '';
                if (b.type === 'stat') {
                  return JSON.stringify(['stat', [...(b.targets || [])].sort(), b.mode || 'flat', b.value ?? null, b.formula || '', b.btype || 'Untyped', b.recipient || 'self']);
                }
                const canon = {};
                Object.keys(b).sort().forEach((k) => { canon[k] = b[k]; });
                return JSON.stringify(canon);
              };
              const seen = new Set((norm.effects || []).map(semSig));
              (lockedBlocks.effects || []).forEach((lb) => {
                const sig = semSig(lb);
                if (!seen.has(sig)) {
                  norm.effects = [lb].concat(norm.effects || []);
                  seen.add(sig);
                }
              });
              if ((lockedBlocks.powers || []).length && !(norm.powers || []).length) norm.powers = lockedBlocks.powers;
              if ((lockedBlocks.choices || []).length && !(norm.choices || []).length) norm.choices = lockedBlocks.choices;
              if (baseEntry.grants?.spellLadder?.length && !(norm.grants?.spellLadder?.length)) {
                norm.grants = Object.assign({}, baseEntry.grants, norm.grants || {}, { spellLadder: baseEntry.grants.spellLadder });
              }
              norm._fromAi = true;
              return [this.ensureV2(norm)];
            }
          }
      } catch (_) {
        // try next model
      }
    }
    // Graceful fallback: return deterministic blocks + rule note if API is unreachable
    if (partialScribe.mechanicalUnparsedClauses && partialScribe.mechanicalUnparsedClauses.length > 0) {
      baseEntry.effects = (baseEntry.effects || []).concat([{
        type: 'effect',
        effectKind: 'rule',
        label: 'Additional Rule Clause',
        text: partialScribe.mechanicalUnparsedClauses.join(' ').slice(0, 280)
      }]);
    }
    const fallbackNorm = this.normalizeEntry(baseEntry);
    if (fallbackNorm && typeof fallbackNorm === 'object') fallbackNorm._fromAi = true;
    return [fallbackNorm];
  },

  // Data-driven gate from 3,667-entry V3 database scan (100% of official titles are <= 7 words, single-line,
  // zero dice notation, zero mechanical verbs). Controls both Tavily and Gemini Google Search Grounding.
  isOfficialTitleLookup(rawQuery) {
    let q = String(rawQuery || '').trim();
    if (!q || q.includes('\n')) return false;
    q = q.replace(/^(?:spell|feat|race|deity|god|patron|domain|weapon|armor|shield|item|wondrous(?:\s+item)?|magic\s+item|potion|crystal|maneuver|stance|class|prestige\s+class|monster|condition|buff|power|vestige|soulmeld|mystery|utterance)\s*:\s*/i, '').trim();
    if (!q || q.length < 2 || q.length > 65) return false;
    const words = q.split(/\s+/).filter(Boolean);
    if (words.length > 7) return false;
    if (this._isHomebrewRulePrompt(q)) return false;
    if (/:\s*.{6,}/.test(q)) return false;
    if (/\b\d+d\d+\b/i.test(q)) return false;
    if (/\bdc\s*\d+\b/i.test(q)) return false;
    if (/\bper\s+(?:day|level|lvl|round|encounter|minute|hour)\b|\/day\b/i.test(q)) return false;
    if (/[+-]\s*\d+\s*(?:hp|hit\s*points?|ac|armor|save|saves|attack|atk|damage|dmg|init|initiative|str|dex|con|int|wis|cha|speed|ft|dr|sr|bonus|penalty|level|lvl)\b/i.test(q)) return false;
    if (/\b(?:grants?|gains?|gives?|deals?|adds?|causes?|imposes?|inflicts?|increases?|reduces?|allows?|whenever|while\s+you|if\s+you|you\s+gain)\b/i.test(q)) return false;
    return true;
  },

  _isHomebrewRulePrompt(cleanQuery) {
    const q = String(cleanQuery || '').trim();
    if (!q) return false;
    const isCatPrefix = /^(?:spell|feat|race|deity|domain|weapon|armor|shield|item|wondrous(?:\s+item)?|magic\s+item|class|prestige\s+class|monster|maneuver|stance|condition|buff|power|vestige|soulmeld|mystery|utterance)\s*:/i.test(q);
    if (!isCatPrefix && /^[^:\n]{2,50}:\s+.{10,}/.test(q)) return true;
    if (/^(?:homebrew|custom|boon|houserule|house\s+rule)\s*[:,\-]/i.test(q) || /\bhomebrew\b/i.test(q)) return true;
    const words = q.split(/\s+/).filter(Boolean);
    const hasMechClause = /\b(grants?|gains?|gives?|confers?|provides?|allows?|deals?|adds?|increases?|reduces?|imposes?|inflicts?|restores?|heals?)\b/i.test(q)
      && /([+\-]\s?\d+|\d+d\d+|\b(?:ac|hp|dr|sr|save|saves|saving throw|initiative|attack|damage|bonus|penalty|resistance|immunity|check|round|minute|hour|ft\.?|feet|swift|immediate|standard|free|move|full[- ]round|action|per day|\/day|armor|speed|teleport|fly|stealth|skill|critical)\b)/i.test(q);
    if (words.length >= 10 && (hasMechClause || /\b(use|allows?|grants?|check to|whenever you|while you|if you|you can|you gain|deals?\s+\d+d\d+|unlock|custom|homebrew)\b/i.test(q))) return true;
    if (words.length >= 5 && (hasMechClause || /\b(check to|whenever you|while you|if you|you can|you gain|deals?\s+\d+d\d+|unlock|custom|homebrew)\b/i.test(q))) return true;
    return false;
  },

  _tavilyResultMatchesQuery(webHit, cleanQuery, effectiveCategory = '') {
    if (!webHit || !Array.isArray(webHit.results) || webHit.results.length === 0) return false;
    const rawTitle = String(cleanQuery || '').split(':')[0].trim();
    const stop = new Set(['the', 'and', 'for', 'with', 'from', 'into', 'spell', 'feat', 'magic', 'item', 'dnd', '35e']);
    const tokens = rawTitle.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !stop.has(w));
    const catLow = String(effectiveCategory || '').toLowerCase().trim();
    const escRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const _tavRm = this._getRuleMasterProfile(null, { allowFallback: true });
    const badSystemRx = (_tavRm && _tavRm.webSearchRejectSystemRe) || /(?:^|[^a-z0-9])(5e|dnd5e|5th\s+edition)(?:[^a-z0-9]|$)/i;
    const badBodyRx = (_tavRm && _tavRm.webSearchRejectBodyRe) || /\b(?:5th edition)\b/i;

    const urlMatchesCat = (urlLow) => {
      if (!catLow || !/(?:dndtools\.net|dnd\.arkalseif\.info)/.test(urlLow)) return true;
      if (['item modifier', 'item_mod', 'magic item', 'wondrous', 'weapon', 'armor', 'shield', 'spell', 'domain', 'class'].includes(catLow) && /\/feats\//.test(urlLow)) return false;
      if (['feat', 'class', 'weapon', 'armor', 'magic item', 'wondrous', 'item modifier', 'item_mod', 'race'].includes(catLow) && /\/spells\//.test(urlLow)) return false;
      if (['feat', 'spell', 'magic item', 'wondrous', 'weapon', 'armor'].includes(catLow) && /\/classes\//.test(urlLow)) return false;
      return true;
    };

    const singleTok = tokens.length === 1 ? tokens[0] : '';
    return webHit.results.some((r) => {
      if (!r) return false;
      const urlLow = String(r.url || '').toLowerCase();
      const rawTitleStr = String(r.title || '').split(/\s*[|\-–—:]\s*/)[0].trim().toLowerCase();
      const titleUrl = `${r.title || ''} ${urlLow}`.toLowerCase();
      const body = `${titleUrl} ${r.content || ''}`.toLowerCase();
      if (badSystemRx.test(titleUrl) || badBodyRx.test(body)) return false;
      if (!urlMatchesCat(urlLow)) return false;
      if (tokens.length === 0) return true;
      if (singleTok) {
        const slugExact = new RegExp(`(?:^|\\/)${escRx(singleTok)}(?:--\\d+|\\/|\\.html?|$)`).test(urlLow);
        const titleStarts = rawTitleStr === singleTok || new RegExp(`^${escRx(singleTok)}(?:\\s|\\(|$)`).test(rawTitleStr);
        return slugExact || titleStarts;
      }
      if (tokens.every(tok => new RegExp(`(?:^|[^a-z0-9])${escRx(tok)}`).test(titleUrl))) return true;
      return tokens.length >= 2 && tokens.every(tok => new RegExp(`(?:^|[^a-z0-9])${escRx(tok)}`).test(body));
    });
  },

  async fetchTavilyRuleSnippet(cleanQuery, category = '', tavilyKey = null, timeoutMs = 9000) {
    const key = String(tavilyKey || this.getTavilyApiKey() || '').trim();
    const query = String(cleanQuery || '').trim();
    if (!key || typeof fetch !== 'function' || query.length < 2 || query.length > 120) {
      return null;
    }

    const _fetchRsId = this._resolveRulesetId();
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const response = await fetch('/api/rule-search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tavily-api-key': key
        },
        body: JSON.stringify({ query, category: category || '', ruleset: _fetchRsId }),
        signal: controller ? controller.signal : undefined
      });
      if (!response || !response.ok) {
        console.warn(`Tavily rule search fallback (HTTP ${response ? response.status : 'unknown'})`);
        return null;
      }
      const data = await response.json();
      const combinedText = data && data.ok && typeof data.combinedText === 'string' ? data.combinedText.trim() : '';
      if (!combinedText) return null;
      return {
        combinedText,
        results: Array.isArray(data.results) ? data.results : []
      };
    } catch (err) {
      console.warn('Tavily rule search unavailable, falling back to Gemini:', (err && err.message) || err);
      return null;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  },

  async fetchSingleAiRuleObjects(query, categoryHint, apiKey, statusTextEl = null) {
    let effectiveCategory = (categoryHint && categoryHint !== 'ALL') ? categoryHint : null;
    let cleanQuery = (query || '').trim();

    const prefixMatch = cleanQuery.match(/^(spell|feat|race|deity|god|patron|domain|weapon|armor|shield|item|magic item|potion|crystal|maneuver|stance|class|condition|buff):\s*/i);
    if (prefixMatch) {
      const p = prefixMatch[1].toLowerCase();
      cleanQuery = cleanQuery.slice(prefixMatch[0].length).trim();
      if (p === 'spell') effectiveCategory = 'Spell';
      else if (p === 'feat') effectiveCategory = 'Feat';
      else if (p === 'race') effectiveCategory = 'Race';
      else if (p === 'deity' || p === 'god' || p === 'patron') effectiveCategory = 'Deity';
      else if (p === 'domain') effectiveCategory = 'Domain';
      else if (p === 'weapon') effectiveCategory = 'Weapon';
      else if (p === 'armor') effectiveCategory = 'Armor';
      else if (p === 'shield') effectiveCategory = 'Shield';
      else if (p === 'item' || p === 'magic item') effectiveCategory = 'Magic Item';
      else if (p === 'potion') effectiveCategory = 'Potion';
      else if (p === 'crystal') effectiveCategory = 'Augment Crystal';
      else if (p === 'maneuver' || p === 'stance') effectiveCategory = 'Maneuver';
      else if (p === 'class') effectiveCategory = 'Class';
      else if (p === 'condition') effectiveCategory = 'Condition';
      else if (p === 'buff') effectiveCategory = 'Buff';
    }

    if (!effectiveCategory || effectiveCategory === 'ALL') {
      throw new Error('Please select a specific Rule Category (e.g., Feat, Spell, Deity, Domain, Class, Weapon) or specify a prefix (e.g. "feat: Shock Trooper" or "domain: Planning") before querying AI.');
    }

    // 0ms Local Resolution before calling Gemini (includes async lazy-chunk load)
    const localHits = await this.resolveLocalZeroTokenQueryAsync(cleanQuery, effectiveCategory);
    if (localHits.length > 0) {
      return this._stampAiResolvedList(localHits);
    }

    // Check for Partial Scribe hit -> Hybrid Partial Scribe + AI Refine (requires Gemini API key)
    // Skip hijack when Unified Crafter IR creation covers this homebrew blueprint + ruleset.
    const catLow = String(effectiveCategory || 'feat').toLowerCase();
    const bpHint = this._mapCategoryToBlueprint(catLow);
    const isHomebrewPre = this._isHomebrewRulePrompt(cleanQuery);
    const _preCtxId = this._resolveRulesetId();
    const _preCtxProf = this._getRuleMasterProfile(_preCtxId, { allowFallback: true });
    const _preBannedCats = new Set(Array.isArray(_preCtxProf && _preCtxProf.bannedCategories) ? _preCtxProf.bannedCategories : []);
    const _preRMH = (typeof window !== 'undefined' && window.RuleMasterHarness) || (typeof globalThis !== 'undefined' && globalThis.RuleMasterHarness) || null;
    const _preIsTrueVancianSpell = bpHint !== 'spell' || catLow === 'spell';
    const _preIsIrEligible = Boolean(_preRMH && _preRMH.IR_COVERAGE && _preRMH.IR_COVERAGE.create && _preRMH.IR_COVERAGE.create[bpHint] && _preIsTrueVancianSpell && !_preBannedCats.has(bpHint) && !_preBannedCats.has(catLow) && isHomebrewPre && typeof _preRMH.crafter?.buildCrafterIrSystemPrompt === 'function');
    if (apiKey && !_preIsIrEligible && typeof RuleEngine !== 'undefined' && typeof RuleEngine.scribeRuleText === 'function' && cleanQuery.length >= 16) {
      const sRes = RuleEngine.scribeRuleText(cleanQuery, { blueprint: bpHint });
      if (sRes && sRes.hasRealMech && sRes.coverage === 'partial') {
        return await this.refinePartialScribeWithAi(cleanQuery, sRes, effectiveCategory, apiKey, statusTextEl);
      }
    }

    // Layer 3 (Optional BYOK): Tavily whitelisted ruleset web lookup -> 0-Token scribe -> Hybrid AI refine
    const tavilyKey = this.getTavilyApiKey();
    const isOfficialLookup = this.isOfficialTitleLookup(cleanQuery);
    if (tavilyKey && isOfficialLookup) {
      if (statusTextEl) {
        statusTextEl.textContent = `Searching ${this._getAssistantMeta().displayName} web sources for "${cleanQuery}"...`;
      }
      const rawWebHit = await this.fetchTavilyRuleSnippet(cleanQuery, effectiveCategory, tavilyKey);
      const webHit = (rawWebHit && this._tavilyResultMatchesQuery(rawWebHit, cleanQuery, effectiveCategory)) ? rawWebHit : null;
      if (rawWebHit && !webHit) {
        console.warn(`Tavily result mismatch for "${cleanQuery}"; ignoring unrelated web hit and falling back to Gemini.`);
      }
      if (webHit && webHit.combinedText && webHit.combinedText.length >= 80 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.scribeRuleText === 'function') {
        const groundedText = `${cleanQuery}\n${webHit.combinedText}`;
        const webScribe = RuleEngine.scribeRuleText(groundedText, { blueprint: bpHint, name: cleanQuery, categoryHint: effectiveCategory });
        if (webScribe && webScribe.entry) {
          const primaryDomain = (webHit.results && webHit.results[0] && webHit.results[0].domain) || '';
          const stampWebEntry = (ent) => {
            if (!ent || typeof ent !== 'object') return ent;
            if (primaryDomain && (!ent.source || ent.source === 'Homebrew / Scribed')) {
              ent.source = `Web (${primaryDomain})`;
            }
            ent._fromWebSearch = true;
            return ent;
          };
          const isTrueSpell = bpHint === 'spell' && !/^(maneuver|stance|power|psionic|vestige|soulmeld|mystery|utterance|invocation)$/i.test(catLow) && (!webScribe.entry.spell?.system || webScribe.entry.spell.system === 'spell');
          const hasCompleteClassLevels = !isTrueSpell || (Array.isArray(webScribe.entry.spell?.classLevels) && webScribe.entry.spell.classLevels.length > 0);
          const hasCompleteDomain = bpHint !== 'domain' || (Array.isArray(webScribe.entry.grants?.spellLadder) && webScribe.entry.grants.spellLadder.length >= 9);
          const hasCompleteChassis = !['weapon', 'armor', 'class', 'monster', 'item_mod', 'wondrous'].includes(bpHint)
            || (bpHint === 'wondrous'
              ? Boolean(webScribe.entry.item && (webScribe.entry.item.slot || Number(webScribe.entry.item.price) > 0))
              : Boolean(webScribe.entry.weapon || webScribe.entry.armor || webScribe.entry.progression || webScribe.entry.monster || webScribe.entry.itemModifier));
          if (webScribe.hasRealMech && webScribe.coverage === 'full' && hasCompleteClassLevels && hasCompleteDomain && hasCompleteChassis) {
            return [stampWebEntry(this._enforceCategoryChassis(this.normalizeEntry(webScribe.entry), effectiveCategory))];
          }
          if (apiKey) {
            const webHasLevelSignal = hasCompleteClassLevels || /\bLevel\s*:/i.test(groundedText);
            if (isTrueSpell && !webHasLevelSignal) {
              console.warn(`Tavily snippet for "${cleanQuery}" lacks spell Level metadata; skipping Hybrid refine and querying Gemini IMPORT_BATCH directly.`);
            } else {
              try {
                const refined = await this.refinePartialScribeWithAi(groundedText, webScribe, effectiveCategory, apiKey, statusTextEl);
                if (Array.isArray(refined) && isTrueSpell) {
                  refined.forEach(r => this._tryBackfillSpellClassLevelsFromText(r, groundedText));
                }
                const isStructurallyValid = Array.isArray(refined) && refined.length > 0 && (
                  (isTrueSpell
                    ? refined.some(r => r && (r.spell?.system === 'maneuver' || (Array.isArray(r.spell?.classLevels) && r.spell.classLevels.length > 0)))
                    : (bpHint === 'domain' ? refined.some(r => r && Array.isArray(r.grants?.spellLadder) && r.grants.spellLadder.length >= 2) : true))
                );
                if (isStructurallyValid) {
                  return refined.map(stampWebEntry);
                }
                console.warn(`Tavily-grounded result for "${cleanQuery}" was structurally incomplete (${bpHint}); falling back to Gemini IMPORT_BATCH.`);
              } catch (webRefErr) {
                console.warn('Tavily-grounded Hybrid refine failed, falling back to Gemini:', (webRefErr && webRefErr.message) || webRefErr);
              }
            }
          }
        }
      }
    }

    if (!apiKey) {
      throw new Error('Could not resolve deterministically from local compendium or Tavily web search. Configure a Google Gemini API key in Settings to craft complex rules with AI.');
    }

    const promptText = this.buildTargetedAiPrompt(cleanQuery, effectiveCategory);
    const isHomebrew = this._isHomebrewRulePrompt(cleanQuery);
    this.emitPersonaEvent({ persona: 'rulemaster', state: 'thinking', message: `Crafting "${cleanQuery}"...` });
    const _rmCtxId = _preCtxId;
    const _rmCtxProf = _preCtxProf;
    const _rmBannedCats = _preBannedCats;
    const RMH = _preRMH;
    const isIrEligible = _preIsIrEligible;
    try {
      const activeProvider = this.detectProviderFromKey(apiKey);
      // Unified Crafter IR path for covered homebrew creation blueprints (falls through on error/empty)
      if (isIrEligible) {
        try {
          const seedDraft = { schemaVersion: 3, ruleset: _rmCtxId, id: `ai_${bpHint}`, blueprint: bpHint, name: cleanQuery.slice(0, 80), effects: [], powers: [], modes: [] };
          const SC = (typeof window !== 'undefined' && window.SrdCompendium) || (typeof globalThis !== 'undefined' && globalThis.SrdCompendium) || null;
          const catalogAll = (SC && typeof SC.getAllLoaded === 'function') ? SC.getAllLoaded(['Weapon', 'Armor', 'Shield', 'Material', 'Enhancement', 'Magic Item', 'Spell', 'Domain']) : [];
          const preRet = RMH.crafter.preRetrieveCatalogCandidates(cleanQuery, catalogAll);
          const catalogCands = (preRet && Array.isArray(preRet.candidates)) ? preRet.candidates : [];
          const irSys = RMH.crafter.buildCrafterIrSystemPrompt({
            rulesetId: _rmCtxId,
            rulesetProfile: _rmCtxProf,
            draft: seedDraft,
            blueprint: bpHint,
            draftRev: RMH.crafter.computeDraftRev(seedDraft),
            blockRefs: [],
            catalogCandidates: catalogCands,
            userPrompt: cleanQuery
          });
          const pSchema = RMH.providers.buildProviderSchema(activeProvider);
          let rawIrRes = await this.askAssistantChat({
            systemPrompt: irSys,
            userPrompt: cleanQuery,
            temperature: 0.1,
            taskType: 'IMPORT_BATCH',
            responseMimeType: 'application/json',
            providerSchema: pSchema,
            providerOverride: activeProvider,
            apiKeyOverride: apiKey,
            timeoutMs: 22000,
            totalTimeoutMs: 32000
          });
          let wire = RMH.providers.parseRawWireResponse(rawIrRes.text);
          let irVal = wire.ok ? RMH.crafter.validateCrafterIR(wire.data) : { ok: false, errors: [wire.error || 'Unparseable IR'] };
          let compiled = irVal.ok ? RMH.crafter.compileCrafterIR(wire.data, { mode: 'create', rulesetId: _rmCtxId, rulesetProfile: _rmCtxProf, blueprint: bpHint, userPrompt: cleanQuery, draft: seedDraft, catalogEntries: catalogAll }) : null;
          let preNorm = null;
          let preSim = null;
          let v3Errs = [];
          const _finalizeCandidate = (cand) => {
            const nb = this._enforceCategoryChassis(this.normalizeEntry(cand), effectiveCategory);
            let nm = this.hydrateCompositeAiEntry(nb, cleanQuery);
            if (nm && typeof RMH.crafter.dedupeChassisEnhancements === 'function') {
              const dd = RMH.crafter.dedupeChassisEnhancements(nm);
              nm = (dd && dd.entry) ? dd.entry : dd;
            }
            const RE = (typeof RuleEngine !== 'undefined' && RuleEngine) || null;
            const errs = (RE && typeof RE.validateV3Entry === 'function' && nm)
              ? (() => { try { const vr = RE.validateV3Entry(nm); return Array.isArray(vr?.errors) ? vr.errors.slice() : []; } catch (e) { return []; } })()
              : [];
            if (nm && this._isTrueSpellEntry(nm, bpHint)) {
              this._tryBackfillSpellClassLevelsFromText(nm, cleanQuery);
              if (!(Array.isArray(nm.spell?.classLevels) && nm.spell.classLevels.length > 0)) {
                errs.push('Spell is missing required spell.classLevels (emit set_meta field:"classLevels" value:"Sor/Wiz 3").');
              }
            }
            if (nm && bpHint === 'domain' && !(Array.isArray(nm.grants?.spellLadder) && nm.grants.spellLadder.length >= 9)) {
              errs.push('Domain is missing complete 1st-9th grants.spellLadder (emit set_meta field:"spellLadder" value:"1: ..., 2: ..., ..., 9: ...").');
            }
            const sm = nm ? RMH.crafter.simulateWithMannequin(nm, null, null, { rulesetId: _rmCtxId, rulesetProfile: _rmCtxProf }) : null;
            return { entry: nm, sim: sm, v3Errors: errs };
          };
          if (compiled && compiled.ok && compiled.entry) {
            const fin = _finalizeCandidate(compiled.entry);
            preNorm = fin.entry;
            preSim = fin.sim;
            v3Errs = fin.v3Errors;
          }
          const repairPlan = RMH.crafter.evaluateRepairNeed({
            validationErrors: (irVal.ok ? [] : (irVal.errors || ['invalid_ir'])).concat(v3Errs),
            droppedClauses: compiled ? compiled.droppedClauses : [],
            mannequinMismatch: Boolean(preSim && preSim.expectedMismatch),
            hasRawV3: Boolean(wire.ok && Array.isArray(wire.data?.ops) && wire.data.ops.some(o => o && o.op === 'raw_v3')),
            repairsUsed: 0
          });
          if (repairPlan.shouldRepair) {
            const repairIssues = (irVal.ok ? (compiled?.droppedClauses || []).concat(v3Errs) : (irVal.errors || []));
            const repairPrompt = `Repair these IR issues ONLY and return the full corrected JSON envelope.\nIssues: ${JSON.stringify(repairIssues)}\nOriginal request: ${cleanQuery}`;
            const repRes = await this.askAssistantChat({
              systemPrompt: irSys,
              userPrompt: repairPrompt,
              temperature: 0.1,
              taskType: 'IMPORT_BATCH',
              responseMimeType: 'application/json',
              providerSchema: pSchema,
              providerOverride: activeProvider,
              apiKeyOverride: apiKey,
              timeoutMs: 18000,
              totalTimeoutMs: 24000
            });
            const repWire = RMH.providers.parseRawWireResponse(repRes.text);
            if (repWire.ok && RMH.crafter.validateCrafterIR(repWire.data).ok) {
              compiled = RMH.crafter.compileCrafterIR(repWire.data, { mode: 'create', rulesetId: _rmCtxId, rulesetProfile: _rmCtxProf, blueprint: bpHint, userPrompt: cleanQuery, draft: seedDraft, catalogEntries: catalogAll });
              if (compiled && compiled.ok && compiled.entry) {
                const fin2 = _finalizeCandidate(compiled.entry);
                preNorm = fin2.entry;
                preSim = fin2.sim;
                v3Errs = fin2.v3Errors;
              } else {
                v3Errs = (v3Errs.length ? v3Errs : ['repair_compile_failed']);
              }
            } else {
              v3Errs = (v3Errs.length ? v3Errs : ['repair_invalid_ir']);
            }
          }
          if (preNorm && preNorm.name && v3Errs.length === 0) {
            preNorm._fromAi = true;
            preNorm._proofSummary = (preSim && preSim.summary) || '';
            preNorm._harnessMeta = { unresolved: compiled.unresolved, conflicts: compiled.conflicts, chips: compiled.chips, aiDesigned: compiled.aiDesigned };
            return [preNorm];
          }
        } catch (irErr) {
          console.warn('Unified Crafter IR creation fell through to legacy V3 path:', (irErr && irErr.message) || irErr);
        }
      }
      const shouldGround = activeProvider === 'gemini' && isOfficialLookup;
      const availableModels = activeProvider === 'gemini'
        ? this._expandGeminiCandidates(this._sanitizeModelList(await this.getAvailableGeminiModels(apiKey, false, 'IMPORT_BATCH')))
        : [this.getProviderConfig(activeProvider).model];
      let lastError = null;
      const attemptErrors = [];

      for (const model of availableModels) {
        if (activeProvider === 'gemini' && this._isDeprecatedGeminiModel(model)) continue;
        if (statusTextEl) {
          statusTextEl.textContent = `Querying "${cleanQuery}" ➔ ${model}...`;
        }

        try {
          const aiRes = await this._callV3AiProvider({
            provider: activeProvider,
            model,
            apiKey,
            promptText,
            blueprint: bpHint,
            temperature: 0.1,
            timeoutMs: 22000,
            useSchema: false,
            useGoogleSearch: shouldGround,
            taskType: 'IMPORT_BATCH'
          });

          if (aiRes.ok && aiRes.text) {
            try {
              const rawAiText = aiRes.text;
              let parsed = null;
              try {
                parsed = JSON.parse(this.cleanJsonText(rawAiText));
              } catch (e) {
                const match = rawAiText.match(/\{[\s\S]*\}/);
                if (match) {
                  parsed = JSON.parse(match[0]);
                } else {
                  throw new Error('AI response is not in valid JSON format.');
                }
              }

              let rawList = [];
              if (parsed && Array.isArray(parsed.entries)) {
                rawList = parsed.entries;
              } else if (Array.isArray(parsed)) {
                rawList = parsed;
              } else if (parsed && typeof parsed === 'object') {
                rawList = [parsed];
              }

              rawList = await this._validateAndRepairAiItems(rawList, bpHint, model, availableModels, apiKey, statusTextEl);

              const normalizedEntries = [];
              rawList.forEach(rawItem => {
                const isArrayRow = Array.isArray(rawItem);
                const normBase = this._enforceCategoryChassis(this.normalizeEntry(rawItem, isArrayRow), effectiveCategory);
                let norm = this.hydrateCompositeAiEntry(normBase, cleanQuery);
                if (RMH && RMH.crafter && typeof RMH.crafter.dedupeChassisEnhancements === 'function') {
                  const dd = RMH.crafter.dedupeChassisEnhancements(norm);
                  norm = (dd && dd.entry) ? dd.entry : dd;
                }
                if (norm && norm.name) {
                  norm._fromAi = true;
                  if (RMH && RMH.crafter && typeof RMH.crafter.simulateWithMannequin === 'function') {
                    norm._proofSummary = RMH.crafter.simulateWithMannequin(norm, null, null, { rulesetId: _rmCtxId, rulesetProfile: _rmCtxProf })?.summary || '';
                  }
                  if (aiRes.grounded) {
                    norm._fromWebSearch = true;
                    norm._groundedByGoogle = true;
                  } else if (!isHomebrew) {
                    norm._unverifiedAiMemory = true;
                  }
                  normalizedEntries.push(norm);
                }
              });
              if (normalizedEntries.length > 0) return normalizedEntries;
            } catch (pErr) {
              lastError = `JSON Parse Error (${model}): ${pErr.message}`;
              attemptErrors.push({ model, message: lastError, retired: false });
            }
          } else {
            lastError = aiRes.error || `HTTP ${aiRes.status} (${model})`;
            attemptErrors.push({ model, message: lastError, retired: Boolean(aiRes.retired) });
          }
        } catch (netErr) {
          if (netErr && netErr.name === 'AbortError') {
            lastError = `Timeout (18s) - ${model} did not respond.`;
          } else {
            lastError = `${netErr.message} (${model})`;
          }
          attemptErrors.push({ model, message: lastError, retired: false });
        }
      }

      throw new Error(this._summarizeGeminiErrors(attemptErrors) || lastError || `No official ${this._getAssistantMeta(null, { allowFallback: true }).displayName} rule or item found for "${query}".`);
    } finally {
      this.emitPersonaEvent({ persona: 'rulemaster', state: 'idle', message: '' });
    }
  },


  // Hybrid Catalog-Grounded AI Assembly:
  // Grounds AI-generated composite weapons/armors/shields against the active runtime SrdCompendium
  // (SRD + mounted MIC/private packs + customDb) and ItemAssembler so base chassis stats, material math,
  // enhancement bonuses, Fortification %, slots, and GP prices are always 100% D&D 3.5e RAW exact while
  // preserving non-catalog / MIC-less / homebrew extra effects[] and powers[].
  hydrateCompositeAiEntry(entry, rawQuery = '') {
    if (!entry || typeof entry !== 'object') return entry;
    const bp = String(entry.blueprint || '').toLowerCase();
    if (bp !== 'weapon' && bp !== 'armor') return entry;

    const SC = (typeof window !== 'undefined' && window.SrdCompendium) || (typeof globalThis !== 'undefined' && globalThis.SrdCompendium) || null;
    const IA = (typeof window !== 'undefined' && window.ItemAssembler) || (typeof globalThis !== 'undefined' && globalThis.ItemAssembler) || null;
    if (!SC || !IA || typeof IA.assemble !== 'function' || typeof SC.getAllLoaded !== 'function') return entry;
    if (typeof SC._ensureNodeEquipmentLoaded === 'function') SC._ensureNodeEquipmentLoaded();

    const compactKey = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const hintText = [String(entry.name || ''), String(rawQuery || '')].filter(Boolean).join(' ').replace(/\(\s*(?:%\s*\d{1,3}|\d{1,3}\s*%)\s*\)/g, ' ').replace(/[()]/g, ' ');

    const isShieldLike = bp === 'armor' && (
      String(entry.armor?.armorType || '').toLowerCase() === 'shield' ||
      String(entry.item?.slot || entry.slot || '').toLowerCase().includes('shield') ||
      /\bshield\b/i.test(String(entry.name || ''))
    );
    const baseTypes = bp === 'weapon' ? ['Weapon'] : (isShieldLike ? ['Shield', 'Armor'] : ['Armor', 'Shield']);
    const candidates = SC.getAllLoaded(baseTypes).slice().sort((a, b) => (b.name || '').length - (a.name || '').length);

    const findBestBaseInText = (txt) => {
      const toks = [...String(txt || '').matchAll(/[a-z0-9'-]+/gi)].map(m => m[0]);
      const candCompact = candidates.map(c => ({ c, key: compactKey(c.name) })).filter(x => x.key.length >= 4);
      for (let win = Math.min(3, toks.length); win >= 1; win--) {
        for (let ti = 0; ti + win <= toks.length; ti++) {
          const wKey = compactKey(toks.slice(ti, ti + win).join(''));
          if (wKey.length < 4) continue;
          const hit = candCompact.find(x => x.key === wKey || (x.key.endsWith('armor') && x.key === wKey + 'armor'));
          if (hit) return hit.c;
        }
      }
      return null;
    };

    const resolveBaseById = (rawId) => {
      if (!rawId) return null;
      const rid = String(rawId).trim();
      const direct = (typeof SC.getById === 'function' && (SC.getById(rid) || SC.getById('arm-' + rid.replace(/_/g, '-')) || SC.getById('wpn-' + rid.replace(/_/g, '-')) || SC.getById('shd-' + rid.replace(/_/g, '-')))) || null;
      if (direct && baseTypes.includes(direct.type)) return direct;
      const rKey = compactKey(rid.replace(/^(?:arm|wpn|shd)[-_]/i, ''));
      return rKey.length >= 4 ? (candidates.find(c => compactKey(c.name) === rKey) || null) : null;
    };

    const baseFromId = resolveBaseById(entry.baseItemId);
    const baseFromName = findBestBaseInText(entry.name || '');
    const baseFromQuery = findBestBaseInText(rawQuery || '');
    const baseItem = baseFromName || baseFromQuery || baseFromId;
    if (!baseItem) return entry;

    // Resolve material dynamically from active runtime catalog
    const mats = typeof SC.getMaterials === 'function' ? SC.getMaterials().slice().sort((a, b) => (b.name || '').length - (a.name || '').length) : [];
    let materialId = null;
    const rawMat = String(entry.material || '').trim();
    if (rawMat && !/^(?:standard|none|mundane|normal|default)$/i.test(rawMat)) {
      const mDirect = (typeof SC.getById === 'function' && SC.getById(rawMat)) ||
        mats.find(m => m.id === rawMat || compactKey(m.name) === compactKey(rawMat.replace(/^mat[-_]/i, '')));
      if (mDirect) materialId = mDirect.id;
    }
    if (!materialId && hintText) {
      for (let i = 0; i < mats.length; i++) {
        const mName = String(mats[i].name || '').trim();
        if (!mName || /^(?:iron|wood|leather|cloth|hide|stone|paper|mundane|crystal|glass|ice)$/i.test(mName)) continue;
        const escM = mName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(`\\b${escM}\\b`, 'i').test(hintText)) {
          materialId = mats[i].id;
          break;
        }
      }
    }

    // Resolve enhancement bonus (+1..+10), falling back to flat Enhancement stat block or text
    let enhBonus = Math.max(0, Math.min(10, Number(entry.enhancementBonus ?? entry.armor?.enhancementBonus ?? entry.weapon?.enhancementBonus) || 0));
    const aiEffects = Array.isArray(entry.effects) ? entry.effects : [];
    let extractedEnhFromEffects = false;
    if (enhBonus === 0) {
      const targetMatch = bp === 'weapon' ? ['attack.weapon', 'atk.weapon'] : ['ac.armor', 'ac.shield'];
      const enhEff = aiEffects.find(e => e && e.type === 'stat' && e.mode === 'flat' && /^enhancement$/i.test(String(e.btype || '')) && Array.isArray(e.targets) && e.targets.some(t => targetMatch.includes(String(t).toLowerCase())) && Number(e.value) > 0 && Number(e.value) <= 10);
      if (enhEff) {
        enhBonus = Math.floor(Number(enhEff.value));
        extractedEnhFromEffects = true;
      }
    }
    if (enhBonus === 0 && hintText) {
      const bm = hintText.match(/(?:^|[\s,(])\+([1-9]|10)(?=[\s,):;]|$)/);
      if (bm) enhBonus = parseInt(bm[1], 10) || 0;
    }

    // Resolve catalog enhancements dynamically (id, name, or order-insensitive 2-word match)
    const availEnhs = typeof SC.getEnhancements === 'function' ? SC.getEnhancements(baseItem.type) : [];
    const enhAliasMatch = (enhObj, text) => {
      const rawName = String(enhObj.name || '').trim();
      if (!rawName) return false;
      const stripped = rawName.replace(/\[[^\]]*\]/g, '').replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
      const forms = new Set([rawName, stripped]);
      if (stripped.includes(',')) {
        const parts = stripped.split(',').map(s => s.trim()).filter(Boolean);
        if (parts.length === 2) forms.add(`${parts[1]} ${parts[0]}`).add(`${parts[0]} ${parts[1]}`);
      } else {
        const w2 = stripped.split(/\s+/).filter(Boolean);
        if (w2.length === 2) forms.add(`${w2[0]} ${w2[1]}`).add(`${w2[1]} ${w2[0]}`);
      }
      for (const f of forms) {
        if (!f) continue;
        const escF = f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(`\\b${escF}\\b`, 'i').test(text)) return true;
      }
      return false;
    };
    const enhIdSet = new Set();
    if (Array.isArray(entry.enhancements)) {
      entry.enhancements.forEach((eRef) => {
        const refStr = typeof eRef === 'string' ? eRef.trim() : String((eRef && (eRef.id || eRef.name)) || '').trim();
        if (!refStr) return;
        const hit = availEnhs.find(e => e.id === refStr || compactKey(e.name) === compactKey(refStr) || enhAliasMatch(e, refStr));
        if (hit) enhIdSet.add(hit.id);
      });
    }
    if (hintText && availEnhs.length > 0) {
      const sortedEnhs = availEnhs.slice().sort((a, b) => (b.name || '').length - (a.name || '').length);
      sortedEnhs.forEach((enh) => {
        if (enhIdSet.has(enh.id)) return;
        if (enhAliasMatch(enh, hintText)) enhIdSet.add(enh.id);
      });
    }
    const catalogEnhIds = Array.from(enhIdSet);

    if (!materialId && enhBonus === 0 && catalogEnhIds.length === 0) return entry;

    let assembled = null;
    try {
      assembled = IA.assemble({
        baseItem,
        baseItemId: baseItem.id,
        material: materialId,
        enhancementBonus: enhBonus,
        enhancements: catalogEnhIds,
        source: entry.source || 'Catalog-Grounded AI Assembly'
      });
    } catch (_) {
      return entry;
    }
    if (!assembled) return entry;

    const hasFortEnh = catalogEnhIds.some(id => /fortification/i.test(id));
    const dupTargetSet = new Set(bp === 'weapon' ? ['attack.weapon', 'atk.weapon', 'damage.weapon', 'dmg.weapon'] : ['ac.armor', 'ac.shield']);
    const broadDupWeaponTargets = new Set(['atk.melee', 'dmg.melee', 'atk.all', 'dmg.all']);
    const extraEffects = aiEffects.filter((eff) => {
      if (!eff || typeof eff !== 'object') return false;
      if (enhBonus > 0 && eff.type === 'stat' && (eff.mode === 'flat' || !eff.mode) && /^enhancement$/i.test(String(eff.btype || '')) && Array.isArray(eff.targets) && eff.targets.length > 0) {
        const tgts = eff.targets.map(t => String(t).toLowerCase());
        if (tgts.every(t => dupTargetSet.has(t))) return false;
        if (bp === 'weapon' && !eff.condition && Number(eff.value) === enhBonus && tgts.every(t => dupTargetSet.has(t) || broadDupWeaponTargets.has(t))) {
          return false;
        }
      }
      if (hasFortEnh && eff.type === 'defense') {
        const dm = String(eff.mode || '').toLowerCase();
        if (dm === 'fortification %' || dm === 'fortification') return false;
        if (dm === 'immunity' && /\bcrit(?:ical)?\b/i.test(String(eff.what || ''))) return false;
      }
      if (extractedEnhFromEffects && eff.type === 'stat' && eff.mode === 'flat' && /^enhancement$/i.test(String(eff.btype || '')) && Array.isArray(eff.targets) && eff.targets.every(t => dupTargetSet.has(String(t).toLowerCase()))) {
        return false;
      }
      return true;
    });

    const aiPrice = Number(entry.gpValue ?? entry.item?.price ?? entry.priceGp ?? entry.cost) || 0;
    const hasExtras = extraEffects.length > 0 || (Array.isArray(entry.powers) && entry.powers.length > 0);
    const mergedPrice = hasExtras ? Math.max(Number(assembled.cost) || 0, aiPrice) : (Number(assembled.cost) || aiPrice);

    const merged = Object.assign({}, entry, {
      baseItemId: assembled.baseItemId,
      material: assembled.material,
      materialName: assembled.materialName,
      enhancementBonus: assembled.enhancementBonus,
      enhancements: assembled.enhancements.slice(),
      effectiveEnhancement: assembled.effectiveEnhancement,
      weight: assembled.weight,
      weightLb: assembled.weight,
      cost: mergedPrice,
      gpValue: mergedPrice,
      priceGp: mergedPrice,
      slot: assembled.slot || entry.slot,
      effectiveWeightCategory: assembled.effectiveWeightCategory || entry.effectiveWeightCategory,
      speed30: assembled.speed30 || entry.speed30,
      speed20: assembled.speed20 || entry.speed20,
      ruleFlags: Object.assign({}, entry.ruleFlags || {}, assembled.ruleFlags || {}),
      tacticalBadges: Array.isArray(assembled.tacticalBadges) ? assembled.tacticalBadges.slice() : (entry.tacticalBadges || []),
      effects: (Array.isArray(assembled.effects) ? assembled.effects.slice() : []).concat(extraEffects),
      item: Object.assign({}, entry.item || {}, {
        subtype: bp === 'weapon' ? 'Weapon' : (isShieldLike ? 'Shield' : 'Armor'),
        slot: assembled.slot || (entry.item && entry.item.slot) || (bp === 'weapon' ? 'Weapon' : 'Body'),
        price: mergedPrice,
        consumable: false
      }),
      _groundedComposite: true
    });
    if (bp === 'armor' && assembled.armor) {
      merged.armor = Object.assign({}, assembled.armor);
      merged.acBonus = assembled.armor.armorBonus;
      merged.maxDex = assembled.armor.maxDex;
      merged.checkPenalty = assembled.armor.armorCheckPenalty;
      merged.spellFailure = assembled.armor.arcaneSpellFailure;
    } else if (bp === 'weapon' && assembled.weapon) {
      merged.weapon = Object.assign({}, assembled.weapon);
      const rawAiDice = String(entry.weapon?.damageDice || entry.weapon?.damage || entry.weapon?.dice || '').trim();
      const baseAssembledDice = String(assembled.weapon.damageDice || '').trim().toLowerCase();
      if (/^\d+d\d+$/i.test(rawAiDice) && rawAiDice.toLowerCase() !== baseAssembledDice && new RegExp(`\\b${rawAiDice}\\b`, 'i').test(String(rawQuery || ''))) {
        const customDice = rawAiDice.toLowerCase();
        merged.weapon.damageDice = customDice;
        if (Array.isArray(merged.modes)) {
          merged.modes = merged.modes.map((m) => {
            if (!m || typeof m !== 'object') return m;
            const mc = Object.assign({}, m);
            if (String(mc.damageDice || '').trim().toLowerCase() === baseAssembledDice) mc.damageDice = customDice;
            if (mc.weapon && typeof mc.weapon === 'object' && String(mc.weapon.damageDice || '').trim().toLowerCase() === baseAssembledDice) {
              mc.weapon = Object.assign({}, mc.weapon, { damageDice: customDice });
            }
            return mc;
          });
        }
      }
    }
    return merged;
  },

  _stampAiResolvedList(list) {
    if (!Array.isArray(list)) return list;
    return list.map((item) => {
      if (!item || typeof item !== 'object') return item;
      const cloned = Object.assign({}, item);
      if (!cloned._fromLocalSiteDb) cloned._fromAi = true;
      return cloned;
    });
  },

  async fetchSingleAiRuleEntries(query, categoryHint, apiKey, statusTextEl = null) {
    return await this.fetchSingleAiRuleObjects(query, categoryHint, apiKey, statusTextEl);
  },

  async fetchDeityViaAi(deityName, statusTextEl = null) {
    const localHits = await this.resolveLocalZeroTokenQueryAsync(deityName, 'Deity');
    const localDeity = localHits.find(e => e && String(e.type).toLowerCase() === 'deity');
    if (localDeity) return this._stampAiResolvedList([localDeity])[0];

    const apiKey = this.getProviderApiKey();
    const tavilyKey = typeof this.getTavilyApiKey === 'function' ? this.getTavilyApiKey() : '';
    if (!apiKey && !tavilyKey) {
      if (typeof this.promptApiKey === 'function') this.promptApiKey();
      throw new Error('AI provider API key is not configured.');
    }
    const entries = await this.fetchSingleAiRuleObjects(deityName, 'Deity', apiKey, statusTextEl);
    if (!entries || !entries.length) {
      throw new Error(`No official ${this._getAssistantMeta(null, { allowFallback: true }).displayName} deity or patron found for "${deityName}".`);
    }
    const deityEntry = entries.find(e => e && (e.type === 'Deity' || String(e.type).toLowerCase() === 'deity')) || entries[0];
    if (!deityEntry || !deityEntry.name) {
      throw new Error(`Invalid or empty deity data returned for "${deityName}".`);
    }
    deityEntry.type = 'Deity';
    deityEntry.alignment = deityEntry.alignment || 'Any';
    deityEntry.domains = Array.isArray(deityEntry.domains) ? deityEntry.domains : [];
    if (!deityEntry.favoredWeapon && typeof deityEntry.weapon === 'string' && deityEntry.weapon.trim()) {
      deityEntry.favoredWeapon = deityEntry.weapon.trim();
    }
    if (typeof deityEntry.weapon === 'string') delete deityEntry.weapon;
    return deityEntry;
  },

  async fetchDomainViaAi(domainName, statusTextEl = null) {
    const cleanName = (domainName || '').trim();
    if (!cleanName) {
      throw new Error('Please enter a valid domain name.');
    }

    // 1. Check local compendium first (Zero-Token resolution)
    if (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getDomain === 'function') {
      const localDom = window.SrdCompendium.getDomain(cleanName);
      if (localDom) return this._stampAiResolvedList([this.normalizeEntry(localDom)])[0];
    }

    const localHits = await this.resolveLocalZeroTokenQueryAsync(cleanName, 'Domain');
    const localDomain = localHits.find(e => e && String(e.type).toLowerCase() === 'domain');
    if (localDomain) return this._stampAiResolvedList([this.normalizeEntry(localDomain)])[0];

    const apiKey = this.getProviderApiKey();
    const tavilyKey = typeof this.getTavilyApiKey === 'function' ? this.getTavilyApiKey() : '';
    if (!apiKey && !tavilyKey) {
      if (typeof this.promptApiKey === 'function') this.promptApiKey();
      throw new Error('AI provider API key is not configured.');
    }

    const entries = await this.fetchSingleAiRuleObjects(cleanName, 'Domain', apiKey, statusTextEl);
    if (!entries || !entries.length) {
      throw new Error(`No official ${this._getAssistantMeta(null, { allowFallback: true }).displayName} domain found for "${cleanName}".`);
    }

    const domainEntry = entries.find(e => e && (e.type === 'Domain' || String(e.type).toLowerCase() === 'domain')) || entries[0];
    if (!domainEntry || !domainEntry.name) {
      throw new Error(`Invalid or empty domain data returned for "${cleanName}".`);
    }

    return this.normalizeEntry(domainEntry);
  },

  async fetchRaceViaAi(raceName, statusTextEl = null) {
    const localHits = await this.resolveLocalZeroTokenQueryAsync(raceName, 'Race');
    const localRace = localHits.find(e => e && String(e.type).toLowerCase() === 'race');
    if (localRace) return this._stampAiResolvedList([localRace])[0];

    const apiKey = this.getProviderApiKey();
    const tavilyKey = typeof this.getTavilyApiKey === 'function' ? this.getTavilyApiKey() : '';
    if (!apiKey && !tavilyKey) {
      if (typeof this.promptApiKey === 'function') this.promptApiKey();
      throw new Error('AI provider API key is not configured.');
    }
    const entries = await this.fetchSingleAiRuleObjects(raceName, 'Race', apiKey, statusTextEl);
    if (!entries || !entries.length) {
      throw new Error(`No official ${this._getAssistantMeta(null, { allowFallback: true }).displayName} race found for "${raceName}".`);
    }
    const raceEntry = entries.find(e => e && (e.type === 'Race' || String(e.type).toLowerCase() === 'race')) || entries[0];
    raceEntry.type = 'Race';
    if (!raceEntry.size) raceEntry.size = 'Medium';
    if (!raceEntry.baseSpeed) raceEntry.baseSpeed = 30;
    if (!Array.isArray(raceEntry.traits) && (raceEntry.benefit || raceEntry.description)) {
      raceEntry.traits = [{ name: 'Racial Traits', desc: raceEntry.benefit || raceEntry.description }];
    }
    return raceEntry;
  },

  async fetchSingleAiRuleRows(query, categoryHint, apiKey, statusTextEl = null) {
    return await this.fetchSingleAiRuleObjects(query, categoryHint, apiKey, statusTextEl);
  },

  normalizeDatabaseList(list) {
    return this.convertRowsToEntries(list);
  },

  convertRowsToEntries(rows) {
    if (!Array.isArray(rows)) return [];
    return rows.map(r => {
      if (r && typeof r === 'object' && !Array.isArray(r)) {
        return this.normalizeEntry(r, false);
      }
      if (Array.isArray(r)) {
        return this.normalizeEntry(r, !r.type && !r.benefit);
      }
      return r;
    }).filter(Boolean);
  },


  getChildrenForEntry(item) {
    if (!item || typeof item !== 'object') return [];
    return Array.isArray(item.modes) ? item.modes : [];
  },

  // Equip or learn Canonical V2 entry into active character
  async equipItem(rawItem) {
    if (typeof character === 'undefined' || !character || !rawItem) return;
    const item = this.ensureV2(rawItem);
    const type = (item.type || '').toLowerCase();
    const cat = item.category || item.type || 'Other';
    const catLower = String(cat || '').toLowerCase();

    // 1. Ensure item is placed in character.gearPool (except pure Feats/Spells/Maneuvers/Stances/Racial Traits/Flaws/Deities/Domains/Special Abilities/Homebrew)
    const nonPhysicalTypes = ['feat', 'spell', 'maneuver', 'stance', 'flaw', 'racial trait', 'race', 'deity', 'domain', 'cleric domain', 'special ability', 'dm grant', 'homebrew', 'boon', 'class feature', 'trait', 'synergy', 'template'];
    const isNonPhysical = nonPhysicalTypes.includes(type) || nonPhysicalTypes.includes(catLower) || String(item.id || '').startsWith('ability_') || String(item.id || '').startsWith('feat_') || String(item.id || '').startsWith('boon_');
    if (type === 'deity') {
      if (typeof selectDeityItem === 'function') {
        selectDeityItem(item.name);
      } else {
        character.deity = item.name;
      }
      if (typeof saveStateToStorage === 'function') saveStateToStorage(true);
      if (typeof showDiceTopToast === 'function') {
        showDiceTopToast({ title: 'Deity Selected', breakdown: `${item.name} selected as character deity.`, icon: item.icon || '✨' });
      }
      return;
    }
    if (type === 'domain' || type === 'cleric domain') {
      if (typeof showDiceTopToast === 'function') {
        showDiceTopToast({ title: 'Domain Ready', breakdown: `${item.name} saved to Custom DB and available in the Cleric Domain Picker.`, icon: item.icon || '⚜️' });
      }
      return;
    }
    if (type === 'race') {
      if (typeof selectRaceItem === 'function') {
        selectRaceItem(item.name);
      } else {
        character.race = item.name;
      }
      if (typeof saveStateToStorage === 'function') saveStateToStorage(true);
      if (typeof showDiceTopToast === 'function') {
        showDiceTopToast({ title: 'Race Selected', breakdown: `${item.name} selected as character race.`, icon: '🧬' });
      }
      return;
    }
    let poolExisting = null;
    if (!isNonPhysical) {
      const rawSlot = (item.slot && item.slot !== 'None') ? item.slot : (item.item?.slot && item.item.slot !== 'None' ? item.item.slot : '');
      const itemCost = Number(item.priceGp ?? item.item?.price ?? item.gpValue ?? item.cost) || 0;
      const itemCl = item.casterLevel ?? item.item?.casterLevel;
      const rawItemText = typeof item.text === 'string' ? item.text : (item.text?.summary || '');
      if (!character.gearPool) character.gearPool = [];
      poolExisting = character.gearPool.find(p => (p.id && p.id === item.id) || (p.name || '').toLowerCase().trim() === (item.name || '').toLowerCase().trim());
      if (!poolExisting) {
        poolExisting = {
          schemaVersion: 3,
          id: item.id || `gear_${Date.now()}`,
          blueprint: item.blueprint || 'wondrous',
          baseItemId: item.baseItemId || null,
          name: item.name,
          masterDbName: item.name,
          category: cat,
          slot: rawSlot || cat,
          qty: 1,
          weight: Number(item.weight ?? item.weightLb) || 0,
          cost: itemCost,
          desc: item.benefit || item.description || item.shortDescription || rawItemText || '',
          ...(itemCl ? { casterLevel: itemCl } : {}),
          ...(item.item && typeof item.item === 'object' ? { item: JSON.parse(JSON.stringify(item.item)) } : {}),
          choices: Array.isArray(item.choices) ? JSON.parse(JSON.stringify(item.choices)) : [],
          effects: Array.isArray(item.effects) ? JSON.parse(JSON.stringify(item.effects)) : [],
          powers: Array.isArray(item.powers) ? JSON.parse(JSON.stringify(item.powers)) : [],
          modes: Array.isArray(item.modes) ? JSON.parse(JSON.stringify(item.modes)) : [],
          weapon: item.weapon ? JSON.parse(JSON.stringify(item.weapon)) : undefined,
          armor: item.armor ? JSON.parse(JSON.stringify(item.armor)) : undefined,
          weaponStats: item.weaponStats ? JSON.parse(JSON.stringify(item.weaponStats)) : null,
          armorStats: item.armorStats ? JSON.parse(JSON.stringify(item.armorStats)) : null,
          ruleFlags: item.ruleFlags ? JSON.parse(JSON.stringify(item.ruleFlags)) : {},
          tacticalBadges: Array.isArray(item.tacticalBadges) ? [...item.tacticalBadges] : [],
          isBelt: rawSlot.toLowerCase().includes('belt') || cat.toLowerCase().includes('consumable'),
          isEquipped: false
        };
        character.gearPool.push(poolExisting);
      }
    }

    if (type === 'weapon') {
      if (!character.weapons) character.weapons = [];
      const isTwoHand = typeof RuleEngine !== 'undefined' && typeof RuleEngine.isTwoHandedWeapon === 'function' ? RuleEngine.isTwoHandedWeapon(item) : false;
      const hasOversized = typeof RuleEngine !== 'undefined' && typeof RuleEngine.hasOversizedWeaponFeat === 'function' ? RuleEngine.hasOversizedWeaponFeat(character) : false;
      const wStats = this.resolveWeaponStats(item);
      const primaryDamage = wStats.baseDamage || item.weapon?.damageDice || '1d8';
      const primaryDmgType = (Array.isArray(wStats.damageTypes) && wStats.damageTypes.length ? wStats.damageTypes.join('/') : (item.weapon?.dmgType || 'Slashing'));

      const newWep = {
        schemaVersion: 3,
        id: item.id,
        blueprint: 'weapon',
        baseItemId: item.baseItemId || null,
        name: item.name,
        grip: isTwoHand ? '2-Hand' : (item.slot === 'Off-Hand' ? 'Off-Hand' : '1-Hand'),
        enhancementBonus: Number(item.enhancementBonus) || 0,
        material: item.material || null,
        enhancements: Array.isArray(item.enhancements) ? [...item.enhancements] : [],
        choices: Array.isArray(item.choices) ? JSON.parse(JSON.stringify(item.choices)) : [],
        effects: Array.isArray(item.effects) ? JSON.parse(JSON.stringify(item.effects)) : [],
        powers: Array.isArray(item.powers) ? JSON.parse(JSON.stringify(item.powers)) : [],
        modes: Array.isArray(item.modes) ? JSON.parse(JSON.stringify(item.modes)) : [],
        weapon: item.weapon ? JSON.parse(JSON.stringify(item.weapon)) : {
          category: wStats.category || 'Martial',
          handedness: isTwoHand ? 'Two-Handed' : (wStats.handedness || 'One-Handed'),
          damageDice: primaryDamage,
          dmgType: primaryDmgType,
          baseCritRange: Number(wStats.critMin) || 20,
          critMultiplier: Number(wStats.critMult) || 2,
          rangeIncrement: Number(wStats.rangeIncrement) || null
        },
        weaponStats: {
          category: wStats.category || 'Martial',
          handedness: isTwoHand ? 'Two-Handed' : (wStats.handedness || 'One-Handed'),
          baseDamage: primaryDamage,
          critMin: Number(wStats.critMin) || 20,
          critMult: Number(wStats.critMult) || 2,
          damageTypes: Array.isArray(wStats.damageTypes) ? [...wStats.damageTypes] : [primaryDmgType],
          rangeIncrement: Number(wStats.rangeIncrement) || 0,
          finessable: Boolean(wStats.finessable),
          isLight: Boolean(wStats.isLight)
        },
        ruleFlags: item.ruleFlags ? JSON.parse(JSON.stringify(item.ruleFlags)) : {},
        tacticalBadges: Array.isArray(item.tacticalBadges) ? [...item.tacticalBadges] : [],
        tags: Array.isArray(item.tags) ? [...item.tags] : []
      };
      if (isTwoHand && !newWep.tags.includes('two-handed')) {
        newWep.tags.push('two-handed');
      }

      const existingWepIdx = character.weapons.findIndex(w => (w.id && w.id === item.id) || (w.name || '').toLowerCase() === item.name.toLowerCase());
      if (existingWepIdx >= 0) character.weapons[existingWepIdx] = newWep;
      else character.weapons.push(newWep);

      character.activeWeapon = item.name;
      if (poolExisting) poolExisting.isEquipped = true;

      let unequippedOffHandName = null;
      if (character.bodySlots) {
        if (isTwoHand && !hasOversized && character.bodySlots.offHand && character.bodySlots.offHand.name && character.bodySlots.offHand.name !== '-') {
          unequippedOffHandName = character.bodySlots.offHand.name;
          const pItem = (character.gearPool || []).find(p => p.name === unequippedOffHandName);
          if (pItem) pItem.isEquipped = false;
          character.bodySlots.offHand = { name: '-', active: false, weight: 0, cost: 0, desc: '' };
        }

        character.bodySlots.mainHand = {
          schemaVersion: 3,
          id: item.id,
          blueprint: 'weapon',
          baseItemId: item.baseItemId || null,
          name: item.name,
          masterDbName: item.name,
          active: true,
          category: 'Weapon',
          weight: Number(item.weight ?? item.weightLb) || 0,
          cost: Number(item.cost ?? item.priceGp) || 0,
          desc: item.benefit || item.description || '',
          choices: Array.isArray(item.choices) ? JSON.parse(JSON.stringify(item.choices)) : [],
          effects: Array.isArray(item.effects) ? JSON.parse(JSON.stringify(item.effects)) : [],
          powers: Array.isArray(item.powers) ? JSON.parse(JSON.stringify(item.powers)) : [],
          modes: Array.isArray(item.modes) ? JSON.parse(JSON.stringify(item.modes)) : [],
          weapon: JSON.parse(JSON.stringify(newWep.weapon)),
          ruleFlags: item.ruleFlags ? JSON.parse(JSON.stringify(item.ruleFlags)) : {},
          tacticalBadges: Array.isArray(item.tacticalBadges) ? [...item.tacticalBadges] : []
        };
      }
      if (unequippedOffHandName) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            title: 'Weapon Equipped',
            breakdown: `Off-hand "${unequippedOffHandName}" unequipped because "${item.name}" is a Two-Handed weapon.`,
            icon: '⚔️'
          });
        } else {
          notify(`⚔️ "${item.name}" is a Two-Handed weapon! Off-hand "${unequippedOffHandName}" has been unequipped.`, 'info');
        }
      } else {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            title: 'Weapon Equipped',
            breakdown: `"${item.name}" equipped and added to inventory.`,
            icon: '⚔️'
          });
        } else {
          notify(`⚔️ "${item.name}" equipped and added to inventory!`, 'success');
        }
      }
    } else if (type === 'spell') {
      if (!character.spellcasting) character.spellcasting = { slots: [], knownSpells: [] };
      if (!character.spellcasting.knownSpells) character.spellcasting.knownSpells = [];
      const spSchool = item.spell?.school || item.school || 'Universal';
      const spAction = item.delivery?.action || item.action || 'Standard Action';
      const spRange = item.delivery?.range || item.range || 'Close';
      const spSr = item.delivery?.spellResistance ?? item.sr ?? '';
      character.spellcasting.knownSpells.push({
        schemaVersion: 3,
        id: item.id,
        blueprint: 'spell',
        level: Number(item.level) || 1,
        name: item.name,
        school: spSchool,
        action: spAction,
        range: spRange,
        ...(spSr !== '' ? { sr: spSr } : {}),
        ...(item.spell ? { spell: JSON.parse(JSON.stringify(item.spell)) } : {}),
        ...(item.delivery ? { delivery: JSON.parse(JSON.stringify(item.delivery)) } : {}),
        ...(item.lifecycle ? { lifecycle: JSON.parse(JSON.stringify(item.lifecycle)) } : {}),
        benefit: item.benefit || item.description || item.text || '',
        choices: Array.isArray(item.choices) ? JSON.parse(JSON.stringify(item.choices)) : [],
        effects: Array.isArray(item.effects) ? JSON.parse(JSON.stringify(item.effects)) : [],
        powers: Array.isArray(item.powers) ? JSON.parse(JSON.stringify(item.powers)) : [],
        modes: Array.isArray(item.modes) ? JSON.parse(JSON.stringify(item.modes)) : [],
        ruleFlags: item.ruleFlags ? JSON.parse(JSON.stringify(item.ruleFlags)) : {}
      });
      notify(`🔮 "${item.name}" added to Spells Known!`, 'success');
    } else if (type === 'maneuver') {
      if (!character.tomeOfBattle) character.tomeOfBattle = { initiatorLevel: 1, readiedManeuvers: [], stancesKnown: [] };
      if (!character.tomeOfBattle.readiedManeuvers) character.tomeOfBattle.readiedManeuvers = [];
      character.tomeOfBattle.readiedManeuvers.push({
        schemaVersion: 3,
        id: item.id,
        blueprint: 'spell',
        name: item.name,
        level: Number(item.level) || 1,
        discipline: item.discipline || 'Iron Heart',
        action: item.action || 'Standard Action',
        expended: false,
        notes: item.benefit || item.description || '',
        effects: Array.isArray(item.effects) ? JSON.parse(JSON.stringify(item.effects)) : [],
        modes: Array.isArray(item.modes) ? JSON.parse(JSON.stringify(item.modes)) : []
      });
      notify(`⚔️ "${item.name}" added to Readied Maneuvers!`, 'success');
    } else if (type === 'stance') {
      if (!character.tomeOfBattle) character.tomeOfBattle = { initiatorLevel: 1, readiedManeuvers: [], stancesKnown: [] };
      if (!character.tomeOfBattle.stancesKnown) character.tomeOfBattle.stancesKnown = [];
      character.tomeOfBattle.stancesKnown.push({
        schemaVersion: 3,
        id: item.id,
        blueprint: 'spell',
        name: item.name,
        discipline: item.discipline || 'Shadow Hand',
        level: Number(item.level) || 1,
        benefit: item.benefit || item.description || '',
        effects: Array.isArray(item.effects) ? JSON.parse(JSON.stringify(item.effects)) : []
      });
      character.activeStance = item.name;
    } else if (type === 'flaw' || cat.toLowerCase() === 'flaw' || item.name.toLowerCase().startsWith('flaw:')) {
      if (character.level > 1) {
        const proceed = (await DnDUI.confirm(`⚠️ Per D&D 3.5e Unearthed Arcana rules, Flaws can only be selected at 1st Level during character creation. Your current level is ${character.level}.\n\nDo you still want to add the "${item.name}" flaw?`));
        if (!proceed) return;
        if (typeof character === 'undefined' || !character) return;
      }
      if (!character.feats) character.feats = [];
      const cleanName = item.name.replace(/^flaw:\s*/i, '').trim();
      const existingFlawIdx = character.feats.findIndex(f => (typeof f === 'string' ? f : f.name).toLowerCase().trim() === cleanName.toLowerCase());
      const flawObj = {
        schemaVersion: 3,
        id: item.id,
        blueprint: 'feat',
        name: cleanName,
        type: 'Flaw',
        category: 'Flaw',
        slotDiff: 1,
        source: item.source || 'Unearthed Arcana, p. 91',
        benefit: item.benefit || item.description || 'Grants 1 bonus feat in exchange for this flaw.',
        effects: Array.isArray(item.effects) ? JSON.parse(JSON.stringify(item.effects)) : [],
        ruleFlags: Object.assign({ isFlaw: true, grantsBonusFeat: 1 }, item.ruleFlags || {})
      };
      if (existingFlawIdx >= 0) {
        character.feats[existingFlawIdx] = flawObj;
      } else {
        character.feats.push(flawObj);
      }
      if (Array.isArray(character.levelProgression) && character.levelProgression[0]) {
        const row0 = character.levelProgression[0];
        if (!Array.isArray(row0.feats)) row0.feats = [];
        row0.feats = row0.feats.filter(fStr => {
          const rName = String(fStr).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/, '').trim().toLowerCase();
          return rName !== cleanName.toLowerCase();
        });
        row0.feats.push(`⚠️ [Flaw] ${cleanName}`);
      }
      if (typeof saveStateToStorage === 'function') saveStateToStorage(true);
      if (typeof renderAll === 'function') renderAll();
      if (typeof showDiceTopToast === 'function') {
        showDiceTopToast({
          icon: '⚠️',
          title: `Flaw Added: ${cleanName}`,
          breakdown: '🎖️ +1 Flaw Bonus Feat slot unlocked! Select your bonus feat now.'
        });
      }
      if (typeof openQuickFeatPickerForLevel === 'function') {
        setTimeout(() => openQuickFeatPickerForLevel(0, 'Flaw Bonus Feat', true), 180);
      }
    } else if (type === 'racial trait' || cat.toLowerCase() === 'racial trait' || (item.category && item.category.toLowerCase().includes('racial'))) {
      if (character.level > 1) {
        const proceed = (await DnDUI.confirm(`⚠️ Racial traits are normally determined at 1st Level. Do you still want to add "${item.name}"?`));
        if (!proceed) return;
        if (typeof character === 'undefined' || !character) return;
      }
      if (!character.specialAbilities) character.specialAbilities = [];
      const cleanName = item.name.trim();
      if (!character.specialAbilities.some(a => (typeof a === 'string' ? a : a.name).toLowerCase().trim() === cleanName.toLowerCase())) {
        character.specialAbilities.push({
          schemaVersion: 3,
          id: item.id,
          blueprint: 'feat',
          name: cleanName,
          category: 'Racial Trait',
          source: item.source || 'PHB',
          benefit: item.benefit || '',
          effects: Array.isArray(item.effects) ? JSON.parse(JSON.stringify(item.effects)) : [],
          powers: Array.isArray(item.powers) ? JSON.parse(JSON.stringify(item.powers)) : []
        });
      }
      if (item.grantsBonusFeat || cleanName.toLowerCase().includes('bonus feat')) {
        notify(`🧬 Racial trait "${item.name}" added! This trait grants 1 extra bonus feat.`, 'success');
        if (typeof openFeatPickerModal === 'function') {
          setTimeout(() => openFeatPickerModal(false), 200);
        }
      } else {
        notify(`🧬 Racial trait "${item.name}" added to character!`, 'success');
      }
    } else if (type === 'feat') {
      if (!character.feats) character.feats = [];
      character.feats.push(item.name);
      notify(`✨ Feat "${item.name}" added to character!`, 'success');
    } else if (['special ability', 'dm grant', 'homebrew', 'boon', 'class feature', 'synergy', 'trait', 'template'].includes(type) || ['special ability', 'dm grant', 'homebrew', 'boon', 'class feature', 'synergy', 'trait', 'template'].includes(catLower) || String(item.id || '').startsWith('ability_') || String(item.id || '').startsWith('boon_')) {
      if (!Array.isArray(character.specialAbilities)) character.specialAbilities = [];
      const existingIdx = character.specialAbilities.findIndex(a => {
        if (!a) return false;
        if (typeof a === 'string') return a.toLowerCase().trim() === String(item.name || '').toLowerCase().trim();
        return (item.id && String(a.id || '') === String(item.id)) || String(a.name || '').toLowerCase().trim() === String(item.name || '').toLowerCase().trim();
      });
      if (existingIdx >= 0) {
        character.specialAbilities[existingIdx] = Object.assign({}, typeof character.specialAbilities[existingIdx] === 'object' ? character.specialAbilities[existingIdx] : {}, item);
      } else {
        character.specialAbilities.push(item);
      }
      if (typeof SchemaMigrator !== 'undefined' && typeof SchemaMigrator.sanitizeCharacterAbilitiesAndPool === 'function') {
        SchemaMigrator.sanitizeCharacterAbilitiesAndPool(character);
      }
      notify(`✨ Special Ability / Boon "${item.name}" added to character!`, 'success');
    } else if (type === 'potion' || type === 'scroll' || type === 'wand' || type === 'consumable' || (item.category && item.category.toLowerCase() === 'consumable')) {
      if (!character.consumables) character.consumables = [];
      character.consumables.push({
        id: item.id,
        name: item.name,
        qty: 1,
        effect: item.benefit || item.description || `${item.type || 'Consumable'} effect`
      });
      notify(`🧪 "${item.name}" (${item.type || 'Consumable'}) added to backpack!`, 'success');
    } else {
      // Body Slot Equipment (Armor, Shield, Wondrous Item, Ring, etc. in Pure Canonical V3)
      const rawSlot = (item.slot || '').toLowerCase().trim();
      const slotLower = (item.slot || item.category || '').toLowerCase();
      let slotKey = null;
      if (rawSlot === 'none' || rawSlot === 'slotless') {
        slotKey = null;
      } else if (slotLower.includes('armor')) slotKey = 'armor';
      else if (slotLower.includes('shield')) slotKey = 'offHand';
      else if (slotLower.includes('belt') || slotLower.includes('waist')) slotKey = 'belt';
      else if (slotLower.includes('head')) slotKey = 'head';
      else if (slotLower.includes('eyes') || slotLower.includes('face')) slotKey = 'eyes';
      else if (slotLower.includes('neck') || slotLower.includes('throat')) slotKey = 'neck';
      else if (slotLower.includes('shoulders')) slotKey = 'shoulders';
      else if (slotLower.includes('torso') || slotLower.includes('body')) slotKey = 'torso';
      else if (slotLower.includes('bracers') || slotLower.includes('arms')) slotKey = 'bracers';
      else if (slotLower.includes('gloves') || slotLower.includes('hands')) slotKey = 'gloves';
      else if (slotLower.includes('boots') || slotLower.includes('feet')) slotKey = 'boots';
      else if (slotLower.includes('ring')) {
        slotKey = (!character.bodySlots?.ring1 || character.bodySlots.ring1.name === '-') ? 'ring1' : 'ring2';
      }

      if (slotKey && character.bodySlots) {
        character.bodySlots[slotKey] = {
          schemaVersion: 3,
          id: item.id,
          blueprint: item.blueprint || ((slotKey === 'armor' || slotKey === 'offHand') ? 'armor' : 'wondrous'),
          baseItemId: item.baseItemId || null,
          name: item.name,
          masterDbName: item.name,
          active: true,
          category: item.category || item.type || 'Wondrous Item',
          weight: Number(item.weight ?? item.weightLb) || 0,
          cost: Number(item.cost ?? item.priceGp) || 0,
          desc: item.benefit || item.description || '',
          enhancementBonus: Number(item.enhancementBonus) || 0,
          material: item.material || null,
          choices: Array.isArray(item.choices) ? JSON.parse(JSON.stringify(item.choices)) : [],
          effects: Array.isArray(item.effects) ? JSON.parse(JSON.stringify(item.effects)) : [],
          powers: Array.isArray(item.powers) ? JSON.parse(JSON.stringify(item.powers)) : [],
          modes: Array.isArray(item.modes) ? JSON.parse(JSON.stringify(item.modes)) : [],
          armor: item.armor ? JSON.parse(JSON.stringify(item.armor)) : undefined,
          armorStats: item.armorStats ? JSON.parse(JSON.stringify(item.armorStats)) : null,
          ruleFlags: item.ruleFlags ? JSON.parse(JSON.stringify(item.ruleFlags)) : {},
          tacticalBadges: Array.isArray(item.tacticalBadges) ? [...item.tacticalBadges] : []
        };
        if (poolExisting) poolExisting.isEquipped = true;
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            title: 'Item Equipped',
            breakdown: `"${item.name}" equipped to ${slotKey} slot.`,
            icon: '🛡️'
          });
        } else {
          notify(`🛡️ "${item.name}" equipped (${slotKey} slot) and added to backpack!`, 'success');
        }
      } else {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            title: 'Item Added',
            breakdown: `"${item.name}" added to inventory pool.`,
            icon: '🎒'
          });
        } else {
          notify(`🎒 "${item.name}" (${item.type}) added to backpack / inventory pool!`, 'success');
        }
      }
    }

    // Attach any active special abilities from embedded modes (Pure Canonical V3)
    if (Array.isArray(item.modes) && item.modes.length > 0 && type !== 'weapon' && type !== 'spell') {
      if (!character.specialAbilities) character.specialAbilities = [];
      item.modes.forEach(m => {
        if (!m || !m.name || /^inactive|off$/i.test(m.name)) return;
        const existsIdx = character.specialAbilities.findIndex(a => (a.name || '').toLowerCase() === m.name.toLowerCase());
        const abilityObj = {
          schemaVersion: 3,
          id: m.id || `mode_${Date.now()}`,
          blueprint: 'feat',
          name: m.name,
          source: item.name,
          action: m.actionType || 'Standard Action',
          benefit: m.benefit || '',
          effects: Array.isArray(m.effects) ? JSON.parse(JSON.stringify(m.effects)) : [],
          active: false
        };
        if (existsIdx >= 0) character.specialAbilities[existsIdx] = abilityObj;
        else character.specialAbilities.push(abilityObj);
      });
    }

    if (typeof saveStateToStorage === 'function') saveStateToStorage(true);
    if (typeof renderAll === 'function') renderAll();
  },

  // Core SRD Temel Eşya Çözümleyicisi (SrdCompendium Öncelikli)
  findBaseItemInSrdCore(rawName) {
    if (!rawName || typeof rawName !== 'string') return null;

    let cleaned = rawName
      .replace(/\+\d+/g, '')
      .replace(/\b(?:masterwork|mwk|flaming|frost|shock|shocking|keen|holy|unholy|vicious|defending|anarchic|axiomatic|speed|vorpal|ghost touch|wounding|bane|throwing|returning|spell resistance \d+|fortification|slick|shadow|silent moves|glamered)\b/gi, '')
      .replace(/\b(?:adamantine|mithral|mithril|alchemical silver|silver|cold iron|darkwood|dragonhide)\b/gi, '')
      .replace(/[\(\)\[\],]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

    if (!cleaned) return null;

    // 1. Check SrdCompendium first (O(1))
    if (typeof window !== 'undefined' && window.SrdCompendium && window.SrdCompendium._ready) {
      const exactComp = window.SrdCompendium.getByName(cleaned) || window.SrdCompendium.getById(cleaned);
      if (exactComp) return exactComp;
    }

    if (typeof window !== 'undefined' && typeof window.findBaseItemInSrdCore === 'function') {
      return window.findBaseItemInSrdCore(rawName);
    }

    const catalog = (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function' ? window.SrdCompendium.getAllLoaded() : null) || [];
    if (!Array.isArray(catalog) || catalog.length === 0) return null;

    const exact = catalog.find(c => (c.name || '').toLowerCase() === cleaned);
    if (exact) return exact;

    const candidates = catalog
      .filter(c => {
        const cName = (c.name || '').toLowerCase();
        return cName && (cleaned === cName || cleaned.endsWith(' ' + cName) || cleaned.startsWith(cName + ' ') || cleaned.includes(' ' + cName + ' ') || cleaned.includes(cName));
      })
      .sort((a, b) => (b.name || '').length - (a.name || '').length);

    if (candidates.length > 0) return candidates[0];
    return null;
  },

  // Eşyayı ve gömülü modlarını otomatik olarak Master DB'ye kaydetme (GEMINI.md Kural #5)
  persistToMasterDb(entry) {
    if (!entry || !entry.name || typeof masterDb === 'undefined' || !Array.isArray(masterDb)) return false;
    const v2 = this.ensureV2(JSON.parse(JSON.stringify(entry)));
    const cleanName = (v2.name || '').toLowerCase().trim();
    const existsIdx = masterDb.findIndex(m => (m.id && m.id === v2.id) || (m.name || '').toLowerCase().trim() === cleanName);
    if (existsIdx >= 0) {
      masterDb[existsIdx] = Object.assign({}, masterDb[existsIdx], v2);
    } else {
      masterDb.push(v2);
    }
    if (typeof saveStateToStorage === 'function') saveStateToStorage(true);
    if (typeof this.renderTable === 'function') this.renderTable();
    return true;
  },

  equipItemWithChildren(parentItem) {
    if (typeof character === 'undefined' || !character || !parentItem) return;
    const v2 = this.ensureV2(parentItem);
    this.persistToMasterDb(v2);
    return this.equipItem(v2);
  },

  // Render Knowledge Bases and Splatbooks
  renderSourcesCatalog() {
    const srcContainer = document.getElementById('sources-list-container');
    if (srcContainer) {
      srcContainer.innerHTML = '';
      this.sourcesCatalog.forEach(src => {
        const div = document.createElement('div');
        div.className = 'bg-slate-900 border border-indigo-600/40 rounded-xl p-3 space-y-1.5';
        const isExternal = src.url && src.url.startsWith('http');
        div.innerHTML = `
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold text-white">${src.priority}. ${RuleMaster.escapeHtml(src.name)}</span>
            <span class="badge bg-emerald-950 text-emerald-300 border border-emerald-700">${src.status}</span>
          </div>
          <div class="text-[11px] text-slate-400">${src.scope}</div>
          <div class="flex items-center justify-between pt-1 border-t border-slate-800">
            <span class="text-[10px] text-indigo-300 font-mono">${src.type}</span>
            ${isExternal ? `
              <a href="${src.url}" target="_blank" class="text-xs text-sky-400 hover:underline flex items-center gap-1">
                <span>Open Link</span> <span>↗</span>
              </a>
            ` : `
              <span class="text-xs text-emerald-400 flex items-center gap-1 font-semibold">
                <span>⚡</span> <span>Built-In Engine</span>
              </span>
            `}
          </div>
        `;
        srcContainer.appendChild(div);
      });
    }

    const bookContainer = document.getElementById('splatbooks-grid-container');
    if (bookContainer) {
      bookContainer.innerHTML = '';
      this.splatbooks.forEach(b => {
        const div = document.createElement('div');
        div.className = 'bg-slate-900 border border-slate-700 rounded-lg p-2.5';
        div.innerHTML = `
          <div class="flex items-center justify-between mb-1">
            <span class="font-mono font-bold text-xs text-amber-400">${b.code}</span>
            <span class="badge bg-slate-800 text-slate-400">${b.cat}</span>
          </div>
          <div class="text-xs font-bold text-white">${RuleMaster.escapeHtml(b.name)}</div>
          <div class="text-[10px] text-slate-400 mt-1">${RuleMaster.escapeHtml(b.note)}</div>
        `;
        bookContainer.appendChild(div);
      });
    }
  },

  // 0-Token Deterministic Rule Parser (Parses raw text from d20srd, books or SRD into Pure Canonical V3)
  // ====================================================
  // FREE-TEXT HYBRID V3 SCRIBER & RULE MASTER ENGINE
  // ====================================================

  _inferFreeTextBlueprint(rawText) {
    const txt = String(rawText || '');
    if (/\bdomain\s+spells\b|\bgranted\s+power\s*:/i.test(txt)) return { blueprint: 'domain', category: 'Domain' };
    if (/\bchallenge\s+rating\b|\bhit\s+dice\s*:\s*\d+d\d+|\barmor\s+class\s*:\s*\d+|\bspace\/reach\s*:/i.test(txt)) return { blueprint: 'monster', category: 'Monster' };
    if (/\bhit\s+die\s*:\s*d\d+|\bbase\s+attack\s+bonus\b|\bclass\s+skills\b|\bprestige\s+class\b/i.test(txt)) return { blueprint: 'class', category: 'Class' };
    if (/\bfavored\s+weapon\s*:|\bportfolio\s*:|\bcleric\s+domains\s*:/i.test(txt)) return { blueprint: 'deity', category: 'Deity' };
    if (/\bracial\s+traits\b|\bbase\s+land\s+speed\s+is\s+\d+|\blevel\s+adjustment\s*:/i.test(txt)) return { blueprint: 'race', category: 'Race' };
    if (/\barmor\s+bonus\s*:|\bshield\s+bonus\s*:|\bmax\s+dex\s*:|\barmor\s+check\s+penalty\s*:/i.test(txt)) return { blueprint: 'armor', category: 'Armor' };
    if (/\bdamage\s*\([sm]\)\s*:|\bcritical\s*:\s*(?:\d{2}[-\u2013]20\/)?[x\u00d7][234]|\bweapon\s+category\s*:/i.test(txt)) return { blueprint: 'weapon', category: 'Weapon' };
    if (/\baugment\s+crystal\b|\bweapon\s+special\s+ability\b|\barmor\s+special\s+ability\b|\bshield\s+special\s+ability\b/i.test(txt)) return { blueprint: 'item_mod', category: 'Item Modifier' };
    if (/\b(?:casting\s+time|initiation\s+action|manifesting\s+time)\s*:|\bpower\s+points\s*:|\blevel\s*:\s*(?:sor\/wiz|clr|drd|brd|pal|rgr|wiz|sor)\b/i.test(txt)) return { blueprint: 'spell', category: 'Spell' };
    if (/\b(?:price|cost|body\s+slot)\s*:|\baura\s*:?\s*(?:faint|moderate|strong|overwhelming)\b|\bcaster\s+level\s*:/i.test(txt)) return { blueprint: 'wondrous', category: 'Wondrous Item' };
    if (/^\s*(?:a\s+|an\s+|the\s+)?(?:\+\d+\s+)?(?:[a-z'-]+\s+){0,2}(?:ring|collar|collor|amulet|cloak|boots|belt|helm|helmet|gloves|bracers|gauntlets|necklace|pendant|brooch|talisman|circlet|headband|crown|goggles|lenses|mask|mantle|vest|robe|cape|shroud|sandals|slippers|sash|girdle|choker|periapt|phylactery|scarab|medallion|torc|bracelet|rod|staff|wand|potion|elixir|scroll|tome|manual|orb|ioun\s+stone|bag|pouch|quiver|horn|figurine)\b(?:\s+of\b|\s*:)/i.test(txt)) return { blueprint: 'wondrous', category: 'Wondrous Item' };
    if (/\b(?:transmutation|evocation|abjuration|conjuration|necromancy|divination|enchantment|illusion)\b/i.test(txt)) return { blueprint: 'spell', category: 'Spell' };
    if (/^\s*(?:condition|buff|status\s+effect)\s*:/i.test(txt)) return { blueprint: 'buff', category: 'Condition' };
    return { blueprint: 'feat', category: 'Feat' };
  },

  async queryAiFreeTextRows(rawText, apiKey, statusTextEl = null, opts = {}) {
    const softBp = (opts && typeof opts.softBlueprint === 'string') ? opts.softBlueprint.trim() : '';
    // 0a. 0ms Deterministic V3 Resolution for Structured Ability / Breath Weapon Stat Blocks
    const structuredHit = this.parseStructuredAbilityStatBlock(rawText);
    if (structuredHit && structuredHit.name) {
      return this._stampAiResolvedList([this.normalizeEntry(structuredHit)]);
    }

    // 0b. Unified 16-Family V3 Scriber:
    //     - `coverage === 'full'`: 0-token instant completion
    //     - `coverage === 'partial'`: Hybrid Partial Scribe -> AI Refine (or 0-token offline preservation if no API key)
    const { blueprint: bpGuess, category: catGuess } = this._inferFreeTextBlueprint(rawText);
    if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.scribeRuleText === 'function') {
      const sRes = RuleEngine.scribeRuleText(rawText, { blueprint: bpGuess, preserveUnparsedAsRuleBlocks: !apiKey });
      if (sRes && sRes.hasRealMech) {
        if (sRes.coverage === 'full' || !apiKey) {
          return this._stampAiResolvedList([this.normalizeEntry(sRes.entry)]);
        }
        if (sRes.coverage === 'partial') {
          return await this.refinePartialScribeWithAi(rawText, sRes, catGuess, apiKey, statusTextEl);
        }
      }
    }

    const _ftRm = this._getRuleMasterProfile();
    const cleanRaw = String(rawText || '').trim();
    const isShortRuleLookup = this.isOfficialTitleLookup(cleanRaw);
    if (isShortRuleLookup) {
      const tavilyKey = this.getTavilyApiKey();
      const hasExplicitRawBp = bpGuess !== 'feat' || /\b(?:prerequisite|benefit|fighter bonus feat)\s*:/i.test(cleanRaw) || /^\s*(?:feat|trait|flaw)\s*:/i.test(cleanRaw);
      const catArg = (hasExplicitRawBp && catGuess && catGuess !== 'Auto') ? catGuess : '';
      if (tavilyKey) {
        if (statusTextEl) {
          statusTextEl.textContent = `Searching ${_ftRm.edition} web sources for "${cleanRaw}"...`;
        }
        const rawWebHit = await this.fetchTavilyRuleSnippet(cleanRaw, catArg, tavilyKey);
        const webHit = (rawWebHit && this._tavilyResultMatchesQuery(rawWebHit, cleanRaw, catArg)) ? rawWebHit : null;
        if (webHit && webHit.combinedText && webHit.combinedText.length >= 80 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.scribeRuleText === 'function') {
          const groundedText = `${cleanRaw}\n${webHit.combinedText}`;
          const webInfer = this._inferFreeTextBlueprint(groundedText);
          const webBp = (hasExplicitRawBp && bpGuess !== 'feat') ? bpGuess : webInfer.blueprint;
          const webCat = (hasExplicitRawBp && bpGuess !== 'feat') ? catGuess : webInfer.category;
          const webScribe = RuleEngine.scribeRuleText(groundedText, { blueprint: webBp, name: cleanRaw, categoryHint: webCat });
          if (webScribe && webScribe.entry) {
            const primaryDomain = (webHit.results && webHit.results[0] && webHit.results[0].domain) || '';
            const stampWebEntry = (ent) => {
              if (!ent || typeof ent !== 'object') return ent;
              if (primaryDomain && (!ent.source || ent.source === 'Homebrew / Scribed')) {
                ent.source = `Web (${primaryDomain})`;
              }
              ent._fromWebSearch = true;
              return ent;
            };
            if (webScribe.hasRealMech && webScribe.coverage === 'full') {
              return [stampWebEntry(this.normalizeEntry(webScribe.entry))];
            }
            if (apiKey) {
              try {
                const refined = await this.refinePartialScribeWithAi(groundedText, webScribe, webCat, apiKey, statusTextEl);
                if (Array.isArray(refined) && refined.length > 0) {
                  return refined.map(stampWebEntry);
                }
              } catch (webRefErr) {
                console.warn('Tavily-grounded free-text refine failed, falling back to Gemini:', (webRefErr && webRefErr.message) || webRefErr);
              }
            }
          }
        }
      }
    }

    if (!apiKey) {
      throw new Error('Please configure a Google Gemini API Key to parse unstructured free-text rules.');
    }

    const softHintLine = (bpGuess === 'feat' && softBp)
      ? `\n(Active sheet tab soft hint: blueprint "${softBp}" — use only if the text itself does not clearly indicate another category.)`
      : '';
    const promptText = `The user has provided a raw, free-form text block copied from a ${_ftRm.edition} sourcebook, PDF, SRD, or homebrew note (Detected hint: ${catGuess} / blueprint "${bpGuess}"):${softHintLine}

RAW TEXT:
'''
${rawText}
'''

TASK:
Analyze and craft this free-form text completely into Pure Canonical V3 JSON entries (schemaVersion: 3).
CRITICAL RULES:
1. ${_ftRm.rawLine} Preserve custom/homebrew names and mechanics faithfully — NEVER rename or substitute a homebrew rule with a different official sourcebook entry; set "source" to "Custom / Homebrew" unless an explicit book citation appears in the text.
2. NEVER emit "modifiers", "damageParts", "defenses", or "resources"! Put passive bonuses, formulas, and stat swaps in "effects", activated abilities / breath weapons / SLAs in "powers", player choices in "choices", and mutually exclusive selectable modes in "modes".
3. Choose the most accurate blueprint across all 12 V3 chassis: "spell" (populates "spell" + "delivery" + "lifecycle"), "feat", "weapon" (populates "weapon"), "armor" (populates "armor"), "wondrous" (populates "item"), "item_mod" (populates "itemModifier"), "buff" (Condition/Status), "class" (populates "progression"), "race" (populates "race"), "deity" (populates "grants"), "domain" (populates "grants.grantedPower" + "grants.spellLadder"), or "monster" (populates "monster").

OUTPUT REQUIREMENT:
Return valid JSON only matching:
{
  "entries": [
    {
      "schemaVersion": 3,${_ftRm.rulesetJsonFragment}
      "id": "feat-unique-slug",
      "blueprint": "${bpGuess}",
      "name": "Entry Name",
      "type": "${_ftRm.freeTextTypeUnion}",
      "slot": "None",
      "source": "Custom / Homebrew or exact cited ${_ftRm.sourceHint}",
      "prereq": "-",
      "benefit": "Concise mechanical summary in English",
      "text": "Full RAW text in English",
      "description": "Full RAW text in English",
      "choices": [],
      "effects": [],
      "powers": [],
      "modes": []
    }
  ]
}`;

    const activeProvider = this.detectProviderFromKey(apiKey);
    const shouldGround = activeProvider === 'gemini' && isShortRuleLookup;
    const modelsToTry = activeProvider === 'gemini'
      ? this._expandGeminiCandidates(this._sanitizeModelList(await this.getAvailableGeminiModels(apiKey, false, 'IMPORT_BATCH')))
      : [this.getProviderConfig(activeProvider).model];
    let successData = null;
    let usedModel = null;
    let usedGrounded = false;
    let lastError = null;

    for (const model of modelsToTry) {
      if (activeProvider === 'gemini' && this._isDeprecatedGeminiModel(model)) continue;
      if (statusTextEl) {
        statusTextEl.textContent = `Analyzing free text (Model: ${model})...`;
      }

      try {
        const res = await this._callV3AiProvider({
          provider: activeProvider,
          model,
          apiKey,
          promptText,
          blueprint: bpGuess,
          temperature: 0.0,
          timeoutMs: 22000,
          useSchema: false,
          useGoogleSearch: shouldGround,
          taskType: 'IMPORT_BATCH'
        });
        if (res.ok && res.text) {
          const cleanText = this.cleanJsonText(res.text);
          successData = JSON.parse(cleanText);
          usedModel = res.model || model;
          usedGrounded = Boolean(res.grounded);
          break;
        }
        throw new Error(res.error || `HTTP ${res.status || 500}`);
      } catch (err) {
        const errMsg = err && err.name === 'AbortError' ? `Timeout (14s) - ${model} did not respond.` : err.message;
        console.warn(`Model ${model} free-text parse failed:`, errMsg);
        lastError = new Error(errMsg);
      }
    }

    if (!successData) {
      throw new Error(lastError?.message || 'AI provider failed to respond.');
    }

    let rawItems = successData.entries || successData.rows || (Array.isArray(successData) ? successData : [successData]);
    if (!Array.isArray(rawItems)) {
      throw new Error('Model failed to produce the expected entry array.');
    }

    rawItems = await this._validateAndRepairAiItems(rawItems, bpGuess, usedModel, modelsToTry, apiKey, statusTextEl);
    return this.convertRowsToEntries(rawItems).map(e => {
      const v = this.ensureV2(this.hydrateCompositeAiEntry(e, rawText));
      if (v && typeof v === 'object') {
        v._fromAi = true;
        if (usedGrounded) {
          v._fromWebSearch = true;
          v._groundedByGoogle = true;
        } else if (isShortRuleLookup) {
          v._unverifiedAiMemory = true;
        }
      }
      return v;
    });
  },




  // ====================================================
  // GSHEET RULE MASTER LEVEL UP COPILOT (AI & RAW ENGINE)
  // ====================================================

  async callAiText(promptText, systemInstruction = '', onStatus = null) {
    const activeProvider = this.getAiProvider();
    const apiKey = this.getProviderApiKey(activeProvider);
    if (!apiKey) {
      throw new Error('AI provider API key is not configured. Please add an API key in Settings.');
    }
    if (activeProvider !== 'gemini') {
      const cfg = this.getProviderConfig(activeProvider);
      if (typeof onStatus === 'function') {
        onStatus(`Querying ${cfg.label || activeProvider} (${cfg.model || 'default'})...`);
      }
      const ext = await this._postExternalProviderRequest(activeProvider, apiKey, {
        systemPrompt: systemInstruction || `You are a ${this._getAssistantMeta(null, { allowFallback: true }).displayName} rules assistant.`,
        messages: [{ role: 'user', content: promptText }],
        temperature: 0.2,
        timeoutMs: 18000,
        wantJson: false
      });
      if (ext.ok && ext.text) return ext.text;
      throw new Error(ext.error || `No response received from ${cfg.label || activeProvider}.`);
    }

    const availableModels = await this.getAvailableGeminiModels(apiKey);
    let successText = '';
    let lastError = '';

    for (const model of availableModels) {
      if (typeof onStatus === 'function') {
        onStatus(`Scanning ${this._getAssistantMeta(null, { allowFallback: true }).displayName} RAW rules with ${model}...`);
      }
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);

      try {
        const scanGenConfig = {
          temperature: 0.2
        };
        const scanTc = this._buildThinkingConfig(model);
        if (scanTc) scanGenConfig.thinkingConfig = scanTc;
        const bodyPayload = {
          contents: [{ parts: [{ text: promptText }] }],
          generationConfig: scanGenConfig
        };
        if (systemInstruction) {
          bodyPayload.systemInstruction = {
            parts: [{ text: systemInstruction }]
          };
        }

        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyPayload),
          signal: controller.signal
        });
        clearTimeout(timeoutId);

        if (resp.ok) {
          const json = await resp.json();
          const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
          if (rawText) {
            successText = rawText;
            break;
          }
        } else {
          const errData = await resp.json().catch(() => ({}));
          lastError = errData.error?.message || `HTTP ${resp.status}`;
        }
      } catch (netErr) {
        clearTimeout(timeoutId);
        lastError = netErr && netErr.name === 'AbortError' ? `Timeout (12s) - ${model} did not respond.` : netErr.message;
      }
    }

    if (successText) {
      return successText;
    }
    throw new Error(lastError || 'No response received from Gemini API models.');
  },

  /**
   * Emit a reactive persona lifecycle event so the corner Rule Master / Chronicler
   * companion visibly reacts when Craft with Rule Master or AI tasks run.
   */
  emitPersonaEvent(detail) {
    if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
    try {
      window.dispatchEvent(new CustomEvent('rulemaster:persona', {
        detail: Object.assign({ persona: 'rulemaster', state: 'idle', message: '' }, detail || {})
      }));
    } catch (e) {
      reportError('rule_master:emitPersonaEvent', e);
    }
  },

  /**
   * Shared dynamic-router Gemini chat/text caller for the Corner Assistant
   * (Rule Master & Chronicler) and Hub Notes AI synthesis.
   * Uses the user's BYOK key and 9-slot failover routing matrix.
   */
  async askAssistantChat({ systemPrompt = '', messages = [], userPrompt = '', temperature = 0.2, taskType = 'QUICK_SEARCH', responseMimeType = 'application/json', responseJsonSchema = null, providerSchema = null, providerOverride = null, apiKeyOverride = null, timeoutMs = 20000, totalTimeoutMs = 25000, onProgress = null } = {}) {
    const activeProvider = providerOverride || this.getAiProvider();
    const apiKey = String(apiKeyOverride || this.getProviderApiKey(activeProvider) || '').trim();
    if (!apiKey) {
      throw new Error('NO_API_KEY');
    }

    if (activeProvider !== 'gemini') {
      const cfg = this.getProviderConfig(activeProvider);
      if (typeof onProgress === 'function') {
        try { onProgress(cfg.model || activeProvider); } catch (e) { reportError('rule_master:askAssistantChat:onProgress', e); }
      }
      const turns = Array.isArray(messages) && messages.length > 0
        ? messages
        : [{ role: 'user', text: String(userPrompt || '').trim() }];
      const ext = await this._postExternalProviderRequest(activeProvider, apiKey, {
        systemPrompt: systemPrompt || `You are a ${this._getAssistantMeta(null, { allowFallback: true }).displayName} rules assistant.`,
        messages: turns,
        temperature,
        timeoutMs: Math.min(timeoutMs, totalTimeoutMs),
        wantJson: responseMimeType === 'application/json',
        jsonHint: '',
        providerSchema
      });
      if (ext.ok && ext.text) {
        return { text: ext.text, model: ext.model || cfg.model || activeProvider };
      }
      throw new Error(ext.error || `Request failed (${cfg.label || activeProvider})`);
    }

    const deadline = Date.now() + Math.max(1000, Number(totalTimeoutMs) || 25000);
    const taskModels = this._sanitizeModelList(await this.getAvailableGeminiModels(apiKey, false, taskType));
    const candidates = this._expandGeminiCandidates(taskModels);
    const rawTurns = Array.isArray(messages) && messages.length > 0
      ? messages
          .map(m => ({ role: m.role === 'model' ? 'model' : 'user', text: String(m.text || '').trim() }))
          .filter(m => m.text.length > 0)
      : [{ role: 'user', text: String(userPrompt || '').trim() }].filter(m => m.text.length > 0);
    // Gemini API requires contents to start with 'user' and strictly alternate user/model turns
    while (rawTurns.length > 0 && rawTurns[0].role !== 'user') rawTurns.shift();
    const contents = [];
    for (const turn of rawTurns) {
      const prev = contents[contents.length - 1];
      if (prev && prev.role === turn.role) {
        prev.parts[0].text += '\n' + turn.text;
      } else {
        contents.push({ role: turn.role, parts: [{ text: turn.text }] });
      }
    }
    if (contents.length === 0) {
      throw new Error('Empty prompt.');
    }

    let lastErr = null;
    const attemptErrors = [];

    for (const model of candidates) {
      if (this._isDeprecatedGeminiModel(model)) continue;
      const remainingMs = deadline - Date.now();
      if (remainingMs <= 500) {
        attemptErrors.push({ model, message: `Total timeout (${Math.round(totalTimeoutMs / 1000)}s) reached`, retired: false });
        break;
      }
      if (typeof onProgress === 'function') {
        try { onProgress(model); } catch (e) { reportError('rule_master:askAssistantChat:onProgress', e); }
      }
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const genConfig = {};
      if (!this._shouldOmitDeprecatedTemperature(model)) genConfig.temperature = temperature;
      if (responseMimeType) genConfig.responseMimeType = responseMimeType;
      const geminiSchema = (providerSchema && providerSchema.responseJsonSchema) || responseJsonSchema || null;
      if (geminiSchema && responseMimeType === 'application/json') {
        genConfig.responseJsonSchema = geminiSchema;
      }
      const tc = this._buildThinkingConfig(model, taskType);
      if (tc) {
        genConfig.thinkingConfig = tc;
      }

      const payload = { contents, generationConfig: genConfig };
      if (systemPrompt) {
        payload.systemInstruction = { parts: [{ text: String(systemPrompt) }] };
      }

      const controller = new AbortController();
      const attemptTimeout = Math.min(timeoutMs, remainingMs);
      const timer = setTimeout(() => controller.abort(), attemptTimeout);
      try {
        const doPost = async (bodyObj) => fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          body: JSON.stringify(bodyObj),
          signal: controller.signal
        });
        let res = await doPost(payload);
        let errJsonCache = null;
        if (!res.ok && res.status === 400 && genConfig.responseJsonSchema) {
          errJsonCache = await res.json().catch(() => ({}));
          const eMsg = String(errJsonCache?.error?.message || '');
          if (/schema|json|additionalProperties|anyOf|responseJsonSchema/i.test(eMsg)) {
            const fallbackGen = Object.assign({}, genConfig);
            delete fallbackGen.responseJsonSchema;
            res = await doPost(Object.assign({}, payload, { generationConfig: fallbackGen }));
            errJsonCache = null;
          }
        }
        clearTimeout(timer);

        if (res.ok) {
          const data = await res.json();
          const parts = Array.isArray(data?.candidates?.[0]?.content?.parts) ? data.candidates[0].content.parts : [];
          const rawText = parts.filter(p => p && !p.thought && typeof p.text === 'string').map(p => p.text).join('');
          if (rawText.trim()) {
            return { text: rawText.trim(), model };
          }
          attemptErrors.push({ model, message: `${model}: empty response`, retired: false });
        } else {
          const errJson = errJsonCache || await res.json().catch(() => ({}));
          const msg = errJson?.error?.message || `HTTP ${res.status}`;
          const isRetired = typeof this.isGeminiModelRetiredError === 'function'
            && this.isGeminiModelRetiredError(res.status, msg);
          if (isRetired && typeof this.markGeminiModelRetired === 'function') {
            this.markGeminiModelRetired(model);
          } else if (typeof this.isGeminiModelBusyError === 'function' && this.isGeminiModelBusyError(res.status, msg)) {
            this.markGeminiModelBusy(model);
          }
          attemptErrors.push({ model, message: `${model}: ${msg}`, retired: isRetired });
          lastErr = new Error(msg);
          if (res.status === 401 || res.status === 403) break;
        }
      } catch (err) {
        clearTimeout(timer);
        const msg = err?.name === 'AbortError' ? 'timeout' : (err?.message || 'network error');
        if (err?.name === 'AbortError' || (typeof this.isGeminiModelBusyError === 'function' && this.isGeminiModelBusyError(0, msg))) {
          this.markGeminiModelBusy(model);
        }
        attemptErrors.push({ model, message: `${model}: ${msg}`, retired: false });
        lastErr = err;
      }
    }

    throw new Error(this._summarizeGeminiErrors(attemptErrors) || lastErr?.message || 'Gemini API did not respond.');
  }
};

if (typeof document !== 'undefined') {
  // Preserve multi-line structure when pasting multi-line ability stat blocks into single-line Rule Master search inputs
  document.addEventListener('paste', (e) => {
    const target = e.target;
    if (!target || target.tagName !== 'INPUT') return;
    const validIds = new Set(['calm-feat-search', 'calm-learn-search']);
    if (!validIds.has(target.id)) return;
    const clipText = (e.clipboardData || window.clipboardData)?.getData('text');
    if (clipText && /[\r\n]/.test(clipText)) {
      const lines = clipText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (lines.length > 1) {
        e.preventDefault();
        const joined = lines.join(' | ');
        const start = typeof target.selectionStart === 'number' ? target.selectionStart : target.value.length;
        const end = typeof target.selectionEnd === 'number' ? target.selectionEnd : target.value.length;
        target.value = target.value.slice(0, start) + joined + target.value.slice(end);
        target.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
  });
}

window.RuleMaster = RuleMaster;

if (typeof window !== 'undefined' && window.Actions && typeof window.Actions.register === 'function') {
  window.Actions.register('mdb:apply-snapshot-update', (el, data) => {
    RuleMaster.applySnapshotUpdate((data && data.id) || (el && el.dataset && el.dataset.id));
  });
  window.Actions.register('rm:close-diag-modal', () => {
    if (window.UI && window.UI.Calm && window.UI.Calm.Modal && typeof window.UI.Calm.Modal.close === 'function') {
      if (window.UI.Calm.Modal.close('rule-master-diag-modal')) return;
    }
    const modal = document.getElementById('rule-master-diag-modal');
    if (modal) modal.classList.add('hidden');
  });
}
