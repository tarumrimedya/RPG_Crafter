/**
 * Joyful-Fermi D&D 3.5e — Feat Picker, Prerequisite Engine, Level-Up Wizard (1-30), Class Search & Skill Consolidation
 */
    // ====================================================
    // 🎖️ FEAT PICKER MODAL FUNCTIONS
    // ====================================================
    // Helper: Bounded Damerau-Levenshtein distance for typo-tolerant feat search
    function _fuzzyWordDistance(a, b, maxDist = 1) {
      if (a === b) return 0;
      const la = a.length;
      const lb = b.length;
      if (Math.abs(la - lb) > maxDist) return 99;
      const dp = Array.from({ length: la + 1 }, () => new Array(lb + 1).fill(0));
      for (let i = 0; i <= la; i++) dp[i][0] = i;
      for (let j = 0; j <= lb; j++) dp[0][j] = j;
      for (let i = 1; i <= la; i++) {
        let rowMin = 99;
        for (let j = 1; j <= lb; j++) {
          const cost = a[i - 1] === b[j - 1] ? 0 : 1;
          let val = Math.min(
            dp[i - 1][j] + 1,
            dp[i][j - 1] + 1,
            dp[i - 1][j - 1] + cost
          );
          if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
            val = Math.min(val, dp[i - 2][j - 2] + 1);
          }
          dp[i][j] = val;
          if (val < rowMin) rowMin = val;
        }
        if (rowMin > maxDist) return 99;
      }
      return dp[la][lb] <= maxDist ? dp[la][lb] : 99;
    }

    function _getFuzzyNameMatchScore(nameStr, cleanQ) {
      if (!nameStr || !cleanQ || cleanQ.length < 4) return 0;
      const qTokens = cleanQ.replace(/[(),/-]/g, ' ').split(/\s+/).filter(Boolean);
      const nameWords = nameStr.replace(/[(),/-]/g, ' ').split(/\s+/).filter(Boolean);
      if (qTokens.length === 0 || nameWords.length === 0) return 0;

      let totalDist = 0;
      for (const qt of qTokens) {
        if (qt.length < 4) {
          if (!nameWords.some(nw => nw.includes(qt))) return 0;
          continue;
        }
        const maxD = qt.length >= 8 ? 2 : 1;
        let bestD = 99;
        for (const nw of nameWords) {
          if (nw.includes(qt)) {
            bestD = 0;
            break;
          }
          if (nw.length < 4) continue;
          if (qt[0] !== nw[0] && qt[qt.length - 1] !== nw[nw.length - 1]) continue;
          const dFull = _fuzzyWordDistance(qt, nw, maxD);
          if (dFull < bestD) bestD = dFull;
          if (nw.length > qt.length && qt.length >= 5) {
            const dPref = _fuzzyWordDistance(qt, nw.slice(0, qt.length), 1);
            if (dPref < bestD) bestD = dPref;
            const dPrefPlus = _fuzzyWordDistance(qt, nw.slice(0, qt.length + 1), 1);
            if (dPrefPlus < bestD) bestD = dPrefPlus;
          }
        }
        if (bestD > maxD) return 0;
        totalDist += bestD;
      }
      const wordPenalty = Math.max(0, nameWords.length - qTokens.length) * 15;
      return Math.max(250, 750 - (totalDist * 120) - wordPenalty);
    }

    function _prereqText(f) {
      if (!f) return '';
      if (typeof f.prerequisites === 'string') return f.prerequisites;
      if (f.prerequisites && typeof f.prerequisites === 'object' && !Array.isArray(f.prerequisites) && typeof f.prerequisites.text === 'string') {
        return f.prerequisites.text;
      }
      if (Array.isArray(f.prerequisites) && f.prerequisites.length > 0) {
        return f.prerequisites.map(p => (p && typeof p === 'object') ? (p.text || p.name || '') : String(p || '')).filter(Boolean).join(', ');
      }
      if (typeof f.prereq === 'string') return f.prereq;
      return '';
    }

    function _raceFeatBonus1(ch) {
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRaceTraits === 'function') {
        return Boolean(RuleEngine.getRaceTraits(ch).bonusFeatAt1st);
      }
      return Boolean(ch && String(ch.race || '').toLowerCase().includes('human'));
    }

    function _raceSkillBonus(ch) {
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRaceTraits === 'function') {
        const n = Number(RuleEngine.getRaceTraits(ch).humanBonusSkillPoints);
        return Number.isFinite(n) ? n : 0;
      }
      return (ch && String(ch.race || '').toLowerCase().includes('human')) ? 1 : 0;
    }

    function matchesFeatSearchQuery(item, query) {
      if (!query) return true;
      if (!item) return false;
      const cleanQ = String(query).toLowerCase().trim();
      if (!cleanQ) return true;
      const n = (item.name || '').toLowerCase();
      const b = (item.benefit || item.desc || item.text || '').toLowerCase();
      const s = (item.source || '').toLowerCase();
      const p = _prereqText(item).toLowerCase();
      if (n.includes(cleanQ) || b.includes(cleanQ) || s.includes(cleanQ) || p.includes(cleanQ)) {
        return true;
      }
      return _getFuzzyNameMatchScore(n, cleanQ) > 0;
    }

    // Helper: Calculate search relevance score for feats / abilities
    function getFeatSearchRelevance(item, query) {
      if (!query || !item) return 0;
      const name = (item.name || '').toLowerCase().trim();
      const cleanQ = query.toLowerCase().trim();
      if (!cleanQ) return 0;
      if (name === cleanQ) return 10000;
      if (name.startsWith(cleanQ)) return 5000;
      const words = name.split(/\s+/);
      if (words.some(w => w.startsWith(cleanQ))) return 3000;
      if (name.includes(cleanQ)) return 1000;
      const fuzzyScore = _getFuzzyNameMatchScore(name, cleanQ);
      if (fuzzyScore > 0) return fuzzyScore;
      const benefit = (item.benefit || item.desc || item.text || '').toLowerCase();
      if (benefit.includes(cleanQ)) return 100;
      const prereq = _prereqText(item).toLowerCase();
      if (prereq.includes(cleanQ)) return 50;
      const source = (item.source || '').toLowerCase();
      if (source.includes(cleanQ)) return 20;
      return 10;
    }

    let _cachedFeatCatalogNoInv = null;
    let _cachedFeatCatalogWithInv = null;
    let _cachedFeatCatalogKey = '';

    // Tier-2 feat chunks: 3.5 splatbook feats load on first catalog use, epic feats from character level 21,
    // 3.0 / licensed feats only while the user has the "3.0 & Licensed" filter on (opt-in chunk).
    // The open feat list registers itself in _featListRefresher and is redrawn once a chunk arrives.
    let _featListRefresher = null;
    let _featChunkCatalogVer = 0; // bumped when a lazy feat chunk arrives or the legacy filter flips (part of the catalog cache key)
    const LEGACY_FEAT_EDITIONS = new Set(['3.0', '3.5-licensed']);

    function includeLegacyFeats() {
      return Boolean(typeof character !== 'undefined' && character && character.settings && character.settings.includeLegacyFeats);
    }

    let _featChunkLoadPending = false;

    function _getProgressionRulesetId() {
      const reg = (typeof window !== 'undefined') ? window.RulesetRegistry : null;
      const doc = (typeof character !== 'undefined') ? character : null;
      return (reg && typeof reg.resolveEntityRuleset === 'function'
        ? reg.resolveEntityRuleset(doc, { allowLegacyDefault: true })
        : null) || 'dnd35';
    }

    function ensureFeatSplatChunks() {
      const comp = (typeof window !== 'undefined') ? window.SrdCompendium : null;
      if (_featChunkLoadPending || !comp || typeof comp.ensureChunkLoaded !== 'function' || typeof comp.isChunkLoaded !== 'function') return;
      const rsId = _getProgressionRulesetId();
      const needsRsSwitch = (typeof comp.getActiveRuleset === 'function' && comp.getActiveRuleset() !== rsId);
      if ((needsRsSwitch || (typeof comp.isIndexReady === 'function' && !comp.isIndexReady())) && (typeof comp.initForRuleset === 'function' || typeof comp.initIndex === 'function')) {
        _featChunkLoadPending = true;
        const initProm = (typeof comp.initForRuleset === 'function')
          ? comp.initForRuleset(rsId, { indexOnly: true })
          : comp.initIndex();
        initProm.then((ok) => {
          _featChunkLoadPending = false;
          if (ok === false) return;
          if (typeof comp.getActiveRuleset === 'function' && comp.getActiveRuleset() !== rsId) return;
          if (typeof comp.isIndexReady === 'function' && !comp.isIndexReady()) return;
          ensureFeatSplatChunks();
        }).catch(() => { _featChunkLoadPending = false; });
        return;
      }
      const lazy = typeof comp.getLazyChunkNames === 'function' ? comp.getLazyChunkNames() : [];
      const charLevel = (typeof character !== 'undefined' && character)
        ? (Number(character.level) || (Array.isArray(character.levelProgression) ? character.levelProgression.length : 0))
        : 0;
      const wanted = ['srd_feats.json', 'srd_feats_splat.json'];
      if (charLevel >= 21) wanted.push('srd_feats_epic.json');
      if (includeLegacyFeats()) wanted.push('srd_feats_legacy.json');
      const missing = wanted.filter(n => !comp.isChunkLoaded(n) && (n === 'srd_feats.json' || lazy.includes(n)));
      if (missing.length === 0) return;
      _featChunkLoadPending = true;
      Promise.all(missing.map(n => comp.ensureChunkLoaded(n))).then(() => {
        _featChunkLoadPending = false;
        _featChunkCatalogVer++;
        if (typeof _featListRefresher === 'function') {
          try { _featListRefresher(); } catch (e) { reportError('char_progression:ensureFeatSplatChunks', e); }
        }
      }).catch(() => { _featChunkLoadPending = false; });
    }

    // UA traits / Complete Scoundrel skill tricks from the lazy splat chunk, mapped like catalog feats.
    // They are never part of getCombinedFeatCatalog (they do not fill feat slots).
    function getTraitOptionCatalog(kind = null) {
      ensureFeatSplatChunks();
      const comp = (typeof window !== 'undefined') ? window.SrdCompendium : null;
      if (!comp || !comp._ready || typeof comp.getAllLoaded !== 'function') return [];
      return comp.getAllLoaded(kind ? [kind] : TRAIT_OPTION_TYPES).filter(f => f && f.name).map(f => ({
        ...f,
        category: f.type,
        prereq: _prereqText(f) || '-',
        benefit: f.shortDescription || f.benefit || f.text || f.description || '',
        prereqStruct: f.prereqStruct || {}
      }));
    }

    function findTraitOptionByName(name) {
      const key = String(name || '').toLowerCase().trim();
      return key ? (getTraitOptionCatalog().find(f => f.name.toLowerCase().trim() === key) || null) : null;
    }


    // Tier-2 class chunks (SRD import P4): splatbook base / prestige class chassis load the first time a class picker
    // is used; 3.0 / licensed classes only while the "3.0 & Licensed" setting is on. Nothing loads at page open.
    // Once a chunk arrives, getAvailableClassDefs() sees a new class count (its cache key) and the open lists redraw.
    let _classChunkLoadPending = false;

    function ensureClassSplatChunks() {
      const comp = (typeof window !== 'undefined') ? window.SrdCompendium : null;
      if (_classChunkLoadPending || !comp || typeof comp.ensureChunkLoaded !== 'function' || typeof comp.isChunkLoaded !== 'function') return;
      const rsId = _getProgressionRulesetId();
      const needsRsSwitch = (typeof comp.getActiveRuleset === 'function' && comp.getActiveRuleset() !== rsId);
      if ((needsRsSwitch || (typeof comp.isIndexReady === 'function' && !comp.isIndexReady())) && (typeof comp.initForRuleset === 'function' || typeof comp.initIndex === 'function')) {
        _classChunkLoadPending = true;
        const initProm = (typeof comp.initForRuleset === 'function')
          ? comp.initForRuleset(rsId, { indexOnly: true })
          : comp.initIndex();
        initProm.then((ok) => {
          _classChunkLoadPending = false;
          if (ok === false) return;
          if (typeof comp.getActiveRuleset === 'function' && comp.getActiveRuleset() !== rsId) return;
          if (typeof comp.isIndexReady === 'function' && !comp.isIndexReady()) return;
          ensureClassSplatChunks();
        }).catch(() => { _classChunkLoadPending = false; });
        return;
      }
      const lazy = typeof comp.getLazyChunkNames === 'function' ? comp.getLazyChunkNames() : [];
      const wanted = ['srd_classes_races.json', 'srd_classes_splat.json'];
      if (includeLegacyFeats()) wanted.push('srd_classes_legacy.json');
      const missing = wanted.filter(n => !comp.isChunkLoaded(n) && (n === 'srd_classes_races.json' || lazy.includes(n)));
      if (missing.length === 0) return;
      _classChunkLoadPending = true;
      Promise.all(missing.map(n => comp.ensureChunkLoaded(n))).then(() => {
        _classChunkLoadPending = false;
        refreshOpenClassLists();
      }).catch(() => { _classChunkLoadPending = false; });
    }

    function refreshOpenClassLists() {
      if (window.CalmModals && typeof window.CalmModals.refreshLevelUpModal === 'function') {
        window.CalmModals.refreshLevelUpModal();
      }
    }

    // 3.0 / licensed classes stay out of the class pickers while the setting is off, unless the character already has levels in one.
    function isClassHiddenByEdition(cName, def) {
      if (!def || !LEGACY_FEAT_EDITIONS.has(def.edition) || includeLegacyFeats()) return false;
      const key = String(cName || '').toLowerCase();
      const prog = (typeof character !== 'undefined' && character && Array.isArray(character.levelProgression)) ? character.levelProgression : [];
      return !prog.some(r => r && String(r.className || '').toLowerCase() === key);
    }


    function getCombinedFeatCatalog(includeInvocations = false) {
      ensureFeatSplatChunks();
      const srdReady = Boolean(typeof window !== 'undefined' && window.SrdCompendium && window.SrdCompendium._ready);
      const loadedCnt = (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getLoadedEntryCount === 'function') ? window.SrdCompendium.getLoadedEntryCount() : 0;
      const loadedRev = (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getLoadedRev === 'function') ? window.SrdCompendium.getLoadedRev() : 0;
      const dbLen = (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) ? masterDb.length : 0;
      const customEntLen = (typeof character !== 'undefined' && character && character.customEntries && typeof character.customEntries === 'object') ? Object.keys(character.customEntries).length : 0;
      const cacheKey = `${srdReady ? 1 : 0}_${loadedCnt}_${loadedRev}_${(typeof window !== 'undefined' && window._srdCatalogVersion) || 0}_${dbLen}_${customEntLen}_${(typeof window !== 'undefined' && window._customClassCacheVer) || 0}_${(typeof window !== 'undefined' && window._featCatalogCacheVer) || 0}_${includeLegacyFeats() ? 1 : 0}_${_featChunkCatalogVer}`;
      if (_cachedFeatCatalogKey === cacheKey) {
        if (includeInvocations && _cachedFeatCatalogWithInv) return _cachedFeatCatalogWithInv;
        if (!includeInvocations && _cachedFeatCatalogNoInv) return _cachedFeatCatalogNoInv;
      } else {
        _cachedFeatCatalogNoInv = null;
        _cachedFeatCatalogWithInv = null;
        _cachedFeatCatalogKey = cacheKey;
      }

      const map = new Map();
      const skipPlaceholders = new Set([
        'weapon proficiency (no weapon selected)',
        'spell focus (no spell school selected)',
        'greater spell focus (no spell school selected)',
        'skill focus (not set)',
        'improved natural attack (no weapon set)'
      ]);
      const allInvs = (typeof getAllWarlockInvocations === 'function') ? getAllWarlockInvocations() : [];
      const invocationByName = new Map();
      allInvs.forEach(inv => {
        if (inv && inv.name) {
          invocationByName.set(inv.name.toLowerCase().trim(), inv);
        }
      });

      // 1. Canonical V2 SrdCompendium (464 SRD Feats, UA Flaws & Homebrew with structured prerequisites)
      if (typeof window !== 'undefined' && window.SrdCompendium && window.SrdCompendium._ready) {
        const showLegacyEditions = includeLegacyFeats();
        window.SrdCompendium.getAllLoaded(['Feat', 'Flaw', 'Homebrew', 'Special Ability']).forEach(f => {
          if (!f || !f.name) return;
          const isLegacyEdition = LEGACY_FEAT_EDITIONS.has(f.edition);
          // 3.0 / licensed feats stay out of the catalog unless the user turned the filter on (even if the chunk is in memory)
          if (isLegacyEdition && !showLegacyEditions) return;
          let k = f.name.toLowerCase().trim();
          if (!k || skipPlaceholders.has(k)) return;
          if (f.category === 'Warlock Invocation' || invocationByName.has(k)) return;
          // Same-name different feat (e.g. PHB II vs epic Two-Weapon Rend, or a 3.0 reprint): never overwrite the
          // entry already listed; list this one under its book-qualified alias, or "Name (Book)" for 3.0/licensed.
          let displayName = f.name;
          // Only imported (edition-tagged) records use this rule; core records keep their previous last-wins behaviour.
          if (f.edition && map.has(k) && map.get(k).id !== f.id) {
            const bookName = String(f.source || '').replace(/\s*p\.?\s*\d+.*$/i, '').trim();
            if (Array.isArray(f.aliases) && f.aliases[0]) displayName = f.aliases[0];
            else if (isLegacyEdition && bookName) displayName = `${f.name} (${bookName})`;
            else return;
            k = displayName.toLowerCase().trim();
            if (map.has(k)) return;
          }
          const isBoonType = (f.type === 'Homebrew' || f.type === 'Special Ability' || f.category === 'Homebrew' || (f.id && String(f.id).startsWith('pack_')));
          map.set(k, {
            ...f,
            name: displayName,
            category: f.category || (f.type === 'Homebrew' ? 'Homebrew' : (f.type === 'Special Ability' ? 'Special Ability' : 'General')),
            prereq: _prereqText(f) || (isBoonType && f.requires && Array.isArray(f.requires.feats) ? f.requires.feats.join(', ') : '-'),
            benefit: f.shortDescription || f.benefit || f.text || f.description || '',
            prereqStruct: f.prereqStruct || {}
          });
        });
      }
      // 2. Fallback from SrdCompendium.getAllLoaded() while core feat chunk is not yet loaded
      if (!(typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.isChunkLoaded === 'function' && window.SrdCompendium.isChunkLoaded('srd_feats.json')) && typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function') {
        window.SrdCompendium.getAllLoaded().filter(i => i && (i.type === 'Feat' || i.type === 'Flaw')).forEach(f => {
          const k = (f.name || '').toLowerCase().trim();
          if (k && !skipPlaceholders.has(k) && f.category !== 'Warlock Invocation' && !invocationByName.has(k)) {
            const existing = map.get(k);
            const fPrereq = _prereqText(f);
            if (!existing) {
              map.set(k, { ...f, prereq: fPrereq || '-' });
            } else if ((!existing.prereq || existing.prereq === '-') && fPrereq && fPrereq !== '-') {
              existing.prereq = fPrereq;
              existing.prerequisites = fPrereq;
            }
          }
        });
      }
      // 2.5. Canonical V2 Splatbook / ToB Feats from RuleMaster.canonicalDictionary
      if (typeof window !== 'undefined' && window.RuleMaster && window.RuleMaster.canonicalDictionary) {
        Object.values(window.RuleMaster.canonicalDictionary).forEach(f => {
          if (!f || typeof f !== 'object' || !f.name) return;
          if (f.type !== 'Feat' && f.type !== 'Flaw') return;
          const k = f.name.toLowerCase().trim();
          if (!k || skipPlaceholders.has(k) || map.has(k)) return;
          map.set(k, {
            ...f,
            prereq: _prereqText(f) || '-',
            benefit: f.shortDescription || f.benefit || f.text || f.description || '',
            prereqStruct: f.prereqStruct || {}
          });
        });
      }
      (masterDb || []).forEach(m => {
        if (!m || !m.name) return;
        const nameStr = String(m.name).trim();
        const key = nameStr.toLowerCase();
        if (!key || skipPlaceholders.has(key)) return;

        // STRICT FILTER: Exclude equipment child items, attachments, gems, socketed enhancements, and secondary powers
        const isChildItem = m.isChild === true 
          || (m.parent && m.parent !== '-' && m.parent !== '')
          || nameStr.startsWith('↳') 
          || nameStr.includes('↳')
          || (m.role && m.role.toLowerCase().includes('secondary power'));
        if (isChildItem) return;

        // Exclude parent equipment items (items that go into body slots or physical gear)
        const isEquipSlot = m.slot && m.slot !== 'None' && m.slot !== '-' && m.slot !== '';
        if (isEquipSlot) return;

        const t = (m.type || '').toLowerCase();
        // Exclude physical equipment types and item-only active powers
        if (['weapon', 'armor', 'shield', 'ring', 'wondrous item', 'potion', 'scroll', 'wand', 'staff', 'active power'].includes(t)) {
          return;
        }

        // Strict Warlock Invocation check (even if saved in masterDb with lost category)
        const isInv = m.category === 'Warlock Invocation' || invocationByName.has(key);
        if (isInv && !includeInvocations) return;

        if (t === 'feat' || t === 'special ability' || t === 'dm grant' || t === 'homebrew' || t === 'flaw' || t === 'racial trait' || t === 'trait' || t === 'skill trick' || (!t && String(m.blueprint || '').toLowerCase() === 'feat')) {
          const existingCanonical = map.get(key);
          if (existingCanonical) {
            // Preserve canonical SRD prerequisites, category, scope, and fighter bonus flag, while merging user custom R8.6 repeatability/tags!
            if (!existingCanonical.benefit && (m.shortDescription || m.benefit || m.description)) {
              existingCanonical.benefit = m.shortDescription || m.benefit || m.description;
            }
            if (m.maxRanks !== undefined) existingCanonical.maxRanks = m.maxRanks;
            if (m.stackable !== undefined) existingCanonical.stackable = m.stackable;
            if (m.targetRepeatable !== undefined) existingCanonical.targetRepeatable = m.targetRepeatable;
            if (Array.isArray(m.featTags) && m.featTags.length > 0) existingCanonical.featTags = m.featTags;
            if (m.isFighterBonusFeat === true) existingCanonical.isFighterBonusFeat = true;
            return;
          }
          // A picked instance of a canonical @Choice feat (e.g. "Exotic Weapon Proficiency (Jovar)" saved under
          // id feat-exotic-weapon-proficiency) is character data, not a catalog definition: the canonical feat owns the choice.
          const baseKey = key.replace(/\s*\([^)]*\)\s*$/, '').trim();
          const canonicalBase = baseKey !== key ? map.get(baseKey) : null;
          if (canonicalBase && ((m.id && canonicalBase.id === m.id) || m.chosenOption || m.choice)) return;
          const canonicalInv = invocationByName.get(key);
          const isKnownFlaw = t === 'flaw' || String(m.category || '').toLowerCase() === 'flaw' || Boolean(m.ruleFlags && m.ruleFlags.isFlaw) || Number(m.slotDiff) > 0;
          map.set(key, {
            ...m,
            name: m.name,
            type: isKnownFlaw ? 'Flaw' : (m.type || 'Feat'),
            category: isInv
              ? 'Warlock Invocation'
              : (t === 'special ability' ? 'Special Ability' : ((t === 'dm grant' || t === 'homebrew') ? 'Homebrew' : (isKnownFlaw ? 'Flaw' : (m.category || 'General')))),
            slotDiff: isKnownFlaw ? (Number(m.slotDiff) || 1) : (m.slotDiff || 0),
            prereq: (canonicalInv ? (_prereqText(canonicalInv) || `Warlock Level ${canonicalInv.minLevel || 1}`) : null) || _prereqText(m) || '-',
            source: m.source || 'Master DB',
            benefit: m.shortDescription || m.benefit || m.text || m.description || ''
          });
        }
      });
      if (typeof character !== 'undefined' && character && character.customEntries && typeof character.customEntries === 'object') {
        Object.values(character.customEntries).forEach(ce => {
          if (!ce || !ce.name) return;
          const tLow = String(ce.type || '').toLowerCase();
          const bpLow = String(ce.blueprint || '').toLowerCase();
          if (bpLow !== 'feat' && !['feat', 'flaw', 'homebrew', 'special ability', 'racial trait', 'trait', 'skill trick'].includes(tLow)) return;
          const k = String(ce.name).toLowerCase().trim();
          if (!k || skipPlaceholders.has(k)) return;
          const isKnownFlaw = Boolean(ce.drawback || tLow === 'flaw' || String(ce.category || '').toLowerCase() === 'flaw' || (ce.ruleFlags && ce.ruleFlags.isFlaw) || Number(ce.slotDiff) > 0);
          const prev = map.get(k) || {};
          map.set(k, {
            ...prev,
            ...ce,
            name: ce.name,
            type: isKnownFlaw ? 'Flaw' : (ce.type || prev.type || 'Feat'),
            category: isKnownFlaw ? 'Flaw' : (ce.category || prev.category || 'General'),
            slotDiff: isKnownFlaw ? (Number(ce.slotDiff) || 1) : (ce.slotDiff ?? prev.slotDiff ?? 0),
            prereq: _prereqText(ce) || _prereqText(prev) || '-',
            benefit: ce.shortDescription || ce.benefit || ce.text || ce.description || prev.benefit || ''
          });
        });
      }
      if (includeInvocations) {
        allInvs.forEach(inv => {
          const k = (inv.name || '').toLowerCase().trim();
          if (k && !map.has(k)) {
            map.set(k, {
              ...inv,
              category: 'Warlock Invocation',
              prereq: _prereqText(inv) || (`Warlock Level ${inv.minLevel || 1}`)
            });
          }
        });
      }
      const showLegacy = includeLegacyFeats();
      const resultArr = Array.from(map.values()).filter(f => showLegacy || !LEGACY_FEAT_EDITIONS.has(f && f.edition));
      if (includeInvocations) {
        _cachedFeatCatalogWithInv = resultArr;
      } else {
        _cachedFeatCatalogNoInv = resultArr;
      }
      return resultArr;
    }

    function openFeatPickerModal(forLevelUp = false) {
      if (window.CalmModals && typeof window.CalmModals.openFeatPickerModal === 'function') {
        window.CalmModals.openFeatPickerModal({ levelIdx: null, category: null, locked: null, forLevelUp: Boolean(forLevelUp) });
      }
    }

    function learnFeatObject(entry) {
      if (!entry || !entry.name) return;
      const clean = entry.name.toLowerCase().trim();
      const parenMatch = String(entry.name || '').match(/\(([^)]+)\)\s*$/);
      const resolvedChoiceVal = entry.chosenOption || entry.choice || (Array.isArray(entry.choices) && entry.choices[0]?.value) || (parenMatch ? parenMatch[1].trim() : '');
      const clonedChoices = Array.isArray(entry.choices)
        ? JSON.parse(JSON.stringify(entry.choices)).map((ch, idx) => (idx === 0 && resolvedChoiceVal) ? { ...ch, value: resolvedChoiceVal } : ch)
        : [];
      const v2Extras = {
        ...(entry.id ? { id: entry.id } : {}),
        ...(entry.blueprint ? { blueprint: entry.blueprint } : {}),
        schemaVersion: 3,
        ...(entry.action ? { action: entry.action } : {}),
        ...(entry.actionType ? { actionType: entry.actionType } : {}),
        ...(entry.range ? { range: entry.range } : {}),
        ...(entry.save ? { save: entry.save } : {}),
        ...(entry.dcFormula ? { dcFormula: entry.dcFormula } : {}),
        ...(entry.recharge ? { recharge: entry.recharge } : {}),
        ...(entry.rechargeDice ? { rechargeDice: entry.rechargeDice } : {}),
        ...(entry.pack ? { pack: JSON.parse(JSON.stringify(entry.pack)) } : {}),
        ...(entry.requires ? { requires: JSON.parse(JSON.stringify(entry.requires)) } : {}),
        effects: Array.isArray(entry.effects) ? JSON.parse(JSON.stringify(entry.effects)) : [],
        powers: Array.isArray(entry.powers) ? JSON.parse(JSON.stringify(entry.powers)) : [],
        defenses: Array.isArray(entry.defenses) ? JSON.parse(JSON.stringify(entry.defenses)) : [],
        resources: Array.isArray(entry.resources) ? JSON.parse(JSON.stringify(entry.resources)) : [],
        modes: Array.isArray(entry.modes) ? JSON.parse(JSON.stringify(entry.modes)) : [],
        grants: Array.isArray(entry.grants) ? JSON.parse(JSON.stringify(entry.grants)) : [],
        choices: clonedChoices,
        ...(resolvedChoiceVal ? { choice: resolvedChoiceVal, chosenOption: resolvedChoiceVal } : {}),
        ruleFlags: entry.ruleFlags ? JSON.parse(JSON.stringify(entry.ruleFlags)) : {},
        tacticalBadges: Array.isArray(entry.tacticalBadges) ? JSON.parse(JSON.stringify(entry.tacticalBadges)) : []
      };

      if ((entry.category || '').toLowerCase() === 'special ability') {
        if (!Array.isArray(character.specialAbilities)) character.specialAbilities = [];
        const existingIdx = character.specialAbilities.findIndex(a => (typeof a === 'string' ? a : a.name).toLowerCase().trim() === clean);
        const saPayload = {
          ...v2Extras,
          name: entry.name,
          type: entry.type || 'Special Ability',
          source: entry.source || 'D&D 3.5e',
          category: 'Special Ability',
          benefit: entry.benefit || ''
        };
        if (existingIdx === -1) {
          character.specialAbilities.push(saPayload);
        } else {
          character.specialAbilities[existingIdx] = typeof character.specialAbilities[existingIdx] === 'object'
            ? { ...character.specialAbilities[existingIdx], ...saPayload }
            : saPayload;
        }
      } else {
        if (!Array.isArray(character.feats)) character.feats = [];
        const exists = character.feats.some(f => (typeof f === 'string' ? f : f.name).toLowerCase().trim() === clean);
        if (!exists) {
          character.feats.push({
            ...v2Extras,
            name: entry.name,
            source: entry.source || 'D&D 3.5e',
            category: entry.category || 'General',
            benefit: entry.benefit || ''
          });
          // Toughness immediate +3 HP support
          if (clean === 'toughness' && character.hp) {
            if (character.hp.baseMax === undefined) character.hp.baseMax = (Number(character.hp.max) || 44) - (Number(character.hp.conBonusHp) || 0);
            character.hp.baseMax = (Number(character.hp.baseMax) || 0) + 3;
            character.hp.max = (Number(character.hp.baseMax) || 0) + (Number(character.hp.conBonusHp) || 0);
            character.hp.current = (Number(character.hp.current) || 0) + 3;
          }
        }
      }

      // Also ensure it is present in Master DB for universal reference
      if (Array.isArray(masterDb)) {
        const inDb = masterDb.some(m => (m.name || '').toLowerCase().trim() === clean);
        if (!inDb) {
          masterDb.push({
            ...v2Extras,
            name: entry.name,
            type: (entry.category === 'Special Ability') ? 'Special Ability' : 'Feat',
            slot: 'None',
            prereq: entry.prereq || '-',
            source: entry.source || 'D&D 3.5e',
            benefit: entry.benefit || '',
            description: entry.description || entry.benefit || '',
            bonusType: 'Untyped',
            role: (entry.category === 'Special Ability') ? 'Offense / Special Ability' : 'Offense / Feat'
          });
        }
      }
    }

    function updateQuickFeatTargetSelector() {}

    let isQuickFeatTargetLocked = false;
    let activeQuickFeatTargetSlot = null;
    let activeQuickFeatSlotContract = null;
    let _clericDomainDmOverride = false;


    const CANONICAL_UA_FLAW_NAMES = new Set([
      'feeble', 'frail', 'inattentive', 'meager fortitude', 'murky-eyed',
      'noncombatant', 'pathetic', 'poor reflexes', 'shaky', 'slow',
      'unreactive', 'vulnerable'
    ]);

    function isFlawFeatString(fStr) {
      const str = String(fStr || '');
      if (str.includes('[Flaw Bonus]')) return false;
      if (str.includes('[Flaw]') || str.includes('Flaw:')) return true;
      const rawName = str.replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/, '').trim().toLowerCase();
      if (!rawName) return false;
      if (CANONICAL_UA_FLAW_NAMES.has(rawName)) return true;
      if (Array.isArray(masterDb)) {
        const m = masterDb.find(e => (e.name || '').toLowerCase().trim() === rawName);
        if (m && (String(m.type || '').toLowerCase() === 'flaw' || String(m.category || '').toLowerCase() === 'flaw' || Number(m.slotDiff) === 1 || m.ruleFlags?.isFlaw)) {
          return true;
        }
      }
      return false;
    }

    function isFlawFeat(f) {
      if (!f) return false;
      if (typeof f === 'string') return isFlawFeatString(f);
      const name = String(f.name || '').trim().toLowerCase();
      const rawName = name.replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/, '').trim();
      if (CANONICAL_UA_FLAW_NAMES.has(name) || CANONICAL_UA_FLAW_NAMES.has(rawName)) return true;
      const cat = String(f.category || '').toLowerCase();
      const type = String(f.type || '').toLowerCase();
      if (cat === 'flaw' || type === 'flaw' || name.startsWith('flaw:')) return true;
      if (f.ruleFlags && f.ruleFlags.isFlaw) return true;
      if (Number(f.slotDiff) === 1 && (cat === 'flaw' || type === 'flaw')) return true;
      return false;
    }

    // UA character traits (UA p.86) and Complete Scoundrel skill tricks (CSc p.83) are kept in the level feat
    // lists as "🧬 [Trait] Name" / "💪 [Skill Trick] Name"; they never consume a feat slot.
    const TRAIT_OPTION_TYPES = ['Trait', 'Skill Trick'];
    function getFeatOptionKind(fStr) {
      const s = String(fStr || '');
      if (s.includes('[Trait]')) return 'Trait';
      if (s.includes('[Skill Trick]')) return 'Skill Trick';
      return null;
    }

    // Fighter bonus feat list membership. An explicit isFighterBonusFeat (true/false) is authoritative for the heroic
    // list; category/tag fallback only applies to legacy entries without the flag. Epic fighter bonus feats
    // (fighterBonusFeatTier: 'epic', ELH p.11-12) are offered only for a slot gained at character level 21 or higher.
    function isFighterBonusFeatEntry(f, slotCharLevel) {
      if (!f) return false;
      if (f.isFighterBonusFeat === true) return true;
      if (f.fighterBonusFeatTier === 'epic') return (Number(slotCharLevel) || 0) >= 21;
      if (f.isFighterBonusFeat === false) return false;
      const tagged = Array.isArray(f.featTags) && f.featTags.some(t => String(t).toLowerCase() === 'fighter bonus');
      return f.category === 'Fighter' || f.category === 'Fighter Bonus' || f.category === 'Martial' || tagged;
    }

    function filterFeatsByBonusContract(combined, slotContract, slotCharLevel) {
      const list = Array.isArray(combined) ? combined : [];
      const fighterMatch = f => isFighterBonusFeatEntry(f, slotCharLevel);
      if (slotContract && slotContract.mode === 'exact_choices') {
        const choiceSet = new Set(slotContract.choices.map(c => c.toLowerCase()));
        const baseList = list.filter(f => choiceSet.has((f.name || '').toLowerCase()));
        // If any exact choices are missing from combined catalog, synthesize them cleanly
        slotContract.choices.forEach(cName => {
          if (!baseList.some(item => (item.name || '').toLowerCase() === cName.toLowerCase())) {
            baseList.push({
              name: cName,
              category: 'Class Bonus Feat',
              type: 'Feat',
              prereq: 'RAW Class Exemption',
              benefit: `${cName} (Official D&D 3.5e RAW class bonus feat).`,
              source: 'PHB'
            });
          }
        });
        return baseList;
      }
      if (slotContract && slotContract.mode === 'epic_pool') {
        const choiceIdSet = new Set((slotContract.choiceList || []).map(id => String(id).toLowerCase()));
        const incTags = new Set((slotContract.includeTags || []).map(t => String(t).toLowerCase()));
        const baseList = list.filter(f => {
          if (!f) return false;
          const fid = String(f.id || '').toLowerCase();
          if (fid && choiceIdSet.has(fid)) return true;
          if (incTags.has('isfighterbonusfeat') && fighterMatch(f)) return true;
          const c = String(f.category || f.type || '').toLowerCase();
          if (c && incTags.has(c)) return true;
          if (Array.isArray(f.featTags) && f.featTags.some(t => incTags.has(String(t).toLowerCase()))) return true;
          if (Array.isArray(f.tags) && f.tags.some(t => incTags.has(String(t).toLowerCase()))) return true;
          return false;
        });
        return baseList.length > 0 ? baseList : list.filter(f => f && (f.category === 'Epic' || f.isEpic));
      }
      if (slotContract && slotContract.mode === 'category') {
        const allowedCats = new Set((slotContract.categories || []).map(c => c.toLowerCase()));
        const allowedNames = new Set((slotContract.allowFeats || []).map(n => n.toLowerCase()));
        return list.filter(f => {
          const c = (f.category || f.type || '').toLowerCase();
          const n = (f.name || '').toLowerCase();
          const tagMatched = Array.isArray(f.featTags) && f.featTags.some(t => allowedCats.has(String(t).toLowerCase()));
          const fighterMatched = (allowedCats.has('fighter') || allowedCats.has('fighter bonus')) && fighterMatch(f);
          return allowedCats.has(c) || allowedNames.has(n) || tagMatched || fighterMatched;
        });
      }
      return list.filter(fighterMatch);
    }

    function openQuickFeatPickerForLevel(levelIdx, preferredCategory = null, isTargetLocked = null) {
      if (window.CalmModals && typeof window.CalmModals.openFeatPickerModal === 'function') {
        window.CalmModals.openFeatPickerModal({
          levelIdx: (levelIdx === null || levelIdx === undefined) ? null : (Number(levelIdx) || 0),
          category: preferredCategory || null,
          locked: (isTargetLocked === null || isTargetLocked === undefined) ? null : Boolean(isTargetLocked)
        });
      }
    }

    function closeQuickLevelFeatModal() {
      if (typeof activeQuickLevelIndex !== 'undefined') activeQuickLevelIndex = null;
    }

    async function confirmQuickLevelFeat(explicitFeatName = null, opts = null) {
      const resolvedIdx = (opts && opts.levelIdx !== undefined && opts.levelIdx !== null)
        ? Number(opts.levelIdx)
        : (typeof activeQuickLevelIndex !== 'undefined' ? activeQuickLevelIndex : null);
      if (resolvedIdx === null || resolvedIdx === undefined || Number.isNaN(resolvedIdx)) {
        console.warn("No valid level selected!");
        return false;
      }
      // The trait confirmation below awaits the player; closing the quick-feat modal resets this
      // shared state, so everything after that await uses these values from the start of the call.
      const quickLevelIndexAtStart = resolvedIdx;
      const quickTargetLockedAtStart = isQuickFeatTargetLocked;
      const quickTargetSlotAtStart = activeQuickFeatTargetSlot;
      if (!Array.isArray(character.levelProgression)) {
        character.levelProgression = [];
      }
      if (!character.levelProgression[quickLevelIndexAtStart]) {
        character.levelProgression[quickLevelIndexAtStart] = {
          level: Number(quickLevelIndexAtStart) + 1,
          className: (character.classes ? character.classes.split(' ')[0] : 'Fighter'),
          hd: 'd10',
          hpGain: 10,
          feats: [],
          specialAbilities: [],
          active: true
        };
      }
      let featName = String(explicitFeatName || '').trim();
      if (!featName) {
        console.warn("Please enter a feat or ability name!");
        return false;
      }

      const strippedBaseName = featName.replace(/\(.*?\)/g, '').trim();
      const parenTargetMatch = featName.match(/\(([^)]+)\)\s*$/);
      const chosenTargetVal = (parenTargetMatch && parenTargetMatch[1] && !/^(?:ex|su|sp|na|3\.0e)$/i.test(parenTargetMatch[1].trim()))
        ? parenTargetMatch[1].trim()
        : '';

      // Standardize name formatting (case, punctuation, Homebrew syntax) before saving
      const initialCatHint = (opts && opts.category) || 'Regular Feat';
      const initialBenefitHint = String((opts && opts.benefit) || '').trim();
      const preSynthesizedBoon = synthesizeHomebrewFromQuery(featName, initialBenefitHint, initialCatHint);
      if (preSynthesizedBoon && preSynthesizedBoon.name) {
        featName = preSynthesizedBoon.name;
        window._lastQuickFeatAiV2Entry = preSynthesizedBoon;
      } else if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.standardizeName === 'function') {
        const exactCat = getCombinedFeatCatalog(true).find(f => (f.name || '').toLowerCase().trim() === featName.toLowerCase().trim())
          || findTraitOptionByName(featName);
        const baseCat = !exactCat && chosenTargetVal
          ? (getCombinedFeatCatalog(true).find(f => (f.name || '').toLowerCase().trim() === strippedBaseName.toLowerCase()) || findTraitOptionByName(strippedBaseName))
          : null;
        if (exactCat && exactCat.name) {
          featName = exactCat.name;
        } else if (baseCat && baseCat.name) {
          featName = `${baseCat.name} (${chosenTargetVal})`;
        } else {
          featName = RuleMaster.standardizeName(featName, initialCatHint);
        }
      }

      // Defensive RAW duplicate check — allow assigning an unassigned/orphaned feats[] entry to a level row!
      const pEvalConfirm = (typeof checkFeatPrerequisites === 'function')
        ? checkFeatPrerequisites({ name: featName }, 0, quickLevelIndexAtStart)
        : null;
      const normProgName = (s) => String(s || '')
        .replace(/^[^a-zA-Z0-9\[]+/, '')
        .replace(/^\[[^\]]+\]\s*/g, '')
        .replace(/\s*\(Invocation\)\s*$/i, '')
        .trim()
        .toLowerCase();
      const targetNorm = normProgName(featName);
      const isAssignedToAnyLevel = Array.isArray(character.levelProgression) && character.levelProgression.some((lr) =>
        lr && (
          (Array.isArray(lr.feats) && lr.feats.some((f) => normProgName(f) === targetNorm)) ||
          (Array.isArray(lr.specialAbilities) && lr.specialAbilities.some((a) => normProgName(a) === targetNorm))
        )
      );
      if (pEvalConfirm && pEvalConfirm.isAlreadyTaken && isAssignedToAnyLevel) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            title: 'Duplicate Feat Blocked',
            desc: pEvalConfirm.alreadyKnownReason || `You already possess the "${featName}" feat.`,
            type: 'warning'
          });
        } else {
          console.warn(pEvalConfirm.alreadyKnownReason || `You already possess the "${featName}" feat.`);
        }
        return false;
      }

      let category = initialCatHint;
      let benefit = initialBenefitHint;

      let catalogMatch = getCombinedFeatCatalog(true).find(f => (f.name || '').toLowerCase().trim() === featName.toLowerCase().trim())
        || (chosenTargetVal ? getCombinedFeatCatalog(true).find(f => (f.name || '').toLowerCase().trim() === strippedBaseName.toLowerCase()) : null);
      if ((catalogMatch && isFlawFeat(catalogMatch)) || CANONICAL_UA_FLAW_NAMES.has(featName.toLowerCase().trim()) || CANONICAL_UA_FLAW_NAMES.has(strippedBaseName.toLowerCase())) {
        category = 'Flaw';
      }
      // UA traits / skill tricks: use their own record, and file a picked trait or trick under its own category
      const traitOptionMatch = (TRAIT_OPTION_TYPES.includes(category) || (!catalogMatch && category === 'Regular Feat'))
        ? (findTraitOptionByName(featName) || (chosenTargetVal ? findTraitOptionByName(strippedBaseName) : null))
        : null;
      if (traitOptionMatch) {
        catalogMatch = traitOptionMatch;
        category = traitOptionMatch.type;
      }

      if (TRAIT_OPTION_TYPES.includes(category)) {
        const prog = character.levelProgression || [];
        const rowLevel = Number(quickLevelIndexAtStart) + 1;
        const countKind = rows => rows.reduce((n, r) => n + ((r && Array.isArray(r.feats)) ? r.feats.filter(f => getFeatOptionKind(f) === category).length : 0), 0);
        const blockWith = (title, desc) => {
          if (typeof showDiceTopToast === 'function') showDiceTopToast({ icon: '⚠️', title, desc, type: 'warning' });
        };
        const _tpRs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
          ? RuleEngine.getActiveRuleset(character, { allowNull: true })
          : null;
        const _tpIsPf1 = Boolean(_tpRs && _tpRs.id === 'pf1');
        if (category === 'Trait') {
          const _drRules = _tpRs?.drawbackRules || { maxCount: 2, extraTraitSlots: 0 };
          const drawbackCnt = prog.reduce((acc, lRow) => acc + ((lRow && Array.isArray(lRow.feats)) ? lRow.feats.filter(f => isFlawFeatString(f)).length : 0), 0);
          const extraFromDrawback = (_drRules.extraTraitSlots && drawbackCnt > 0) ? Math.min(drawbackCnt, _drRules.maxCount || 1) * _drRules.extraTraitSlots : 0;
          const maxTraits = Math.max(1, Number(_tpRs?.traitRules?.maxDefault) || 2) + extraFromDrawback;
          if (countKind(prog) >= maxTraits) {
            blockWith(_tpIsPf1 ? `Maximum ${maxTraits} Character Traits (PF1e RAW)` : `Maximum ${maxTraits} Character Traits (3.5e RAW)`, _tpIsPf1 ? `Per PF1e APG, a character can have at most ${maxTraits} traits.` : 'Per Unearthed Arcana (p. 86), a character can have at most two traits.');
            return false;
          }
          const traitConfirmMsg = _tpIsPf1
            ? `⚠️ Per PF1e APG, traits are chosen at 1st level. Adding a trait after 1st level requires GM approval.\n\nAdd the trait "${featName}" at level ${rowLevel}?`
            : `⚠️ Per Unearthed Arcana (p. 86), traits are chosen at 1st level. Adding a trait after 1st level requires DM approval.\n\nAdd the trait "${featName}" at level ${rowLevel}?`;
          if (rowLevel > 1 && !(await DnDUI.confirm(traitConfirmMsg))) {
            return false;
          }
        } else {
          if (_tpIsPf1) {
            blockWith('Skill Tricks Unavailable (PF1e)', 'Skill Tricks are a D&D 3.5e option and are not used in Pathfinder 1e.');
            return false;
          }
          // Complete Scoundrel p.83: one skill trick per level; total skill tricks cannot exceed half the character level (rounded up)
          const rowTricks = (prog[quickLevelIndexAtStart] && Array.isArray(prog[quickLevelIndexAtStart].feats))
            ? prog[quickLevelIndexAtStart].feats.filter(f => getFeatOptionKind(f) === 'Skill Trick').length
            : 0;
          if (rowTricks >= 1) {
            blockWith('One Skill Trick per Level (3.5e RAW)', `Per Complete Scoundrel (p. 83), you cannot learn more than one skill trick at level ${rowLevel}.`);
            return false;
          }
          const trickCap = Math.ceil(rowLevel / 2);
          const totalCap = Math.ceil(Math.max(rowLevel, prog.length) / 2);
          if (countKind(prog.slice(0, rowLevel)) + 1 > trickCap || countKind(prog) + 1 > totalCap) {
            blockWith('Skill Trick Limit Reached (3.5e RAW)', `Per Complete Scoundrel (p. 83), total skill tricks cannot exceed one-half your character level, rounded up (${trickCap} at level ${rowLevel}).`);
            return false;
          }
          const trickEval = (typeof checkFeatPrerequisites === 'function') ? checkFeatPrerequisites(catalogMatch || { name: featName }, 0, quickLevelIndexAtStart) : null;
          if (trickEval && !trickEval.allMet) {
            blockWith('Prerequisites Not Met', `Prerequisites not met for "${featName}" (${trickEval.rawPrereq || 'Missing Prerequisite'}).`);
            return false;
          }
          // Costs 2 skill points: informative warning only (same as skill ranks over budget)
          const isMergedSkills = character.settings?.mergeSkills !== false;
          const trickTotalPts = calculateTotalSkillPoints(character);
          const trickSpentPts = calculateSpentSkillPoints(character, isMergedSkills);
          if (trickTotalPts > 0 && trickSpentPts + 2 > trickTotalPts && typeof showDiceTopToast === 'function') {
            showDiceTopToast({
              icon: '⚠️',
              title: 'Skill Point Budget Exceeded',
              breakdown: `A skill trick costs 2 skill points (Complete Scoundrel p.83). Official budget: ${trickTotalPts} (Spent: ${trickSpentPts + 2}).`,
              total: `+${trickSpentPts + 2 - trickTotalPts}`
            });
          }
        }
      }

      if (category === 'Flaw') {
        const _flRs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
          ? RuleEngine.getActiveRuleset(character, { allowNull: true })
          : null;
        const _drRules = _flRs?.drawbackRules || { kind: 'flaw', maxCount: 2, grantsBonusFeat: true, extraTraitSlots: 0 };
        const _flIsDrawback = _drRules.kind === 'drawback';
        const _flMax = Math.max(1, Number(_drRules.maxCount) || 2);
        const totalFlaws = (character.levelProgression || []).reduce((acc, lRow) => {
          return acc + ((lRow && Array.isArray(lRow.feats)) ? lRow.feats.filter(f => isFlawFeatString(f)).length : 0);
        }, 0);
        if (totalFlaws >= _flMax) {
          if (typeof showDiceTopToast === 'function') {
            showDiceTopToast({
              icon: '⚠️',
              title: _flIsDrawback ? `Maximum ${_flMax} Drawback Reached (PF1e RAW)` : `Maximum ${_flMax} Flaws Reached (3.5e RAW)`,
              desc: _flIsDrawback ? 'Per PF1e Ultimate Campaign (p. 64), a character may select at most one Drawback.' : 'Per Unearthed Arcana (p. 91), a character may select at most two Character Flaws.'
            });
          }
          return false;
        }
      }

      const isInvEntry = (typeof getAllWarlockInvocations === 'function')
        ? getAllWarlockInvocations().some(i => (i.name || '').toLowerCase() === featName.toLowerCase())
        : false;
      if (isInvEntry && category !== 'Warlock Invocation' && category !== 'Homebrew') {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            title: 'Warlock Invocation Restricted',
            desc: `"${featName}" is a Warlock Invocation and cannot be selected in a Human Bonus Feat, Standard Feat, Flaw Bonus Feat, or Class Bonus Feat slot.`,
            type: 'warning'
          });
        }
        return false;
      }
      if (category !== 'Homebrew' && category !== 'Flaw' && pEvalConfirm && !pEvalConfirm.allMet) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            title: 'Prerequisites Not Met',
            desc: `Prerequisites not met for "${featName}" (${pEvalConfirm.rawPrereq || 'Missing Prerequisite'}).`,
            type: 'warning'
          });
        }
        return false;
      }

      const targetLvlIdx = quickLevelIndexAtStart;
      const row = character.levelProgression[targetLvlIdx];
      if (!row) return false;
      if (!Array.isArray(row.feats)) row.feats = [];
      if (!Array.isArray(row.specialAbilities)) row.specialAbilities = [];

      const isExtraAddition = !quickTargetLockedAtStart || !quickTargetSlotAtStart;
      let prefix = '';
      if (category === 'Class Bonus Feat') prefix = isExtraAddition ? '⚔️ [Extra Bonus] ' : '⚔️ [Bonus] ';
      else if (category === 'Homebrew') prefix = '🌟 [Homebrew] ';
      else if (category === 'Flaw') prefix = '⚠️ [Flaw] ';
      else if (category === 'Flaw Bonus Feat') prefix = '🎖️ [Flaw Bonus] ';
      else if (category === 'Racial Trait') prefix = isExtraAddition ? '🧬 [Extra Racial] ' : '🧬 [Racial] ';
      else if (category === 'Special Ability') prefix = '✨ ';
      else if (category === 'Warlock Invocation') prefix = isExtraAddition ? '🔮 [Extra Invocation] ' : '🔮 [Invocation] ';
      else if (category === 'Trait') prefix = '🧬 [Trait] ';
      else if (category === 'Skill Trick') prefix = '💪 [Skill Trick] ';
      else prefix = isExtraAddition ? '🎖️ [Extra] ' : '🎖️ ';

      // Resolve structured V2 stat-block / AI cached / synthesized boon metadata for ANY category (including Special Ability!)
      const structuredParsed = (typeof RuleMaster !== 'undefined' && typeof RuleMaster.parseStructuredAbilityStatBlock === 'function')
        ? RuleMaster.parseStructuredAbilityStatBlock(featName, benefit, category)
        : null;
      if (structuredParsed && structuredParsed.name) {
        featName = structuredParsed.name;
        if (!benefit || benefit.includes('\n') || /\bdc\s*[:=]/i.test(benefit)) {
          benefit = structuredParsed.benefit || benefit;
        }
      }
      const formattedName = `${prefix}${featName}`;
      const synthesizedBoon = synthesizeHomebrewFromQuery(featName, benefit, category);
      const aiCached = (window._lastQuickFeatAiV2Entry && (window._lastQuickFeatAiV2Entry.name || '').toLowerCase().trim() === featName.toLowerCase().trim())
        ? window._lastQuickFeatAiV2Entry
        : null;
      const v2SourceObj = structuredParsed || aiCached || catalogMatch || synthesizedBoon || null;

      const resolvedEffects = (catalogMatch && Array.isArray(catalogMatch.effects) && catalogMatch.effects.length > 0)
        ? JSON.parse(JSON.stringify(catalogMatch.effects))
        : (v2SourceObj && Array.isArray(v2SourceObj.effects) && v2SourceObj.effects.length > 0
            ? JSON.parse(JSON.stringify(v2SourceObj.effects))
            : []);
      const resolvedTacticalBadges = (catalogMatch && Array.isArray(catalogMatch.tacticalBadges) && catalogMatch.tacticalBadges.length > 0)
        ? JSON.parse(JSON.stringify(catalogMatch.tacticalBadges))
        : (v2SourceObj && Array.isArray(v2SourceObj.tacticalBadges) && v2SourceObj.tacticalBadges.length > 0
            ? JSON.parse(JSON.stringify(v2SourceObj.tacticalBadges))
            : []);
      const resolvedExtras = {
        ...(v2SourceObj?.id ? { id: v2SourceObj.id } : {}),
        schemaVersion: 3,
        ...(v2SourceObj?.action ? { action: v2SourceObj.action } : {}),
        ...(v2SourceObj?.actionType ? { actionType: v2SourceObj.actionType } : {}),
        ...(v2SourceObj?.range ? { range: v2SourceObj.range } : {}),
        ...(v2SourceObj?.save ? { save: v2SourceObj.save } : {}),
        ...(v2SourceObj?.dcFormula ? { dcFormula: v2SourceObj.dcFormula } : {}),
        ...(v2SourceObj?.recharge ? { recharge: v2SourceObj.recharge } : {}),
        ...(v2SourceObj?.rechargeDice ? { rechargeDice: v2SourceObj.rechargeDice } : {}),
        ...(v2SourceObj?.ruleFlags ? { ruleFlags: JSON.parse(JSON.stringify(v2SourceObj.ruleFlags)) } : {}),
        ...(v2SourceObj?.pack ? { pack: JSON.parse(JSON.stringify(v2SourceObj.pack)) } : {}),
        ...(v2SourceObj?.requires ? { requires: JSON.parse(JSON.stringify(v2SourceObj.requires)) } : {}),
        ...(Array.isArray(v2SourceObj?.powers) && v2SourceObj.powers.length > 0 ? { powers: JSON.parse(JSON.stringify(v2SourceObj.powers)) } : {}),
        ...(Array.isArray(v2SourceObj?.defenses) && v2SourceObj.defenses.length > 0 ? { defenses: JSON.parse(JSON.stringify(v2SourceObj.defenses)) } : {}),
        ...(Array.isArray(v2SourceObj?.resources) && v2SourceObj.resources.length > 0 ? { resources: JSON.parse(JSON.stringify(v2SourceObj.resources)) } : {}),
        ...(Array.isArray(v2SourceObj?.modes) && v2SourceObj.modes.length > 0 ? { modes: JSON.parse(JSON.stringify(v2SourceObj.modes)) } : {}),
        ...(Array.isArray(v2SourceObj?.grants) && v2SourceObj.grants.length > 0 ? { grants: JSON.parse(JSON.stringify(v2SourceObj.grants)) } : {}),
        ...(Array.isArray(v2SourceObj?.choices) && v2SourceObj.choices.length > 0 ? {
          choices: (() => {
            const cArr = JSON.parse(JSON.stringify(v2SourceObj.choices));
            if (chosenTargetVal && cArr[0]) cArr[0].value = chosenTargetVal;
            return cArr;
          })()
        } : {}),
        ...(chosenTargetVal ? { choice: chosenTargetVal, chosenOption: chosenTargetVal } : {}),
        ...(catalogMatch?.slotDiff !== undefined ? { slotDiff: catalogMatch.slotDiff } : {}),
        effects: resolvedEffects,
        tacticalBadges: resolvedTacticalBadges
      };

      let saPayload = null;
      let featEntryPayload = null;
      if (category === 'Special Ability') {
        saPayload = {
          ...resolvedExtras,
          name: featName,
          type: v2SourceObj?.type || 'Special Ability',
          category: 'Special Ability',
          benefit: benefit || v2SourceObj?.benefit || '',
          source: `Level ${row.level} (${row.className})`
        };
      } else if (category === 'Warlock Invocation') {
        saPayload = {
          ...resolvedExtras,
          name: `${featName} (Invocation)`,
          category: 'Warlock Invocation',
          benefit: benefit,
          source: `Level ${row.level} (Warlock Boon)`
        };
        featEntryPayload = {
          ...resolvedExtras,
          name: featName,
          category: 'Warlock Invocation',
          benefit: benefit,
          source: `Level ${row.level} (Warlock Boon)`
        };
      } else {
        featEntryPayload = {
          ...resolvedExtras,
          name: featName,
          type: (category === 'Flaw' || TRAIT_OPTION_TYPES.includes(category)) ? category : 'Feat',
          category: category,
          benefit: benefit || (catalogMatch ? catalogMatch.benefit : (v2SourceObj ? v2SourceObj.benefit : '')),
          source: TRAIT_OPTION_TYPES.includes(category)
            ? (catalogMatch?.source || (category === 'Trait' ? 'Unearthed Arcana p.86' : 'Complete Scoundrel p.83'))
            : category === 'Flaw'
            ? (catalogMatch?.source || 'Unearthed Arcana, page 91')
            : (category === 'Flaw Bonus Feat' ? `Level ${row.level} (Flaw Bonus Feat)` : (category === 'Homebrew' ? `Level ${row.level} (Homebrew)` : `Level ${row.level} (${row.className})`))
        };
      }

      let customDbEntry = null;
      let customDbUpdateOnly = false;
      // A choice instance ('Exotic Weapon Proficiency (Jovar)') of a canonical feat stays on the character
      // (feats[] keeps choice/chosenOption); it must not be written to the catalog as a separate fixed feat.
      const isChoiceOfCanonical = Boolean(chosenTargetVal && catalogMatch && (catalogMatch.name || '').toLowerCase().trim() === strippedBaseName.toLowerCase());
      if (Array.isArray(masterDb) && !isChoiceOfCanonical) {
        const clean = featName.toLowerCase().trim();
        const existingDbIdx = masterDb.findIndex(m => m && (m.name || '').toLowerCase().trim() === clean);
        if (existingDbIdx >= 0) {
          customDbUpdateOnly = true;
          customDbEntry = {
            ...masterDb[existingDbIdx],
            schemaVersion: 3,
            ...(resolvedEffects.length > 0 && (!Array.isArray(masterDb[existingDbIdx].effects) || masterDb[existingDbIdx].effects.length === 0) ? { effects: resolvedEffects } : {}),
            ...(resolvedExtras.save ? { save: resolvedExtras.save } : {}),
            ...(resolvedExtras.dcFormula ? { dcFormula: resolvedExtras.dcFormula } : {}),
            ...(resolvedExtras.range ? { range: resolvedExtras.range } : {}),
            ...(resolvedExtras.recharge ? { recharge: resolvedExtras.recharge } : {}),
            ...(resolvedExtras.rechargeDice ? { rechargeDice: resolvedExtras.rechargeDice } : {}),
            ...(benefit ? { benefit: benefit, description: benefit } : {})
          };
        } else {
          const inCanonical = Boolean(traitOptionMatch) || getCombinedFeatCatalog(true).some(f => (f.name || '').toLowerCase().trim() === clean);
          if (!inCanonical) {
            customDbEntry = {
              ...resolvedExtras,
              id: resolvedExtras.id || ('feat_' + clean.replace(/[^a-z0-9]+/g, '_')),
              name: featName,
              type: (category === 'Special Ability') ? 'Special Ability' : (category === 'Flaw' ? 'Flaw' : 'Feat'),
              category: category,
              slot: 'None',
              slotDiff: category === 'Flaw' ? 1 : 0,
              prereq: (pEvalConfirm && pEvalConfirm.rawPrereq) ? pEvalConfirm.rawPrereq : '-',
              source: category === 'Homebrew' ? `Level ${row.level} (Homebrew)` : `Level ${row.level} (${row.className})`,
              benefit: benefit || (v2SourceObj ? v2SourceObj.benefit : ''),
              description: benefit || (v2SourceObj ? v2SourceObj.benefit : '')
            };
          }
        }
      }

      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'progression/addFeat',
          payload: {
            levelIndex: targetLvlIdx,
            category: category,
            featName: featName,
            featString: formattedName,
            clearExistingFlawName: category === 'Flaw' ? featName : null,
            specialAbilityObj: saPayload,
            featObj: featEntryPayload,
            isToughness: featName.toLowerCase() === 'toughness',
            customDbEntry: customDbEntry,
            customDbUpdateOnly: customDbUpdateOnly
          },
          meta: { label: `Add ${category}: ${featName} (Lv.${row.level})` }
        });
      } else {
        if (category === 'Special Ability') {
          row.specialAbilities.push(formattedName);
          if (!Array.isArray(character.specialAbilities)) character.specialAbilities = [];
          const existingSaIdx = character.specialAbilities.findIndex(a => (typeof a === 'string' ? a : a.name).toLowerCase().trim() === featName.toLowerCase().trim());
          if (existingSaIdx === -1) {
            character.specialAbilities.push(saPayload);
          } else {
            character.specialAbilities[existingSaIdx] = typeof character.specialAbilities[existingSaIdx] === 'object'
              ? { ...character.specialAbilities[existingSaIdx], ...saPayload }
              : saPayload;
          }
        } else if (category === 'Warlock Invocation') {
          row.feats.push(formattedName);
          if (!Array.isArray(character.specialAbilities)) character.specialAbilities = [];
          if (!character.specialAbilities.some(a => (typeof a === 'string' ? a : a.name).toLowerCase().trim() === featName.toLowerCase())) {
            character.specialAbilities.push(saPayload);
          }
          if (!Array.isArray(character.feats)) character.feats = [];
          if (!character.feats.some(f => (typeof f === 'string' ? f : f.name).toLowerCase().trim() === featName.toLowerCase())) {
            character.feats.push(featEntryPayload);
          }
        } else {
          if (category === 'Flaw') {
            row.feats = row.feats.filter(fStr => {
              const raw = String(fStr || '').replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/, '').trim().toLowerCase();
              return raw !== featName.toLowerCase().trim();
            });
          }
          row.feats.push(formattedName);
          if (!Array.isArray(character.feats)) character.feats = [];
          const existingIdx = character.feats.findIndex(f => (typeof f === 'string' ? f : f.name).toLowerCase().trim() === featName.toLowerCase().trim());
          if (existingIdx === -1) {
            character.feats.push(featEntryPayload);
            if (featName.toLowerCase() === 'toughness' && character.hp) {
              if (character.hp.baseMax === undefined) character.hp.baseMax = (Number(character.hp.max) || 44) - (Number(character.hp.conBonusHp) || 0);
              character.hp.baseMax = (Number(character.hp.baseMax) || 0) + 3;
              character.hp.max = (Number(character.hp.baseMax) || 0) + (Number(character.hp.conBonusHp) || 0);
              character.hp.current = (Number(character.hp.current) || 0) + 3;
            }
          } else if (typeof character.feats[existingIdx] === 'object') {
            character.feats[existingIdx] = { ...character.feats[existingIdx], ...featEntryPayload };
          }
        }
        if (customDbEntry && Array.isArray(masterDb)) {
          const clean = featName.toLowerCase().trim();
          const exDbIdx = masterDb.findIndex(m => m && (m.name || '').toLowerCase().trim() === clean);
          if (exDbIdx >= 0) masterDb[exDbIdx] = customDbEntry;
          else if (!customDbUpdateOnly) masterDb.push(customDbEntry);
        }
      }

      closeQuickLevelFeatModal();
      recalculateCharacterClassSummary();
      saveStateToStorage(true);
      renderLevelProgression();
      renderAll();

      if (category === 'Flaw') {
        const _flPostRs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
          ? RuleEngine.getActiveRuleset(character, { allowNull: true })
          : null;
        const _grantsFeat = _flPostRs?.drawbackRules?.grantsBonusFeat !== false;
        if (_grantsFeat) {
          // D&D 3.5e RAW (Unearthed Arcana p.91): Selecting a Flaw immediately grants +1 Bonus Feat!
          if (typeof showDiceTopToast === 'function') {
            showDiceTopToast({
              icon: '🎖️',
              title: `Flaw Taken: ${featName} (+1 Bonus Feat Unlocked)`,
              desc: 'Per D&D 3.5e Unearthed Arcana (p. 91), select your bonus feat now!'
            });
          }
          setTimeout(() => {
            openQuickFeatPickerForLevel(targetLvlIdx, 'Flaw Bonus Feat', true);
          }, 120);
        } else if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: '✨',
            title: `Drawback Taken: ${featName} (+1 Extra Trait Slot)`,
            desc: 'Per PF1e Ultimate Campaign (p. 64), your Drawback unlocks 1 extra Trait slot (max 3).'
          });
        }
      }
      return true;
    }

    function synthesizeHomebrewFromQuery(queryStr, benefitStr = '', categoryHint = '') {
      const q = String(queryStr || '').trim();
      const b = String(benefitStr || '').trim();
      if (!q && !b) return null;

      // Guard: Never hijack named weapons/armor/magic items or proper-titled "Boon of ..." entries
      const hasExplicitHomebrewPrefix = /^(?:homebrew|boon|grant|dm\s*grant)\s*[:,]/i.test(q);
      if (!hasExplicitHomebrewPrefix && /\b(?:shield|armor|plate|mail|leather|sword|longsword|greatsword|bow|longbow|shortbow|axe|mace|hammer|dagger|spear|staff|wand|rod|ring|cloak|boots|belt|amulet|bracers|gloves|helm|goggles|necklace|periapt|mantle|darkwood|mithral|adamantine|cold\s+iron|arrow\s+deflection)\b/i.test(q)) {
        return null;
      }
      if (/^boon\s+of\b/i.test(q) && !/^[+-]\d+/i.test(q)) {
        return null;
      }

      // 0. Check if input is a Structured Ability / Breath Weapon / SLA Stat Block first!
      if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.parseStructuredAbilityStatBlock === 'function') {
        const structuredAbility = RuleMaster.parseStructuredAbilityStatBlock(q, b, categoryHint);
        if (structuredAbility && structuredAbility.name) {
          return structuredAbility;
        }
      }

      const combined = `${q} ${b}`;
      // Guard: Never mis-parse damage dice (4d8), Save DCs (DC:10+lvl+Con), or Recharge timers as a flat numeric stat boon
      if (/\b\d+d\d+\b/i.test(combined) || /\bdc\s*[:=]/i.test(combined) || /\b(?:recharge|cooldown)\b/i.test(combined)) {
        return null;
      }
      // Guard: Never hijack multi-line, multi-sentence, level-directive, custom-titled, or complex percentage/defensive prose
      if (/\r|\n/.test(q)) return null;
      if (/\b(?:at\s+(?:lvl|level)\s*\d+|add\s+(?:a|an)\s+(?:boon|feat|power))\b/i.test(q) || /[.!?]\s+\S/.test(q)) return null;
      if (/%|\b(?:percent|less\s+damage|half\s+damage|double\s+damage|reduce[sd]?\s+(?:all\s+)?damage|area\s+effects?|resist(?:ance)?|immun(?:e|ity)|evasion|mettle|concealment|miss\s+chance|fast\s+healing|regeneration|damage\s+reduction|spell\s+resistance|per\s+day|\/day|per\s+encounter|when|while|whenever|against|instead\s+of)\b/i.test(combined)) {
        return null;
      }
      const colonHeaderM = q.match(/^([^:]{2,64}):/);
      if (colonHeaderM && !/^(?:homebrew|dm\s*grant|boon|grant|skill|stat|ability|save|feat)(?:\s*,\s*(?:skill|stat|ability|save))?$/i.test(colonHeaderM[1].trim())) {
        return null;
      }

      const isExplicitBoon = categoryHint === 'Homebrew'
        || /\b(homebrew|boon|grant)\b/i.test(q)
        || /\bskill\s*:/i.test(q)
        || /^[+-]\d+\s+[a-z]/i.test(q)
        || /([+-]?\d+)\s*(?:\/|\bper\b|\bevery\b)\s*(\d+)?\s*(?:lvl|level|cl)s?\b/i.test(combined);
      if (!isExplicitBoon) return null;

      // Detect level-scaling pattern (e.g. "+2 +1/4lvl", "+2 + 1 per 4 levels", "+1/2 lvl")
      let baseVal = null;
      let scaleNumer = 0;
      let scaleDenom = 0;
      const dualScaleMatch = combined.match(/([+-]?\d+)\s*(?:[+,]\s*|\s+)([+-]?\d+)\s*(?:\/|\bper\b|\bevery\b)\s*(\d+)?\s*(?:lvl|level|cl)s?\b/i);
      const singleScaleMatch = !dualScaleMatch
        ? combined.match(/([+-]?\d+)\s*(?:\/|\bper\b|\bevery\b)\s*(\d+)?\s*(?:lvl|level|cl)s?\b/i)
        : null;

      if (dualScaleMatch) {
        baseVal = parseInt(dualScaleMatch[1], 10) || 0;
        scaleNumer = parseInt(dualScaleMatch[2], 10) || 1;
        scaleDenom = Math.max(1, parseInt(dualScaleMatch[3], 10) || 1);
      } else if (singleScaleMatch) {
        const beforePart = combined.slice(0, singleScaleMatch.index);
        const leadingNum = beforePart.match(/([+-]?\d+)\s*$/);
        if (leadingNum) {
          baseVal = parseInt(leadingNum[1], 10) || 0;
        } else {
          baseVal = 0;
        }
        scaleNumer = parseInt(singleScaleMatch[1], 10) || 1;
        scaleDenom = Math.max(1, parseInt(singleScaleMatch[2], 10) || 1);
      }

      const stripNonBonusNums = (s) => String(s || '').replace(/(?:%\s*\d+|\d+\s*%|\b(?:lvl|level|lv|cl|hd|cr)\s*\d+)\b/gi, ' ');
      const signedMatch = q.match(/([+-]\s*\d+)/) || b.match(/([+-]\s*\d+)/);
      const numMatch = signedMatch || stripNonBonusNums(q).match(/(\d+)/) || stripNonBonusNums(b).match(/(\d+)/);
      const val = baseVal !== null ? baseVal : (numMatch ? (parseInt(numMatch[1].replace(/\s+/g, ''), 10) || 4) : 4);
      const hasScaling = scaleNumer !== 0 && scaleDenom > 0;
      const scaleTermExpr = hasScaling
        ? (scaleDenom === 1
            ? (Math.abs(scaleNumer) === 1 ? '@level' : `${Math.abs(scaleNumer)} * @level`)
            : (Math.abs(scaleNumer) === 1 ? `floor(@level / ${scaleDenom})` : `${Math.abs(scaleNumer)} * floor(@level / ${scaleDenom})`))
        : '';
      const scaleSignOp = scaleNumer < 0 ? '-' : '+';
      const formulaStr = hasScaling
        ? (val !== 0 ? `${val} ${scaleSignOp} ${scaleTermExpr}` : (scaleNumer < 0 ? `-${scaleTermExpr}` : scaleTermExpr))
        : undefined;
      const scaleLabelPart = hasScaling
        ? `${scaleNumer >= 0 ? '+' : ''}${scaleNumer}/${scaleDenom > 1 ? scaleDenom + ' ' : ''}Lvl`
        : '';
      const signStr = hasScaling
        ? (val !== 0 ? `${val >= 0 ? '+' + val : val} (${scaleLabelPart})` : `${scaleLabelPart}`)
        : (val >= 0 ? `+${val}` : `${val}`);
      const benefitDesc = hasScaling
        ? (val !== 0
            ? `${val >= 0 ? '+' + val : val} base bonus, plus ${scaleNumer >= 0 ? '+' + scaleNumer : scaleNumer} per ${scaleDenom > 1 ? scaleDenom + ' character levels' : 'character level'}`
            : `${scaleNumer >= 0 ? '+' + scaleNumer : scaleNumer} per ${scaleDenom > 1 ? scaleDenom + ' character levels' : 'character level'}`)
        : signStr;

      const buildEffectObj = (targetKey, btype = 'Untyped') => (
        formulaStr
          ? { type: 'stat', targets: [targetKey], mode: 'formula', formula: formulaStr, btype }
          : { type: 'stat', targets: [targetKey], mode: 'flat', value: val, btype }
      );

      const _boonRs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
        ? RuleEngine.getActiveRuleset(typeof character !== 'undefined' ? character : null, { allowNull: true })
        : null;
      const skillList = (_boonRs && Array.isArray(_boonRs.skills) ? _boonRs.skills : []).map((skPair) => {
        const label = String(skPair[0] || '').trim();
        const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
        const esc = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*');
        const rx = slug === 'gather_information' ? /\bgather\s*info(rmation)?\b/i
          : (slug === 'use_magic_device' ? /\b(use\s*magic\s*device|umd)\b/i : new RegExp('\\b' + esc + '\\b', 'i'));
        return { slug, label, rx };
      });

      const statMap = [
        { target: 'ability.str', label: 'Strength', rx: /\b(str|strength)\b/i },
        { target: 'ability.dex', label: 'Dexterity', rx: /\b(dex|dexterity)\b/i },
        { target: 'ability.con', label: 'Constitution', rx: /\b(con|constitution)\b/i },
        { target: 'ability.int', label: 'Intelligence', rx: /\b(int|intelligence)\b/i },
        { target: 'ability.wis', label: 'Wisdom', rx: /\b(wis|wisdom)\b/i },
        { target: 'ability.cha', label: 'Charisma', rx: /\b(cha|charisma)\b/i },
        { target: 'save.fort', label: 'Fortitude Save', rx: /\bfort(itude)?\b/i },
        { target: 'save.ref', label: 'Reflex Save', rx: /\bref(lex)?\b/i },
        { target: 'save.will', label: 'Will Save', rx: /\bwill(\s*save)?\b/i },
        { target: 'save.all', label: 'All Saving Throws', rx: /\ball\s*saves\b/i },
        { target: 'initiative', label: 'Initiative', rx: /\binit(iative)?\b/i },
        { target: 'ac.natural', label: 'Natural Armor AC', btype: 'Natural Armor', rx: /\b(natural\s*armor(\s*ac)?|nat\.?\s*ac|nat\.?\s*armor)\b/i },
        { target: 'ac.deflection', label: 'Deflection AC', btype: 'Deflection', rx: /\b(deflection(\s*ac)?|defl\.?\s*ac)\b/i },
        { target: 'ac.dodge', label: 'Dodge AC', btype: 'Dodge', rx: /\bdodge(\s*ac)?\b/i },
        { target: 'ac', label: 'Armor Class (AC)', rx: /\b(armor\s*class|ac)\b/i },
        { target: 'attack.all', label: 'Attack Rolls', rx: /\b(attack(\s*rolls?)?|atk)\b/i },
        { target: 'damage.all', label: 'Weapon Damage', rx: /\b(damage(\s*rolls?)?|dmg)\b/i },
        { target: 'hp', label: 'Hit Points (HP)', rx: /\b(hit\s*points|hp)\b/i },
        { target: 'casterLevel', label: 'Caster Level (CL)', rx: /\b(caster\s*level|cl)\b/i }
      ];

      // Multi-target guard: never silently drop a second skill/stat target
      const matchedSkills = skillList.filter(sk => sk.rx.test(combined));
      const matchedStatsRaw = statMap.filter(st => st.rx.test(combined));
      const hasTypedAcMatch = matchedStatsRaw.some(st => st.target === 'ac.natural' || st.target === 'ac.deflection' || st.target === 'ac.dodge');
      const matchedStats = hasTypedAcMatch ? matchedStatsRaw.filter(st => st.target !== 'ac') : matchedStatsRaw;
      const distinctTargetCount = new Set([
        ...matchedSkills.map(sk => `skill.${sk.slug}`),
        ...matchedStats.map(st => st.target)
      ]).size;
      if (distinctTargetCount > 1) return null;

      if (matchedSkills.length === 1) {
        const sk = matchedSkills[0];
        return {
          schemaVersion: 3,
          blueprint: 'feat',
          id: `boon_skill_${sk.slug}_${Math.abs(val)}${hasScaling ? '_scale_' + scaleDenom : ''}`,
          name: `Homebrew: ${sk.label} (${signStr})`,
          type: 'Feat',
          category: 'Homebrew',
          prereq: '-',
          source: 'Homebrew / Campaign Grant',
          benefit: b || `Grants ${benefitDesc} on ${sk.label} skill checks (Homebrew).`,
          description: b || `Grants ${benefitDesc} on ${sk.label} skill checks (Homebrew).`,
          effects: [buildEffectObj(`skill.${sk.slug}`, 'Untyped')]
        };
      }

      if (matchedStats.length === 1 && !/=/.test(q)) {
        const st = matchedStats[0];
        return {
          schemaVersion: 3,
          blueprint: 'feat',
          id: `boon_${st.target.replace(/\./g, '_')}_${Math.abs(val)}${hasScaling ? '_scale_' + scaleDenom : ''}`,
          name: `Homebrew: ${st.label} (${signStr})`,
          type: 'Feat',
          category: 'Homebrew',
          prereq: '-',
          source: 'Homebrew / Campaign Grant',
          benefit: b || `Grants ${benefitDesc} to ${st.label} (Homebrew).`,
          description: b || `Grants ${benefitDesc} to ${st.label} (Homebrew).`,
          effects: [buildEffectObj(st.target, st.btype || 'Untyped')]
        };
      }

      return null;
    }
    window.synthesizeHomebrewFromQuery = synthesizeHomebrewFromQuery;


    // ====================================================
      // ⬆️ LEVEL UP WIZARD & LEVEL PLANNING (1-30) FUNCTIONS
    // ====================================================
    // â¬†ï¸ LEVEL UP WIZARD & LEVEL PLANNING (1-30) FUNCTIONS
    // ====================================================
      let levelUpModalFeatSlots = [];
      let activeFeatPickerSlotIndex = 0;
      let activeLevelUpFeatSearchSlot = null;
      let levelUpFeatSearchFilters = {};
      let levelUpFeatSearchQueries = {};

      /**
       * D&D 3.5e RAW Feat Prerequisite Engine
       * Evaluates prospective BAB, ability scores (including Level Up +1 stat increase),
       * known feats (character feats, active progression, earlier slots in current level up),
       * caster level, and skill ranks in a fully parametric manner.
       */

    // ====================================================
    // ⚔️ D&D 3.5e RAW FEAT DUPLICATE & RETAKE VALIDATION
    // ====================================================
    const UNLIMITED_REPEATABLE_FEATS = new Set([
      'toughness',
      'extra turning',
      'improved natural armor'
    ]);

    const TARGETED_REPEATABLE_FEATS = new Set([
      'weapon focus',
      'greater weapon focus',
      'epic weapon focus',
      'weapon specialization',
      'greater weapon specialization',
      'epic weapon specialization',
      'chosen weapon specialization',
      'improved critical',
      'power critical',
      'weapon supremacy',
      'exotic weapon proficiency',
      'martial weapon proficiency',
      'simple weapon proficiency',
      'rapid reload',
      'improved natural attack',
      'spell focus',
      'greater spell focus',
      'epic spell focus',
      'skill focus',
      'epic skill focus',
      'energy resistance',
      'energy substitution',
      'privileged energy',
      'shield specialization',
      'armor specialization',
      'extra spell',
      'extra slot',
      'extra invocation'
    ]);

    function cleanFeatNameString(str) {
      if (!str) return '';
      return String(str).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim();
    }

    let _prereqTurnCache = new Map();
    let _prereqTurnClearScheduled = false;
    function _getPrereqTurnBucket(key) {
      if (!_prereqTurnClearScheduled) {
        _prereqTurnClearScheduled = true;
        Promise.resolve().then(() => {
          _prereqTurnCache.clear();
          _prereqTurnClearScheduled = false;
        });
      }
      return _prereqTurnCache.get(key);
    }

    function isFeatAlreadyTakenByCharacter(featName, excludeContext = {}) {
      if (!featName) return { isTaken: false, reason: '' };

      const cleanCandidate = cleanFeatNameString(featName);
      const candBase = cleanCandidate.replace(/\(.*?\)/g, '').trim().toLowerCase();
      const candFull = cleanCandidate.toLowerCase();
      const hasParens = cleanCandidate.includes('(') && cleanCandidate.includes(')');

      // 1. Unlimited repeatable feats (e.g. Toughness, Extra Turning)
      if (UNLIMITED_REPEATABLE_FEATS.has(candBase)) {
        return { isTaken: false, reason: '' };
      }

      // 2. Collect all taken feats across build (memoized per synchronous turn)
      const takenKey = `taken_${excludeContext.levelIdx ?? 'none'}_${excludeContext.featIdx ?? 'none'}_${excludeContext.slotIdx ?? 'none'}`;
      let cachedSets = _getPrereqTurnBucket(takenKey);
      if (!cachedSets) {
        const takenFullSet = new Set();
        const takenBaseSet = new Set();
        const takenBaseCounts = new Map();
        const recordTaken = (c) => {
          const full = c.toLowerCase();
          const base = c.replace(/\(.*?\)/g, '').trim().toLowerCase();
          takenFullSet.add(full);
          takenBaseSet.add(base);
          takenBaseCounts.set(base, (takenBaseCounts.get(base) || 0) + 1);
        };

        // From character.feats
        if (typeof character !== 'undefined' && Array.isArray(character.feats)) {
          character.feats.forEach(f => {
            const raw = typeof f === 'string' ? f : (f?.name || '');
            const c = cleanFeatNameString(raw);
            if (!c || c.startsWith('+1 Stat') || c.includes('Stat:') || c.includes('Primary CL')) return;
            recordTaken(c);
          });
        }

        // Feats granted by data (race / template / class feature / item) cannot be taken a second time
        if (typeof character !== 'undefined' && typeof RuleEngine !== 'undefined' && typeof RuleEngine.getGrantedFeatList === 'function') {
          RuleEngine.getGrantedFeatList(character).forEach(gf => {
            const c = cleanFeatNameString(gf.name || '');
            if (c) recordTaken(c);
          });
        }

        // From character.levelProgression
        if (typeof character !== 'undefined' && Array.isArray(character.levelProgression)) {
          character.levelProgression.forEach((lvl, lIdx) => {
            if (!lvl || lvl.active === false || !Array.isArray(lvl.feats)) return;
            lvl.feats.forEach((fStr, fIdx) => {
              if (excludeContext.levelIdx !== undefined && excludeContext.levelIdx === lIdx && excludeContext.featIdx !== undefined && excludeContext.featIdx === fIdx) {
                return;
              }
              const c = cleanFeatNameString(fStr);
              if (!c || c.startsWith('+1 Stat') || c.includes('Stat:') || c.includes('Primary CL') || c.includes('Caster Lvl')) return;
              recordTaken(c);
            });
          });
        }

        // From Level-Up Wizard active slots
        if (typeof levelUpModalFeatSlots !== 'undefined' && Array.isArray(levelUpModalFeatSlots)) {
          levelUpModalFeatSlots.forEach((slot, sIdx) => {
            if (excludeContext.slotIdx !== undefined && excludeContext.slotIdx === sIdx) return;
            const c = cleanFeatNameString(slot.name || '');
            if (!c) return;
            recordTaken(c);
          });
        }
        cachedSets = { takenFullSet, takenBaseSet, takenBaseCounts };
        _prereqTurnCache.set(takenKey, cachedSets);
      }
      const { takenFullSet, takenBaseSet, takenBaseCounts } = cachedSets;

      // 2.5. Lookup custom R8.6 repeatability metadata from masterDb / catalog
      let customEntry = null;
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        customEntry = masterDb.find(m => {
          if (!m || !m.name) return false;
          const mLow = String(m.name).trim().toLowerCase();
          return mLow === candFull || mLow.replace(/\(.*?\)/g, '').trim() === candBase;
        }) || null;
      }

      // 3. Targeted repeatable feats (e.g. Weapon Focus, Spell Focus, or custom targetRepeatable)
      if (TARGETED_REPEATABLE_FEATS.has(candBase) || (customEntry && customEntry.targetRepeatable === true)) {
        if (hasParens) {
          if (takenFullSet.has(candFull)) {
            return {
              isTaken: true,
              reason: `Your character already has "${cleanCandidate}" (cannot be taken twice for the same target weapon/school).`
            };
          }
          return { isTaken: false, reason: '' };
        } else {
          // Generic targeted feat without target yet
          return { isTaken: false, reason: '' };
        }
      }

      // 3.5. Custom stackable / multi-rank feats (R8.6 maxRanks > 1 or stackable: true)
      if (customEntry && (Number(customEntry.maxRanks) > 1 || customEntry.stackable === true)) {
        const maxAllowed = Number(customEntry.maxRanks) > 1 ? Number(customEntry.maxRanks) : 20;
        const currentTaken = takenBaseCounts.get(candBase) || 0;
        if (currentTaken >= maxAllowed) {
          return {
            isTaken: true,
            reason: `Your character has already taken "${cleanCandidate}" the maximum number of times (${maxAllowed}x).`
          };
        }
        return { isTaken: false, reason: '' };
      }

      // 4. Standard non-repeatable feats
      if (takenBaseSet.has(candBase) || takenFullSet.has(candFull)) {
        return {
          isTaken: true,
          reason: `Your character already has "${cleanCandidate}" (per D&D 3.5e RAW, a non-stacking feat can only be taken once).`
        };
      }

      return { isTaken: false, reason: '' };
    }

      function checkFeatPrerequisites(feat, slotIdx = 0, targetLevelIdx = null, slotContractOverride = null) {
        if (!feat) return { hasPrereqs: false, allMet: true, checks: [], rawPrereq: '', isAlreadyKnownFromClass: false, alreadyKnownReason: '', isAlreadyTaken: false, alreadyKnownBadgeText: '' };

        // Hydrate full feat definition from catalog if only { name } was passed
        let resolvedFeat = feat;
        const featName = (feat.name || '').trim();
        if (!feat.prereq && !feat.prerequisites && !feat.category && featName) {
          const baseClean = featName.replace(/\(.*?\)/g, '').trim().toLowerCase();
          const catPool = getCombinedFeatCatalog(true);
          const match = catPool.find(f => (f.name || '').toLowerCase() === featName.toLowerCase()) || catPool.find(f => (f.name || '').toLowerCase() === baseClean);
          if (match) resolvedFeat = { ...match, ...feat, name: featName };
        }

        // Slot Contract RAW Prerequisite Bypass (e.g. Monk 1st/2nd/6th level bonus feats, Ranger combat style feats)
        const effContract = slotContractOverride || (typeof activeQuickFeatSlotContract !== 'undefined' ? activeQuickFeatSlotContract : null);
        if (effContract && effContract.bypassPrereqs === true) {
          const fn = featName.toLowerCase();
          if (Array.isArray(effContract.choices) && effContract.choices.some(c => c.toLowerCase() === fn || fn.includes(c.toLowerCase()))) {
            return {
              hasPrereqs: true,
              allMet: true,
              checks: [{ label: 'RAW Class Exemption', met: true, info: 'Granted without prerequisites per D&D 3.5e RAW class feature rules' }],
              rawPrereq: _prereqText(resolvedFeat) || '-',
              isAlreadyKnownFromClass: false,
              alreadyKnownReason: '',
              isAlreadyTaken: false,
              alreadyKnownBadgeText: ''
            };
          }
        }

        const featNameNorm = featName.toLowerCase().replace(/[^a-z0-9]/g, '');
        let isAlreadyKnownFromClass = false;
        let alreadyKnownReason = '';
        let isAlreadyTaken = false;

        // 1. Unified D&D 3.5e Proficiencies lookup via RuleEngine (memoized per turn)
        const profCacheKey = `prof_${targetLevelIdx ?? 'all'}`;
        let prof = _getPrereqTurnBucket(profCacheKey);
        if (!prof) {
          if (typeof RuleEngine !== 'undefined' && RuleEngine.getCharacterProficiencies) {
            prof = RuleEngine.getCharacterProficiencies(character, targetLevelIdx);
          } else {
            prof = {
              weapons: { simple: true, martial: false, exoticAll: false, specific: new Set() },
              armors: { light: true, medium: false, heavy: false },
              shields: { shield: false, tower: false }
            };
          }
          _prereqTurnCache.set(profCacheKey, prof);
        }

        if (featNameNorm.includes('armorproficiencyheavy') || featNameNorm.includes('heavyarmorproficiency')) {
          if (prof.armors.heavy) {
            isAlreadyKnownFromClass = true;
            alreadyKnownReason = 'Your character already has Heavy Armor Proficiency through class or existing feats.';
          }
        } else if (featNameNorm.includes('armorproficiencymedium') || featNameNorm.includes('mediumarmorproficiency')) {
          if (prof.armors.medium) {
            isAlreadyKnownFromClass = true;
            alreadyKnownReason = 'Your character already has Medium Armor Proficiency through class or existing feats.';
          }
        } else if (featNameNorm.includes('armorproficiencylight') || featNameNorm.includes('lightarmorproficiency')) {
          if (prof.armors.light) {
            isAlreadyKnownFromClass = true;
            alreadyKnownReason = 'Your character already has Light Armor Proficiency through class or existing feats.';
          }
        } else if (featNameNorm.includes('towershieldproficiency')) {
          if (prof.shields.tower) {
            isAlreadyKnownFromClass = true;
            alreadyKnownReason = 'Your character already has Tower Shield Proficiency through class or existing feats.';
          }
        } else if (featNameNorm.includes('shieldproficiency')) {
          if (prof.shields.shield || prof.shields.tower) {
            isAlreadyKnownFromClass = true;
            alreadyKnownReason = 'Your character already has Shield Proficiency through class or existing feats.';
          }
        } else if (featNameNorm.includes('martialweaponproficiency')) {
          const match = featName.match(/martial weapon proficiency\s*\((.*?)\)/i);
          if (match && match[1]) {
            const wep = match[1].toLowerCase().trim();
            if (prof.weapons.martial || prof.weapons.specific.has(wep)) {
              isAlreadyKnownFromClass = true;
              alreadyKnownReason = `Your character is already proficient with ${match[1]}.`;
            }
          } else if (prof.weapons.martial) {
            isAlreadyKnownFromClass = true;
            alreadyKnownReason = 'Your character is already proficient with all Martial Weapons through class.';
          }
        } else if (featNameNorm.includes('simpleweaponproficiency')) {
          if (prof.weapons.simple) {
            isAlreadyKnownFromClass = true;
            alreadyKnownReason = 'Your character is already proficient with all Simple Weapons through class.';
          }
        } else if (featNameNorm.includes('exoticweaponproficiency')) {
          const match = featName.match(/exotic weapon proficiency\s*\((.*?)\)/i);
          if (match && match[1]) {
            const wep = match[1].toLowerCase().trim();
            if (prof.weapons.exoticAll || prof.weapons.specific.has(wep)) {
              isAlreadyKnownFromClass = true;
              alreadyKnownReason = `Your character is already proficient with the exotic weapon ${match[1]}.`;
            }
          }
        }

        // 2. D&D 3.5e RAW Duplicate Feat Evaluation
        if (!isAlreadyKnownFromClass) {
          const takenCheck = isFeatAlreadyTakenByCharacter(featName, {
            slotIdx: (targetLevelIdx === null || targetLevelIdx === undefined) ? slotIdx : undefined,
            levelIdx: (targetLevelIdx !== null && targetLevelIdx !== undefined) ? targetLevelIdx : undefined
          });
          if (takenCheck.isTaken) {
            isAlreadyTaken = true;
            alreadyKnownReason = takenCheck.reason;
          }
        }

        const isAlreadyKnown = isAlreadyKnownFromClass || isAlreadyTaken;
        const alreadyKnownBadgeText = isAlreadyTaken
          ? '🔒 Already Owned'
          : (isAlreadyKnownFromClass ? '🔒 Class Proficiency (Owned)' : '');

        // 3. Determine effective rawPrereq (including implicit Metamagic / Caster Only / Warlock Invocation rules)
        let rawPrereq = _prereqText(resolvedFeat).trim();
        const catLow = String(resolvedFeat.category || '').toLowerCase();
        const scopeLow = String(resolvedFeat.scope || '').toLowerCase();
        const pStruct = resolvedFeat.prereqStruct || {};

        if (catLow === 'warlock invocation' && (!rawPrereq || rawPrereq === '-')) {
          rawPrereq = `Warlock Level ${resolvedFeat.minLevel || 1}`;
        } else if ((catLow === 'metamagic' || scopeLow === 'caster only' || pStruct.requiresSpellcasting) && (!rawPrereq || rawPrereq === '-' || rawPrereq.toLowerCase() === 'none')) {
          rawPrereq = 'Ability to cast spells';
        } else if (pStruct.requiresPsionics && (!rawPrereq || rawPrereq === '-' || rawPrereq.toLowerCase() === 'none')) {
          rawPrereq = 'Psionic ability (Manifester or Wild Talent)';
        }

        if (!rawPrereq || rawPrereq === '-' || rawPrereq.toLowerCase() === 'none') {
          return {
            hasPrereqs: false,
            allMet: true,
            checks: [],
            rawPrereq: '',
            isAlreadyKnownFromClass: isAlreadyKnown,
            isClassGranted: isAlreadyKnownFromClass,
            isAlreadyTaken,
            alreadyKnownReason,
            alreadyKnownBadgeText
          };
        }

        // 4-6. Compute Character Progression State up to targetLevelIdx (memoized per synchronous turn)
        const stateCacheKey = `state_${slotIdx}_${targetLevelIdx ?? 'wiz'}`;
        let charStateSnap = _getPrereqTurnBucket(stateCacheKey);
        if (!charStateSnap) {
          const isTableMode = (targetLevelIdx !== null && targetLevelIdx !== undefined);
          const prog = character.levelProgression || [];
          const allDefs = (typeof getAvailableClassDefs === 'function') ? getAvailableClassDefs() : {};
          const statKeys = (typeof STAT_KEYS !== 'undefined' && Array.isArray(STAT_KEYS)) ? STAT_KEYS.map(s => s.key) : ['str', 'dex', 'con', 'int', 'wis', 'cha'];

          let prospectiveBab = 0;
          let prospectiveBaseSaves = { fort: 0, ref: 0, will: 0 };
          let selectedClassName = '';
          let def = null;
          let prospectiveProg = [];
          const abilities = {};

          if (isTableMode) {
            const rowIdx = Math.max(0, Math.min(Number(targetLevelIdx), Math.max(0, prog.length - 1)));
            const targetRow = prog[rowIdx] || {};
            selectedClassName = targetRow.className || (character.classes?.split(' ')[0]) || 'Fighter';
            def = allDefs[selectedClassName] || (typeof RuleEngine !== 'undefined' && typeof RuleEngine._getClassDefsCache === 'function' ? RuleEngine._getClassDefsCache(character)[selectedClassName] : null) || { hd: 8, bab: 0.75, fort: 'poor', ref: 'poor', will: 'good', skills: 4 };

            prospectiveProg = prog.length > 0 ? prog.slice(0, rowIdx + 1).map(p => ({ ...p, active: true })) : [{ className: selectedClassName, hd: `d${def.hd || 8}`, hpGain: 0, active: true }];
            if (typeof RuleEngine !== 'undefined' && RuleEngine.calculateProgression) {
              const sys = character.settings?.babSaveSystem || character.settings?.progressionSystem || 'standard';
              const isHuman = _raceSkillBonus(character);
              const intMod = (typeof RuleEngine.getAbilityMod === 'function') ? RuleEngine.getAbilityMod(character.abilities?.int || 10) : Math.floor(((character.abilities?.int || 10) - 10) / 2);
              const calc = RuleEngine.calculateProgression(prospectiveProg, { system: sys, isHuman, intMod, character });
              prospectiveBab = Math.max(calc?.baseBab ?? 0, Number(targetRow.bab) || 0);
              prospectiveBaseSaves = {
                fort: Math.max(calc?.baseSaves?.fort ?? 0, Number(targetRow.fort) || 0),
                ref: Math.max(calc?.baseSaves?.ref ?? 0, Number(targetRow.ref) || 0),
                will: Math.max(calc?.baseSaves?.will ?? 0, Number(targetRow.will) || 0)
              };
            } else {
              prospectiveBab = Math.max(Number(character.bab) || 0, Number(targetRow.bab) || 0);
              prospectiveBaseSaves = {
                fort: Math.max(Number(character.baseSaves?.fort ?? character.savingThrows?.fortitude?.base) || 0, Number(targetRow.fort) || 0),
                ref: Math.max(Number(character.baseSaves?.ref ?? character.savingThrows?.reflex?.base) || 0, Number(targetRow.ref) || 0),
                will: Math.max(Number(character.baseSaves?.will ?? character.savingThrows?.will?.base) || 0, Number(targetRow.will) || 0)
              };
            }

            // baseAbilities already includes the +1 of every ACTIVE row (activation bakes it in), so rebuild the
            // score as it stood at this row: remove all active-row increases, then re-add rows 0..rowIdx.
            statKeys.forEach(stat => {
              let val = Number(character.baseAbilities?.[stat] ?? character.abilities?.[stat] ?? 10);
              prog.forEach((r, i) => {
                const incStat = getLevelStatIncrease(r);
                if (!incStat || incStat.toLowerCase() !== stat) return;
                if (r && r.active !== false) val -= 1;
                if (i <= rowIdx) val += 1;
              });
              abilities[stat] = val;
            });
          } else {
            const defaultClass = (character.classes?.split(' ')[0]) || (prog[0]?.className) || 'Fighter';
            selectedClassName = document.getElementById('lvlup-class-select')?.value || defaultClass;
            def = allDefs[selectedClassName] || (typeof RuleEngine !== 'undefined' && typeof RuleEngine._getClassDefsCache === 'function' ? RuleEngine._getClassDefsCache(character)[selectedClassName] : null) || { hd: 8, bab: 0.75, fort: 'poor', ref: 'poor', will: 'good', skills: 4 };

            prospectiveProg = [...prog.map(p => ({ ...p, active: true })), { className: selectedClassName, hd: `d${def.hd || 8}`, hpGain: 0, active: true }];
            const babInputVal = parseInt(document.getElementById('lvlup-bab-input')?.value, 10);
            if (typeof RuleEngine !== 'undefined' && RuleEngine.calculateProgression) {
              const sys = character.settings?.babSaveSystem || character.settings?.progressionSystem || 'standard';
              const isHuman = _raceSkillBonus(character);
              const intMod = (typeof RuleEngine.getAbilityMod === 'function') ? RuleEngine.getAbilityMod(character.abilities?.int || 10) : Math.floor(((character.abilities?.int || 10) - 10) / 2);
              const calc = RuleEngine.calculateProgression(prospectiveProg, { system: sys, isHuman, intMod, character });
              prospectiveBab = !isNaN(babInputVal) ? babInputVal : (calc?.baseBab ?? (Number(character.bab) || 0));
              prospectiveBaseSaves = calc?.baseSaves ?? { fort: Number(character.baseSaves?.fort ?? character.savingThrows?.fortitude?.base) || 0, ref: Number(character.baseSaves?.ref ?? character.savingThrows?.reflex?.base) || 0, will: Number(character.baseSaves?.will ?? character.savingThrows?.will?.base) || 0 };
            } else {
              prospectiveBab = !isNaN(babInputVal) ? babInputVal : (Number(character.bab) || 0);
              prospectiveBaseSaves = { fort: Number(character.baseSaves?.fort ?? character.savingThrows?.fortitude?.base) || 0, ref: Number(character.baseSaves?.ref ?? character.savingThrows?.reflex?.base) || 0, will: Number(character.baseSaves?.will ?? character.savingThrows?.will?.base) || 0 };
            }

            const chosenStat = (document.getElementById('lvlup-stat-select')?.value || '').toLowerCase().trim();
            statKeys.forEach(stat => {
              let base = Number(character.abilities?.[stat] ?? character.baseAbilities?.[stat] ?? 10);
              if (chosenStat === stat) base += 1;
              abilities[stat] = base;
            });
          }

          // Count active levels per class & total character level
          const classCounts = {};
          let totalCharacterLevel = 0;
          prospectiveProg.forEach(r => {
            if (!r || r.active === false) return;
            const cKey = String(r.className || selectedClassName || 'Fighter').trim().toLowerCase();
            classCounts[cKey] = (classCounts[cKey] || 0) + 1;
            totalCharacterLevel++;
          });
          if (totalCharacterLevel === 0) {
            totalCharacterLevel = Math.max(1, Number(character.level) || 1);
            const cKey = String(selectedClassName || 'Fighter').trim().toLowerCase();
            classCounts[cKey] = totalCharacterLevel;
          }

          // 5. Known Feats & Special Abilities Set
          const knownFeats = new Set();
          const normalizeFeatName = str => (str || '').toLowerCase().replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').replace(/[^a-z0-9]/g, '');

          const addKnownName = name => {
            if (!name) return;
            knownFeats.add(normalizeFeatName(name));
            knownFeats.add(normalizeFeatName(name.replace(/\(.*?\)/g, '')));
          };
          const canGateByLevel = isTableMode && prog.length > 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.getFeatNamesKnownAtLevel === 'function';
          if (canGateByLevel) {
            // Build order: only feats / abilities gained on rows 0..targetLevelIdx (plus unleveled grants) count.
            RuleEngine.getFeatNamesKnownAtLevel(character, Number(targetLevelIdx)).forEach(addKnownName);
          } else {
            (Array.isArray(character.feats) ? character.feats : []).forEach(f => addKnownName(typeof f === 'string' ? f : f?.name));
            (Array.isArray(character.specialAbilities) ? character.specialAbilities : []).forEach(s => addKnownName(typeof s === 'string' ? s : s?.name));
            if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getGrantedFeats === 'function') {
              RuleEngine.getGrantedFeats(character).forEach(g => addKnownName(g.name));
            }
          }
          // Feats granted by data through the Lego evaluation (race / template / class feature / item) count as owned too
          // (a Set, so overlap with getGrantedFeats / getFeatNamesKnownAtLevel never double counts).
          if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getGrantedFeatList === 'function') {
            RuleEngine.getGrantedFeatList(character).forEach(gf => addKnownName(gf.name));
          }

          const progSliceForFeats = canGateByLevel ? [] : (isTableMode ? prog.slice(0, Number(targetLevelIdx) + 1) : prog);
          if (Array.isArray(progSliceForFeats)) {
            progSliceForFeats.forEach(lvl => {
              if (lvl && (isTableMode || lvl.active !== false)) {
                (lvl.feats || []).forEach(f => {
                  const name = typeof f === 'string' ? f : f?.name;
                  if (name) {
                    knownFeats.add(normalizeFeatName(name));
                    knownFeats.add(normalizeFeatName(name.replace(/\(.*?\)/g, '')));
                  }
                });
                (lvl.specialAbilities || []).forEach(s => {
                  const name = typeof s === 'string' ? s : s?.name;
                  if (name) {
                    knownFeats.add(normalizeFeatName(name));
                    knownFeats.add(normalizeFeatName(name.replace(/\(.*?\)/g, '')));
                  }
                });
              }
            });
          }
          if (!isTableMode && Array.isArray(levelUpModalFeatSlots)) {
            for (let i = 0; i < slotIdx; i++) {
              const priorSlot = levelUpModalFeatSlots[i];
              if (priorSlot && priorSlot.name) {
                knownFeats.add(normalizeFeatName(priorSlot.name));
                knownFeats.add(normalizeFeatName(priorSlot.name.replace(/\(.*?\)/g, '')));
              }
            }
          }

          // 6. Strict D&D 3.5e RAW Spellcasting, Warlock, SLA, Psionic & Class Feature Capabilities
          const FULL_CASTER_CLASSES = new Set([
            'wizard', 'sorcerer', 'cleric', 'druid', 'bard', 'duskblade',
            'warmage', 'beguiler', 'dread necromancer', 'favored soul',
            'spirit shaman', 'archivist', 'wu jen', 'shugenja', 'healer', 'adept'
          ]);
          const HALF_CASTER_MIN4_CLASSES = new Set(['paladin', 'ranger', 'hexblade', 'spellthief', 'sohei']);
          const PRESTIGE_CASTER_CLASSES = new Set([
            'abjurant champion', 'eldritch knight', 'arcane archer', 'mystic theurge',
            'spellsword', 'jade phoenix mage', 'archmage', 'hierophant', 'loremaster',
            'thaumaturgist', 'red wizard', 'assassin', 'blackguard'
          ]);
          const PSIONIC_CLASSES = new Set([
            'psion', 'psychic warrior', 'soulknife', 'wilder', 'erudite', 'ardent', 'lurk', 'divine mind'
          ]);
          const MARTIAL_ADEPT_CLASSES = new Set(['crusader', 'swordsage', 'warblade', 'bloodstorm blade', 'jade phoenix mage']);

          let calculatedCasterLevel = 0;
          let hasTrueSpellcastingClass = false;
          let calculatedManifesterLevel = 0;
          let hasPsionicClass = false;

          Object.entries(classCounts).forEach(([cName, cLvl]) => {
            if (FULL_CASTER_CLASSES.has(cName) || PRESTIGE_CASTER_CLASSES.has(cName)) {
              hasTrueSpellcastingClass = true;
              calculatedCasterLevel += cLvl;
            } else if (HALF_CASTER_MIN4_CLASSES.has(cName) && cLvl >= 4) {
              hasTrueSpellcastingClass = true;
              calculatedCasterLevel += Math.max(1, Math.floor(cLvl / 2));
            } else if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getClassSpellSlots === 'function') {
              const slotCheck = RuleEngine.getClassSpellSlots(cName, cLvl, 20);
              if (slotCheck && slotCheck.hasSpellcasting) {
                hasTrueSpellcastingClass = true;
                calculatedCasterLevel += cLvl;
              }
            }
            if (PSIONIC_CLASSES.has(cName)) {
              hasPsionicClass = true;
              calculatedManifesterLevel += cLvl;
            }
          });

          const explicitCl = Number(character.spellcasting?.cl) || 0;
          const hasCharacterSpells = Array.isArray(character.spells) && character.spells.length > 0;
          const isCaster = hasTrueSpellcastingClass || (explicitCl > 0 && hasCharacterSpells);
          const effectiveCasterLevel = isCaster ? Math.max(calculatedCasterLevel, explicitCl, 1) : 0;

          // Warlock & Eldritch Blast capability
          const warlockBoonEnabled = (typeof isWarlockEnabledForLevel === 'function') ? isWarlockEnabledForLevel(targetLevelIdx) : false;
          const warlockLevel = (classCounts['warlock'] || 0) > 0
            ? classCounts['warlock']
            : (warlockBoonEnabled ? totalCharacterLevel : 0);
          const isWarlock = warlockLevel > 0;
          const hasEldritchBlast = isWarlock || knownFeats.has('eldritchblast');

          // Spell-Like Ability (SLA) capability
          const raceLow = String(character.race || '').toLowerCase();
          const hasRacialSla = ['gnome', 'drow', 'tiefling', 'aasimar', 'duergar', 'svirfneblin'].some(r => raceLow.includes(r));
          const hasAbilitySla = Array.isArray(character.specialAbilities) && character.specialAbilities.some(a => {
            const n = String(typeof a === 'string' ? a : (a?.name || '')).toLowerCase();
            return n.includes('(sp)') || n.includes('spell-like') || n.includes('invocation');
          });
          const hasSpellLikeAbility = isWarlock || isCaster || hasRacialSla || hasAbilitySla;
          const slaCasterLevel = hasSpellLikeAbility ? Math.max(effectiveCasterLevel, warlockLevel, totalCharacterLevel) : 0;

          // Psionics capability
          const isPsionic = hasPsionicClass || knownFeats.has('wildtalent') || knownFeats.has('hiddentalent');
          const effectiveManifesterLevel = isPsionic ? Math.max(calculatedManifesterLevel, 1) : 0;

          // Martial Adept capability
          const isMartialAdept = Object.keys(classCounts).some(c => MARTIAL_ADEPT_CLASSES.has(c)) || knownFeats.has('martialstudy');

          // Skills list
          const skillsList = Array.isArray(character.skills) ? character.skills : [];

          charStateSnap = {
            prospectiveBab,
            prospectiveBaseSaves,
            selectedClassName,
            abilities,
            classCounts,
            totalCharacterLevel,
            knownFeats,
            normalizeFeatName,
            isCaster,
            effectiveCasterLevel,
            warlockLevel,
            isWarlock,
            hasEldritchBlast,
            hasSpellLikeAbility,
            slaCasterLevel,
            isPsionic,
            effectiveManifesterLevel,
            isMartialAdept,
            skillsList
          };
          _prereqTurnCache.set(stateCacheKey, charStateSnap);
        }

        const {
          prospectiveBab,
          prospectiveBaseSaves,
          selectedClassName,
          abilities,
          classCounts,
          totalCharacterLevel,
          knownFeats,
          normalizeFeatName,
          isCaster,
          effectiveCasterLevel,
          warlockLevel,
          isWarlock,
          hasEldritchBlast,
          hasSpellLikeAbility,
          slaCasterLevel,
          isPsionic,
          effectiveManifesterLevel,
          isMartialAdept,
          skillsList
        } = charStateSnap;

        // Split prereq string into comma or semicolon separated parts
        const parts = rawPrereq.split(/[,;]+/).map(p => p.trim()).filter(Boolean);
        const checks = [];
        let allMet = true;

        for (const part of parts) {
          let met = true;
          let label = part;
          let info = '';
          const partLow = part.toLowerCase().trim();

          // 0.a) 1st Level Only / Character Creation Flaw (e.g. "1st level only", "1st-level only", "first level only")
          if (/\b(?:1st|first)\s*-?\s*level\s*only\b/i.test(partLow) || (partLow === '1st level' && (resolvedFeat.category === 'Flaw' || resolvedFeat.type === 'Flaw'))) {
            met = (totalCharacterLevel === 1);
            info = met ? '(1st Level Character: Eligible)' : `(Current Level: ${totalCharacterLevel}, Req: 1st level only)`;
            if (!met) allMet = false;
            checks.push({ type: 'charLevel', label, met, info });
            continue;
          }

          // 0.b) Character Level Check: e.g. "Character level 6th", "Character level 21st"
          const charLvlMatch = part.match(/character\s*level\s*(\d+)/i);
          if (charLvlMatch) {
            const reqLvl = parseInt(charLvlMatch[1], 10);
            met = totalCharacterLevel >= reqLvl;
            info = met ? `(Level: ${totalCharacterLevel} ≥ ${reqLvl})` : `(Current: ${totalCharacterLevel}, Req: ${reqLvl})`;
            if (!met) allMet = false;
            checks.push({ type: 'charLevel', label, met, info });
            continue;
          }

          // 0.c) Base Saving Throw Bonus Check: e.g. "base Fortitude save bonus +0 or +1", "base Reflex save bonus +2"
          const saveMatch = part.match(/base\s*(fortitude|fort|reflex|ref|will)\s*(?:save)?\s*(?:bonus)?\s*\+?(\d+)(?:\s*or\s*\+?(\d+))?/i);
          if (saveMatch) {
            const saveType = saveMatch[1].toLowerCase().startsWith('fort') ? 'fort' : (saveMatch[1].toLowerCase().startsWith('ref') ? 'ref' : 'will');
            const saveName = saveType === 'fort' ? 'Fortitude' : (saveType === 'ref' ? 'Reflex' : 'Will');
            const curSave = prospectiveBaseSaves[saveType] ?? 0;
            const val1 = parseInt(saveMatch[2], 10);
            if (saveMatch[3] !== undefined) {
              const val2 = parseInt(saveMatch[3], 10);
              const minVal = Math.min(val1, val2);
              const isFrailFeat = Boolean(resolvedFeat.name && resolvedFeat.name.toLowerCase().includes('frail'));
              met = isFrailFeat ? true : (curSave >= minVal);
              info = met ? `(Base ${saveName}: +${curSave} ≥ +${minVal})` : `(Base ${saveName}: +${curSave}, Req: +${minVal})`;
            } else {
              met = curSave >= val1;
              info = met ? `(Base ${saveName}: +${curSave} ≥ +${val1})` : `(Base ${saveName}: +${curSave}, Req: +${val1})`;
            }
            if (!met) allMet = false;
            checks.push({ type: 'saveBonus', label, met, info });
            continue;
          }

          // 0.d) Total Ability Modifiers Check: e.g. "total ability modifiers +3 or lower"
          const totModMatch = part.match(/total\s*ability\s*modifiers?\s*\+?(-?\d+)\s*(?:or\s*(?:lower|less|below)|and\s*lower)/i);
          if (totModMatch) {
            const maxAllowed = parseInt(totModMatch[1], 10);
            const totalAbilityMods = ['str', 'dex', 'con', 'int', 'wis', 'cha'].reduce((acc, k) => acc + Math.floor(((abilities[k] || 10) - 10) / 2), 0);
            met = totalAbilityMods <= maxAllowed;
            info = met ? `(Total Modifiers: +${totalAbilityMods} ≤ +${maxAllowed})` : `(Total Modifiers: +${totalAbilityMods}, Max: +${maxAllowed})`;
            if (!met) allMet = false;
            checks.push({ type: 'totalAbilityMods', label, met, info });
            continue;
          }

          // 0.e) Base Land Speed Check: e.g. "base land speed at least 20 ft."
          const speedMatch = part.match(/(?:base\s*land\s*speed|speed)\s*(?:at\s*least)?\s*(\d+)\s*(?:ft|feet)?/i);
          if (speedMatch) {
            const reqSpeed = parseInt(speedMatch[1], 10);
            const curSpeed = Number(character.baseSpeed || character.speed?.base || character.speed?.land || character.speed || 30) || 30;
            met = curSpeed >= reqSpeed;
            info = met ? `(Speed: ${curSpeed} ft. ≥ ${reqSpeed} ft.)` : `(Current Speed: ${curSpeed} ft., Req: ${reqSpeed} ft.)`;
            if (!met) allMet = false;
            checks.push({ type: 'speed', label, met, info });
            continue;
          }

          // A) BAB Check: e.g. "BAB +1", "base attack bonus +6", "melee attack bonus +1"
          const babMatch = part.match(/(?:bab|base attack bonus|melee attack bonus)\s*\+?(\d+)/i);
          if (babMatch) {
            const reqBab = parseInt(babMatch[1], 10);
            met = prospectiveBab >= reqBab;
            info = met ? `(Current: +${prospectiveBab} ≥ +${reqBab})` : `(Current: +${prospectiveBab}, Req: +${reqBab})`;
            if (!met) allMet = false;
            checks.push({ type: 'bab', label, met, info });
            continue;
          }

          // B) Ability Score Check: Str 13, Dex 15, Int 13, Cha 25, etc.
          const statMatch = part.match(/^\s*(str|strength|dex|dexterity|con|constitution|int|intelligence|wis|wisdom|cha|charisma)\s+(\d+)\b/i);
          if (statMatch) {
            const statKey = statMatch[1].toLowerCase().slice(0, 3);
            const reqScore = parseInt(statMatch[2], 10);
            const curScore = abilities[statKey] || 10;
            met = curScore >= reqScore;
            info = met ? `(Current: ${curScore} ≥ ${reqScore})` : `(Current: ${curScore}, Req: ${reqScore})`;
            if (!met) allMet = false;
            checks.push({ type: 'stat', label, met, info });
            continue;
          }

          // C) Skill Ranks Check: e.g. "Spellcraft 4 ranks", "Jump 8 ranks"
          const skillMatch = part.match(/(.+?)\s+(\d+)\s+ranks?/i);
          if (skillMatch) {
            const skillQuery = skillMatch[1].trim().toLowerCase();
            const reqRanks = parseInt(skillMatch[2], 10);
            const sk = skillsList.find(s => {
              const sName = (s.name || '').toLowerCase();
              const sKey = (s.key || '').toLowerCase();
              return sName.includes(skillQuery) || skillQuery.includes(sName) || sKey.includes(skillQuery);
            });
            // Ranks are stored as current totals; at an earlier row they cannot exceed the active ruleset's max rank cap.
            const isRowEval = targetLevelIdx !== null && targetLevelIdx !== undefined;
            const storedRanks = sk ? (Number(sk.ranks) || 0) : 0;
            const _progRs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
              ? RuleEngine.getActiveRuleset(character, { allowNull: true }) : null;
            const _rowRankCap = (_progRs && typeof _progRs.calcMaxSkillRanks === 'function')
              ? _progRs.calcMaxSkillRanks(totalCharacterLevel, true) : totalCharacterLevel;
            const curRanks = isRowEval ? Math.min(storedRanks, _rowRankCap) : storedRanks;
            met = curRanks >= reqRanks;
            info = met ? `(Ranks: ${curRanks} ≥ ${reqRanks})` : `(Current: ${curRanks}, Req: ${reqRanks})`;
            if (!met) allMet = false;
            checks.push({ type: 'skill', label, met, info });
            continue;
          }

          // D.1) Manifester Level / Psionic Check
          const mlMatch = part.match(/manifester\s*level\s*(\d+)/i);
          if (mlMatch) {
            const reqMl = parseInt(mlMatch[1], 10);
            met = isPsionic && effectiveManifesterLevel >= reqMl;
            info = met ? `(ML: ${effectiveManifesterLevel} ≥ ${reqMl})` : `(Psionic ML: ${effectiveManifesterLevel}, Req: ${reqMl})`;
            if (!met) allMet = false;
            checks.push({ type: 'psionic', label, met, info });
            continue;
          }
          if (partLow.includes('psionic ability') || partLow.includes('psionic focus') || partLow.includes('reserve of power points')) {
            met = isPsionic;
            info = met ? '(Psionic Character)' : '(No Psionic Ability / Wild Talent)';
            if (!met) allMet = false;
            checks.push({ type: 'psionic', label, met, info });
            continue;
          }

          // D.2) Spell-Like Ability (SLA) Check: e.g. "Spell-like ability at CL 6th or higher", "Spell-like ability"
          if (partLow.includes('spell-like ability')) {
            const slaClMatch = part.match(/(?:caster\s*level|cl)\s*(\d+)/i);
            const reqSlaCl = slaClMatch ? parseInt(slaClMatch[1], 10) : 1;
            met = hasSpellLikeAbility && slaCasterLevel >= reqSlaCl;
            info = met ? `(SLA CL: ${slaCasterLevel} ≥ ${reqSlaCl})` : '(Insufficient SLA / Warlock Level)';
            if (!met) allMet = false;
            checks.push({ type: 'sla', label, met, info });
            continue;
          }

          // D.3) Caster Level Check: e.g. "Caster level 3rd", "CL 5"
          const clMatch = part.match(/(?:caster\s*level|cl)\s*(\d+)/i);
          if (clMatch) {
            const reqCl = parseInt(clMatch[1], 10);
            met = isCaster && effectiveCasterLevel >= reqCl;
            info = met ? `(CL: ${effectiveCasterLevel} ≥ ${reqCl})` : `(Current CL: ${effectiveCasterLevel}, Req: ${reqCl})`;
            if (!met) allMet = false;
            checks.push({ type: 'cl', label, met, info });
            continue;
          }

          // D.4) Specific Class Level Check: e.g. "Warlock Level 6", "Fighter level 4th", "Wizard level 1st"
          const clsLvlMatch = part.match(/\b(fighter|wizard|cleric|druid|sorcerer|bard|paladin|ranger|rogue|monk|barbarian|warlock|crusader|swordsage|warblade|duskblade)\s*level\s*(\d+)/i);
          if (clsLvlMatch) {
            const reqCls = clsLvlMatch[1].toLowerCase();
            const reqLvl = parseInt(clsLvlMatch[2], 10);
            let curClsLvl = classCounts[reqCls] || 0;
            if (reqCls === 'warlock') {
              curClsLvl = warlockLevel;
            } else if (reqCls === 'fighter' && (classCounts['warblade'] || 0) >= 1) {
              // Tome of Battle p.22: Warblade levels count as Fighter levels - 2 for feat prerequisites
              curClsLvl = Math.max(curClsLvl, (classCounts['fighter'] || 0) + Math.max(0, (classCounts['warblade'] || 0) - 2));
            }
            met = curClsLvl >= reqLvl;
            info = met ? `(${clsLvlMatch[1]} ${curClsLvl} ≥ ${reqLvl})` : `(Requires: ${clsLvlMatch[1]} Level ${reqLvl})`;
            if (!met) allMet = false;
            checks.push({ type: 'classLevel', label, met, info });
            continue;
          }

          // D.5) Warlock Invocations & Eldritch Blast Prerequisite Check
          if (partLow.includes('eldritch blast')) {
            met = hasEldritchBlast;
            info = met ? '(Has Eldritch Blast)' : '(Requires Eldritch Blast / Warlock)';
            if (!met) allMet = false;
            checks.push({ type: 'warlock', label, met, info });
            continue;
          }
          const invTierMatch = partLow.match(/use\s+(least|lesser|greater|dark)\s+invocations/i);
          if (invTierMatch) {
            const tierName = invTierMatch[1].toLowerCase();
            const reqWarlockLvl = tierName === 'dark' ? 16 : (tierName === 'greater' ? 11 : (tierName === 'lesser' ? 6 : 1));
            met = isWarlock && warlockLevel >= reqWarlockLvl;
            info = met ? `(Warlock Level ${warlockLevel} ≥ ${reqWarlockLvl})` : `(Requires Warlock Level ${reqWarlockLvl})`;
            if (!met) allMet = false;
            checks.push({ type: 'warlock', label, met, info });
            continue;
          }

          // D.6) True Spellcasting Capability Check (ONLY for explicit casting clauses, NEVER matching feat names like "Spell Focus")
          if (/ability to cast|cast\s+.*spells|arcane\s*spell|divine\s*spell|spellcasting\s*class/i.test(partLow)) {
            const spellLvlMatch = partLow.match(/(\d+)(?:st|nd|rd|th|\.)\s*-?level/i);
            if (spellLvlMatch) {
              const reqSpellLvl = parseInt(spellLvlMatch[1], 10);
              const reqMinCl = Math.max(1, (reqSpellLvl * 2) - 1);
              met = isCaster && effectiveCasterLevel >= reqMinCl;
              info = met ? `(Level ${reqSpellLvl} Spells / CL ${effectiveCasterLevel})` : `(Requires Level ${reqSpellLvl} Spells)`;
            } else {
              met = isCaster;
              info = met ? '(Spellcaster)' : '(Requires Spellcasting Ability)';
            }
            if (!met) allMet = false;
            checks.push({ type: 'spell', label, met, info });
            continue;
          }

          // D.7) Special Class Feature Checks (Wild Shape, Turn/Rebuke Undead, Bardic Music, Smite, Rage)
          if (/\bability to rage\b|\brage\b/i.test(partLow) && !partLow.includes('extra rage') && !partLow.includes('rage mage')) {
            const hasRageAbil = Array.isArray(character?.specialAbilities) && character.specialAbilities.some(a => /\brage\b/i.test(String(typeof a === 'string' ? a : (a?.name || ''))));
            met = (classCounts['barbarian'] || 0) >= 1 || knownFeats.has('rage') || hasRageAbil;
            info = met ? '(Has Rage)' : '(Requires Ability to Rage / Barbarian 1)';
            if (!met) allMet = false;
            checks.push({ type: 'feature', label, met, info });
            continue;
          }
          if (/^use\s+invocations$|^or\s+use\s+spell-like\s+abilities$|^use\s+spell-like\s+abilities$/i.test(partLow.trim()) && /ability to cast arcane spells.*invocations.*spell-like/i.test(rawPrereq || '')) {
            // Trailing OR fragments of "Ability to cast arcane spells, use invocations, or use spell-like abilities"
            continue;
          }
          if (partLow.includes('wild shape')) {
            met = (classCounts['druid'] || 0) >= 5 || knownFeats.has('wildshape');
            info = met ? '(Has Wild Shape)' : '(Requires Wild Shape / Druid 5)';
            if (!met) allMet = false;
            checks.push({ type: 'feature', label, met, info });
            continue;
          }
          if (partLow.includes('turn or rebuke') || partLow.includes('rebuke or command')) {
            met = (classCounts['cleric'] || 0) >= 1 || (classCounts['paladin'] || 0) >= 4 || (classCounts['dread necromancer'] || 0) >= 1 || knownFeats.has('turnundead') || knownFeats.has('rebukeundead');
            info = met ? '(Has Turn/Rebuke)' : '(Requires Turn/Rebuke Undead)';
            if (!met) allMet = false;
            checks.push({ type: 'feature', label, met, info });
            continue;
          }
          if (partLow.includes('bardic music')) {
            met = (classCounts['bard'] || 0) >= 1 || knownFeats.has('bardicmusic');
            info = met ? '(Has Bardic Music)' : '(Requires Bardic Music)';
            if (!met) allMet = false;
            checks.push({ type: 'feature', label, met, info });
            continue;
          }
          if (partLow.includes('smite')) {
            met = (classCounts['paladin'] || 0) >= 1 || (classCounts['crusader'] || 0) >= 1 || (classCounts['cleric'] || 0) >= 1 || knownFeats.has('smite') || knownFeats.has('smiteevil');
            info = met ? '(Has Smite)' : '(Requires Smite Ability)';
            if (!met) allMet = false;
            checks.push({ type: 'feature', label, met, info });
            continue;
          }
          if (partLow.includes('maneuver') || partLow.includes('stance')) {
            met = isMartialAdept;
            info = met ? '(Martial Adept / Has Maneuvers)' : '(Requires Martial Maneuver / Stance)';
            if (!met) allMet = false;
            checks.push({ type: 'maneuver', label, met, info });
            continue;
          }

          // E.1) Armor & Shield Proficiency Prerequisite Check
          if (partLow.includes('armor proficiency') || partLow.includes('shield proficiency')) {
            const pNorm = partLow.replace(/[^a-z0-9]/g, '');
            if (pNorm.includes('heavy')) {
              met = Boolean(prof.armors.heavy);
              info = met ? '(Has Heavy Armor Prof.)' : '(Missing Heavy Armor Prof.)';
            } else if (pNorm.includes('medium')) {
              met = Boolean(prof.armors.medium);
              info = met ? '(Has Medium Armor Prof.)' : '(Missing Medium Armor Prof.)';
            } else if (pNorm.includes('light')) {
              met = Boolean(prof.armors.light);
              info = met ? '(Has Light Armor Prof.)' : '(Missing Light Armor Prof.)';
            } else if (pNorm.includes('towershield')) {
              met = Boolean(prof.shields.tower);
              info = met ? '(Has Tower Shield Prof.)' : '(Missing Tower Shield Prof.)';
            } else if (pNorm.includes('shield')) {
              met = Boolean(prof.shields.shield || prof.shields.tower);
              info = met ? '(Has Shield Prof.)' : '(Missing Shield Prof.)';
            }
            if (!met) allMet = false;
            checks.push({ type: 'proficiency', label, met, info });
            continue;
          }

          // E.2) Weapon Proficiency Prerequisite Check
          if (partLow.includes('proficiency') || partLow.includes('weapon prof')) {
            const pNorm = partLow.replace(/[^a-z0-9]/g, '');
            if (pNorm.includes('martial')) {
              met = Boolean(prof.weapons.martial || (prof.weapons.specific && prof.weapons.specific.size > 0));
              info = met ? '(Has Martial Weapon Prof.)' : '(Missing Martial Weapon Prof.)';
            } else if (pNorm.includes('simple')) {
              met = Boolean(prof.weapons.simple);
              info = met ? '(Has Simple Weapon Prof.)' : '(Missing Simple Weapon Prof.)';
            } else if (pNorm.includes('exotic')) {
              const match = part.match(/exotic weapon proficiency\s*\((.*?)\)/i);
              if (match) {
                const wep = match[1].toLowerCase().trim();
                met = Boolean(prof.weapons.exoticAll || (prof.weapons.specific && prof.weapons.specific.has(wep)));
                info = met ? `(Proficient: ${match[1]})` : `(Missing Prof.: ${match[1]})`;
              } else {
                met = Boolean(prof.weapons.exoticAll || Array.from(knownFeats).some(kf => kf.includes('exoticweaponproficiency')));
                info = met ? '(Has Exotic Weapon Prof.)' : '(Missing Exotic Weapon Prof.)';
              }
            } else {
              met = Boolean(prof.weapons.martial || prof.weapons.simple || (prospectiveBab >= 1));
              info = met ? '(Weapon Proficient)' : '(Missing Proficiency)';
            }
            if (!met) allMet = false;
            checks.push({ type: 'proficiency', label, met, info });
            continue;
          }

          // F) Class Option Check (e.g. "Crusader, Swordsage veya Warblade 1")
          if (part.includes('veya') || part.includes(' or ')) {
            const options = part.split(/\s*(?:veya|or)\s*/i);
            const selClsLow = String(selectedClassName || '').toLowerCase();
            met = options.some(opt => {
              const optClean = opt.toLowerCase().replace(/\d+/g, '').trim();
              return Boolean(classCounts[optClean]) || (optClean && selClsLow.includes(optClean));
            });
            info = met ? '(Class Eligible)' : '(Missing Required Class)';
            if (!met) allMet = false;
            checks.push({ type: 'class', label, met, info });
            continue;
          }

          // F.5) Creature Type Prerequisite Check (e.g. "Humanoid", "Monstrous Humanoid", "Dragon", "Fey")
          const CREATURE_TYPES = ['aberration', 'animal', 'construct', 'dragon', 'elemental', 'fey', 'giant', 'humanoid', 'magical beast', 'monstrous humanoid', 'ooze', 'outsider', 'plant', 'undead', 'vermin'];
          const creatureReq = partLow.replace(/\s+type$/i, '').trim();
          if (CREATURE_TYPES.includes(creatureReq)) {
            const raceTraits = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRaceTraits === 'function')
              ? RuleEngine.getRaceTraits(character)
              : null;
            const charCreatureType = String(raceTraits?.creatureType || 'Humanoid').trim();
            met = charCreatureType.toLowerCase() === creatureReq;
            info = met ? `(Creature Type: ${charCreatureType})` : `(Requires ${label}, Current: ${charCreatureType})`;
            if (!met) allMet = false;
            checks.push({ type: 'creatureType', label, met, info });
            continue;
          }

          // G) Specific Feat Requirement (e.g. "Power Attack", "Spell Focus (conjuration)", "Point Blank Shot")
          const normPart = normalizeFeatName(part);
          const normPartBase = normalizeFeatName(part.replace(/\(.*?\)/g, ''));
          met = Array.from(knownFeats).some(kf => kf === normPart || kf === normPartBase || (normPart.length >= 4 && kf.includes(normPart)));
          info = met ? '(Has Feat)' : '(Missing Feat)';
          if (!met) allMet = false;
          checks.push({ type: 'feat', label, met, info });
        }

        return {
          hasPrereqs: true,
          allMet,
          checks,
          rawPrereq,
          isAlreadyKnownFromClass: isAlreadyKnown,
          isClassGranted: isAlreadyKnownFromClass,
          isAlreadyTaken,
          alreadyKnownReason,
          alreadyKnownBadgeText
        };
      }


    // Class prerequisite skill keys are canonical (k_arcana, umd); older P1 records use knowledge_<field>.
    // character.skills is an array of { key, ranks }; a Perform / Profession prerequisite without a subtype
    // accepts the best Perform (...) / Profession (...) entry.
    const LEGACY_PREREQ_SKILL_KEYS = {
      knowledge_architecture: 'k_arch', knowledge_architecture_and_engineering: 'k_arch', knowledge_engineering: 'k_arch',
      knowledge_geography: 'k_geo', knowledge_dungeoneering: 'k_dungeon', use_magic_device: 'umd'
    };
    function getPrereqSkillRanks(skillKey) {
      const raw = String(skillKey || '').toLowerCase().trim();
      const key = LEGACY_PREREQ_SKILL_KEYS[raw] || raw.replace(/^knowledge_/, 'k_');
      const skills = character ? character.skills : null;
      if (Array.isArray(skills)) {
        const anySubtype = key === 'perform' || key === 'profession';
        let best = 0;
        skills.forEach(s => {
          const k = String((s && s.key) || '').toLowerCase();
          if (k === key || (anySubtype && k.startsWith(key + '_'))) best = Math.max(best, Number(s.ranks) || 0);
        });
        return best;
      }
      if (skills && typeof skills === 'object') {
        const v = skills[key] !== undefined ? skills[key] : skills[raw];
        return Number(v && typeof v === 'object' ? v.ranks : v) || 0;
      }
      return 0;
    }

    function checkClassPrerequisites(className, def) {
      if (!def || !Array.isArray(def.prerequisites) || def.prerequisites.length === 0) {
        return { hasPrereqs: false, allMet: true, checks: [] };
      }

      // 1. Current BAB
      let currentBab = 0;
      if (typeof RuleEngine !== 'undefined' && RuleEngine.calculateProgression) {
        const progCalc = RuleEngine.calculateProgression(character.levelProgression || []);
        currentBab = progCalc.baseBab || 0;
      } else {
        currentBab = parseInt(character.bab) || 0;
      }

      // 2. Known Feats
      const featNames = new Set();
      if (Array.isArray(character.feats)) {
        character.feats.forEach(f => {
          const n = (typeof f === 'string' ? f : f?.name || '').trim().toLowerCase();
          if (n) featNames.add(n);
        });
      }
      if (Array.isArray(character.levelProgression)) {
        character.levelProgression.forEach(lvl => {
          if (lvl.active !== false && Array.isArray(lvl.feats)) {
            lvl.feats.forEach(f => {
              const n = (typeof f === 'string' ? f : f?.name || '').trim().toLowerCase();
              if (n) featNames.add(n);
            });
          }
        });
      }

      // 3. Known / Arcane & Divine traditions (pure data-driven via RuleEngine.getCasterTraditions)
      const casterTraditions = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getCasterTraditions === 'function')
        ? RuleEngine.getCasterTraditions(character)
        : { arcane: { has: false, maxSpellLevel: 0 }, divine: { has: false, maxSpellLevel: 0 } };
      const hasArcane = Boolean(casterTraditions.arcane && casterTraditions.arcane.has);
      const hasDivine = Boolean(casterTraditions.divine && casterTraditions.divine.has);

      // 4. Race & Alignment
      const raceStr = (character.race || '').toLowerCase();
      const alignStr = String(character.alignment || '').toUpperCase().trim();

      let allMet = true;
      const checks = def.prerequisites.map(req => {
        let met = true;
        let info = '';

        if (req.key === 'bab') {
          met = currentBab >= (req.min || 0);
          info = `(Current: +${currentBab})`;
        } else if (req.key === 'feat') {
          const reqName = (req.name || '').toLowerCase().trim();
          const reqHasChoice = reqName.includes('(') && reqName.includes(')');
          met = Array.from(featNames).some(f => reqHasChoice
            ? (f === reqName || f.includes(reqName))
            : (f === reqName || f.includes(reqName) || reqName.includes(f)));
          info = met ? '(Has Feat)' : '(Missing Feat)';
        } else if (req.key === 'arcane') {
          met = hasArcane;
          info = met ? '(Arcane Caster)' : '(No Arcane Spells)';
        } else if (req.key === 'divine') {
          met = hasDivine;
          info = met ? '(Divine Caster)' : '(No Divine Spells)';
        } else if (req.key === 'spells') {
          const isDual = (def.spellcastingProgression === 'dual_arcane_divine' || (className || '').toLowerCase().includes('mystic theurge'));
          met = isDual ? (hasArcane && hasDivine) : (hasArcane || hasDivine);
          info = met ? '(Spellcaster Eligible)' : (isDual ? '(Requires Arcane & Divine)' : '(Requires Spellcasting)');
        } else if (req.key === 'alignment') {
          if (alignStr) {
            const ALIGN_CODE_MAP = {
              'LAWFUL GOOD': 'LG', 'NEUTRAL GOOD': 'NG', 'CHAOTIC GOOD': 'CG',
              'LAWFUL NEUTRAL': 'LN', 'TRUE NEUTRAL': 'TN', 'NEUTRAL': 'TN', 'N': 'TN', 'CHAOTIC NEUTRAL': 'CN',
              'LAWFUL EVIL': 'LE', 'NEUTRAL EVIL': 'NE', 'CHAOTIC EVIL': 'CE'
            };
            const userAbbr = ALIGN_CODE_MAP[alignStr] || alignStr;
            if (Array.isArray(req.allowed) && req.allowed.length > 0) {
              met = req.allowed.some(a => {
                const code = String(a).toUpperCase().trim();
                return code === userAbbr || code === alignStr || ALIGN_CODE_MAP[code] === userAbbr || (code === 'N' && userAbbr === 'TN') || (code === 'TN' && userAbbr === 'N');
              });
            } else if (Array.isArray(req.forbidden) && req.forbidden.length > 0) {
              met = !req.forbidden.some(f => {
                const code = String(f).toUpperCase().trim();
                return code === userAbbr || code === alignStr || ALIGN_CODE_MAP[code] === userAbbr || (code === 'N' && userAbbr === 'TN') || (code === 'TN' && userAbbr === 'N');
              });
            }
            info = met ? `(${alignStr} Eligible)` : `(Current: ${alignStr})`;
          }
        } else if (req.key === 'skill' && req.skill && req.ranks) {
          const curRanks = getPrereqSkillRanks(req.skill);
          met = curRanks >= Number(req.ranks);
          info = `(Ranks: ${curRanks}/${req.ranks})`;
        } else if (req.key === 'race') {
          if (req.val) {
            met = raceStr.includes((req.val || '').toLowerCase());
            info = met ? '(Race Eligible)' : `(Requires ${req.val})`;
          } else {
            met = !raceStr.includes('dragon');
            info = met ? '(Race Eligible)' : '(Cannot be Dragon)';
          }
        } else {
          met = true;
        }

        if (!met) allMet = false;
        return { text: req.text, met, info };
      });

      return { hasPrereqs: true, allMet, checks };
    }

    const _expandedClassProgressions = new Set();

    function getClassMaxLevel(def) {
      if (!def) return 10;
      if (Number(def.maxLevel) > 0) return Number(def.maxLevel);
      if (def.features && typeof def.features === 'object') {
        const keys = Object.keys(def.features).map(Number).filter(n => !isNaN(n) && n > 0);
        if (keys.length > 0) {
          const maxK = Math.max(...keys);
          if (maxK <= 5 && def.type === 'Prestige Class') return 5;
          if (def.type === 'Prestige Class') return Math.max(10, maxK);
          return Math.max(20, maxK);
        }
      }
      return (def.type === 'Prestige Class') ? 10 : 20;
    }

    // Class level cap (by class id) for the Level-Up / Change Class pickers; excludeIndex = row being re-classed.
    function getPickerClassLevelCap(cName, def, excludeIndex = -1) {
      if (typeof RuleEngine === 'undefined' || typeof RuleEngine.getClassLevelCapStatus !== 'function') {
        return { atCap: false, taken: 0, maxLevel: getClassMaxLevel(def) };
      }
      return RuleEngine.getClassLevelCapStatus(cName, (character && character.levelProgression) || [], {
        character,
        classDef: (def && typeof def === 'object' && def.id) ? def : undefined,
        excludeIndex
      });
    }

    function warnClassAtMaxLevel(cName, cap) {
      showToast(`${cName} has a maximum of ${cap.maxLevel} class levels (${cap.taken}/${cap.maxLevel} already in Level Progression). Choose a different class.`, 'error', { wrap: true });
    }

    function getClassLevelStats(def, lvl) {
      const babRate = Number(def.bab) || 0.75;
      let bab = 0;
      if (babRate === 1.0) bab = lvl;
      else if (babRate === 0.75) bab = Math.floor(lvl * 0.75);
      else bab = Math.floor(lvl * 0.5);

      const isGoodFort = def.fort === 'good';
      const isGoodRef = def.ref === 'good';
      const isGoodWill = def.will === 'good';

      const _svRs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
        ? RuleEngine.getActiveRuleset(typeof character !== 'undefined' ? character : null, { allowNull: true })
        : null;
      const _baseSaveFn = (_svRs && typeof _svRs.calcBaseSave === 'function')
        ? _svRs.calcBaseSave
        : ((typeof D20Core !== 'undefined' && typeof D20Core.calcBaseSave === 'function') ? D20Core.calcBaseSave : (() => 0));
      const fort = _baseSaveFn(lvl, isGoodFort ? 'good' : 'poor');
      const ref = _baseSaveFn(lvl, isGoodRef ? 'good' : 'poor');
      const will = _baseSaveFn(lvl, isGoodWill ? 'good' : 'poor');

      return {
        bab: `+${bab}`,
        fort: `+${fort}`,
        ref: `+${ref}`,
        will: `+${will}`,
        isGoodFort,
        isGoodRef,
        isGoodWill
      };
    }

    function getClassFeaturesForLevel(def, lvl) {
      if (!def) return [];
      const res = [];

      if (def.features && typeof def.features === 'object') {
        const raw = def.features[lvl] || def.features[String(lvl)];
        if (Array.isArray(raw)) {
          raw.forEach(item => {
            if (typeof item === 'string' && item.trim()) {
              res.push({ name: item.trim(), summary: '' });
            } else if (item && typeof item === 'object') {
              res.push({
                name: item.name || item.title || 'Class Feature',
                summary: item.summary || item.description || item.desc || ''
              });
            }
          });
        } else if (typeof raw === 'string' && raw.trim()) {
          res.push({ name: raw.trim(), summary: '' });
        } else if (raw && typeof raw === 'object') {
          res.push({
            name: raw.name || raw.title || 'Class Feature',
            summary: raw.summary || raw.description || raw.desc || ''
          });
        }
      }

      if (Array.isArray(def.bonusFeatLevels) && def.bonusFeatLevels.includes(lvl)) {
        if (!res.some(r => r.name.toLowerCase().includes('bonus feat'))) {
          res.push({ name: 'Bonus Feat', summary: 'Selectable bonus class/combat feat' });
        }
      }

      return res;
    }


    function openLevelUpModal(forPlanningOnly = false) {
      ensureClassSplatChunks();
      if (window.CalmModals && typeof window.CalmModals.openLevelUpModal === 'function') {
        window.CalmModals.openLevelUpModal({ mode: 'add', plan: Boolean(forPlanningOnly) });
      }
    }

    function toggleLevelActive(idx) {
      const prog = character.levelProgression || [];
      if (idx < 0 || idx >= prog.length) return;
      if (idx === 0 && prog[idx].active !== false) {
        showToast('Level 1 is the starting character level and cannot be deactivated.', 'error', { wrap: true });
        return;
      }

      if (prog[idx].active === false) {
        // Enforce sequential progression: all previous levels must be active
        for (let i = 0; i < idx; i++) {
          if (prog[i].active === false) {
            showToast(`Sequential Progression Rule: Level ${i + 1} must be activated before Level ${idx + 1}.\nYou cannot skip levels!`, 'error', { wrap: true });
            renderLevelProgression();
            return;
          }
        }
      } else {
        // Enforce sequential deactivation: all subsequent levels must be inactive
        for (let i = idx + 1; i < prog.length; i++) {
          if (prog[i].active !== false) {
            showToast(`Sequential Progression Rule: Later active levels (Level ${i + 1}, etc.) must be deactivated before Level ${idx + 1}.`, 'error', { wrap: true });
            renderLevelProgression();
            return;
          }
        }
      }

      const wasInactive = prog[idx].active === false;
      const needsHpResolution = wasInactive && Boolean(prog[idx].hpPending || Number(prog[idx].hpGain) <= 0);
      const hdNum = parseInt(String(prog[idx].hd || 'd8').replace(/\D/g, ''), 10) || 8;
      const hpMethod = character?.settings?.hpMethod || 'avg';
      const resolvedHp = needsHpResolution
        ? ((idx === 0 || hpMethod === 'max')
          ? hdNum
          : (hpMethod === 'avg' ? (Math.floor(hdNum / 2) + 1) : (Math.floor(Math.random() * hdNum) + 1)))
        : null;

      const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
      if (usedStore) {
        if (needsHpResolution) {
          CharStore.dispatch({
            type: 'store/batch',
            payload: {
              actions: [
                { type: 'progression/updateLevelRow', payload: { mode: 'toggleActive', levelIndex: idx } },
                { type: 'progression/updateLevelRow', payload: { mode: 'setHp', levelIndex: idx, hpGain: resolvedHp } }
              ]
            },
            meta: { label: `Activate Level ${idx + 1} (+${resolvedHp} HP)` }
          });
        } else {
          CharStore.dispatch({
            type: 'progression/updateLevelRow',
            payload: { mode: 'toggleActive', levelIndex: idx },
            meta: { label: `${wasInactive ? 'Activate' : 'Deactivate'} Level ${idx + 1}` }
          });
        }
      } else {
        if (wasInactive) {
          prog[idx].active = true;
          const statKey = getLevelStatIncrease(prog[idx]);
          if (statKey && character.baseAbilities && character.baseAbilities[statKey] !== undefined) {
            character.baseAbilities[statKey] = Number(character.baseAbilities[statKey]) + 1;
          }
          if (needsHpResolution) {
            prog[idx].hpGain = resolvedHp;
            prog[idx].hpPending = false;
          }
        } else {
          prog[idx].active = false;
          const statKey = getLevelStatIncrease(prog[idx]);
          if (statKey && character.baseAbilities && character.baseAbilities[statKey] !== undefined) {
            character.baseAbilities[statKey] = Math.max(1, Number(character.baseAbilities[statKey]) - 1);
          }
        }
      }

      const curProg = character.levelProgression || prog;
      if (needsHpResolution && curProg[idx] && curProg[idx].active !== false && typeof showDiceTopToast === 'function') {
        showDiceTopToast({
          icon: '💚',
          title: `Level ${idx + 1} Activated`,
          breakdown: `Resolved HP +${resolvedHp} (d${hdNum} ${hpMethod.toUpperCase()}) + CON`,
          total: `+${resolvedHp} HP`
        });
      }

      sanitizeLevelProgressionActiveGaps();
      if (curProg[idx] && curProg[idx].active === false && typeof window.pruneOrphanedLevelAbilitiesAndFeats === 'function') {
        window.pruneOrphanedLevelAbilitiesAndFeats(character, curProg[idx]);
      }
      recalculateCharacterClassSummary();
      if (!usedStore) saveStateToStorage(true);
      renderLevelProgression();
      renderAll();
    }

    async function deleteLevelRow(idx) {
      const prog = character.levelProgression || [];
      if (idx < 0 || idx >= prog.length) return;
      if (prog.length <= 1) {
        showToast('Character level cannot be reduced below Level 1.', 'error', { wrap: true });
        return;
      }
      const row = prog[idx];
      if (!(await DnDUI.confirm(`Are you sure you want to delete Level ${row.level} (${row.className})?`, { tone: 'danger' }))) return;

      const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
      if (usedStore) {
        CharStore.dispatch({
          type: 'progression/updateLevelRow',
          payload: { mode: 'remove', levelIndex: idx },
          meta: { label: `Delete Level ${row.level} (${row.className})` }
        });
      } else {
        const statToRevert = getLevelStatIncrease(row);
        if (statToRevert && row.active !== false && character.baseAbilities && character.baseAbilities[statToRevert] !== undefined) {
          character.baseAbilities[statToRevert] = Math.max(1, Number(character.baseAbilities[statToRevert]) - 1);
        }
        prog.splice(idx, 1);
        prog.forEach((p, i) => { p.level = i + 1; });
      }

      if (typeof window.pruneOrphanedLevelAbilitiesAndFeats === 'function') {
        window.pruneOrphanedLevelAbilitiesAndFeats(character, row);
      }
      recalculateCharacterClassSummary();
      if (!usedStore) saveStateToStorage(true);
      renderLevelProgression();
      renderAll();
    }


    // Stat Increase Helper & Level Stat Picker Modal
    let activeStatPickerLevelIndex = null;

    function getLevelStatIncrease(lvl) {
      if (!lvl) return null;
      if (lvl.statIncreased) {
        const s = String(lvl.statIncreased).toLowerCase().trim();
        if (STAT_KEYS.some(k => k.key === s)) return s;
        if (s.startsWith('str')) return 'str';
        if (s.startsWith('dex')) return 'dex';
        if (s.startsWith('con')) return 'con';
        if (s.startsWith('int')) return 'int';
        if (s.startsWith('wis')) return 'wis';
        if (s.startsWith('cha')) return 'cha';
      }
      // Check in feats array
      if (Array.isArray(lvl.feats)) {
        for (const f of lvl.feats) {
          const str = String(f).toLowerCase();
          if (str.includes('+1 stat') || str.includes('stat:')) {
            if (str.includes('str') || str.includes('strength')) return 'str';
            if (str.includes('dex') || str.includes('dexterity')) return 'dex';
            if (str.includes('con') || str.includes('constitution')) return 'con';
            if (str.includes('int') || str.includes('intelligence')) return 'int';
            if (str.includes('wis') || str.includes('wisdom')) return 'wis';
            if (str.includes('cha') || str.includes('charisma')) return 'cha';
          }
        }
      }
      return null;
    }


    function selectStatForLevel(idx, newStatKey) {
      const prog = character.levelProgression || [];
      if (idx < 0 || idx >= prog.length) return;
      const row = prog[idx];
      const oldStat = getLevelStatIncrease(row);

      if (oldStat !== newStatKey) {
        const statDef = newStatKey ? STAT_KEYS.find(k => k.key === newStatKey) : null;
        const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
        if (usedStore) {
          CharStore.dispatch({
            type: 'progression/updateLevelRow',
            payload: {
              mode: 'setStatIncrease',
              levelIndex: idx,
              statKey: newStatKey || null,
              statLabel: statDef ? statDef.label : (newStatKey ? newStatKey.toUpperCase() : '')
            },
            meta: { label: `Level ${idx + 1} Ability Increase (${statDef ? statDef.label : 'Cleared'})` }
          });
        } else {
          if (row.active !== false && character.baseAbilities) {
            if (oldStat && typeof character.baseAbilities[oldStat] === 'number') {
              character.baseAbilities[oldStat] = Math.max(1, character.baseAbilities[oldStat] - 1);
            }
            if (newStatKey && typeof character.baseAbilities[newStatKey] === 'number') {
              character.baseAbilities[newStatKey] = character.baseAbilities[newStatKey] + 1;
            }
          }

          row.statIncreased = newStatKey || null;

          if (!Array.isArray(row.feats)) row.feats = [];
          row.feats = row.feats.filter(f => {
            const str = String(f).toLowerCase();
            return !str.includes('+1 stat') && !str.includes('stat:');
          });

          if (newStatKey) {
            row.feats.push(`+1 Stat: ${statDef ? statDef.label : newStatKey.toUpperCase()}`);
          }
        }

        recalculateCharacterClassSummary();
        if (!usedStore) saveStateToStorage(true);
        renderLevelProgression();
        renderAll();
      }


      if (typeof showDiceTopToast === 'function') {
        const statDef = newStatKey ? STAT_KEYS.find(k => k.key === newStatKey) : null;
        showDiceTopToast({
          icon: '💪',
          title: newStatKey ? 'Ability Score Increase Set' : 'Ability Score Increase Cleared',
          breakdown: newStatKey 
            ? `Level ${row.level}: +1 ${statDef ? statDef.name : newStatKey.toUpperCase()} applied.`
            : `Level ${row.level} ability score increase cleared.`
        });
      }
    }

    function openChangeLevelClassModal(idx) {
      ensureClassSplatChunks();
      if (window.CalmModals && typeof window.CalmModals.openLevelUpModal === 'function') {
        window.CalmModals.openLevelUpModal({ mode: 'change', levelIdx: Number(idx) || 0 });
      }
    }

    function safeEscapeHtml(str) {
      if (str === null || str === undefined) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }


    function renderCoreFeatsAndSpecialAbilities() {
      if (window.Sheet && window.Sheet.build && typeof window.Sheet.build.scheduleRender === 'function') {
        window.Sheet.build.scheduleRender();
      }
    }

    // Level Progression Rendering (lvl_up - Madde 1, 2, 12, Unearthed Arcana Fractional & Level Planning)
    function renderLevelProgression() {
      if (window.Sheet && window.Sheet.build && typeof window.Sheet.build.scheduleRender === 'function') {
        window.Sheet.build.scheduleRender();
      }
    }


    // D&D 3.5e RAW Core Skills Catalog (52 Official Skills)
    const DND35_CORE_SKILLS = [
      { key: "appraise", name: "Appraise", stat: "int", acp: false, untrained: true },
      { key: "autohypnosis", name: "Autohypnosis", stat: "wis", acp: false, untrained: false },
      { key: "balance", name: "Balance", stat: "dex", acp: true, untrained: true },
      { key: "bluff", name: "Bluff", stat: "cha", acp: false, untrained: true },
      { key: "climb", name: "Climb", stat: "str", acp: true, untrained: true },
      { key: "concentration", name: "Concentration", stat: "con", acp: false, untrained: true },
      { key: "craft_alchemy", name: "Craft (Alchemy)", stat: "int", acp: false, untrained: false, note: "Creating alchemical items requires being trained and a spellcaster (CL 1+, PHB p.70)." },
      { key: "craft_armor", name: "Craft (Armorsmithing)", stat: "int", acp: false, untrained: true },
      { key: "craft_weapon", name: "Craft (Weaponsmithing)", stat: "int", acp: false, untrained: true },
      { key: "decipher_script", name: "Decipher Script", stat: "int", acp: false, untrained: false },
      { key: "diplomacy", name: "Diplomacy", stat: "cha", acp: false, untrained: true },
      { key: "disable_device", name: "Disable Device", stat: "int", acp: false, untrained: false },
      { key: "disguise", name: "Disguise", stat: "cha", acp: false, untrained: true },
      { key: "escape_artist", name: "Escape Artist", stat: "dex", acp: true, untrained: true },
      { key: "forgery", name: "Forgery", stat: "int", acp: false, untrained: true },
      { key: "gather_information", name: "Gather Information", stat: "cha", acp: false, untrained: true },
      { key: "handle_animal", name: "Handle Animal", stat: "cha", acp: false, untrained: false },
      { key: "heal", name: "Heal", stat: "wis", acp: false, untrained: true },
      { key: "hide", name: "Hide", stat: "dex", acp: true, untrained: true },
      { key: "intimidate", name: "Intimidate", stat: "cha", acp: false, untrained: true },
      { key: "jump", name: "Jump", stat: "str", acp: true, untrained: true },
      { key: "k_arcana", name: "Knowledge (Arcana)", stat: "int", acp: false, untrained: false },
      { key: "k_arch", name: "Knowledge (Architecture & Engineering)", stat: "int", acp: false, untrained: false },
      { key: "k_dungeon", name: "Knowledge (Dungeoneering)", stat: "int", acp: false, untrained: false },
      { key: "k_geo", name: "Knowledge (Geography)", stat: "int", acp: false, untrained: false },
      { key: "k_history", name: "Knowledge (History)", stat: "int", acp: false, untrained: false },
      { key: "k_local", name: "Knowledge (Local)", stat: "int", acp: false, untrained: false },
      { key: "k_nature", name: "Knowledge (Nature)", stat: "int", acp: false, untrained: false },
      { key: "k_nobility", name: "Knowledge (Nobility & Royalty)", stat: "int", acp: false, untrained: false },
      { key: "k_religion", name: "Knowledge (Religion)", stat: "int", acp: false, untrained: false },
      { key: "k_planes", name: "Knowledge (The Planes)", stat: "int", acp: false, untrained: false },
      { key: "k_psionics", name: "Knowledge (Psionics)", stat: "int", acp: false, untrained: false },
      { key: "listen", name: "Listen", stat: "wis", acp: false, untrained: true },
      { key: "martial_lore", name: "Martial Lore", stat: "int", acp: false, untrained: false },
      { key: "move_silently", name: "Move Silently", stat: "dex", acp: true, untrained: true },
      { key: "open_lock", name: "Open Lock", stat: "dex", acp: false, untrained: false },
      { key: "perform", name: "Perform", stat: "cha", acp: false, untrained: true },
      { key: "profession", name: "Profession", stat: "wis", acp: false, untrained: false },
      { key: "psicraft", name: "Psicraft", stat: "int", acp: false, untrained: false },
      { key: "ride", name: "Ride", stat: "dex", acp: false, untrained: true },
      { key: "search", name: "Search", stat: "int", acp: false, untrained: true },
      { key: "sense_motive", name: "Sense Motive", stat: "wis", acp: false, untrained: true },
      { key: "sleight_of_hand", name: "Sleight of Hand", stat: "dex", acp: true, untrained: false },
      { key: "spellcraft", name: "Spellcraft", stat: "int", acp: false, untrained: false },
      { key: "spot", name: "Spot", stat: "wis", acp: false, untrained: true },
      { key: "survival", name: "Survival", stat: "wis", acp: false, untrained: true },
      { key: "swim", name: "Swim", stat: "str", acp: true, untrained: true },
      { key: "truespeak", name: "Truespeak", stat: "int", acp: false, untrained: false },
      { key: "tumble", name: "Tumble", stat: "dex", acp: true, untrained: false },
      { key: "umd", name: "Use Magic Device", stat: "cha", acp: false, untrained: false },
      { key: "use_psionic_device", name: "Use Psionic Device", stat: "cha", acp: false, untrained: false },
      { key: "use_rope", name: "Use Rope", stat: "dex", acp: false, untrained: true }
    ];

    // Consolidated Skills House Rule Definition (7 Default Merged Groups)
    const DEFAULT_CONSOLIDATED_SKILL_GROUPS = [
      {
        key: "athletics",
        name: "Athletics",
        stat: "str",
        acp: true,
        icon: "🏃",
        components: ["climb", "jump", "swim"],
        compLabels: "Climb + Jump + Swim",
        desc: "Combines Climb, Jump, and Swim into a single physical athletics skill."
      },
      {
        key: "stealth",
        name: "Stealth",
        stat: "dex",
        acp: true,
        icon: "🥷",
        components: ["hide", "move_silently"],
        compLabels: "Hide + Move Silently",
        desc: "Combines visual concealment (Hide) and silent movement (Move Silently)."
      },
      {
        key: "perception",
        name: "Perception",
        stat: "wis",
        acp: false,
        icon: "👁️",
        components: ["spot", "listen"],
        compLabels: "Spot + Listen",
        desc: "Combines visual awareness (Spot) and auditory awareness (Listen)."
      },
      {
        key: "acrobatics",
        name: "Acrobatics",
        stat: "dex",
        acp: true,
        icon: "🤸",
        components: ["tumble", "balance", "escape_artist"],
        compLabels: "Tumble + Balance + Escape Artist",
        desc: "Combines Tumble, Balance, and Escape Artist."
      },
      {
        key: "thievery",
        name: "Thievery",
        stat: "dex",
        acp: false,
        icon: "🗝️",
        components: ["open_lock", "disable_device", "sleight_of_hand"],
        compLabels: "Open Lock + Disable Device + Sleight of Hand",
        desc: "Combines lockpicking, disabling traps, and legerdemain."
      },
      {
        key: "diplomacy_merged",
        name: "Persuasion & Social",
        stat: "cha",
        acp: false,
        icon: "🗣️",
        components: ["diplomacy", "gather_information"],
        compLabels: "Diplomacy + Gather Information",
        desc: "Combines social persuasion (Diplomacy) and urban rumor gathering (Gather Information)."
      },
      {
        key: "linguistics",
        name: "Linguistics",
        stat: "int",
        acp: false,
        icon: "📜",
        components: ["decipher_script", "forgery"],
        compLabels: "Decipher Script + Forgery",
        desc: "Combines deciphering ancient scripts and creating/detecting forgeries."
      }
    ];

    function getConsolidatedSkillGroups() {
      if (character?.settings?.consolidatedSkillGroups && Array.isArray(character.settings.consolidatedSkillGroups) && character.settings.consolidatedSkillGroups.length > 0) {
        return character.settings.consolidatedSkillGroups;
      }
      return JSON.parse(JSON.stringify(DEFAULT_CONSOLIDATED_SKILL_GROUPS));
    }
    const DND35_CONSOLIDATED_SKILLS = DEFAULT_CONSOLIDATED_SKILL_GROUPS;
    if (typeof window !== 'undefined') {
      window.DEFAULT_CONSOLIDATED_SKILL_GROUPS = DEFAULT_CONSOLIDATED_SKILL_GROUPS;
      window.getConsolidatedSkillGroups = getConsolidatedSkillGroups;
      window.DND35_CONSOLIDATED_SKILLS = DND35_CONSOLIDATED_SKILLS;
    }


    function normalizeSkillName(rawName) {
      if (!rawName || typeof rawName !== 'string') return '';
      let s = rawName.trim();
      // Convert legacy colon subskill format "Knowledge: Arcana" or "Craft: Alchemy" -> "Knowledge (Arcana)" / "Craft (Alchemy)"
      const colonMatch = s.match(/^(Knowledge|Craft|Profession|Perform)\s*:\s*(.+)$/i);
      if (colonMatch) {
        const prefix = colonMatch[1].charAt(0).toUpperCase() + colonMatch[1].slice(1).toLowerCase();
        let sub = colonMatch[2].trim();
        if (prefix === 'Knowledge' && /^architecture$/i.test(sub)) sub = 'Architecture & Engineering';
        if (prefix === 'Knowledge' && /^nobility$/i.test(sub)) sub = 'Nobility & Royalty';
        s = `${prefix} (${sub})`;
      }
      return s;
    }
    window.normalizeSkillName = normalizeSkillName;

    function ensureAllSkills(char) {
      if (!char) return;
      if (!Array.isArray(char.skills)) char.skills = [];

      const classSkillsSet = (typeof getCharacterClassSkillsSet === 'function')
        ? getCharacterClassSkillsSet(char)
        : new Set();

      // Normalize all existing skill names first
      char.skills.forEach(s => {
        if (s && s.name) {
          s.name = normalizeSkillName(s.name);
        }
      });

      const consumedIndices = new Set();
      const canonicalSkills = [];

      DND35_CORE_SKILLS.forEach(core => {
        const cName = core.name.toLowerCase().trim();
        const cRaw = core.key.replace(/_/g, ' ');
        const matchedIndices = [];

        char.skills.forEach((s, idx) => {
          if (!s || consumedIndices.has(idx)) return;
          if (s.key && s.key === core.key) {
            matchedIndices.push(idx);
            return;
          }
          const sName = normalizeSkillName(s.name || '').toLowerCase().trim();
          if (sName && (sName === cName || sName === cRaw)) {
            matchedIndices.push(idx);
          }
        });

        const isOfficialClass = classSkillsSet.has(core.key);

        if (matchedIndices.length === 0) {
          canonicalSkills.push({
            key: core.key,
            name: core.name,
            stat: core.stat,
            ranks: 0,
            misc: 0,
            acp: core.acp,
            untrained: core.untrained,
            isClass: isOfficialClass
          });
        } else {
          matchedIndices.forEach(idx => consumedIndices.add(idx));
          const primary = char.skills[matchedIndices[0]];
          let maxRanks = 0;
          let maxMisc = 0;
          let anyClass = false;
          let hasExplicitClass = false;

          matchedIndices.forEach(idx => {
            const entry = char.skills[idx];
            const r = Number(entry.ranks) || 0;
            const m = Number(entry.misc) || 0;
            if (r > maxRanks) maxRanks = r;
            if (m > maxMisc || (maxMisc === 0 && m !== 0)) maxMisc = m;
            if (entry.isClass !== undefined) {
              hasExplicitClass = true;
              if (entry.isClass) anyClass = true;
            }
          });

          primary.key = core.key;
          primary.name = core.name;
          if (primary.stat === undefined) primary.stat = core.stat;
          if (primary.acp === undefined) primary.acp = core.acp;
          if (primary.untrained === undefined) primary.untrained = core.untrained;
          primary.ranks = maxRanks;
          primary.misc = maxMisc;

          if (!hasExplicitClass) {
            primary.isClass = isOfficialClass;
          } else if (isOfficialClass && !char._classSkillsInitialized) {
            primary.isClass = true;
          } else {
            primary.isClass = anyClass;
          }

          canonicalSkills.push(primary);
        }
      });

      // Preserve any custom non-core skills (with Turkish parentheticals stripped)
      char.skills.forEach((s, idx) => {
        if (!s || consumedIndices.has(idx)) return;
        s.name = normalizeSkillName(s.name || s.key || 'Custom Skill');
        canonicalSkills.push(s);
      });

      char.skills = canonicalSkills;

      if (classSkillsSet.size > 0 && !char._classSkillsInitialized) {
        char._classSkillsInitialized = true;
      }
    }

    // Explicit User Action: Auto-Sync Class Skills from Toolbar
    function autoSyncClassSkills(showToast = true) {
      if (!character) return;
      const classSkillsSet = (typeof getCharacterClassSkillsSet === 'function')
        ? getCharacterClassSkillsSet(character)
        : new Set();

      if (classSkillsSet.size === 0) {
        if (showToast && typeof showDiceToast === 'function') {
          showDiceToast({
            title: 'No Class Found',
            text: 'Please assign a valid class (Fighter, Rogue, etc.) to your character first.',
            color: 'amber'
          });
        }
        return;
      }

      if (!Array.isArray(character.skills)) ensureAllSkills(character);

      let syncedCount = 0;
      let clearedCross = 0;
      character.skills.forEach(sk => {
        if (classSkillsSet.has(sk.key)) {
          if (!sk.isClass) {
            sk.isClass = true;
            syncedCount++;
          }
        }
        if (sk.isClass && Number(sk.crossClassRanks) > 0) {
          sk.crossClassRanks = 0;
          clearedCross++;
        }
      });
      character._classSkillsInitialized = true;
      if (window.CharStore && typeof window.CharStore.recompute === 'function') {
        window.CharStore.recompute();
      }
      saveStateToStorage(true);
      renderSkills();
      if (typeof renderAll === 'function') renderAll({ skipRecompute: true });
      if (window.Sheet?.build?.scheduleRender) window.Sheet.build.scheduleRender();

      if (showToast && typeof showDiceToast === 'function') {
        showDiceToast({
          title: '⭐ Class Skills Synced',
          text: `Synced ${classSkillsSet.size} official class skills (⭐) for ${character.classes || 'Class'}${clearedCross > 0 ? ` · cleared ×2 surcharge on ${clearedCross} class skill(s)` : ''}.`,
          color: 'emerald'
        });
      }
    }

    function _calcSkillPtsForLevel(base, iMod, rBonus, isFirst) {
      const _ptsRs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
        ? RuleEngine.getActiveRuleset(typeof character !== 'undefined' ? character : null, { allowNull: true })
        : null;
      if (_ptsRs && typeof _ptsRs.calcLevelSkillPoints === 'function') {
        return _ptsRs.calcLevelSkillPoints(base, iMod, rBonus, isFirst);
      }
      return Math.max(1, (Number(base) || 2) + (Number(iMod) || 0)) + (Number(rBonus) || 0);
    }

    function _getPermIntMod(ch) {
      const score = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getPermanentInt === 'function')
        ? RuleEngine.getPermanentInt(ch)
        : Number(ch?.baseAbilities?.int ?? ch?.abilities?.int ?? 10);
      return (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod)
        ? RuleEngine.getAbilityMod(score)
        : Math.floor(((Number(score) || 10) - 10) / 2);
    }

    // Total Skill Points Calculation from Classes & Levels (single source via rulesets/dnd35.js)
    function calculateTotalSkillPoints(char) {
      if (!char) return 0;
      const openMindedBonus = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getSkillRuleSwitches === 'function')
        ? (RuleEngine.getSkillRuleSwitches(char).openMindedBonus || 0)
        : 0;
      const prog = char.levelProgression;
      if (Array.isArray(prog) && prog.length > 0) {
        const activeRows = prog.filter(row => row && row.active !== false);
        const totalFromProg = activeRows.reduce((sum, row) => sum + (Number(row.skillPts) || 0), 0);
        if (totalFromProg > 0) return totalFromProg + openMindedBonus;
      }

      const intMod = _getPermIntMod(char);
      const isHuman = _raceSkillBonus(char);

      let totalPts = 0;
      let currentLevelIndex = 1;
      const classStr = char.classes || '';
      const classParts = classStr.split('/').map(s => s.trim()).filter(Boolean);

      if (classParts.length > 0) {
        classParts.forEach(cp => {
          const match = cp.match(/^([A-Za-z\s]+?)\s*(\d+)$/);
          if (match) {
            const cName = match[1].trim();
            const cLvl = parseInt(match[2], 10) || 1;
            const cDef = (typeof getAvailableClassDefs === 'function' ? getAvailableClassDefs()[cName] : null)
              || (typeof RuleEngine !== 'undefined' && RuleEngine.getClassDef ? RuleEngine.getClassDef(cName) : null)
              || (typeof RuleEngine !== 'undefined' && typeof RuleEngine._getClassDefsCache === 'function' ? RuleEngine._getClassDefsCache(character)[cName] : null)
              || { skills: 2 };
            const baseSkill = cDef.skills || 2;

            for (let l = 0; l < cLvl; l++) {
              totalPts += _calcSkillPtsForLevel(baseSkill, intMod, isHuman, currentLevelIndex === 1);
              currentLevelIndex++;
            }
          }
        });
      }

      if (totalPts > 0) return totalPts + openMindedBonus;

      const charLvl = Number(char.level) || 1;
      totalPts = _calcSkillPtsForLevel(2, intMod, isHuman, true);
      if (charLvl > 1) {
        totalPts += (charLvl - 1) * _calcSkillPtsForLevel(2, intMod, isHuman, false);
      }
      return totalPts + openMindedBonus;
    }

    // Spent Skill Points Calculation based on current mode
    function calculateSpentSkillPoints(char, isMerged) {
      if (!char || !Array.isArray(char.skills)) return 0;
      let totalSpent = 0;
      const ableLearner = Boolean(
        typeof RuleEngine !== 'undefined' &&
        typeof RuleEngine.getSkillRuleSwitches === 'function' &&
        RuleEngine.getSkillRuleSwitches(char).ableLearner
      );
      const strictMcCost = Boolean(char && char.settings && char.settings.strictMulticlassSkillCost);
      const accumSkillCost = (ranks, isClass, ccRanksRaw) => {
        if (ableLearner) return ranks;
        if (!isClass) return ranks * 2;
        if (!strictMcCost) return ranks;
        const ccRanks = Math.min(ranks, Math.max(0, Number(ccRanksRaw) || 0));
        return (ranks - ccRanks) + (ccRanks * 2);
      };

      if (isMerged) {
        const handledKeys = new Set();
        getConsolidatedSkillGroups().forEach(conDef => {
          const compSkills = char.skills.filter(s => (conDef.components || []).includes(s.key));
          (conDef.components || []).forEach(k => handledKeys.add(k));
          const ranks = Math.max(0, ...compSkills.map(s => Number(s.ranks) || 0));
          const isClass = compSkills.some(s => s.isClass);
          const ccRanks = isClass ? Math.max(0, ...compSkills.map(s => Number(s.crossClassRanks) || 0)) : 0;
          totalSpent += accumSkillCost(ranks, isClass, ccRanks);
        });

        char.skills.forEach(sk => {
          if (!handledKeys.has(sk.key)) {
            const ranks = Number(sk.ranks) || 0;
            totalSpent += accumSkillCost(ranks, Boolean(sk.isClass), sk.crossClassRanks);
          }
        });
      } else {
        char.skills.forEach(sk => {
          const ranks = Number(sk.ranks) || 0;
          totalSpent += accumSkillCost(ranks, Boolean(sk.isClass), sk.crossClassRanks);
        });
      }

      // Each skill trick costs 2 skill points (Complete Scoundrel p.83)
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.countSkillTricks === 'function') {
        totalSpent += RuleEngine.countSkillTricks(char) * 2;
      }
      return totalSpent;
    }

    function recalculateProgressionSkillPoints() {
      if (!character || !Array.isArray(character.levelProgression) || character.levelProgression.length === 0) {
        if (typeof showToast === 'function') showToast('Add at least one level row before recalculating skill points.', 'info');
        return false;
      }
      const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
      let outcome = null;
      if (usedStore) {
        if (!CharStore.getDoc()) CharStore._syncExternalCharacterRef(character);
        CharStore.dispatch({
          type: 'progression/recalcSkillPoints',
          payload: {},
          meta: { label: 'Recalculate Skill Points from Permanent INT' }
        });
        outcome = typeof CharStore.getLastOutcome === 'function' ? CharStore.getLastOutcome() : null;
      } else if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.computeLevelRowSkillPoints === 'function') {
        const previousTotal = character.levelProgression.reduce((s, r) => (r && r.active !== false) ? (s + (Number(r.skillPts) || 0)) : s, 0);
        const res = RuleEngine.computeLevelRowSkillPoints(character);
        character.levelProgression.forEach((r, idx) => {
          if (r && Number.isFinite(res.rowSkillPts[idx]) && res.rowSkillPts[idx] > 0) r.skillPts = res.rowSkillPts[idx];
        });
        outcome = {
          status: 'skill_points_recalculated',
          previousTotal,
          newTotal: res.totalActive,
          permanentInt: res.currentPermInt,
          racialBonus: res.racialBonus,
          openMindedBonus: res.openMindedBonus
        };
      }
      if (!usedStore) saveStateToStorage(true);
      renderLevelProgression();
      renderSkills();
      if (typeof renderAll === 'function') renderAll({ skipRecompute: usedStore });
      if (window.Sheet?.build?.scheduleRender) window.Sheet.build.scheduleRender();
      if (outcome && outcome.status === 'skill_points_recalculated' && typeof showDiceTopToast === 'function') {
        const extras = [
          `Perm INT ${outcome.permanentInt}`,
          outcome.racialBonus ? `Race +${outcome.racialBonus}/lvl` : '',
          outcome.openMindedBonus ? `Open Minded +${outcome.openMindedBonus}` : ''
        ].filter(Boolean).join(' · ');
        showDiceTopToast({
          icon: '🔄',
          title: 'Skill Points Recalculated',
          breakdown: `${outcome.previousTotal} → ${outcome.newTotal} pts (${extras})`,
          total: `${outcome.newTotal} Pts`
        });
      }
      return true;
    }

    function clearClassSkillCrossCosts() {
      if (!character || !Array.isArray(character.skills)) return false;
      const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
      let outcome = null;
      if (usedStore) {
        if (!CharStore.getDoc()) CharStore._syncExternalCharacterRef(character);
        CharStore.dispatch({
          type: 'progression/clearClassSkillCrossCosts',
          payload: {},
          meta: { label: 'Reset Multiclass ×2 on Class Skills' }
        });
        outcome = typeof CharStore.getLastOutcome === 'function' ? CharStore.getLastOutcome() : null;
      } else {
        let clearedSkills = 0;
        let ptsSaved = 0;
        character.skills.forEach(s => {
          if (s && s.isClass && Number(s.crossClassRanks) > 0) {
            ptsSaved += Math.min(Number(s.ranks) || 0, Number(s.crossClassRanks) || 0);
            clearedSkills++;
            s.crossClassRanks = 0;
          }
        });
        outcome = { status: 'class_skill_cross_costs_cleared', clearedSkills, ptsSaved };
      }
      if (!usedStore) saveStateToStorage(true);
      renderSkills();
      if (typeof renderAll === 'function') renderAll({ skipRecompute: usedStore });
      if (window.Sheet?.build?.scheduleRender) window.Sheet.build.scheduleRender();
      if (outcome && outcome.clearedSkills > 0 && typeof showDiceTopToast === 'function') {
        showDiceTopToast({
          icon: '🧹',
          title: 'Multiclass ×2 Surcharge Cleared',
          breakdown: `Reset ×2 cost on ${outcome.clearedSkills} ★ Class skill(s)`,
          total: `-${outcome.ptsSaved} Pts`
        });
      }
      return true;
    }

    // Toggle Class Skill for a given skill key
    function toggleSkillClass(skillKey) {
      ensureAllSkills(character);
      const isMerged = character.settings?.mergeSkills !== false;
      const conGroups = getConsolidatedSkillGroups();
      const consolidated = isMerged ? conGroups.find(c => c.key === skillKey) : null;

      const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
      if (usedStore) {
        CharStore.dispatch({
          type: 'progression/toggleSkillClass',
          payload: {
            skillKey: skillKey,
            components: consolidated ? consolidated.components : null
          },
          meta: { label: `Toggle Class Skill (${skillKey})` }
        });
      } else if (consolidated) {
        // Toggle all components
        const compSkills = (character.skills || []).filter(s => (consolidated.components || []).includes(s.key));
        const anyClass = compSkills.some(s => s.isClass);
        const newState = !anyClass;
        compSkills.forEach(s => {
          s.isClass = newState;
          if (newState) s.crossClassRanks = 0;
        });
      } else {
        const sk = (character.skills || []).find(s => s.key === skillKey || s.name === skillKey);
        if (sk) {
          sk.isClass = !sk.isClass;
          if (sk.isClass) sk.crossClassRanks = 0;
        }
      }
      if (!usedStore) saveStateToStorage(true);
      renderSkills();
      if (typeof renderAll === 'function') renderAll({ skipRecompute: usedStore });
    }

    // Interactive Rank Adjustment with strict Skill Points Pool limit
    function adjustSkillRank(skillKey, delta) {
      ensureAllSkills(character);
      const _cpRs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
        ? RuleEngine.getActiveRuleset(character, { allowNull: true })
        : null;
      const isMerged = _cpRs?.skillModel?.hasConsolidationToggle !== false && character.settings?.mergeSkills !== false;
      const conGroups = getConsolidatedSkillGroups();
      const consolidated = isMerged ? conGroups.find(c => c.key === skillKey) : null;

      const charLevel = Number(character.level) || 1;
      const maxClassRank = (_cpRs && typeof _cpRs.calcMaxSkillRanks === 'function')
        ? _cpRs.calcMaxSkillRanks(charLevel, true)
        : charLevel;
      const maxCrossRank = (_cpRs && typeof _cpRs.calcMaxSkillRanks === 'function')
        ? Math.floor(_cpRs.calcMaxSkillRanks(charLevel, false) * 10) / 10
        : charLevel;

      let currentRanks = 0;
      let isClass = false;

      if (consolidated) {
        const compSkills = (character.skills || []).filter(s => consolidated.components.includes(s.key));
        currentRanks = Math.max(0, ...compSkills.map(s => Number(s.ranks) || 0));
        isClass = compSkills.some(s => s.isClass);
      } else {
        const sk = (character.skills || []).find(s => s.key === skillKey || s.name === skillKey);
        if (sk) {
          currentRanks = Number(sk.ranks) || 0;
          isClass = !!sk.isClass;
        }
      }

      const maxAllowedRank = isClass ? maxClassRank : maxCrossRank;

      if (delta > 0) {
        // Check max rank cap
        if (currentRanks + delta > maxAllowedRank) {
          showDiceTopToast({
            icon: '⚠️',
            title: 'Maximum Rank Cap',
            breakdown: `Maximum ranks allowed at this level: ${maxAllowedRank} (${isClass ? 'Class Skill' : 'Cross-Class'})`,
            total: `${currentRanks}/${maxAllowedRank}`
          });
          return;
        }

        // Check skill points budget (Informative warning; does not hard-block to support Fazla Harcama / Homebrew)
        const totalPts = calculateTotalSkillPoints(character);
        const spentPts = calculateSpentSkillPoints(character, isMerged);
        const pointCost = isClass ? 1 : 2;
        const totalCost = Math.round(delta * pointCost * 10) / 10;

        if (spentPts + totalCost > totalPts) {
          const excess = Math.round(((spentPts + totalCost) - totalPts) * 10) / 10;
          showDiceTopToast({
            icon: '⚠️',
            title: 'Skill Point Budget Exceeded',
            breakdown: `Official skill point budget: ${totalPts} (Spent: ${spentPts + totalCost}). Over budget by +${excess} pts.`,
            total: `+${excess}`
          });
        }
      }

      const newRanks = Math.max(0, currentRanks + delta);

      const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
      if (usedStore) {
        CharStore.dispatch({
          type: 'progression/adjustSkillRank',
          payload: {
            skillKey: skillKey,
            delta: delta,
            components: consolidated ? consolidated.components : null
          },
          meta: { label: `${delta >= 0 ? '+' : ''}${delta} Skill Rank (${skillKey})` }
        });
      } else if (consolidated) {
        const compSkills = (character.skills || []).filter(s => consolidated.components.includes(s.key));
        compSkills.forEach(s => { s.ranks = newRanks; });
      } else {
        const sk = (character.skills || []).find(s => s.key === skillKey || s.name === skillKey);
        if (sk) {
          sk.ranks = newRanks;
        }
      }
      if (!usedStore) saveStateToStorage(true);
      renderSkills();
      if (typeof renderAll === 'function') renderAll({ skipRecompute: usedStore });
    }

    function setSkillRank(skillKey, targetRanks) {
      ensureAllSkills(character);
      const _cpRs2 = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
        ? RuleEngine.getActiveRuleset(character, { allowNull: true })
        : null;
      const isMerged = _cpRs2?.skillModel?.hasConsolidationToggle !== false && character.settings?.mergeSkills !== false;
      const conGroups = getConsolidatedSkillGroups();
      const consolidated = isMerged ? conGroups.find(c => c.key === skillKey) : null;

      const charLevel = Number(character.level) || 1;
      const maxClassRank = (_cpRs2 && typeof _cpRs2.calcMaxSkillRanks === 'function')
        ? _cpRs2.calcMaxSkillRanks(charLevel, true)
        : charLevel;
      const maxCrossRank = (_cpRs2 && typeof _cpRs2.calcMaxSkillRanks === 'function')
        ? Math.floor(_cpRs2.calcMaxSkillRanks(charLevel, false) * 10) / 10
        : charLevel;

      let currentRanks = 0;
      let isClass = false;
      if (consolidated) {
        const compSkills = (character.skills || []).filter(s => consolidated.components.includes(s.key));
        currentRanks = Math.max(0, ...compSkills.map(s => Number(s.ranks) || 0));
        isClass = compSkills.some(s => s.isClass);
      } else {
        const sk = (character.skills || []).find(s => s.key === skillKey || s.name === skillKey);
        if (sk) {
          currentRanks = Number(sk.ranks) || 0;
          isClass = !!sk.isClass;
        }
      }

      const rawStr = String(targetRanks ?? '').trim();
      const rawNum = Number(rawStr);
      if (!rawStr || !Number.isFinite(rawNum)) {
        renderSkills();
        if (typeof renderAll === 'function') renderAll({ skipRecompute: true });
        return;
      }

      const maxAllowedRank = isClass ? maxClassRank : maxCrossRank;
      const rounded = isClass ? Math.round(rawNum) : Math.round(rawNum * 2) / 2;
      if (rounded > maxAllowedRank) {
        showDiceTopToast({
          icon: '⚠️',
          title: 'Maximum Rank Cap',
          breakdown: `Maximum ranks allowed at this level: ${maxAllowedRank} (${isClass ? 'Class Skill' : 'Cross-Class'})`,
          total: `${currentRanks}/${maxAllowedRank}`
        });
      }
      const clamped = Math.max(0, Math.min(maxAllowedRank, rounded));
      const delta = Math.round((clamped - currentRanks) * 2) / 2;
      if (delta !== 0) {
        adjustSkillRank(skillKey, delta);
      } else {
        renderSkills();
        if (typeof renderAll === 'function') renderAll({ skipRecompute: true });
      }
    }

    // Open/Close/Save Skill Consolidation Modal (Master DB linked)
    function openSkillConsolidationModal() {
      if (window.CalmModals && typeof window.CalmModals.openSkillConsolidationModal === 'function') {
        window.CalmModals.openSkillConsolidationModal();
      }
    }
    if (typeof window !== 'undefined') {
      window.openSkillConsolidationModal = openSkillConsolidationModal;
    }

    // ====================================================
    // CLERIC DOMAIN PICKER MODAL (D&D 3.5e RAW PHB p. 32)
    // ====================================================
    window._activeClericDomainPickerCtx = { levelIdx: 0, slotIdx: 0 };

    function getDomainSpellsByDomainMap() {
      const domainSpellsMap = {};
      if (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getAllDomains === 'function') {
        const domains = window.SrdCompendium.getAllDomains();
        if (Array.isArray(domains) && domains.length > 0) {
          domains.forEach(d => {
            if (!d || !d.name) return;
            const rawSp = Array.isArray(d.grants?.spellLadder)
              ? d.grants.spellLadder.map(s => ({ level: s.level, name: s.spell || s.name, id: s.refId || s.id }))
              : (d.spells || []).map(s => ({ level: s.level, name: s.name, id: s.id }));
            domainSpellsMap[d.name] = rawSp;
          });
          return domainSpellsMap;
        }
      }
      const allSpells = typeof getCombinedSpellManeuverCatalog === 'function'
        ? getCombinedSpellManeuverCatalog()
        : (window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function' ? window.SrdCompendium.getAllLoaded(['Spell']) : []);
      allSpells.forEach(sp => {
        const domObj = sp?.learnedAt?.domain;
        if (!domObj || typeof domObj !== 'object') return;
        Object.entries(domObj).forEach(([domName, lvl]) => {
          const numLvl = Number(lvl);
          if (isNaN(numLvl)) return;
          if (!domainSpellsMap[domName]) domainSpellsMap[domName] = [];
          if (!domainSpellsMap[domName].some(x => x.level === numLvl && x.name === sp.name)) {
            domainSpellsMap[domName].push({ level: numLvl, name: sp.name });
          }
        });
      });
      Object.values(domainSpellsMap).forEach(arr => arr.sort((a, b) => a.level - b.level));
      return domainSpellsMap;
    }

    function openClericDomainPickerModal(levelIdx = 0, slotIdx = 0) {
      window._activeClericDomainPickerCtx = { levelIdx: Number(levelIdx) || 0, slotIdx: Number(slotIdx) || 0 };
      if (window.CalmModals && typeof window.CalmModals.openClericDomainPickerModal === 'function') {
        window.CalmModals.openClericDomainPickerModal(Number(levelIdx) || 0, Number(slotIdx) || 0);
      }
    }

    function syncClericDomainsToCharacterSpecialAbilities() {
      if (!character) return;
      const chosen = (typeof getCharacterClericDomains === 'function')
        ? getCharacterClericDomains(character)
        : (Array.isArray(character?.spellcasting?.domains) ? character.spellcasting.domains.filter(Boolean) : []);
      const deityMeta = (typeof getCharacterDeityMeta === 'function') ? getCharacterDeityMeta(character) : null;
      const favWeapon = (deityMeta && deityMeta.weapon && deityMeta.weapon !== '-') ? deityMeta.weapon : "Deity's Favored Weapon";

      const resolveDomainDef = (domName) => {
        if (!domName) return null;
        const lower = String(domName).toLowerCase().trim();
        let dDef = null;
        if (typeof character !== 'undefined' && character && character.customEntries && typeof character.customEntries === 'object') {
          dDef = Object.values(character.customEntries).find(e => e && (e.blueprint === 'domain' || e.type === 'Domain' || e.category === 'Cleric Domain') && String(e.name || '').toLowerCase().trim() === lower) || null;
        }
        if (!dDef && typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
          dDef = masterDb.find(e => e && (e.type === 'Domain' || e.category === 'Cleric Domain') && String(e.name || '').toLowerCase().trim() === lower);
        }
        if (!dDef && typeof character !== 'undefined' && Array.isArray(character.customDb)) {
          dDef = character.customDb.find(e => e && (e.type === 'Domain' || e.category === 'Cleric Domain') && String(e.name || '').toLowerCase().trim() === lower);
        }
        if (!dDef && window.SrdCompendium && typeof window.SrdCompendium.getDomain === 'function') {
          dDef = window.SrdCompendium.getDomain(domName);
        }
        if (!dDef && typeof DND35_CLERIC_DOMAINS === 'object') {
          dDef = DND35_CLERIC_DOMAINS[domName];
        }
        return dDef;
      };

      const resolveFeatDef = (featName) => {
        if (!featName) return null;
        const cleanFull = String(featName).replace(/^\[Domain Bonus\]\s*/i, '').trim();
        const baseName = cleanFull.replace(/\s*\([^)]*\)$/, '').trim();
        const fullLow = cleanFull.toLowerCase();
        const baseLow = baseName.toLowerCase();

        if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
          const m = masterDb.find(e => e && (e.type === 'Feat' || e.category === 'Feat') && (String(e.name || '').toLowerCase() === fullLow || String(e.name || '').toLowerCase() === baseLow));
          if (m) return m;
        }
        if (typeof character !== 'undefined' && Array.isArray(character.customDb)) {
          const c = character.customDb.find(e => e && (e.type === 'Feat' || e.category === 'Feat') && (String(e.name || '').toLowerCase() === fullLow || String(e.name || '').toLowerCase() === baseLow));
          if (c) return c;
        }
        if (window.SrdCompendium && typeof window.SrdCompendium.getByName === 'function') {
          const s = window.SrdCompendium.getByName(cleanFull, 'Feat') || window.SrdCompendium.getByName(baseName, 'Feat');
          if (s) return s;
        }
        if (window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function') {
          const b = window.SrdCompendium.getAllLoaded().find(i => i && i.type === 'Feat' && (String(i.name || '').toLowerCase() === fullLow || String(i.name || '').toLowerCase() === baseLow));
          if (b) return b;
        }
        return null;
      };

      // Domain-granted bonus feats (data-driven from V3 domain definitions; deduped by featId + choice)
      const domainGrantedFeatSpecs = [];
      const seenDomainFeatKeys = new Set();
      const addGrantedFeatSpec = (rawFeatName, domName) => {
        const cleanName = String(rawFeatName || '').replace(/^\[Domain Bonus\]\s*/i, '').trim();
        if (!cleanName) return;
        let finalName = cleanName;
        if (favWeapon && favWeapon !== "Deity's Favored Weapon") {
          if (/^(weapon focus|martial weapon proficiency|exotic weapon proficiency)$/i.test(cleanName)) {
            finalName = `${cleanName} (${favWeapon})`;
          } else if (/\((?:deity'?s?\s+)?favored\s+weapon\)/i.test(cleanName)) {
            finalName = cleanName.replace(/\((?:deity'?s?\s+)?favored\s+weapon\)/i, `(${favWeapon})`);
          }
        }
        const featDef = resolveFeatDef(finalName);
        const choicePart = (finalName.match(/\(([^)]+)\)\s*$/) || [])[1] || '';
        const dedupeKey = `${String(featDef?.id || finalName.replace(/\([^)]*\)/g, '').trim()).toLowerCase()}::${choicePart.toLowerCase().trim()}`;
        if (seenDomainFeatKeys.has(dedupeKey) || domainGrantedFeatSpecs.some(x => x.name.toLowerCase() === finalName.toLowerCase())) return;
        seenDomainFeatKeys.add(dedupeKey);
        domainGrantedFeatSpecs.push({
          schemaVersion: 3,
          id: featDef?.id || ('feat-' + finalName.toLowerCase().replace(/[^a-z0-9]+/g, '-')),
          name: finalName,
          type: 'Feat',
          category: featDef?.category || 'Domain Bonus',
          source: `${domName} Domain (Bonus Feat)`,
          benefit: featDef?.shortDescription || featDef?.benefit || featDef?.description || `Granted bonus feat from ${domName} Domain.`,
          prereq: _prereqText(featDef) || '-',
          prerequisites: _prereqText(featDef) || '-',
          effects: Array.isArray(featDef?.effects) ? JSON.parse(JSON.stringify(featDef.effects)) : [],
          ruleFlags: featDef?.ruleFlags ? JSON.parse(JSON.stringify(featDef.ruleFlags)) : {},
          slotDiff: featDef?.slotDiff ?? featDef?.levelAdjustment,
          active: true,
          isDomainBonus: true,
          domainSource: domName
        });
      };

      // Data-driven domain granted bonus feats (e.g. War, Darkness, Rune, Planning, Undeath, or custom domains)
      chosen.forEach(domName => {
        const dDef = resolveDomainDef(domName);
        const gFeats = dDef ? (dDef.grants?.grantedPower?.grantedFeats || dDef.grantedPower?.grantedFeats || dDef.grantedFeats || (dDef.grantedFeat ? [dDef.grantedFeat] : [])) : [];
        if (Array.isArray(gFeats) && gFeats.length > 0) {
          gFeats.forEach(featName => {
            if (featName && typeof featName === 'string') {
              addGrantedFeatSpec(featName, domName);
            }
          });
        }
      });

      // Update specialAbilities and feats on Cleric 1 row
      if (Array.isArray(character.levelProgression)) {
        let clericSeen = 0;
        character.levelProgression.forEach(row => {
          if (!row) return;
          if (['cleric'].includes(String(row.className || '').toLowerCase().trim())) {
            clericSeen++;
            if (clericSeen === 1) {
              if (!Array.isArray(row.specialAbilities)) row.specialAbilities = [];
              row.specialAbilities = row.specialAbilities.filter(a => !/^⚜️\s*Domain:/i.test(String(a)) && !/^\[Domain:/i.test(String(a)));
              chosen.forEach(d => {
                row.specialAbilities.push(`⚜️ Domain: ${d}`);
              });
              if (!Array.isArray(row.feats)) row.feats = [];
              row.feats = row.feats.filter(f => {
                const fn = typeof f === 'string' ? f : (f?.name || '');
                return !fn.startsWith('[Domain Bonus]') && !(typeof f === 'object' && f?.isDomainBonus);
              });
              domainGrantedFeatSpecs.forEach(df => {
                row.feats.push(`[Domain Bonus] ${df.name}`);
              });
            }
          }
        });
      }

      // Sync top-level character.feats with full V2 Feat objects for RuleEngine, Metamagic, Prerequisites & Feat Cards
      if (!Array.isArray(character.feats)) character.feats = [];
      character.feats = character.feats.filter(f => {
        if (!f) return false;
        if (typeof f === 'object' && f.isDomainBonus) return false;
        const fName = typeof f === 'string' ? f : (f?.name || '');
        return !fName.startsWith('[Domain Bonus]');
      });
      domainGrantedFeatSpecs.forEach(df => {
        character.feats.push(df);
      });

      if (!Array.isArray(character.specialAbilities)) character.specialAbilities = [];
      character.specialAbilities = character.specialAbilities.filter(a => {
        if (!a) return false;
        if (typeof a === 'object' && a.isDomainBonus) return false;
        const n = typeof a === 'string' ? a : (a?.name || '');
        return !/^⚜️\s*Domain:/i.test(n) && !/\bDomain\s*\(Granted Power\)/i.test(n) && !/\bDomain\s*SLA\)/i.test(n);
      });
      chosen.forEach(d => {
        const meta = resolveDomainDef(d);
        const benefitText = (d === 'War' && favWeapon)
          ? `Free Martial Weapon Proficiency (${favWeapon}) and Weapon Focus (${favWeapon}).`
          : (meta?.grants?.grantedPower?.text || meta?.grantedPower?.description || (typeof meta?.grantedPower === 'string' ? meta.grantedPower : '') || meta?.text || meta?.description || `${d} Domain Granted Power`);
        character.specialAbilities.push({
          schemaVersion: 3,
          name: `⚜️ ${d} Domain (Granted Power)`,
          source: 'Cleric Domain',
          category: 'Special Ability',
          benefit: benefitText,
          effects: Array.isArray(meta?.effects) ? JSON.parse(JSON.stringify(meta.effects)) : [],
          ruleFlags: meta?.ruleFlags ? JSON.parse(JSON.stringify(meta.ruleFlags)) : {},
          isDomainBonus: true,
          domainSource: d,
          active: true
        });

        // Also sync any explicit Domain Active SLA / Power into character.specialAbilities with full V3 relationships
        const slas = meta?.grants?.grantedPower?.spellLikeAbilities || meta?.grantedPower?.spellLikeAbilities || meta?.spellLikeAbilities || [];
        if (Array.isArray(slas)) {
          slas.forEach(sla => {
            const slaName = typeof sla === 'string' ? sla : (sla?.name || '');
            const slaUses = (typeof sla === 'object' && sla?.uses) ? sla.uses : '1/day';
            if (!slaName || slaUses === 'None') return;
            let slaDef = null;
            if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
              slaDef = masterDb.find(e => e && String(e.name || '').toLowerCase() === slaName.toLowerCase());
            }
            if (!slaDef && window.SrdCompendium && typeof window.SrdCompendium.getByName === 'function') {
              slaDef = window.SrdCompendium.getByName(slaName, 'Spell') || window.SrdCompendium.getByName(slaName, 'Feat');
            }
            const slaDesc = sla?.desc || slaDef?.shortDescription || slaDef?.benefit || slaDef?.description || benefitText;
            character.specialAbilities.push({
              schemaVersion: 3,
              name: `⚜️ ${slaName} (${d} Domain SLA)`,
              source: `${d} Domain`,
              category: 'Spell-Like Ability',
              action: slaDef?.action || 'Standard Action',
              uses: slaUses,
              benefit: `[${slaUses}] ${slaDesc}`,
              effects: Array.isArray(slaDef?.effects) ? JSON.parse(JSON.stringify(slaDef.effects)) : [],
              ruleFlags: slaDef?.ruleFlags ? JSON.parse(JSON.stringify(slaDef.ruleFlags)) : {},
              isDomainBonus: true,
              domainSource: d,
              active: true
            });
          });
        }
      });

      if (typeof resolveClericEnergyPolicy === 'function' && character.spellcasting) {
        const policy = resolveClericEnergyPolicy(character);
        if (policy.forcedMode) {
          character.spellcasting.clericSpontaneousMode = policy.forcedMode;
        }
      }

      if (typeof autoSyncCharacterClassSkills === 'function') {
        autoSyncCharacterClassSkills(character, false);
      }
    }

    function selectClericDomain(domainName, ctxOverride = null) {
      if (!character) return;
      if (!character.spellcasting) character.spellcasting = {};
      const ctx = ctxOverride || window._activeClericDomainPickerCtx || { levelIdx: 0, slotIdx: 0 };
      const current = Array.isArray(character.spellcasting.domains) ? [...character.spellcasting.domains] : [];
      current[ctx.slotIdx] = domainName;
      character.spellcasting.domains = current.filter((d, idx) => idx < 2);

      syncClericDomainsToCharacterSpecialAbilities();
      if (typeof calculateDivineSlots === 'function') {
        calculateDivineSlots();
      }
      saveStateToStorage(true);
      renderAll();

      const meta = (window.SrdCompendium && typeof window.SrdCompendium.getDomain === 'function')
        ? window.SrdCompendium.getDomain(domainName)
        : (typeof DND35_CLERIC_DOMAINS === 'object' ? DND35_CLERIC_DOMAINS[domainName] : null);
      showDiceTopToast({
        icon: '⚜️',
        title: `${domainName} Domain Selected`,
        breakdown: meta?.grants?.grantedPower?.text || meta?.grantedPower?.description || meta?.grantedPower || meta?.text || meta?.description || `Granted Power & Domain Spells unlocked.`,
        total: `Domain ${ctx.slotIdx + 1}/2`
      });
    }

    function clearClericDomainSlot(slotIdx) {
      if (!character || !character.spellcasting || !Array.isArray(character.spellcasting.domains)) return;
      character.spellcasting.domains.splice(slotIdx, 1);
      syncClericDomainsToCharacterSpecialAbilities();
      if (typeof calculateDivineSlots === 'function') {
        calculateDivineSlots();
      }
      saveStateToStorage(true);
      renderAll();
    }

    // ====================================================
    // 🐾 COMPANION & MOUNT MANAGEMENT MODAL (Madde D)
    // ====================================================
    let _activeCompanionModalType = 'animal_companion';
    let _activeCompanionModalAnimalId = null;
    let _activeCompanionModalEditId = null;

    function getCharacterCompanionsList(charObj) {
      const c = charObj || character;
      if (!c || !Array.isArray(c.companions)) return [];
      return c.companions.filter(x => x && x.baseMonsterId);
    }

    function getActiveProgressionCompanion(charObj) {
      const c = charObj || character;
      if (!c) return null;
      if (window.CharStore && typeof window.CharStore.getActiveCompanion === 'function') {
        return window.CharStore.getActiveCompanion(c);
      }
      const list = Array.isArray(c.companions) ? c.companions.filter(x => x && x.baseMonsterId) : [];
      if (list.length === 0) return null;
      return list.find(x => String(x.id) === String(c.activeCompanionId)) || list[0];
    }

    function isCharacterCompanionEligible(charObj) {
      const c = charObj || character;
      if (!c) return false;
      if (Array.isArray(c.companions) && c.companions.some(x => x && x.baseMonsterId)) return true;
      const v3Grants = window.CharStore?.getSheet?.()?.companions?.grants
        || c.legoEvaluation?.grantedCapabilities?.companionEntities;
      if (Array.isArray(v3Grants) && v3Grants.length > 0) return true;

      const companionRegex = /animal companion|summon familiar|familiar|special mount|fiendish servant|wild cohort|obtain familiar|improved familiar|draconic familiar|celestial familiar|dragonfamiliar|bonded mount|eidolon/i;
      const progClasses = Array.isArray(c.levelProgression) ? c.levelProgression : [];
      if (progClasses.some(p => p && (String(p.classId || '').toLowerCase() === 'cls-summoner' || /\bsummoner\b/i.test(String(p.className || ''))))) return true;
      if (/\bsummoner\b/i.test(String(c.classes || ''))) return true;

      // Check feats
      const feats = Array.isArray(c.feats) ? c.feats : [];
      for (const f of feats) {
        const name = typeof f === 'string' ? f : (f?.name || '');
        if (companionRegex.test(name)) return true;
      }

      // Check specialAbilities
      const abilities = Array.isArray(c.specialAbilities) ? c.specialAbilities : [];
      for (const a of abilities) {
        const name = typeof a === 'string' ? a : (a?.name || '');
        if (companionRegex.test(name)) return true;
      }

      // Check levelProgression feats & classFeatures
      const prog = Array.isArray(c.levelProgression) ? c.levelProgression : [];
      for (const p of prog) {
        const pFeats = Array.isArray(p?.feats) ? p.feats : [];
        for (const fn of pFeats) {
          if (typeof fn === 'string' && companionRegex.test(fn)) return true;
        }
        const pFeatures = Array.isArray(p?.classFeatures) ? p.classFeatures : [];
        for (const cf of pFeatures) {
          if (typeof cf === 'string' && companionRegex.test(cf)) return true;
        }
      }

      return false;
    }

    const COMPANION_SRD_TRICKS = ['Attack', 'Attack Any Target', 'Come', 'Defend', 'Down', 'Fetch', 'Guard', 'Heel', 'Perform', 'Seek', 'Stay', 'Track', 'Work'];
    const COMPANION_ANIMAL_FEAT_NAMES = new Set([
      'acrobatic', 'agile', 'alertness', 'athletic', 'blind-fight', 'dodge', 'endurance',
      'great fortitude', 'improved bull rush', 'improved initiative', 'improved natural armor',
      'improved natural attack', 'improved overrun', 'iron will', 'lightning reflexes',
      'mobility', 'multiattack', 'power attack', 'run', 'skill focus', 'spring attack',
      'stealthy', 'toughness', 'track', 'weapon finesse', 'weapon focus'
    ]);

    function getCompanionCustomV3Monsters() {
      const out = [];
      const seen = new Set();
      const add = (e) => {
        if (!e || typeof e !== 'object' || !e.id || !e.name) return;
        const isMon = e.blueprint === 'monster' || String(e.type || '').toLowerCase() === 'monster' || (e.monster && typeof e.monster === 'object');
        if (!isMon || seen.has(e.id)) return;
        seen.add(e.id);
        out.push({ id: e.id, name: `⚒️ ${e.name} (V3 Custom)`, minLevel: 0, levelAdj: 0, isCustomV3: true });
      };
      if (character && character.customEntries && typeof character.customEntries === 'object') {
        Object.values(character.customEntries).forEach(add);
      }
      if (character && Array.isArray(character.customDb)) {
        character.customDb.forEach(add);
      }
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb) && masterDb !== character?.customDb) {
        masterDb.forEach(add);
      }
      return out;
    }

    function getCompanionFeatCatalog(intUnlocked) {
      const out = [
        { id: 'feat-improved-natural-attack', name: 'Improved Natural Attack', summary: 'Primary natural attack +1 die step', isCustomV3: false }
      ];
      const seen = new Set(['feat-improved-natural-attack', 'improved natural attack']);
      const addEntry = (e, isCustom) => {
        if (!e || !e.name) return;
        const low = String(e.name).toLowerCase().trim();
        const id = String(e.id || low);
        if (seen.has(id) || seen.has(low)) return;
        const isFeat = e.blueprint === 'feat' || String(e.type || '').toLowerCase() === 'feat';
        if (!isFeat) return;
        if (!isCustom && !intUnlocked && !COMPANION_ANIMAL_FEAT_NAMES.has(low)) return;
        seen.add(id);
        seen.add(low);
        out.push({
          id,
          name: e.name,
          summary: String(e.shortDescription || e.benefit || '').slice(0, 64),
          isCustomV3: Boolean(isCustom)
        });
      };
      if (character && character.customEntries && typeof character.customEntries === 'object') {
        Object.values(character.customEntries).forEach(e => addEntry(e, true));
      }
      if (character && Array.isArray(character.customDb)) {
        character.customDb.forEach(e => addEntry(e, true));
      }
      if (window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function') {
        (window.SrdCompendium.getAllLoaded(['Feat']) || []).forEach(e => addEntry(e, false));
      } else if (window.SrdCompendium && typeof window.SrdCompendium.getAll === 'function') {
        (window.SrdCompendium.getAll() || []).forEach(e => addEntry(e, false));
      }
      return out.sort((a, b) => {
        if (a.isCustomV3 !== b.isCustomV3) return a.isCustomV3 ? -1 : 1;
        return String(a.name).localeCompare(String(b.name));
      });
    }


    function openCompanionModal(initialTab = 'overview', initialKind = null) {
      if (!isCharacterCompanionEligible(character)) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: '🐾',
            title: 'Prerequisite Not Met',
            breakdown: 'Add the required feat or class feature (Animal Companion, Summon Familiar, Special Mount, Obtain Familiar, Wild Cohort) first.',
            total: 'Locked'
          });
        }
        return;
      }
      if (window.CalmModals && typeof window.CalmModals.openCompanionModal === 'function') {
        window.CalmModals.openCompanionModal(initialTab, initialKind);
      }
    }

    async function dismissCompanion(compId) {
      const target = compId
        ? (character?.companions || []).find(c => c && String(c.id) === String(compId))
        : getActiveProgressionCompanion(character);
      if (!character || !target) return;
      if (!(await DnDUI.confirm(`Are you sure you want to dismiss ${target.name || 'your companion'}?`, { tone: 'danger' }))) return;

      let usedStore = false;
      if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
        if (!window.CharStore.getDoc()) window.CharStore._syncExternalCharacterRef(character);
        window.CharStore.dispatch({
          type: 'companion/dismiss',
          payload: { compId: target.id },
          meta: { label: `Dismiss Companion (${target.name || 'Companion'})` }
        });
        usedStore = true;
      }

      if (!usedStore) saveStateToStorage(true);
      renderAll({ skipRecompute: usedStore });

      showDiceTopToast({
        icon: '🐾',
        title: 'Companion Dismissed',
        breakdown: 'Companion has been unbound from the character sheet.',
        total: 'Dismissed'
      });
    }

    window.isCharacterCompanionEligible = isCharacterCompanionEligible;
    window.openCompanionModal = openCompanionModal;
    window.dismissCompanion = dismissCompanion;

    // Phase R6: Delegated Progression Action Handlers — strictly (el, data, event)
    if (typeof Actions !== 'undefined' && typeof Actions.register === 'function') {
      Actions.register('progression:open-companion-modal', (el, data, event) => {
        openCompanionModal((data && data.tab) || 'overview', (data && data.kind) || null);
      });
      Actions.register('progression:open-cleric-domain-picker', (el, data, event) => {
        openClericDomainPickerModal(Number(data.levelIdx) || 0, Number(data.slotIdx) || 0);
      });
      Actions.register('progression:open-quick-feat-picker', (el, data, event) => {
        const lvlIdx = Number(data.levelIdx) || 0;
        const cat = data.category || null;
        const locked = data.locked === 'true' ? true : null;
        openQuickFeatPickerForLevel(lvlIdx, cat, locked);
      });
      Actions.register('progression:open-change-level-class', (el, data, event) => {
        openChangeLevelClassModal(Number(data.levelIdx) || 0);
      });
      Actions.register('prog:sync-class-skills', (el, data, event) => {
        if (typeof autoSyncClassSkills === 'function') autoSyncClassSkills(true);
      });
      Actions.register('prog:recalc-skill-pts', () => {
        if (typeof recalculateProgressionSkillPoints === 'function') recalculateProgressionSkillPoints();
      });
      Actions.register('prog:open-custom-skill-modal', (el, data, event) => {
        if (typeof openCustomSkillModal === 'function') openCustomSkillModal();
      });
    }

    if (typeof window !== 'undefined' && window.CalmModals && typeof window.CalmModals.registerBridge === 'function') {
      window.CalmModals.registerBridge('progression', {
        getAvailableClassDefs: () => (typeof getAvailableClassDefs === 'function' ? getAvailableClassDefs() : {}),
        ensureClassSplatChunks: () => (typeof ensureClassSplatChunks === 'function' ? ensureClassSplatChunks() : undefined),
        isClassHiddenByEdition: (cName, def) => (typeof isClassHiddenByEdition === 'function' ? isClassHiddenByEdition(cName, def) : false),
        getPickerClassLevelCap: (cName, def, excludeIdx = -1) => getPickerClassLevelCap(cName, def, excludeIdx),
        checkClassPrereqs: (cName, def) => (typeof checkClassPrerequisites === 'function' ? checkClassPrerequisites(cName, def) : { hasPrereqs: false, allMet: true, checks: [] }),
        getClassLevelStats: (def, lvl) => getClassLevelStats(def, lvl),
        getClassFeaturesForLevel: (def, lvl) => getClassFeaturesForLevel(def, lvl),
        getCombinedFeatCatalog: (includeAll) => (typeof getCombinedFeatCatalog === 'function' ? getCombinedFeatCatalog(includeAll) : []),
        checkFeatPrereqs: (item, offset, lvlIdx, slotContractOverride = null) => (typeof checkFeatPrerequisites === 'function' ? checkFeatPrerequisites(item, offset, lvlIdx, slotContractOverride) : { allMet: true, hasPrereqs: false, checks: [] }),
        getBonusFeatSlotInfo: (levelIdx) => {
          const prog = character?.levelProgression || [];
          const idx = Math.max(0, Math.min(prog.length - 1, Number(levelIdx) || 0));
          const lvlObj = prog[idx];
          const className = lvlObj ? lvlObj.className : '';
          let classLvl = 0;
          for (let i = 0; i <= idx && i < prog.length; i++) {
            if (prog[i] && prog[i].className === className) classLvl++;
          }
          const rhd = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getCharacterRacialHd === 'function') ? RuleEngine.getCharacterRacialHd(character) : 0;
          const slotCharLevel = rhd + (Number(lvlObj?.level) || (idx + 1));
          const cf = (typeof RuleEngine !== 'undefined' && RuleEngine.getClassLevelFeatures)
            ? RuleEngine.getClassLevelFeatures(className, classLvl, character)
            : { hasBonusFeat: false, bonusFeatContract: null };
          const combined = typeof getCombinedFeatCatalog === 'function' ? getCombinedFeatCatalog(true) : [];
          const pool = filterFeatsByBonusContract(combined, cf.bonusFeatContract || null, slotCharLevel);
          return {
            hasBonusFeat: Boolean(cf.hasBonusFeat),
            contract: cf.bonusFeatContract || null,
            pool
          };
        },
        resolveFeatSlotTarget: (levelIdx = null, preferredCategory = null, lockedParam = null) => {
          const prog = Array.isArray(character?.levelProgression) ? character.levelProgression : [];
          if (prog.length === 0) return { levelIdx: 0, category: preferredCategory || 'Regular Feat', locked: false, openSlots: [] };
          const rhd = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getCharacterRacialHd === 'function') ? RuleEngine.getCharacterRacialHd(character) : 0;
          const _resRs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
            ? RuleEngine.getActiveRuleset(character, { allowNull: true })
            : null;
          const featMode = character?.settings?.featMode || _resRs?.defaultFeatMode || 'Standard 3.5e (1, 3, 6, 9, 12, 15, 18)';
          const isHuman = _raceFeatBonus1(character);
          const getOpenSlotsForRow = (idx) => {
            const lvlObj = prog[idx];
            if (!lvlObj) return [];
            const lvlNum = Number(lvlObj.level) || (idx + 1);
            const totalHdAtRow = rhd + lvlNum;
            const cName = lvlObj.className || 'Class';
            let classLvl = 0;
            for (let i = 0; i <= idx; i++) {
              if (prog[i] && prog[i].className === cName) classLvl++;
            }
            const cf = (typeof RuleEngine !== 'undefined' && RuleEngine.getClassLevelFeatures)
              ? RuleEngine.getClassLevelFeatures(cName, classLvl, character)
              : { hasBonusFeat: false };
            const regularFeats = [];
            const classBonusFeats = [];
            const otherBonusFeats = [];
            const flawsAtLevel = [];
            const flawBonusAtLevel = [];
            (Array.isArray(lvlObj.feats) ? lvlObj.feats : []).forEach(fStr => {
              const str = String(fStr);
              if (str.includes('+1 Stat') || str.includes('Stat:')) return;
              if (getFeatOptionKind(str)) { otherBonusFeats.push(fStr); return; }
              if (str.includes('[Flaw Bonus]')) { otherBonusFeats.push(fStr); flawBonusAtLevel.push(fStr); }
              else if (isFlawFeatString(fStr)) { otherBonusFeats.push(fStr); flawsAtLevel.push(fStr); }
              else if (str.includes('[Bonus]') || str.includes('[Extra Bonus]') || str.includes('Bonus')) { classBonusFeats.push(fStr); }
              else if (str.includes('[Homebrew]') || str.includes('Boon') || str.includes('DM Grant') || str.includes('[Racial]') || str.includes('[Extra Racial]') || str.includes('[Invocation]') || str.includes('[Extra Invocation]') || str.includes('Invocation') || str.includes('Caster Lvl') || str.includes('+1 Primary CL')) { otherBonusFeats.push(fStr); }
              else { regularFeats.push(fStr); }
            });
            const open = [];
            if (isLevelQualifiesForFeat(totalHdAtRow, featMode) && !regularFeats.some(f => !String(f).includes('[Extra]'))) open.push('Regular Feat');
            if (cf.hasBonusFeat && !classBonusFeats.some(f => !String(f).includes('[Extra'))) open.push('Class Bonus Feat');
            if (lvlNum === 1 && isHuman && !otherBonusFeats.some(f => String(f).includes('[Racial]'))) open.push('Racial Trait');
            if (_resRs?.drawbackRules?.grantsBonusFeat !== false && flawsAtLevel.length > flawBonusAtLevel.length) open.push('Flaw Bonus Feat');
            return open;
          };
          if (levelIdx === null || levelIdx === undefined) {
            let lastActiveIdx = 0;
            for (let pass = 0; pass < 2; pass++) {
              for (let i = 0; i < prog.length; i++) {
                const row = prog[i];
                if (!row) continue;
                if (pass === 0 && row.active === false) continue;
                if (row.active !== false) lastActiveIdx = i;
                const openSlots = getOpenSlotsForRow(i);
                if (openSlots.length > 0 && (!preferredCategory || openSlots.includes(preferredCategory))) {
                  return {
                    levelIdx: i,
                    category: preferredCategory || openSlots[0],
                    locked: lockedParam === false ? false : true,
                    openSlots
                  };
                }
              }
            }
            return { levelIdx: lastActiveIdx, category: preferredCategory || 'Regular Feat', locked: false, openSlots: [] };
          }
          const idx = Math.max(0, Math.min(prog.length - 1, Number(levelIdx) || 0));
          const openSlots = getOpenSlotsForRow(idx);
          if (lockedParam === true) {
            return { levelIdx: idx, category: preferredCategory || openSlots[0] || 'Regular Feat', locked: true, openSlots };
          }
          if (lockedParam === false) {
            return { levelIdx: idx, category: preferredCategory || 'Regular Feat', locked: false, openSlots };
          }
          if (preferredCategory) {
            return { levelIdx: idx, category: preferredCategory, locked: true, openSlots };
          }
          if (openSlots.length > 0) {
            return { levelIdx: idx, category: openSlots[0], locked: true, openSlots };
          }
          return { levelIdx: idx, category: 'Regular Feat', locked: false, openSlots: [] };
        },
        getClericDomainDmOverride: () => Boolean(_clericDomainDmOverride),
        setClericDomainDmOverride: (v) => { _clericDomainDmOverride = Boolean(v); },
        getAllWarlockInvocations: () => (typeof getAllWarlockInvocations === 'function' ? getAllWarlockInvocations() : []),
        getWarlockMaxTierForLevel: (lvl) => (typeof getWarlockMaxTierForLevel === 'function' ? getWarlockMaxTierForLevel(lvl) : 'Least'),
        isWarlockEnabledForLevel: (idx) => (typeof isWarlockEnabledForLevel === 'function' ? isWarlockEnabledForLevel(idx) : false),
        isWarlockInvocationLevel: (lvl) => (typeof isWarlockInvocationLevel === 'function' ? isWarlockInvocationLevel(lvl) : false),
        isLevelQualifiesForFeat: (lvl, mode) => (typeof isLevelQualifiesForFeat === 'function' ? isLevelQualifiesForFeat(lvl, mode) : false),
        raceFeatBonus1: (c) => _raceFeatBonus1(c),
        raceSkillBonus: (c) => _raceSkillBonus(c),
        isFlawFeatString: (s) => isFlawFeatString(s),
        getFeatOptionKind: (s) => getFeatOptionKind(s),
        getLevelStatIncrease: (lvl) => getLevelStatIncrease(lvl),
        selectStatForLevel: (idx, statKey) => selectStatForLevel(idx, statKey),
        toggleLevelActive: (idx) => toggleLevelActive(idx),
        deleteLevelRow: (idx) => deleteLevelRow(idx),
        rerollLevelHp: (idx) => {
          if (!character) return false;
          const prog = character.levelProgression || [];
          const row = prog[idx];
          if (!row) return false;
          const hdNum = parseInt(String(row.hd || 'd8').replace(/\D/g, ''), 10) || 8;
          const rolled = Math.floor(Math.random() * hdNum) + 1;
          row.hpPending = false;
          const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
          if (usedStore) {
            CharStore.dispatch({
              type: 'progression/updateLevelRow',
              payload: { mode: 'setHp', levelIndex: idx, hpGain: rolled },
              meta: { label: `Reroll Lv ${idx + 1} HP (+${rolled})` }
            });
          } else {
            const oldHp = Number(row.hpGain) || 0;
            row.hpGain = rolled;
            if (row.active !== false && character.hp) {
              if (character.hp.baseMax === undefined) character.hp.baseMax = Math.max(1, (Number(character.hp.max) || 10) - (Number(character.hp.conBonusHp) || 0));
              character.hp.baseMax = Math.max(1, (Number(character.hp.baseMax) || 1) + (rolled - oldHp));
              character.hp.max = Math.max(1, character.hp.baseMax + (Number(character.hp.conBonusHp) || 0));
            }
          }
          if (!usedStore) saveStateToStorage(true);
          renderLevelProgression();
          renderAll({ skipRecompute: usedStore });
          if (typeof showDiceTopToast === 'function') {
            showDiceTopToast({
              icon: '💚',
              title: `Level ${row.level || idx + 1} HP Rerolled`,
              breakdown: `Rolled ${rolled} on d${hdNum} (${row.className || 'Class'}) + CON`,
              total: `+${rolled} HP`
            });
          }
          return rolled;
        },
        addLevelWithClass: (className, opts = {}) => {
          if (!character) return false;
          const prog = character.levelProgression || [];
          const nextLvl = prog.length + 1;
          const defs = getAvailableClassDefs();
          const def = defs[className] || (typeof RuleEngine !== 'undefined' && typeof RuleEngine._getClassDefsCache === 'function' ? RuleEngine._getClassDefsCache(character)[className] : null) || { hd: 8, bab: 0.75, fort: 'poor', ref: 'poor', will: 'good', skills: 4 };
          const cap = getPickerClassLevelCap(className, def, -1);
          if (cap && cap.atCap) {
            warnClassAtMaxLevel(className, cap);
            return false;
          }
          const intMod = _getPermIntMod(character);
          const isHuman = _raceSkillBonus(character);
          let clsCount = 0;
          prog.forEach(p => { if (p && p.className === className) clsCount++; });
          const targetClassLvl = clsCount + 1;
          const hdNum = Number(def.hd) || 8;
          const hasInactiveBefore = prog.some(p => p && p.active === false);
          const isActive = (opts.plan || hasInactiveBefore) ? false : true;
          const hpMethod = opts.hpMode || character.settings?.hpMethod || 'avg';
          let hpGain = Number(opts.hpGain) || 0;
          if (!isActive) {
            hpGain = 0;
          } else if (!hpGain) {
            if (nextLvl === 1 || hpMethod === 'max') hpGain = hdNum;
            else if (hpMethod === 'avg') hpGain = Math.floor(hdNum / 2) + 1;
            else hpGain = Math.floor(Math.random() * hdNum) + 1;
          }
          const skillPts = _calcSkillPtsForLevel(def.skills || 2, intMod, isHuman, nextLvl === 1);
          const autoData = (typeof RuleEngine !== 'undefined' && RuleEngine.getClassLevelFeatures) ? RuleEngine.getClassLevelFeatures(className, targetClassLvl) : { features: [] };
          const autoFeatures = autoData.features || [];
          const rowObj = {
            level: nextLvl,
            active: isActive,
            className,
            hd: `d${hdNum}`,
            hpGain,
            hpPending: !isActive,
            bab: def.bab >= 1.0 ? 1 : 0,
            fort: def.fort === 'good' ? 1 : 0,
            ref: def.ref === 'good' ? 1 : 0,
            will: def.will === 'good' ? 1 : 0,
            skillPts,
            feats: [],
            specialAbilities: [...autoFeatures],
            statIncreased: null,
            notes: autoFeatures.length > 0 ? autoFeatures.join(', ') : `${className} level added`
          };
          const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
          if (usedStore) {
            CharStore.dispatch({ type: 'progression/updateLevelRow', payload: { mode: 'add', row: rowObj }, meta: { label: `Add Level ${nextLvl} (${className})` } });
          } else {
            prog.push(rowObj);
            if (isActive) {
              if (!character.hp) character.hp = { current: 10, max: 10, temp: 0, nonlethal: 0 };
              const curHpBefore = Number(character.hp.current);
              if (character.hp.baseMax === undefined || character.hp.baseMax === null) {
                character.hp.baseMax = Math.max(1, (Number(character.hp.max) || 0) - (Number(character.hp.conBonusHp) || 0));
              }
              character.hp.baseMax = Math.max(1, (Number(character.hp.baseMax) || 0) + hpGain);
              character.hp.max = Math.max(1, character.hp.baseMax + (Number(character.hp.conBonusHp) || 0));
              if (!Number.isNaN(curHpBefore)) character.hp.current = curHpBefore;
            }
          }
          recalculateCharacterClassSummary();
          if (!usedStore) saveStateToStorage(true);
          renderLevelProgression();
          renderAll({ skipRecompute: usedStore });
          if (typeof showDiceTopToast === 'function') {
            if (isActive) {
              const methodLbl = nextLvl === 1 ? 'Lv 1 Max' : (hpMethod === 'max' ? 'Max' : (hpMethod === 'avg' ? 'Avg' : 'Roll'));
              showDiceTopToast({
                icon: '💚',
                title: `Level ${nextLvl} (${className})`,
                breakdown: `HP +${hpGain} (d${hdNum} ${methodLbl}) + CON`,
                total: `+${hpGain} HP`
              });
            } else {
              showDiceTopToast({
                icon: '📋',
                title: `Planned Level ${nextLvl} (${className})`,
                breakdown: `HP deferred until activated (Table Rule: ${String(hpMethod).toUpperCase()}).`,
                total: 'PLAN'
              });
            }
          }
          return true;
        },
        changeLevelClass: (idx, newClass, opts = {}) => {
          if (!character) return false;
          const prog = character.levelProgression || [];
          if (idx < 0 || idx >= prog.length) return false;
          const defs = getAvailableClassDefs();
          const def = defs[newClass] || (typeof RuleEngine !== 'undefined' && typeof RuleEngine._getClassDefsCache === 'function' ? RuleEngine._getClassDefsCache(character)[newClass] : null) || { hd: 8, bab: 0.75, fort: 'poor', ref: 'poor', will: 'good', skills: 4 };
          const cap = getPickerClassLevelCap(newClass, def, idx);
          if (cap && cap.atCap) {
            warnClassAtMaxLevel(newClass, cap);
            return false;
          }
          const intMod = _getPermIntMod(character);
          const isHuman = _raceSkillBonus(character);
          const hdNum = Number(def.hd) || 8;
          const isRowActive = prog[idx].active !== false;
          const hpMethod = opts.hpMode || character.settings?.hpMethod || 'avg';
          let hpGain = Number(opts.hpGain) || 0;
          if (!isRowActive) {
            hpGain = 0;
            prog[idx].hpPending = true;
          } else if (!hpGain) {
            if (idx === 0 || hpMethod === 'max') hpGain = hdNum;
            else if (hpMethod === 'avg') hpGain = Math.floor(hdNum / 2) + 1;
            else hpGain = Number(prog[idx].hpGain) || (Math.floor(Math.random() * hdNum) + 1);
          }
          let classLvlCount = 0;
          for (let i = 0; i <= idx; i++) {
            if ((i === idx ? newClass : prog[i].className) === newClass) classLvlCount++;
          }
          const oldSa = Array.isArray(prog[idx].specialAbilities) ? [...prog[idx].specialAbilities] : [];
          const autoData = (typeof RuleEngine !== 'undefined' && RuleEngine.getClassLevelFeatures) ? RuleEngine.getClassLevelFeatures(newClass, classLvlCount) : { features: [] };
          const autoFeatures = autoData.features || [];
          const nextSkillPts = _calcSkillPtsForLevel(def.skills || 2, intMod, isHuman, idx === 0);
          const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
          if (usedStore) {
            CharStore.dispatch({
              type: 'progression/updateLevelRow',
              payload: {
                mode: 'setClass',
                levelIndex: idx,
                className: newClass,
                hd: `d${hdNum}`,
                hpGain,
                skillPts: nextSkillPts,
                bab: def.bab >= 1.0 ? 1 : 0,
                fort: def.fort === 'good' ? 1 : 0,
                ref: def.ref === 'good' ? 1 : 0,
                will: def.will === 'good' ? 1 : 0,
                specialAbilities: autoFeatures,
                notes: autoFeatures.length ? autoFeatures.join(', ') : `Updated to ${newClass}`
              },
              meta: { label: `Change Level ${idx + 1} to ${newClass}` }
            });
          } else {
            Object.assign(prog[idx], {
              className: newClass,
              hd: `d${hdNum}`,
              hpGain,
              skillPts: nextSkillPts,
              specialAbilities: autoFeatures,
              notes: autoFeatures.length ? autoFeatures.join(', ') : `Updated to ${newClass}`
            });
          }
          if (typeof window.pruneOrphanedLevelAbilitiesAndFeats === 'function') {
            window.pruneOrphanedLevelAbilitiesAndFeats(character, { specialAbilities: oldSa });
          }
          recalculateCharacterClassSummary();
          if (!usedStore) saveStateToStorage(true);
          renderLevelProgression();
          renderAll({ skipRecompute: usedStore });
          return true;
        },
        addFeatToLevel: (levelIdx, featObjOrName, opts = {}) => {
          if (!character) return false;
          const idx = Math.max(0, Number(levelIdx) || 0);
          const row = (character.levelProgression || [])[idx];
          if (!row) return false;
          const rawName = typeof featObjOrName === 'string' ? featObjOrName : (featObjOrName && featObjOrName.name) || '';
          if (!rawName.trim()) return false;
          const targetChoice = String(opts.targetText || '').trim();
          const finalName = targetChoice && !rawName.includes(`(${targetChoice})`) ? `${rawName} (${targetChoice})` : rawName;
          const category = opts.category || (typeof featObjOrName === 'object' && featObjOrName?.category) || 'Regular Feat';
          const isExtra = opts.locked === false;
          let prefix = '';
          if (category === 'Class Bonus Feat') prefix = isExtra ? '⚔️ [Extra Bonus] ' : '⚔️ [Bonus] ';
          else if (category === 'Homebrew') prefix = '🌟 [Homebrew] ';
          else if (category === 'Flaw') prefix = '⚠️ [Flaw] ';
          else if (category === 'Flaw Bonus Feat') prefix = '🎖️ [Flaw Bonus] ';
          else if (category === 'Racial Trait') prefix = isExtra ? '🧬 [Extra Racial] ' : '🧬 [Racial] ';
          else if (category === 'Special Ability') prefix = '✨ ';
          else if (category === 'Warlock Invocation') prefix = isExtra ? '🔮 [Extra Invocation] ' : '🔮 [Invocation] ';
          else if (category === 'Trait') prefix = '🧬 [Trait] ';
          else if (category === 'Skill Trick') prefix = '💪 [Skill Trick] ';
          else prefix = isExtra ? '🎖️ [Extra] ' : '🎖️ ';
          const formatted = `${prefix}${finalName}`;
          const srcObj = typeof featObjOrName === 'object' ? featObjOrName : (getCombinedFeatCatalog(true).find(f => f.name.toLowerCase() === rawName.toLowerCase()) || {});
          const featPayload = category === 'Special Ability' ? null : {
            ...(srcObj.id ? { id: srcObj.id } : {}),
            schemaVersion: 3,
            name: finalName,
            type: (category === 'Flaw' || category === 'Trait' || category === 'Skill Trick') ? category : 'Feat',
            category,
            benefit: srcObj.benefit || srcObj.description || '',
            source: `Level ${row.level} (${row.className})`,
            ...(targetChoice ? { choice: targetChoice, chosenOption: targetChoice } : {}),
            ...(Array.isArray(srcObj.effects) ? { effects: JSON.parse(JSON.stringify(srcObj.effects)) } : {}),
            ...(Array.isArray(srcObj.modes) ? { modes: JSON.parse(JSON.stringify(srcObj.modes)) } : {})
          };
          const saPayload = (category === 'Special Ability' || category === 'Warlock Invocation') ? {
            ...(srcObj.id ? { id: srcObj.id } : {}),
            schemaVersion: 3,
            name: category === 'Warlock Invocation' ? `${finalName} (Invocation)` : finalName,
            category,
            benefit: srcObj.benefit || srcObj.description || '',
            source: `Level ${row.level} (${row.className})`,
            ...(Array.isArray(srcObj.effects) ? { effects: JSON.parse(JSON.stringify(srcObj.effects)) } : {})
          } : null;
          const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
          if (usedStore) {
            CharStore.dispatch({
              type: 'progression/addFeat',
              payload: {
                levelIndex: idx,
                category,
                featName: finalName,
                featString: formatted,
                featObj: featPayload,
                specialAbilityObj: saPayload,
                isToughness: Boolean(featPayload && featPayload.id === 'feat-toughness')
              },
              meta: { label: `Add ${category}: ${finalName} (Lv.${row.level})` }
            });
          } else {
            if (category === 'Special Ability') {
              if (!Array.isArray(row.specialAbilities)) row.specialAbilities = [];
              row.specialAbilities.push(formatted);
            } else {
              if (!Array.isArray(row.feats)) row.feats = [];
              row.feats.push(formatted);
            }
          }
          recalculateCharacterClassSummary();
          if (!usedStore) saveStateToStorage(true);
          renderLevelProgression();
          renderAll({ skipRecompute: usedStore });
          return true;
        },
        removeFeatFromLevel: (levelIdx, featName, isAbility = false) => {
          if (!character || !featName) return false;
          const usedStore = (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function');
          if (usedStore) {
            CharStore.dispatch({
              type: 'progression/removeFeat',
              payload: { levelIndex: Number(levelIdx), featName, isAbility: Boolean(isAbility) },
              meta: { label: `Remove ${featName}` }
            });
          }
          recalculateCharacterClassSummary();
          if (!usedStore) saveStateToStorage(true);
          renderLevelProgression();
          renderAll({ skipRecompute: usedStore });
          return true;
        },
        ensureAllSkills: (c) => ensureAllSkills(c || character),
        getCoreSkills: () => (typeof DND35_CORE_SKILLS !== 'undefined' ? DND35_CORE_SKILLS : []),
        getConsolidatedSkillGroups: () => getConsolidatedSkillGroups(),
        getDefaultConsolidatedSkillGroups: () => JSON.parse(JSON.stringify(DEFAULT_CONSOLIDATED_SKILL_GROUPS)),
        calculateTotalSkillPoints: (c) => calculateTotalSkillPoints(c || character),
        calculateSpentSkillPoints: (c, m) => calculateSpentSkillPoints(c || character, m),
        recalculateSkillPoints: () => recalculateProgressionSkillPoints(),
        clearClassSkillCrossCosts: () => clearClassSkillCrossCosts(),
        toggleSkillClass: (key) => toggleSkillClass(key),
        adjustSkillRank: (key, delta) => adjustSkillRank(key, delta),
        setSkillRank: (key, targetRanks) => setSkillRank(key, targetRanks),
        autoSyncClassSkills: (toast = true) => autoSyncClassSkills(toast),
        saveSkillConsolidation: (mergeEnabled, groups, opts = {}) => {
          if (!character) return;
          if (!character.settings) character.settings = {};
          const isEnabled = Boolean(mergeEnabled);
          character.settings.mergeSkills = isEnabled;
          if (Array.isArray(groups)) {
            character.settings.consolidatedSkillGroups = JSON.parse(JSON.stringify(groups));
          }
          const activeGroups = getConsolidatedSkillGroups();
          const groupCount = activeGroups.length;
          if (!isEnabled && opts && opts.dedupRawRanks) {
            if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
              if (!window.CharStore.getDoc()) window.CharStore._syncExternalCharacterRef(character);
              window.CharStore.dispatch({
                type: 'progression/dedupRawSkillRanks',
                payload: { groups: activeGroups },
                meta: { label: 'Clear Mirrored Group Copies (46 RAW)' }
              });
            }
          }
          if (opts && opts.saveMasterDb && typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
            const ruleName = `Skill Consolidation (${groupCount} Groups)`;
            const existingIdx = masterDb.findIndex(m => (m.name || '').toLowerCase().startsWith('skill consolidation'));
            const ruleData = {
              name: ruleName,
              type: 'House Rule',
              slot: 'None',
              parent: 'Alternative Rules',
              prereq: '-',
              source: 'Unearthed Arcana / Pathfinder 1e',
              benefit: isEnabled
                ? `Skills consolidated into ${groupCount} groups (${activeGroups.map(g => g.name).join(', ')}).`
                : 'Standard 46 D&D 3.5e RAW skills active.',
              bonusType: 'Rule',
              scope: 'Skills',
              action: 'Passive',
              actionType: 'Passive',
              role: 'House Rule',
              tags: ['skills', 'consolidation', 'houserule'],
              consolidatedSkillGroups: JSON.parse(JSON.stringify(activeGroups)),
              skillMapping: activeGroups.reduce((acc, g) => {
                acc[g.key] = g.components || [];
                return acc;
              }, {})
            };
            if (existingIdx >= 0) {
              masterDb[existingIdx] = Object.assign({}, masterDb[existingIdx], ruleData);
            } else {
              masterDb.push(ruleData);
            }
            if (window.RuleMaster && typeof RuleMaster.renderTable === 'function') {
              RuleMaster.renderTable();
            }
          }
          saveStateToStorage(true);
          if (typeof updateHouseRuleSkillConsolidationUI === 'function') {
            updateHouseRuleSkillConsolidationUI();
          }
          renderSkills();
          renderAll();
          if (typeof showDiceTopToast === 'function') {
            showDiceTopToast({
              icon: '🔗',
              title: 'Skill Mode Updated',
              breakdown: isEnabled
                ? `Consolidated Skills (${groupCount} Groups) enabled.`
                : 'Switched back to Standard D&D 3.5e RAW (46 Skills).',
              total: isEnabled ? 'Consolidated' : 'RAW'
            });
          }
        },
        getCharacterClericDomains: (c) => (typeof getCharacterClericDomains === 'function' ? getCharacterClericDomains(c || character) : []),
        checkClericDomainEligibility: (name, c) => (typeof checkClericDomainEligibility === 'function' ? checkClericDomainEligibility(name, c || character) : { eligible: true }),
        getDomainSpellsByDomainMap: () => (typeof getDomainSpellsByDomainMap === 'function' ? getDomainSpellsByDomainMap() : {}),
        selectClericDomainForSlot: (levelIdx, slotIdx, domainName) => {
          selectClericDomain(domainName, { levelIdx: Number(levelIdx) || 0, slotIdx: Number(slotIdx) || 0 });
        },
        clearClericDomainSlot: (slotIdx) => clearClericDomainSlot(Number(slotIdx) || 0),
        getCharacterCompanionsList: (c) => getCharacterCompanionsList(c || character),
        isCharacterCompanionEligible: (c) => isCharacterCompanionEligible(c || character),
        getActiveCompanion: (c) => getActiveProgressionCompanion(c || character),
        bindCompanion: (payload) => {
          if (!character || !payload || !payload.baseMonsterId) return false;
          if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
            if (!window.CharStore.getDoc()) window.CharStore._syncExternalCharacterRef(character);
            window.CharStore.dispatch({
              type: 'companion/bind',
              payload,
              meta: { label: `Bind Companion (${payload.name || payload.baseMonsterId})` }
            });
          }
          saveStateToStorage(true);
          renderAll();
          return true;
        },
        dismissCompanion: (compId) => dismissCompanion(compId),
        getEligibleCompanionKinds: () => (
          (window.RuleEngine && typeof window.RuleEngine.getEligibleCompanionKinds === 'function' && character)
            ? window.RuleEngine.getEligibleCompanionKinds(character)
            : null
        ),
        getCompanionAnimals: (kind) => {
          const base = (window.SrdCompendium && typeof window.SrdCompendium.getAllowedAnimals === 'function')
            ? window.SrdCompendium.getAllowedAnimals(kind || 'animal_companion')
            : [];
          const custom = getCompanionCustomV3Monsters();
          return [...custom, ...base];
        },
        calculateCompanionPreview: (previewConfig) => {
          if (!character || !previewConfig) return null;
          if (window.RuleEngine && typeof window.RuleEngine.calculateCompanionStats === 'function') {
            return window.RuleEngine.calculateCompanionStats(character, previewConfig);
          }
          if (window.SrdCompendium && typeof window.SrdCompendium.calculateCompanionStats === 'function') {
            return window.SrdCompendium.calculateCompanionStats(character, previewConfig);
          }
          return null;
        },
        getCompanionFeatCatalog: (intUnlocked) => getCompanionFeatCatalog(Boolean(intUnlocked)),
        getCompanionTricksList: () => COMPANION_SRD_TRICKS.slice(),
        createCompanionDraftProg: (editingComp, animalId) => {
          const src = (editingComp && editingComp.progression && String(editingComp.progression.stampMonsterId || editingComp.baseMonsterId) === String(animalId || ''))
            ? editingComp.progression
            : {};
          return {
            stampMonsterId: animalId || '',
            abilityIncreases: (src.abilityIncreases && typeof src.abilityIncreases === 'object') ? Object.assign({}, src.abilityIncreases) : {},
            feats: Array.isArray(src.feats) ? src.feats.map(f => ({ ...f })) : [],
            skillRanks: (src.skillRanks && typeof src.skillRanks === 'object') ? Object.assign({}, src.skillRanks) : {},
            tricks: Array.isArray(src.tricks) ? [...src.tricks] : [],
            customTricks: Array.isArray(src.customTricks) ? [...src.customTricks] : []
          };
        },
        saveCompanionDirect: (payload) => {
          if (!character || !payload || !payload.baseMonsterId) {
            showToast('Please select a valid creature or animal.', 'error', { wrap: true });
            return false;
          }
          const kind = payload.entityKind || 'animal_companion';
          const nameVal = String(payload.name || '').trim() || 'Companion';
          if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
            if (!window.CharStore.getDoc()) window.CharStore._syncExternalCharacterRef(character);
            window.CharStore.dispatch({
              type: 'companion/bind',
              payload: {
                id: payload.id || undefined,
                entityKind: kind,
                baseMonsterId: payload.baseMonsterId,
                name: nameVal,
                progression: payload.progression || undefined,
                baseForm: payload.baseForm || undefined,
                evolutions: Array.isArray(payload.evolutions) ? payload.evolutions : undefined,
                mergeForms: payload.mergeForms !== undefined ? Boolean(payload.mergeForms) : undefined,
                phase: payload.phase || undefined,
                emotionalFocus: payload.emotionalFocus || undefined
              },
              meta: { label: `Bind Companion (${nameVal})` }
            });
          }
          const out = window.CharStore?.getLastOutcome?.();
          const stats = out?.stats || null;
          const typeLabel = kind === 'familiar' ? 'Familiar'
            : (kind === 'special_mount' ? 'Special Mount'
              : (kind === 'fiendish_servant' ? 'Fiendish Servant'
                : (kind === 'eidolon' ? 'Eidolon'
                  : (kind === 'phantom' ? 'Phantom' : 'Animal Companion'))));
          const icon = kind === 'familiar' ? '🦉'
            : (kind === 'special_mount' ? '🐎'
              : (kind === 'fiendish_servant' ? '🦇'
                : (kind === 'eidolon' ? '✨'
                  : (kind === 'phantom' ? '👻' : '🐺'))));
          saveStateToStorage(true);
          renderAll();
          if (typeof showDiceTopToast === 'function') {
            showDiceTopToast({
              icon,
              title: `${nameVal} Bound`,
              breakdown: `${typeLabel} (${stats?.baseName || payload.baseMonsterId}) configured.`,
              total: 'Bound'
            });
          }
          return true;
        }
      });
    }




