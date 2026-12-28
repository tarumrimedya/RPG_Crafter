/**
 * Unified RuleMasterHarness — Pure DOM-Free Core (Schema, Compiler, Grounding,
 * Simulation, Declarative Fast-Path, Providers, LiveSceneSnapshot & Chronicler 2.0)
 *
 * Governed by:
 *   - Crafter-Harness-Architecture.md (Carbon × Claude Consensus)
 *   - Unified-RuleMaster-and-Chronicler-Harness.md (Carbon × Claude Consensus)
 *   - Harness-and-Chronicler-QA-Test-Plan.md (R1–R6, C1–C5, M1–M6, T1–T5)
 *
 * Invariants:
 *   - Zero DOM dependencies, zero `window.*` assignments, zero inline events.
 *   - Zero U+1F3B2 emoji, zero empty `catch {}`.
 *   - Works identically in browser (globalThis.RuleMasterHarness) and Node (module.exports).
 */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------------------
  // 0. Shared Pure Helpers
  // ---------------------------------------------------------------------------
  function _clone(val) {
    if (val === undefined) return undefined;
    return JSON.parse(JSON.stringify(val));
  }

  function _isPlainObj(v) {
    return Boolean(v && typeof v === 'object' && !Array.isArray(v));
  }

  function _normalizeText(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ı/g, 'i')
      .replace(/İ/g, 'i')
      .replace(/ğ/g, 'g')
      .replace(/Ğ/g, 'g')
      .replace(/ş/g, 's')
      .replace(/Ş/g, 's')
      .replace(/ç/g, 'c')
      .replace(/Ç/g, 'c')
      .replace(/ö/g, 'o')
      .replace(/Ö/g, 'o')
      .replace(/ü/g, 'u')
      .replace(/Ü/g, 'u')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function _compactKey(s) {
    return _normalizeText(s).replace(/[^a-z0-9]/g, '');
  }

  function _slugify(s, fallback) {
    const sl = _normalizeText(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return sl || (fallback || 'entry');
  }

  function _stableHash(input) {
    const str = typeof input === 'string' ? input : _canonicalStringify(input);
    // FNV-1a 32-bit deterministic hash (fast, zero crypto dep, browser+Node identical)
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return 'rev_' + (h >>> 0).toString(16).padStart(8, '0');
  }

  function _canonicalStringify(val) {
    if (val === null || typeof val !== 'object') return JSON.stringify(val);
    if (Array.isArray(val)) return '[' + val.map(_canonicalStringify).join(',') + ']';
    const keys = Object.keys(val).sort();
    const parts = [];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (val[k] === undefined) continue;
      parts.push(JSON.stringify(k) + ':' + _canonicalStringify(val[k]));
    }
    return '{' + parts.join(',') + '}';
  }

  function _levenshtein(a, b) {
    const s = _normalizeText(a);
    const t = _normalizeText(b);
    if (s === t) return 0;
    if (!s.length) return t.length;
    if (!t.length) return s.length;
    if (Math.abs(s.length - t.length) > 3) return 4;
    const prev = new Array(t.length + 1);
    const cur = new Array(t.length + 1);
    for (let j = 0; j <= t.length; j++) prev[j] = j;
    for (let i = 1; i <= s.length; i++) {
      cur[0] = i;
      for (let j = 1; j <= t.length; j++) {
        const cost = s.charCodeAt(i - 1) === t.charCodeAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(cur[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
      }
      for (let j = 0; j <= t.length; j++) prev[j] = cur[j];
    }
    return prev[t.length];
  }

  function _byteLength(str) {
    if (typeof Buffer !== 'undefined' && typeof Buffer.byteLength === 'function') {
      return Buffer.byteLength(str, 'utf8');
    }
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(str).length;
    }
    return unescape(encodeURIComponent(str)).length;
  }

  function _capWord(s) {
    return String(s || '').replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
  }

  // ---------------------------------------------------------------------------
  // 1. CRAFTER_IR_SPEC, IR_COVERAGE & Blueprint-Derived set_meta Fields
  // ---------------------------------------------------------------------------
  const BLUEPRINT_META_BASE = ['name', 'text', 'shortDescription', 'source', 'tags'];
  const BLUEPRINT_META_EXTRA = {
    weapon: ['slot', 'price', 'casterLevel', 'weight'],
    armor: ['slot', 'price', 'casterLevel', 'weight'],
    wondrous: ['slot', 'price', 'casterLevel', 'weight', 'subtype'],
    item_mod: ['costMode', 'enhancementIncrease', 'flatGp', 'appliesTo', 'casterLevel'],
    spell: ['system', 'school', 'subschool', 'descriptors', 'classLevels', 'components', 'action', 'castingTime', 'range', 'target', 'area', 'attack', 'save', 'spellResistance', 'duration', 'durationText', 'dismissible', 'slotLevel'],
    feat: ['prereq', 'isFighterBonusFeat', 'abilityType'],
    buff: ['buffKind', 'duration', 'durationText'],
    classAbility: ['abilityType', 'action'],
    class: ['hitDie', 'bab', 'skillPointsPerLevel', 'maxLevel'],
    domain: ['portfolio', 'grantedPowerName', 'grantedPowerText', 'grantedPower', 'spellLadder', 'requiredAlignment'],
    race: ['kind', 'size', 'creatureType', 'subtype', 'speed', 'flySpeed', 'flyManeuverability', 'favoredClass', 'levelAdjustment', 'languages', 'bonusLanguages', 'bonusFeatAt1st', 'humanBonusSkillPoints'],
    monster: ['size', 'creatureType', 'cr', 'alignment', 'environment'],
    deity: ['alignment', 'favoredWeapon', 'portfolio', 'symbol', 'rank', 'domains']
  };

  function deriveSetMetaFields(blueprint) {
    const bp = String(blueprint || '').trim();
    const extra = Object.prototype.hasOwnProperty.call(BLUEPRINT_META_EXTRA, bp)
      ? BLUEPRINT_META_EXTRA[bp]
      : BLUEPRINT_META_EXTRA.wondrous;
    return Array.from(new Set(BLUEPRINT_META_BASE.concat(extra)));
  }

  const IR_COVERAGE = {
    patch: 'all',
    create: {
      weapon: true,
      armor: true,
      wondrous: true,
      item_mod: true,
      feat: true,
      buff: true,
      classAbility: true,
      spell: true,
      monster: false,
      class: false,
      race: true,
      domain: true,
      deity: true
    }
  };

  const CRAFTER_IR_SPEC = {
    version: 1,
    ops: {
      set_meta: {
        description: 'Update entry metadata fields derived from blueprint definition.',
        fields: ['field', 'value'],
        groundKey: { required: ['field'], literalChecked: [] }
      },
      set_chassis: {
        description: 'Set weapon or armor chassis properties (base item, material, enhancementBonus, base dice).',
        fields: ['baseItem', 'material', 'enhancementBonus', 'catalogEnhancements', 'damageDieOverride', 'damageDieSteps', 'critRange', 'critMult', 'dmgType', 'handedness'],
        groundKey: { required: ['_anyChassisField'], literalChecked: ['enhancementBonus'] }
      },
      add_property: {
        description: 'Attach a named catalog enhancement or material property (e.g. Keen, Collision, Flaming).',
        fields: ['name', 'tier'],
        groundKey: { required: ['name'], literalChecked: [] }
      },
      add_damage: {
        description: 'Add a flat or dice damage/healing roll block.',
        fields: ['amount', 'dice', 'type', 'kind', 'critMultiply', 'onCritOnly', 'scope', 'condition', 'power', 'gainedAt', 'when', 'scaling', 'per', 'max', 'min', 'base', 'start'],
        groundKey: { required: ['type'], literalChecked: ['amount'] }
      },
      add_stat: {
        description: 'Add a stat bonus or penalty.',
        fields: ['target', 'value', 'formula', 'bonusType', 'condition', 'recipient', 'power', 'gainedAt', 'when', 'scaling', 'per', 'max', 'min', 'base', 'start'],
        groundKey: { required: ['target'], literalChecked: ['value'] }
      },
      add_defense: {
        description: 'Add a defensive trait (DR, SR, Energy Resistance, Immunity, Fortification %, Concealment %, Sense / Movement).',
        fields: ['mode', 'what', 'value', 'defenseOp', 'power', 'gainedAt', 'when'],
        groundKey: { required: ['mode'], literalChecked: ['value'] }
      },
      dice_step: {
        description: 'Step weapon damage die size per ruleset progression table, with optional explicit literal target die.',
        fields: ['steps', 'explicitResult', 'scope'],
        groundKey: { required: ['_anyDieStepField'], literalChecked: ['steps'] }
      },
      add_subpower: {
        description: 'Add an activated or passive sub-power carrier.',
        fields: ['name', 'action', 'usageMode', 'uses', 'recharge', 'area', 'save', 'dcFormula', 'text', 'gainedAt'],
        groundKey: { required: ['name'], literalChecked: [] }
      },
      add_mode: {
        description: 'Add a toggleable sheet/weapon combat mode (ALWAYS opt-in until user confirms).',
        fields: ['name', 'label', 'scope', 'effects'],
        groundKey: { required: ['name'], literalChecked: [] },
        alwaysOptIn: true
      },
      remove_block: {
        description: 'Remove an existing draft block by ephemeral blockRef (e0, p0, p0.e0, m0).',
        fields: ['blockRef'],
        groundKey: { required: ['blockRef'], literalChecked: [] },
        refBearing: true
      },
      replace_block: {
        description: 'Replace an existing draft block by ephemeral blockRef (e0, p0, p0.e0, m0).',
        fields: ['blockRef', 'replacement'],
        groundKey: { required: ['blockRef'], literalChecked: ['value', 'amount'] },
        refBearing: true
      },
      raw_v3: {
        description: 'Depth-capped structured V3 effect object escape hatch for rare carrier/table/resource blocks.',
        fields: ['effect', 'power', 'gainedAt'],
        groundKey: { required: [], literalChecked: [] },
        isRawV3: true
      }
    },
    closedUiActions: ['guide_ui', 'remember_pref', 'open_crafter', 'add_note']
  };

  // Bounded ruleset synonym & antonym vocabulary (single source for grounding)
  const TARGET_SYNONYMS = {
    'ac.total': ['ac', 'armor class', 'armour class', 'ac.total'],
    'ac.deflection': ['deflection', 'deflection ac', 'ac.deflection'],
    'ac.natural': ['natural armor', 'natural ac', 'nat armor', 'ac.natural'],
    'ac.dodge': ['dodge', 'dodge ac', 'ac.dodge'],
    'ac.armor': ['armor bonus', 'ac.armor'],
    'ac.shield': ['shield bonus', 'shield ac', 'ac.shield'],
    'atk.all': ['attack', 'atk', 'to hit', 'attack roll', 'attack rolls', 'atk.all'],
    'atk.melee': ['melee attack', 'melee atk', 'melee', 'atk.melee'],
    'atk.ranged': ['ranged attack', 'ranged atk', 'ranged', 'atk.ranged'],
    'atk.weapon': ['weapon attack', 'atk.weapon'],
    'dmg.all': ['damage', 'dmg', 'dmg.all'],
    'dmg.melee': ['melee damage', 'melee dmg', 'dmg.melee'],
    'dmg.ranged': ['ranged damage', 'ranged dmg', 'dmg.ranged'],
    'dmg.weapon': ['weapon damage', 'weapon dmg', 'dmg.weapon'],
    'save.all': ['saves', 'all saves', 'saving throws', 'save.all'],
    'save.fort': ['fort', 'fortitude', 'save.fort'],
    'save.ref': ['ref', 'reflex', 'save.ref'],
    'save.will': ['will', 'willpower', 'save.will'],
    'str': ['str', 'strength', 'ability.str'],
    'dex': ['dex', 'dexterity', 'ability.dex'],
    'con': ['con', 'constitution', 'ability.con'],
    'int': ['int', 'intelligence', 'ability.int'],
    'wis': ['wis', 'wisdom', 'ability.wis'],
    'cha': ['cha', 'charisma', 'ability.cha'],
    'initiative': ['init', 'initiative'],
    'speed.land': ['speed', 'land speed', 'movement'],
    'hp.max': ['hp', 'hit points', 'max hp'],
    'casterLevel': ['cl', 'caster level', 'casterlevel'],
    'spell.dc': ['dc', 'save dc', 'spell dc'],
    'skill.all': ['skills', 'all skills'],
    'weapon.damageDieStep': ['die step', 'damage die', 'damage dice', 'size step', 'step'],
    'weapon.extraBaseDice': ['extra base dice', 'extra weapon dice', 'base dice', 'weapon dice', 'additional dice', 'extra dice', 'weapon.extrabasedice']
  };

  const TARGET_SYNONYMS_BY_RS = {
    dnd35: {
      'grapple': ['grapple']
    },
    pf1: {
      'cmb': ['cmb', 'combat maneuver bonus'],
      'cmb.grapple': ['grapple', 'cmb grapple', 'grapple cmb'],
      'cmb.trip': ['trip', 'cmb trip'],
      'cmb.disarm': ['disarm', 'cmb disarm'],
      'cmb.sunder': ['sunder', 'cmb sunder'],
      'cmb.bullRush': ['bull rush', 'bullrush', 'cmb bull rush'],
      'cmb.overrun': ['overrun', 'cmb overrun'],
      'cmb.dirtyTrick': ['dirty trick', 'cmb dirty trick'],
      'cmb.drag': ['drag', 'cmb drag'],
      'cmb.reposition': ['reposition', 'cmb reposition'],
      'cmb.steal': ['steal', 'cmb steal'],
      'cmd': ['cmd', 'combat maneuver defense'],
      'cmd.flatFooted': ['flat-footed cmd', 'ff cmd', 'cmd.flatfooted'],
      'cmd.stability': ['stability', 'cmd.stability'],
      'concentration': ['concentration', 'conc'],
      'skill.perception': ['perception']
    }
  };

  const PF1_POOL_ENUM = new Set(['rage_power', 'rogue_talent', 'hex', 'discovery', 'revelation', 'mercy']);
  const _vocabCacheByRs = Object.create(null);

  function _resolveRulesetContext(ctx) {
    const c = ctx || {};
    const draftRs = c.draft && c.draft.ruleset != null ? String(c.draft.ruleset).trim() : '';
    const rawId = c.rulesetId != null && String(c.rulesetId).trim() !== ''
      ? String(c.rulesetId).trim().toLowerCase()
      : (draftRs ? draftRs.toLowerCase() : 'dnd35');
    const rsId = (root.RulesetRegistry && typeof root.RulesetRegistry.normalizeRuleset === 'function')
      ? (root.RulesetRegistry.normalizeRuleset(rawId, { allowLegacyDefault: false }) || rawId)
      : rawId;
    if (rsId === 'pf2') {
      return { ok: false, code: 'UNSUPPORTED_RULESET', rulesetId: rsId, error: `UNSUPPORTED_RULESET: RuleMasterHarness does not support "${rsId}" yet.` };
    }
    const rs = (root.RuleEngine && typeof root.RuleEngine.getRuleset === 'function')
      ? root.RuleEngine.getRuleset(rsId)
      : ((root.RuleEngine && root.RuleEngine.rulesets && root.RuleEngine.rulesets[rsId]) || null);
    const rm = c.rulesetProfile
      || (rs && rs.ruleMaster)
      || (root.RuleMaster && typeof root.RuleMaster._getRuleMasterProfile === 'function'
        ? (() => { try { return root.RuleMaster._getRuleMasterProfile(rsId, { allowFallback: true }); } catch (_) { return null; } })()
        : null);
    if (rsId !== 'dnd35' && !rm) {
      return { ok: false, code: 'UNSUPPORTED_RULESET', rulesetId: rsId, error: `UNSUPPORTED_RULESET: Missing ruleMaster profile for "${rsId}".` };
    }
    const edition = (rm && rm.edition) || (rsId === 'pf1' ? 'Pathfinder 1e (PF1e)' : 'D&D 3.5e');
    const bonusTypes = (rs && Array.isArray(rs.bonusTypes))
      ? new Set(rs.bonusTypes.map((b) => String((b && typeof b === 'object' ? (b.id || b.name) : b) || '').toLowerCase()).filter(Boolean))
      : (rsId === 'pf1'
        ? new Set(['untyped', 'enhancement', 'deflection', 'natural armor', 'dodge', 'resistance', 'morale', 'luck', 'insight', 'sacred', 'profane', 'competence', 'circumstance', 'alchemical', 'racial', 'size', 'armor', 'shield', 'inherent', 'trait', 'penalty'])
        : (rsId === 'dnd35'
          ? new Set(['untyped', 'enhancement', 'deflection', 'natural armor', 'dodge', 'resistance', 'morale', 'luck', 'insight', 'sacred', 'profane', 'competence', 'circumstance', 'alchemical', 'racial', 'size', 'armor', 'shield', 'inherent', 'penalty'])
          : null));
    const allowPoolPick = Boolean(rm && typeof rm.effectKindsList === 'string' && rm.effectKindsList.includes('poolPick'));
    return { ok: true, rulesetId: rsId, ruleset: rs, rulesetProfile: rm, edition, bonusTypes, allowPoolPick };
  }

  function _getVocabForRuleset(rsId) {
    const k = String(rsId || 'dnd35').toLowerCase();
    if (_vocabCacheByRs[k]) return _vocabCacheByRs[k];
    const targetSyns = Object.assign({}, TARGET_SYNONYMS, TARGET_SYNONYMS_BY_RS[k] || {});
    const baseFpMap = {
      'ac': 'ac.total', 'armor class': 'ac.total',
      'natural armor': 'ac.natural', 'natural ac': 'ac.natural',
      'deflection ac': 'ac.deflection', 'dodge ac': 'ac.dodge',
      'circumstance ac': 'ac.total',
      'skills': 'skill.all', 'all skills': 'skill.all',
      'attack': 'atk.all', 'atk': 'atk.all', 'to hit': 'atk.all',
      'melee': 'atk.melee', 'melee attack': 'atk.melee',
      'ranged': 'atk.ranged', 'ranged attack': 'atk.ranged',
      'damage': 'dmg.all', 'dmg': 'dmg.all',
      'fort': 'save.fort', 'fortitude': 'save.fort', 'fort save': 'save.fort',
      'ref': 'save.ref', 'reflex': 'save.ref', 'ref save': 'save.ref',
      'will': 'save.will', 'will save': 'save.will',
      'saves': 'save.all', 'all saves': 'save.all',
      'init': 'initiative', 'initiative': 'initiative',
      'hp': 'hp.max', 'max hp': 'hp.max',
      'speed': 'speed.land', 'land speed': 'speed.land',
      'cl': 'casterLevel', 'caster level': 'casterLevel',
      'str': 'str', 'strength': 'str', 'dex': 'dex', 'dexterity': 'dex',
      'con': 'con', 'constitution': 'con', 'int': 'int', 'intelligence': 'int',
      'wis': 'wis', 'wisdom': 'wis', 'cha': 'cha', 'charisma': 'cha'
    };
    const fpMap = Object.assign({}, baseFpMap, k === 'pf1'
      ? {
          'cmb': 'cmb', 'combat maneuver bonus': 'cmb',
          'grapple': 'cmb.grapple', 'trip': 'cmb.trip', 'disarm': 'cmb.disarm',
          'sunder': 'cmb.sunder', 'bull rush': 'cmb.bullRush', 'overrun': 'cmb.overrun',
          'dirty trick': 'cmb.dirtyTrick', 'drag': 'cmb.drag', 'reposition': 'cmb.reposition',
          'steal': 'cmb.steal', 'cmd': 'cmd', 'flat-footed cmd': 'cmd.flatFooted',
          'concentration': 'concentration', 'conc': 'concentration', 'perception': 'skill.perception'
        }
      : { 'grapple': 'grapple' });
    const btypeAlt = k === 'pf1'
      ? 'enhancement|deflection|dodge|natural|armor|shield|morale|luck|sacred|profane|insight|competence|resistance|circumstance|alchemical|size|racial|trait|untyped'
      : 'enhancement|deflection|dodge|natural|armor|shield|morale|luck|sacred|profane|insight|competence|resistance|circumstance|alchemical|size|racial|untyped';
    const tgtAlt = Object.keys(fpMap)
      .sort((a, b) => b.length - a.length)
      .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|');
    const statBonusRe = new RegExp(
      `^(?:add\\s+)?([+-]?\\d+)\\s+(?:(${btypeAlt})\\s+)?(?:(bonus|penalty|mod|modifier)\\s+(?:to\\s+)?)?(${tgtAlt})(?:\\s+(bonus|penalty|mod|modifier))?$`,
      'i'
    );
    const out = { targetSyns, fpMap, statBonusRe };
    _vocabCacheByRs[k] = out;
    return out;
  }

  const DEFENSE_SYNONYMS = {
    'DR': ['dr', 'damage reduction'],
    'Spell Resistance': ['sr', 'spell resistance'],
    'Energy Resistance': ['resist', 'resistance', 'energy resistance'],
    'Immunity': ['immune', 'immunity'],
    'Condition Immunity': ['immune', 'immunity'],
    'Vulnerability': ['vulnerable', 'vulnerability', 'weakness'],
    'Fortification %': ['fortification', 'fortify', 'negate crit', 'critical negation'],
    'Concealment %': ['concealment', 'miss chance'],
    'Sense / Movement': ['darkvision', 'blindsense', 'blindsight', 'low-light', 'tremorsense', 'fly', 'swim', 'climb', 'burrow', 'sense']
  };

  const DAMAGE_TYPE_SYNONYMS = {
    'acid': ['acid'],
    'fire': ['fire', 'flame', 'flaming'],
    'cold': ['cold', 'frost', 'ice'],
    'electricity': ['electricity', 'electric', 'lightning', 'shock'],
    'sonic': ['sonic', 'thunder'],
    'force': ['force'],
    'slashing': ['slashing', 'slash'],
    'piercing': ['piercing', 'pierce'],
    'bludgeoning': ['bludgeoning', 'bludgeon'],
    'untyped': ['untyped', 'weapon', 'collision', 'sharpened', 'damage', 'dmg'],
    'positive': ['positive', 'heal', 'healing'],
    'negative': ['negative', 'necrotic'],
    'precision': ['precision', 'sneak'],
    'holy': ['holy', 'good'],
    'unholy': ['unholy', 'evil']
  };

  const CHASSIS_WEAPON_SYNONYMS = {
    'longsword': ['longsword', 'long sword'],
    'greatsword': ['greatsword', 'great sword'],
    'shortsword': ['shortsword', 'short sword'],
    'greataxe': ['greataxe', 'great axe'],
    'warhammer': ['warhammer', 'war hammer'],
    'battleaxe': ['battleaxe', 'battle axe']
  };

  const ANTONYM_GROUPS = [
    ['vulnerable', 'vulnerability', 'weakness'],
    ['immune', 'immunity'],
    ['resist', 'resistance']
  ];
  const SIGN_ANTONYMS = {
    penalty: ['penalty', 'penalties', 'minus', 'subtract', 'reduce'],
    bonus: ['bonus', 'increase']
  };

  // ---------------------------------------------------------------------------
  // 2. Provider Modalities, Schema Emitters & Wire Parsers
  // ---------------------------------------------------------------------------
  const PROVIDER_MODALITIES = {
    gemini: { text: true, image: true, audio: true, pdf: true },
    anthropic: { text: true, image: true, audio: false, pdf: true },
    openai: { text: true, image: true, audio: false, pdf: false },
    openrouter: { text: true, image: false, audio: false, pdf: false }
  };

  const OPENAI_SCHEMA_LADDER = ['json_schema', 'json_object', 'prompt_json'];

  function _buildIrCoreJsonSchema() {
    const opNames = Object.keys(CRAFTER_IR_SPEC.ops);
    return {
      type: 'object',
      required: ['ops'],
      properties: {
        reply: { type: 'string' },
        uiActions: {
          type: 'array',
          items: {
            type: 'object',
            required: ['type'],
            properties: {
              type: { type: 'string', enum: CRAFTER_IR_SPEC.closedUiActions },
              target: { type: 'string' },
              label: { type: 'string' },
              key: { type: 'string' },
              value: { type: 'string' },
              blueprint: { type: 'string' },
              prompt: { type: 'string' }
            }
          }
        },
        ops: {
          type: 'array',
          items: {
            type: 'object',
            required: ['op', 'src'],
            properties: {
              op: { type: 'string', enum: opNames },
              src: { type: 'string' },
              field: { type: 'string' },
              name: { type: 'string' },
              label: { type: 'string' },
              baseItem: { type: 'string' },
              material: { type: 'string' },
              enhancementBonus: { type: 'number' },
              catalogEnhancements: { type: 'array', items: { type: 'string' } },
              damageDieOverride: { type: 'string' },
              damageDieSteps: { type: 'number' },
              critRange: { type: 'number' },
              critMult: { type: 'number' },
              dmgType: { type: 'string' },
              handedness: { type: 'string' },
              amount: { anyOf: [{ type: 'number' }, { type: 'string' }] },
              dice: { type: 'string' },
              type: { type: 'string' },
              kind: { type: 'string' },
              critMultiply: { type: 'boolean' },
              onCritOnly: { type: 'boolean' },
              scope: { type: 'string' },
              target: { type: 'string' },
              value: { anyOf: [{ type: 'number' }, { type: 'string' }] },
              formula: { type: 'string' },
              bonusType: { type: 'string' },
              scaling: { type: 'string' },
              per: { type: 'number' },
              max: { anyOf: [{ type: 'number' }, { type: 'string' }] },
              min: { type: 'number' },
              base: { type: 'number' },
              start: { type: 'number' },
              mode: { type: 'string' },
              what: { type: 'string' },
              defenseOp: { type: 'string' },
              steps: { type: 'number' },
              explicitResult: { type: 'string' },
              condition: { type: 'string' },
              when: { type: 'string' },
              power: { type: 'string' },
              gainedAt: { type: 'number' },
              action: { type: 'string' },
              usageMode: { type: 'string' },
              uses: { type: 'number' },
              recharge: { type: 'string' },
              area: { type: 'string' },
              save: { type: 'string' },
              dcFormula: { type: 'string' },
              text: { type: 'string' },
              blockRef: { type: 'string' },
              tier: { type: 'string' },
              recipient: { type: 'string' },
              effect: {
                type: 'object',
                properties: {
                  type: { type: 'string' },
                  mode: { type: 'string' },
                  kind: { type: 'string' },
                  targets: { type: 'array', items: { type: 'string' } },
                  value: { type: 'string' },
                  btype: { type: 'string' },
                  count: { type: 'number' },
                  die: { type: 'string' },
                  flat: { type: 'number' },
                  dmgType: { type: 'string' },
                  crit: { type: 'string' },
                  what: { type: 'string' },
                  formula: { type: 'string' },
                  condition: { type: 'string' },
                  flag: { type: 'string' },
                  name: { type: 'string' },
                  label: { type: 'string' },
                  text: { type: 'string' }
                }
              },
              replacement: {
                type: 'object',
                properties: {
                  type: { type: 'string' },
                  mode: { type: 'string' },
                  kind: { type: 'string' },
                  targets: { type: 'array', items: { type: 'string' } },
                  value: { type: 'string' },
                  btype: { type: 'string' },
                  count: { type: 'number' },
                  die: { type: 'string' },
                  flat: { type: 'number' },
                  dmgType: { type: 'string' },
                  crit: { type: 'string' },
                  what: { type: 'string' },
                  formula: { type: 'string' },
                  condition: { type: 'string' },
                  flag: { type: 'string' },
                  name: { type: 'string' },
                  label: { type: 'string' },
                  text: { type: 'string' }
                }
              }
            }
          }
        },
        unresolved: {
          type: 'array',
          items: {
            type: 'object',
            required: ['term'],
            properties: {
              term: { type: 'string' },
              note: { type: 'string' },
              options: { type: 'array', items: { type: 'string' } },
              suggestions: { type: 'array', items: { type: 'string' } }
            }
          }
        },
        conflicts: {
          type: 'array',
          items: {
            type: 'object',
            required: ['term', 'rawValue', 'literalValue'],
            properties: {
              term: { type: 'string' },
              rawValue: { type: 'string' },
              literalValue: { type: 'string' },
              note: { type: 'string' }
            }
          }
        }
      }
    };
  }

  function buildProviderSchema(providerId) {
    const pid = String(providerId || 'gemini').toLowerCase().trim();
    const schema = _buildIrCoreJsonSchema();
    if (pid === 'anthropic' || pid === 'claude') {
      return {
        provider: pid,
        channel: 'forced_tool',
        tools: [{
          name: 'emit_crafter_ir',
          description: 'Emit structured Crafter IR operations, reply, unresolved terms, and RAW conflicts.',
          input_schema: schema
        }],
        tool_choice: { type: 'tool', name: 'emit_crafter_ir' },
        schema
      };
    }
    if (['openai', 'openrouter', 'groq', 'cerebras', 'openai_compat'].includes(pid)) {
      return {
        provider: pid,
        channel: 'ladder',
        ladder: OPENAI_SCHEMA_LADDER.slice(),
        response_format: {
          type: 'json_schema',
          json_schema: { name: 'crafter_ir_envelope', strict: false, schema }
        },
        schema
      };
    }
    return {
      provider: 'gemini',
      channel: 'responseJsonSchema',
      responseJsonSchema: schema,
      schema
    };
  }

  function extractAnthropicToolInput(response) {
    if (!_isPlainObj(response) || !Array.isArray(response.content)) {
      return { ok: false, data: null, error: 'Missing Anthropic content array' };
    }
    const block = response.content.find((b) => b && b.type === 'tool_use' && b.name === 'emit_crafter_ir');
    if (!block || !_isPlainObj(block.input)) {
      return { ok: false, data: null, error: 'Missing emit_crafter_ir tool_use input' };
    }
    return { ok: true, data: _clone(block.input), error: null };
  }

  function parseRawWireResponse(rawInput) {
    if (_isPlainObj(rawInput)) return { ok: true, data: _clone(rawInput), error: null, strippedWrapper: false };
    if (typeof rawInput !== 'string') return { ok: false, data: null, error: 'Empty or non-string wire response', strippedWrapper: false };
    let text = rawInput.trim();
    if (!text) return { ok: false, data: null, error: 'Empty wire response', strippedWrapper: false };

    let strippedWrapper = false;
    const fenceM = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceM) {
      text = fenceM[1].trim();
      strippedWrapper = true;
    }

    try {
      return { ok: true, data: JSON.parse(text), error: null, strippedWrapper };
    } catch (directErr) {
      const firstBrace = text.indexOf('{');
      const lastBrace = text.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        const sliced = text.slice(firstBrace, lastBrace + 1);
        try {
          return { ok: true, data: JSON.parse(sliced), error: null, strippedWrapper: true };
        } catch (sliceErr) {
          return { ok: false, data: null, error: `Invalid JSON payload: ${sliceErr.message}`, strippedWrapper: true };
        }
      }
      return { ok: false, data: null, error: `Unparseable wire response: ${directErr.message}`, strippedWrapper };
    }
  }

  function validateCrafterIR(envelope) {
    const errors = [];
    const warnings = [];
    if (!_isPlainObj(envelope)) {
      return { ok: false, errors: ['Envelope must be a JSON object'], warnings };
    }
    const ops = envelope.ops;
    if (!Array.isArray(ops)) {
      return { ok: false, errors: ['Envelope "ops" must be an array'], warnings };
    }
    const validOps = CRAFTER_IR_SPEC.ops;
    ops.forEach((op, idx) => {
      if (!_isPlainObj(op)) {
        errors.push(`ops[${idx}] must be an object`);
        return;
      }
      if (!op.op || !Object.prototype.hasOwnProperty.call(validOps, op.op)) {
        errors.push(`ops[${idx}] has unknown op "${op.op}"`);
        return;
      }
      if (typeof op.src !== 'string' || !op.src.trim()) {
        errors.push(`ops[${idx}] (${op.op}) is missing required "src" quote`);
      }
      if (op.op === 'raw_v3') {
        if (typeof op.effect === 'string') {
          errors.push(`ops[${idx}] (raw_v3) must pass structured object "effect", not stringified JSON`);
        } else if (!_isPlainObj(op.effect) || !op.effect.type) {
          errors.push(`ops[${idx}] (raw_v3) requires structured "effect" object with "type"`);
        }
      }
      if (op.op === 'add_damage') {
        const hasAmt = op.amount !== undefined && op.amount !== null && String(op.amount).trim() !== '';
        const hasDice = op.dice !== undefined && op.dice !== null && String(op.dice).trim() !== '';
        if (!hasAmt && !hasDice && op.flat === undefined) {
          errors.push(`ops[${idx}] (add_damage) requires "amount" or "dice"`);
        }
        if (op.die === 'flat' && (op.count === undefined || op.count === 0) && op.flat !== undefined && Number(op.flat) !== 0) {
          warnings.push(`ops[${idx}] (add_damage) supplied hostile {die:'flat', flat:${op.flat}} shape; compiler will rescue into count:${op.flat}`);
        }
      }
      if (op.op === 'remove_block' || op.op === 'replace_block') {
        if (typeof op.blockRef !== 'string' || !op.blockRef.trim()) {
          errors.push(`ops[${idx}] (${op.op}) requires non-empty "blockRef"`);
        }
      }
      if (op.op === 'add_stat' && (typeof op.target !== 'string' || !op.target.trim())) {
        errors.push(`ops[${idx}] (add_stat) requires non-empty "target"`);
      }
      if (op.op === 'set_meta') {
        if (typeof op.field !== 'string' || !op.field.trim()) {
          errors.push(`ops[${idx}] (set_meta) requires non-empty "field"`);
        }
        if (op.value === undefined || op.value === null) {
          errors.push(`ops[${idx}] (set_meta) requires non-null "value"`);
        }
      }
    });
    if (envelope.uiActions !== undefined) {
      if (!Array.isArray(envelope.uiActions)) {
        errors.push('Envelope "uiActions" must be an array');
      } else {
        envelope.uiActions.forEach((ua, idx) => {
          if (!_isPlainObj(ua) || !CRAFTER_IR_SPEC.closedUiActions.includes(ua.type)) {
            errors.push(`uiActions[${idx}] uses disallowed type "${ua && ua.type}"`);
          }
        });
      }
    }
    return { ok: errors.length === 0, errors, warnings };
  }

  // ---------------------------------------------------------------------------
  // 3. Draft Indexing, draftRev Hash & 0-Token Catalog Pre-Retrieval
  // ---------------------------------------------------------------------------
  function computeDraftRev(draft) {
    if (!draft || typeof draft !== 'object') return _stableHash('empty');
    const norm = {
      id: draft.id || '',
      blueprint: draft.blueprint || '',
      name: draft.name || '',
      baseItemId: draft.baseItemId || '',
      material: draft.material || '',
      enhancementBonus: Number(draft.enhancementBonus || (draft.chassis && draft.chassis.enhancement) || 0),
      enhancements: Array.isArray(draft.enhancements) ? draft.enhancements : (draft.chassis && Array.isArray(draft.chassis.enchantments) ? draft.chassis.enchantments : []),
      weaponDice: (draft.weapon && draft.weapon.damageDice) || (draft.chassis && draft.chassis.weapon && draft.chassis.weapon.dice) || '',
      effects: Array.isArray(draft.effects) ? draft.effects : [],
      powers: Array.isArray(draft.powers) ? draft.powers : [],
      modes: Array.isArray(draft.modes) ? draft.modes : [],
      race: draft.race || null,
      grants: draft.grants || null,
      spell: draft.spell || null,
      delivery: draft.delivery || null,
      lifecycle: draft.lifecycle || null
    };
    return _stableHash(norm);
  }

  function indexDraftBlocks(draft) {
    const byRef = {};
    const byStableId = {};
    const entries = [];
    if (!draft || typeof draft !== 'object') return { byRef, byStableId, entries };
    const effects = Array.isArray(draft.effects) ? draft.effects : [];
    effects.forEach((b, i) => {
      if (!b || typeof b !== 'object') return;
      const ref = `e${i}`;
      const stableId = b.id || ref;
      const rec = { ref, stableId, kind: 'effect', index: i, block: b };
      byRef[ref] = rec;
      byStableId[stableId] = rec;
      entries.push(rec);
    });
    const powers = Array.isArray(draft.powers) ? draft.powers : [];
    powers.forEach((p, pi) => {
      if (!p || typeof p !== 'object') return;
      const pRef = `p${pi}`;
      const pId = p.id || pRef;
      const pRec = { ref: pRef, stableId: pId, kind: 'power', index: pi, block: p };
      byRef[pRef] = pRec;
      byStableId[pId] = pRec;
      entries.push(pRec);
      const pe = Array.isArray(p.effects) ? p.effects : [];
      pe.forEach((b, ei) => {
        if (!b || typeof b !== 'object') return;
        const ref = `p${pi}.e${ei}`;
        const stableId = b.id || ref;
        const rec = { ref, stableId, kind: 'powerEffect', parentRef: pRef, parentId: pId, index: ei, block: b };
        byRef[ref] = rec;
        byStableId[stableId] = rec;
        entries.push(rec);
      });
    });
    const modes = Array.isArray(draft.modes) ? draft.modes : [];
    modes.forEach((m, mi) => {
      if (!m || typeof m !== 'object') return;
      const ref = `m${mi}`;
      const stableId = m.id || ref;
      const rec = { ref, stableId, kind: 'mode', index: mi, block: m };
      byRef[ref] = rec;
      byStableId[stableId] = rec;
      entries.push(rec);
    });
    return { byRef, byStableId, entries };
  }

  // Built-in minimal SRD property definitions used when full catalog chunk isn't loaded
  const BUILTIN_CATALOG_PROPERTIES = {
    'enh-keen': {
      id: 'enh-keen', name: 'Keen', aliases: ['keen'], kind: 'enhancement',
      ruleFlags: { keen: true }, effects: []
    },
    'enh-collision': {
      id: 'enh-collision', name: 'Collision', aliases: ['collision'], kind: 'enhancement',
      effects: [{ type: 'roll', kind: 'Damage', scaling: 'flat', count: 5, die: 'flat', flat: 0, dmgType: 'Untyped', crit: 'multiply', combatScope: 'melee' }]
    },
    'enh-flaming': {
      id: 'enh-flaming', name: 'Flaming', aliases: ['flaming'], kind: 'enhancement',
      effects: [{ type: 'roll', kind: 'Damage', scaling: 'flat', count: 1, die: 'd6', flat: 0, dmgType: 'Fire', combatScope: 'melee' }]
    },
    'enh-frost': {
      id: 'enh-frost', name: 'Frost', aliases: ['frost'], kind: 'enhancement',
      effects: [{ type: 'roll', kind: 'Damage', scaling: 'flat', count: 1, die: 'd6', flat: 0, dmgType: 'Cold', combatScope: 'melee' }]
    },
    'enh-shock': {
      id: 'enh-shock', name: 'Shock', aliases: ['shock', 'shocking'], kind: 'enhancement',
      effects: [{ type: 'roll', kind: 'Damage', scaling: 'flat', count: 1, die: 'd6', flat: 0, dmgType: 'Electricity', combatScope: 'melee' }]
    },
    'enh-corrosive': {
      id: 'enh-corrosive', name: 'Corrosive', aliases: ['corrosive'], kind: 'enhancement',
      effects: [{ type: 'roll', kind: 'Damage', scaling: 'flat', count: 1, die: 'd6', flat: 0, dmgType: 'Acid', combatScope: 'melee' }]
    }
  };

  function preRetrieveCatalogCandidates(promptText, catalogEntries) {
    const raw = String(promptText || '');
    const norm = _normalizeText(raw);
    const candidates = [];
    const seen = new Set();

    const pushCand = (c) => {
      if (!c || !c.id || seen.has(c.id)) return;
      seen.add(c.id);
      candidates.push(c);
    };

    Object.values(BUILTIN_CATALOG_PROPERTIES).forEach((p) => {
      const hit = p.aliases.some((a) => new RegExp(`\\b${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(norm));
      if (hit) pushCand({ id: p.id, name: p.name, kind: p.kind });
    });

    if (Array.isArray(catalogEntries)) {
      catalogEntries.forEach((e) => {
        if (!e || !e.id || !e.name || seen.has(e.id)) return;
        const names = [e.name].concat(Array.isArray(e.aliases) ? e.aliases : []);
        const hit = names.some((nm) => {
          const eNorm = _normalizeText(nm);
          return eNorm.length >= 4 && new RegExp(`\\b${eNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(norm);
        });
        if (hit) {
          pushCand({ id: e.id, name: e.name, kind: e.type || e.blueprint || 'entry' });
        }
      });
    }

    // Spec-token detection: EXCLUDE pure framing phrases like "level 8", "lvl 12", "CR 5", "for a level 8 rogue"
    const framingStripped = norm
      .replace(/\b(?:for\s+a\s+)?(?:level|lvl|cr|challenge\s+rating|tier)\s+\d+\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const specTokens = [];
    const specPatterns = [
      /[+-]\d+\s*(?:per|\/)\s*\d+\s*(?:levels?|lvls?|hd|cl)/g,
      /\bdc\s*\d+\b/g,
      /\b\d+d\d+(?:\s*[+-]\s*\d+)?\b/g,
      /[+-]\d+\b/g,
      /\bdr\s*\d+\s*\/\s*(?:-|[a-z]+)/g,
      /\bsr\s*\d+\b/g,
      /\b\d+\s*\/\s*(?:day|encounter|week|round)\b/g,
      /\b(?:resist|resistance|immune|immunity|vulnerable|fortification)\b/g
    ];
    specPatterns.forEach((rx) => {
      const matches = framingStripped.match(rx);
      if (matches) matches.forEach((m) => specTokens.push(m.trim()));
    });

    // Pure thematic create iff 0 spec tokens AND 0 matched catalog enhancement/property hits
    const hasSpecTokens = specTokens.length > 0 || candidates.length > 0;
    return {
      candidates,
      specTokens: Array.from(new Set(specTokens)),
      hasSpecTokens,
      isThematic: !hasSpecTokens
    };
  }

  // ---------------------------------------------------------------------------
  // 4. Amount Compiler & Formula Normalization (Fixes flat:12 -> 1 permanently)
  // ---------------------------------------------------------------------------
  function _guardClFormula(expr) {
    const s = String(expr || '').trim();
    if (!s) return s;
    return s.replace(/(^|[^a-zA-Z0-9_])@(cl|level)\s*-\s*(\d+)\b/g, (full, pfx, vName, n, offset, whole) => {
      const before = whole.slice(Math.max(0, offset - 12), offset + pfx.length);
      if (/max\s*\(\s*0\s*,\s*$/i.test(before)) return full;
      return `${pfx}max(0, @${vName} - ${n})`;
    });
  }

  function _normalizeMaxSteps(rawMax, stepAmt) {
    if (rawMax === undefined || rawMax === null || String(rawMax).trim() === '') return undefined;
    const str = String(rawMax).trim();
    const diceM = str.match(/^(\d+)\s*d\d+$/i);
    if (diceM) {
      const totalDice = parseInt(diceM[1], 10);
      if (!Number.isFinite(totalDice) || totalDice <= 0) return undefined;
      return stepAmt > 1 ? Math.max(1, Math.floor(totalDice / stepAmt)) : totalDice;
    }
    const n = Number(str);
    if (!Number.isFinite(n) || n <= 0) return undefined;
    return Math.floor(n);
  }

  function compileAmountToRoll(spec) {
    const s = spec || {};
    const kind = /^heal/i.test(String(s.kind || 'Damage')) ? 'Healing' : (s.kind || 'Damage');
    const dmgType = kind === 'Healing' ? 'Positive' : _capWord(String(s.type || s.dmgType || 'Untyped').trim() || 'Untyped');
    const crit = s.onCritOnly ? 'onCritOnly' : (s.critMultiply || s.crit === 'multiply' ? 'multiply' : undefined);
    const scope = ['melee', 'ranged', 'both'].includes(String(s.scope || s.combatScope || '').toLowerCase())
      ? String(s.scope || s.combatScope).toLowerCase()
      : undefined;

    // Rescue hostile { die: 'flat', flat: 12 } shape
    let rawAmt = s.amount !== undefined && s.amount !== null && String(s.amount).trim() !== ''
      ? s.amount
      : (s.dice !== undefined && s.dice !== null && String(s.dice).trim() !== '' ? s.dice : undefined);
    if (rawAmt === undefined && s.die === 'flat' && s.flat !== undefined && Number(s.flat) !== 0) {
      rawAmt = s.flat;
    }
    if (rawAmt === undefined && s.count !== undefined && s.die === 'flat') {
      rawAmt = s.count;
    }

    const out = { type: 'roll', kind, scaling: 'flat', dmgType };
    if (crit) out.crit = crit;
    if (scope) out.combatScope = scope;
    if (s.condition) out.condition = String(s.condition).trim();
    if (s.gainedAt && Number(s.gainedAt) > 1) out.gainedAt = Math.floor(Number(s.gainedAt));

    // perCL scaling (explicit scaling:'perCL' OR inline "NdX per [M] CL")
    const rawStrForPerCl = typeof rawAmt === 'string' ? rawAmt.trim() : '';
    const perClInlineM = rawStrForPerCl.match(/^(\d+)\s*d(\d+)(?:\s*([+-]\s*\d+))?\s*(?:\/|per)\s*(?:(\d+)\s*)?(?:cl|caster\s*levels?|levels?)/i);
    if (String(s.scaling || '').toLowerCase() === 'percl' || perClInlineM) {
      const dicePart = perClInlineM || (typeof s.dice === 'string' && s.dice.trim().match(/^(\d+)\s*d(\d+)(?:\s*([+-]\s*\d+))?$/i)) || (rawStrForPerCl.match(/^(\d+)\s*d(\d+)(?:\s*([+-]\s*\d+))?$/i));
      const stepAmt = dicePart
        ? (parseInt(dicePart[1], 10) || 1)
        : (Math.max(1, Number(typeof s.amount === 'number' ? s.amount : (parseInt(String(s.amount || '1'), 10) || 1))));
      const die = dicePart ? ('d' + dicePart[2]) : (s.die || 'd6');
      const flat = dicePart && dicePart[3] ? (parseInt(dicePart[3].replace(/\s+/g, ''), 10) || 0) : 0;
      const perVal = Math.max(1, Math.floor(Number(s.per || (perClInlineM && perClInlineM[4]) || 1) || 1));
      const maxCap = _normalizeMaxSteps(s.max, stepAmt);
      out.scaling = 'perCL';
      out.count = Number(s.base || 0) || 0;
      out.die = die;
      out.flat = flat;
      out.amount = stepAmt;
      out.per = perVal;
      if (maxCap !== undefined) out.max = maxCap;
      if (s.start !== undefined && Number(s.start) > 1) out.start = Math.floor(Number(s.start));
      return { ok: true, block: out };
    }

    if (typeof rawAmt === 'number' && Number.isFinite(rawAmt)) {
      if (rawAmt === 0) return { ok: false, error: 'Zero damage amount' };
      out.count = rawAmt;
      out.die = 'flat';
      out.flat = 0;
      return { ok: true, block: out };
    }

    const str = String(rawAmt || '').trim();
    if (!str) return { ok: false, error: 'Missing damage amount or dice' };

    // Pure flat numeric string ("12", "+12", "-2")
    const flatM = str.match(/^([+-]?\d+)$/);
    if (flatM) {
      const val = parseInt(flatM[1], 10);
      if (val === 0) return { ok: false, error: 'Zero flat damage amount' };
      out.count = val;
      out.die = 'flat';
      out.flat = 0;
      return { ok: true, block: out };
    }

    // Simple NdX (+ M)
    const diceM = str.match(/^(\d+)\s*d(\d+)(?:\s*([+-]\s*\d+))?$/i);
    if (diceM) {
      out.count = parseInt(diceM[1], 10) || 1;
      out.die = 'd' + diceM[2];
      out.flat = diceM[3] ? (parseInt(diceM[3].replace(/\s+/g, ''), 10) || 0) : 0;
      return { ok: true, block: out };
    }

    // Compound dice ("1d6+1d4") or formula ("2d6 + @strMod")
    if (/\d+d\d+/i.test(str) || /@/.test(str)) {
      out.scaling = 'formula';
      out.dice = _guardClFormula(str).replace(/\s+/g, '');
      return { ok: true, block: out };
    }

    return { ok: false, error: `Unrecognized amount/dice expression "${str}"` };
  }

  // ---------------------------------------------------------------------------
  // 5. Demote-Don't-Drop Grounding ({ required, literalChecked }) & Polarity
  // ---------------------------------------------------------------------------
  function _targetMatchesInSrc(target, srcNorm, draftBp, rsId) {
    const tRaw = String(target || '').trim();
    if (!tRaw) return false;
    const tLow = tRaw.toLowerCase();
    const vocab = _getVocabForRuleset(rsId || 'dnd35');
    const syns = (vocab.targetSyns[tRaw] || vocab.targetSyns[tLow] || [tLow, tLow.replace(/[._]/g, ' ')]).slice();
    if (tLow.startsWith('skill.')) {
      syns.push(tLow.slice(6).replace(/[-_]/g, ' '));
    }
    if (/^ability\.(str|dex|con|int|wis|cha)$/.test(tLow)) {
      const ab = tLow.slice(8);
      syns.push(...(vocab.targetSyns[ab] || [ab]));
    }
    if (draftBp === 'weapon') {
      if (tLow === 'dmg.weapon') syns.push('damage', 'dmg');
      if (tLow === 'atk.weapon') syns.push('attack', 'atk', 'to hit');
    }
    for (let i = 0; i < syns.length; i++) {
      const syn = _normalizeText(syns[i]);
      if (!syn) continue;
      if (new RegExp(`(^|[^a-z0-9])${syn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(srcNorm)) return true;
    }
    return false;
  }

  function _defenseMatchesInSrc(mode, srcNorm) {
    const m = String(mode || '').trim();
    const syns = DEFENSE_SYNONYMS[m] || [_normalizeText(m)];
    return syns.some((s) => s && srcNorm.includes(s));
  }

  function _dmgTypeMatchesInSrc(dmgType, srcNorm) {
    const dLow = _normalizeText(dmgType || '');
    if (!dLow) return true;
    const syns = DAMAGE_TYPE_SYNONYMS[dLow] || [dLow];
    return syns.some((s) => new RegExp(`(^|[^a-z0-9])${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(srcNorm));
  }

  function _hasAntonymConflict(op, srcNorm) {
    if (op.op === 'add_defense') {
      const modeLow = _normalizeText(op.mode || '');
      const opGroupIdx = ANTONYM_GROUPS.findIndex((g) => g.some((w) => modeLow.includes(w)));
      if (opGroupIdx >= 0) {
        const opMatchesSrc = ANTONYM_GROUPS[opGroupIdx].some((w) => srcNorm.includes(w));
        if (!opMatchesSrc) {
          const otherHit = ANTONYM_GROUPS.some((g, idx) => idx !== opGroupIdx && g.some((w) => srcNorm.includes(w)));
          if (otherHit) return 'antonym_defense_mismatch';
        }
      }
    }
    if (op.op === 'add_stat' && typeof op.value === 'number') {
      const srcHasPenalty = SIGN_ANTONYMS.penalty.some((w) => new RegExp(`\\b${w}\\b`).test(srcNorm));
      const srcHasBonus = SIGN_ANTONYMS.bonus.some((w) => new RegExp(`\\b${w}\\b`).test(srcNorm));
      if (op.value > 0 && srcHasPenalty && !srcHasBonus) return 'antonym_sign_mismatch';
      if (op.value < 0 && srcHasBonus && !srcHasPenalty && !new RegExp(`-\\s*${Math.abs(op.value)}\\b`).test(srcNorm)) return 'antonym_sign_mismatch';
    }
    return null;
  }

  const ENGLISH_NUM_WORDS = { one: 1, once: 1, two: 2, twice: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

  function _literalAppearsInSrc(val, srcNorm) {
    if (val === undefined || val === null) return true;
    // Exempt formulas / variables
    if (typeof val === 'string' && (/@/.test(val) || /[a-z]/i.test(val.replace(/^\s*[+-]?\d+d\d+/i, '')))) return true;
    const str = String(val).trim();
    const numM = str.match(/^([+-]?\d+)$/);
    if (numM) {
      const n = parseInt(numM[1], 10);
      const absN = Math.abs(n);
      if (n < 0) {
        return new RegExp(`-\\s*${absN}\\b`).test(srcNorm) || (SIGN_ANTONYMS.penalty.some((w) => srcNorm.includes(w)) && new RegExp(`\\b${absN}\\b`).test(srcNorm));
      }
      // Reject if src ONLY mentions -N
      const posHit = new RegExp(`(?:^|[^-0-9])\\+?${absN}(?:[^0-9]|$)`).test(srcNorm);
      if (posHit) return true;
      return Object.keys(ENGLISH_NUM_WORDS).some((w) => ENGLISH_NUM_WORDS[w] === absN && new RegExp(`\\b${w}\\b`).test(srcNorm));
    }
    const diceM = str.match(/^\d+d\d+/i);
    if (diceM) return srcNorm.replace(/\s+/g, '').includes(diceM[0].toLowerCase());
    return srcNorm.includes(_normalizeText(str));
  }

  function _srcFuzzyMatchesContext(srcNorm, ctxNorm) {
    if (!srcNorm) return false;
    if (ctxNorm.includes(srcNorm)) return true;
    const compactSrc = srcNorm.replace(/[^a-z0-9]/g, '');
    const compactCtx = ctxNorm.replace(/[^a-z0-9]/g, '');
    if (compactSrc.length >= 3 && compactCtx.includes(compactSrc)) return true;
    // Allow token-subset match for minor paraphrasing ("+4 AC" vs "Gain +4 circumstance bonus to AC")
    const toks = srcNorm.split(' ').filter((t) => t.length >= 2);
    if (toks.length >= 2) {
      const matched = toks.filter((t) => ctxNorm.includes(t)).length;
      if (matched === toks.length) return true;
    }
    return false;
  }

  function groundCrafterOps(ops, ctx) {
    const context = ctx || {};
    const rsCtx = _resolveRulesetContext(context);
    if (!rsCtx.ok) return { ok: false, code: rsCtx.code, rulesetId: rsCtx.rulesetId, error: rsCtx.error, results: [] };
    const mode = context.mode === 'create' ? 'create' : 'patch';
    const userText = String(context.userPrompt || '');
    const historyTexts = Array.isArray(context.historyUserTexts) ? context.historyUserTexts.map(String) : [];
    const draft = context.draft || null;
    const draftIndex = indexDraftBlocks(draft);
    const preRet = context.preRetrieval || preRetrieveCatalogCandidates(userText, context.catalogEntries);
    const isThematicCreate = mode === 'create' && preRet.isThematic;

    const ctxNorm = _normalizeText([
      userText,
      historyTexts.join(' '),
      draft ? `${draft.name || ''} ${draft.baseItemId || ''} ${draft.material || ''} ${draft.text || ''}` : ''
    ].join(' '));

    const results = [];
    (Array.isArray(ops) ? ops : []).forEach((op, idx) => {
      const spec = CRAFTER_IR_SPEC.ops[op.op];
      if (!spec) {
        results.push({ op, idx, grounded: false, active: false, chipKind: 'opt_in', reason: 'unknown_op' });
        return;
      }

      const srcNorm = _normalizeText(op.src || '');
      let grounded = _srcFuzzyMatchesContext(srcNorm, ctxNorm);
      let reason = grounded ? '' : 'src_not_in_context';

      if (grounded) {
        const ant = _hasAntonymConflict(op, srcNorm);
        if (ant) {
          grounded = false;
          reason = ant;
        }
      }

      // Check required semantic-identity fields inside `src`
      if (grounded) {
        const req = spec.groundKey.required || [];
        for (let r = 0; r < req.length; r++) {
          const fk = req[r];
          if (fk === '_anyChassisField') {
            const fields = [op.baseItem, op.material, op.enhancementBonus, op.damageDieOverride, op.damageDieSteps, op.critRange, op.critMult].filter((v) => v !== undefined && v !== null && String(v).trim() !== '');
            if (fields.length === 0) { grounded = false; reason = 'empty_chassis_op'; break; }
            const anyHit = fields.some((fv) => {
              const fLow = _normalizeText(String(fv));
              const wSyns = CHASSIS_WEAPON_SYNONYMS[fLow] || [fLow, fLow.replace(/_/g, ' ')];
              return wSyns.some((ws) => srcNorm.includes(ws)) || _literalAppearsInSrc(fv, srcNorm);
            });
            if (!anyHit) { grounded = false; reason = 'chassis_field_not_in_src'; break; }
          } else if (fk === '_anyDieStepField') {
            const hasStep = op.steps !== undefined && op.steps !== null;
            const hasRes = typeof op.explicitResult === 'string' && op.explicitResult.trim() !== '';
            if (!hasStep && !hasRes) { grounded = false; reason = 'empty_dice_step'; break; }
            const stepHit = (hasStep && _literalAppearsInSrc(op.steps, srcNorm)) || (hasRes && _literalAppearsInSrc(op.explicitResult, srcNorm)) || /step|die|dice|size|becomes|increases/.test(srcNorm);
            if (!stepHit) { grounded = false; reason = 'dice_step_not_in_src'; break; }
          } else if (fk === 'target') {
            let effTarget = op.target;
            if (!effTarget && op.blockRef && draftIndex.byRef[op.blockRef]) {
              const b = draftIndex.byRef[op.blockRef].block;
              effTarget = Array.isArray(b.targets) ? b.targets[0] : b.target;
            }
            if (!_targetMatchesInSrc(effTarget, srcNorm, draft && draft.blueprint, rsCtx.rulesetId)) { grounded = false; reason = `target_not_in_src:${effTarget}`; break; }
          } else if (fk === 'mode') {
            if (!_defenseMatchesInSrc(op.mode, srcNorm)) { grounded = false; reason = `defense_mode_not_in_src:${op.mode}`; break; }
          } else if (fk === 'type') {
            const dLow = _normalizeText(op.type || '');
            // Exempt default Untyped when source gave no explicit damage type word (e.g. "+1d6")
            if (op.type && dLow !== 'untyped' && !_dmgTypeMatchesInSrc(op.type, srcNorm)) { grounded = false; reason = `dmg_type_not_in_src:${op.type}`; break; }
            if (op.type && dLow === 'untyped' && !/damage|dmg|untyped|weapon|collision|sharpened|dice|\d+d\d+|[+-]?\d+/.test(srcNorm)) {
              grounded = false; reason = `dmg_type_not_in_src:${op.type}`; break;
            }
          } else if (fk === 'name') {
            const nNorm = _normalizeText(op.name || '');
            const toks = nNorm.split(' ').filter((t) => t.length >= 3 && !['the', 'and', 'for', 'with', 'mode', 'power'].includes(t));
            const nameHit = nNorm && (srcNorm.includes(nNorm) || (toks.length > 0 && toks.some((t) => srcNorm.includes(t.slice(0, Math.max(3, t.length - 1))))));
            if (!nameHit) { grounded = false; reason = `name_not_in_src:${op.name}`; break; }
          } else if (fk === 'field') {
            if (typeof op.field !== 'string' || !op.field.trim()) {
              grounded = false; reason = 'empty_set_meta_field'; break;
            }
          } else if (fk === 'blockRef') {
            if (!op.blockRef || (!draftIndex.byRef[op.blockRef] && !draftIndex.byStableId[op.blockRef])) {
              grounded = false; reason = `missing_blockRef:${op.blockRef}`; break;
            }
          }
        }
      }

      // Check numeric literals inside `src` (formulas exempt)
      if (grounded) {
        const lits = spec.groundKey.literalChecked || [];
        for (let l = 0; l < lits.length; l++) {
          const lk = lits[l];
          const lv = op[lk] !== undefined ? op[lk] : (op.replacement ? op.replacement[lk] : undefined);
          if (lv !== undefined && lv !== null && !_literalAppearsInSrc(lv, srcNorm)) {
            grounded = false;
            reason = `literal_not_in_src:${lk}=${lv}`;
            break;
          }
        }
      }

      // Apply polarity rule (alwaysOptIn ops ALWAYS require explicit opt-in confirmation)
      const isCreateMetaAllowed = mode === 'create' && op.op === 'set_meta'
        && deriveSetMetaFields((draft && draft.blueprint) || context.blueprint).includes(op.field);
      if (spec.alwaysOptIn) {
        results.push({ op, idx, grounded, active: false, chipKind: 'opt_in', aiDesigned: isThematicCreate && !grounded, reason: reason || 'always_opt_in' });
      } else if (grounded) {
        results.push({ op, idx, grounded: true, active: true, chipKind: null, reason: '' });
      } else if (isThematicCreate || isCreateMetaAllowed) {
        results.push({ op, idx, grounded: false, active: true, chipKind: 'opt_out', aiDesigned: true, reason });
      } else {
        results.push({ op, idx, grounded: false, active: false, chipKind: 'opt_in', reason });
      }
    });

    return { results, isThematicCreate, preRetrieval: preRet };
  }

  // ---------------------------------------------------------------------------
  // 6. Universal Chassis Dedupe & IR -> Pure Canonical V3 Compiler
  // ---------------------------------------------------------------------------
  const WEAPON_DUP_ENH_TARGETS = new Set([
    'atk.weapon', 'attack.weapon', 'dmg.weapon', 'damage.weapon',
    'atk.melee', 'dmg.melee', 'atk.all', 'dmg.all'
  ]);
  const ARMOR_DUP_ENH_TARGETS = new Set(['ac.armor', 'ac.shield']);

  function dedupeChassisEnhancements(entry) {
    if (!entry || !Array.isArray(entry.effects)) return entry;
    const bp = String(entry.blueprint || '').toLowerCase();
    const enh = Number(entry.enhancementBonus || 0);
    const hasChassisKeen = bp === 'weapon' && (
      Boolean(entry.weapon && entry.weapon.keen === true)
      || (Array.isArray(entry.enhancements) && entry.enhancements.some((e) => /^enh-keen$/i.test(String((e && e.id) || e || ''))))
    );
    if ((bp !== 'weapon' && bp !== 'armor') || (enh <= 0 && !hasChassisKeen)) return entry;
    const dupSet = bp === 'weapon' ? WEAPON_DUP_ENH_TARGETS : ARMOR_DUP_ENH_TARGETS;
    const removed = [];
    entry.effects = entry.effects.filter((b) => {
      if (!b) return true;
      if (hasChassisKeen && b.type === 'effect' && b.effectKind === 'ruleSwitch' && String(b.flag || '').toLowerCase() === 'keen') {
        removed.push(b);
        return false;
      }
      if (enh <= 0) return true;
      if (b.type !== 'stat' || (b.mode && b.mode !== 'flat')) return true;
      if (!/^enhancement$/i.test(String(b.btype || ''))) return true;
      if (b.condition && String(b.condition).trim()) return true;
      if (Number(b.value) !== enh) return true;
      const tgts = Array.isArray(b.targets) ? b.targets.map((t) => String(t).toLowerCase()) : [];
      if (tgts.length > 0 && tgts.every((t) => dupSet.has(t))) {
        removed.push(b);
        return false;
      }
      return true;
    });
    return { entry, removed };
  }

  function _resolvePropertyFromCatalog(name, catalogEntries) {
    const nNorm = _compactKey(name);
    const builtins = Object.values(BUILTIN_CATALOG_PROPERTIES);
    for (let i = 0; i < builtins.length; i++) {
      const p = builtins[i];
      if (_compactKey(p.name) === nNorm || p.aliases.some((a) => _compactKey(a) === nNorm)) {
        return _clone(p);
      }
    }
    if (Array.isArray(catalogEntries)) {
      const hit = catalogEntries.find((e) => e && (
        _compactKey(e.id) === nNorm
        || _compactKey(e.name) === nNorm
        || (Array.isArray(e.aliases) && e.aliases.some((a) => _compactKey(a) === nNorm))
      ));
      if (hit) return _clone(hit);
    }
    return null;
  }

  function buildHomebrewPropertyRecord(term, definition, effects) {
    const cleanTerm = String(term || '').trim();
    const cleanDef = String(definition || '').trim();
    return {
      schemaVersion: 3,
      id: `hb-prop-${_slugify(cleanTerm)}`,
      blueprint: 'feat',
      type: 'Enhancement',
      kind: 'homebrew_property',
      _homebrewProperty: true,
      name: _capWord(cleanTerm),
      aliases: [cleanTerm.toLowerCase()],
      source: 'Homebrew / House Rule',
      text: cleanDef ? `${cleanTerm}: ${cleanDef}` : cleanTerm,
      effects: _clone(Array.isArray(effects) ? effects : [])
    };
  }

  const UNCOVERED_LIST_STOPWORDS = new Set([
    'longsword', 'shortsword', 'greatsword', 'bastardsword', 'scimitar', 'rapier', 'falchion',
    'sword', 'axe', 'greataxe', 'battleaxe', 'bow', 'longbow', 'shortbow', 'crossbow',
    'dagger', 'mace', 'flail', 'hammer', 'warhammer', 'spear', 'halberd', 'staff', 'quarterstaff',
    'shield', 'buckler', 'armor', 'plate', 'chainmail', 'chainshirt', 'breastplate', 'leather', 'weapon',
    'adamantine', 'mithral', 'coldiron', 'silver', 'alchemicalsilver', 'darkwood', 'masterwork', 'mwk',
    'keen', 'flaming', 'frost', 'shock', 'shocking', 'corrosive', 'holy', 'unholy', 'collision', 'speed', 'vorpal',
    'slashing', 'piercing', 'bludgeoning', 'melee', 'ranged', 'onehanded', 'twohanded', 'light', 'heavy', 'medium',
    'ancient', 'elven', 'dwarven', 'elvish', 'dwarvish', 'dark', 'blessed', 'cursed', 'magic', 'magical',
    'rare', 'legendary', 'unique', 'epic', 'custom', 'passive', 'active', 'bonus', 'damage', 'attack', 'ac',
    'gain', 'plus', 'with', 'and', 'or', 'the', 'item', 'ring', 'cloak', 'boots', 'belt', 'amulet', 'bracers', 'gloves'
  ]);

  function _detectUncoveredListTerms(userPrompt, coveredSrcs, existingUnresolved, draft, catalogEntries) {
    const raw = String(userPrompt || '').trim();
    if (!raw || (!raw.includes(',') && !raw.includes(';'))) return [];
    // Strip optional leading "Item Name:" prefix
    const body = raw.replace(/^[^:;,]{1,48}:\s*/, '');
    const segs = body.split(/[;,]/).map((s) => s.trim()).filter(Boolean);
    if (segs.length < 2) return [];

    const draftKeys = new Set();
    if (draft && typeof draft === 'object') {
      [draft.name, draft.baseItemId, draft.material].forEach((v) => { if (v) draftKeys.add(_compactKey(v)); });
      if (Array.isArray(draft.enhancements)) {
        draft.enhancements.forEach((e) => {
          const s = String((e && e.id) || e || '').replace(/^enh-/i, '');
          if (s) draftKeys.add(_compactKey(s));
        });
      }
    }
    const existingKeys = new Set((existingUnresolved || []).map((u) => _compactKey(u && u.term)));
    const coveredNorm = ' ' + (coveredSrcs || []).map((s) => _normalizeText(s)).filter(Boolean).join(' ') + ' ';
    const detected = [];

    segs.forEach((seg) => {
      if (seg.length < 3 || seg.length > 24 || /\d/.test(seg) || /[()[\]{}]/.test(seg)) return;
      if (!/^[a-zA-Z][a-zA-Z'-]*(?:\s+[a-zA-Z][a-zA-Z'-]*)?$/.test(seg)) return;
      const cKey = _compactKey(seg);
      if (!cKey || UNCOVERED_LIST_STOPWORDS.has(cKey) || existingKeys.has(cKey) || draftKeys.has(cKey)) return;
      const sNorm = _normalizeText(seg);
      if (sNorm && coveredNorm.includes(` ${sNorm} `)) return;
      if (_resolvePropertyFromCatalog(seg, catalogEntries)) return;
      existingKeys.add(cKey);
      detected.push({
        term: seg,
        note: `"${seg}" is not defined in the SRD/catalog`,
        options: ['Text-only note', 'Define…', 'Drop'],
        suggestions: []
      });
    });
    return detected;
  }

  function _stepDiceUsingRuleset(baseDice, steps, stepFn, rsId) {
    if (typeof stepFn === 'function') return stepFn(baseDice, steps);
    const rs = (root.RuleEngine && typeof root.RuleEngine.stepDamageDice === 'function')
      ? root.RuleEngine.stepDamageDice.bind(root.RuleEngine)
      : null;
    if (rs) {
      return rsId ? rs(baseDice, steps, { ruleset: rsId }) : rs(baseDice, steps);
    }
    return baseDice;
  }

  // ---------------------------------------------------------------------------
  // 6b. Deterministic Blueprint Chassis Parsers (race, deity, domain, spell)
  // ---------------------------------------------------------------------------
  const ALIGN_CODE_MAP = {
    lg: 'LG', 'lawful good': 'LG',
    ng: 'NG', 'neutral good': 'NG',
    cg: 'CG', 'chaotic good': 'CG',
    ln: 'LN', 'lawful neutral': 'LN',
    n: 'N', neutral: 'N', 'true neutral': 'N', tn: 'N',
    cn: 'CN', 'chaotic neutral': 'CN',
    le: 'LE', 'lawful evil': 'LE',
    ne: 'NE', 'neutral evil': 'NE',
    ce: 'CE', 'chaotic evil': 'CE'
  };
  const VALID_SPELL_SCHOOLS = ['Abjuration', 'Conjuration', 'Divination', 'Enchantment', 'Evocation', 'Illusion', 'Necromancy', 'Transmutation', 'Universal'];
  const DND35_CLASS_ABBR = {
    'sorcerer/wizard': 'Sor/Wiz', 'sor/wiz': 'Sor/Wiz', 'wizard/sorcerer': 'Sor/Wiz',
    cleric: 'Clr', clr: 'Clr', druid: 'Drd', drd: 'Drd',
    bard: 'Brd', brd: 'Brd', paladin: 'Pal', pal: 'Pal', ranger: 'Rgr', rgr: 'Rgr',
    sorcerer: 'Sor', sor: 'Sor', wizard: 'Wiz', wiz: 'Wiz', adept: 'Adept'
  };

  function _normalizeAlignmentCode(val) {
    const raw = String(val || '').trim();
    const low = raw.toLowerCase().replace(/[\s_-]+/g, ' ');
    return ALIGN_CODE_MAP[low] || (raw.toUpperCase().length <= 2 ? raw.toUpperCase() : 'N');
  }

  function _parseStringList(val) {
    if (Array.isArray(val)) return Array.from(new Set(val.map((x) => String(x || '').trim()).filter(Boolean)));
    const str = String(val || '').trim();
    if (!str) return [];
    if (str.startsWith('[')) {
      try {
        const arr = JSON.parse(str);
        if (Array.isArray(arr)) return Array.from(new Set(arr.map((x) => String(x || '').trim()).filter(Boolean)));
      } catch (_err) {
        // fall through to delimiter split
      }
    }
    return Array.from(new Set(str.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean)));
  }

  function _parseBoolFlag(val) {
    if (typeof val === 'boolean') return val;
    return /^(?:true|yes|1|on)$/i.test(String(val || '').trim());
  }

  function _resolveDomainRef(name, catalogEntries, rulesetId) {
    const cleanName = String(name || '').trim().replace(/\s+domain$/i, '').trim();
    const normTarget = _normalizeText(cleanName);
    const list = Array.isArray(catalogEntries) ? catalogEntries : [];
    const hit = list.find((e) => {
      if (!e || typeof e !== 'object') return false;
      const isDom = String(e.blueprint || e.type || '').toLowerCase() === 'domain';
      if (!isDom) return false;
      const eNorm = _normalizeText(String(e.name || '').replace(/\s+domain$/i, '').trim());
      return eNorm === normTarget;
    });
    const fallbackId = rulesetId === 'pf1'
      ? `dom-${_slugify(cleanName)}-domain`
      : `dom-${_slugify(cleanName)}`;
    return { kind: 'ref', name: cleanName, refId: (hit && hit.id) || fallbackId };
  }

  function _resolveSpellRefId(spellName, catalogEntries) {
    const clean = String(spellName || '').trim();
    const normTarget = _normalizeText(clean);
    const list = Array.isArray(catalogEntries) ? catalogEntries : [];
    const hit = list.find((e) => {
      if (!e || typeof e !== 'object') return false;
      const bpLow = String(e.blueprint || e.type || '').toLowerCase();
      if (bpLow !== 'spell') return false;
      return _normalizeText(e.name || '') === normTarget;
    });
    return (hit && hit.id) || `spl-${_slugify(clean)}`;
  }

  function _parseSpellLadder(val, catalogEntries) {
    const out = [];
    const pushItem = (lvl, spell) => {
      const l = Math.floor(Number(lvl));
      const sp = String(spell || '').trim().replace(/[,.;]+$/, '').trim();
      if (!Number.isFinite(l) || l < 1 || l > 9 || !sp) return;
      if (out.some((x) => x.level === l)) return;
      out.push({ level: l, spell: sp, refId: _resolveSpellRefId(sp, catalogEntries) });
    };
    if (Array.isArray(val)) {
      val.forEach((it, idx) => {
        if (it && typeof it === 'object') pushItem(it.level != null ? it.level : idx + 1, it.spell || it.name);
        else if (typeof it === 'string') {
          const m = it.match(/^\s*(\d)(?:st|nd|rd|th)?\s*[:.\-–—]\s*(.+)$/i);
          if (m) pushItem(m[1], m[2]);
          else pushItem(idx + 1, it);
        }
      });
    } else {
      const str = String(val || '').trim();
      if (!str) return [];
      if (str.startsWith('[')) {
        try {
          const parsed = JSON.parse(str);
          if (Array.isArray(parsed)) return _parseSpellLadder(parsed, catalogEntries);
        } catch (_err) {
          // fall through to text parser
        }
      }
      const parts = str.split(/\s*(?:[\n;]+|,\s*(?=\d(?:st|nd|rd|th)?\s*[:.\-–—]))\s*/i).filter(Boolean);
      parts.forEach((p, idx) => {
        const m = p.match(/^\s*(\d)(?:st|nd|rd|th)?\s*[:.\-–—]\s*(.+)$/i);
        if (m) pushItem(m[1], m[2]);
        else if (parts.length === 9 && idx < 9) pushItem(idx + 1, p);
      });
    }
    return out.sort((a, b) => a.level - b.level);
  }

  function _parseSpellClassLevels(val, rulesetId) {
    const out = [];
    const addPair = (clsRaw, lvlRaw) => {
      const lvl = Math.floor(Number(lvlRaw));
      if (!Number.isFinite(lvl) || lvl < 0 || lvl > 9) return;
      const clsClean = String(clsRaw || '').trim();
      if (!clsClean) return;
      const clsLow = clsClean.toLowerCase();
      if (rulesetId === 'pf1') {
        if (/^(?:sor\/wiz|sorcerer\/wizard|wizard\/sorcerer)$/.test(clsLow)) {
          ['Sorcerer', 'Wizard'].forEach((c) => {
            if (!out.some((x) => x.class === c && x.level === lvl)) out.push({ class: c, level: lvl });
          });
          return;
        }
        const pfMap = { clr: 'Cleric', drd: 'Druid', brd: 'Bard', pal: 'Paladin', rgr: 'Ranger', sor: 'Sorcerer', wiz: 'Wizard' };
        const normCls = pfMap[clsLow] || _capWord(clsClean);
        if (!out.some((x) => x.class === normCls && x.level === lvl)) out.push({ class: normCls, level: lvl });
      } else {
        const normCls = DND35_CLASS_ABBR[clsLow] || clsClean;
        if (!out.some((x) => x.class === normCls && x.level === lvl)) out.push({ class: normCls, level: lvl });
      }
    };
    if (Array.isArray(val)) {
      val.forEach((it) => {
        if (it && typeof it === 'object') addPair(it.class || it.cls, it.level != null ? it.level : it.lvl);
        else if (typeof it === 'string') {
          const m = it.trim().match(/^(.+?)\s+(\d+)$/);
          if (m) addPair(m[1], m[2]);
        }
      });
      return out;
    }
    const str = String(val || '').trim();
    if (!str) return [];
    if (str.startsWith('[')) {
      try {
        const parsed = JSON.parse(str);
        if (Array.isArray(parsed)) return _parseSpellClassLevels(parsed, rulesetId);
      } catch (_err) {
        // fall through to text parser
      }
    }
    str.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean).forEach((tok) => {
      const m = tok.match(/^([A-Za-z][A-Za-z0-9/\s\-']*?)\s+(\d)$/);
      if (m) addPair(m[1], m[2]);
    });
    return out;
  }

  function _parseSpellComponents(val) {
    const tokens = _parseStringList(val);
    const out = [];
    const map = { v: 'V', verbal: 'V', s: 'S', somatic: 'S', m: 'M', material: 'M', f: 'F', focus: 'F', df: 'DF', 'divine focus': 'DF', xp: 'XP', 'xp cost': 'XP' };
    tokens.forEach((tok) => {
      tok.split('/').map((p) => p.trim()).filter(Boolean).forEach((p) => {
        const low = p.toLowerCase().replace(/\s*\([^)]*\)\s*/g, '').trim();
        const code = map[low];
        if (code && !out.includes(code)) out.push(code);
      });
    });
    return out.length > 0 ? out : ['V', 'S'];
  }

  function _parseSpellSave(val) {
    if (val && typeof val === 'object') {
      const rawT = String(val.type || '').trim();
      if (!rawT || /^none$/i.test(rawT)) return null;
      const tLow = rawT.toLowerCase();
      const type = tLow.startsWith('fort') ? 'Fortitude' : (tLow.startsWith('ref') ? 'Reflex' : (tLow.startsWith('will') ? 'Will' : _capWord(rawT)));
      return { type, effect: _capWord(String(val.effect || 'Negates').trim()) };
    }
    const str = String(val || '').trim();
    if (!str || /^none\b/i.test(str)) return null;
    const typeM = str.match(/\b(fort(?:itude)?|ref(?:lex)?|will)\b/i);
    if (!typeM) return null;
    const tLow = typeM[1].toLowerCase();
    const type = tLow.startsWith('fort') ? 'Fortitude' : (tLow.startsWith('ref') ? 'Reflex' : 'Will');
    let effect = 'Negates';
    if (/\bhalf\b/i.test(str)) effect = 'Half';
    else if (/\bpartial\b/i.test(str)) effect = 'Partial';
    else if (/\bdisbelief\b/i.test(str)) effect = 'Disbelief';
    else if (/\bnone\b/i.test(str)) effect = 'None';
    return { type, effect };
  }

  function _parseSpellDuration(val) {
    const raw = String(val || '').trim();
    if (!raw) return { duration: 'instant', durationText: 'Instantaneous' };
    const low = raw.toLowerCase();
    if (/^instant/.test(low)) return { duration: 'instant', durationText: raw };
    if (/^perm/.test(low)) return { duration: 'permanent', durationText: raw };
    if (/^conc/.test(low)) return { duration: 'concentration', durationText: raw };
    if (/until\s+discharged/.test(low)) return { duration: 'untilDischarged', durationText: raw };
    if (/save\s+ends/.test(low)) return { duration: 'saveEnds', durationText: raw };
    if (/encounter/.test(low)) return { duration: 'encounter', durationText: raw };
    if (/(?:10|ten)\s*min\.?\s*(?:\/|per)\s*(?:level|cl)|tenminperlevel/.test(low)) return { duration: 'tenMinPerLevel', durationText: raw };
    if (/min\.?\s*(?:\/|per)\s*(?:level|cl)|minperlevel|minlvl/.test(low)) return { duration: 'minPerLevel', durationText: raw };
    if (/rounds?\s*(?:\/|per)\s*(?:level|cl)|roundsperlevel|roundlvl/.test(low)) return { duration: 'roundsPerLevel', durationText: raw };
    if (/hours?\s*(?:\/|per)\s*(?:level|cl)|hourperlevel|hourlvl/.test(low)) return { duration: 'hourPerLevel', durationText: raw };
    if (/^\d+\s*rounds?$/.test(low) || low === 'rounds') return { duration: 'rounds', durationText: raw };
    if (/^\d+\s*min(?:utes?)?\.?$/.test(low) || low === 'minutes') return { duration: 'minutes', durationText: raw };
    if (/^\d+\s*hours?$/.test(low) || low === 'hours') return { duration: 'hours', durationText: raw };
    if (/^\d+\s*days?$/.test(low) || low === 'days') return { duration: 'days', durationText: raw };
    return { duration: 'text', durationText: raw };
  }

  function _normalizeSpellSchool(val) {
    const raw = String(val || '').trim();
    const hit = VALID_SPELL_SCHOOLS.find((s) => s.toLowerCase() === raw.toLowerCase());
    return hit || 'Evocation';
  }

  function _applyBlueprintMeta(activeDraft, field, value, metaCtx) {
    const bp = String(activeDraft.blueprint || '').toLowerCase();
    const catalogEntries = (metaCtx && metaCtx.catalogEntries) || [];
    const rulesetId = (metaCtx && metaCtx.rulesetId) || 'dnd35';
    const str = String(value == null ? '' : value).trim();

    if (['name', 'text', 'shortDescription', 'source', 'tags'].includes(field)) {
      activeDraft[field] = field === 'tags' ? _parseStringList(value) : value;
      return;
    }

    if (bp === 'race') {
      if (!_isPlainObj(activeDraft.race)) {
        activeDraft.race = { kind: 'race', size: 'Medium', creatureType: 'Humanoid', speed: 30, levelAdjustment: 0, favoredClass: 'Any' };
      }
      if (field === 'kind') {
        activeDraft.race.kind = str.toLowerCase() === 'template' ? 'template' : 'race';
        activeDraft.type = activeDraft.race.kind === 'template' ? 'Template' : 'Race';
      } else if (field === 'size') {
        activeDraft.race.size = _capWord(str);
        activeDraft.size = activeDraft.race.size;
      } else if (field === 'creatureType' || field === 'subtype' || field === 'flyManeuverability') {
        activeDraft.race[field] = str;
      } else if (field === 'speed' || field === 'flySpeed' || field === 'levelAdjustment') {
        const n = parseInt(str.replace(/[^-\d]/g, ''), 10);
        const safeN = Number.isFinite(n) ? n : (field === 'speed' ? 30 : 0);
        activeDraft.race[field] = safeN;
        if (field === 'speed') activeDraft.baseSpeed = safeN;
        if (field === 'levelAdjustment') activeDraft.levelAdjustment = safeN;
      } else if (field === 'favoredClass') {
        activeDraft.race.favoredClass = str;
        activeDraft.favoredClass = str;
      } else if (field === 'bonusFeatAt1st' || field === 'humanBonusSkillPoints') {
        activeDraft.race[field] = _parseBoolFlag(value);
      } else if (field === 'languages' || field === 'bonusLanguages') {
        activeDraft[field] = _parseStringList(value);
      }
      if (!activeDraft.type) activeDraft.type = activeDraft.race.kind === 'template' ? 'Template' : 'Race';
      return;
    }

    if (bp === 'deity') {
      if (!_isPlainObj(activeDraft.grants)) activeDraft.grants = {};
      if (field === 'alignment') {
        const code = _normalizeAlignmentCode(value);
        activeDraft.alignment = code;
        activeDraft.grants.alignment = code;
      } else if (field === 'favoredWeapon' || field === 'portfolio') {
        activeDraft[field] = str;
        activeDraft.grants[field] = str;
      } else if (field === 'symbol' || field === 'rank') {
        activeDraft[field] = str;
      } else if (field === 'domains') {
        const names = _parseStringList(value);
        activeDraft.domains = names;
        activeDraft.grants.domains = names.map((n) => _resolveDomainRef(n, catalogEntries, rulesetId));
      }
      activeDraft.type = 'Deity';
      return;
    }

    if (bp === 'domain') {
      if (!_isPlainObj(activeDraft.grants)) activeDraft.grants = {};
      if (!_isPlainObj(activeDraft.grants.grantedPower)) {
        activeDraft.grants.grantedPower = { name: '', text: '', usage: { mode: 'passive' } };
      }
      if (field === 'grantedPowerName') {
        activeDraft.grants.grantedPower.name = str;
      } else if (field === 'grantedPowerText' || field === 'grantedPower') {
        activeDraft.grants.grantedPower.text = str;
      } else if (field === 'spellLadder') {
        activeDraft.grants.spellLadder = _parseSpellLadder(value, catalogEntries);
      } else if (field === 'portfolio') {
        activeDraft.portfolio = str;
        activeDraft.grants.portfolio = str;
      } else if (field === 'requiredAlignment') {
        activeDraft.requiredAlignment = str;
      }
      activeDraft.type = 'Domain';
      return;
    }

    if (bp === 'spell') {
      if (!_isPlainObj(activeDraft.spell)) {
        activeDraft.spell = { system: 'spell', school: 'Evocation', descriptors: [], classLevels: [], components: ['V', 'S'] };
      }
      if (!_isPlainObj(activeDraft.delivery)) {
        activeDraft.delivery = { action: 'Standard', range: 'Close', attack: 'none', spellResistance: 'Yes' };
      }
      if (!_isPlainObj(activeDraft.lifecycle)) {
        activeDraft.lifecycle = { usage: { mode: 'spellSlot', slotLevel: 1 }, duration: 'instant' };
      }
      if (!_isPlainObj(activeDraft.lifecycle.usage)) {
        activeDraft.lifecycle.usage = { mode: 'spellSlot', slotLevel: 1 };
      }
      if (field === 'system') {
        activeDraft.spell.system = str.toLowerCase() || 'spell';
      } else if (field === 'school') {
        const sch = _normalizeSpellSchool(value);
        activeDraft.spell.school = sch;
        activeDraft.school = sch;
      } else if (field === 'subschool') {
        activeDraft.spell.subschool = str;
      } else if (field === 'descriptors') {
        activeDraft.spell.descriptors = _parseStringList(value);
      } else if (field === 'classLevels') {
        const cls = _parseSpellClassLevels(value, rulesetId);
        activeDraft.spell.classLevels = cls;
        if (cls.length > 0) {
          const minLvl = Math.min.apply(null, cls.map((c) => c.level));
          activeDraft.level = minLvl;
          activeDraft.lifecycle.usage.slotLevel = minLvl;
        }
      } else if (field === 'components') {
        activeDraft.spell.components = _parseSpellComponents(value);
      } else if (field === 'action' || field === 'range' || field === 'target' || field === 'area' || field === 'attack' || field === 'spellResistance') {
        activeDraft.delivery[field] = str;
      } else if (field === 'castingTime') {
        const actMatch = str.match(/^(standard|swift|immediate|move|full[- ]?round|free)(?:\s+action)?$/i);
        if (actMatch) {
          activeDraft.delivery.action = /full/i.test(actMatch[1]) ? 'Full-Round' : _capWord(actMatch[1]);
        } else if (str) {
          const rules = Array.isArray(activeDraft.delivery.rules) ? activeDraft.delivery.rules.slice() : [];
          if (!rules.some((r) => r && r.kind === 'castingTime')) rules.push({ kind: 'castingTime', text: str });
          activeDraft.delivery.rules = rules;
        }
      } else if (field === 'save') {
        const sv = _parseSpellSave(value);
        if (sv) activeDraft.delivery.save = sv;
        else delete activeDraft.delivery.save;
      } else if (field === 'duration') {
        const dp = _parseSpellDuration(value);
        activeDraft.lifecycle.duration = dp.duration;
        activeDraft.lifecycle.durationText = dp.durationText;
      } else if (field === 'durationText') {
        activeDraft.lifecycle.durationText = str;
      } else if (field === 'dismissible') {
        activeDraft.lifecycle.dismissible = _parseBoolFlag(value);
      } else if (field === 'slotLevel') {
        const sl = Math.max(0, Math.min(9, Math.floor(Number(value) || 0)));
        activeDraft.lifecycle.usage.slotLevel = sl;
        activeDraft.level = sl;
      }
      if (!activeDraft.spell.system || activeDraft.spell.system === 'spell') activeDraft.type = 'Spell';
      return;
    }

    if (['slot', 'price', 'casterLevel', 'subtype'].includes(field)) {
      if (!_isPlainObj(activeDraft.item)) activeDraft.item = {};
      activeDraft.item[field] = value;
    } else {
      activeDraft[field] = value;
    }
  }

  function compileCrafterIR(envelope, ctx) {
    const context = ctx || {};
    const rsCtx = _resolveRulesetContext(context);
    if (!rsCtx.ok) {
      return {
        ok: false,
        code: rsCtx.code,
        rulesetId: rsCtx.rulesetId,
        errors: [rsCtx.error],
        warnings: [],
        entry: context.draft ? _clone(context.draft) : null,
        chips: [], unresolved: [], conflicts: [], aiDesigned: false, compilerOps: []
      };
    }
    const mode = context.mode === 'create' ? 'create' : 'patch';
    const baseDraft = context.draft ? _clone(context.draft) : {
      schemaVersion: 3,
      ruleset: rsCtx.rulesetId,
      id: context.id || `crafted_${Date.now()}`,
      blueprint: context.blueprint || 'weapon',
      name: 'New Entry',
      source: 'Custom / Homebrew',
      effects: [],
      powers: [],
      modes: []
    };
    const draftRevAtSend = context.expectedDraftRev || null;
    const currentDraftRev = computeDraftRev(context.currentDraft || context.draft || baseDraft);
    const draftChanged = Boolean(draftRevAtSend && draftRevAtSend !== currentDraftRev);

    const val = validateCrafterIR(envelope);
    if (!val.ok) {
      return { ok: false, errors: val.errors, warnings: val.warnings, entry: baseDraft, chips: [], unresolved: [], conflicts: [], aiDesigned: false, compilerOps: [] };
    }

    const activeDraft = context.currentDraft ? _clone(context.currentDraft) : _clone(baseDraft);
    if (rsCtx.rulesetId === 'pf1' || activeDraft.ruleset) activeDraft.ruleset = rsCtx.rulesetId;
    const sendIdx = indexDraftBlocks(baseDraft);
    const blockIdx = indexDraftBlocks(activeDraft);
    const grounding = groundCrafterOps(envelope.ops, Object.assign({}, context, { draft: baseDraft }));

    const chips = [];
    const unresolved = Array.isArray(envelope.unresolved) ? _clone(envelope.unresolved) : [];
    const conflicts = Array.isArray(envelope.conflicts) ? _clone(envelope.conflicts) : [];
    const compilerWarnings = val.warnings.slice();
    const compilerOps = [];
    const coveredSrcs = [];

    if (!Array.isArray(activeDraft.effects)) activeDraft.effects = [];
    if (!Array.isArray(activeDraft.powers)) activeDraft.powers = [];
    if (!Array.isArray(activeDraft.modes)) activeDraft.modes = [];

    // Recursive mechanical signature (strips UI/synthetic keys across nested objects & arrays for R5 idempotence)
    const NON_MECH_SIG_KEYS = new Set(['id', 'summary', 'label', '_src', '_srcType', '_srcSub', '_isRawV3']);
    const _stripSig = (val) => {
      if (Array.isArray(val)) return val.map(_stripSig);
      if (!val || typeof val !== 'object') return val;
      const out = {};
      Object.keys(val).forEach((k) => {
        if (NON_MECH_SIG_KEYS.has(k)) return;
        const v = val[k];
        if (v === undefined || v === null) return;
        out[k] = _stripSig(v);
      });
      return out;
    };
    const _blockSignature = (b) => _canonicalStringify(_stripSig(b));
    const _pushEffectBlock = (blk, op) => {
      let finalBlk = blk;
      if (op && op.when && String(op.when).trim()) {
        finalBlk = {
          id: `when_${activeDraft.effects.length}_${_slugify(op.when)}`,
          type: 'when',
          flow: 'while',
          branches: [{ condKind: 'situational', condText: String(op.when).trim(), effects: [blk] }]
        };
      }
      const sig = _blockSignature(finalBlk);
      if (op && op.power && String(op.power).trim()) {
        const pNameNorm = _normalizeText(op.power);
        const targetPow = activeDraft.powers.find((p) => p && (_normalizeText(p.name) === pNameNorm || p.id === op.power));
        if (targetPow) {
          if (!Array.isArray(targetPow.effects)) targetPow.effects = [];
          if (!targetPow.effects.some((eb) => _blockSignature(eb) === sig)) targetPow.effects.push(finalBlk);
          return targetPow.id;
        }
      }
      if (!activeDraft.effects.some((eb) => _blockSignature(eb) === sig)) {
        activeDraft.effects.push(finalBlk);
      }
      return finalBlk.id;
    };

    // Resolve removals/replacements across effects[], powers[], powers[*].effects[] & modes[] by ID or mechanical signature (never blind positional shift!)
    const removeKeys = new Set();
    const removeSigs = new Set();
    const replaceByKey = new Map();
    const replaceBySig = new Map();
    const _matchesTargetKey = (item, refKey, keySet, sigSet) => {
      const k1 = item && item.id ? item.id : null;
      if (k1 && keySet.has(k1)) return true;
      if (item && sigSet && sigSet.size > 0 && sigSet.has(_blockSignature(item))) return true;
      return Boolean(!draftChanged && refKey && keySet.has(refKey));
    };
    const _findReplacement = (item, refKey) => {
      if (item && item.id && replaceByKey.has(item.id)) return replaceByKey.get(item.id);
      if (item && replaceBySig.size > 0) {
        const sg = _blockSignature(item);
        if (replaceBySig.has(sg)) return replaceBySig.get(sg);
      }
      if (!draftChanged && refKey && replaceByKey.has(refKey)) return replaceByKey.get(refKey);
      return null;
    };

    const acceptedSet = new Set(Array.from(context.acceptedOpIndices || []));
    const droppedSet = new Set(Array.from(context.droppedOpIndices || []));
    const conflictSelections = _isPlainObj(context.conflictSelections) ? context.conflictSelections : {};

    grounding.results.forEach((gr) => {
      const op = gr.op;
      const opIdx = Number.isInteger(gr.idx) ? gr.idx : 0;
      const spec = CRAFTER_IR_SPEC.ops[op.op];
      if (!gr.active) {
        const isAccepted = acceptedSet.has(opIdx);
        chips.push({
          kind: 'opt_in',
          opIndex: opIdx,
          accepted: isAccepted,
          label: `+ Accept AI suggestion: ${op.op}${op.name ? ' ' + op.name : (op.target ? ' ' + op.target : '')}`,
          op: _clone(op),
          reason: gr.reason
        });
        if (!isAccepted) return;
      } else if (gr.aiDesigned) {
        const isDropped = droppedSet.has(opIdx);
        chips.push({
          kind: 'opt_out',
          opIndex: opIdx,
          dropped: isDropped,
          label: `× AI-DESIGNED: ${op.op}${op.name ? ' ' + op.name : (op.target ? ' ' + op.target : '')}`,
          op: _clone(op),
          reason: gr.reason
        });
        if (isDropped) return;
      }

      // draftRev guard: ref-bearing ops demote when draft changed mid-flight (unless explicitly re-accepted)
      if (draftChanged && spec && spec.refBearing) {
        const isReAccepted = acceptedSet.has(opIdx);
        chips.push({
          kind: 'stale_ref',
          opIndex: opIdx,
          accepted: isReAccepted,
          label: `Draft changed — re-apply "${op.op} ${op.blockRef}"?`,
          op: _clone(op),
          reason: 'draftRev_mismatch'
        });
        if (!isReAccepted) return;
      }

      coveredSrcs.push(_normalizeText(op.src || ''));

      if (op.op === 'set_meta') {
        const allowed = deriveSetMetaFields(activeDraft.blueprint);
        if (allowed.includes(op.field)) {
          _applyBlueprintMeta(activeDraft, op.field, op.value, { catalogEntries: context.catalogEntries, rulesetId: rsCtx.rulesetId });
          if (typeof op.value === 'string' && op.value.trim()) {
            coveredSrcs.push(_normalizeText(op.value));
          }
          compilerOps.push({ op: 'set_meta', field: op.field, value: op.value });
        } else {
          compilerWarnings.push(`Ignored disallowed set_meta field "${op.field}" for blueprint "${activeDraft.blueprint}"`);
        }
      } else if (op.op === 'set_chassis') {
        if (op.baseItem) {
          const bNorm = _slugify(op.baseItem, op.baseItem);
          activeDraft.baseItemId = bNorm;
        }
        if (op.material) activeDraft.material = _slugify(op.material, op.material).replace(/-/g, '_');
        if (op.enhancementBonus !== undefined) activeDraft.enhancementBonus = Math.max(0, Math.min(10, Math.floor(Number(op.enhancementBonus) || 0)));
        if (Array.isArray(op.catalogEnhancements)) {
          const cur = new Set(Array.isArray(activeDraft.enhancements) ? activeDraft.enhancements : []);
          op.catalogEnhancements.forEach((eid) => cur.add(String(eid)));
          activeDraft.enhancements = Array.from(cur);
        }
        if (!_isPlainObj(activeDraft.weapon) && activeDraft.blueprint === 'weapon') activeDraft.weapon = { damageDice: '1d8', dmgType: 'Slashing', baseCritRange: 19, critMultiplier: 2 };
        if (op.damageDieOverride && _isPlainObj(activeDraft.weapon)) {
          const nextDice = String(op.damageDieOverride).trim().toLowerCase();
          const prevDice = String(activeDraft.weapon.damageDice || '').trim().toLowerCase();
          activeDraft.weapon.damageDice = nextDice;
          if (Array.isArray(activeDraft.modes)) {
            activeDraft.modes.forEach((m) => {
              if (!m || typeof m !== 'object') return;
              if (!prevDice || String(m.damageDice || '').toLowerCase() === prevDice) m.damageDice = nextDice;
              if (m.weapon && (!prevDice || String(m.weapon.damageDice || '').toLowerCase() === prevDice)) m.weapon.damageDice = nextDice;
            });
          }
        }
        if (op.critRange !== undefined && _isPlainObj(activeDraft.weapon)) activeDraft.weapon.baseCritRange = Number(op.critRange);
        if (op.critMult !== undefined && _isPlainObj(activeDraft.weapon)) activeDraft.weapon.critMultiplier = Number(op.critMult);
        if (op.dmgType && _isPlainObj(activeDraft.weapon)) activeDraft.weapon.dmgType = _capWord(op.dmgType);
        if (op.handedness && _isPlainObj(activeDraft.weapon)) activeDraft.weapon.handedness = op.handedness;
        compilerOps.push({ op: 'set_chassis', enhancementBonus: activeDraft.enhancementBonus, material: activeDraft.material, damageDice: activeDraft.weapon && activeDraft.weapon.damageDice });
      } else if (op.op === 'add_property') {
        const prop = _resolvePropertyFromCatalog(op.name, context.catalogEntries);
        if (!prop) {
          unresolved.push({ term: op.name, note: `"${op.name}" not found in compendium catalog`, options: ['Text-only note', 'Define…', 'Drop'] });
          chips.push({ kind: 'unresolved', term: op.name, options: ['Text-only note', 'Define…', 'Drop'] });
        } else {
          if (prop.kind === 'enhancement' && prop.id) {
            const cur = new Set(Array.isArray(activeDraft.enhancements) ? activeDraft.enhancements : []);
            cur.add(prop.id);
            activeDraft.enhancements = Array.from(cur);
          }
          if (prop.ruleFlags && prop.ruleFlags.keen && _isPlainObj(activeDraft.weapon)) {
            activeDraft.weapon.keen = true;
            const span = Math.max(1, 21 - (Number(activeDraft.weapon.baseCritRange) || 20));
            activeDraft.weapon.effectiveCritRange = Math.max(1, 21 - span * 2);
          }
          if (Array.isArray(prop.effects) && prop.effects.length > 0) {
            prop.effects.forEach((ef) => _pushEffectBlock(Object.assign(_clone(ef), { id: ef.id || `${prop.id}_${activeDraft.effects.length}` }), op));
          }
          compilerOps.push({ op: 'add_property', id: prop.id, name: prop.name });
        }
      } else if (op.op === 'add_damage') {
        const compiled = compileAmountToRoll(op);
        if (!compiled.ok) {
          compilerWarnings.push(compiled.error);
          unresolved.push({ term: op.src || 'damage', note: compiled.error, options: ['Drop'] });
        } else {
          const blk = compiled.block;
          blk.id = `eff_dmg_${activeDraft.effects.length}_${_slugify(blk.dmgType)}`;
          _pushEffectBlock(blk, op);
          compilerOps.push({ op: 'add_damage', blockId: blk.id, count: blk.count, die: blk.die, dice: blk.dice, dmgType: blk.dmgType, crit: blk.crit });
        }
      } else if (op.op === 'add_stat') {
        const btype = _capWord(op.bonusType || 'Untyped');
        const btypeLow = btype.toLowerCase();
        const tgtLow = String(op.target || '').toLowerCase();
        const isInvalidBtype = rsCtx.bonusTypes && !rsCtx.bonusTypes.has(btypeLow)
          && !(btypeLow === 'natural' && rsCtx.bonusTypes.has('natural armor'));
        const isForeignTarget = (rsCtx.rulesetId === 'dnd35' && (tgtLow === 'cmb' || tgtLow.startsWith('cmb.') || tgtLow === 'cmd' || (tgtLow.startsWith('cmd.') && tgtLow !== 'cmd.stability')))
          || (rsCtx.rulesetId === 'pf1' && tgtLow === 'grapple');
        if (isInvalidBtype || isForeignTarget) {
          const reasonMsg = isInvalidBtype
            ? `Bonus type "${btype}" is not supported in ${rsCtx.edition}.`
            : `Target "${op.target}" is not valid in ${rsCtx.edition}.`;
          unresolved.push({ term: op.src || `${op.target} (${btype})`, note: reasonMsg, options: ['Text-only note', 'Drop'] });
          chips.push({ kind: 'unresolved', term: op.src || `${op.target} (${btype})`, note: reasonMsg, options: ['Text-only note', 'Drop'] });
          compilerWarnings.push(reasonMsg);
        } else {
          const isPerClStat = String(op.scaling || op.mode || '').toLowerCase() === 'percl';
          const normStatTarget = /^ability\.(str|dex|con|int|wis|cha)$/i.test(String(op.target || '').trim())
            ? String(op.target).trim().slice(8).toLowerCase()
            : op.target;
          const blk = {
            id: `eff_stat_${activeDraft.effects.length}_${_slugify(normStatTarget)}`,
            type: 'stat',
            mode: isPerClStat ? 'perCL' : (op.formula ? 'formula' : 'flat'),
            btype,
            targets: [normStatTarget]
          };
          if (isPerClStat) {
            blk.base = Number(op.base || 0) || 0;
            blk.amount = Number(op.value !== undefined ? op.value : (op.amount !== undefined ? op.amount : 1)) || 1;
            blk.per = Math.max(1, Math.floor(Number(op.per || 1) || 1));
            if (op.start !== undefined && Number(op.start) > 1) blk.start = Math.floor(Number(op.start));
            if (op.max !== undefined && op.max !== null && String(op.max).trim() !== '') {
              const mNum = Number(op.max);
              if (Number.isFinite(mNum)) blk.max = mNum;
            }
          } else if (op.formula) {
            blk.formula = _guardClFormula(String(op.formula));
          } else {
            blk.value = Number(op.value) || 0;
          }
          if (op.condition) blk.condition = String(op.condition);
          if (op.recipient) blk.recipient = String(op.recipient);
          if (op.gainedAt && Number(op.gainedAt) > 1) blk.gainedAt = Math.floor(Number(op.gainedAt));
          _pushEffectBlock(blk, op);
          compilerOps.push({ op: 'add_stat', blockId: blk.id, target: op.target, value: isPerClStat ? blk.amount : blk.value, btype: blk.btype, ...(isPerClStat ? { mode: 'perCL' } : {}) });
        }
      } else if (op.op === 'add_defense') {
        const blk = {
          id: `eff_def_${activeDraft.effects.length}_${_slugify(op.mode)}`,
          type: 'defense',
          mode: op.mode,
          what: op.what || ''
        };
        if (op.value !== undefined) blk.value = Number(op.value);
        if (op.defenseOp === 'add' || op.opKind === 'add') blk.op = 'add';
        if (op.gainedAt && Number(op.gainedAt) > 1) blk.gainedAt = Math.floor(Number(op.gainedAt));
        _pushEffectBlock(blk, op);
        compilerOps.push({ op: 'add_defense', blockId: blk.id, mode: op.mode, value: blk.value });
      } else if (op.op === 'dice_step') {
        if (activeDraft.blueprint === 'weapon' && !_isPlainObj(activeDraft.weapon)) {
          activeDraft.weapon = { damageDice: '1d8', dmgType: 'Slashing', baseCritRange: 19, critMultiplier: 2 };
        }
        const baseDice = (_isPlainObj(activeDraft.weapon) && activeDraft.weapon.damageDice) || '1d8';
        const steps = Math.trunc(Number(op.steps) || 0);
        const rawResult = steps !== 0 ? _stepDiceUsingRuleset(baseDice, steps, context.stepDamageDice, rsCtx.rulesetId) : baseDice;
        const explicit = op.explicitResult ? String(op.explicitResult).trim().toLowerCase() : '';
        if (explicit && rawResult && explicit !== String(rawResult).toLowerCase()) {
          const existingIdx = conflicts.findIndex((c) => c && c.rawValue === String(rawResult) && c.literalValue === explicit);
          const cIdx = existingIdx >= 0 ? existingIdx : conflicts.length;
          const chosen = conflictSelections[cIdx] === 'raw' ? 'raw' : 'literal';
          if (existingIdx >= 0) {
            conflicts[existingIdx].defaultSelected = chosen;
          } else {
            conflicts.push({
              term: op.src || 'Weapon Damage Dice',
              rawValue: String(rawResult),
              literalValue: explicit,
              defaultSelected: chosen,
              badge: 'HOMEBREW',
              note: `${steps} step(s) from ${baseDice} = ${rawResult} RAW; prompt specifies ${explicit}`
            });
          }
          chips.push({
            kind: 'conflict',
            conflictIndex: cIdx,
            term: op.src || 'Weapon Damage Dice',
            options: [`${explicit} (HOMEBREW)`, `${rawResult} (RAW)`],
            defaultSelected: chosen === 'raw' ? `${rawResult} (RAW)` : `${explicit} (HOMEBREW)`
          });
          if (chosen === 'raw') {
            if (steps !== 0) {
              activeDraft.effects.push({
                id: `eff_step_${activeDraft.effects.length}`,
                type: 'stat',
                mode: 'flat',
                btype: 'Untyped',
                targets: ['weapon.damageDieStep'],
                value: steps
              });
            }
            compilerOps.push({ op: 'dice_step', baseDice, steps, rawResult, applied: rawResult, conflict: true, choice: 'raw' });
          } else {
            if (_isPlainObj(activeDraft.weapon)) {
              activeDraft.weapon.damageDice = explicit;
              activeDraft.weapon.homebrewDice = true;
              if (Array.isArray(activeDraft.modes)) {
                activeDraft.modes.forEach((m) => {
                  if (m && m.damageDice === baseDice) m.damageDice = explicit;
                  if (m && m.weapon && m.weapon.damageDice === baseDice) m.weapon.damageDice = explicit;
                });
              }
            }
            compilerOps.push({ op: 'dice_step', baseDice, steps, rawResult, applied: explicit, conflict: true, choice: 'literal' });
          }
        } else if (steps !== 0) {
          activeDraft.effects.push({
            id: `eff_step_${activeDraft.effects.length}`,
            type: 'stat',
            mode: 'flat',
            btype: 'Untyped',
            targets: ['weapon.damageDieStep'],
            value: steps
          });
          compilerOps.push({ op: 'dice_step', baseDice, steps, rawResult, applied: rawResult, conflict: false });
        }
      } else if (op.op === 'add_subpower') {
        const pw = {
          id: `pw_${activeDraft.powers.length}_${_slugify(op.name)}`,
          kind: 'inline',
          name: op.name,
          action: op.action || 'Standard',
          usage: { mode: op.usageMode || 'atwill', uses: op.uses || 0, recharge: op.recharge || '' },
          effects: []
        };
        if (op.area) pw.area = op.area;
        if (op.save) pw.save = typeof op.save === 'string' ? { type: op.save, effect: 'Half' } : _clone(op.save);
        if (op.dcFormula) pw.dcFormula = op.dcFormula;
        if (op.text) pw.text = op.text;
        if (op.gainedAt && Number(op.gainedAt) > 1) pw.gainedAt = Math.floor(Number(op.gainedAt));
        activeDraft.powers.push(pw);
        compilerOps.push({ op: 'add_subpower', id: pw.id, name: pw.name });
      } else if (op.op === 'add_mode') {
        const mObj = {
          id: `mode_${activeDraft.modes.length}_${_slugify(op.name)}`,
          name: op.name,
          label: op.label || op.name,
          effects: Array.isArray(op.effects) ? _clone(op.effects) : []
        };
        if (op.scope) mObj.combatScope = op.scope;
        activeDraft.modes.push(mObj);
        compilerOps.push({ op: 'add_mode', id: mObj.id, name: mObj.name });
      } else if (op.op === 'remove_block') {
        const rec = sendIdx.byRef[op.blockRef] || sendIdx.byStableId[op.blockRef] || blockIdx.byRef[op.blockRef] || blockIdx.byStableId[op.blockRef];
        if (rec) {
          if (rec.block && rec.block.id) removeKeys.add(rec.block.id);
          else if (!draftChanged) removeKeys.add(rec.stableId);
          if (rec.block) removeSigs.add(_blockSignature(rec.block));
          compilerOps.push({ op: 'remove_block', blockRef: op.blockRef, stableId: rec.stableId });
        }
      } else if (op.op === 'replace_block') {
        const rec = sendIdx.byRef[op.blockRef] || sendIdx.byStableId[op.blockRef] || blockIdx.byRef[op.blockRef] || blockIdx.byStableId[op.blockRef];
        if (rec && _isPlainObj(op.replacement)) {
          const replObj = Object.assign({}, _clone(op.replacement));
          if (rec.block && rec.block.id) {
            replObj.id = rec.block.id;
            replaceByKey.set(rec.block.id, replObj);
          } else if (!draftChanged) {
            replaceByKey.set(rec.stableId, replObj);
          }
          if (rec.block) replaceBySig.set(_blockSignature(rec.block), replObj);
          compilerOps.push({ op: 'replace_block', blockRef: op.blockRef, stableId: rec.stableId });
        }
      } else if (op.op === 'raw_v3' && _isPlainObj(op.effect)) {
        const ef = _clone(op.effect);
        if (ef.type === 'effect' && ef.effectKind === 'poolPick') {
          if (!rsCtx.allowPoolPick || !PF1_POOL_ENUM.has(String(ef.pool || ''))) {
            const pMsg = !rsCtx.allowPoolPick
              ? `poolPick is not enabled in ${rsCtx.edition}.`
              : `Unknown poolPick pool "${ef.pool}".`;
            unresolved.push({ term: op.src || 'poolPick', note: pMsg, options: ['Drop'] });
            chips.push({ kind: 'unresolved', term: op.src || 'poolPick', note: pMsg, options: ['Drop'] });
            compilerWarnings.push(pMsg);
          } else {
            ef.id = ef.id || `eff_raw_${activeDraft.effects.length}`;
            ef._isRawV3 = true;
            _pushEffectBlock(ef, op);
            compilerOps.push({ op: 'raw_v3', blockId: ef.id, type: ef.type });
          }
        } else {
          ef.id = ef.id || `eff_raw_${activeDraft.effects.length}`;
          ef._isRawV3 = true;
          _pushEffectBlock(ef, op);
          compilerOps.push({ op: 'raw_v3', blockId: ef.id, type: ef.type });
        }
      }
    });

    // Apply ID- and signature-stable removals & replacements across effects[], powers[], powers[*].effects[] & modes[]
    if (removeKeys.size > 0 || removeSigs.size > 0 || replaceByKey.size > 0 || replaceBySig.size > 0) {
      activeDraft.effects = activeDraft.effects
        .filter((b, i) => !_matchesTargetKey(b, `e${i}`, removeKeys, removeSigs))
        .map((b, i) => _findReplacement(b, `e${i}`) || b);
      activeDraft.powers = activeDraft.powers
        .filter((p, pi) => !_matchesTargetKey(p, `p${pi}`, removeKeys, removeSigs))
        .map((p, pi) => {
          const pRepl = _findReplacement(p, `p${pi}`);
          if (pRepl) return pRepl;
          if (p && Array.isArray(p.effects)) {
            const nextPe = p.effects
              .filter((pe, ei) => !_matchesTargetKey(pe, `p${pi}.e${ei}`, removeKeys, removeSigs))
              .map((pe, ei) => _findReplacement(pe, `p${pi}.e${ei}`) || pe);
            return Object.assign({}, p, { effects: nextPe });
          }
          return p;
        });
      activeDraft.modes = activeDraft.modes
        .filter((m, mi) => !_matchesTargetKey(m, `m${mi}`, removeKeys, removeSigs))
        .map((m, mi) => _findReplacement(m, `m${mi}`) || m);
    }

    // Post-op chassis defaults for domain / race
    const compiledBpLow = String(activeDraft.blueprint || '').toLowerCase();
    if (compiledBpLow === 'domain') {
      if (!_isPlainObj(activeDraft.grants)) activeDraft.grants = {};
      if (!_isPlainObj(activeDraft.grants.grantedPower)) {
        activeDraft.grants.grantedPower = { name: '', text: '', usage: { mode: 'passive' } };
      }
      if (!activeDraft.grants.grantedPower.text && activeDraft.text) {
        activeDraft.grants.grantedPower.text = String(activeDraft.text);
      }
      if (!activeDraft.grants.grantedPower.name) {
        activeDraft.grants.grantedPower.name = `${String(activeDraft.name || 'Custom').replace(/\s+Domain$/i, '').trim()} Domain Power`;
      }
      if (!Array.isArray(activeDraft.grants.spellLadder)) activeDraft.grants.spellLadder = [];
    } else if (compiledBpLow === 'race') {
      if (!_isPlainObj(activeDraft.race)) {
        activeDraft.race = { kind: 'race', size: activeDraft.size || 'Medium', creatureType: 'Humanoid', speed: Number(activeDraft.baseSpeed) || 30, levelAdjustment: Number(activeDraft.levelAdjustment) || 0, favoredClass: activeDraft.favoredClass || 'Any' };
      }
      if (!activeDraft.text) {
        activeDraft.text = `${activeDraft.name || 'Custom Race'} (${activeDraft.race.size || 'Medium'} ${activeDraft.race.creatureType || 'Humanoid'}).`;
      }
    }

    // Universal chassis dedupe
    dedupeChassisEnhancements(activeDraft);

    // Conservative detector: catch uncovered standalone comma/semicolon-separated property tokens on item blueprints only
    const uncoveredListTerms = ['weapon', 'armor', 'wondrous', 'item_mod'].includes(compiledBpLow)
      ? _detectUncoveredListTerms(context.userPrompt || '', coveredSrcs, unresolved, activeDraft, context.catalogEntries)
      : [];
    uncoveredListTerms.forEach((ut) => unresolved.push(ut));

    // Apply interactive user resolutions for unresolved[] terms (drop / text_only / define)
    const unresolvedResolutions = _isPlainObj(context.unresolvedResolutions) ? context.unresolvedResolutions : {};
    const resolvedUnresolved = [];
    const definedEffectsByTerm = {};
    const activeUnresolved = [];
    const _compileDefineOp = (defOp) => {
      if (!defOp || typeof defOp !== 'object') return;
      const beforeLen = activeDraft.effects.length;
      if (defOp.op === 'add_damage') {
        const compiledDmg = compileAmountToRoll(defOp);
        if (compiledDmg.ok) {
          const blk = compiledDmg.block;
          blk.id = `eff_dmg_${activeDraft.effects.length}_${_slugify(blk.dmgType)}`;
          _pushEffectBlock(blk, defOp);
          compilerOps.push({ op: 'add_damage', blockId: blk.id, count: blk.count, die: blk.die, dice: blk.dice, dmgType: blk.dmgType, crit: blk.crit });
        }
      } else if (defOp.op === 'add_stat') {
        const blk = {
          id: `eff_stat_${activeDraft.effects.length}_${_slugify(defOp.target)}`,
          type: 'stat',
          mode: defOp.formula ? 'formula' : 'flat',
          btype: _capWord(defOp.bonusType || 'Untyped'),
          targets: [defOp.target]
        };
        if (defOp.formula) blk.formula = String(defOp.formula);
        else blk.value = Number(defOp.value) || 0;
        if (defOp.condition) blk.condition = String(defOp.condition);
        if (defOp.recipient) blk.recipient = String(defOp.recipient);
        if (defOp.gainedAt && Number(defOp.gainedAt) > 1) blk.gainedAt = Math.floor(Number(defOp.gainedAt));
        _pushEffectBlock(blk, defOp);
        compilerOps.push({ op: 'add_stat', blockId: blk.id, target: defOp.target, value: blk.value, btype: blk.btype });
      } else if (defOp.op === 'add_defense') {
        const blk = {
          id: `eff_def_${activeDraft.effects.length}_${_slugify(defOp.mode)}`,
          type: 'defense',
          mode: defOp.mode,
          what: defOp.what || ''
        };
        if (defOp.value !== undefined) blk.value = Number(defOp.value);
        if (defOp.defenseOp === 'add' || defOp.opKind === 'add') blk.op = 'add';
        if (defOp.gainedAt && Number(defOp.gainedAt) > 1) blk.gainedAt = Math.floor(Number(defOp.gainedAt));
        _pushEffectBlock(blk, defOp);
        compilerOps.push({ op: 'add_defense', blockId: blk.id, mode: defOp.mode, value: blk.value });
      } else if (defOp.op === 'add_property') {
        const prop = _resolvePropertyFromCatalog(defOp.name, context.catalogEntries);
        if (prop && Array.isArray(prop.effects)) {
          prop.effects.forEach((ef) => _pushEffectBlock(Object.assign(_clone(ef), { id: ef.id || `${prop.id}_${activeDraft.effects.length}` }), defOp));
          compilerOps.push({ op: 'add_property', id: prop.id, name: prop.name });
        }
      } else if (defOp.op === 'set_chassis') {
        if (defOp.critRange !== undefined && _isPlainObj(activeDraft.weapon)) activeDraft.weapon.baseCritRange = Number(defOp.critRange);
        if (defOp.critMult !== undefined && _isPlainObj(activeDraft.weapon)) activeDraft.weapon.critMultiplier = Number(defOp.critMult);
        if (defOp.dmgType && _isPlainObj(activeDraft.weapon)) activeDraft.weapon.dmgType = _capWord(defOp.dmgType);
        compilerOps.push({ op: 'set_chassis', critRange: defOp.critRange, critMult: defOp.critMult });
      } else if (defOp.op === 'raw_v3' && _isPlainObj(defOp.effect)) {
        const ef = _clone(defOp.effect);
        ef.id = ef.id || `eff_raw_${activeDraft.effects.length}`;
        ef._isRawV3 = true;
        _pushEffectBlock(ef, defOp);
        compilerOps.push({ op: 'raw_v3', blockId: ef.id, type: ef.type });
      }
      return activeDraft.effects.slice(beforeLen);
    };

    unresolved.forEach((u) => {
      if (!u || !u.term) return;
      const tKey = _compactKey(u.term);
      const res = unresolvedResolutions[tKey];
      if (!res || !res.action) {
        activeUnresolved.push(u);
        return;
      }
      if (res.action === 'drop') {
        resolvedUnresolved.push({ term: u.term, termKey: tKey, action: 'drop', label: `${u.term}: Ignored` });
      } else if (res.action === 'text_only') {
        if (!Array.isArray(activeDraft.tacticalBadges)) activeDraft.tacticalBadges = [];
        const badgeText = String(u.term).trim();
        if (badgeText && !activeDraft.tacticalBadges.some((b) => _compactKey(typeof b === 'string' ? b : (b && (b.label || b.name))) === tKey)) {
          activeDraft.tacticalBadges.push(badgeText);
        }
        resolvedUnresolved.push({ term: u.term, termKey: tKey, action: 'text_only', label: `${u.term}: Text-only note` });
      } else if (res.action === 'define') {
        const defText = String(res.definition || '').trim();
        const defOps = Array.isArray(res.ops) && res.ops.length > 0
          ? res.ops
          : ((parseFastPathToIR(defText) || {}).ops || []);
        const addedEffects = [];
        defOps.forEach((dop) => {
          const added = _compileDefineOp(Object.assign({}, dop, { src: dop.src || defText || u.term }));
          if (Array.isArray(added) && added.length > 0) added.forEach((a) => addedEffects.push(_clone(a)));
        });
        if (defOps.length > 0) {
          coveredSrcs.push(_normalizeText(u.term));
          if (defText) coveredSrcs.push(_normalizeText(defText));
          definedEffectsByTerm[tKey] = addedEffects;
          resolvedUnresolved.push({ term: u.term, termKey: tKey, action: 'define', definition: defText, label: `${u.term}: ${defText || 'Defined'}` });
        } else {
          activeUnresolved.push(u);
        }
      } else {
        activeUnresolved.push(u);
      }
    });

    // Unresolved terms become narrative-preserving chips (never silently dropped)
    activeUnresolved.forEach((u) => {
      if (!chips.some((c) => c.kind === 'unresolved' && c.term === u.term)) {
        chips.push({
          kind: 'unresolved',
          term: u.term,
          note: u.note || 'Not found in catalog',
          options: Array.isArray(u.options) && u.options.length ? u.options : ['Text-only note', 'Define…', 'Drop'],
          suggestions: Array.isArray(u.suggestions) ? u.suggestions.slice(0, 2) : []
        });
      }
    });

    // Numeric clause drop check (any numeric modifier in prompt uncovered by ops OR unresolved[])
    const allCoveredText = coveredSrcs.concat(activeUnresolved.map((u) => _normalizeText(u.term))).join(' ');
    const droppedClauses = [];
    grounding.preRetrieval.specTokens.forEach((tok) => {
      const tNorm = _normalizeText(tok);
      const tNum = tNorm.match(/\d+/);
      if (!allCoveredText.includes(tNorm) && !(tNum && new RegExp(`\\b${tNum[0]}\\b`).test(allCoveredText))) {
        droppedClauses.push(tok);
      }
    });

    return {
      ok: true,
      mode,
      entry: activeDraft,
      draftRev: currentDraftRev,
      draftChanged,
      aiDesigned: grounding.isThematicCreate,
      chips,
      unresolved: activeUnresolved,
      resolvedUnresolved,
      definedEffectsByTerm,
      conflicts,
      droppedClauses,
      compilerOps,
      warnings: compilerWarnings,
      errors: []
    };
  }

  // ---------------------------------------------------------------------------
  // 7. Neutral Mannequin Simulation & 3-Signal Repair Matrix
  // ---------------------------------------------------------------------------
  const NEUTRAL_MANNEQUINS = Object.freeze({
    wielder: {
      id: 'mannequin-wielder',
      name: 'Neutral Wielder',
      race: 'Human',
      size: 'Medium',
      classes: 'Fighter 10',
      level: 10,
      abilities: { str: 18, dex: 14, con: 14, int: 10, wis: 10, cha: 10 },
      bodySlots: {},
      inventory: [],
      buffs: [],
      feats: []
    },
    acBearer: {
      id: 'mannequin-ac-bearer',
      name: 'Neutral AC Bearer',
      race: 'Human',
      size: 'Medium',
      classes: 'Fighter 5',
      level: 5,
      abilities: { str: 10, dex: 14, con: 12, int: 10, wis: 10, cha: 10 },
      bodySlots: {},
      inventory: [],
      buffs: [],
      feats: []
    },
    caster: {
      id: 'mannequin-caster',
      name: 'Neutral Caster',
      race: 'Human',
      size: 'Medium',
      classes: 'Wizard 10',
      level: 10,
      abilities: { str: 10, dex: 12, con: 12, int: 18, wis: 10, cha: 10 },
      bodySlots: {},
      inventory: [],
      buffs: [],
      feats: []
    },
    creature: {
      id: 'mannequin-creature',
      name: 'Neutral Creature',
      ruleset: 'dnd35',
      race: 'Human',
      size: 'Medium',
      classes: 'Fighter 6',
      level: 6,
      abilities: { str: 16, dex: 12, con: 16, int: 8, wis: 10, cha: 8 },
      bodySlots: {},
      inventory: [],
      buffs: [],
      feats: []
    },
    pf1: {
      wielder: {
        id: 'mannequin-pf1-wielder',
        name: 'Neutral PF1e Wielder',
        ruleset: 'pf1',
        race: 'Human',
        size: 'Medium',
        classes: 'Fighter 10',
        level: 10,
        abilities: { str: 18, dex: 14, con: 14, int: 10, wis: 10, cha: 10 },
        bodySlots: {},
        inventory: [],
        buffs: [],
        feats: []
      },
      acBearer: {
        id: 'mannequin-pf1-ac-bearer',
        name: 'Neutral PF1e AC Bearer',
        ruleset: 'pf1',
        race: 'Human',
        size: 'Medium',
        classes: 'Fighter 5',
        level: 5,
        abilities: { str: 10, dex: 14, con: 12, int: 10, wis: 10, cha: 10 },
        bodySlots: {},
        inventory: [],
        buffs: [],
        feats: []
      },
      caster: {
        id: 'mannequin-pf1-caster',
        name: 'Neutral PF1e Caster',
        ruleset: 'pf1',
        race: 'Human',
        size: 'Medium',
        classes: 'Wizard 10',
        level: 10,
        abilities: { str: 10, dex: 12, con: 12, int: 18, wis: 10, cha: 10 },
        bodySlots: {},
        inventory: [],
        buffs: [],
        feats: []
      },
      creature: {
        id: 'mannequin-pf1-creature',
        name: 'Neutral PF1e Creature',
        ruleset: 'pf1',
        race: 'Human',
        size: 'Medium',
        classes: 'Fighter 6',
        level: 6,
        abilities: { str: 16, dex: 12, con: 16, int: 8, wis: 10, cha: 8 },
        bodySlots: {},
        inventory: [],
        buffs: [],
        feats: []
      }
    }
  });

  function buildCrafterIrSystemPrompt(ctx) {
    const c = ctx || {};
    const rsCtx = _resolveRulesetContext(c);
    if (!rsCtx.ok) {
      const err = new Error(rsCtx.error);
      err.code = rsCtx.code;
      err.rulesetId = rsCtx.rulesetId;
      throw err;
    }
    const draft = c.draft || {};
    const bp = String(c.blueprint || draft.blueprint || 'weapon');
    const draftRev = c.draftRev || computeDraftRev(draft);
    const refs = Array.isArray(c.blockRefs) ? c.blockRefs : (indexDraftBlocks(draft).entries || []);
    const refSummary = refs.slice(0, 14).map((r) => {
      const t = r.type || (r.block && r.block.type) || r.kind || 'blk';
      const n = r.name || (r.block && (r.block.name || r.block.mode || r.block.dmgType)) || '';
      return `${r.ref}:${t}${n ? '(' + String(n).slice(0, 22) + ')' : ''}`;
    }).join(', ');
    const rawCands = Array.isArray(c.catalogCandidates)
      ? c.catalogCandidates
      : (c.catalogCandidates && Array.isArray(c.catalogCandidates.candidates) ? c.catalogCandidates.candidates : []);
    const candSummary = rawCands.slice(0, 12).map((it) => `${it.id}:${it.name}`).join(', ');
    const charLine = c.activeCharacterSummary && c.activeCharacterSummary.name
      ? `ACTIVE CHAR (info only): ${c.activeCharacterSummary.name} ${c.activeCharacterSummary.classes || ''}${c.activeCharacterSummary.ac !== '' && c.activeCharacterSummary.ac !== undefined ? ' | AC ' + c.activeCharacterSummary.ac : ''}${c.activeCharacterSummary.hp ? ' | HP ' + c.activeCharacterSummary.hp : ''}${c.activeCharacterSummary.bab !== '' && c.activeCharacterSummary.bab !== undefined ? ' | BAB ' + c.activeCharacterSummary.bab : ''}`.trim()
      : '';
    const isItemBp = ['weapon', 'armor', 'wondrous', 'item_mod'].includes(bp.toLowerCase());
    const draftMini = {
      name: String(draft.name || '').slice(0, 60),
      blueprint: bp
    };
    if (isItemBp) {
      if (draft.baseItemId) draftMini.baseItemId = draft.baseItemId;
      if (draft.material) draftMini.material = draft.material;
      if (draft.enhancementBonus !== undefined) draftMini.enhancementBonus = draft.enhancementBonus;
      if (Array.isArray(draft.enhancements)) draftMini.enhancements = draft.enhancements.slice(0, 8);
      if (draft.weapon && draft.weapon.damageDice) draftMini.damageDice = draft.weapon.damageDice;
    } else if (bp === 'race' && draft.race) {
      draftMini.size = draft.race.size;
      draftMini.speed = draft.race.speed;
      draftMini.creatureType = draft.race.creatureType;
      draftMini.favoredClass = draft.race.favoredClass;
    } else if (bp === 'deity' && draft.grants) {
      draftMini.alignment = draft.grants.alignment || draft.alignment;
      draftMini.favoredWeapon = draft.grants.favoredWeapon || draft.favoredWeapon;
      if (Array.isArray(draft.domains)) draftMini.domains = draft.domains.slice(0, 6);
    } else if (bp === 'domain' && draft.grants) {
      if (draft.grants.grantedPower && draft.grants.grantedPower.name) draftMini.grantedPowerName = draft.grants.grantedPower.name;
      if (Array.isArray(draft.grants.spellLadder)) draftMini.spellLadderCount = draft.grants.spellLadder.length;
    } else if (bp === 'spell') {
      if (draft.spell && draft.spell.school) draftMini.school = draft.spell.school;
      if (draft.spell && Array.isArray(draft.spell.classLevels) && draft.spell.classLevels.length) draftMini.classLevels = draft.spell.classLevels.slice(0, 4);
      if (draft.delivery && draft.delivery.range) draftMini.range = draft.delivery.range;
      if (draft.lifecycle && draft.lifecycle.duration) draftMini.duration = draft.lifecycle.duration;
    }

    const metaFields = deriveSetMetaFields(bp).join(',');
    const BP_HINTS = {
      race: 'RACE: set_meta(size,creatureType,speed,favoredClass,levelAdjustment,languages); racial bonuses -> add_stat, senses/resist -> add_defense.',
      deity: 'DEITY: set_meta(alignment[LG..CE],favoredWeapon,portfolio,symbol,rank,domains:"Sun, Good, ...").',
      domain: 'DOMAIN: set_meta(grantedPowerName,grantedPowerText,spellLadder:"1: Spell, 2: Spell, ..., 9: Spell"); power mechanics -> add_stat/add_defense/add_subpower.',
      spell: 'SPELL: set_meta(school,classLevels:"Sor/Wiz 3, Clr 4",components:"V, S",action,range,target,area,save:"Reflex half",spellResistance,duration); CL scaling -> add_damage(dice:"1d6",scaling:"perCL",per:1,max:10).'
    };
    const closedOpsLine = isItemBp
      ? `CLOSED OPS: set_meta(${metaFields}), set_chassis(baseItem,material,enhancementBonus,catalogEnhancements,damageDieOverride,damageDieSteps,critRange,critMult,dmgType,handedness), add_property(name,tier), add_damage(amount,dice,type,kind,critMultiply,onCritOnly,scope,condition,power,gainedAt,when,scaling,per,max,base,start), add_stat(target,value,formula,bonusType,condition,recipient,power,gainedAt,when,scaling,per,max,base,start), add_defense(mode,what,value,defenseOp,power,gainedAt,when), dice_step(steps,explicitResult,scope), add_subpower(name,action,usageMode,uses,recharge,area,save,dcFormula,text,gainedAt), add_mode(name,label,scope,effects), remove_block(blockRef), replace_block(blockRef,replacement), raw_v3(effect,power,gainedAt).`
      : `CLOSED OPS: set_meta(${metaFields}), add_damage(amount,dice,type,kind,critMultiply,onCritOnly,scope,condition,power,gainedAt,when,scaling,per,max,base,start), add_stat(target,value,formula,bonusType,condition,recipient,power,gainedAt,when,scaling,per,max,base,start), add_defense(mode,what,value,defenseOp,power,gainedAt,when), add_subpower(name,action,usageMode,uses,recharge,area,save,dcFormula,text,gainedAt), add_mode(name,label,scope,effects), remove_block(blockRef), replace_block(blockRef,replacement), raw_v3(effect,power,gainedAt).`;
    const groundingLines = isItemBp
      ? [
          '- Every op MUST include "src": exact short quote from the user prompt.',
          '- Put unknown keywords (e.g. "Sharpened") into unresolved[] with { term, note, suggestions } instead of inventing ops.',
          '- Put RAW-vs-literal mismatches (e.g. "Major 2: 1d8->3d8") into conflicts[] with rawValue/literalValue; emit dice_step with steps+explicitResult.',
          '- Weapon enhancementBonus (+1..+10) belongs in set_chassis, never duplicated as Enhancement add_stat.',
          '- Flat numeric damage ("+12 Acid") uses add_damage amount:12; use critMultiply:true for physical bonuses.',
          '- Use add_mode only when the user explicitly requests a toggleable combat mode.'
        ]
      : [
          '- Every op MUST include "src": exact short quote from the user prompt (quote theme/name for inferred create set_meta chassis fields).',
          BP_HINTS[bp] || '- Keep mechanical bonuses grounded in add_stat/add_defense/add_damage/add_subpower.',
          '- Omit "max" on perCL scaling when no maximum cap is stated.',
          '- Use add_mode only when the user explicitly requests a toggleable combat mode.'
        ];
    const parts = [
      `You are the Joyful-Fermi Rule Crafter IR compiler (${rsCtx.edition} RAW).`,
      'Return ONLY a valid JSON object matching { reply, expectedDraftRev, ops[], unresolved[], conflicts[] }.',
      closedOpsLine,
      'GROUNDING RULES:',
      ...groundingLines,
      `DRAFT REV: ${draftRev}`,
      `DRAFT: ${JSON.stringify(draftMini)}`,
      refSummary ? `BLOCK REFS: ${refSummary}` : 'BLOCK REFS: (empty)',
      candSummary ? `CATALOG CANDIDATES: ${candSummary}` : '',
      charLine
    ].filter(Boolean);
    const out = parts.join('\n');
    return out.length > 3400 ? out.slice(0, 3400) : out;
  }

  function simulateWithMannequin(entry, mannequins, activeChar, ctx) {
    const RE = root.RuleEngine || null;
    const rsCtx = _resolveRulesetContext(Object.assign({}, ctx || {}, {
      rulesetId: (ctx && ctx.rulesetId) || (entry && entry.ruleset) || (activeChar && activeChar.ruleset) || 'dnd35'
    }));
    if (!rsCtx.ok) return { ok: false, code: rsCtx.code, rulesetId: rsCtx.rulesetId, error: rsCtx.error, summary: '' };
    const rsId = rsCtx.rulesetId;
    const bp = String((entry && entry.blueprint) || 'feat').toLowerCase();
    const out = { ok: true, rulesetId: rsId, mannequinType: 'generic', summary: '', expectedMismatch: false, activeCharDelta: null };
    if (!entry || !RE) return out;

    const mSet = mannequins || (rsId === 'pf1' && NEUTRAL_MANNEQUINS.pf1 ? NEUTRAL_MANNEQUINS.pf1 : NEUTRAL_MANNEQUINS);
    if (bp === 'weapon' && mSet.wielder && typeof RE.evaluateWeaponAttack === 'function') {
      out.mannequinType = 'wielder';
      const cloneM = _clone(mSet.wielder);
      cloneM.ruleset = rsId;
      cloneM.bodySlots = Object.assign({}, cloneM.bodySlots || {}, { mainHand: entry });
      if (typeof RE.recalculateCharacter === 'function') RE.recalculateCharacter(cloneM, []);
      const atk = RE.evaluateWeaponAttack(cloneM, entry);
      const primary = (atk.damageParts && atk.damageParts[0]) || { dice: entry.weapon?.damageDice || '1d8', bonus: 0 };
      const extras = (atk.extraDamageParts || []).map((p) => `+${p.dice || p.bonus} ${p.type}${p.multiplyOnCrit ? ' (×Crit)' : ''}`);
      out.weaponEval = atk;
      out.acTotal = cloneM.acBreakdown ? cloneM.acBreakdown.total : null;
      out.summary = `${primary.dice}${primary.bonus >= 0 ? '+' : ''}${primary.bonus} ${primary.type || ''}${extras.length ? ' ' + extras.join(' ') : ''} | ${atk.critMin || 20}–20/×${atk.critMult || 2}${out.acTotal != null ? ' | AC ' + out.acTotal : ''}`.trim();
    } else if ((bp === 'armor' || bp === 'wondrous' || bp === 'buff') && mSet.acBearer && typeof RE.deriveSheet === 'function') {
      out.mannequinType = 'acBearer';
      const baseM = _clone(mSet.acBearer);
      baseM.ruleset = rsId;
      const baseRes = RE.deriveSheet(baseM);
      const testM = _clone(mSet.acBearer);
      testM.ruleset = rsId;
      if (bp === 'buff') testM.buffs = (testM.buffs || []).concat([Object.assign({ active: true }, entry)]);
      else testM.bodySlots = Object.assign({}, testM.bodySlots || {}, { [bp === 'armor' ? 'armor' : 'ring1']: entry });
      const nextRes = RE.deriveSheet(testM);
      const dAc = ((nextRes.ac && nextRes.ac.total) || 0) - ((baseRes.ac && baseRes.ac.total) || 0);
      out.deltaAc = dAc;
      out.summary = `AC ${dAc >= 0 ? '+' : ''}${dAc} (${(nextRes.ac && nextRes.ac.total) || 0})`;
    } else if (bp === 'race' && mSet.creature && typeof RE.deriveSheet === 'function') {
      out.mannequinType = 'creature';
      const baseM = _clone(mSet.creature);
      baseM.ruleset = rsId;
      baseM.race = 'Baseline';
      baseM.customEntries = {};
      const testM = _clone(baseM);
      const raceKey = entry.name || entry.id || 'Custom Race';
      testM.race = raceKey;
      testM.customEntries = {};
      if (entry.id) testM.customEntries[entry.id] = entry;
      testM.customEntries[raceKey] = entry;
      const baseRes = RE.deriveSheet(baseM);
      const nextRes = RE.deriveSheet(testM);
      const dAc = ((nextRes.ac && nextRes.ac.total) || 0) - ((baseRes.ac && baseRes.ac.total) || 0);
      const abDiffs = [];
      ['str', 'dex', 'con', 'int', 'wis', 'cha'].forEach((ab) => {
        const bRaw = baseRes.abilities && baseRes.abilities[ab];
        const nRaw = nextRes.abilities && nextRes.abilities[ab];
        const bVal = (typeof bRaw === 'number' ? bRaw : (bRaw && (bRaw.total ?? bRaw.score))) ?? baseM.abilities[ab] ?? 10;
        const nVal = (typeof nRaw === 'number' ? nRaw : (nRaw && (nRaw.total ?? nRaw.score))) ?? testM.abilities[ab] ?? 10;
        if (nVal !== bVal) abDiffs.push(`${ab.toUpperCase()} ${nVal - bVal >= 0 ? '+' : ''}${nVal - bVal}`);
      });
      out.deltaAc = dAc;
      const rInfo = entry.race || {};
      const bits = [rInfo.size || entry.size || 'Medium', `${rInfo.speed || entry.baseSpeed || 30} ft.`];
      if (Number(rInfo.levelAdjustment || entry.levelAdjustment || 0) > 0) bits.push(`LA +${Number(rInfo.levelAdjustment || entry.levelAdjustment)}`);
      if (abDiffs.length) bits.push(abDiffs.join(', '));
      if (dAc !== 0) bits.push(`AC ${dAc >= 0 ? '+' : ''}${dAc}`);
      out.summary = bits.join(' | ');
    } else if (bp === 'spell') {
      out.mannequinType = 'caster';
      const bits = [];
      const cls0 = entry.spell && Array.isArray(entry.spell.classLevels) && entry.spell.classLevels[0];
      if (cls0) bits.push(`${cls0.class} ${cls0.level}`);
      if (typeof RE.resolveSpellDynamicScaling === 'function') {
        try {
          const sc = RE.resolveSpellDynamicScaling(entry, 10);
          if (sc && sc.scaled && sc.diceFormula) bits.push(`${sc.diceFormula} @ CL 10`);
        } catch (_err) {
          // non-fatal scaling preview
        }
      }
      const hasSelfEffects = Array.isArray(entry.effects) && entry.effects.some((ef) => ef && (!ef.recipient || ef.recipient === 'self'));
      if (hasSelfEffects && mSet.caster && typeof RE.deriveSheet === 'function') {
        try {
          const baseM = _clone(mSet.caster);
          baseM.ruleset = rsId;
          const testM = _clone(baseM);
          testM.buffs = (testM.buffs || []).concat([Object.assign({ active: true, cl: 10, casterLevel: 10 }, entry)]);
          const baseRes = RE.deriveSheet(baseM);
          const nextRes = RE.deriveSheet(testM);
          const dAc = ((nextRes.ac && nextRes.ac.total) || 0) - ((baseRes.ac && baseRes.ac.total) || 0);
          if (dAc !== 0) {
            out.deltaAc = dAc;
            bits.push(`AC ${dAc >= 0 ? '+' : ''}${dAc}`);
          }
        } catch (_err) {
          // keep summary resilient
        }
      }
      const sv = entry.delivery && entry.delivery.save;
      if (sv && typeof sv === 'object' && sv.type && sv.type !== 'None') {
        bits.push(`${sv.type} ${(sv.effect || '').toLowerCase()}`.trim());
      }
      out.summary = bits.length ? bits.join(' | ') : `${entry.name || 'Spell'} (${(entry.effects || []).length} effect(s))`;
    } else if (bp === 'domain') {
      out.mannequinType = 'creature';
      const gp = entry.grants && entry.grants.grantedPower;
      const ladderCount = entry.grants && Array.isArray(entry.grants.spellLadder) ? entry.grants.spellLadder.length : 0;
      out.summary = `${(gp && gp.name) || entry.name || 'Domain'} | ${ladderCount}/9 spells | ${(entry.effects || []).length} effect(s)`;
    } else if (bp === 'deity') {
      out.mannequinType = 'creature';
      const g = entry.grants || {};
      const doms = Array.isArray(entry.domains) ? entry.domains : (Array.isArray(g.domains) ? g.domains.map((d) => d && d.name).filter(Boolean) : []);
      out.summary = `${g.alignment || entry.alignment || 'N'} | ${g.favoredWeapon || entry.favoredWeapon || 'Unarmed'} | ${doms.length} domain(s)`;
    } else {
      out.mannequinType = 'creature';
      out.summary = `${entry.name || 'Entry'} (${(entry.effects || []).length} effect(s))`;
    }

    // Informational active-character stacking delta ONLY (never triggers repair!)
    if (activeChar && typeof RE.deriveSheet === 'function') {
      try {
        const before = RE.deriveSheet(_clone(activeChar));
        const afterChar = _clone(activeChar);
        if (bp === 'weapon') afterChar.bodySlots = Object.assign({}, afterChar.bodySlots || {}, { mainHand: entry });
        else if (bp === 'buff') afterChar.buffs = (afterChar.buffs || []).concat([Object.assign({ active: true }, entry)]);
        const after = RE.deriveSheet(afterChar);
        out.activeCharDelta = {
          informationalOnly: true,
          acDelta: ((after.ac && after.ac.total) || 0) - ((before.ac && before.ac.total) || 0)
        };
      } catch (err) {
        out.activeCharDelta = { informationalOnly: true, error: err.message };
      }
    }
    return out;
  }

  function evaluateRepairNeed(signals) {
    const s = signals || {};
    const repairsUsed = Math.max(0, Number(s.repairsUsed) || 0);
    if (repairsUsed >= 1) {
      return { shouldRepair: false, reason: 'repair_budget_exhausted', compilerBug: false };
    }
    if (s.validationErrors && s.validationErrors.length > 0) {
      return { shouldRepair: true, reason: 'validation_error', compilerBug: false };
    }
    if (s.droppedClauses && s.droppedClauses.length > 0) {
      return { shouldRepair: true, reason: 'clause_drop', compilerBug: false };
    }
    if (s.mannequinMismatch) {
      if (s.hasRawV3) {
        return { shouldRepair: true, reason: 'raw_v3_mannequin_mismatch', compilerBug: false };
      }
      // Compiler-op mannequin mismatch is a deterministic compiler bug — 0 LLM calls!
      return { shouldRepair: false, reason: 'compiler_bug_no_llm', compilerBug: true };
    }
    return { shouldRepair: false, reason: 'clean', compilerBug: false };
  }

  // ---------------------------------------------------------------------------
  // 8. Declarative 0-Token Fast-Path Grammar -> Crafter IR
  // ---------------------------------------------------------------------------
  const FAST_PATH_TARGET_MAP = {
    'ac': 'ac.total', 'armor class': 'ac.total',
    'natural armor': 'ac.natural', 'natural ac': 'ac.natural',
    'deflection ac': 'ac.deflection', 'dodge ac': 'ac.dodge',
    'circumstance ac': 'ac.total',
    'skills': 'skill.all', 'all skills': 'skill.all',
    'attack': 'atk.all', 'atk': 'atk.all', 'to hit': 'atk.all',
    'melee': 'atk.melee', 'melee attack': 'atk.melee',
    'ranged': 'atk.ranged', 'ranged attack': 'atk.ranged',
    'damage': 'dmg.all', 'dmg': 'dmg.all',
    'fort': 'save.fort', 'fortitude': 'save.fort', 'fort save': 'save.fort',
    'ref': 'save.ref', 'reflex': 'save.ref', 'ref save': 'save.ref',
    'will': 'save.will', 'will save': 'save.will',
    'saves': 'save.all', 'all saves': 'save.all',
    'init': 'initiative', 'initiative': 'initiative',
    'hp': 'hp.max', 'max hp': 'hp.max',
    'speed': 'speed.land', 'land speed': 'speed.land',
    'grapple': 'grapple', 'cl': 'casterLevel', 'caster level': 'casterLevel',
    'str': 'str', 'strength': 'str', 'dex': 'dex', 'dexterity': 'dex',
    'con': 'con', 'constitution': 'con', 'int': 'int', 'intelligence': 'int',
    'wis': 'wis', 'wisdom': 'wis', 'cha': 'cha', 'charisma': 'cha'
  };

  const FAST_PATH_GRAMMAR = [
    {
      id: 'flat_damage',
      regex: /^(?:add\s+)?([+-]?\d+)\s+(?:flat\s+)?(fire|cold|acid|electricity|sonic|force|positive|negative|slashing|piercing|bludgeoning|untyped|precision|holy|unholy|weapon)(?:\s+(?:damage|dmg))?(?:\s+(on\s+crit\s+only|x?crit|multiply))?$/i,
      buildOps: (m, raw) => {
        const val = parseInt(m[1], 10);
        if (!val || val <= 0) return null;
        const tRaw = m[2].toLowerCase();
        const mod = (m[3] || '').toLowerCase();
        const op = { op: 'add_damage', src: raw, amount: val, type: tRaw === 'weapon' ? 'Untyped' : _capWord(tRaw) };
        if (mod.includes('only')) op.onCritOnly = true;
        else if (tRaw === 'weapon' || mod) op.critMultiply = true;
        return [op];
      }
    },
    {
      id: 'dice_damage',
      regex: /^(?:add\s+)?\+?(\d+d\d+(?:\s*[+-]\s*\d+)?)\s*(fire|cold|acid|electricity|sonic|force|positive|negative|slashing|piercing|bludgeoning|untyped|precision|holy|unholy)?\s*(?:damage|dmg)?(?:\s+(on\s+crit\s+only|x?crit|multiply))?$/i,
      buildOps: (m, raw) => {
        const dice = m[1].replace(/\s+/g, '');
        const dmgType = _capWord(m[2] || 'untyped');
        const mod = (m[3] || '').toLowerCase();
        const op = { op: 'add_damage', src: raw, dice, type: dmgType };
        if (mod.includes('only')) op.onCritOnly = true;
        else if (mod) op.critMultiply = true;
        return [op];
      }
    },
    {
      id: 'dice_healing',
      regex: /^(?:add\s+)?(\d+d\d+(?:\s*[+-]\s*\d+)?)\s+heal(?:ing)?$/i,
      buildOps: (m, raw) => [{ op: 'add_damage', src: raw, kind: 'Healing', dice: m[1].replace(/\s+/g, ''), type: 'Positive' }]
    },
    {
      id: 'crit_profile',
      regex: /^(?:set\s+)?(?:[x×](\d+)\s+crit(?:\s+(\d+)(?:\s*[-–]\s*20)?)?|(\d+)(?:\s*[-–]\s*20)?\s*\/\s*[x×](\d+))$/i,
      buildOps: (m, raw) => {
        const mult = parseInt(m[1] || m[4], 10);
        const range = m[2] || m[3];
        const op = { op: 'set_chassis', src: raw, critMult: mult };
        if (range) op.critRange = parseInt(range, 10);
        return [op];
      }
    },
    {
      id: 'defense_fortification',
      regex: /^(?:add\s+)?(?:(light|moderate|heavy)\s+)?fortification(?:\s+(\d+)%?)?$/i,
      buildOps: (m, raw) => {
        const tier = (m[1] || '').toLowerCase();
        const val = m[2] ? parseInt(m[2], 10) : (tier === 'heavy' ? 100 : (tier === 'moderate' ? 75 : 25));
        return [{ op: 'add_defense', src: raw, mode: 'Fortification %', value: val }];
      }
    },
    {
      id: 'stat_bonus',
      regex: /^(?:add\s+)?([+-]?\d+)\s+(?:(enhancement|deflection|dodge|natural|armor|shield|morale|luck|sacred|profane|insight|competence|resistance|circumstance|alchemical|size|racial|untyped)\s+)?(?:(bonus|penalty|mod|modifier)\s+(?:to\s+)?)?(ac|armor class|natural armor|natural ac|deflection ac|dodge ac|circumstance ac|skills|all skills|attack|atk|to hit|melee|melee attack|ranged|ranged attack|damage|dmg|fort|fortitude|fort save|ref|reflex|ref save|will|will save|saves|all saves|init|initiative|hp|max hp|speed|land speed|grapple|cl|caster level|str|strength|dex|dexterity|con|constitution|int|intelligence|wis|wisdom|cha|charisma)(?:\s+(bonus|penalty|mod|modifier))?$/i,
      buildOps: (m, raw) => {
        let val = parseInt(m[1], 10);
        const modWord = String(m[3] || m[5] || '').toLowerCase();
        if (modWord === 'penalty' && val > 0) val = -val;
        const tgtRaw = m[4].toLowerCase().trim();
        const target = FAST_PATH_TARGET_MAP[tgtRaw];
        if (!target) return null;
        let btype = m[2] ? _capWord(m[2].toLowerCase()) : (modWord === 'penalty' ? 'Penalty' : 'Untyped');
        if (!m[2] && modWord !== 'penalty') {
          if (tgtRaw.includes('deflection')) btype = 'Deflection';
          else if (tgtRaw.includes('natural')) btype = 'Natural Armor';
          else if (tgtRaw.includes('dodge')) btype = 'Dodge';
          else if (tgtRaw.includes('circumstance')) btype = 'Circumstance';
        }
        return [{ op: 'add_stat', src: raw, target, value: val, bonusType: btype }];
      }
    },
    {
      id: 'defense_dr',
      regex: /^(?:add\s+)?dr\s+(\d+)\s*\/\s*(-|[a-z][a-z\s-]*)$/i,
      buildOps: (m, raw) => [{ op: 'add_defense', src: raw, mode: 'DR', value: parseInt(m[1], 10), what: m[2].trim() === '-' ? '-' : _capWord(m[2].trim()) }]
    },
    {
      id: 'defense_sr',
      regex: /^(?:add\s+)?sr\s+(\d+)$/i,
      buildOps: (m, raw) => [{ op: 'add_defense', src: raw, mode: 'Spell Resistance', value: parseInt(m[1], 10) }]
    },
    {
      id: 'defense_resist',
      regex: /^(?:add\s+)?(?:(fire|cold|acid|electricity|sonic)\s+resist(?:ance)?\s+(\d+)|resist(?:ance)?\s+(?:to\s+)?(fire|cold|acid|electricity|sonic)\s+(\d+))$/i,
      buildOps: (m, raw) => [{ op: 'add_defense', src: raw, mode: 'Energy Resistance', what: _capWord((m[1] || m[3]).toLowerCase()), value: parseInt(m[2] || m[4], 10) }]
    },
    {
      id: 'defense_immunity',
      regex: /^(?:add\s+)?immun(?:e|ity)\s+(?:to\s+)?([a-z\s-]+)$/i,
      buildOps: (m, raw) => [{ op: 'add_defense', src: raw, mode: 'Immunity', what: _capWord(m[1].trim()) }]
    },
    {
      id: 'defense_concealment',
      regex: /^(?:add\s+)?concealment\s+(\d+)%?$/i,
      buildOps: (m, raw) => [{ op: 'add_defense', src: raw, mode: 'Concealment %', value: parseInt(m[1], 10) }]
    },
    {
      id: 'property_named',
      regex: /^(?:add\s+)?(keen|collision|flaming|frost|shock|corrosive)$/i,
      buildOps: (m, raw) => [{ op: 'add_property', src: raw, name: _capWord(m[1].toLowerCase()) }]
    }
  ];

  function parseFastPathToIR(rawInput, ctx) {
    const raw = String(rawInput || '').trim();
    if (!raw) return null;
    const rsCtx = _resolveRulesetContext(ctx);
    if (!rsCtx.ok) return { ok: false, code: rsCtx.code, rulesetId: rsCtx.rulesetId, error: rsCtx.error, ops: [], unresolved: [], conflicts: [] };
    const vocab = _getVocabForRuleset(rsCtx.rulesetId);
    for (let i = 0; i < FAST_PATH_GRAMMAR.length; i++) {
      const rule = FAST_PATH_GRAMMAR[i];
      if (rule.id === 'stat_bonus') {
        const m = raw.match(vocab.statBonusRe);
        if (m) {
          let val = parseInt(m[1], 10);
          const modWord = String(m[3] || m[5] || '').toLowerCase();
          if (modWord === 'penalty' && val > 0) val = -val;
          const tgtRaw = m[4].toLowerCase().trim();
          const target = vocab.fpMap[tgtRaw];
          if (target) {
            let btype = m[2] ? _capWord(m[2].toLowerCase()) : (modWord === 'penalty' ? 'Penalty' : 'Untyped');
            if (!m[2] && modWord !== 'penalty') {
              if (tgtRaw.includes('deflection')) btype = 'Deflection';
              else if (tgtRaw.includes('natural')) btype = 'Natural Armor';
              else if (tgtRaw.includes('dodge')) btype = 'Dodge';
              else if (tgtRaw.includes('circumstance')) btype = 'Circumstance';
            }
            return { fastPathId: rule.id, rulesetId: rsCtx.rulesetId, ops: [{ op: 'add_stat', src: raw, target, value: val, bonusType: btype }], unresolved: [], conflicts: [] };
          }
        }
        continue;
      }
      const m = raw.match(rule.regex);
      if (m) {
        const ops = rule.buildOps(m, raw);
        if (Array.isArray(ops) && ops.length > 0) {
          return { fastPathId: rule.id, rulesetId: rsCtx.rulesetId, ops, unresolved: [], conflicts: [] };
        }
      }
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // 9. LiveSceneSnapshot (0-Token, Screenshot-Free, Character Always Present)
  // ---------------------------------------------------------------------------
  function buildLiveSceneSnapshot(env) {
    const e = env || {};
    const surface = e.surface || 'sheet';
    const rsId = String(e.rulesetId || (e.character && e.character.ruleset) || (e.crafterDraft && e.crafterDraft.ruleset) || 'dnd35').toLowerCase();
    const snap = {
      surface,
      rulesetId: rsId,
      activeTab: e.activeTab || null,
      activeLens: e.activeLens || null,
      openOverlays: Array.isArray(e.openOverlays) ? e.openOverlays.slice(0, 8) : [],
      focusedEntity: e.focusedEntity ? _clone(e.focusedEntity) : null,
      character: null,
      crafterDraft: null,
      chronicle: null
    };

    // Character context is ALWAYS present even when surface === 'crafter'
    if (e.character && typeof e.character === 'object') {
      const ch = e.character;
      const derived = e.derived || (root.RuleEngine && typeof root.RuleEngine.deriveSheet === 'function' ? root.RuleEngine.deriveSheet(ch) : null);
      snap.character = {
        id: ch.id || '',
        name: ch.name || 'Unnamed',
        race: ch.race || '',
        classes: ch.classes || '',
        hp: ch.hp ? `${ch.hp.current ?? 0}/${ch.hp.max ?? 0}` : '',
        ac: (derived && derived.ac && derived.ac.total !== undefined) ? derived.ac.total : (ch.ac || ''),
        bab: (derived && derived.bab !== undefined) ? derived.bab : (ch.bab || 0),
        activeBuffs: Array.isArray(ch.buffs) ? ch.buffs.filter((b) => b && b.active).map((b) => b.name).slice(0, 12) : [],
        activeCompanionId: ch.activeCompanionId || null,
        wildShapeActive: Boolean(ch.activeForm && ch.activeForm.active)
      };
    }

    if (e.crafterDraft && typeof e.crafterDraft === 'object') {
      const idx = indexDraftBlocks(e.crafterDraft);
      snap.crafterDraft = {
        id: e.crafterDraft.id || '',
        name: e.crafterDraft.name || '',
        blueprint: e.crafterDraft.blueprint || '',
        draftRev: computeDraftRev(e.crafterDraft),
        baseItemId: e.crafterDraft.baseItemId || '',
        material: e.crafterDraft.material || '',
        enhancementBonus: Number(e.crafterDraft.enhancementBonus || 0),
        weaponDice: (e.crafterDraft.weapon && e.crafterDraft.weapon.damageDice) || '',
        blockRefs: idx.entries.map((r) => ({ ref: r.ref, id: r.stableId, kind: r.kind }))
      };
    }

    if (e.chronicle && typeof e.chronicle === 'object') {
      snap.chronicle = {
        scopeKey: e.chronicle.scopeKey || '',
        sessionNo: Number(e.chronicle.sessionNo) || 1,
        focusedEntityId: e.chronicle.focusedEntityId || null,
        inboxCount: Number(e.chronicle.inboxCount) || 0
      };
    }
    return snap;
  }

  // ---------------------------------------------------------------------------
  // 10. Chronicler 2.0 Core (Immutable Sources, Ev Gate, Graph, Timeline, LWW)
  // ---------------------------------------------------------------------------
  const CHRONICLE_ENTITY_TYPES = ['pc', 'npc', 'place', 'faction', 'quest', 'item', 'creature'];
  const CHRONICLE_RELATIONS = [
    'located_in', 'gave_quest', 'assigned_to', 'allied_with', 'hostile_to',
    'member_of', 'controls', 'holds_item', 'seeks', 'found_at',
    'witnessed', 'betrayed', 'protects', 'related_to', 'mentions'
  ];
  const CHRONICLE_CERT = ['fact', 'rumor', 'speculation'];
  const CHRONICLE_STATES = ['active', 'past', 'refuted'];

  function createEmptyChronicle(scopeKey) {
    return {
      version: 1,
      scopeKey: scopeKey || 'char:default',
      sessionNo: 1,
      digestCursor: 0,
      entities: {},
      edges: {},
      events: {},
      arcs: {},
      mergeTombstones: {},
      inbox: []
    };
  }

  function extractLocalNoteHints(noteText, graph) {
    const raw = String(noteText || '');
    const tags = Array.from(new Set((raw.match(/#[a-zA-Z0-9_-]+/g) || []).map((t) => t.toLowerCase())));
    const mentions = Array.from(new Set((raw.match(/@[a-zA-Z0-9_'-]+/g) || []).map((m) => m.slice(1))));
    const checkboxes = [];
    raw.split(/\r?\n/).forEach((line) => {
      const cb = line.match(/^\s*-\s*\[([ xX])\]\s+(.+)$/);
      if (cb) checkboxes.push({ done: cb[1].toLowerCase() === 'x', text: cb[2].trim() });
    });

    const aliasCandidates = [];
    if (graph && _isPlainObj(graph.entities)) {
      const words = Array.from(new Set(raw.match(/[A-Za-zÀ-ÖØ-öø-ÿğĞıİöÖşŞüÜ'-]{3,}/g) || []));
      Object.values(graph.entities).forEach((ent) => {
        if (!ent || ent.del) return;
        const names = [ent.name].concat(Array.isArray(ent.aliases) ? ent.aliases : []).filter(Boolean);
        for (let w = 0; w < words.length; w++) {
          for (let n = 0; n < names.length; n++) {
            if (_levenshtein(words[w], names[n]) <= 2) {
              aliasCandidates.push({ term: words[w], entityId: ent.id, name: ent.name, dist: _levenshtein(words[w], names[n]) });
              break;
            }
          }
        }
      });
    }
    return { tags, mentions, checkboxes, aliasCandidates };
  }

  function buildLexiconPrefix(graph, maxBytes) {
    const cap = Number(maxBytes) > 0 ? Math.floor(Number(maxBytes)) : 2048;
    if (!graph || !_isPlainObj(graph.entities)) return '';
    const ents = Object.values(graph.entities)
      .filter((e) => e && !e.del && e.name)
      .sort((a, b) => String(a.id || '').localeCompare(String(b.id || '')));
    let out = 'CAMPAIGN LEXICON (exact spellings):';
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      const token = ` ${e.name}${Array.isArray(e.aliases) && e.aliases.length ? ` (${e.aliases.slice(0, 2).join('/')})` : ''};`;
      if (_byteLength(out + token) > cap) break;
      out += token;
    }
    return out;
  }

  function _checkEvidence(ev, srcIds, notesById) {
    if (!Array.isArray(srcIds) || srcIds.length === 0) return { ok: false, reason: 'missing_src' };
    const evStr = String(ev || '').trim();
    if (!evStr) return { ok: false, reason: 'missing_ev' };
    if (evStr.length > 80) return { ok: false, reason: 'ev_too_long' };
    const evNorm = _normalizeText(evStr);
    if (!evNorm) return { ok: false, reason: 'empty_ev_norm' };
    const resolvedNotes = [];
    for (let i = 0; i < srcIds.length; i++) {
      const n = notesById && notesById[srcIds[i]];
      if (n && typeof n.text === 'string') resolvedNotes.push(n);
    }
    if (resolvedNotes.length === 0) return { ok: false, reason: 'unresolved_src' };
    const matched = resolvedNotes.some((n) => _normalizeText(n.text).includes(evNorm));
    if (!matched) return { ok: false, reason: 'ev_not_in_source_note' };
    const hasReviewedSource = resolvedNotes.some((n) => n.reviewed !== false);
    return { ok: true, hasReviewedSource, resolvedNotes };
  }

  const SAFE_CHRONICLE_ID_RE = /^[a-zA-Z0-9_.:-]+$/;

  function validateChronicleDigest(digest, notesById, existingGraph) {
    const graph = existingGraph || createEmptyChronicle();
    const accepted = { upsertEntities: [], edges: [], events: [], merges: [] };
    const rejected = [];
    if (!_isPlainObj(digest)) {
      return { ok: false, accepted, rejected: [{ kind: 'digest', reason: 'invalid_digest_object' }] };
    }

    const entsById = graph.entities || {};
    const tombstones = graph.mergeTombstones || {};

    // Entities
    (Array.isArray(digest.upsertEntities) ? digest.upsertEntities : []).forEach((e) => {
      if (!e || !e.id || !e.name || !CHRONICLE_ENTITY_TYPES.includes(e.t)) {
        rejected.push({ kind: 'entity', item: e, reason: 'invalid_entity_schema' });
        return;
      }
      if (!SAFE_CHRONICLE_ID_RE.test(String(e.id))) {
        rejected.push({ kind: 'entity', item: e, reason: 'invalid_chronicle_id' });
        return;
      }
      const evChk = _checkEvidence(e.ev, e.src, notesById);
      if (!evChk.ok) { rejected.push({ kind: 'entity', item: e, reason: evChk.reason }); return; }
      const cert = CHRONICLE_CERT.includes(e.cert) ? e.cert : 'speculation';
      accepted.upsertEntities.push({
        id: String(e.id),
        t: e.t,
        name: String(e.name),
        aliases: Array.isArray(e.aliases) ? e.aliases.map(String).filter(Boolean).slice(0, 12) : [],
        cert,
        src: e.src.map(String),
        ev: String(e.ev),
        preChecked: cert === 'fact' && evChk.hasReviewedSource
      });
    });

    // Edges (no neg:true non-edges; closed relations & temporal state)
    (Array.isArray(digest.edges) ? digest.edges : []).forEach((ed) => {
      if (!ed || !ed.id || !ed.from || !ed.to || !CHRONICLE_RELATIONS.includes(ed.rel)) {
        rejected.push({ kind: 'edge', item: ed, reason: 'invalid_edge_schema' });
        return;
      }
      if (!SAFE_CHRONICLE_ID_RE.test(String(ed.id)) || !SAFE_CHRONICLE_ID_RE.test(String(ed.from)) || !SAFE_CHRONICLE_ID_RE.test(String(ed.to))) {
        rejected.push({ kind: 'edge', item: ed, reason: 'invalid_chronicle_id' });
        return;
      }
      if (ed.neg === true) {
        rejected.push({ kind: 'edge', item: ed, reason: 'neg_edge_banned_use_refuted' });
        return;
      }
      const evChk = _checkEvidence(ed.ev, ed.src, notesById);
      if (!evChk.ok) { rejected.push({ kind: 'edge', item: ed, reason: evChk.reason }); return; }
      const cert = CHRONICLE_CERT.includes(ed.cert) ? ed.cert : 'speculation';
      const st = CHRONICLE_STATES.includes(ed.st) ? ed.st : 'active';
      const safeEdge = {
        id: String(ed.id),
        from: String(ed.from),
        to: String(ed.to),
        rel: ed.rel,
        st,
        cert,
        src: ed.src.map(String),
        ev: String(ed.ev),
        preChecked: cert === 'fact' && evChk.hasReviewedSource
      };
      if (Number.isFinite(Number(ed.s))) safeEdge.s = Math.floor(Number(ed.s));
      if (Number.isFinite(Number(ed.e))) safeEdge.e = Math.floor(Number(ed.e));
      accepted.edges.push(safeEdge);
    });

    // Events
    (Array.isArray(digest.events) ? digest.events : []).forEach((evObj) => {
      if (!evObj || !evObj.id || !evObj.text || !Number.isFinite(Number(evObj.s))) {
        rejected.push({ kind: 'event', item: evObj, reason: 'invalid_event_schema' });
        return;
      }
      if (!SAFE_CHRONICLE_ID_RE.test(String(evObj.id))) {
        rejected.push({ kind: 'event', item: evObj, reason: 'invalid_chronicle_id' });
        return;
      }
      const evChk = _checkEvidence(evObj.ev, evObj.src, notesById);
      if (!evChk.ok) { rejected.push({ kind: 'event', item: evObj, reason: evChk.reason }); return; }
      const cert = CHRONICLE_CERT.includes(evObj.cert) ? evObj.cert : 'speculation';
      const safeEvent = {
        id: String(evObj.id),
        s: Math.floor(Number(evObj.s)),
        text: String(evObj.text),
        entityIds: Array.isArray(evObj.entityIds) ? evObj.entityIds.map(String).filter((x) => SAFE_CHRONICLE_ID_RE.test(x)) : [],
        cert,
        src: evObj.src.map(String),
        ev: String(evObj.ev),
        preChecked: cert === 'fact' && evChk.hasReviewedSource
      };
      if (evObj.igDate) safeEvent.igDate = String(evObj.igDate);
      if (Number.isFinite(Number(evObj.igSort))) safeEvent.igSort = Number(evObj.igSort);
      if (evObj.arcId && SAFE_CHRONICLE_ID_RE.test(String(evObj.arcId))) safeEvent.arcId = String(evObj.arcId);
      accepted.events.push(safeEvent);
    });

    // Merges (same-type ONLY, anti-nag tombstone check, ALWAYS unchecked opt-in!)
    (Array.isArray(digest.merges) ? digest.merges : []).forEach((m) => {
      if (!m || !m.fromId || !m.toId || m.fromId === m.toId) {
        rejected.push({ kind: 'merge', item: m, reason: 'invalid_merge_schema' });
        return;
      }
      if (!SAFE_CHRONICLE_ID_RE.test(String(m.fromId)) || !SAFE_CHRONICLE_ID_RE.test(String(m.toId))) {
        rejected.push({ kind: 'merge', item: m, reason: 'invalid_chronicle_id' });
        return;
      }
      const fromEnt = entsById[m.fromId];
      const toEnt = entsById[m.toId];
      if (!fromEnt || !toEnt) {
        rejected.push({ kind: 'merge', item: m, reason: 'merge_entity_not_found' });
        return;
      }
      if (fromEnt.del || toEnt.del) {
        rejected.push({ kind: 'merge', item: m, reason: 'merge_entity_deleted' });
        return;
      }
      if (fromEnt.t !== toEnt.t) {
        rejected.push({ kind: 'merge', item: m, reason: 'cross_type_merge_rejected' });
        return;
      }
      if (tombstones[m.fromId] && tombstones[m.fromId].mergedInto === m.toId && !tombstones[m.fromId].undone) {
        rejected.push({ kind: 'merge', item: m, reason: 'already_merged_tombstoned' });
        return;
      }
      const fwdKey = `${m.fromId}::${m.toId}`;
      const revKey = `${m.toId}::${m.fromId}`;
      if ((tombstones[fwdKey] && tombstones[fwdKey].undone) || (tombstones[revKey] && tombstones[revKey].undone)) {
        rejected.push({ kind: 'merge', item: m, reason: 'merge_previously_undone_tombstoned' });
        return;
      }
      const evChk = _checkEvidence(m.ev, m.src, notesById);
      if (!evChk.ok) { rejected.push({ kind: 'merge', item: m, reason: evChk.reason }); return; }
      // Merges are ALWAYS unchecked opt-in (strictly whitelisted fields)
      accepted.merges.push({
        fromId: String(m.fromId),
        toId: String(m.toId),
        t: fromEnt.t,
        src: m.src.map(String),
        ev: String(m.ev),
        preChecked: false
      });
    });

    return { ok: true, accepted, rejected };
  }

  function applyChronicleInbox(graph, accepted, opts) {
    const g = _clone(graph || createEmptyChronicle());
    const nowTs = (opts && Number.isFinite(opts.ts)) ? opts.ts : Date.now();
    if (!g.entities) g.entities = {};
    if (!g.edges) g.edges = {};
    if (!g.events) g.events = {};
    if (!g.mergeTombstones) g.mergeTombstones = {};

    (accepted.upsertEntities || []).forEach((e) => {
      const prev = g.entities[e.id] || {};
      const nextAliases = Array.from(new Set((prev.aliases || []).concat(e.aliases || [])));
      const nextSrc = Array.from(new Set((prev.src || []).concat(e.src || [])));
      const clean = _clone(e);
      delete clean.preChecked;
      delete clean.ts;
      g.entities[e.id] = Object.assign({}, prev, clean, { aliases: nextAliases, src: nextSrc, ts: nowTs });
    });

    (accepted.edges || []).forEach((ed) => {
      const clean = _clone(ed);
      delete clean.preChecked;
      delete clean.ts;
      g.edges[ed.id] = Object.assign({}, g.edges[ed.id] || {}, clean, { ts: nowTs });
    });

    (accepted.events || []).forEach((ev) => {
      const clean = _clone(ev);
      delete clean.preChecked;
      delete clean.ts;
      g.events[ev.id] = Object.assign({}, g.events[ev.id] || {}, clean, { ts: nowTs });
    });

    (accepted.merges || []).forEach((m) => {
      const fromEnt = g.entities[m.fromId];
      const toEnt = g.entities[m.toId];
      if (!fromEnt || !toEnt || fromEnt.del || toEnt.del || fromEnt.id === toEnt.id || fromEnt.t !== toEnt.t) return;
      const prevEdgeIds = [];
      Object.values(g.edges).forEach((ed) => {
        if (!ed || ed.del) return;
        if (ed.from === m.fromId || ed.to === m.fromId) {
          prevEdgeIds.push({ id: ed.id, wasFrom: ed.from === m.fromId, wasTo: ed.to === m.fromId });
          if (ed.from === m.fromId) ed.from = m.toId;
          if (ed.to === m.fromId) ed.to = m.toId;
          ed.ts = nowTs;
        }
      });
      const prevEventIds = [];
      Object.values(g.events).forEach((ev) => {
        if (!ev || ev.del || !Array.isArray(ev.entityIds)) return;
        if (ev.entityIds.includes(m.fromId)) {
          prevEventIds.push({ id: ev.id, prevEntityIds: ev.entityIds.slice() });
          ev.entityIds = Array.from(new Set(ev.entityIds.map((eid) => eid === m.fromId ? m.toId : eid)));
          ev.ts = nowTs;
        }
      });
      const prevAliasSet = new Set(Array.isArray(toEnt.aliases) ? toEnt.aliases : []);
      const addedAliases = [fromEnt.name].concat(fromEnt.aliases || []).filter((a) => a && !prevAliasSet.has(a));
      toEnt.aliases = Array.from(prevAliasSet).concat(addedAliases);
      const prevSrcSet = new Set(Array.isArray(toEnt.src) ? toEnt.src : []);
      const addedSrc = (fromEnt.src || []).filter((s) => s && !prevSrcSet.has(s));
      toEnt.src = Array.from(prevSrcSet).concat(addedSrc);
      toEnt.ts = nowTs;
      g.mergeTombstones[m.fromId] = {
        id: m.fromId,
        t: fromEnt.t,
        mergedInto: m.toId,
        addedAliases,
        addedSrc,
        prevEdgeIds,
        prevEventIds,
        ts: nowTs
      };
      fromEnt.del = 1;
      fromEnt.ts = nowTs;
    });

    return g;
  }

  function undoChronicleMerge(graph, fromId, opts) {
    const g = _clone(graph);
    const nowTs = (opts && Number.isFinite(opts.ts)) ? opts.ts : Date.now();
    const tomb = g && g.mergeTombstones && g.mergeTombstones[fromId];
    if (!tomb || tomb.undone) return { ok: false, graph: g };
    const fromEnt = g.entities[fromId];
    const toEnt = g.entities[tomb.mergedInto];
    if (fromEnt) {
      delete fromEnt.del;
      fromEnt.ts = nowTs;
    }
    if (toEnt) {
      if (Array.isArray(tomb.addedAliases) && tomb.addedAliases.length > 0 && Array.isArray(toEnt.aliases)) {
        const dropAliases = new Set(tomb.addedAliases);
        toEnt.aliases = toEnt.aliases.filter((a) => !dropAliases.has(a));
      }
      if (Array.isArray(tomb.addedSrc) && tomb.addedSrc.length > 0 && Array.isArray(toEnt.src)) {
        const dropSrc = new Set(tomb.addedSrc);
        toEnt.src = toEnt.src.filter((s) => !dropSrc.has(s));
      }
      toEnt.ts = nowTs;
    }
    (tomb.prevEdgeIds || []).forEach((rec) => {
      const ed = g.edges[rec.id];
      if (!ed) return;
      if (rec.wasFrom) ed.from = fromId;
      if (rec.wasTo) ed.to = fromId;
      ed.ts = nowTs;
    });
    (tomb.prevEventIds || []).forEach((rec) => {
      const ev = g.events[rec.id];
      if (!ev || !Array.isArray(ev.entityIds)) return;
      ev.entityIds = rec.prevEntityIds.slice();
      ev.ts = nowTs;
    });
    // Soft-tombstone (never delete!) so LWW merge with pre-undo peers cannot resurrect the merge
    g.mergeTombstones[fromId] = Object.assign({}, tomb, { undone: true, del: 1, ts: nowTs });
    g.mergeTombstones[`${fromId}::${tomb.mergedInto}`] = {
      id: `${fromId}::${tomb.mergedInto}`,
      t: tomb.t,
      fromId,
      toId: tomb.mergedInto,
      undone: true,
      ts: nowTs
    };
    return { ok: true, graph: g };
  }

  function _mergeMapLWW(localMap, remoteMap) {
    const out = {};
    const keys = new Set(Object.keys(localMap || {}).concat(Object.keys(remoteMap || {})));
    keys.forEach((k) => {
      const a = localMap && localMap[k];
      const b = remoteMap && remoteMap[k];
      if (!a) { out[k] = _clone(b); return; }
      if (!b) { out[k] = _clone(a); return; }
      const tsA = Number(a.ts) || 0;
      const tsB = Number(b.ts) || 0;
      if (tsA > tsB) out[k] = _clone(a);
      else if (tsB > tsA) out[k] = _clone(b);
      else {
        // Deterministic tie-break: tombstone wins on exact same ts, else canonical JSON order
        if (a.del && !b.del) out[k] = _clone(a);
        else if (b.del && !a.del) out[k] = _clone(b);
        else out[k] = _canonicalStringify(a) >= _canonicalStringify(b) ? _clone(a) : _clone(b);
      }
    });
    return out;
  }

  function mergeChronicleLWW(localGraph, remoteGraph) {
    const a = localGraph || createEmptyChronicle();
    const b = remoteGraph || createEmptyChronicle();
    const inboxById = (arr) => {
      const map = {};
      (Array.isArray(arr) ? arr : []).forEach((it, i) => {
        if (!it || typeof it !== 'object') return;
        const k = it.id || `${it.kind || 'item'}_${i}`;
        map[k] = Object.assign({ id: k }, it);
      });
      return map;
    };
    const mergedInboxMap = _mergeMapLWW(inboxById(a.inbox), inboxById(b.inbox));
    const mergedInbox = Object.keys(mergedInboxMap).sort().map((k) => mergedInboxMap[k]);
    return {
      version: 1,
      scopeKey: a.scopeKey || b.scopeKey || 'char:default',
      sessionNo: Math.max(Number(a.sessionNo) || 1, Number(b.sessionNo) || 1),
      digestCursor: Math.max(Number(a.digestCursor) || 0, Number(b.digestCursor) || 0),
      entities: _mergeMapLWW(a.entities, b.entities),
      edges: _mergeMapLWW(a.edges, b.edges),
      events: _mergeMapLWW(a.events, b.events),
      arcs: _mergeMapLWW(a.arcs, b.arcs),
      mergeTombstones: _mergeMapLWW(a.mergeTombstones, b.mergeTombstones),
      inbox: mergedInbox
    };
  }

  function compactChronicle(graph, maxBytes) {
    const cap = Number(maxBytes) > 0 ? Math.floor(Number(maxBytes)) : 153600;
    const g = _clone(graph || createEmptyChronicle());
    // Deep-strip forbidden local-only fields across ENTIRE graph (entities, edges, events, arcs, mergeTombstones, inbox)
    const FORBIDDEN_KEYS = ['rawTranscript', 'audioBlob', 'audioDataUrl', 'imageDataUrl', 'lightChars'];
    const stripForbiddenDeep = (obj) => {
      if (!obj || typeof obj !== 'object') return;
      if (Array.isArray(obj)) {
        obj.forEach(stripForbiddenDeep);
        return;
      }
      FORBIDDEN_KEYS.forEach((fk) => { if (fk in obj) delete obj[fk]; });
      Object.keys(obj).forEach((k) => {
        const v = obj[k];
        if (v && typeof v === 'object') stripForbiddenDeep(v);
      });
    };
    stripForbiddenDeep(g);
    // Compact long quotes ONLY if exceeding cap (never drop entities!)
    let bytes = _byteLength(JSON.stringify(g));
    if (bytes > cap) {
      Object.values(g.events || {}).forEach((ev) => {
        if (ev && typeof ev.ev === 'string' && ev.ev.length > 48) ev.ev = ev.ev.slice(0, 48);
      });
      bytes = _byteLength(JSON.stringify(g));
    }
    return {
      graph: g,
      bytes,
      overBudget: bytes > cap
    };
  }

  function queryEgoGraph(graph, centerId, opts) {
    const maxHops = (opts && Number(opts.maxHops)) || 2;
    const maxNodes = (opts && Number(opts.maxNodes)) || 25;
    if (!graph || !graph.entities || !graph.entities[centerId] || graph.entities[centerId].del) {
      return { nodes: [], edges: [] };
    }
    const visited = new Set([centerId]);
    const queue = [{ id: centerId, depth: 0 }];
    const activeEdges = Object.values(graph.edges || {}).filter((ed) => ed && !ed.del);
    while (queue.length > 0 && visited.size < maxNodes) {
      const cur = queue.shift();
      if (cur.depth >= maxHops) continue;
      for (let i = 0; i < activeEdges.length && visited.size < maxNodes; i++) {
        const ed = activeEdges[i];
        const nextId = ed.from === cur.id ? ed.to : (ed.to === cur.id ? ed.from : null);
        if (nextId && !visited.has(nextId) && graph.entities[nextId] && !graph.entities[nextId].del) {
          visited.add(nextId);
          queue.push({ id: nextId, depth: cur.depth + 1 });
        }
      }
    }
    return {
      nodes: Array.from(visited).map((id) => graph.entities[id]),
      edges: activeEdges.filter((ed) => visited.has(ed.from) && visited.has(ed.to))
    };
  }

  function queryTimeline(graph, filters) {
    const f = filters || {};
    return Object.values((graph && graph.events) || {})
      .filter((ev) => {
        if (!ev || ev.del) return false;
        if (f.sessionNo !== undefined && Number(ev.s) !== Number(f.sessionNo)) return false;
        if (f.arcId && ev.arcId !== f.arcId) return false;
        if (f.entityId && !(Array.isArray(ev.entityIds) && ev.entityIds.includes(f.entityId))) return false;
        return true;
      })
      .sort((a, b) => (Number(a.s) - Number(b.s)) || ((Number(a.igSort) || 0) - (Number(b.igSort) || 0)) || (String(a.id).localeCompare(String(b.id))));
  }

  // ---------------------------------------------------------------------------
  // Export Unified Pure Harness
  // ---------------------------------------------------------------------------
  const RuleMasterHarness = {
    version: '1.0.0',
    CRAFTER_IR_SPEC,
    IR_COVERAGE,
    NEUTRAL_MANNEQUINS,
    deriveSetMetaFields,
    PROVIDER_MODALITIES,
    OPENAI_SCHEMA_LADDER,
    FAST_PATH_GRAMMAR,
    CHRONICLE_ENTITY_TYPES,
    CHRONICLE_RELATIONS,
    CHRONICLE_CERT,
    CHRONICLE_STATES,
    helpers: {
      normalizeText: _normalizeText,
      compactKey: _compactKey,
      stableHash: _stableHash,
      canonicalStringify: _canonicalStringify,
      levenshtein: _levenshtein,
      byteLength: _byteLength
    },
    providers: {
      modalities: PROVIDER_MODALITIES,
      buildProviderSchema,
      extractAnthropicToolInput,
      parseRawWireResponse
    },
    crafter: {
      validateCrafterIR,
      computeDraftRev,
      indexDraftBlocks,
      preRetrieveCatalogCandidates,
      compileAmountToRoll,
      groundCrafterOps,
      dedupeChassisEnhancements,
      compileCrafterIR,
      buildHomebrewPropertyRecord,
      buildCrafterIrSystemPrompt,
      simulateWithMannequin,
      evaluateRepairNeed,
      parseFastPathToIR
    },
    chronicle: {
      createEmptyChronicle,
      normalizeForEv: _normalizeText,
      extractLocalNoteHints,
      buildLexiconPrefix,
      validateChronicleDigest,
      applyChronicleInbox,
      undoChronicleMerge,
      mergeChronicleLWW,
      compactChronicle,
      queryEgoGraph,
      queryTimeline
    },
    buildLiveSceneSnapshot
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = RuleMasterHarness;
  }
  if (root && typeof root === 'object') {
    root.RuleMasterHarness = RuleMasterHarness;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
