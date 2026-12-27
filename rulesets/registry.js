/**
 * ============================================================================
 * Ruleset Registry & Package Manifest (`rulesets/registry.js`)
 * ============================================================================
 * Central source of truth for registered game system packages (`dnd35`, `pf1`, `pf2`),
 * canonical `ruleset` normalization, compatibility assertions, and shared character
 * creation factory. Unknown or empty-string handling never silently downgrades an
 * explicit foreign ruleset (such as `'5e'` or `'pf2'`) to `'dnd35'`.
 * ============================================================================
 */
(function (root) {
  'use strict';

  const DEFAULT_RULESET = 'dnd35';
  const ALLOWED_IDS = ['dnd35', 'pf1', 'pf2'];

  const MANIFESTS = {
    dnd35: {
      id: 'dnd35',
      name: 'D&D 3.5e',
      fullName: 'Dungeons & Dragons 3.5e (OGL/SRD)',
      shortLabel: '3.5e',
      cardSubtitle: 'SRD 3.5e Core',
      status: 'active',
      dbBasePath: 'database',
      scriptPath: 'rulesets/dnd35.js',
      icon: '⚔️',
      description: 'Official D&D 3.5e RAW ruleset & OGL/SRD compendium.'
    },
    pf1: {
      id: 'pf1',
      name: 'PF1e',
      fullName: 'PF1e (OGL 1.0a)',
      shortLabel: 'PF1',
      cardSubtitle: 'PF1e OGL 1.0a Core',
      status: 'active',
      dbBasePath: 'database/pf1',
      scriptPath: 'rulesets/pf1.js',
      icon: '🧭',
      description: 'PF1e (OGL 1.0a) Core Rulebook, APG & Bestiary 1 ruleset.'
    },
    pf2: {
      id: 'pf2',
      name: 'Pathfinder 2e',
      fullName: 'Pathfinder Roleplaying Game (2nd Edition)',
      shortLabel: 'PF2',
      cardSubtitle: 'Planned',
      status: 'coming_soon',
      dbBasePath: 'database/pf2',
      scriptPath: 'rulesets/pf2.js',
      icon: '🛡️',
      description: 'Pathfinder 2nd Edition ruleset (coming soon).'
    }
  };

  function cloneManifest(m) {
    return m ? Object.assign({}, m) : null;
  }

  /** Return all registered ruleset manifests in canonical UI display order. */
  function listRulesets() {
    return ALLOWED_IDS.map((id) => cloneManifest(MANIFESTS[id]));
  }

  /** Return shallow copy of manifest for `id` or `null` if unknown (never defaults to dnd35). */
  function getManifest(id) {
    if (id === null || id === undefined) return null;
    const k = String(id).trim().toLowerCase();
    if (!k || !Object.prototype.hasOwnProperty.call(MANIFESTS, k)) return null;
    return cloneManifest(MANIFESTS[k]);
  }

  function isKnown(id) {
    return Boolean(getManifest(id));
  }

  function isActive(id) {
    const m = getManifest(id);
    return Boolean(m && m.status === 'active');
  }

  /**
   * Normalize a ruleset identifier.
   * Empty/null/undefined defaults to `'dnd35'` only when `allowLegacyDefault !== false`.
   * Explicit unknown strings (e.g. `'5e'`) ALWAYS return `null`.
   */
  function normalizeRuleset(id, opts) {
    const allowLegacy = !(opts && opts.allowLegacyDefault === false);
    if (id === null || id === undefined || String(id).trim() === '') {
      return allowLegacy ? DEFAULT_RULESET : null;
    }
    const k = String(id).trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(MANIFESTS, k) ? k : null;
  }

  /**
   * Read canonical `entity.ruleset` (falling back to legacy `entity.rulesetId`).
   * Missing/empty defaults to `'dnd35'` unless `allowLegacyDefault: false`.
   */
  function resolveEntityRuleset(entity, opts) {
    const allowLegacy = !(opts && opts.allowLegacyDefault === false);
    if (!entity || typeof entity !== 'object') {
      return allowLegacy ? DEFAULT_RULESET : null;
    }
    const hasCanonical = entity.ruleset !== undefined && entity.ruleset !== null && String(entity.ruleset).trim() !== '';
    const raw = hasCanonical ? entity.ruleset : entity.rulesetId;
    return normalizeRuleset(raw, { allowLegacyDefault: allowLegacy });
  }

  /**
   * Validate that `sourceRuleset` is known, compatible with `targetRuleset`,
   * and (if `opts.requireActive`) both rulesets are active.
   */
  function assertCompatible(targetRuleset, sourceRuleset, opts) {
    const allowLegacy = !(opts && opts.allowLegacyDefault === false);
    const target = normalizeRuleset(targetRuleset, { allowLegacyDefault: allowLegacy });
    const source = normalizeRuleset(sourceRuleset, { allowLegacyDefault: allowLegacy });
    if (!target || !source) {
      return {
        ok: false,
        code: 'UNKNOWN_RULESET',
        target,
        source,
        message: `Unknown ruleset (${String(!target ? targetRuleset : sourceRuleset)}).`
      };
    }
    if (opts && opts.requireActive && (!isActive(target) || !isActive(source))) {
      const inactiveId = !isActive(target) ? target : source;
      const m = getManifest(inactiveId);
      return {
        ok: false,
        code: 'INACTIVE_RULESET',
        target,
        source,
        message: `Ruleset ${m ? m.name : inactiveId} is not active yet.`
      };
    }
    if (target !== source) {
      const tM = getManifest(target);
      const sM = getManifest(source);
      return {
        ok: false,
        code: 'RULESET_MISMATCH',
        target,
        source,
        message: `Ruleset mismatch: ${sM ? sM.name : source} cannot be used with ${tM ? tM.name : target}.`
      };
    }
    return { ok: true, ruleset: target };
  }

  function getDbBasePath(id) {
    const m = getManifest(id);
    return m ? m.dbBasePath : null;
  }

  /**
   * Canonical character factory shared by Hub and Sheet HUD.
   * Produces a clean V3 character document stamped with `ruleset`.
   */
  function createCleanCharacter(summary = {}, rulesetOverride = null, opts = {}) {
    const sum = (summary && typeof summary === 'object') ? summary : {};
    const hasOverride = rulesetOverride !== null && rulesetOverride !== undefined && String(rulesetOverride).trim() !== '';
    const rawRs = hasOverride
      ? rulesetOverride
      : ((sum.ruleset !== undefined && sum.ruleset !== null && String(sum.ruleset).trim() !== '') ? sum.ruleset : sum.rulesetId);
    const rs = normalizeRuleset(rawRs, { allowLegacyDefault: true });
    if (!rs) {
      throw new Error(`Unknown ruleset: ${String(rawRs)}`);
    }
    if (!isActive(rs) && !(opts && opts.allowInactive)) {
      throw new Error(`Ruleset is not active yet: ${rs}`);
    }

    const charId = sum.id || ('char_' + Date.now());
    const hpVal = Number(sum.currentHp || sum.maxHp || (sum.hp && (sum.hp.current ?? sum.hp.max)) || sum.hp || 0);
    const acVal = Number((sum.ac && sum.ac.total) || sum.ac || 10);
    const touchVal = Number((sum.ac && sum.ac.touch) || sum.touchAc || 10);
    const flatVal = Number((sum.ac && sum.ac.flatFooted) || Math.max(10, acVal - 2));
    const race = sum.race || '';
    const classes = sum.classes || '';
    const name = sum.name || 'New Character';
    const isNpc = sum.isNpc !== undefined ? Boolean(sum.isNpc) : Boolean(sum.cr);

    const parsedAbilities = sum.abilities ? {
      str: Number(sum.abilities.str) || 10,
      dex: Number(sum.abilities.dex) || 10,
      con: Number(sum.abilities.con) || 10,
      int: Number(sum.abilities.int) || 10,
      wis: Number(sum.abilities.wis) || 10,
      cha: Number(sum.abilities.cha) || 10
    } : { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };

    const defaultSpellcasting = (opts && opts.defaultSpellcasting) || {
      cl: 0,
      ability: 'int',
      slots: { 0: { daily: 0, used: 0 } }
    };
    const spellcastingObj = sum.spellcasting
      ? JSON.parse(JSON.stringify(sum.spellcasting))
      : JSON.parse(JSON.stringify(defaultSpellcasting));

    const defaultBodySlots = rs === 'pf1'
      ? {
          head: null,
          headband: null,
          eyes: null,
          neck: null,
          shoulders: null,
          body: null,
          chest: null,
          armor: null,
          bracers: null,
          gloves: null,
          ring1: null,
          ring2: null,
          belt: null,
          boots: null
        }
      : {
          head: null,
          eyes: null,
          neck: null,
          shoulders: null,
          armor: null,
          torso: null,
          belt: null,
          bracers: null,
          gloves: null,
          ring1: null,
          ring2: null,
          boots: null
        };

    const fortTotal = Number((sum.saves && sum.saves.fort && sum.saves.fort.total) || sum.fortSave) || 0;
    const refTotal = Number((sum.saves && sum.saves.ref && sum.saves.ref.total) || sum.refSave) || 0;
    const willTotal = Number((sum.saves && sum.saves.will && sum.saves.will.total) || sum.willSave) || 0;

    return {
      schemaVersion: 3,
      ruleset: rs,
      id: charId,
      _hubId: sum._hubId || charId,
      campaignId: sum.campaignId || null,
      isNpc,
      cr: sum.cr || '',
      name,
      race,
      classes,
      level: Number(sum.level) || 1,
      bab: Number(sum.bab) || 0,
      baseSpeed: Number(sum.baseSpeed) || 30,
      hitDie: sum.hitDie || '',
      alignment: sum.alignment || '',
      traits: Array.isArray(sum.traits) ? JSON.parse(JSON.stringify(sum.traits)) : [],
      favoredClasses: Array.isArray(sum.favoredClasses) ? JSON.parse(JSON.stringify(sum.favoredClasses)) : [],
      classArchetypes: (sum.classArchetypes && typeof sum.classArchetypes === 'object' && !Array.isArray(sum.classArchetypes)) ? JSON.parse(JSON.stringify(sum.classArchetypes)) : {},
      poolPicks: Array.isArray(sum.poolPicks) ? JSON.parse(JSON.stringify(sum.poolPicks)) : [],
      abilities: parsedAbilities,
      baseAbilities: JSON.parse(JSON.stringify(parsedAbilities)),
      hp: {
        current: hpVal,
        max: Number((sum.hp && sum.hp.max) || sum.maxHp || hpVal),
        baseMax: Number((sum.hp && sum.hp.baseMax) || sum.maxHp || hpVal),
        conBonusHp: 0,
        temp: Number(sum.hp && sum.hp.temp) || 0,
        nonlethal: 0
      },
      acBreakdown: {
        armor: 0,
        shield: 0,
        natural: 0,
        deflection: 0,
        size: 0
      },
      ac: {
        total: acVal,
        touch: touchVal,
        flatFooted: flatVal
      },
      baseSaves: { fort: fortTotal, ref: refTotal, will: willTotal },
      saves: {
        fort: { total: fortTotal },
        ref: { total: refTotal },
        will: { total: willTotal }
      },
      portrait: sum.portrait || sum.avatarUrl || '',
      avatarUrl: sum.portrait || sum.avatarUrl || '',
      weapons: Array.isArray(sum.weapons) ? JSON.parse(JSON.stringify(sum.weapons)) : [],
      activeWeapon: sum.mainWeapon || sum.activeWeapon || (sum.weapons && sum.weapons[0] && sum.weapons[0].name) || '',
      bodySlots: sum.bodySlots ? JSON.parse(JSON.stringify(sum.bodySlots)) : defaultBodySlots,
      gearPool: Array.isArray(sum.gearPool) ? JSON.parse(JSON.stringify(sum.gearPool)) : [],
      inventory: Array.isArray(sum.inventory) ? JSON.parse(JSON.stringify(sum.inventory)) : [],
      skills: Array.isArray(sum.skills) ? JSON.parse(JSON.stringify(sum.skills)) : [],
      feats: Array.isArray(sum.feats) ? JSON.parse(JSON.stringify(sum.feats)) : [],
      specialAbilities: Array.isArray(sum.specialAbilities) ? JSON.parse(JSON.stringify(sum.specialAbilities)) : [],
      spells: Array.isArray(sum.spells)
        ? JSON.parse(JSON.stringify(sum.spells))
        : (Array.isArray(sum.spellcasting && sum.spellcasting.knownSpells) ? JSON.parse(JSON.stringify(sum.spellcasting.knownSpells)) : []),
      buffs: Array.isArray(sum.buffs) ? JSON.parse(JSON.stringify(sum.buffs)) : [],
      debuffs: Array.isArray(sum.debuffs) ? JSON.parse(JSON.stringify(sum.debuffs)) : [],
      spellcasting: spellcastingObj,
      levelProgression: Array.isArray(sum.levelProgression) ? JSON.parse(JSON.stringify(sum.levelProgression)) : [],
      tomeOfBattle: sum.tomeOfBattle
        ? JSON.parse(JSON.stringify(sum.tomeOfBattle))
        : { stances: [], readiedManeuvers: [] },
      combatPins: sum.combatPins
        ? JSON.parse(JSON.stringify(sum.combatPins))
        : { offense_melee: [], offense_ranged: [], offense_spell: [], defense: [] },
      tactical: sum.tactical
        ? JSON.parse(JSON.stringify(sum.tactical))
        : {
            powerAttack: 0,
            flanking: false,
            charge: false,
            higherGround: false,
            combatExpertise: 0,
            fightingDefensively: false,
            totalDefense: false,
            shieldBlockActive: false,
            round: 1,
            weaponSets: { activeSets: [1] }
          },
      smartNotes: Array.isArray(sum.smartNotes) ? JSON.parse(JSON.stringify(sum.smartNotes)) : [],
      notesList: Array.isArray(sum.notesList) ? JSON.parse(JSON.stringify(sum.notesList)) : [],
      settings: (() => {
        const merged = Object.assign({}, (opts && opts.defaultSettings) || {}, sum.settings || {});
        const explicitFm = sum.settings && sum.settings.featMode;
        const _pl = typeof getLoadedPlugin === 'function' ? getLoadedPlugin(rs) : null;
        const pluginFm = (_pl && _pl.defaultFeatMode) || (rs === 'pf1' ? 'Every 2 Levels (1, 3, 5, 7, 9, 11, 13, 15, 17, 19)' : null);
        if (!explicitFm && pluginFm && (!merged.featMode || String(merged.featMode).startsWith('Standard'))) {
          merged.featMode = pluginFm;
        }
        return merged;
      })(),
      houseRules: Object.assign({}, (opts && opts.defaultHouseRules) || {}, sum.houseRules || {}),
      customDb: Array.isArray(sum.customDb) ? JSON.parse(JSON.stringify(sum.customDb)) : [],
      customEntries: (sum.customEntries && typeof sum.customEntries === 'object' && !Array.isArray(sum.customEntries))
        ? JSON.parse(JSON.stringify(sum.customEntries))
        : {}
    };
  }

  const _plugins = Object.create(null);

  function registerPlugin(plugin) {
    if (!plugin || typeof plugin !== 'object' || !plugin.id) return null;
    const k = String(plugin.id).trim().toLowerCase();
    if (!k) return null;
    _plugins[k] = plugin;
    return plugin;
  }

  function getLoadedPlugin(id) {
    if (id === null || id === undefined) return null;
    const k = String(id).trim().toLowerCase();
    if (!k || !Object.prototype.hasOwnProperty.call(_plugins, k)) return null;
    return _plugins[k];
  }

  function listLoadedPlugins() {
    return Object.keys(_plugins).map((k) => _plugins[k]);
  }

  const RulesetRegistry = {
    DEFAULT_RULESET,
    ALLOWED_IDS,
    MANIFESTS,
    listRulesets,
    getManifest,
    isKnown,
    isActive,
    normalizeRuleset,
    resolveEntityRuleset,
    assertCompatible,
    getDbBasePath,
    createCleanCharacter,
    registerPlugin,
    getLoadedPlugin,
    listLoadedPlugins
  };

  if (root) {
    root.RulesetRegistry = RulesetRegistry;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = RulesetRegistry;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
