/**
 * Joyful-Fermi — Unified Calm Modal Workflows (`window.CalmModals`)
 *
 * Implements canonical Option A (Single Column + Inline Expand) modals on top of
 * `UI.Calm.Modal` across 3 fixed tiers (`lg` 760x680, `md` 560px, `sm` 460px) and
 * automatic <=767px Mobile Bottom Sheets, reusing existing RAW game logic via
 * module bridges without altering the Classic shell.
 */
(function (root) {
  'use strict';

  const LEARN_ID = 'calm-modal-learn';
  const ADD_ITEM_ID = 'calm-modal-add-item';
  const SLOT_EQUIP_ID = 'calm-modal-slot-equip';
  const READY_MNV_ID = 'calm-modal-ready-maneuver';
  const SUBSYS_ID = 'calm-modal-subsys';
  const WILD_SHAPE_ID = 'calm-modal-wild-shape';
  const LEVEL_UP_ID = 'calm-modal-level-up';
  const FEAT_PICKER_ID = 'calm-modal-feat-picker';
  const DOMAIN_PICKER_ID = 'calm-modal-domain-picker';
  const COMPANION_ID = 'calm-modal-companion';
  const CUSTOM_SKILL_ID = 'calm-modal-custom-skill';
  const SKILL_CONSOL_ID = 'calm-modal-skill-consolidation';
  const SKILL_BREAKDOWN_ID = 'calm-modal-skill-breakdown';
  const RACE_TPL_ID = 'calm-modal-race-templates';
  const ABILITY_SCORES_ID = 'calm-modal-ability-scores';
  const PORTRAIT_ID = 'calm-modal-portrait';
  const TABLE_RULES_ID = 'calm-modal-table-rules';
  const SETTINGS_ID = 'calm-modal-settings';
  const CHAR_DB_ID = 'calm-modal-char-db';
  const SLOTS_ID = 'calm-modal-spell-slots';
  const ADD_BUFF_ID = 'calm-modal-add-buff';
  const PERIODIC_HP_ID = 'calm-modal-periodic-hp';
  const JOIN_CAMPAIGN_ID = 'calm-modal-join-campaign';
  const SAVE_PROFILE_ID = 'calm-modal-save-profile';
  const SPELL_WEAPON_TARGET_ID = 'calm-modal-spell-weapon-target';
  const E6_TIMER_ID = 'modal-e6-timer';
  const E6_ROUTINE_ID = 'modal-e6-routine';
  const E6_MATRIX_ID = 'modal-e6-matrix';
  const E6_MATRIX_PRESET_ID = 'modal-e6-matrix-preset';
  const E6_LOAD_MATRIX_ID = 'modal-e6-load-matrix';
  const E6_CONTINGENCY_ID = 'modal-e6-contingency';
  const DIVINE_SPONT_ID = 'calm-modal-divine-spont';
  const PREP_MM_ID = 'calm-modal-prepared-metamagic';

  const CORE_PHB_CLASSES = new Set([
    'Barbarian', 'Bard', 'Cleric', 'Druid', 'Fighter',
    'Monk', 'Paladin', 'Ranger', 'Rogue', 'Sorcerer', 'Wizard'
  ]);

  const POINT_BUY_COSTS = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 6, 15: 8, 16: 10, 17: 13, 18: 16 };

  const WONDROUS_CAT_SET = new Set([
    'Ring', 'Head', 'Eyes', 'Neck', 'Shoulders', 'Torso', 'Belt',
    'Bracers', 'Gloves', 'Boots', 'Tool', 'Rod', 'Staff', 'Wondrous', 'Other'
  ]);

  function _isBookAllowed(entry) {
    if (!root.SrdCompendium || typeof root.SrdCompendium.isBookAllowed !== 'function') return true;
    if (entry && typeof entry === 'object') {
      if (entry.isCustom || entry._isSynthesizedLego || entry._campaignPackId || entry._fromWebSearch
        || entry._crafterOverride || entry._fromAi || entry._aiCrafted || entry._levelFromFilterFallback
        || ['custom', 'variant', 'override'].includes(entry.origin?.mode)) {
        return true;
      }
      const doc = _getDoc();
      const eId = String(entry.id || '').trim();
      const eName = String(entry.name || '').toLowerCase().trim();
      if (doc && doc.customEntries && typeof doc.customEntries === 'object') {
        if ((eId && doc.customEntries[eId]) || Object.values(doc.customEntries).some(ce => ce && ((eId && ce.id === eId) || (eName && String(ce.name || '').toLowerCase().trim() === eName)))) {
          return true;
        }
      }
      const charList = [
        ...(Array.isArray(doc?.customDb) ? doc.customDb : []),
        ...(Array.isArray(root.masterDb) ? root.masterDb : [])
      ];
      if (charList.some(ce => ce && ((eId && String(ce.id || '').trim() === eId) || (eName && String(ce.name || '').toLowerCase().trim() === eName)))) {
        return true;
      }
    }
    return root.SrdCompendium.isBookAllowed(entry);
  }

  function _disabledBookPillHtml(entry) {
    if (!entry || typeof entry !== 'object' || !root.SrdCompendium
      || typeof root.SrdCompendium.resolveBookCode !== 'function'
      || typeof root.SrdCompendium.getDisabledBooks !== 'function') return '';
    const disabled = root.SrdCompendium.getDisabledBooks();
    if (!Array.isArray(disabled) || disabled.length === 0) return '';
    const code = root.SrdCompendium.resolveBookCode(entry);
    if (!code || code === 'CUSTOM' || !disabled.includes(code)) return '';
    return `<span class="calm-m-pill is-warn" style="margin-right:6px;" title="This book is currently toggled off in Settings &gt; Allowed Sourcebooks">⚠️ Book Disabled: ${_escHtml(code)}</span>`;
  }

  function _isBookRestricted(entry) {
    return Boolean(entry && !_isBookAllowed(entry));
  }

  function _restrictedBookMeta(entry) {
    if (!_isBookRestricted(entry)) return null;
    const code = (root.SrdCompendium && typeof root.SrdCompendium.resolveBookCode === 'function')
      ? root.SrdCompendium.resolveBookCode(entry)
      : '';
    return { label: `⚠️ Restricted${code && code !== 'CUSTOM' ? ` (${code})` : ''}`, cls: 'is-warn', code: code || '' };
  }

  function _restrictedBookPillHtml(entry, marginLeft = false) {
    const r = _restrictedBookMeta(entry);
    if (!r) return '';
    return `<span class="calm-m-pill is-warn"${marginLeft ? ' style="margin-left:6px;"' : ' style="margin-right:6px;"'} title="Sourcebook is toggled off in Settings &gt; Allowed Sourcebooks">${_escHtml(r.label)}</span>`;
  }

  const _state = {
    learn: {
      type: 'Spell',
      poolOverride: null,
      levelFilter: 'all',
      sourceFilter: 'auto',
      query: '',
      expandedKey: '',
      sessionAdded: 0,
      recentlyCrafted: null
    },
    addItem: {
      catFilter: 'all',
      query: '',
      expandedKey: '',
      aiStatus: null,
      aiEntries: null,
      aiError: ''
    },
    equip: {
      slotKey: '',
      companion: false,
      showAll: false,
      query: '',
      expandedKey: ''
    },
    ready: {
      slotIdx: 0,
      expandedKey: ''
    },
    subsys: {
      discipline: '',
      levelFilter: 'all',
      query: '',
      expandedKey: ''
    },
    wildShape: {
      typeFilter: 'all',
      query: '',
      expandedKey: ''
    },
    levelUp: {
      mode: 'add',
      levelIdx: 0,
      plan: false,
      showCatalog: false,
      catFilter: 'core',
      query: '',
      expandedKey: ''
    },
    featPicker: {
      levelIdx: 0,
      category: 'Regular Feat',
      locked: false,
      eligibleOnly: false,
      showAll: false,
      query: '',
      expandedKey: '',
      targetText: ''
    },
    domainPicker: {
      levelIdx: 0,
      slotIdx: 0,
      dmOverride: false,
      query: '',
      expandedKey: ''
    },
    companion: {
      tab: 'overview',
      kind: 'animal_companion',
      customName: '',
      query: '',
      expandedKey: '',
      phantomPhase: 'ectoplasmic',
      phantomFocus: 'dedication'
    },
    customSkill: {
      name: '',
      stat: 'int',
      ranks: 0,
      isClass: true,
      untrained: false,
      acp: false
    },
    skillConsol: {
      merged: true,
      groups: [],
      saveMasterDb: false,
      dedupRawRanks: false
    },
    raceTpl: {
      tab: 'races',
      query: '',
      expandedKey: ''
    },
    abilityModal: {
      mode: 'pointbuy',
      budget: 28,
      scores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      rollPool: [],
      selectedPoolIdx: -1
    },
    portrait: {
      urlInput: ''
    },
    settings: {
      tab: 'appearance',
      apiInput: '',
      tavilyInput: '',
      extApiInput: null,
      extModelInput: null,
      extEndpointInput: null,
      sourcesQuery: '',
      packMode: 'none',
      pasteKind: 'json',
      packName: '',
      packUrl: '',
      pasteText: '',
      textCategory: '',
      promptBlueprint: 'all',
      stagedPreview: null,
      packsCache: [],
      packBusy: false,
      packStatus: '',
      cloudPackStatus: null,
      myCampaignsCache: [],
      shareEditorPackId: '',
      shareDraftMode: 'private',
      shareDraftCampaignIds: []
    },
    charDb: {
      query: '',
      filter: 'custom',
      expandedKey: ''
    },
    slots: {
      sourceKey: '',
      focusLvl: undefined,
      showAll: false
    },
    addBuff: {
      mode: 'buff',
      tab: 'spotlight',
      cl: 6,
      query: '',
      candidates: [],
      expandedKey: '',
      selectedEntry: null,
      chosenEnergy: 'Fire',
      targetWeapon: '',
      manualEdited: false,
      aiStatus: '',
      aiTone: 'info',
      name: '',
      source: 'Spell',
      bonusType: 'Enhancement',
      rounds: '10',
      durationText: '1 min/level',
      notes: '',
      saveToDb: true,
      statRows: [],
      rollRows: [],
      defenseRows: [],
      ruleFlags: {},
      flagDetails: { negativeLevels: '', actionRestriction: '' },
      children: []
    },
    periodicHp: {
      mode: 'damage',
      name: '',
      amount: '1d6',
      rounds: '3',
      infinite: false,
      applyNow: false
    },
    joinCampaign: {
      code: '',
      busy: false
    },
    saveProfile: {
      name: ''
    },
    spellWeaponTarget: {
      spell: null,
      cl: 1,
      eligibleWeapons: []
    }
  };

  let _itemSearchTimer = null;
  const _bridges = {};

  function registerBridge(name, api) {
    if (name && api && typeof api === 'object') {
      _bridges[String(name)] = api;
    }
  }

  function _getRmWizardIcon() {
    if (root.RuleMaster && typeof root.RuleMaster.getWizardIconSvg === 'function') {
      return root.RuleMaster.getWizardIconSvg('rm-wiz-ico');
    }
    return '<svg class="rm-wiz-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M12.8 2.2 6.8 13.4h10.4L12.8 2.2Z" fill="#4f46e5" stroke="#312e81" stroke-width="1.2" stroke-linejoin="round"/><path d="M7.6 11.4h8.8l.6 2H7l.6-2Z" fill="#eab308"/><ellipse cx="12" cy="14" rx="8.6" ry="2.2" fill="#3730a3" stroke="#1e1b4b" stroke-width="1.1"/><path d="M8.4 15.6c0 2 1.6 3.5 3.6 3.5s3.6-1.5 3.6-3.5" fill="#f3bd88"/><path d="M7.6 17.6c1.2 2.9 3.1 4.4 4.4 4.4s3.2-1.5 4.4-4.4c-1.4.8-2.9 1.1-4.4 1.1s-3-.3-4.4-1.1Z" fill="#e2e8f0"/><circle cx="10.4" cy="16.4" r=".75" fill="#1e293b"/><circle cx="13.6" cy="16.4" r=".75" fill="#1e293b"/><path d="M12.5 5.4l.45 1.1 1.15.1-.88.75.26 1.12-.98-.6-.98.6.26-1.12-.88-.75 1.15-.1.45-1.1Z" fill="#fde047"/></svg>';
  }

  function _escHtml(v) {
    if (root.UI && typeof root.UI.escapeHtml === 'function') return root.UI.escapeHtml(v);
    return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function _escAttr(v) {
    if (root.UI && typeof root.UI.escapeAttr === 'function') return root.UI.escapeAttr(v);
    return String(v ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function _cleanDesc(raw) {
    return String(raw || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function _toKebabAttr(key) {
    return String(key || '').replace(/[A-Z]/g, m => `-${m.toLowerCase()}`);
  }

  function _attrsFromMap(map) {
    if (!map || typeof map !== 'object') return '';
    return Object.entries(map)
      .filter(([, v]) => v !== undefined && v !== null)
      .map(([k, v]) => `data-${_toKebabAttr(k)}="${_escAttr(v)}"`)
      .join(' ');
  }

  function _buildBuildModalRowHtml(cfg = {}) {
    const badges = Array.isArray(cfg.metaBadges) ? cfg.metaBadges.filter(Boolean) : [];
    const meta = badges.map(b => {
      const cls = b.cls ? ` ${b.cls}` : '';
      return `<span class="calm-m-pill${_escAttr(cls)}">${_escHtml(b.label || '')}</span>`;
    }).join(' ');
    const extraAttrs = _attrsFromMap(cfg.rowData);
    const ctaAttrs = _attrsFromMap(cfg.ctaData);
    const ctaActAttr = cfg.ctaAction ? ` data-action="${_escAttr(cfg.ctaAction)}"` : '';
    const ctaDisAttr = cfg.ctaDisabled ? ' disabled' : '';
    const ctaCls = `calm-m-btn${cfg.ctaCls ? ` ${cfg.ctaCls}` : ''}`;
    const actionHtml = cfg.ctaLabel
      ? `<button type="button" class="${_escAttr(ctaCls)}"${ctaActAttr}${ctaAttrs ? ` ${ctaAttrs}` : ''}${ctaDisAttr}>${_escHtml(cfg.ctaLabel)}</button>`
      : '';
    return root.UI.Calm.Modal.buildRowHtml({
      id: cfg.id || '',
      title: cfg.title || '',
      meta,
      summary: cfg.subtitle || '',
      rowAction: cfg.rowAction || '',
      extraAttrs,
      expanded: Boolean(cfg.expanded),
      detailHtml: cfg.detailHtml || '',
      actionHtml
    });
  }

  function _getDoc() {
    if (root.CharStore && typeof root.CharStore.getDoc === 'function') {
      return root.CharStore.getDoc() || root.character || null;
    }
    return root.character || null;
  }

  function isCalmActive() {
    if (root.Sheet && root.Sheet.shell && typeof root.Sheet.shell.isCalmLayout === 'function') {
      return Boolean(root.Sheet.shell.isCalmLayout() && root.UI && root.UI.Calm && root.UI.Calm.Modal);
    }
    return Boolean(
      typeof document !== 'undefined'
      && document.documentElement
      && document.documentElement.getAttribute('data-sheet-shell') === 'calm'
      && root.UI
      && root.UI.Calm
      && root.UI.Calm.Modal
    );
  }

  function isOpen(id) {
    return Boolean(root.UI && root.UI.Calm && root.UI.Calm.Modal && root.UI.Calm.Modal.isOpen(id));
  }

  function close(id) {
    if (root.UI && root.UI.Calm && root.UI.Calm.Modal) {
      return root.UI.Calm.Modal.close(id);
    }
    return false;
  }

  function _renderSegTrack(actionName, items, activeVal, dataAttr = 'val') {
    return `
      <div class="calm-seg-track">
        ${items.map(it => {
          const isAct = String(it.val) === String(activeVal);
          return `<button type="button" class="calm-seg-btn${isAct ? ' active is-active' : ''}" data-action="${_escAttr(actionName)}" data-${_escAttr(dataAttr)}="${_escAttr(it.val)}">${_escHtml(it.label)}${it.count !== undefined ? ` <span class="calm-m-seg-cnt calm-num">${_escHtml(it.count)}</span>` : ''}</button>`;
        }).join('')}
      </div>
    `;
  }

  // ===========================================================================
  // 1. + LEARN SPELLS / MANEUVERS / STANCES (`lg` 760x680)
  // ===========================================================================
  function _getSpellsBridge() {
    return _bridges.spells || null;
  }

  function _buildLearnSourceOptions(type, selectedSource) {
    const b = _getSpellsBridge();
    if (type === 'Spell') {
      const opts = [
        ['auto', 'Auto (Class)'],
        ['cleric', 'Cleric Spells'],
        ['char_domains', 'My Selected Domains'],
        ['domain', 'All Cleric Domains'],
        ['druid', 'Druid Spells'],
        ['paladin', 'Paladin Spells'],
        ['ranger', 'Ranger Spells'],
        ['divine', 'All Divine Classes'],
        ['sor_wiz', 'Sorcerer / Wizard'],
        ['bard', 'Bard Spells'],
        ['arcane', 'All Arcane Classes'],
        ['epic', 'Epic Spells (Lv 10)'],
        ['all', 'All Spells']
      ];
      return opts.map(([val, lbl]) => `<option value="${_escAttr(val)}"${selectedSource === val ? ' selected' : ''}>${_escHtml(lbl)}</option>`).join('');
    }
    const initInfo = b && typeof b.getInitiatorInfo === 'function' ? b.getInitiatorInfo() : null;
    const opts = [
      ['all', 'All 9 Disciplines'],
      ['class', initInfo?.adeptClass ? `${initInfo.adeptClass} Disciplines` : 'Class Disciplines'],
      ['Desert Wind', 'Desert Wind'],
      ['Devoted Spirit', 'Devoted Spirit'],
      ['Diamond Mind', 'Diamond Mind'],
      ['Iron Heart', 'Iron Heart'],
      ['Setting Sun', 'Setting Sun'],
      ['Shadow Hand', 'Shadow Hand'],
      ['Stone Dragon', 'Stone Dragon'],
      ['Tiger Claw', 'Tiger Claw'],
      ['White Raven', 'White Raven']
    ];
    return opts.map(([val, lbl]) => `<option value="${_escAttr(val)}"${selectedSource === val ? ' selected' : ''}>${_escHtml(lbl)}</option>`).join('');
  }

  function _getLearnHeaderMeta(type, targetPool, rawOverride) {
    const doc = _getDoc();
    const b = _getSpellsBridge();
    if (type === 'Maneuver' || type === 'Stance') {
      const initInfo = b ? b.getInitiatorInfo() : null;
      const list = type === 'Maneuver' ? (doc?.tomeOfBattle?.maneuversKnown || []) : (doc?.tomeOfBattle?.stancesKnown || []);
      const maxQ = type === 'Maneuver' ? (initInfo?.maxKnownManeuvers || 0) : (initInfo?.maxKnownStances || 0);
      const clsLbl = initInfo?.adeptClass || 'Martial';
      return {
        icon: type === 'Maneuver' ? '⚔️' : '🥋',
        title: type === 'Maneuver' ? 'Learn Maneuvers' : 'Learn Stances',
        badge: `${clsLbl} · Known ${list.length}/${maxQ}`
      };
    }
    if (rawOverride === 'spellbook') {
      return { icon: '📘', title: 'Scribe to Spellbook', badge: 'Spellbook' };
    }
    if (targetPool === 'prepared') {
      return { icon: '📖', title: 'Prepare Spells', badge: 'Prepared Slots' };
    }
    if (targetPool === 'divine') {
      return {
        icon: root._spellPickerIsDomainSlot ? '⚜️' : '✨',
        title: root._spellPickerIsDomainSlot ? 'Prepare Domain Spell' : 'Prepare Divine Spells',
        badge: root._spellPickerIsDomainSlot ? 'Domain Slot' : 'Divine Slots'
      };
    }
    return { icon: '🔮', title: 'Learn Spontaneous Spells', badge: 'Spells Known' };
  }

  function _computeLearnRowsData() {
    const b = _getSpellsBridge();
    const doc = _getDoc();
    if (!b || !doc) return { matches: [], badgeText: '', targetPool: 'spontaneous', effectiveSource: 'auto', initInfo: null };

    const type = _state.learn.type || 'Spell';
    const rawOverride = _state.learn.poolOverride;
    const targetPool = rawOverride === 'spellbook' ? 'prepared' : (root._spellPickerTargetPool || 'spontaneous');
    const selectedSource = _state.learn.sourceFilter || 'auto';
    const effectiveSource = (type === 'Spell' && selectedSource === 'auto')
      ? b.resolveAutoSource(targetPool)
      : selectedSource;
    const levelFilter = String(_state.learn.levelFilter ?? 'all');
    const query = String(_state.learn.query || '').toLowerCase().trim();
    const initInfo = (type === 'Maneuver' || type === 'Stance') ? b.getInitiatorInfo() : null;

    const charOwnedIds = new Set();
    const charOwnedNames = new Set();
    const markCharOwned = (e) => {
      if (!e || typeof e !== 'object') return;
      if (e.id) charOwnedIds.add(String(e.id).toLowerCase().trim());
      if (e.name) charOwnedNames.add(String(e.name).toLowerCase().trim());
    };
    (Array.isArray(doc.customDb) ? doc.customDb : []).forEach(markCharOwned);
    (Array.isArray(root.masterDb) ? root.masterDb : []).forEach(markCharOwned);
    if (doc.customEntries && typeof doc.customEntries === 'object' && !Array.isArray(doc.customEntries)) {
      Object.values(doc.customEntries).forEach(markCharOwned);
    }

    const recentReveal = _state.learn.recentlyCrafted;
    const recentRevealId = recentReveal && recentReveal.id ? String(recentReveal.id).toLowerCase().trim() : '';
    const recentRevealName = recentReveal && recentReveal.name ? String(recentReveal.name).toLowerCase().trim() : '';
    const allDb = b.getCombinedCatalog();
    const matches = allDb.filter(item => {
      const eIdLow = item && item.id ? String(item.id).toLowerCase().trim() : '';
      const eNameLow = item && item.name ? String(item.name).toLowerCase().trim() : '';
      const isRecentlyRevealed = Boolean(
        item && ((recentRevealId && eIdLow === recentRevealId) || (recentRevealName && eNameLow === recentRevealName))
      );
      const isCharOwned = Boolean(
        item && (
          item._fromWebSearch
          || item._crafterOverride
          || item._levelFromFilterFallback
          || (eIdLow && charOwnedIds.has(eIdLow))
          || (eNameLow && charOwnedNames.has(eNameLow))
        )
      );
      if (!item || b.isChildEntry(item) || (!query && !isCharOwned && !isRecentlyRevealed && !_isBookAllowed(item))) return false;
      const itemType = String(item.type || '').toLowerCase();
      const itemCat = String(item.category || '').toLowerCase();
      const itemBp = String(item.blueprint || '').toLowerCase();
      const spSys = String(item.spell?.system || '').toLowerCase();
      const spManType = String(item.spell?.maneuverType || '').toLowerCase();
      let isTypeMatch = false;
      if (type === 'Spell') {
        const isNonSpellSubsys = Boolean(spSys && spSys !== 'spell');
        isTypeMatch = !isNonSpellSubsys && (itemType.includes('spell') || itemCat.includes('spell') || itemBp === 'spell');
        if (isTypeMatch && !b.isMatchingSource(item, effectiveSource)) return false;
      } else if (type === 'Maneuver') {
        isTypeMatch = (itemBp === 'spell' && spSys === 'maneuver' && spManType !== 'stance')
          || ((itemType.includes('maneuver') || itemCat.includes('maneuver')) && !itemType.includes('stance') && !itemCat.includes('stance'));
      } else if (type === 'Stance') {
        isTypeMatch = (itemBp === 'spell' && spSys === 'maneuver' && spManType === 'stance')
          || itemType.includes('stance') || itemCat.includes('stance');
      }
      if (!isTypeMatch) return false;

      if (type === 'Maneuver' || type === 'Stance') {
        const itemDisc = String(item.discipline || item.school || '').trim();
        if (selectedSource === 'class' && initInfo && Array.isArray(initInfo.classDisciplines)) {
          if (!initInfo.classDisciplines.some(d => d.toLowerCase() === itemDisc.toLowerCase())) return false;
        } else if (selectedSource && !['all', 'auto', 'arcane', 'divine', 'class'].includes(selectedSource)) {
          if (itemDisc.toLowerCase() !== selectedSource.toLowerCase()) return false;
        }
      }

      if (levelFilter !== 'all') {
        const itemLvl = type === 'Spell'
          ? b.resolveLevel(item, targetPool, effectiveSource)
          : (item.level !== undefined ? Number(item.level) : null);
        if (String(itemLvl ?? '') !== levelFilter) return false;
      }

      if (query) {
        const name = String(item.name || '').toLowerCase();
        const school = String(item.school || item.category || item.discipline || '').toLowerCase();
        const subT = String(item.subType || '').toLowerCase();
        const desc = String(item.benefit || item.shortDescription || item.description || item.desc || '').toLowerCase();
        if (!name.includes(query) && !school.includes(query) && !subT.includes(query) && !desc.includes(query)) return false;
      }
      return true;
    });

    matches.sort((a, bItem) => {
      if (query) {
        const ra = _isBookRestricted(a) ? 1 : 0;
        const rb = _isBookRestricted(bItem) ? 1 : 0;
        if (ra !== rb) return ra - rb;
      }
      const lvlA = type === 'Spell' ? (b.resolveLevel(a, targetPool, effectiveSource) ?? 99) : (Number(a.level) || 0);
      const lvlB = type === 'Spell' ? (b.resolveLevel(bItem, targetPool, effectiveSource) ?? 99) : (Number(bItem.level) || 0);
      if (lvlA !== lvlB) return lvlA - lvlB;
      return String(a.name || '').localeCompare(String(bItem.name || ''));
    });

    const hdrMeta = _getLearnHeaderMeta(type, targetPool, rawOverride);
    return { matches, hdrMeta, targetPool, rawOverride, effectiveSource, initInfo };
  }

  function _renderLearnModalBodyAndFooter() {
    const b = _getSpellsBridge();
    const doc = _getDoc();
    if (!b || !doc || !isOpen(LEARN_ID)) return;

    const { matches, hdrMeta, targetPool, rawOverride, effectiveSource, initInfo } = _computeLearnRowsData();
    const type = _state.learn.type || 'Spell';
    const activeMm = b.getMetamagic();
    const mmActive = (type === 'Spell' && (targetPool === 'prepared' || targetPool === 'divine') && activeMm.length > 0) ? activeMm : [];
    const totalMatches = matches.length;
    const query = String(_state.learn.query || '').trim();
    const displayMatches = (!query && totalMatches > 60) ? matches.slice(0, 60) : matches;

    let bodyHtml = '';
    if (displayMatches.length === 0) {
      const safeQ = _escHtml(query);
      bodyHtml = `
        <div class="calm-modal-scroll">
          <div class="calm-m-empty">
            <div class="calm-m-empty-ico">🔍</div>
            <p class="calm-m-empty-title">No matching ${_escHtml(type.toLowerCase())} found${safeQ ? ` for "${safeQ}"` : ''}.</p>
            <p class="calm-m-empty-sub">Search official 3.5e sourcebooks using Rule Master or broaden your level/source filter.</p>
            ${query ? `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-learn:ai">✨ Craft "${safeQ}" with Rule Master</button>` : ''}
          </div>
        </div>
      `;
    } else {
      const rowsHtml = displayMatches.map(item => {
        const cleanName = String(item.name || '').toLowerCase().trim();
        let alreadyKnown = false;
        if (type === 'Spell') {
          if (rawOverride === 'spellbook') {
            const cid = b.getSpellbookClassId ? b.getSpellbookClassId() : '';
            const sb = cid ? (doc.spellcasting?.spellbooks?.[cid] || []) : [];
            alreadyKnown = sb.some(s => String(s.name || '').toLowerCase().trim() === cleanName);
          } else if (targetPool === 'divine' || targetPool === 'prepared') {
            alreadyKnown = false;
          } else {
            alreadyKnown = (doc.spellcasting?.knownSpells || []).some(s => String(s.name || '').toLowerCase().trim() === cleanName);
          }
        } else if (type === 'Maneuver') {
          alreadyKnown = (doc.tomeOfBattle?.maneuversKnown || []).some(m => String(m.name || '').toLowerCase().trim() === cleanName);
        } else if (type === 'Stance') {
          alreadyKnown = (doc.tomeOfBattle?.stancesKnown || []).some(st => String(st.name || '').toLowerCase().trim() === cleanName);
        }

        const itemLvlDisplay = type === 'Spell'
          ? b.resolveLevel(item, targetPool, effectiveSource)
          : (item.level !== undefined ? item.level : null);

        let isLevelFull = false;
        let isLocked = false;
        let lockText = '';
        let lockTitle = '';
        let countText = '';
        let effLvl = itemLvlDisplay !== null ? Number(itemLvlDisplay) : 0;

        if (type === 'Spell') {
          if (item.epic || item.isEpic) {
            isLocked = true;
            lockText = '🔒 Epic';
            lockTitle = 'Requires Epic Spellcasting feat (ELH p.55).';
          } else if (rawOverride !== 'spellbook') {
            const baseNum = itemLvlDisplay !== null ? Number(itemLvlDisplay) : 0;
            let mmBlocked = false;
            if (mmActive.length > 0 && root.RuleEngine && typeof root.RuleEngine.resolveMetamagic === 'function') {
              const mmRes = root.RuleEngine.resolveMetamagic({ level: baseNum, baseLevel: baseNum }, doc, { metamagicOverride: mmActive });
              effLvl = Number(mmRes.effectiveSlotLevel);
              const maxAllowed = Number(root.RuleEngine?.getActiveRuleset?.(doc, { allowNull: true })?.metamagicRules?.maxSpellLevel) || 9;
              if (effLvl > maxAllowed) mmBlocked = true;
            } else {
              effLvl = baseNum;
            }
            if (targetPool === 'spontaneous') {
              const quota = b.getKnownQuota(effLvl);
              const cur = (doc.spellcasting?.knownSpells || []).filter(s => Number(s.level) === effLvl).length;
              isLevelFull = cur >= quota;
              countText = `${cur}/${quota}`;
            } else if (targetPool === 'prepared') {
              const sv = b.getSpellsView();
              const cap = root.RuleEngine?.getSlotCapacity ? root.RuleEngine.getSlotCapacity(sv, 'prepared', effLvl, { character: doc }) : { daily: 0 };
              const cur = (doc.spellcasting?.preparedSpells || []).filter(s => b.getPrepMmInfo(s).effectiveSlotLevel === effLvl).length;
              isLevelFull = mmBlocked || cap.daily <= 0 || cur >= cap.daily;
              countText = mmBlocked ? `L${effLvl}>9` : `${cur}/${cap.daily}`;
            } else if (targetPool === 'divine') {
              const sv = b.getSpellsView();
              const cap = root.RuleEngine?.getSlotCapacity ? root.RuleEngine.getSlotCapacity(sv, 'divine', effLvl, { character: doc, hasDomainCap: b.hasDomainCap(doc) }) : { regularDaily: 0, domainDaily: 0 };
              const isDomTarget = Boolean(root._spellPickerIsDomainSlot || effectiveSource === 'char_domains' || effectiveSource === 'domain');
              if (isDomTarget) {
                const cur = (doc.spellcasting?.divineSpells || []).filter(s => b.getPrepMmInfo(s).effectiveSlotLevel === effLvl && s.isDomainSpell).length;
                isLevelFull = mmBlocked || cap.domainDaily <= 0 || cur >= cap.domainDaily;
                countText = mmBlocked ? `L${effLvl}>9` : `${cur}/${cap.domainDaily}`;
              } else {
                const cur = (doc.spellcasting?.divineSpells || []).filter(s => b.getPrepMmInfo(s).effectiveSlotLevel === effLvl && !s.isDomainSpell).length;
                isLevelFull = mmBlocked || cap.regularDaily <= 0 || cur >= cap.regularDaily;
                countText = mmBlocked ? `L${effLvl}>9` : `${cur}/${cap.regularDaily}`;
              }
            }
          }
        } else if (type === 'Maneuver' || type === 'Stance') {
          const mLvl = Number(item.level) || 1;
          const knownList = type === 'Maneuver' ? (doc.tomeOfBattle?.maneuversKnown || []) : (doc.tomeOfBattle?.stancesKnown || []);
          const curKnown = knownList.length;
          const maxQuota = type === 'Maneuver' ? (initInfo?.maxKnownManeuvers || 0) : (initInfo?.maxKnownStances || 0);
          const slotCeilings = type === 'Maneuver' ? (initInfo?.maneuverSlotCeilings || []) : (initInfo?.stanceSlotCeilings || []);
          const remCeilings = b.computeRemainingCeilings(knownList, slotCeilings);
          const maxSlotCeiling = slotCeilings.length > 0 ? Math.max(...slotCeilings) : (initInfo?.maxManeuverLvl || 0);
          const maxOpenSlotCeiling = remCeilings.length > 0 ? Math.max(...remCeilings) : 0;
          const itemDisc = String(item.discipline || item.school || '').trim();
          const hasClassDisc = !initInfo?.classDisciplines || initInfo.classDisciplines.length === 0 || initInfo.classDisciplines.some(d => d.toLowerCase() === itemDisc.toLowerCase());
          const canCross = (type === 'Maneuver' ? (initInfo?.martialStudyCount || 0) > 0 : (initInfo?.martialStanceCount || 0) > 0) || Boolean(initInfo?.isMartialBoon) || (type === 'Maneuver' ? (initInfo?.dmKnownBonus || 0) > 0 : (initInfo?.dmStanceBonus || 0) > 0);
          const prereqCheck = b.checkDisciplinePrereq(item, doc);

          countText = `${curKnown}/${maxQuota}`;
          if (!initInfo || !initInfo.hasClass || maxQuota <= 0) {
            isLocked = true;
            lockText = '🔒 No Martial Class';
            lockTitle = `Requires a Martial Adept class or ${type === 'Maneuver' ? 'Martial Study' : 'Martial Stance'} feat.`;
          } else if (!hasClassDisc && !canCross) {
            isLocked = true;
            lockText = '🔒 Non-Class Disc.';
            lockTitle = `${itemDisc} requires Martial ${type} feat.`;
          } else if (mLvl > (initInfo.maxManeuverLvl || 0)) {
            isLocked = true;
            lockText = `🔒 Req IL ${mLvl * 2 - 1}+`;
            lockTitle = `Requires Initiator Level ${mLvl * 2 - 1}+ (current IL: ${initInfo.il}).`;
          } else if (mLvl > maxSlotCeiling) {
            isLocked = true;
            lockText = `🔒 Slot Max Lvl ${maxSlotCeiling}`;
            lockTitle = `Slot ceiling caps this choice at Level ${maxSlotCeiling}.`;
          } else if (!prereqCheck.met) {
            isLocked = true;
            lockText = `🔒 ${prereqCheck.reqCount} ${prereqCheck.discipline} (${prereqCheck.currentCount}/${prereqCheck.reqCount})`;
            lockTitle = `Requires ${prereqCheck.reqCount} ${prereqCheck.discipline} maneuvers/stances.`;
          } else if (curKnown >= maxQuota) {
            isLevelFull = true;
          } else if (mLvl > maxOpenSlotCeiling) {
            isLocked = true;
            lockText = `🚫 Lvl ${mLvl} Slot Full`;
            lockTitle = `Open slots cap at Level ${maxOpenSlotCeiling}.`;
          }
        }

        const editCrafterBtn = `<button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-learn:edit-crafter" data-entry-id="${_escAttr(item.id || '')}" data-name="${_escAttr(escape(item.name || ''))}" title="Edit in Rule Crafter">⚒️</button>`;
        let actionHtml = '';
        if (alreadyKnown) {
          actionHtml = `${editCrafterBtn}<span class="calm-m-pill is-done">✓ Added</span>`;
        } else if (isLocked) {
          actionHtml = `${editCrafterBtn}<span class="calm-m-pill is-locked" title="${_escAttr(lockTitle)}">${_escHtml(lockText)}</span>`;
        } else if (isLevelFull) {
          actionHtml = `${editCrafterBtn}<span class="calm-m-pill is-full" title="Quota (${_escAttr(countText)}) full">Full (${_escHtml(countText)})</span>`;
        } else {
          const ctaWord = rawOverride === 'spellbook' ? '+ Scribe' : (targetPool === 'prepared' || targetPool === 'divine' ? '+ Prepare' : '+ Learn');
          actionHtml = `
            ${editCrafterBtn}
            <button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-learn:add" data-name="${_escAttr(escape(item.name))}" title="${countText ? 'Current / Max: ' + _escAttr(countText) : ''}">
              <span>${ctaWord}</span>
              ${countText ? `<span class="calm-m-btn-cnt calm-num">${_escHtml(countText)}</span>` : ''}
            </button>
          `;
        }

        const schoolDisplay = (type === 'Spell'
          ? (item.spell?.school || item.school || (item.category && item.category.toLowerCase() !== 'spell' ? item.category : ''))
          : (item.discipline || item.school || '')) || item.type || '';
        const actionDisplay = b.formatAction(item);
        const lvlLabel = (item.epic || item.isEpic || Number(itemLvlDisplay) === 10)
          ? 'EPIC'
          : (itemLvlDisplay !== null && itemLvlDisplay !== undefined ? `L${itemLvlDisplay}` : 'L?');
        const oppSlotCost = (type === 'Spell' && targetPool === 'prepared' && root.RuleEngine && typeof root.RuleEngine.getSpellSlotCostForClass === 'function')
          ? root.RuleEngine.getSpellSlotCostForClass(item, doc, null, 'prepared')
          : 1;
        const oppBadgeHtml = oppSlotCost > 1
          ? ` <span class="calm-m-pill calm-num" title="Opposition school (uses ${oppSlotCost} spell slots)">${oppSlotCost}× Opp</span>`
          : '';
        const metaParts = [lvlLabel, schoolDisplay, actionDisplay].filter(Boolean).map(p => _escHtml(p)).join(' · ') + oppBadgeHtml + _restrictedBookPillHtml(item, true);
        const summary = item.benefit || item.shortDescription || b.stripHtml(item.description || item.desc || item.text) || item.notes || '';
        const rowKey = String(item.id || item.name || '');
        const expanded = _state.learn.expandedKey === rowKey;
        const extraStats = [];
        if (expanded) {
          const ch = b.getChildren(item);
          if (type !== 'Spell' && item.prereq && item.prereq !== 'None' && item.prereq !== '0') {
            extraStats.push({ label: 'Prereq', val: String(item.prereq) });
          }
          if (ch.length > 0) {
            extraStats.push({ label: 'Sub-Effects', val: `+${ch.length}` });
          }
        }
        const detailHtml = expanded
          ? root.UI.Calm.Modal.buildEntryDetailHtml(item, type === 'Spell' ? 'spell' : 'maneuver')
          : '';

        return root.UI.Calm.Modal.buildRowHtml({
          id: rowKey,
          title: item.name,
          meta: metaParts,
          chips: root.UI.Calm.Modal.collectRowChips(item, type === 'Spell' ? 'spell' : 'maneuver'),
          summary,
          actionHtml,
          expanded,
          detailHtml,
          rowAction: 'calm-learn:toggle-expand'
        });
      }).join('');

      const crafted = _state.learn.recentlyCrafted;
      const craftedEntry = crafted && crafted.name ? ((b.getCombinedCatalog ? b.getCombinedCatalog() : []).find(m => m && ((crafted.id && m.id === crafted.id) || String(m.name || '').toLowerCase().trim() === String(crafted.name || '').toLowerCase().trim())) || crafted) : null;
      const isRevealedMode = Boolean(crafted && crafted.mode === 'revealed');
      const bannerPillHtml = isRevealedMode
        ? '<span class="calm-m-pill is-accent" style="margin-right:6px;">📖 Found in Catalog</span>'
        : '<span class="calm-m-pill is-accent" style="margin-right:6px;">✨ Saved to Character DB</span>';
      const undoBtnHtml = (crafted && crafted.name && !isRevealedMode)
        ? `<button type="button" class="calm-m-btn calm-m-btn-danger" data-action="calm-learn:undo-crafted" data-entry-id="${_escAttr(crafted.id || '')}" data-name="${_escAttr(encodeURIComponent(crafted.name || ''))}" title="Remove from Character DB">🗑️ Undo</button>`
        : '';
      const craftedBannerHtml = (crafted && crafted.name)
        ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;margin-bottom:8px;border-radius:8px;border:1px solid rgba(245,158,11,0.45);background:rgba(245,158,11,0.08);">
             <div style="font-size:12px;line-height:1.35;min-width:0;">
               ${bannerPillHtml}
               ${_disabledBookPillHtml(craftedEntry)}
               <strong>${_escHtml(crafted.name)}</strong>
               <span style="opacity:0.8;"> — review details below, edit rules, or add to sheet.</span>
             </div>
             <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
               <button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-learn:edit-crafter" data-entry-id="${_escAttr(crafted.id || '')}" data-name="${_escAttr(encodeURIComponent(crafted.name || ''))}">⚒️ Edit in Rule Crafter</button>
               ${undoBtnHtml}
               <button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-learn:dismiss-crafted" title="Dismiss banner" aria-label="Dismiss banner">✕</button>
             </div>
           </div>`
        : '';
      const truncationNote = (!query && totalMatches > 60)
        ? `<div class="calm-m-trunc-note">Showing 60 of ${totalMatches} entries — type or filter above to narrow results.</div>`
        : '';
      bodyHtml = `<div class="calm-modal-scroll">${craftedBannerHtml}${rowsHtml}${truncationNote}</div>`;
    }

    const shownTxt = `${displayMatches.length}${totalMatches > displayMatches.length ? ` of ${totalMatches}` : ''} shown`;
    const addedBadgeHtml = _state.learn.sessionAdded > 0
      ? `<span class="calm-m-pill is-done calm-num">+${_escHtml(_state.learn.sessionAdded)} added</span>`
      : '';
    root.UI.Calm.Modal.update(LEARN_ID, {
      icon: hdrMeta.icon,
      title: hdrMeta.title,
      badge: hdrMeta.badge,
      bodyHtml,
      footerRightHtml: `
        ${addedBadgeHtml}
        <span class="calm-m-foot-count calm-num">${_escHtml(shownTxt)}</span>
        <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${LEARN_ID}">Done</button>
      `
    });
  }

  function _buildLearnToolbarHtml() {
    const b = _getSpellsBridge();
    const doc = _getDoc();
    const type = _state.learn.type || 'Spell';
    const targetPool = _state.learn.poolOverride === 'spellbook' ? 'prepared' : (root._spellPickerTargetPool || 'spontaneous');
    const levelTabs = [{ val: 'all', label: 'All' }];
    const minL = type === 'Spell' ? 0 : 1;
    for (let lv = minL; lv <= 9; lv++) {
      levelTabs.push({ val: String(lv), label: `L${lv}` });
    }
    if (type === 'Spell') levelTabs.push({ val: '10', label: 'Epic' });

    const ownedMm = (type === 'Spell' && (targetPool === 'prepared' || targetPool === 'divine') && root.RuleEngine && typeof root.RuleEngine.getOwnedMetamagicFeats === 'function')
      ? (root.RuleEngine.getOwnedMetamagicFeats(doc) || [])
      : [];
    const activeMm = b ? b.getMetamagic() : [];
    const mmHtml = ownedMm.length > 0
      ? `<div class="calm-m-mm-bar">
           <span class="calm-m-mm-lbl">Metamagic:</span>
           ${ownedMm.map(f => {
             const on = activeMm.some(m => m && m.featId === f.featId);
             const adj = (f.variableSlot || f.isHeighten) ? '+Var' : `+${Number(f.slotAdj ?? f.levelAdjustment) || 0}`;
             return `<button type="button" class="calm-seg-btn${on ? ' active is-active' : ''}" data-action="calm-learn:toggle-mm" data-feat-id="${_escAttr(f.featId)}">${_escHtml(f.name)} (${adj})</button>`;
           }).join('')}
         </div>`
      : '';

    return `
      <div class="calm-m-toolbar-top">
        <input type="search" id="calm-learn-search" class="calm-search-input" placeholder="${_escAttr(type === 'Spell' ? 'Search spells by name, school, or effect…' : 'Search maneuvers or stances by name, discipline…')}" value="${_escAttr(_state.learn.query)}" data-input-action="calm-learn:search" data-keydown-action="calm-learn:keydown" />
        <select id="calm-learn-source-filter" class="calm-m-select" data-change-action="calm-learn:source" aria-label="Source filter">
          ${_buildLearnSourceOptions(type, _state.learn.sourceFilter)}
        </select>
      </div>
      <div class="calm-m-toolbar-filters">
        ${_renderSegTrack('calm-learn:level', levelTabs, _state.learn.levelFilter, 'level')}
        ${mmHtml}
      </div>
    `;
  }

  function openSpellManeuverPicker(initialType = 'Spell', preselectLevel = null, poolOverride = null) {
    const b = _getSpellsBridge();
    root._currentSpellPickerType = initialType;
    if (b) {
      b.setPoolOverride(poolOverride || null);
      b.setMetamagic([]);
    }
    if (!root._spellPickerTargetPool && root._currentMagicDiscipline && ['spontaneous', 'prepared', 'divine'].includes(root._currentMagicDiscipline)) {
      root._spellPickerTargetPool = root._currentMagicDiscipline;
    }
    root._spellPickerModalMode = (initialType === 'Maneuver' || initialType === 'Stance') ? 'martial' : 'spell';

    _state.learn.type = initialType;
    _state.learn.poolOverride = poolOverride || null;
    _state.learn.query = '';
    _state.learn.expandedKey = '';
    _state.learn.sessionAdded = 0;
    _state.learn.recentlyCrafted = null;
    const hasPreselect = preselectLevel !== null && preselectLevel !== undefined && preselectLevel !== '' && Number.isFinite(Number(preselectLevel));
    _state.learn.levelFilter = hasPreselect ? String(Number(preselectLevel)) : 'all';

    if (initialType === 'Spell') {
      if (root._spellPickerTargetPool === 'divine' && root._spellPickerIsDomainSlot) {
        const chosen = b ? b.getDomains(_getDoc()) : [];
        _state.learn.sourceFilter = chosen.length > 0 ? 'char_domains' : 'domain';
      } else {
        _state.learn.sourceFilter = 'auto';
      }
    } else {
      const initInfo = b ? b.getInitiatorInfo() : null;
      _state.learn.sourceFilter = (initInfo && Array.isArray(initInfo.classDisciplines) && initInfo.classDisciplines.length > 0) ? 'class' : 'all';
    }

    const targetPool = _state.learn.poolOverride === 'spellbook' ? 'prepared' : (root._spellPickerTargetPool || 'spontaneous');
    const hdrMeta = _getLearnHeaderMeta(initialType, targetPool, _state.learn.poolOverride);

    root.UI.Calm.Modal.open({
      id: LEARN_ID,
      size: 'lg',
      icon: hdrMeta.icon,
      title: hdrMeta.title,
      badge: hdrMeta.badge,
      toolbarHtml: _buildLearnToolbarHtml(),
      bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading catalog…</div></div>',
      footerLeftHtml: `<button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-learn:ai">${_getRmWizardIcon()} Craft with Rule Master</button>`,
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${LEARN_ID}">Done</button>`,
      onClose: () => {
        root._spellPickerIsDomainSlot = false;
        if (b) {
          b.setPoolOverride(null);
          b.setMetamagic([]);
        }
      }
    });

    _renderLearnModalBodyAndFooter();

    const neededTypes = initialType === 'Spell' ? ['Spell'] : ['Maneuver', 'Stance'];
    if (root.SrdCompendium && typeof root.SrdCompendium.ensureTypesLoaded === 'function') {
      root.SrdCompendium.ensureTypesLoaded(neededTypes).then((arrived) => {
        if (arrived && arrived.length && isOpen(LEARN_ID)) {
          if (b) b.resetCatalogCache();
          _renderLearnModalBodyAndFooter();
        }
      }).catch(e => { if (typeof root.reportError === 'function') root.reportError('CalmModals:ensureLearnTypes', e); });
    }
  }

  function _refreshLearnModalWithMode(revealedEntries = null, mode = 'crafted') {
    if (!isOpen(LEARN_ID)) return;
    const b = _getSpellsBridge();
    if (b && typeof b.resetCatalogCache === 'function') b.resetCatalogCache();
    if (Array.isArray(revealedEntries) && revealedEntries.length > 0 && revealedEntries[0]?.name) {
      const first = revealedEntries[0];
      _state.learn.recentlyCrafted = { id: first.id || '', name: first.name, mode: mode === 'revealed' ? 'revealed' : 'crafted' };
      _state.learn.query = String(first.name || '');
      _state.learn.levelFilter = 'all';
      _state.learn.sourceFilter = 'all';
      _state.learn.expandedKey = String(first.id || first.name);
      root.UI.Calm.Modal.update(LEARN_ID, { toolbarHtml: _buildLearnToolbarHtml() });
    }
    _renderLearnModalBodyAndFooter();
  }

  function refreshLearnModal(revealedEntries = null) {
    return _refreshLearnModalWithMode(revealedEntries, 'crafted');
  }

  // ===========================================================================
  // 2. + ADD ITEM TO INVENTORY (`lg` 760x680 — Exact same geometry as + Learn)
  // ===========================================================================
  function _getInvBridge() {
    return _bridges.inventory || null;
  }

  function _parseAddItemQuery(rawQ) {
    const rawStr = String(rawQ || '');
    let inlineCatFilter = null;
    let inlinePrefixKey = null;
    let cleanRaw = rawStr;
    const prefixMatch = rawStr.match(/^(armor|shield|weapon|ring|wondrous|item|potion|crystal|equipment)\s*:\s*/i);
    if (prefixMatch) {
      inlinePrefixKey = prefixMatch[1].toLowerCase();
      if (inlinePrefixKey === 'armor' || inlinePrefixKey === 'shield') inlineCatFilter = 'armor';
      else if (inlinePrefixKey === 'weapon') inlineCatFilter = 'weapon';
      else if (inlinePrefixKey === 'potion') inlineCatFilter = 'potion';
      else if (inlinePrefixKey === 'crystal') inlineCatFilter = 'crystal';
      else if (inlinePrefixKey === 'ring' || inlinePrefixKey === 'wondrous' || inlinePrefixKey === 'item') inlineCatFilter = 'wondrous';
      cleanRaw = rawStr.slice(prefixMatch[0].length).trim();
    }
    const cleanQuery = cleanRaw || rawStr;
    return {
      inlineCatFilter,
      inlinePrefixKey,
      cleanQuery,
      activeFilter: inlineCatFilter || _state.addItem.catFilter || 'all'
    };
  }

  function _computeAddItemMatches() {
    const b = _getInvBridge();
    if (!b) return { unadded: [], matches: [], isSearch: false, catCounts: {}, activeFilter: _state.addItem.catFilter };

    const rawQ = String(_state.addItem.query || '').trim();
    const unadded = (b.getUnaddedItems() || []).filter(item => item && (item._isSynthesizedLego || _isBookAllowed(item)));

    if (!rawQ) {
      let weapon = 0, armor = 0, wondrous = 0, potion = 0, crystal = 0;
      unadded.forEach(item => {
        const c = b.mapGearCategory(item);
        if (c === 'Weapon') weapon++;
        else if (c === 'Armor' || c === 'Shield') armor++;
        else if (c === 'Consumable') potion++;
        else if (c === 'Crystal') crystal++;
        else if (WONDROUS_CAT_SET.has(c)) wondrous++;
      });
      const catCounts = { all: unadded.length, weapon, armor, wondrous, potion, crystal };
      const activeFilter = _state.addItem.catFilter || 'all';
      const filtered = activeFilter === 'all'
        ? unadded
        : unadded.filter(item => b.matchesPoolCategory(item, activeFilter));
      root._poolCurrentMatches = filtered;
      return { unadded, matches: filtered, isSearch: false, catCounts, activeFilter };
    }

    // Search + Natural-language Lego assembly (reusing existing char_inventory rules)
    const { cleanQuery, activeFilter } = _parseAddItemQuery(rawQ);
    const q = cleanQuery.toLowerCase().trim();
    const combined = b.getUnifiedCatalog();

    let synthesizedLego = null;
    if (cleanQuery.length >= 3 && root.ItemAssembler && typeof root.ItemAssembler.parseNaturalLanguageItem === 'function') {
      try {
        const parsedLego = root.ItemAssembler.parseNaturalLanguageItem(cleanQuery);
        if (parsedLego && (
          parsedLego.enhancementBonus > 0
          || parsedLego.material
          || (Array.isArray(parsedLego.enhancements) && parsedLego.enhancements.length > 0)
          || parsedLego.isMasterwork
          || parsedLego.masterwork
          || parsedLego.abilityBonus > 0
          || parsedLego.crystal
        )) {
          parsedLego._isSynthesizedLego = true;
          synthesizedLego = parsedLego;
        }
      } catch (e) { if (typeof root.reportError === 'function') root.reportError('CalmModals:parseNaturalLanguageItem', e); }
    }
    if (!synthesizedLego && /^(arcane\s+scroll|divine\s+scroll|scroll|wand|potion|oil)\s+of\s+.{2,}/i.test(cleanQuery)) {
      if (root.SrdCompendium && typeof root.SrdCompendium.ensureTypesLoaded === 'function' && !_computeAddItemMatches._spellLoaded) {
        _computeAddItemMatches._spellLoaded = true;
        root.SrdCompendium.ensureTypesLoaded(['Spell']).then(() => {
          if (isOpen(ADD_ITEM_ID) && String(_state.addItem.query || '').trim()) {
            _renderAddItemBodyAndFooter();
          }
        }).catch(e => { if (typeof root.reportError === 'function') root.reportError('CalmModals:ensureSpellChunk', e); });
      }
      if (root.RuleMaster && typeof root.RuleMaster.resolveLocalZeroTokenQuery === 'function') {
        try {
          const syn = root.RuleMaster.resolveLocalZeroTokenQuery(cleanQuery);
          if (Array.isArray(syn) && syn.length > 0 && syn[0] && String(syn[0].id || '').startsWith('mi-')) {
            const itemObj = root.RuleMaster.convertRowsToEntries(syn)[0];
            if (itemObj) {
              itemObj._isSynthesizedLego = true;
              synthesizedLego = itemObj;
            }
          }
        } catch (e) { if (typeof root.reportError === 'function') root.reportError('CalmModals:resolveLocalZeroTokenQuery', e); }
      }
    }

    const scored = [];
    for (let i = 0; i < combined.length; i++) {
      const item = combined[i];
      if (!item || !item.name) continue;
      const name = String(item.name || '').toLowerCase().trim();
      const cat = String(item.category || '').toLowerCase();
      const type = String(item.type || '').toLowerCase();
      const slot = String(item.slot || '').toLowerCase();
      const desc = String(item.benefit || item.description || item.shortDescription || '').toLowerCase();
      const tags = Array.isArray(item.tags) ? item.tags.join(' ').toLowerCase() : '';
      const haystack = `${name} ${cat} ${type} ${slot} ${tags} ${desc}`;

      let score = 0;
      if (root.SrdCompendium && typeof root.SrdCompendium.fuzzyScore === 'function') {
        score = root.SrdCompendium.fuzzyScore(cleanQuery, item.name, haystack);
      } else if (name.includes(q)) {
        score = name === q ? 1000 : 500;
      }
      if (score > 0) {
        if (b.matchesPoolCategory(item, activeFilter)) score += 250;
        const restricted = !item._isSynthesizedLego && _isBookRestricted(item);
        scored.push({ item, score, restricted: restricted ? 1 : 0 });
      }
    }

    scored.sort((a, bItem) => (a.restricted - bItem.restricted) || (bItem.score - a.score) || String(a.item.name).localeCompare(String(bItem.item.name)));
    const allMatches = scored.map(s => s.item);
    if (synthesizedLego) allMatches.unshift(synthesizedLego);

    let weapon = 0, armor = 0, wondrous = 0, potion = 0, crystal = 0;
    allMatches.forEach(item => {
      const c = b.mapGearCategory(item);
      if (c === 'Weapon') weapon++;
      else if (c === 'Armor' || c === 'Shield') armor++;
      else if (c === 'Consumable') potion++;
      else if (c === 'Crystal') crystal++;
      else if (WONDROUS_CAT_SET.has(c)) wondrous++;
    });
    const catCounts = { all: allMatches.length, weapon, armor, wondrous, potion, crystal };

    let displayMatches = allMatches;
    if (activeFilter !== 'all') {
      const inCat = allMatches.filter(item => item._isSynthesizedLego || b.matchesPoolCategory(item, activeFilter));
      if (inCat.length > 0) displayMatches = inCat;
    }

    root._poolCurrentMatches = displayMatches;
    return { unadded: allMatches, matches: displayMatches, isSearch: true, catCounts, activeFilter };
  }

  function _buildAddItemFilterTabsHtml(catCounts, activeFilter) {
    const tabs = [
      { val: 'all', label: 'All Gear', count: catCounts.all },
      { val: 'weapon', label: '⚔️ Weapons', count: catCounts.weapon },
      { val: 'armor', label: '🛡️ Armor', count: catCounts.armor },
      { val: 'wondrous', label: '💍 Wondrous', count: catCounts.wondrous },
      { val: 'potion', label: '🧪 Consumables', count: catCounts.potion },
      { val: 'crystal', label: '💎 Crystals', count: catCounts.crystal }
    ];
    return _renderSegTrack('calm-item:cat', tabs, activeFilter || 'all', 'category');
  }

  function _buildAddItemToolbarHtml(catCounts, activeFilter) {
    return `
      <div class="calm-m-toolbar-top">
        <input type="search" id="calm-add-item-search" class="calm-search-input" placeholder='Search items or "+2 Keen Scimitar"…' value="${_escAttr(_state.addItem.query)}" data-input-action="calm-item:search" data-keydown-action="calm-item:keydown" />
        <button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-item:craft">🛠️ Rule Crafter</button>
      </div>
      <div class="calm-m-toolbar-filters" id="calm-add-item-cat-bar">
        ${_buildAddItemFilterTabsHtml(catCounts, activeFilter)}
      </div>
    `;
  }

  function _renderAddItemBodyAndFooter() {
    const b = _getInvBridge();
    if (!b || !isOpen(ADD_ITEM_ID)) return;

    const query = String(_state.addItem.query || '').trim();
    const { matches, isSearch, catCounts, activeFilter } = _computeAddItemMatches();

    // Sync category counts in toolbar without rebuilding search input
    const catBar = document.getElementById('calm-add-item-cat-bar');
    if (catBar) {
      catBar.innerHTML = _buildAddItemFilterTabsHtml(catCounts, activeFilter);
    }

    let bodyHtml = '';
    if (_state.addItem.aiStatus === 'loading') {
      bodyHtml = `
        <div class="calm-modal-scroll">
          <div class="calm-m-empty">
            <div class="calm-m-empty-ico">✨</div>
            <p class="calm-m-empty-title">Rule Master crafting D&amp;D 3.5e RAW data…</p>
            <p class="calm-m-empty-sub">"${_escHtml(query)}" — scanning official sourcebooks…</p>
          </div>
        </div>
      `;
    } else if (_state.addItem.aiStatus === 'error') {
      bodyHtml = `
        <div class="calm-modal-scroll">
          <div class="calm-m-empty">
            <div class="calm-m-empty-ico">⚠️</div>
            <p class="calm-m-empty-title">Rule Master Lookup Error</p>
            <p class="calm-m-empty-sub">${_escHtml(_state.addItem.aiError || 'Lookup failed.')}</p>
            <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-item:ai">🔄 Retry Lookup</button>
          </div>
        </div>
      `;
    } else if (Array.isArray(_state.addItem.aiEntries) && _state.addItem.aiEntries.length > 0) {
      const aiRows = _state.addItem.aiEntries.map((item, idx) => {
        const cat = b.mapGearCategory(item);
        const icon = b.getCategoryIcon(cat);
        const weight = Number(item.weightLb ?? item.weight) || 0;
        const cost = Number(item.priceGp ?? item.item?.price ?? item.cost) || 0;
        const desc = item.benefit || (typeof item.text === 'string' ? item.text : (item.text?.summary || '')) || item.description || '';
        const itemSlot = item.slot || item.item?.slot || 'Slotless';
        const disBookCode = (root.SrdCompendium && typeof root.SrdCompendium.resolveBookCode === 'function' && typeof root.SrdCompendium.getDisabledBooks === 'function' && root.SrdCompendium.getDisabledBooks().includes(root.SrdCompendium.resolveBookCode(item)) && root.SrdCompendium.resolveBookCode(item) !== 'CUSTOM')
          ? ` ⚠️ Book Disabled (${root.SrdCompendium.resolveBookCode(item)})`
          : '';
        const metaParts = [cat, itemSlot, `${cost} GP`, `${weight} lb${disBookCode}`].map(p => _escHtml(p)).join(' · ');
        const rowKey = `ai-${idx}-${item.name || ''}`;
        const expanded = _state.addItem.expandedKey === rowKey;
        const detailHtml = expanded ? root.UI.Calm.Modal.buildEntryDetailHtml(item, 'item') : '';
        const actionHtml = `
          <button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-item:forge" data-index="${idx}" data-is-ai="true" title="Customize in Rule Crafter">⚒️</button>
          <button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-item:add-ai" data-index="${idx}">+ Add</button>
        `;
        return root.UI.Calm.Modal.buildRowHtml({
          id: rowKey,
          title: `${icon} ${item.name}`,
          meta: metaParts,
          chips: root.UI.Calm.Modal.collectRowChips(item, 'item'),
          summary: desc,
          actionHtml,
          expanded,
          detailHtml,
          rowAction: 'calm-item:toggle-expand'
        });
      }).join('');
      bodyHtml = `
        <div class="calm-modal-scroll">
          <div class="calm-m-subbanner">
            <span>✨ Rule Master Results (${_state.addItem.aiEntries.length})</span>
            <button type="button" class="calm-m-link-btn" data-action="calm-item:clear-ai">← Back to Catalog</button>
          </div>
          ${aiRows}
        </div>
      `;
    } else if (!matches || matches.length === 0) {
      const safeQ = _escHtml(query);
      bodyHtml = `
        <div class="calm-modal-scroll">
          <div class="calm-m-empty">
            <div class="calm-m-empty-ico">🎒</div>
            <p class="calm-m-empty-title">${query ? `"${safeQ}" not found in local SRD or Custom DB.` : 'No unowned items remaining in this category.'}</p>
            <p class="calm-m-empty-sub">Search official sourcebooks with Rule Master or craft a custom item in Rule Crafter.</p>
            <div class="calm-m-empty-acts">
              ${query ? `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-item:ai">✨ Craft "${safeQ}" with Rule Master</button>` : ''}
              <button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-item:craft">🛠️ Open Rule Crafter</button>
            </div>
          </div>
        </div>
      `;
    } else {
      const maxShown = isSearch ? 60 : 40;
      const displaySlice = matches.slice(0, maxShown);
      const ownedSet = b.getOwnedNamesSet();

      const rowsHtml = displaySlice.map((item, idx) => {
        const cat = b.mapGearCategory(item);
        const icon = b.getCategoryIcon(cat);
        const weight = Number(item.weightLb ?? item.weight) || 0;
        const cost = Number(item.priceGp ?? item.item?.price ?? item.gpValue ?? item.cost) || 0;
        const itemText = typeof item.text === 'string' ? item.text : (item.text?.summary || '');
        const cleanDesc = b.cleanDesc(item.benefit || itemText || item.description || item.shortDescription || '');
        const inInv = isSearch && ownedSet && ownedSet.has(String(item.name || '').toLowerCase().trim());
        const profWarn = b.getProfWarning(item);
        const legoChip = item._isSynthesizedLego ? ' · Lego Assembly' : '';
        const ownedChip = inInv ? ' · ✓ Owned' : '';
        const warnChip = profWarn ? ' · ⚠️ Prof' : '';
        const itemSlot = item.slot || item.item?.slot || 'Slotless';
        const metaParts = `${_escHtml(cat)} · ${_escHtml(itemSlot)} · ${_escHtml(cost)} GP · ${_escHtml(weight)} lb${_escHtml(legoChip)}${_escHtml(ownedChip)}${_escHtml(warnChip)}${_restrictedBookPillHtml(item, true)}`;
        const rowKey = String(item.id || `${idx}-${item.name || ''}`);
        const expanded = _state.addItem.expandedKey === rowKey;
        const detailHtml = expanded ? root.UI.Calm.Modal.buildEntryDetailHtml(item, 'item') : '';
        const forgeBtn = b.isForgeEditable(item)
          ? `<button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-item:forge" data-index="${idx}" data-is-ai="false" title="Customize in Rule Crafter">⚒️</button>`
          : '';
        const actionHtml = `
          ${forgeBtn}
          <button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-item:add" data-index="${idx}">+ Add</button>
        `;
        return root.UI.Calm.Modal.buildRowHtml({
          id: rowKey,
          title: `${icon} ${item.name}`,
          meta: metaParts,
          chips: root.UI.Calm.Modal.collectRowChips(item, 'item'),
          summary: cleanDesc,
          actionHtml,
          expanded,
          detailHtml,
          rowAction: 'calm-item:toggle-expand'
        });
      }).join('');

      const truncNote = matches.length > displaySlice.length
        ? `<div class="calm-m-trunc-note">Showing ${displaySlice.length} of ${matches.length} entries — search above to narrow results.</div>`
        : '';
      bodyHtml = `<div class="calm-modal-scroll">${rowsHtml}${truncNote}</div>`;
    }

    const totalAvail = matches.length;
    const shownCount = Math.min(totalAvail, isSearch ? 60 : 40);
    const countLabel = _state.addItem.aiEntries
      ? `${_state.addItem.aiEntries.length} AI results`
      : `${shownCount}${totalAvail > shownCount ? ` of ${totalAvail}` : ''} shown`;

    root.UI.Calm.Modal.update(ADD_ITEM_ID, {
      badge: `${catCounts.all || 0} available`,
      bodyHtml,
      footerRightHtml: `
        <span class="calm-m-foot-count calm-num">${_escHtml(countLabel)}</span>
        <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${ADD_ITEM_ID}">Done</button>
      `
    });
  }

  function openAddItemModal(opts = {}) {
    const b = _getInvBridge();
    if (!b) return;
    _state.addItem.catFilter = opts.category || 'all';
    _state.addItem.slotKey = opts.slotKey || null;
    _state.addItem.companion = Boolean(opts.companion);
    _state.addItem.query = '';
    _state.addItem.expandedKey = '';
    _state.addItem.aiStatus = null;
    _state.addItem.aiEntries = null;
    _state.addItem.aiError = '';

    const { catCounts, activeFilter } = _computeAddItemMatches();

    root.UI.Calm.Modal.open({
      id: ADD_ITEM_ID,
      size: 'lg',
      icon: '🎒',
      title: 'Add Item to Inventory',
      badge: `${catCounts.all || 0} available`,
      toolbarHtml: _buildAddItemToolbarHtml(catCounts, activeFilter),
      bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading catalog…</div></div>',
      footerLeftHtml: `<button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-item:ai">${_getRmWizardIcon()} Craft with Rule Master</button>`,
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${ADD_ITEM_ID}">Done</button>`
    });

    _renderAddItemBodyAndFooter();

    if (root.SrdCompendium && typeof root.SrdCompendium.ensureTypesLoaded === 'function') {
      root.SrdCompendium.ensureTypesLoaded(['Weapon', 'Armor', 'Equipment']).then((arrived) => {
        if (arrived && arrived.length && isOpen(ADD_ITEM_ID)) _renderAddItemBodyAndFooter();
      }).catch(e => { if (typeof root.reportError === 'function') root.reportError('CalmModals:ensureGearTypes', e); });
    }
  }

  function setAddItemAiState(status, payload = null) {
    if (!isOpen(ADD_ITEM_ID)) return false;
    _state.addItem.aiStatus = status || null;
    if (status === 'results' && Array.isArray(payload)) {
      _state.addItem.aiEntries = payload;
      _state.addItem.aiError = '';
      root._poolCurrentAiEntries = payload;
    } else if (status === 'error') {
      _state.addItem.aiEntries = null;
      _state.addItem.aiError = String(payload || 'Lookup error');
    } else if (!status) {
      _state.addItem.aiEntries = null;
      _state.addItem.aiError = '';
    }
    _renderAddItemBodyAndFooter();
    return true;
  }

  // ===========================================================================
  // 3. + EMPTY SLOT / SWAP EQUIP PICKER (`md` 560px)
  // ===========================================================================
  function _renderSlotEquipBodyAndFooter() {
    const b = _getInvBridge();
    const doc = _getDoc();
    if (!b || !doc || !isOpen(SLOT_EQUIP_ID)) return;

    const slotKey = _state.equip.slotKey;
    const isComp = Boolean(_state.equip.companion);
    const defs = isComp ? b.getCompanionSlotDefs() : b.getSlotDefs();
    const def = defs.find(d => d.key === slotKey) || { key: slotKey, name: slotKey, trName: slotKey, icon: '🎒', allowed: [] };

    const activeComp = isComp ? b.getActiveCompanion() : null;
    const invSlotsByKey = !isComp
      ? ((root.CharStore && typeof root.CharStore.getSheet === 'function' ? root.CharStore.getSheet()?.inventory?.bodySlotsView?.slotsByKey : null)
        || (root.RuleEngine && typeof root.RuleEngine.deriveInventoryView === 'function' ? root.RuleEngine.deriveInventoryView(doc)?.bodySlotsView?.slotsByKey : null))
      : null;
    const currentSlotData = isComp ? (activeComp?.gear?.[slotKey]) : ((invSlotsByKey && invSlotsByKey[slotKey]) || doc.bodySlots?.[slotKey]);
    const hasEquipped = Boolean(currentSlotData && currentSlotData.name && currentSlotData.name !== '-');

    const pool = Array.isArray(doc.gearPool) ? doc.gearPool : [];
    const q = String(_state.equip.query || '').toLowerCase().trim();
    const showAll = Boolean(_state.equip.showAll);

    const eligible = pool.filter(item => {
      if (!item || !item.name) return false;
      if (!isComp && item.isEquipped) return false;
      if (!isComp && b.isConsumableOrSlotless(item)) return false;
      if (q && !String(item.name || '').toLowerCase().includes(q)) return false;
      if (showAll) return true;

      if (isComp) {
        const nLow = String(item.name || '').toLowerCase();
        const cLow = String(item.category || '').toLowerCase();
        const sLow = String(item.slot || '').toLowerCase();
        if (slotKey === 'armor') return cLow === 'armor' || nLow.includes('barding') || nLow.includes('armor');
        if (slotKey === 'neck') return sLow === 'neck' || cLow === 'neck' || nLow.includes('collar') || nLow.includes('amulet') || nLow.includes('periapt');
        if (slotKey === 'feet') return sLow === 'boots' || cLow === 'feet' || cLow === 'boots' || nLow.includes('horseshoes') || nLow.includes('boots');
        if (slotKey === 'saddle') return nLow.includes('saddle') || nLow.includes('bridle') || nLow.includes('bit') || nLow.includes('tack');
        if (slotKey === 'slotless') return cLow === 'gear' || cLow === 'tool' || cLow === 'wondrous' || nLow.includes('saddlebags');
        return false;
      }

      const validSlot = b.getValidSlot(item);
      if (validSlot === slotKey) return true;
      if ((slotKey === 'ring1' || slotKey === 'ring2') && validSlot === 'ring1') return true;
      if (slotKey === 'offHand' && (validSlot === 'mainHand' || String(item.category || '').toLowerCase() === 'shield')) return true;

      const cat = String(item.category || '').toLowerCase().trim();
      const slotName = String(def.name || '').toLowerCase().trim();
      const allowedLower = (def.allowed || []).map(a => String(a).toLowerCase().trim());
      if (allowedLower.includes(cat) || cat === slotName) return true;
      if (slotKey === 'mainHand' && cat === 'weapon') return true;
      if (slotKey === 'offHand' && (cat === 'weapon' || cat === 'shield')) return true;
      if ((slotKey === 'ring1' || slotKey === 'ring2') && cat === 'ring') return true;
      return false;
    }).sort((a, bItem) => String(a?.name || '').localeCompare(String(bItem?.name || '')));

    const equippedStripHtml = hasEquipped ? `
      <div class="calm-equipped-strip">
        <div class="calm-equipped-main">
          <div class="calm-equipped-tag">Currently Equipped</div>
          <div class="calm-m-row-title">${_escHtml(currentSlotData.name)}</div>
          <div class="calm-m-row-sub">${_escHtml(b.cleanDesc(currentSlotData.desc || currentSlotData.benefit || '') || `${currentSlotData.weight || 0} lb`)}</div>
        </div>
        <div class="calm-m-row-cta">
          ${!isComp && b.isForgeEditable(currentSlotData) ? `<button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-equip:forge-slot" data-slot-key="${_escAttr(slotKey)}" title="Customize in Rule Crafter">⚒️</button>` : ''}
          <button type="button" class="calm-m-btn calm-m-btn-danger" data-action="calm-equip:unequip">Unequip</button>
        </div>
      </div>
    ` : '';

    let listHtml = '';
    if (eligible.length === 0) {
      listHtml = `
        <div class="calm-m-empty">
          <div class="calm-m-empty-ico">🎒</div>
          <p class="calm-m-empty-title">No ${hasEquipped ? 'other ' : ''}eligible items in backpack for ${_escHtml(def.trName || def.name)}.</p>
          <p class="calm-m-empty-sub">Toggle "Show all backpack items" below or browse the Compendium to add new gear.</p>
          <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-equip:browse">+ Browse Compendium</button>
        </div>
      `;
    } else {
      listHtml = eligible.map(item => {
        const itemIdStr = String(item.id ?? '');
        const meta = `${_escHtml(item.category || 'Gear')} · ${_escHtml(item.cost || 0)} GP · ${_escHtml(item.weight || 0)} lb`;
        const desc = b.cleanDesc(item.desc || item.benefit || '');
        const expanded = _state.equip.expandedKey === itemIdStr;
        const detailHtml = expanded ? root.UI.Calm.Modal.buildEntryDetailHtml(item, 'item') : '';
        const forgeBtn = !isComp && b.isForgeEditable(item)
          ? `<button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-equip:forge-pool" data-item-id="${_escAttr(itemIdStr)}" title="Customize in Rule Crafter">⚒️</button>`
          : '';
        const actionHtml = `
          ${forgeBtn}
          <button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-equip:pick" data-item-id="${_escAttr(itemIdStr)}">Equip</button>
        `;
        return root.UI.Calm.Modal.buildRowHtml({
          id: itemIdStr,
          title: item.name,
          meta,
          chips: root.UI.Calm.Modal.collectRowChips(item, 'item'),
          summary: desc,
          actionHtml,
          expanded,
          detailHtml,
          rowAction: 'calm-equip:toggle-expand'
        });
      }).join('');
    }

    root.UI.Calm.Modal.update(SLOT_EQUIP_ID, {
      badge: hasEquipped ? 'Occupied' : 'Empty',
      bodyHtml: `${equippedStripHtml}<div class="calm-modal-scroll">${listHtml}</div>`,
      footerLeftHtml: `
        <label class="calm-checkbox-lbl">
          <input type="checkbox" id="calm-equip-show-all-chk" data-change-action="calm-equip:show-all"${showAll ? ' checked' : ''} />
          <span>Show all backpack items</span>
        </label>
      `,
      footerRightHtml: `
        ${eligible.length > 0 ? '<button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-equip:browse">+ Browse Compendium</button>' : ''}
        <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${SLOT_EQUIP_ID}">Done</button>
      `
    });
  }

  function openSlotEquipModal(slotKey, opts = {}) {
    const b = _getInvBridge();
    const doc = _getDoc();
    if (!b || !doc || !slotKey) return;
    const isComp = Boolean(opts && opts.companion);
    const defs = isComp ? b.getCompanionSlotDefs() : b.getSlotDefs();
    const def = defs.find(d => d.key === slotKey);
    if (!def) return;

    _state.equip.slotKey = slotKey;
    _state.equip.companion = isComp;
    _state.equip.showAll = false;
    _state.equip.query = '';
    _state.equip.expandedKey = '';

    const poolLen = Array.isArray(doc.gearPool) ? doc.gearPool.length : 0;
    const toolbarHtml = poolLen > 6
      ? `<div class="calm-m-toolbar-top"><input type="search" id="calm-equip-search" class="calm-search-input" placeholder="Filter backpack items…" value="" data-input-action="calm-equip:search" /></div>`
      : '';

    root.UI.Calm.Modal.open({
      id: SLOT_EQUIP_ID,
      size: 'md',
      icon: def.icon || '🎒',
      title: isComp ? `Companion Slot: ${def.name}` : `Equip Slot: ${def.trName || def.name}`,
      badge: 'Empty',
      toolbarHtml,
      bodyHtml: '<div class="calm-modal-scroll"></div>',
      footerLeftHtml: '',
      footerRightHtml: ''
    });

    _renderSlotEquipBodyAndFooter();
  }

  // ===========================================================================
  // 4. READY MANEUVER FROM KNOWN POOL (`md` 560px)
  // ===========================================================================
  function openReadyManeuverModal(slotIdx = 0) {
    const b = _getSpellsBridge();
    const doc = _getDoc();
    if (!b || !doc) return;

    _state.ready.slotIdx = Number(slotIdx) || 0;
    _state.ready.expandedKey = '';

    const initInfo = b.getInitiatorInfo();
    const maxReadied = initInfo?.maxReadied || 3;
    const readied = doc.tomeOfBattle?.readiedManeuvers || [];
    const readiedNames = new Set(readied.map(m => String(m?.name || '').toLowerCase().trim()));
    const known = (doc.tomeOfBattle?.maneuversKnown || []).slice().sort((a, bItem) => {
      const lA = Number(a.level) || 1;
      const lB = Number(bItem.level) || 1;
      return lA !== lB ? lA - lB : String(a.name || '').localeCompare(String(bItem.name || ''));
    });
    const unreadied = known.filter(m => !readiedNames.has(String(m?.name || '').toLowerCase().trim()));

    const renderBody = () => {
      if (unreadied.length === 0) {
        return `
          <div class="calm-modal-scroll">
            <div class="calm-m-empty">
              <div class="calm-m-empty-ico">📚</div>
              <p class="calm-m-empty-title">${known.length === 0 ? 'No maneuvers in your Known Pool yet.' : 'All known maneuvers are already readied.'}</p>
              <p class="calm-m-empty-sub">Learn maneuvers into your Known Pool first, then ready them for combat encounters.</p>
              <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-ready:learn">+ Learn Maneuver</button>
            </div>
          </div>
        `;
      }
      const rows = unreadied.map(m => {
        const key = String(m.id || m.name || '');
        const expanded = _state.ready.expandedKey === key;
        const meta = `L${Number(m.level) || 1} · ${_escHtml(m.discipline || 'Iron Heart')} · ${_escHtml(m.action || 'Standard Action')}`;
        const summary = m.notes || m.benefit || '';
        const detailHtml = expanded ? root.UI.Calm.Modal.buildEntryDetailHtml(m, 'maneuver') : '';
        const actionHtml = `<button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-ready:pick" data-name="${_escAttr(escape(m.name))}">Ready</button>`;
        return root.UI.Calm.Modal.buildRowHtml({
          id: key,
          title: m.name,
          meta,
          summary,
          actionHtml,
          expanded,
          detailHtml,
          rowAction: 'calm-ready:toggle-expand'
        });
      }).join('');
      return `<div class="calm-modal-scroll">${rows}</div>`;
    };

    root.UI.Calm.Modal.open({
      id: READY_MNV_ID,
      size: 'md',
      icon: '⚡',
      title: `Ready Maneuver · Slot #${_state.ready.slotIdx + 1}`,
      badge: `${readied.length}/${maxReadied} Readied`,
      bodyHtml: renderBody(),
      footerLeftHtml: `<button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-ready:learn">+ Learn Maneuver</button>`,
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${READY_MNV_ID}">Done</button>`
    });
  }

  // ===========================================================================
  // 5. SUBSYSTEM PICKER (`lg` 760x680 — Psionics / Incarnum / Pact / Shadow / True)
  // ===========================================================================
  function _renderSubsysBodyAndFooter() {
    const b = _getSpellsBridge();
    if (!b || !isOpen(SUBSYS_ID)) return;
    const disc = _state.subsys.discipline;
    const meta = b.getSubsystemMeta(disc);
    if (!meta) return;

    const query = String(_state.subsys.query || '').toLowerCase().trim();
    const levelFilter = String(_state.subsys.levelFilter || 'all');
    const allEntries = b.getSubsystemEntries(meta.srdType);
    const filtered = allEntries.filter(item => {
      if (!item || (!query && !_isBookAllowed(item))) return false;
      const lvlVal = item.level ?? item.spell?.level ?? item.spell?.vestigeLvl ?? item.spell?.maneuverLvl ?? '';
      if (levelFilter !== 'all' && String(lvlVal) !== levelFilter) return false;
      if (!query) return true;
      const hay = `${item.name || ''} ${item.shortDescription || ''} ${item.description || ''} ${item.spell?.discipline || ''} ${item.spell?.mysteryTier || ''} ${item.spell?.lexicon || ''} ${item.spell?.chakraSlots || ''}`.toLowerCase();
      return hay.includes(query);
    }).sort((a, bItem) => {
      if (query) {
        const ra = _isBookRestricted(a) ? 1 : 0;
        const rb = _isBookRestricted(bItem) ? 1 : 0;
        if (ra !== rb) return ra - rb;
      }
      const la = Number(a.level ?? a.spell?.level ?? a.spell?.vestigeLvl ?? a.spell?.maneuverLvl ?? 0);
      const lb = Number(bItem.level ?? bItem.spell?.level ?? bItem.spell?.vestigeLvl ?? bItem.spell?.maneuverLvl ?? 0);
      return la !== lb ? la - lb : String(a.name || '').localeCompare(String(bItem.name || ''));
    });

    const shown = filtered.slice(0, 60);
    let bodyHtml = '';
    if (shown.length === 0) {
      const rawSubsysQ = String(_state.subsys.query || '').trim();
      const emptyCtaHtml = rawSubsysQ
        ? `<div class="calm-m-empty-acts"><button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-subsys:crafter">✨ Craft "${_escHtml(rawSubsysQ)}" in Rule Crafter</button></div>`
        : `<div class="calm-m-empty-acts"><button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-subsys:crafter">🛠️ Open Rule Crafter</button></div>`;
      bodyHtml = `
        <div class="calm-modal-scroll">
          <div class="calm-m-empty">
            <div class="calm-m-empty-ico">${meta.icon}</div>
            <p class="calm-m-empty-title">${allEntries.length === 0 ? `Loading ${meta.srdType} compendium…` : `No matching ${_escHtml(meta.srdType)} found.`}</p>
            ${allEntries.length > 0 ? emptyCtaHtml : ''}
          </div>
        </div>
      `;
    } else {
      const rowsHtml = shown.map(item => {
        const lvl = item.level ?? item.spell?.level ?? item.spell?.vestigeLvl ?? item.spell?.maneuverLvl;
        const subTag = item.spell?.discipline || item.spell?.chakraSlots || item.spell?.mysteryTier || item.spell?.lexicon || '';
        const metaStr = [lvl !== undefined && lvl !== null && lvl !== '' ? `L${Number(lvl)}` : '', subTag].filter(Boolean).map(p => _escHtml(p)).join(' · ') + _restrictedBookPillHtml(item, true);
        const key = String(item.id || item.name || '');
        const expanded = _state.subsys.expandedKey === key;
        const detailHtml = expanded ? root.UI.Calm.Modal.buildEntryDetailHtml(item, 'spell') : '';
        const actionHtml = `<button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-subsys:add" data-discipline="${_escAttr(disc)}" data-entry-id="${_escAttr(item.id || '')}" data-entry-name="${_escAttr(item.name || '')}">+ Add</button>`;
        return root.UI.Calm.Modal.buildRowHtml({
          id: key,
          title: item.name,
          meta: metaStr,
          summary: item.shortDescription || item.benefit || '',
          actionHtml,
          expanded,
          detailHtml,
          rowAction: 'calm-subsys:toggle-expand'
        });
      }).join('');
      const trunc = filtered.length > shown.length
        ? `<div class="calm-m-trunc-note">Showing ${shown.length} of ${filtered.length} entries — search above to narrow results.</div>`
        : '';
      bodyHtml = `<div class="calm-modal-scroll">${rowsHtml}${trunc}</div>`;
    }

    root.UI.Calm.Modal.update(SUBSYS_ID, {
      badge: `${filtered.length} entries`,
      bodyHtml,
      footerLeftHtml: `<button type="button" class="calm-m-btn" data-action="calm-subsys:crafter">✨ Custom ${_escHtml(meta.srdType)} (Rule Crafter)</button>`,
      footerRightHtml: `
        <span class="calm-m-foot-count calm-num">${shown.length}${filtered.length > shown.length ? ` of ${filtered.length}` : ''} shown</span>
        <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${SUBSYS_ID}">Done</button>
      `
    });
  }

  function openSubsysPickerModal(discipline) {
    const b = _getSpellsBridge();
    if (!b) return;
    const meta = b.getSubsystemMeta(discipline);
    if (!meta) return;

    _state.subsys.discipline = discipline;
    _state.subsys.levelFilter = 'all';
    _state.subsys.query = '';
    _state.subsys.expandedKey = '';

    const levelTabs = [{ val: 'all', label: 'All' }];
    for (let lv = 1; lv <= 9; lv++) levelTabs.push({ val: String(lv), label: `L${lv}` });

    root.UI.Calm.Modal.open({
      id: SUBSYS_ID,
      size: 'lg',
      icon: meta.icon || '✨',
      title: meta.title || 'Subsystem Compendium',
      badge: '',
      toolbarHtml: `
        <div class="calm-m-toolbar-top">
          <input type="search" id="calm-subsys-search" class="calm-search-input" placeholder="Search ${_escAttr(meta.srdType.toLowerCase())} by name or effect…" value="" data-input-action="calm-subsys:search" />
        </div>
        <div class="calm-m-toolbar-filters">
          ${_renderSegTrack('calm-subsys:level', levelTabs, 'all', 'level')}
        </div>
      `,
      bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading…</div></div>',
      footerLeftHtml: `<span class="calm-m-foot-count">Click row for full rules</span>`,
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${SUBSYS_ID}">Done</button>`
    });

    _renderSubsysBodyAndFooter();

    if (root.SrdCompendium && typeof root.SrdCompendium.ensureTypesLoaded === 'function') {
      root.SrdCompendium.ensureTypesLoaded([meta.srdType]).then((arrived) => {
        if (arrived && arrived.length && isOpen(SUBSYS_ID)) _renderSubsysBodyAndFooter();
      }).catch(e => { if (typeof root.reportError === 'function') root.reportError('CalmModals:ensureSubsysTypes', e); });
    }
  }

  // ===========================================================================
  // 6. WILD SHAPE PICKER (`lg` 760x680)
  // ===========================================================================
  function _renderWildShapeBodyAndFooter() {
    const cb = _bridges.combat || null;
    if (!cb || !isOpen(WILD_SHAPE_ID)) return;
    const af = cb.getActiveFormView();
    const maxHd = Math.max(1, Number(af.maxHd) || 5);
    const allowedTypes = new Set((af.allowedTypes || ['Animal']).map(t => String(t).toLowerCase()));
    const allowedSizes = new Set((af.allowedSizes || ['Small', 'Medium']).map(s => String(s).toLowerCase()));
    const elemSizes = new Set((af.elementalAllowedSizes || []).map(s => String(s).toLowerCase()));

    const comp = root.SrdCompendium;
    let allMonsters = [];
    if (comp && typeof comp.getAllMonsters === 'function') allMonsters = comp.getAllMonsters() || [];
    else if (comp && typeof comp.getByType === 'function') allMonsters = comp.getByType('Monster') || [];
    else if (comp && typeof comp.getAll === 'function') allMonsters = (comp.getAll() || []).filter(m => m && m.type === 'Monster');

    if (allMonsters.length === 0 && comp && typeof comp.ensureChunkLoaded === 'function') {
      root.UI.Calm.Modal.update(WILD_SHAPE_ID, {
        bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading Bestiary forms…</div></div>'
      });
      comp.ensureChunkLoaded('srd_monsters.json').then(() => {
        if (isOpen(WILD_SHAPE_ID)) _renderWildShapeBodyAndFooter();
      }).catch(e => { if (typeof root.reportError === 'function') root.reportError('CalmModals:ensureMonsters', e); });
      return;
    }

    const q = String(_state.wildShape.query || '').toLowerCase().trim();
    const tFilter = _state.wildShape.typeFilter || 'all';
    const _getMonsterHd = (m) => {
      const mb = (m && m.monster && typeof m.monster === 'object') ? m.monster : (m || {});
      const rawHd = mb.hitDice;
      const hdMatch = typeof rawHd === 'string' ? rawHd.match(/^(\d+)d/i) : null;
      return Number(mb.hitDice?.count ?? mb.hdCount ?? (hdMatch ? hdMatch[1] : undefined) ?? 1);
    };
    const eligible = allMonsters.filter(m => {
      if (!m || !m.id || !m.name) return false;
      if (!q && !_isBookAllowed(m)) return false;
      const mb = (m.monster && typeof m.monster === 'object') ? m.monster : m;
      const cType = String(mb.creatureType || m.category || '').toLowerCase().trim();
      if (!allowedTypes.has(cType)) return false;
      if (tFilter !== 'all' && cType !== tFilter) return false;
      const sz = String(mb.size || m.size || 'Medium').toLowerCase().trim();
      if (cType === 'elemental') {
        if (!elemSizes.has(sz)) return false;
      } else if (!allowedSizes.has(sz)) {
        return false;
      }
      const hd = _getMonsterHd(m);
      if (hd > maxHd) return false;
      if (q) {
        const hay = `${m.name} ${cType} ${sz}`.toLowerCase();
        if (!q.split(/\s+/).every(tok => hay.includes(tok))) return false;
      }
      return true;
    }).sort((a, bItem) => {
      if (q) {
        const ra = _isBookRestricted(a) ? 1 : 0;
        const rb = _isBookRestricted(bItem) ? 1 : 0;
        if (ra !== rb) return ra - rb;
      }
      const hdA = _getMonsterHd(a);
      const hdB = _getMonsterHd(bItem);
      return hdB !== hdA ? hdB - hdA : String(a.name).localeCompare(String(bItem.name));
    });

    const shown = eligible.slice(0, 60);
    const bodyHtml = shown.length === 0
      ? '<div class="calm-modal-scroll"><div class="calm-m-empty"><p class="calm-m-empty-title">No eligible Wild Shape forms match your filter.</p></div></div>'
      : `<div class="calm-modal-scroll">${shown.map(m => {
          const ch = (root.RuleEngine && root.RuleEngine.buildMonsterChassis) ? root.RuleEngine.buildMonsterChassis(m) : null;
          const mb = (m.monster && typeof m.monster === 'object') ? m.monster : m;
          const hd = _getMonsterHd(m) || Number(ch?.baseHd || 1);
          const sz = mb.size || ch?.size || 'Medium';
          const cType = mb.creatureType || m.category || 'Animal';
          const abi = ch?.abilities || mb.abilities || {};
          const na = Number(ch?.baseNaturalArmor ?? ch?.naturalArmor ?? mb.ac?.naturalArmor ?? 0);
          const spd = ch?.speeds?.land || mb.speeds?.land || 30;
          const isCur = af.active && af.baseMonsterId === m.id;
          const expanded = _state.wildShape.expandedKey === m.id;
          const summary = `STR ${abi.str || 10} · DEX ${abi.dex || 10} · CON ${abi.con || 10} · NA +${na} · ${spd} ft.`;
          const detailHtml = expanded ? root.UI.Calm.Modal.buildEntryDetailHtml(m, 'monster', [
            { label: 'Size/Type', val: `${sz} ${cType}` },
            { label: 'HD', val: `${hd} HD` },
            { label: 'Stats', val: `STR ${abi.str || 10} / DEX ${abi.dex || 10} / CON ${abi.con || 10}` },
            { label: 'Speed', val: `${spd} ft.` },
            { label: 'Nat Armor', val: `+${na}` }
          ]) : '';
          const actionHtml = isCur
            ? `<span class="calm-m-pill is-done">Active Form</span>`
            : `<button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-ws:assume" data-monster-id="${_escAttr(m.id)}" data-monster-name="${_escAttr(m.name)}">Assume</button>`;
          return root.UI.Calm.Modal.buildRowHtml({
            id: m.id,
            title: m.name,
            meta: `${_escHtml(sz)} ${_escHtml(cType)} · ${hd} HD${_restrictedBookPillHtml(m, true)}`,
            summary,
            actionHtml,
            expanded,
            detailHtml,
            rowAction: 'calm-ws:toggle-expand'
          });
        }).join('')}</div>`;

    root.UI.Calm.Modal.update(WILD_SHAPE_ID, {
      badge: `EDL ${af.effectiveLevel || 5} · Max ${maxHd} HD`,
      bodyHtml,
      footerRightHtml: `
        <span class="calm-m-foot-count calm-num">${shown.length}${eligible.length > shown.length ? ` of ${eligible.length}` : ''} shown</span>
        <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${WILD_SHAPE_ID}">Done</button>
      `
    });
  }

  function openWildShapeModal() {
    const cb = _bridges.combat || null;
    if (!cb) return;
    const af = cb.getActiveFormView();
    const maxHd = Math.max(1, Number(af.maxHd) || 5);
    _state.wildShape.query = '';
    _state.wildShape.typeFilter = 'all';
    _state.wildShape.expandedKey = '';

    const typeTabs = [{ val: 'all', label: 'All Types' }]
      .concat((af.allowedTypes || ['Animal']).map(t => ({ val: String(t).toLowerCase(), label: t })));

    root.UI.Calm.Modal.open({
      id: WILD_SHAPE_ID,
      size: 'lg',
      icon: '🐾',
      title: 'Assume Wild Shape Form',
      badge: `EDL ${af.effectiveLevel || 5} · Max ${maxHd} HD`,
      toolbarHtml: `
        <div class="calm-m-toolbar-top">
          <input type="search" id="calm-ws-search" class="calm-search-input" placeholder="Search eligible forms (e.g. Dire Bear, Leopard, Air Elemental)…" value="" data-input-action="calm-ws:search" />
        </div>
        <div class="calm-m-toolbar-filters">
          ${_renderSegTrack('calm-ws:type', typeTabs, 'all', 'type')}
        </div>
      `,
      bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading…</div></div>',
      footerLeftHtml: `<span class="calm-m-foot-count">Click row for form stats</span>`,
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${WILD_SHAPE_ID}">Done</button>`
    });

    _renderWildShapeBodyAndFooter();
  }

  // ===========================================================================
  // 7. BUILD: LEVEL-UP / MULTICLASS / EDIT LEVEL (`lg` 760x680)
  // ===========================================================================
  function _getProgBridge() {
    return _bridges.progression || null;
  }

  function _renderLevelUpBodyAndFooter() {
    const pb = _getProgBridge();
    const doc = _getDoc();
    if (!pb || !doc) return;
    const st = _state.levelUp;
    const prog = Array.isArray(doc.levelProgression) ? doc.levelProgression : [];
    const isChange = st.mode === 'change';
    const targetLvlNum = isChange ? ((prog[st.levelIdx]?.level) || (st.levelIdx + 1)) : (prog.length + 1);
    const defs = pb.getAvailableClassDefs ? pb.getAvailableClassDefs() : {};
    const q = String(st.query || '').toLowerCase().trim();
    const takenNames = new Set(prog.map(r => String(r?.className || '').trim()));

    const entries = Object.entries(defs).map(([name, def]) => {
      const isPrestige = Boolean(def && (def.isPrestige || def.category === 'Prestige' || Number(def.maxLevel) <= 10 && def.prereq));
      const isCustom = Boolean(def && def.isCustom);
      const isCore = CORE_PHB_CLASSES.has(name) || Boolean(def && Array.isArray(def.tags) && def.tags.includes('core') && !isPrestige && !isCustom);
      const isCurrent = takenNames.has(name);
      const cap = pb.getPickerClassLevelCap ? pb.getPickerClassLevelCap(name, def, isChange ? st.levelIdx : -1) : { atCap: false, taken: 0, maxLevel: 20 };
      const prereq = (isPrestige && pb.checkClassPrereqs) ? pb.checkClassPrereqs(name, def) : { hasPrereqs: false, allMet: true, checks: [] };
      return { name, def, isPrestige, isCustom, isCore, isCurrent, cap, prereq };
    }).filter(e => {
      const hiddenEd = (pb.isClassHiddenByEdition && pb.isClassHiddenByEdition(e.name, e.def));
      const bypassEd = Boolean(e.isCustom || e.def?._fromAi || e.def?._crafterOverride || e.def?._fromWebSearch);
      if (q) {
        if (!e.isCurrent && !bypassEd && hiddenEd) return false;
        const hay = `${e.name} ${e.def?.source || ''} ${e.def?.role || ''}`.toLowerCase();
        return hay.includes(q);
      }
      if (e.isCurrent && st.catFilter !== 'custom') return true;
      if (!e.isCurrent && !bypassEd && (hiddenEd || !_isBookAllowed(e.def))) return false;
      if (st.catFilter === 'core') return e.isCore && !e.isPrestige && !e.isCustom;
      if (st.catFilter === 'splat') return !e.isCore && !e.isPrestige && !e.isCustom;
      if (st.catFilter === 'prestige') return e.isPrestige;
      if (st.catFilter === 'custom') return e.isCustom;
      return true;
    });

    entries.sort((a, b) => {
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
      if (q) {
        const ra = _isBookRestricted(a.def) ? 1 : 0;
        const rb = _isBookRestricted(b.def) ? 1 : 0;
        if (ra !== rb) return ra - rb;
      }
      if (a.isPrestige !== b.isPrestige) return a.isPrestige ? 1 : -1;
      if (a.prereq.allMet !== b.prereq.allMet) return a.prereq.allMet ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    const curList = entries.filter(e => e.isCurrent);
    const newList = entries.filter(e => !e.isCurrent);
    const showFullCatalog = Boolean(st.showCatalog || q || isChange || curList.length === 0);

    const catWrap = typeof document !== 'undefined' ? document.getElementById('calm-lvlup-cat-wrap') : null;
    if (catWrap) catWrap.hidden = !showFullCatalog;

    const buildClsRow = (e) => {
      const d = e.def || {};
      const babTxt = d.bab >= 1 ? 'Full BAB' : (d.bab >= 0.75 ? '3/4 BAB' : '1/2 BAB');
      const goodSaves = ['fort', 'ref', 'will'].filter(s => d[s] === 'good').map(s => s.charAt(0).toUpperCase() + s.slice(1));
      const savesTxt = goodSaves.length ? `Good ${goodSaves.join('/')}` : 'Poor Saves';
      const nextClsLv = (e.cap?.taken || 0) + (isChange && prog[st.levelIdx]?.className === e.name ? 0 : 1);
      const isExp = st.expandedKey === e.name;

      let detailHtml = '';
      if (isExp) {
        const featsObj = pb.getClassFeaturesForLevel ? pb.getClassFeaturesForLevel(d, nextClsLv) : [];
        const featNames = (Array.isArray(featsObj) ? featsObj : []).map(x => typeof x === 'string' ? x : (x?.name || '')).filter(Boolean);
        const prereqHtml = e.prereq.hasPrereqs
          ? `<div class="calm-v3-chips">${e.prereq.checks.map(c => `<span class="calm-v3-chip">${_escHtml(c.met ? '✓' : '✗')} ${_escHtml(c.text)}</span>`).join('')}</div>`
          : '';
        detailHtml = `
          <div class="calm-m-stat-line">
            <span><strong>Hit Die:</strong> d${_escHtml(d.hd || 8)}</span>
            <span><strong>Skills:</strong> ${_escHtml(d.skills || 2)} + INT</span>
            <span><strong>Next Class Lv:</strong> ${_escHtml(nextClsLv)} / ${_escHtml(e.cap?.maxLevel || 20)}</span>
          </div>
          ${prereqHtml}
          <p class="calm-m-desc-text"><strong>Level ${_escHtml(nextClsLv)} Features:</strong> ${_escHtml(featNames.length ? featNames.join(', ') : 'Standard BAB/Save progression')}</p>
        `;
      }

      const ctaLabel = e.cap?.atCap
        ? 'Max Lv'
        : (isChange ? 'Select Class' : (e.isCurrent ? `Level Up → ${nextClsLv}` : 'Multiclass Lv 1'));

      return _buildBuildModalRowHtml({
        title: e.name,
        subtitle: `${babTxt} · ${savesTxt} · ${d.skills || 2} + INT Skill Pts${d.source ? ` · ${d.source}` : ''}`,
        metaBadges: [
          { label: `d${d.hd || 8}`, cls: 'calm-num' },
          e.isPrestige ? { label: e.prereq.allMet ? 'Prestige' : 'Prereqs', cls: e.prereq.allMet ? '' : 'is-warn' } : null,
          e.isCurrent ? { label: `Lv ${e.cap?.taken || 1}`, cls: 'is-accent' } : null,
          _restrictedBookMeta(d)
        ].filter(Boolean),
        rowAction: 'calm-lvlup:toggle-expand',
        rowData: { className: e.name },
        expanded: isExp,
        detailHtml,
        ctaLabel,
        ctaAction: e.cap?.atCap ? '' : 'calm-lvlup:pick',
        ctaData: { className: e.name },
        ctaDisabled: Boolean(e.cap?.atCap),
        ctaCls: 'calm-m-btn-row-cta'
      });
    };

    const parts = [];
    if (curList.length > 0) {
      parts.push(`<div class="calm-m-group-head">Continue Current Class</div>`);
      parts.push(...curList.map(buildClsRow));
    }
    if (!showFullCatalog && !isChange && curList.length > 0) {
      parts.push(`
        <div class="calm-lvlup-more-wrap">
          <button type="button" class="calm-m-btn calm-lvlup-add-new-btn" data-action="calm-lvlup:toggle-catalog">＋ Add New Class (Multiclass / Prestige)</button>
        </div>
      `);
    } else if (newList.length > 0) {
      const backBtn = (!isChange && curList.length > 0 && !q)
        ? `<button type="button" class="calm-m-btn calm-lvlup-back-btn" data-action="calm-lvlup:toggle-catalog">← Current Classes Only</button>`
        : '';
      parts.push(`<div class="calm-m-group-head calm-lvlup-group-row"><span>${curList.length ? 'Multiclass / Add New Class' : 'Classes'}</span>${backBtn}</div>`);
      parts.push(...newList.map(buildClsRow));
    }

    const bodyHtml = parts.length > 0
      ? `<div class="calm-modal-scroll">${parts.join('')}</div>`
      : `<div class="calm-modal-scroll"><div class="calm-m-empty"><p class="calm-m-empty-title">No classes match "${_escHtml(st.query)}".</p><div class="calm-m-empty-acts"><button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-lvlup:crafter">✨ Craft ${st.query ? `"${_escHtml(st.query)}"` : 'Custom Class'} in Rule Crafter</button></div></div></div>`;

    const hpMethod = doc?.settings?.hpMethod || 'avg';
    const hpLbl = hpMethod === 'max' ? 'Max' : (hpMethod === 'roll' ? 'Roll' : 'Avg');
    const footerLeftHtml = `
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
        <button type="button" class="calm-m-btn" data-action="calm-lvlup:crafter">✨ Custom Class (Rule Crafter)</button>
        <button type="button" class="calm-m-btn" data-action="calm-lvlup:open-rules" title="Change Level-Up HP Rule in Table Rules">💚 HP: ${_escHtml(hpLbl)} · ⚙ Rules</button>
      </div>
    `;

    root.UI.Calm.Modal.update(LEVEL_UP_ID, {
      badge: isChange ? `Edit Lv ${targetLvlNum}` : `Lv ${targetLvlNum} · ${st.plan ? 'PLAN' : 'ACTIVE'}`,
      bodyHtml,
      footerLeftHtml
    });
  }

  function openLevelUpModal(opts = {}) {
    if (!isCalmActive()) return false;
    const doc = _getDoc();
    const prog = Array.isArray(doc?.levelProgression) ? doc.levelProgression : [];
    const hasInactive = prog.some(p => p && p.active === false);
    const hasCurrentClasses = prog.some(p => p && p.className);
    const mode = opts.mode === 'change' ? 'change' : 'add';
    const levelIdx = Number(opts.levelIdx) || 0;
    const isPlan = mode === 'add' ? Boolean(opts.plan || hasInactive) : (prog[levelIdx]?.active === false);
    const showCatalog = mode === 'change' || !hasCurrentClasses;

    _state.levelUp = {
      mode,
      levelIdx,
      plan: isPlan,
      showCatalog,
      catFilter: 'core',
      query: '',
      expandedKey: ''
    };

    const modeTrack = mode === 'add'
      ? _renderSegTrack('calm-lvlup:mode', [
          { val: '0', label: '✓ Active Level' },
          { val: '1', label: '○ Plan Only' }
        ], isPlan ? '1' : '0', 'plan')
      : '';

    const isPf1 = root.RuleEngine?.getActiveRuleset?.(doc, { allowNull: true })?.id === 'pf1';
    const catTrack = _renderSegTrack('calm-lvlup:cat', [
      { val: 'core', label: isPf1 ? 'CRB (11)' : 'Core (11)' },
      { val: 'splat', label: isPf1 ? 'APG / Base' : 'Splatbook' },
      { val: 'prestige', label: 'Prestige' },
      { val: 'all', label: 'All' },
      { val: 'custom', label: 'Custom' }
    ], 'core', 'cat');
    const searchPlaceholder = isPf1
      ? 'Search any Base, Archetype, or Prestige class (e.g. Summoner, Alchemist, Wizard)…'
      : 'Search any Base, Variant, or Prestige class (e.g. Warblade, Cleric, Rogue)…';

    root.UI.Calm.Modal.open({
      id: LEVEL_UP_ID,
      size: 'lg',
      icon: mode === 'change' ? '✏️' : '⬆️',
      title: mode === 'change' ? `Edit Level ${prog[levelIdx]?.level || levelIdx + 1}` : `Add Character Level ${prog.length + 1}`,
      badge: mode === 'change' ? `Edit Lv ${levelIdx + 1}` : (isPlan ? 'PLAN' : 'ACTIVE'),
      toolbarHtml: `
        <div class="calm-m-toolbar-top">
          <input type="search" id="calm-lvlup-search" class="calm-search-input" placeholder="${searchPlaceholder}" value="" data-input-action="calm-lvlup:search" />
        </div>
        <div class="calm-m-toolbar-filters">
          ${modeTrack}
          <div id="calm-lvlup-cat-wrap" ${showCatalog ? '' : 'hidden'}>${catTrack}</div>
        </div>
      `,
      bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading…</div></div>',
      footerLeftHtml: '',
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${LEVEL_UP_ID}">Done</button>`
    });

    _renderLevelUpBodyAndFooter();
    if (root.SrdCompendium && typeof root.SrdCompendium.ensureTypesLoaded === 'function') {
      root.SrdCompendium.ensureTypesLoaded(['Class']).then(() => {
        if (isOpen(LEVEL_UP_ID)) _renderLevelUpBodyAndFooter();
      }).catch(err => {
        if (typeof root.reportError === 'function') root.reportError('sheet_modals:levelUpLoad', err);
      });
    }
    return true;
  }

  // ===========================================================================
  // 8. BUILD: FEAT & BONUS ABILITY PICKER (`lg` 760x680)
  // ===========================================================================
  function _renderFeatPickerBodyAndFooter() {
    const pb = _getProgBridge();
    const doc = _getDoc();
    if (!pb || !doc) return;
    const st = _state.featPicker;
    const prog = Array.isArray(doc.levelProgression) ? doc.levelProgression : [];
    const row = prog[st.levelIdx] || prog[0] || { level: 1, className: 'Class' };
    const q = String(st.query || '').toLowerCase().trim();

    let catalog = [];
    let activeSlotContract = null;
    if (st.category === 'Warlock Invocation' && typeof pb.getAllWarlockInvocations === 'function') {
      catalog = pb.getAllWarlockInvocations().map(inv => ({
        ...inv,
        category: 'Warlock Invocation',
        benefit: inv.desc || inv.benefit || '',
        prereq: inv.prereq || `Warlock Level ${inv.minLevel || 1}`
      }));
    } else if (st.category === 'Class Bonus Feat' && typeof pb.getBonusFeatSlotInfo === 'function') {
      const slotInfo = pb.getBonusFeatSlotInfo(st.levelIdx);
      catalog = Array.isArray(slotInfo?.pool) ? slotInfo.pool : [];
      activeSlotContract = slotInfo?.contract || null;
    } else if (typeof pb.getCombinedFeatCatalog === 'function') {
      catalog = pb.getCombinedFeatCatalog(true) || [];
    }

    const evaluated = catalog.filter(item => {
      if (!item || !item.name || (!q && !_isBookAllowed(item))) return false;
      if (st.category === 'Class Bonus Feat' && !activeSlotContract && typeof pb.getBonusFeatSlotInfo !== 'function') {
        const c = String(item.category || '').toLowerCase();
        const tags = Array.isArray(item.tags) ? item.tags.join(' ').toLowerCase() : '';
        if (!c.includes('fighter') && !c.includes('bonus') && !c.includes('martial') && !tags.includes('fighter')) return false;
      } else if (st.category === 'Flaw') {
        if (String(item.type || '').toLowerCase() !== 'flaw' && String(item.category || '').toLowerCase() !== 'flaw') return false;
      } else if (st.category === 'Trait') {
        if (String(item.type || '').toLowerCase() !== 'trait' && String(item.category || '').toLowerCase() !== 'trait') return false;
      } else if (st.category === 'Skill Trick') {
        if (String(item.type || '').toLowerCase() !== 'skill trick' && String(item.category || '').toLowerCase() !== 'skill trick') return false;
      }
      if (q) {
        const hay = `${item.name} ${item.category || ''} ${item.benefit || ''} ${item.description || ''} ${item.prereq || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).map(item => {
      const pEval = pb.checkFeatPrereqs ? pb.checkFeatPrereqs(item, 0, st.levelIdx, activeSlotContract) : { allMet: true, hasPrereqs: false, checks: [] };
      return { item, pEval };
    }).filter(x => {
      if (st.eligibleOnly && (!x.pEval.allMet || x.pEval.isAlreadyKnownFromClass || x.pEval.isAlreadyTaken)) return false;
      return true;
    });

    evaluated.sort((a, b) => {
      if (q) {
        const ra = _isBookRestricted(a.item) ? 1 : 0;
        const rb = _isBookRestricted(b.item) ? 1 : 0;
        if (ra !== rb) return ra - rb;
      }
      const aQ = a.pEval.allMet && !a.pEval.isAlreadyKnownFromClass && !a.pEval.isAlreadyTaken;
      const bQ = b.pEval.allMet && !b.pEval.isAlreadyKnownFromClass && !b.pEval.isAlreadyTaken;
      if (aQ !== bQ) return aQ ? -1 : 1;
      return String(a.item.name || '').localeCompare(String(b.item.name || ''));
    });

    const limit = st.showAll ? evaluated.length : 80;
    const visible = evaluated.slice(0, limit);

    const rowsHtml = visible.map(({ item, pEval }) => {
      const key = String(item.id || item.name);
      const isOwned = Boolean(pEval.isAlreadyKnownFromClass || pEval.isAlreadyTaken);
      const isQual = Boolean(pEval.allMet && !isOwned);
      const allowBypass = st.category === 'Homebrew' || st.category === 'Flaw';
      const canAdd = !isOwned && (isQual || allowBypass);
      const isExp = st.expandedKey === key;

      const prereqBadge = isOwned
        ? { label: 'Owned', cls: '' }
        : (isQual ? { label: 'Qualified', cls: 'is-accent' } : { label: 'Prereqs Not Met', cls: 'is-warn' });

      let detailHtml = '';
      if (isExp) {
        const coreDet = root.UI.Calm.Modal.buildEntryDetailHtml(item, 'feat');
        const needsTarget = /\(\s*\)|\(.*?\)|weapon|skill|school|energy|ability/i.test(String(item.name || '') + ' ' + String(item.prereq || '')) || (Array.isArray(item.choices) && item.choices.length > 0);
        const targetBox = needsTarget ? `
          <div class="calm-m-target-row">
            <input type="text" class="calm-search-input" placeholder="Optional choice / specialty (e.g. Longsword, Spot)…" value="${_escAttr(st.targetText || '')}" data-input-action="calm-feat:target" />
          </div>
        ` : '';
        detailHtml = `${coreDet}${targetBox}`;
      }

      return _buildBuildModalRowHtml({
        title: item.name,
        subtitle: _cleanDesc(item.shortDescription || item.benefit || item.description || item.source || 'Feat'),
        metaBadges: [
          item.category ? { label: item.category } : null,
          prereqBadge,
          _restrictedBookMeta(item)
        ].filter(Boolean),
        rowAction: 'calm-feat:toggle-expand',
        rowData: { key },
        expanded: isExp,
        detailHtml,
        ctaLabel: isOwned ? 'Owned' : (canAdd ? 'Add' : 'Locked'),
        ctaAction: canAdd ? 'calm-feat:add' : '',
        ctaData: { featName: item.name, featId: item.id || '' },
        ctaDisabled: !canAdd,
        ctaCls: 'calm-m-btn-row-cta'
      });
    }).join('');

    const moreBtn = evaluated.length > limit
      ? `<div style="padding:10px 0;"><button type="button" class="calm-m-btn" style="width:100%;" data-action="calm-feat:show-all">Show All ${_escHtml(evaluated.length)} Matching Entries</button></div>`
      : '';

    const rawFeatQ = String(st.query || '').trim();
    const bodyHtml = visible.length > 0
      ? `<div class="calm-modal-scroll">${rowsHtml}${moreBtn}</div>`
      : `<div class="calm-modal-scroll"><div class="calm-m-empty"><p class="calm-m-empty-title">No matching feats or abilities${rawFeatQ ? ` for "${_escHtml(rawFeatQ)}"` : ''}.</p><div class="calm-m-empty-acts"><button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-feat:crafter">✨ Craft ${rawFeatQ ? `"${_escHtml(rawFeatQ)}"` : 'Custom Feat'} in Rule Crafter</button></div></div></div>`;

    root.UI.Calm.Modal.update(FEAT_PICKER_ID, {
      badge: `Lv ${row.level || st.levelIdx + 1} · ${evaluated.length}`,
      bodyHtml,
      footerLeftHtml: `<button type="button" class="calm-m-btn" data-action="calm-feat:crafter">✨ Custom Feat (Rule Crafter)</button>`
    });
  }

  function openFeatPickerModal(opts = {}) {
    if (!isCalmActive()) return false;
    const doc = _getDoc();
    const pb = _getProgBridge();
    const prog = Array.isArray(doc?.levelProgression) ? doc.levelProgression : [];
    const resolved = (pb && typeof pb.resolveFeatSlotTarget === 'function')
      ? pb.resolveFeatSlotTarget(opts.levelIdx, opts.category || null, opts.locked)
      : {
          levelIdx: Math.max(0, Math.min(prog.length - 1, Number(opts.levelIdx) || 0)),
          category: opts.category || 'Regular Feat',
          locked: Boolean(opts.locked),
          openSlots: []
        };
    const levelIdx = resolved.levelIdx;
    const category = resolved.category;
    _state.featPicker = {
      levelIdx,
      category,
      locked: Boolean(resolved.locked),
      openSlots: Array.isArray(resolved.openSlots) ? resolved.openSlots : [],
      eligibleOnly: false,
      showAll: false,
      query: '',
      expandedKey: '',
      targetText: ''
    };

    const cats = [
      { val: 'Regular Feat', label: 'Feats' },
      { val: 'Class Bonus Feat', label: 'Class Bonus' },
      { val: 'Racial Trait', label: 'Racial' },
      { val: 'Flaw', label: 'Flaw' },
      { val: 'Trait', label: 'Trait' },
      { val: 'Skill Trick', label: 'Skill Trick' },
      { val: 'Warlock Invocation', label: 'Invocation' },
      { val: 'Homebrew', label: 'Homebrew' }
    ];

    root.UI.Calm.Modal.open({
      id: FEAT_PICKER_ID,
      size: 'lg',
      icon: '🎖️',
      title: `Add Feat / Ability — Level ${prog[levelIdx]?.level || levelIdx + 1}`,
      badge: category,
      toolbarHtml: `
        <div class="calm-m-toolbar-top">
          <input type="search" id="calm-feat-search" class="calm-search-input" placeholder="Search feats, prerequisites, or benefits…" value="" data-input-action="calm-feat:search" />
        </div>
        <div class="calm-m-toolbar-filters">
          ${_renderSegTrack('calm-feat:cat', cats, category, 'cat')}
          <button type="button" id="calm-feat-elig-btn" class="calm-m-btn" data-action="calm-feat:toggle-eligible">Eligible Only</button>
        </div>
      `,
      bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading…</div></div>',
      footerLeftHtml: '',
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${FEAT_PICKER_ID}">Done</button>`
    });

    _renderFeatPickerBodyAndFooter();
    return true;
  }

  // ===========================================================================
  // 9. BUILD: CLERIC DOMAIN PICKER (`md` 560px)
  // ===========================================================================
  function _renderDomainPickerBodyAndFooter() {
    const pb = _getProgBridge();
    const doc = _getDoc();
    if (!pb || !doc) return;
    const st = _state.domainPicker;
    const chosen = pb.getCharacterClericDomains ? pb.getCharacterClericDomains(doc) : [];
    const curSlotDom = chosen[st.slotIdx] || null;
    const otherSlotDom = chosen[st.slotIdx === 0 ? 1 : 0] || null;
    const domains = (root.SrdCompendium && typeof root.SrdCompendium.getAllDomains === 'function')
      ? root.SrdCompendium.getAllDomains()
      : [];
    const spellMap = pb.getDomainSpellsByDomainMap ? pb.getDomainSpellsByDomainMap() : {};
    const q = String(st.query || '').toLowerCase().trim();

    const rows = domains.filter(d => {
      if (!d || !d.name) return false;
      if (d.name !== curSlotDom && !q && !_isBookAllowed(d)) return false;
      if (!q) return true;
      const gp = String(d.grants?.grantedPower?.text || d.description || '').toLowerCase();
      return d.name.toLowerCase().includes(q) || gp.includes(q);
    }).map(d => {
      const elig = pb.checkClericDomainEligibility ? pb.checkClericDomainEligibility(d.name, doc) : { eligible: true };
      return { d, elig };
    }).sort((a, b) => {
      if (a.d.name === curSlotDom) return -1;
      if (b.d.name === curSlotDom) return 1;
      if (q) {
        const ra = _isBookRestricted(a.d) ? 1 : 0;
        const rb = _isBookRestricted(b.d) ? 1 : 0;
        if (ra !== rb) return ra - rb;
      }
      if (a.elig.eligible !== b.elig.eligible) return a.elig.eligible ? -1 : 1;
      if (a.elig.inDeityPortfolio !== b.elig.inDeityPortfolio) return a.elig.inDeityPortfolio ? -1 : 1;
      return a.d.name.localeCompare(b.d.name);
    });

    const rowsHtml = rows.map(({ d, elig }) => {
      const isCur = d.name === curSlotDom;
      const isOther = d.name === otherSlotDom;
      const canSelect = !isOther && (elig.eligible || st.dmOverride);
      const isExp = st.expandedKey === d.name;
      const gp = d.grants?.grantedPower?.text || d.grantedPower?.description || d.description || 'Granted Domain Power';
      const spells = spellMap[d.name] || d.spells || [];
      const detailHtml = isExp ? `
        <p class="calm-m-desc-text"><strong>Granted Power:</strong> ${_escHtml(_cleanDesc(gp))}</p>
        ${spells.length ? `<div class="calm-v3-chips">${spells.slice(0, 9).map(s => `<span class="calm-v3-chip">${_escHtml(s.level)}: ${_escHtml(s.name)}</span>`).join('')}</div>` : ''}
      ` : '';

      return _buildBuildModalRowHtml({
        title: d.name,
        subtitle: _cleanDesc(gp),
        metaBadges: [
          elig.inDeityPortfolio ? { label: 'Deity Portfolio', cls: 'is-accent' } : null,
          isCur ? { label: 'Selected', cls: 'is-accent' } : null,
          !elig.eligible ? { label: st.dmOverride ? 'DM Override' : 'Restricted', cls: 'is-warn' } : null,
          _restrictedBookMeta(d)
        ].filter(Boolean),
        rowAction: 'calm-domain:toggle-expand',
        rowData: { name: d.name },
        expanded: isExp,
        detailHtml,
        ctaLabel: isCur ? 'Selected' : (isOther ? 'Other Slot' : 'Select'),
        ctaAction: canSelect && !isCur ? 'calm-domain:pick' : '',
        ctaData: { name: d.name },
        ctaDisabled: !canSelect || isCur,
        ctaCls: 'calm-m-btn-row-cta'
      });
    }).join('');

    const rawDomQ = String(st.query || '').trim();
    const emptyDomHtml = rawDomQ
      ? `<div class="calm-m-empty"><p class="calm-m-empty-title">No matching domains for "${_escHtml(rawDomQ)}".</p><div class="calm-m-empty-acts"><button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-domain:crafter">✨ Craft "${_escHtml(rawDomQ)}" in Rule Crafter</button></div></div>`
      : '<div class="calm-m-empty">Loading domains…</div>';
    root.UI.Calm.Modal.update(DOMAIN_PICKER_ID, {
      badge: `Slot ${st.slotIdx + 1}/2${curSlotDom ? ` · ${curSlotDom}` : ''}`,
      bodyHtml: `<div class="calm-modal-scroll">${rowsHtml || emptyDomHtml}</div>`,
      footerLeftHtml: `
        <div style="display:flex;gap:6px;">
          ${curSlotDom ? `<button type="button" class="calm-m-btn" data-action="calm-domain:clear">Clear Slot</button>` : ''}
          <button type="button" class="calm-m-btn" data-action="calm-domain:crafter">✨ Custom Domain (Rule Crafter)</button>
        </div>
      `
    });
  }

  function openClericDomainPickerModal(levelIdx = 0, slotIdx = 0) {
    if (!isCalmActive()) return false;
    const pb = _getProgBridge();
    _state.domainPicker = {
      levelIdx: Number(levelIdx) || 0,
      slotIdx: Number(slotIdx) || 0,
      dmOverride: Boolean(pb && typeof pb.getClericDomainDmOverride === 'function' ? pb.getClericDomainDmOverride() : false),
      query: '',
      expandedKey: ''
    };
    root.UI.Calm.Modal.open({
      id: DOMAIN_PICKER_ID,
      size: 'md',
      icon: '⚜️',
      title: `Select Cleric Domain (${_state.domainPicker.slotIdx + 1}/2)`,
      badge: 'PHB RAW',
      toolbarHtml: `
        <div class="calm-m-toolbar-top">
          <input type="search" id="calm-domain-search" class="calm-search-input" placeholder="Search domains or granted powers…" value="" data-input-action="calm-domain:search" />
        </div>
        <div class="calm-m-toolbar-filters">
          <button type="button" id="calm-domain-dm-btn" class="calm-m-btn${_state.domainPicker.dmOverride ? ' is-active' : ''}" data-action="calm-domain:toggle-dm">DM Override (Unlock All)</button>
        </div>
      `,
      bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading…</div></div>',
      footerLeftHtml: '',
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${DOMAIN_PICKER_ID}">Done</button>`
    });
    if (root.SrdCompendium && typeof root.SrdCompendium.ensureTypesLoaded === 'function') {
      root.SrdCompendium.ensureTypesLoaded(['Domain', 'Spell']).then(() => {
        if (isOpen(DOMAIN_PICKER_ID)) _renderDomainPickerBodyAndFooter();
      }).catch(err => {
        if (typeof root.reportError === 'function') root.reportError('sheet_modals:domainLoad', err);
      });
    }
    _renderDomainPickerBodyAndFooter();
    return true;
  }

  // ===========================================================================
  // 10. BUILD: COMPANION / FAMILIAR / MOUNT MODAL (`md` 560px, 3 Native Calm Tabs)
  // ===========================================================================
  function _renderCompanionBodyAndFooter() {
    const pb = _getProgBridge();
    const doc = _getDoc();
    if (!pb || !doc) return;
    const st = _state.companion;
    const activeComp = pb.getActiveCompanion ? pb.getActiveCompanion(doc) : null;
    const qComp = String(st.query || '').toLowerCase().trim();
    const monstersBase = pb.getCompanionAnimals
      ? pb.getCompanionAnimals(st.kind)
      : ((root.SrdCompendium && typeof root.SrdCompendium.getAllMonsters === 'function')
        ? root.SrdCompendium.getAllMonsters()
        : ((root.SrdCompendium && typeof root.SrdCompendium.getAllLoaded === 'function')
          ? (root.SrdCompendium.getAllLoaded('Monster') || [])
          : []));
    const monsters = monstersBase.filter(m => m && (qComp || _isBookAllowed(m)));

    if (!st.animalId && activeComp && activeComp.baseMonsterId && (!activeComp.entityKind || activeComp.entityKind === st.kind)) {
      st.animalId = activeComp.baseMonsterId;
    }
    if (!st.animalId && monsters.length > 0) {
      st.animalId = String(monsters[0].id || monsters[0].name);
    }
    if (!st.draftProg || String(st.draftProg.stampMonsterId || '') !== String(st.animalId || '')) {
      st.draftProg = pb.createCompanionDraftProg
        ? pb.createCompanionDraftProg(activeComp, st.animalId)
        : { stampMonsterId: st.animalId || '', abilityIncreases: {}, feats: [], skillRanks: {}, tricks: [], customTricks: [] };
    }

    const activeRs = (root.RuleEngine && typeof root.RuleEngine.getActiveRuleset === 'function')
      ? root.RuleEngine.getActiveRuleset(doc, { allowNull: true })
      : null;
    const isEidolon = st.kind === 'eidolon' && Boolean(activeRs && typeof activeRs.resolveEidolonBuilder === 'function');
    const isPhantom = st.kind === 'phantom' && Boolean(activeRs && typeof activeRs.resolvePhantomStats === 'function');
    const eidolonFormFromMon = { 'cmp-eidolon-biped': 'biped', 'cmp-eidolon-quadruped': 'quadruped', 'cmp-eidolon-serpentine': 'serpentine' };
    if (isEidolon && !st.baseForm) {
      st.baseForm = activeComp?.baseForm || eidolonFormFromMon[st.animalId] || 'biped';
    }
    if (isEidolon && !Array.isArray(st.evolutions)) {
      st.evolutions = Array.isArray(activeComp?.evolutions) ? JSON.parse(JSON.stringify(activeComp.evolutions)) : [];
    }
    if (isPhantom) {
      if (!st.phantomPhase) st.phantomPhase = (activeComp?.entityKind === 'phantom' && activeComp?.phase) ? activeComp.phase : 'ectoplasmic';
      if (!st.phantomFocus) st.phantomFocus = (activeComp?.entityKind === 'phantom' && activeComp?.emotionalFocus) ? activeComp.emotionalFocus : 'dedication';
    }
    const previewConfig = {
      id: activeComp?.id || null,
      entityKind: st.kind,
      type: st.kind,
      baseMonsterId: st.animalId || activeComp?.baseMonsterId || (isEidolon ? `cmp-eidolon-${st.baseForm || 'biped'}` : (isPhantom ? 'cmp-phantom' : '')),
      name: st.customName || activeComp?.name || (isEidolon ? 'Eidolon' : (isPhantom ? 'Phantom' : 'Companion')),
      gear: activeComp?.gear || {},
      progression: st.draftProg,
      ...(isEidolon ? { baseForm: st.baseForm || 'biped', evolutions: st.evolutions || [], mergeForms: Boolean(st.mergeForms) } : {}),
      ...(isPhantom ? { phase: st.phantomPhase || 'ectoplasmic', emotionalFocus: st.phantomFocus || 'dedication' } : {})
    };
    const eidolonBuilder = isEidolon
      ? activeRs.resolveEidolonBuilder(doc, previewConfig, { effectiveLevel: activeComp?.effectiveLevel })
      : null;
    const stats = pb.calculateCompanionPreview
      ? pb.calculateCompanionPreview(previewConfig)
      : (activeComp && root.RuleEngine && typeof root.RuleEngine.calculateCompanionStats === 'function'
        ? root.RuleEngine.calculateCompanionStats(doc, previewConfig)
        : null);
    const prog = stats?.progression || null;
    const supportsProg = Boolean(prog && prog.supportsProgression);
    if (!supportsProg && st.tab !== 'overview' && !(isEidolon && st.tab === 'evolutions') && !(isPhantom && st.tab === 'phantom')) {
      st.tab = 'overview';
    }

    const fPend = prog ? ((prog.pendingAbility || 0) + (prog.pendingFeats || 0)) : 0;
    const sLeft = prog ? (prog.skillLeft || 0) : 0;
    const subTabsHtml = `
      <div class="calm-m-toolbar-filters" style="padding:0 0 8px;">
        <div class="calm-seg-track" style="width:100%;">
          <button type="button" class="calm-seg-btn${st.tab === 'overview' ? ' active is-active' : ''}" data-action="calm-comp:tab" data-tab="overview">📋 Overview</button>
          ${isEidolon ? `<button type="button" class="calm-seg-btn${st.tab === 'evolutions' ? ' active is-active' : ''}" data-action="calm-comp:tab" data-tab="evolutions">🧬 Evolutions <span class="calm-m-seg-cnt calm-num">${eidolonBuilder ? `${eidolonBuilder.spentPoints}/${eidolonBuilder.totalPool}` : '0'}</span></button>` : ''}
          ${isPhantom ? `<button type="button" class="calm-seg-btn${st.tab === 'phantom' ? ' active is-active' : ''}" data-action="calm-comp:tab" data-tab="phantom">👻 Phantom</button>` : ''}
          <button type="button" class="calm-seg-btn${st.tab === 'feats' ? ' active is-active' : ''}" data-action="calm-comp:tab" data-tab="feats"${supportsProg ? '' : ' disabled'}>🎖️ HD Feats${supportsProg ? ` <span class="calm-m-seg-cnt calm-num">${fPend > 0 ? fPend : '✓'}</span>` : ''}</button>
          <button type="button" class="calm-seg-btn${st.tab === 'skills' ? ' active is-active' : ''}" data-action="calm-comp:tab" data-tab="skills"${supportsProg ? '' : ' disabled'}>🎯 Skills &amp; Tricks${supportsProg ? ` <span class="calm-m-seg-cnt calm-num">${sLeft > 0 ? `${sLeft}pt` : '✓'}</span>` : ''}</button>
        </div>
      </div>
    `;

    let tabBodyHtml = '';
    if (st.tab === 'evolutions' && isEidolon && eidolonBuilder) {
      const eb = eidolonBuilder;
      const es = eb.stats;
      const curFilter = st.evoCostFilter || 'all';
      const pendingChoices = st.evoPendingChoice || {};
      const formOpts = [
        { val: 'biped', label: 'Biped' },
        { val: 'quadruped', label: 'Quadruped' },
        { val: 'serpentine', label: 'Serpentine' }
      ];
      const costFilters = [
        { val: 'all', label: 'All' },
        { val: '1', label: '1 pt' },
        { val: '2', label: '2 pt' },
        { val: '3', label: '3 pt' },
        { val: '4', label: '4 pt' }
      ];
      const pickedChipsHtml = (st.evolutions || []).map((p, idx) => {
        const pid = typeof p === 'string' ? p : String(p?.id || '');
        const pChoice = (p && typeof p === 'object' && p.choice) ? ` (${p.choice})` : '';
        const catHit = eb.catalog.find(c => c.id === pid);
        const rawEvoName = catHit ? catHit.name : pid;
        const lbl = `${rawEvoName}${pChoice}`;
        return `<button type="button" class="calm-m-btn" style="min-height:24px;padding:2px 8px;font-size:11px;" data-action="calm-comp:evo-remove-idx" data-idx="${idx}" title="Remove ${_escAttr(lbl)}">${_escHtml(lbl)} ×</button>`;
      }).join('');
      const filteredCatalog = eb.catalog.filter(item => curFilter === 'all' || String(item.cost) === String(curFilter));
      const evoRowsHtml = filteredCatalog.map(item => {
        const chosenVal = pendingChoices[item.id] || (item.choices && item.choices[0]) || '';
        const choiceHtml = (item.choices && item.choices.length > 0)
          ? `<select class="calm-m-select" style="max-width:130px;min-height:28px;font-size:11px;padding:2px 6px;" data-change-action="calm-comp:evo-choice" data-evo-id="${_escAttr(item.id)}">${item.choices.map(ch => `<option value="${_escAttr(ch)}"${String(chosenVal).toLowerCase() === String(ch).toLowerCase() ? ' selected' : ''}>${_escHtml(ch)}</option>`).join('')}</select>`
          : '';
        const disAttr = item.canAdd ? '' : ` disabled title="${_escAttr(item.disabledReason || 'Unavailable')}"`;
        const costLbl = item.nextCost !== item.cost ? `${item.nextCost}pt` : `${item.cost}pt`;
        return `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border-bottom:1px solid var(--calm-border);font-size:12px;flex-wrap:wrap;">
            <div style="min-width:0;flex:1 1 180px;display:flex;flex-direction:column;gap:2px;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <strong>${_escHtml(item.name)}</strong>
                <span class="calm-m-pill calm-num">${_escHtml(costLbl)}</span>
                ${item.count > 0 ? `<span class="calm-m-pill is-accent calm-num">×${item.count}</span>` : ''}
                ${item.minLevel > 1 ? `<span class="calm-muted calm-num" style="font-size:10px;">Lv ${item.minLevel}+</span>` : ''}
              </div>
              <span class="calm-muted" style="font-size:11px;">${_escHtml(item.summary)}</span>
            </div>
            <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
              ${choiceHtml}
              <button type="button" class="calm-m-btn" style="min-width:36px;padding:4px 10px;" data-action="calm-comp:evo-delta" data-evo-id="${_escAttr(item.id)}" data-delta="-1"${item.count > 0 ? '' : ' disabled'}>−</button>
              <button type="button" class="calm-m-btn calm-m-btn-primary" style="min-width:36px;padding:4px 10px;" data-action="calm-comp:evo-delta" data-evo-id="${_escAttr(item.id)}" data-delta="1"${disAttr}>+</button>
            </div>
          </div>
        `;
      }).join('');
      const errHtml = (!eb.valid && eb.errors.length > 0)
        ? `<div class="calm-set-card" style="border-color:rgba(244,63,94,0.6);color:#fda4af;font-size:11.5px;">${eb.errors.map(er => `<div>⚠️ ${_escHtml(er.message)}</div>`).join('')}</div>`
        : '';
      const mergeUnlocked = Boolean(eb.mergeForms && eb.mergeForms.unlocked);
      const mergeActive = Boolean(st.mergeForms && mergeUnlocked);
      tabBodyHtml = `
        <div id="calm-eidolon-builder" style="display:flex;flex-direction:column;gap:8px;max-width:100%;">
          <div class="calm-set-card" style="display:flex;flex-direction:column;gap:7px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <strong>🧬 Base Form</strong>
              <div style="display:flex;gap:4px;flex-wrap:wrap;">
                ${formOpts.map(fo => `<button type="button" class="calm-m-btn${eb.baseForm === fo.val ? ' calm-m-btn-primary' : ''}" style="min-height:28px;padding:2px 9px;font-size:11.5px;" data-action="calm-comp:evo-form" data-form="${_escAttr(fo.val)}">${_escHtml(fo.label)}</button>`).join('')}
              </div>
            </div>
            <div class="calm-m-stat-line calm-num" style="display:flex;flex-wrap:wrap;gap:6px 10px;font-size:11.5px;padding:6px 8px;border-radius:8px;background:var(--calm-inset);border:1px solid var(--calm-border);">
              <span><strong>Pool:</strong> <span id="calm-eidolon-pool">${eb.spentPoints}/${eb.totalPool}</span> pt</span>
              <span><strong>Attacks:</strong> <span id="calm-eidolon-attacks">${eb.totalAttacks}/${eb.maxAttacks}</span></span>
              <span><strong>Size:</strong> ${_escHtml(es.size)}</span>
              <span><strong>HP:</strong> ${es.hp.max}</span>
              <span><strong>AC:</strong> ${es.ac.total}</span>
              <span><strong>CMB/CMD:</strong> ${es.cmb >= 0 ? '+' : ''}${es.cmb}/${es.cmd}</span>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <button type="button" id="calm-eidolon-merge-btn" class="calm-m-btn${mergeActive ? ' calm-m-btn-primary' : ''}" style="min-height:28px;padding:2px 10px;font-size:11.5px;" data-action="calm-comp:evo-merge"${mergeUnlocked ? '' : ' disabled title="Requires Summoner Level 16"'}>${mergeActive ? '🔮 Merge Forms: Active' : (mergeUnlocked ? '🔮 Merge Forms (Off)' : '🔒 Merge Forms (Lv 16+)')}</button>
              <span class="calm-muted calm-num" style="font-size:11px;">${es.attacks.map(a => `${a.count > 1 ? a.count + ' ' : ''}${_escHtml(a.name)} (${_escHtml(a.dice)})`).join(', ')}</span>
            </div>
            ${pickedChipsHtml ? `<div style="display:flex;flex-wrap:wrap;gap:4px;">${pickedChipsHtml}</div>` : '<div class="calm-muted" style="font-size:11px;">No evolutions selected yet.</div>'}
          </div>
          ${errHtml}
          <div style="display:flex;gap:4px;flex-wrap:wrap;">
            ${costFilters.map(cf => `<button type="button" class="calm-m-btn${String(curFilter) === cf.val ? ' calm-m-btn-primary' : ''}" style="min-height:26px;padding:2px 9px;font-size:11px;" data-action="calm-comp:evo-filter" data-cost="${_escAttr(cf.val)}">${_escHtml(cf.label)}</button>`).join('')}
          </div>
          <div style="border:1px solid var(--calm-border);border-radius:8px;overflow:hidden;">${evoRowsHtml}</div>
        </div>
      `;
    } else if (st.tab === 'phantom' && isPhantom) {
      const phRes = (stats && stats.phantomStats) || activeRs.resolvePhantomStats(doc, previewConfig, activeComp?.effectiveLevel ? { effectiveLevel: activeComp.effectiveLevel } : {});
      const curPhase = (st.phantomPhase === 'incorporeal') ? 'incorporeal' : 'ectoplasmic';
      const curFocus = String(st.phantomFocus || 'dedication').toLowerCase().trim();
      const focuses = (phRes && Array.isArray(phRes.availableFocuses) && phRes.availableFocuses.length > 0)
        ? phRes.availableFocuses
        : ['anger', 'dedication', 'despair', 'fear', 'hatred', 'jealousy', 'zeal'];
      const focusOptsHtml = focuses.map(fk => {
        const label = fk.charAt(0).toUpperCase() + fk.slice(1);
        return `<option value="${_escAttr(fk)}"${curFocus === fk ? ' selected' : ''}>${_escHtml(label)}</option>`;
      }).join('');
      const slam = phRes?.slamAttack || { bonus: 0, damage: '1d6', isTouch: false, incorporeal: false };
      const drLabel = (phRes && Array.isArray(phRes.dr) && phRes.dr.length > 0)
        ? phRes.dr.map(d => `DR ${d.value}/${d.bypass}`).join(', ')
        : 'None';
      const traitsHtml = (phRes && Array.isArray(phRes.traits))
        ? phRes.traits.map(tr => `<span class="calm-m-pill" style="font-size:10.5px;">${_escHtml(tr)}</span>`).join('')
        : '';
      tabBodyHtml = `
        <div id="calm-phantom-builder" style="display:flex;flex-direction:column;gap:8px;max-width:100%;">
          <div style="display:grid;grid-template-columns:1fr auto;gap:8px;align-items:end;">
            <label class="calm-build-field">
              <span>Phantom Name</span>
              <input type="text" id="calm-comp-name" class="calm-build-input" placeholder="e.g., Wisp, Echo, Mourner…" value="${_escAttr(st.customName || '')}" data-input-action="calm-comp:name" />
            </label>
            <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-comp:save">✓ Save / Bind</button>
          </div>
          <div class="calm-set-card" style="display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <strong>👻 Manifestation Phase</strong>
              <div style="display:flex;gap:4px;flex-wrap:wrap;">
                <button type="button" class="calm-m-btn${curPhase === 'ectoplasmic' ? ' calm-m-btn-primary' : ''}" style="min-height:28px;padding:2px 10px;font-size:11.5px;" data-action="calm-comp:phantom-phase" data-phase="ectoplasmic">Ectoplasmic</button>
                <button type="button" class="calm-m-btn${curPhase === 'incorporeal' ? ' calm-m-btn-primary' : ''}" style="min-height:28px;padding:2px 10px;font-size:11.5px;" data-action="calm-comp:phantom-phase" data-phase="incorporeal">Incorporeal</button>
              </div>
            </div>
            <label class="calm-build-field" style="flex-direction:row;align-items:center;justify-content:space-between;gap:8px;">
              <span><strong>Emotional Focus</strong></span>
              <select id="calm-phantom-focus-select" class="calm-m-select" style="max-width:180px;" data-change-action="calm-comp:phantom-focus">${focusOptsHtml}</select>
            </label>
          </div>
          ${phRes ? `
          <div class="calm-set-card" style="display:flex;flex-direction:column;gap:6px;">
            <div class="calm-m-stat-line calm-num" style="display:flex;flex-wrap:wrap;gap:6px 12px;font-size:11.5px;padding:6px 8px;border-radius:8px;background:var(--calm-inset);border:1px solid var(--calm-border);">
              <span><strong>HD:</strong> ${_escHtml(phRes.hd)}</span>
              <span><strong>BAB:</strong> +${_escHtml(phRes.bab)}</span>
              <span><strong>AC:</strong> ${_escHtml(phRes.ac.total)}</span>
              <span><strong>Touch:</strong> ${_escHtml(phRes.ac.touch)}</span>
              <span><strong>Saves:</strong> F+${_escHtml(phRes.saves.fort)} / R+${_escHtml(phRes.saves.ref)} / W+${_escHtml(phRes.saves.will)}</span>
            </div>
            <div class="calm-m-stat-line calm-num" style="display:flex;flex-wrap:wrap;gap:6px 12px;font-size:11.5px;">
              <span><strong>STR:</strong> ${phRes.abilities.str === null ? '—' : _escHtml(phRes.abilities.str)}</span>
              <span><strong>DEX:</strong> ${_escHtml(phRes.abilities.dex)}</span>
              <span><strong>CON:</strong> ${_escHtml(phRes.abilities.con)}</span>
              <span><strong>INT:</strong> ${_escHtml(phRes.abilities.int)}</span>
              <span><strong>WIS:</strong> ${_escHtml(phRes.abilities.wis)}</span>
              <span><strong>CHA:</strong> ${_escHtml(phRes.abilities.cha)}</span>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px 12px;font-size:11.5px;">
              <span><strong>Slam (×2):</strong> ${_escHtml(`${slam.bonus >= 0 ? '+' : ''}${slam.bonus} (${slam.damage}${!slam.isTouch && slam.strMod ? (slam.strMod > 0 ? `+${slam.strMod}` : `${slam.strMod}`) : ''}${slam.isTouch ? ' touch' : ''})`)}</span>
              <span><strong>DR:</strong> ${_escHtml(drLabel)}</span>
            </div>
            ${traitsHtml ? `<div style="display:flex;flex-wrap:wrap;gap:4px;">${traitsHtml}</div>` : ''}
          </div>
          ` : '<div class="calm-m-empty">Requires Spiritualist 1+ to preview Phantom stats.</div>'}
        </div>
      `;
    } else if (st.tab === 'feats' && stats && prog) {
      const featCat = pb.getCompanionFeatCatalog ? pb.getCompanionFeatCatalog(prog.intUnlocked) : [];
      const abiSlotsHtml = (prog.abilityThresholds || []).map(hd => {
        const curVal = String(st.draftProg.abilityIncreases?.[hd] || st.draftProg.abilityIncreases?.[String(hd)] || '');
        return `
          <label class="calm-build-field" style="flex-direction:row;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:8px;background:var(--calm-inset);border:1px solid var(--calm-border);">
            <span class="calm-num" style="font-weight:700;">HD ${hd} (+1)</span>
            <select class="calm-m-select" data-change-action="calm-comp:abi-inc" data-hd="${hd}">
              <option value="">-- Choose --</option>
              ${['str', 'dex', 'con', 'int', 'wis', 'cha'].map(k => `<option value="${k}"${curVal === k ? ' selected' : ''}>${k.toUpperCase()} (${stats.abilities[k]})</option>`).join('')}
            </select>
          </label>
        `;
      }).join('');

      const featSlotsHtml = (prog.featThresholds || []).map(hd => {
        const curEntry = (st.draftProg.feats || []).find(f => Number(f.hd) === hd);
        const curId = curEntry ? curEntry.featId : '';
        const takenOther = new Set((st.draftProg.feats || []).filter(f => Number(f.hd) !== hd).map(f => f.featId));
        return `
          <div style="padding:8px 10px;border-radius:8px;background:var(--calm-inset);border:1px solid var(--calm-border);display:flex;flex-direction:column;gap:5px;">
            <div style="display:flex;justify-content:space-between;font-size:11px;">
              <strong class="calm-num">Total HD ${hd}</strong>
              <span class="calm-muted">${curEntry ? _escHtml(curEntry.name || curId) : 'Open Feat Slot'}</span>
            </div>
            <select class="calm-build-select" data-change-action="calm-comp:feat-pick" data-hd="${hd}">
              <option value="">-- Select SRD or V3 Custom Feat --</option>
              ${featCat.map(f => `<option value="${_escAttr(f.id)}"${curId === f.id ? ' selected' : ''}${takenOther.has(f.id) ? ' disabled' : ''}>${f.isCustomV3 ? '⚒️ ' : ''}${_escHtml(f.name)}${takenOther.has(f.id) ? ' [Taken]' : ''}</option>`).join('')}
            </select>
          </div>
        `;
      }).join('');

      tabBodyHtml = `
        <div style="display:flex;flex-direction:column;gap:10px;">
          <div class="calm-set-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;flex-wrap:wrap;">
              <strong>💪 4th-HD Ability Score Increases (MM p.290)</strong>
              <span class="calm-m-pill calm-num">${prog.abilityThresholds.length - prog.pendingAbility} / ${prog.abilityThresholds.length} Assigned</span>
            </div>
            ${abiSlotsHtml ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:6px;">${abiSlotsHtml}</div>` : '<div class="calm-muted" style="font-size:12px;">No 4th-HD ability increases unlocked yet.</div>'}
          </div>
          <div class="calm-set-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;flex-wrap:wrap;">
              <div>
                <strong>🎖️ Bonus HD Feats (Every 3rd HD)</strong>
                <span class="calm-m-pill" style="margin-left:6px;">${prog.intUnlocked ? `INT ${stats.abilities.int} · All Feats` : `INT ${stats.abilities.int} · Animal Feats`}</span>
              </div>
              <button type="button" class="calm-m-btn" data-action="calm-comp:craft-feat">⚒️ Custom Feat</button>
            </div>
            ${featSlotsHtml ? `<div style="display:flex;flex-direction:column;gap:6px;">${featSlotsHtml}</div>` : '<div class="calm-muted" style="font-size:12px;">No Bonus HD feat slots unlocked yet.</div>'}
          </div>
        </div>
      `;
    } else if (st.tab === 'skills' && stats && prog) {
      const skillsHtml = (stats.skills || []).map(sk => {
        const cost = sk.isClass ? 1 : 2;
        const canAdd = prog.skillLeft >= cost && sk.addedRanks < sk.maxRank;
        const canSub = sk.addedRanks > 0;
        return `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border-bottom:1px solid var(--calm-border);font-size:12px;">
            <div style="min-width:0;flex:1;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <strong>${_escHtml(sk.name)}</strong>
              <span class="calm-muted calm-num">(${_escHtml(sk.stat.toUpperCase())})</span>
              <span class="calm-m-pill">${sk.isClass ? 'Class 1pt' : 'Cross 2pt'}</span>
            </div>
            <div style="display:flex;align-items:center;gap:6px;" class="calm-num">
              <span class="calm-muted">+${sk.addedRanks}/${sk.maxRank}</span>
              <button type="button" class="calm-m-btn" style="min-height:26px;padding:2px 8px;" data-action="calm-comp:skill-delta" data-skill-key="${_escAttr(sk.key)}" data-delta="-1"${canSub ? '' : ' disabled'}>−</button>
              <button type="button" class="calm-m-btn" style="min-height:26px;padding:2px 8px;" data-action="calm-comp:skill-delta" data-skill-key="${_escAttr(sk.key)}" data-delta="1"${canAdd ? '' : ' disabled'}>+</button>
              <strong style="min-width:28px;text-align:right;">${sk.total >= 0 ? '+' : ''}${sk.total}</strong>
            </div>
          </div>
        `;
      }).join('');

      const srdTricks = pb.getCompanionTricksList ? pb.getCompanionTricksList() : [];
      const tricksHtml = prog.trickCap > 0 ? `
        <div class="calm-set-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;flex-wrap:wrap;">
            <strong>🦴 Animal Companion Tricks</strong>
            <span class="calm-m-pill calm-num">${prog.tricksCount} / ${prog.trickCap} Tricks</span>
          </div>
          <div style="display:flex;gap:6px;margin-bottom:8px;">
            <input type="text" id="calm-comp-custom-trick" class="calm-build-input" style="flex:1;" placeholder="Add custom trick (e.g. Flank, Pin Target)…" />
            <button type="button" class="calm-m-btn" data-action="calm-comp:add-custom-trick">+ Add</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:5px;">
            ${srdTricks.map(tr => {
              const isAct = (st.draftProg.tricks || []).includes(tr);
              const isDis = !isAct && prog.tricksCount >= prog.trickCap;
              return `<button type="button" class="calm-m-btn${isAct ? ' calm-m-btn-primary' : ''}" style="min-height:26px;padding:2px 8px;font-size:11px;" data-action="calm-comp:toggle-trick" data-trick="${_escAttr(tr)}"${isDis ? ' disabled' : ''}>${isAct ? '✓ ' : '+ '}${_escHtml(tr)}</button>`;
            }).join('')}
            ${(st.draftProg.customTricks || []).map((tr, idx) => `<button type="button" class="calm-m-btn calm-m-btn-row-cta" style="min-height:26px;padding:2px 8px;font-size:11px;" data-action="calm-comp:remove-custom-trick" data-idx="${idx}">✨ ${_escHtml(tr)} ×</button>`).join('')}
          </div>
        </div>
      ` : '';

      tabBodyHtml = `
        <div style="display:flex;flex-direction:column;gap:10px;">
          <div class="calm-set-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;flex-wrap:wrap;">
              <strong>🎯 Bonus HD Skill Ranks (Max Class: ${prog.maxClassRank})</strong>
              <span class="calm-m-pill is-accent calm-num">${prog.skillLeft} / ${prog.skillPool} pts left</span>
            </div>
            <div style="border:1px solid var(--calm-border);border-radius:8px;overflow:hidden;">${skillsHtml || '<div class="calm-muted" style="padding:10px;">No companion skills available.</div>'}</div>
          </div>
          ${tricksHtml}
        </div>
      `;
    } else {
      const q = String(st.query || '').toLowerCase().trim();
      const filtered = monsters.filter(m => {
        if (!m || !m.name) return false;
        if (q && !m.name.toLowerCase().includes(q) && !String(m.size || '').toLowerCase().includes(q)) return false;
        return true;
      }).sort((a, bItem) => {
        if (q) {
          const ra = _isBookRestricted(a) ? 1 : 0;
          const rb = _isBookRestricted(bItem) ? 1 : 0;
          if (ra !== rb) return ra - rb;
        }
        return String(a.name || '').localeCompare(String(bItem.name || ''));
      }).slice(0, 60);

      const nameRowHtml = `
        <div style="display:grid;grid-template-columns:1fr auto;gap:8px;align-items:end;margin:4px 0 8px;">
          <label class="calm-build-field">
            <span>Companion Custom Name</span>
            <input type="text" id="calm-comp-name" class="calm-build-input" placeholder="e.g., Ghost, Fang, Shadow…" value="${_escAttr(st.customName || '')}" data-input-action="calm-comp:name" />
          </label>
          <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-comp:save">✓ Save / Bind</button>
        </div>
      `;

      const activeBanner = stats ? `
        <div class="calm-m-stat-line" style="margin:2px 0 8px;padding:8px 10px;border-radius:8px;background:var(--calm-inset);border:1px solid var(--calm-border);">
          <span><strong>Preview:</strong> ${_escHtml(stats.customName)} (${_escHtml(stats.baseName)})</span>
          <span><strong>HD:</strong> ${_escHtml(stats.totalHd)}</span>
          <span><strong>HP:</strong> ${_escHtml(stats.hp?.max ?? 0)}</span>
          <span><strong>AC:</strong> ${_escHtml(stats.ac?.total ?? 10)}</span>
          <span><strong>BAB:</strong> +${_escHtml(stats.bab ?? 0)}</span>
        </div>
      ` : '';

      const rowsHtml = filtered.map(m => {
        const mid = String(m.id || m.name);
        const isBound = Boolean(activeComp && activeComp.baseMonsterId === mid && (!activeComp.entityKind || activeComp.entityKind === st.kind));
        const isSelected = st.animalId === mid;
        const isExp = st.expandedKey === mid;
        return _buildBuildModalRowHtml({
          title: m.name,
          subtitle: `${m.size || 'Medium'} ${m.creatureType || 'Animal'} · HD ${m.hitDice || m.hd || '?'} · Speed ${m.speed?.land || m.speed || 30} ft`,
          metaBadges: [
            isBound ? { label: 'Bound', cls: 'is-done' } : null,
            isSelected && !isBound ? { label: 'Selected', cls: 'is-accent' } : null,
            _restrictedBookMeta(m)
          ].filter(Boolean),
          rowAction: 'calm-comp:toggle-expand',
          rowData: { id: mid },
          expanded: isExp,
          detailHtml: isExp ? root.UI.Calm.Modal.buildEntryDetailHtml(m, 'monster') : '',
          ctaLabel: isBound ? 'Active' : 'Bind',
          ctaAction: isBound ? '' : 'calm-comp:bind',
          ctaData: { id: mid, name: m.name },
          ctaDisabled: isBound,
          ctaCls: 'calm-m-btn-row-cta'
        });
      }).join('');

      const rawCompQ = String(st.query || '').trim();
      const emptyCompHtml = rawCompQ
        ? `<div class="calm-m-empty"><p class="calm-m-empty-title">No matching creatures for "${_escHtml(rawCompQ)}".</p><div class="calm-m-empty-acts"><button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-comp:crafter">✨ Craft "${_escHtml(rawCompQ)}" in Rule Crafter</button></div></div>`
        : '<div class="calm-m-empty">Loading creatures…</div>';
      tabBodyHtml = `${nameRowHtml}${activeBanner}${rowsHtml || emptyCompHtml}`;
    }

    root.UI.Calm.Modal.update(COMPANION_ID, {
      badge: stats ? `${stats.totalHd} HD` : 'Unbound',
      bodyHtml: `<div class="calm-modal-scroll">${subTabsHtml}${tabBodyHtml}</div>`,
      footerLeftHtml: `
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${activeComp ? `<button type="button" class="calm-m-btn calm-m-btn-danger" data-action="calm-comp:dismiss">Dismiss</button>` : ''}
          <button type="button" class="calm-m-btn" data-action="calm-comp:crafter">✨ Custom Creature (Rule Crafter)</button>
        </div>
      `,
      footerRightHtml: `
        <div style="display:flex;gap:6px;">
          ${activeComp || st.animalId || isPhantom ? `<button type="button" class="calm-m-btn" data-action="calm-comp:save">💾 Save Changes</button>` : ''}
          <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${COMPANION_ID}">Done</button>
        </div>
      `
    });
  }

  function openCompanionModal(initialTab = 'overview', initialKind = null) {
    if (!isCalmActive()) return false;
    const pb = _getProgBridge();
    const doc = _getDoc();
    const activeComp = pb && pb.getActiveCompanion ? pb.getActiveCompanion(doc) : null;
    const kind = initialKind || activeComp?.entityKind || activeComp?.type || 'animal_companion';
    const baseMonsterId = (activeComp && (!activeComp.entityKind || activeComp.entityKind === kind)) ? (activeComp.baseMonsterId || '') : '';
    const activeRsOpen = (root.RuleEngine && typeof root.RuleEngine.getActiveRuleset === 'function')
      ? root.RuleEngine.getActiveRuleset(doc, { allowNull: true })
      : null;
    const isPf1Open = Boolean(activeRsOpen && activeRsOpen.id === 'pf1');
    const eidolonFormMap = { 'cmp-eidolon-biped': 'biped', 'cmp-eidolon-quadruped': 'quadruped', 'cmp-eidolon-serpentine': 'serpentine' };
    _state.companion = {
      tab: ['overview', 'feats', 'skills', 'evolutions', 'phantom'].includes(initialTab) ? initialTab : 'overview',
      kind,
      animalId: baseMonsterId,
      customName: activeComp?.name || '',
      query: '',
      expandedKey: '',
      draftProg: pb && pb.createCompanionDraftProg ? pb.createCompanionDraftProg(activeComp, baseMonsterId) : null,
      baseForm: activeComp?.baseForm || eidolonFormMap[baseMonsterId] || 'biped',
      evolutions: Array.isArray(activeComp?.evolutions) ? JSON.parse(JSON.stringify(activeComp.evolutions)) : [],
      mergeForms: Boolean(activeComp?.mergeForms),
      evoCostFilter: 'all',
      evoPendingChoice: {},
      phantomPhase: (activeComp?.entityKind === 'phantom' && activeComp?.phase) ? activeComp.phase : 'ectoplasmic',
      phantomFocus: (activeComp?.entityKind === 'phantom' && activeComp?.emotionalFocus) ? activeComp.emotionalFocus : 'dedication'
    };

    const kinds = isPf1Open
      ? [
          { val: 'animal_companion', label: '🐺 Animal' },
          { val: 'familiar', label: '🦉 Familiar' },
          { val: 'special_mount', label: '🐎 Mount' },
          { val: 'eidolon', label: '✨ Eidolon' },
          { val: 'phantom', label: '👻 Phantom' }
        ]
      : [
          { val: 'animal_companion', label: '🐺 Animal' },
          { val: 'familiar', label: '🦉 Familiar' },
          { val: 'special_mount', label: '🐎 Mount' },
          { val: 'fiendish_servant', label: '🦇 Servant' }
        ];

    root.UI.Calm.Modal.open({
      id: COMPANION_ID,
      size: 'md',
      icon: '🐾',
      title: 'Companion / Familiar / Mount',
      badge: 'RAW',
      toolbarHtml: `
        <div class="calm-m-toolbar-top">
          <input type="search" id="calm-comp-search" class="calm-search-input" placeholder="Search Wolf, Hawk, Owl, Heavy Warhorse…" value="" data-input-action="calm-comp:search" />
        </div>
        <div class="calm-m-toolbar-filters">
          ${_renderSegTrack('calm-comp:kind', kinds, kind, 'kind')}
        </div>
      `,
      bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading…</div></div>',
      footerLeftHtml: '',
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${COMPANION_ID}">Done</button>`
    });

    if (root.SrdCompendium && typeof root.SrdCompendium.ensureTypesLoaded === 'function') {
      root.SrdCompendium.ensureTypesLoaded(['Monster', 'Feat']).then(() => {
        if (isOpen(COMPANION_ID)) _renderCompanionBodyAndFooter();
      }).catch(err => {
        if (typeof root.reportError === 'function') root.reportError('sheet_modals:compLoad', err);
      });
    }
    _renderCompanionBodyAndFooter();
    return true;
  }

  // ===========================================================================
  // 11. BUILD: CUSTOM SKILL (`sm` 460px) & SKILL CONSOLIDATION (`md` 560px)
  // ===========================================================================
  function openCustomSkillModal() {
    if (!isCalmActive()) return false;
    _state.customSkill = { name: '', stat: 'int', ranks: 0, isClass: true, untrained: false, acp: false };
    const bodyHtml = `
      <div class="calm-modal-scroll">
        <div class="calm-build-rules-form" style="padding:10px 0;">
          <label class="calm-build-field">
            <span>Preset Specialty</span>
            <select class="calm-build-select" data-change-action="calm-csk:preset">
              <option value="">Custom…</option>
              <option value="Knowledge (Arcana)|int|false|false">Knowledge (Arcana)</option>
              <option value="Knowledge (Dungeoneering)|int|false|false">Knowledge (Dungeoneering)</option>
              <option value="Knowledge (Planes)|int|false|false">Knowledge (The Planes)</option>
              <option value="Craft (Alchemy)|int|false|false">Craft (Alchemy)</option>
              <option value="Profession (Sailor)|wis|false|false">Profession (Sailor)</option>
              <option value="Perform (Oratory)|cha|true|false">Perform (Oratory)</option>
            </select>
          </label>
          <label class="calm-build-field">
            <span>Skill Name</span>
            <input type="text" id="calm-csk-name" class="calm-build-input" placeholder="e.g. Knowledge (Psionics)" value="" data-input-action="calm-csk:name" />
          </label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <label class="calm-build-field">
              <span>Key Ability</span>
              <select id="calm-csk-stat" class="calm-build-select" data-change-action="calm-csk:stat">
                ${['str', 'dex', 'con', 'int', 'wis', 'cha'].map(k => `<option value="${k}"${k === 'int' ? ' selected' : ''}>${k.toUpperCase()}</option>`).join('')}
              </select>
            </label>
            <label class="calm-build-field">
              <span>Initial Ranks</span>
              <input type="number" id="calm-csk-ranks" min="0" class="calm-build-input" value="0" data-input-action="calm-csk:ranks" />
            </label>
          </div>
          <label class="calm-build-check"><input type="checkbox" id="calm-csk-class" checked data-change-action="calm-csk:class" /><span>Class Skill (1 pt per rank)</span></label>
          <label class="calm-build-check"><input type="checkbox" id="calm-csk-untrained" data-change-action="calm-csk:untrained" /><span>Usable Untrained (0 ranks allowed)</span></label>
          <label class="calm-build-check"><input type="checkbox" id="calm-csk-acp" data-change-action="calm-csk:acp" /><span>Apply Armor Check Penalty (ACP)</span></label>
        </div>
      </div>
    `;

    root.UI.Calm.Modal.open({
      id: CUSTOM_SKILL_ID,
      size: 'sm',
      icon: '🎯',
      title: 'Add Custom Skill',
      badge: 'Skill',
      toolbarHtml: '',
      bodyHtml,
      footerLeftHtml: `<button type="button" class="calm-m-btn" data-action="calm-modal:close" data-modal-id="${CUSTOM_SKILL_ID}">Cancel</button>`,
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-csk:save">Add Skill</button>`
    });
    return true;
  }

  function _recalcScmGroup(group, coreSkills) {
    if (!group) return;
    const list = Array.isArray(coreSkills) ? coreSkills : [];
    const comps = Array.isArray(group.components) ? group.components : [];
    group.acp = comps.some(k => {
      const c = list.find(s => s.key === k);
      return c ? Boolean(c.acp) : false;
    });
    group.compLabels = comps.map(k => {
      const c = list.find(s => s.key === k);
      return c ? c.name : k;
    }).join(' + ');
  }

  function _previewRawDedupImpact(doc, groups) {
    const out = { groupsCount: 0, copiesCount: 0, ptsSaved: 0 };
    if (!doc || !Array.isArray(doc.skills) || !Array.isArray(groups)) return out;
    const ableLearner = Boolean(
      root.RuleEngine &&
      typeof root.RuleEngine.getSkillRuleSwitches === 'function' &&
      root.RuleEngine.getSkillRuleSwitches(doc).ableLearner
    );
    groups.forEach(grp => {
      const compKeys = Array.isArray(grp?.components) ? grp.components : [];
      if (compKeys.length < 2) return;
      const comps = compKeys
        .map(k => doc.skills.find(s => s && s.key === k))
        .filter(Boolean);
      if (comps.length < 2) return;
      const maxR = Math.max(0, ...comps.map(s => Number(s.ranks) || 0));
      if (maxR <= 0) return;
      const atMax = comps.filter(s => (Number(s.ranks) || 0) === maxR);
      if (atMax.length < 2) return;
      const primary = atMax.find(s => Boolean(s.isClass)) || atMax[0];
      let grpPts = 0;
      atMax.forEach(s => {
        if (s === primary) return;
        out.copiesCount++;
        if (ableLearner || !s.isClass) {
          grpPts += ableLearner ? maxR : (maxR * 2);
        } else {
          const cc = Math.min(maxR, Math.max(0, Number(s.crossClassRanks) || 0));
          grpPts += (maxR - cc) + (cc * 2);
        }
      });
      if (grpPts > 0) {
        out.groupsCount++;
        out.ptsSaved += grpPts;
      }
    });
    return out;
  }

  function _buildSkillConsolidationParts() {
    const pb = _getProgBridge();
    const doc = _getDoc();
    const st = _state.skillConsol;
    const groups = Array.isArray(st.groups) ? st.groups : [];
    const coreSkills = pb && typeof pb.getCoreSkills === 'function' ? pb.getCoreSkills() : [];
    const statOptions = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
    const dedupImpact = !st.merged ? _previewRawDedupImpact(doc, groups) : { groupsCount: 0, copiesCount: 0, ptsSaved: 0 };

    const modeTrack = _renderSegTrack('calm-scm:mode', [
      { val: '1', label: `🔗 Consolidated (${groups.length})` },
      { val: '0', label: '📖 Standard 46 RAW' }
    ], st.merged ? '1' : '0', 'merged');

    const toolbarHtml = `
      <div class="calm-m-toolbar-filters">
        ${modeTrack}
        <div class="calm-scm-toolbar-acts">
          <button type="button" class="calm-m-btn" data-action="calm-scm:reset" title="Restore the 7 default consolidated skill groups">↺ Reset Defaults</button>
          <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-scm:add-group">+ Add Group</button>
        </div>
      </div>
    `;

    const groupsHtml = groups.length === 0
      ? `<div class="calm-empty-note">No skill groups defined. Click <strong>+ Add Group</strong> or <strong>↺ Reset Defaults</strong> to configure groups.</div>`
      : groups.map((group, gIdx) => {
          const compKeys = new Set(group.components || []);
          const chipsHtml = (group.components || []).map(cKey => {
            const core = coreSkills.find(s => s.key === cKey);
            const name = core ? core.name : cKey;
            return `<span class="calm-scm-chip"><span>${_escHtml(name)}</span><button type="button" class="calm-scm-chip-x" data-action="calm-scm:remove-skill" data-group-idx="${_escAttr(gIdx)}" data-skill-key="${_escAttr(cKey)}" title="Remove ${_escAttr(name)}">&times;</button></span>`;
          }).join('');

          const availableSkills = coreSkills.filter(s => !compKeys.has(s.key));
          const addOptionsHtml = availableSkills.map(s => {
            const otherIdx = groups.findIndex((og, ogIdx) => ogIdx !== gIdx && (og.components || []).includes(s.key));
            const otherGrpName = otherIdx !== -1 ? (groups[otherIdx].name || 'Other') : '';
            const hint = otherIdx !== -1 ? ` (in ${otherGrpName})` : '';
            return `<option value="${_escAttr(s.key)}">${_escHtml(s.name + hint)}</option>`;
          }).join('');

          const statOptsHtml = statOptions.map(stKey => (
            `<option value="${_escAttr(stKey)}"${String(group.stat || 'int').toLowerCase() === stKey ? ' selected' : ''}>${_escHtml(stKey.toUpperCase())}</option>`
          )).join('');

          return `
            <div class="calm-set-card calm-scm-card">
              <div class="calm-scm-card-top">
                <span class="calm-scm-ico" aria-hidden="true">${_escHtml(group.icon || '🔗')}</span>
                <input type="text" class="calm-scm-name-input" value="${_escAttr(group.name || '')}" placeholder="Group Name..." data-input-action="calm-scm:group-name" data-group-idx="${_escAttr(gIdx)}" aria-label="Skill group name" />
                <select class="calm-m-select calm-scm-stat-sel" data-change-action="calm-scm:group-stat" data-group-idx="${_escAttr(gIdx)}" aria-label="Key ability">
                  ${statOptsHtml}
                </select>
                <button type="button" class="calm-m-btn calm-m-btn-danger calm-scm-del-btn" data-action="calm-scm:delete-group" data-group-idx="${_escAttr(gIdx)}" title="Delete Group" aria-label="Delete group">🗑️</button>
              </div>
              <div class="calm-scm-chips">
                ${chipsHtml || '<span class="calm-muted">No skills in this group. Add skills below.</span>'}
              </div>
              <div class="calm-scm-card-foot">
                <span class="calm-scm-acp${group.acp ? ' is-yes' : ''}">ACP: <strong>${group.acp ? 'Yes (-ACP)' : 'No'}</strong></span>
                <select class="calm-m-select calm-scm-add-sel" data-change-action="calm-scm:add-skill" data-group-idx="${_escAttr(gIdx)}" aria-label="Add skill to group">
                  <option value="">+ Add Skill…</option>
                  ${addOptionsHtml}
                </select>
              </div>
            </div>
          `;
        }).join('');

    const dedupCheckHtml = dedupImpact.copiesCount > 0
      ? `<label class="calm-rules-check">
           <input type="checkbox"${st.dedupRawRanks ? ' checked' : ''} data-change-action="calm-scm:dedup-raw" />
           <span>🧹 Clear mirrored group copies when switching to 46 RAW (keeps 1 primary skill per group; removes ${_escHtml(dedupImpact.ptsSaved)} duplicate pts across ${_escHtml(dedupImpact.groupsCount)} group${dedupImpact.groupsCount === 1 ? '' : 's'})</span>
         </label>`
      : '';

    const modeNoteHtml = st.merged
      ? ''
      : `<div class="calm-scm-mode-note">
           <span>Standard 46 RAW is active — custom group edits below are preserved for when Consolidated mode is enabled.</span>
           ${dedupCheckHtml}
         </div>`;

    const bodyHtml = `
      <div class="calm-modal-scroll calm-scm-scroll">
        <div class="calm-set-card calm-scm-info">
          <strong>Consolidated vs Standard 46 RAW</strong>
          <span>Merge similar D&amp;D 3.5e skills (Unearthed Arcana / Pathfinder 1e style) into ${groups.length} streamlined groups while preserving underlying ranks.</span>
          <span>✓ <strong>Rank Preservation:</strong> Group ranks sync to underlying skills so no ranks are lost when switching modes (in 46 RAW, each skill's ranks are counted individually). &nbsp;✓ <strong>Class Inheritance:</strong> If any member skill is a class skill, the group is a class skill.</span>
        </div>
        ${modeNoteHtml}
        <div class="calm-scm-list${st.merged ? '' : ' is-muted'}">
          ${groupsHtml}
        </div>
        <div class="calm-set-card calm-scm-db-card">
          <label class="calm-rules-check">
            <input type="checkbox"${st.saveMasterDb ? ' checked' : ''} data-change-action="calm-scm:save-db" />
            <span>📚 Also save / update this house rule in Master DB Compendium</span>
          </label>
        </div>
      </div>
    `;

    return {
      badge: st.merged ? `Consolidated (${groups.length})` : '46 RAW',
      toolbarHtml,
      bodyHtml,
      footerLeftHtml: `<button type="button" class="calm-m-btn" data-action="calm-modal:close" data-modal-id="${SKILL_CONSOL_ID}">Cancel</button>`,
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-scm:save">Apply &amp; Save</button>`
    };
  }

  function _renderSkillConsolidationModal(scrollToBottom = false) {
    const parts = _buildSkillConsolidationParts();
    root.UI.Calm.Modal.update(SKILL_CONSOL_ID, parts);
    if (scrollToBottom && typeof document !== 'undefined') {
      const list = document.querySelector(`#${SKILL_CONSOL_ID} .calm-scm-scroll`);
      if (list) list.scrollTop = list.scrollHeight;
    }
  }

  function openSkillConsolidationModal() {
    if (!isCalmActive()) return false;
    const pb = _getProgBridge();
    const doc = _getDoc();
    if (!pb || !doc) return false;
    const isMerged = doc?.settings?.mergeSkills !== false;
    const groups = pb.getConsolidatedSkillGroups ? pb.getConsolidatedSkillGroups() : [];
    _state.skillConsol.merged = isMerged;
    _state.skillConsol.groups = JSON.parse(JSON.stringify(groups || []));
    _state.skillConsol.saveMasterDb = false;
    _state.skillConsol.dedupRawRanks = false;

    const parts = _buildSkillConsolidationParts();
    root.UI.Calm.Modal.open({
      id: SKILL_CONSOL_ID,
      size: 'lg',
      icon: '🔗',
      title: 'Skill Consolidation & Groups',
      badge: parts.badge,
      toolbarHtml: parts.toolbarHtml,
      bodyHtml: parts.bodyHtml,
      footerLeftHtml: parts.footerLeftHtml,
      footerRightHtml: parts.footerRightHtml
    });
    return true;
  }

  function _buildSkillBreakdownParts() {
    const pb = _getProgBridge();
    const doc = _getDoc();
    if (!pb || !doc) return null;
    const isMerged = doc?.settings?.mergeSkills !== false;
    const groups = pb.getConsolidatedSkillGroups ? pb.getConsolidatedSkillGroups() : [];
    const totalPts = pb.calculateTotalSkillPoints ? pb.calculateTotalSkillPoints(doc) : 0;
    const spentPts = pb.calculateSpentSkillPoints ? pb.calculateSpentSkillPoints(doc, isMerged) : 0;
    const remainingPts = totalPts - spentPts;

    const sw = (root.RuleEngine && typeof root.RuleEngine.getSkillRuleSwitches === 'function')
      ? root.RuleEngine.getSkillRuleSwitches(doc)
      : { ableLearner: false, openMindedBonus: 0 };
    const ableLearner = Boolean(sw.ableLearner);
    const strictMcCost = Boolean(doc?.settings?.strictMulticlassSkillCost);
    const recalcPreview = (root.RuleEngine && typeof root.RuleEngine.computeLevelRowSkillPoints === 'function')
      ? root.RuleEngine.computeLevelRowSkillPoints(doc)
      : null;
    const dedupImpact = !isMerged ? _previewRawDedupImpact(doc, groups) : { groupsCount: 0, copiesCount: 0, ptsSaved: 0 };

    const rows = [];
    let staleClassCrossPts = 0;
    const calcCost = (ranks, isClass, ccRaw) => {
      if (ableLearner) return { cc: 0, cost: ranks };
      if (!isClass) return { cc: 0, cost: ranks * 2 };
      if (!strictMcCost) return { cc: 0, cost: ranks };
      const cc = Math.min(ranks, Math.max(0, Number(ccRaw) || 0));
      if (cc > 0) staleClassCrossPts += cc;
      return { cc, cost: (ranks - cc) + (cc * 2) };
    };

    if (isMerged && Array.isArray(groups) && groups.length > 0) {
      const handled = new Set();
      groups.forEach(cg => {
        const comps = (doc.skills || []).filter(s => (cg.components || []).includes(s.key));
        (cg.components || []).forEach(k => handled.add(k));
        const ranks = Math.max(0, ...comps.map(s => Number(s.ranks) || 0));
        if (ranks <= 0) return;
        const isClass = comps.some(s => s.isClass);
        const ccRaw = isClass ? Math.max(0, ...comps.map(s => Number(s.crossClassRanks) || 0)) : 0;
        const { cc, cost } = calcCost(ranks, isClass, ccRaw);
        rows.push({
          name: cg.name || cg.key,
          subtitle: cg.compLabels || (cg.components || []).join(' + '),
          ranks,
          isClass,
          ccRanks: cc,
          cost
        });
      });
      (doc.skills || []).forEach(sk => {
        if (!sk || handled.has(sk.key)) return;
        const ranks = Number(sk.ranks) || 0;
        if (ranks <= 0) return;
        const isClass = Boolean(sk.isClass);
        const { cc, cost } = calcCost(ranks, isClass, sk.crossClassRanks);
        rows.push({ name: sk.name || sk.key, subtitle: '', ranks, isClass, ccRanks: cc, cost });
      });
    } else {
      (doc.skills || []).forEach(sk => {
        if (!sk) return;
        const ranks = Number(sk.ranks) || 0;
        if (ranks <= 0) return;
        const isClass = Boolean(sk.isClass);
        const { cc, cost } = calcCost(ranks, isClass, sk.crossClassRanks);
        rows.push({ name: sk.name || sk.key, subtitle: '', ranks, isClass, ccRanks: cc, cost });
      });
    }

    rows.sort((a, b) => (b.cost - a.cost) || String(a.name).localeCompare(String(b.name)));

    const trickCount = (root.RuleEngine && typeof root.RuleEngine.countSkillTricks === 'function')
      ? root.RuleEngine.countSkillTricks(doc)
      : 0;
    if (trickCount > 0) {
      rows.push({
        name: `Skill Tricks (${trickCount})`,
        subtitle: 'Complete Scoundrel · 2 pts each',
        ranks: trickCount,
        isClass: false,
        ccRanks: 0,
        cost: trickCount * 2,
        isTrick: true
      });
    }

    const fixBtns = [];
    if (strictMcCost && !ableLearner && staleClassCrossPts > 0) {
      fixBtns.push(`<button type="button" class="calm-m-btn" data-action="calm-skb:clear-cc">🧹 Reset Multiclass ×2 on ★ Class (-${_escHtml(staleClassCrossPts)} pts)</button>`);
    }
    if (!isMerged && dedupImpact.copiesCount > 0) {
      fixBtns.push(`<button type="button" class="calm-m-btn" data-action="calm-skb:dedup-raw">🧹 Clear Mirrored 46 RAW Copies (-${_escHtml(dedupImpact.ptsSaved)} pts)</button>`);
    }
    if (recalcPreview && Array.isArray(doc.levelProgression) && doc.levelProgression.length > 0 && recalcPreview.totalActive !== totalPts) {
      fixBtns.push(`<button type="button" class="calm-m-btn" data-action="calm-skb:recalc-budget">🔄 Recalc Budget (${_escHtml(totalPts)} → ${_escHtml(recalcPreview.totalActive)} pts)</button>`);
    }

    const deltaCls = remainingPts < 0 ? 'is-over' : (remainingPts > 0 ? 'is-avail' : 'is-done');
    const deltaLbl = remainingPts < 0 ? `Over +${Math.abs(remainingPts)}` : `Left ${remainingPts}`;

    const listHtml = rows.length === 0
      ? `<div class="calm-empty-note">No skill ranks or skill tricks spent yet.</div>`
      : rows.map(r => {
          const tag = r.isTrick
            ? '<span class="calm-skb-tag is-cc">Skill Tricks ×2</span>'
            : (r.isClass
                ? (r.ccRanks > 0 && !ableLearner
                    ? `<span class="calm-skb-tag is-warn">★ Class · ⚠️ ${r.ccRanks}×2</span>`
                    : '<span class="calm-skb-tag is-cls">★ Class</span>')
                : (ableLearner
                    ? '<span class="calm-skb-tag is-cls">☆ Able Learner (1 pt)</span>'
                    : '<span class="calm-skb-tag is-cc">☆ Cross-Class ×2</span>'));
          return `
            <div class="calm-skb-row">
              <div class="calm-skb-row-l">
                <strong>${_escHtml(r.name)}</strong>
                ${r.subtitle ? `<span class="calm-muted">${_escHtml(r.subtitle)}</span>` : ''}
              </div>
              <div class="calm-skb-row-r calm-num">
                ${tag}
                <span class="calm-skb-rk">${_escHtml(r.ranks)} rk</span>
                <span class="calm-skb-cost">${_escHtml(r.cost)} pts</span>
              </div>
            </div>
          `;
        }).join('');

    const bodyHtml = `
      <div class="calm-modal-scroll calm-skb-scroll">
        <div class="calm-skb-summary">
          <div class="calm-skb-stat"><small>Spent</small><strong class="calm-num">${_escHtml(spentPts)}</strong></div>
          <div class="calm-skb-stat"><small>Budget</small><strong class="calm-num">${_escHtml(totalPts)}</strong></div>
          <div class="calm-skb-stat ${deltaCls}"><small>Status</small><strong class="calm-num">${_escHtml(deltaLbl)}</strong></div>
          <div class="calm-skb-stat"><small>Mode</small><strong>${isMerged ? `Consolidated (${groups.length})` : '46 RAW'}${ableLearner ? ' · Able Learner' : ''}</strong></div>
        </div>
        ${fixBtns.length > 0 ? `<div class="calm-set-card calm-skb-fixes"><strong>Quick Fixes Detected</strong><div class="calm-skb-fix-btns">${fixBtns.join('')}</div></div>` : ''}
        <div class="calm-skb-list">${listHtml}</div>
      </div>
    `;

    return {
      badge: `${spentPts} / ${totalPts} pts`,
      bodyHtml,
      footerLeftHtml: `<button type="button" class="calm-m-btn" data-action="calm-skb:open-scm">🔗 Consolidation Mode</button>`,
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${SKILL_BREAKDOWN_ID}">Done</button>`
    };
  }

  function openSkillBreakdownModal() {
    if (!isCalmActive()) return false;
    const parts = _buildSkillBreakdownParts();
    if (!parts) return false;
    root.UI.Calm.Modal.open({
      id: SKILL_BREAKDOWN_ID,
      size: 'md',
      icon: '📊',
      title: 'Skill Points Breakdown',
      badge: parts.badge,
      bodyHtml: parts.bodyHtml,
      footerLeftHtml: parts.footerLeftHtml,
      footerRightHtml: parts.footerRightHtml
    });
    return true;
  }

  // ===========================================================================
  // 12. BUILD: RACE & TEMPLATES PICKER (`lg` 760x680)
  // ===========================================================================
  function _renderRaceTemplateBodyAndFooter(opts = {}) {
    const hb = _bridges.hud || null;
    const doc = _getDoc();
    if (!hb || !doc) return;
    const st = _state.raceTpl;
    const q = String(st.query || '').toLowerCase().trim();
    const curRace = String(doc.race || 'Human').trim();
    const activeTpls = Array.isArray(doc.templates) ? doc.templates : [];
    const activeTplSet = new Set();
    activeTpls.forEach(t => {
      if (!t) return;
      if (typeof t === 'object') {
        if (t.id) activeTplSet.add(String(t.id).toLowerCase().trim());
        if (t.name) activeTplSet.add(String(t.name).toLowerCase().trim());
      } else {
        activeTplSet.add(String(t).toLowerCase().trim());
      }
    });

    const engineTplEntries = (root.RuleEngine && typeof root.RuleEngine.getCharacterActiveTemplateEntries === 'function')
      ? root.RuleEngine.getCharacterActiveTemplateEntries(doc)
      : [];
    const resolvedTplNames = engineTplEntries.length >= activeTpls.length
      ? engineTplEntries.map(t => t && t.name).filter(Boolean)
      : activeTpls.map(t => {
          const raw = typeof t === 'object' ? (t.id || t.name || '') : String(t);
          const entry = hb.resolveTemplate ? hb.resolveTemplate(raw) : null;
          return (entry && entry.name) || (typeof t === 'object' && t.name) || raw;
        }).filter(Boolean);

    const curRaceEntry = (hb.resolveRace ? hb.resolveRace(curRace) : null) || null;
    const hasFloatingRaceChoice = Boolean(
      st.tab === 'races'
      && curRaceEntry
      && Array.isArray(curRaceEntry.choices)
      && curRaceEntry.choices.some(c => c && c.key === 'ability')
    );
    const floatingChoiceRowHtml = hasFloatingRaceChoice ? (() => {
      const curAb = String(doc.racialAbilityChoice || '').toLowerCase().trim();
      const btns = ['str', 'dex', 'con', 'int', 'wis', 'cha'].map(ab => {
        const isAct = curAb === ab;
        return `<button type="button" class="calm-seg-btn${isAct ? ' is-active' : ''}" data-action="calm-rt:set-race-ability" data-ability="${_escAttr(ab)}" aria-pressed="${isAct ? 'true' : 'false'}" style="min-width:0;padding:0 8px;font-size:10px;font-weight:700;">${_escHtml(ab.toUpperCase())}</button>`;
      }).join('');
      return `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px;"><span><strong>Racial +2 Ability:</strong></span><div class="calm-seg-track" role="group" aria-label="Racial +2 Ability Score" style="display:flex;flex-wrap:wrap;gap:2px;">${btns}</div></div>`;
    })() : '';
    const tplCountLabel = resolvedTplNames.length ? `Templates: ${resolvedTplNames.join(', ')}` : 'No Templates';
    const banner = `
      <div class="calm-m-subbanner">
        <span><strong>Race:</strong> ${_escHtml(curRace)} · ${_escHtml(tplCountLabel)}</span>
        ${floatingChoiceRowHtml}
      </div>
    `;

    let rowsHtml = '';
    if (st.tab === 'races') {
      const list = (hb.getAllRaces ? hb.getAllRaces() : []).filter(r => {
        if (!r || !r.name) return false;
        const isCurRace = curRace.toLowerCase() === String(r.name).toLowerCase();
        const rEntry = (hb.resolveRace ? hb.resolveRace(r.id || r.name) : null) || r;
        if (!isCurRace && !q && !_isBookAllowed(rEntry)) return false;
        if (!q) return true;
        return `${r.name} ${r.category || ''} ${(r.tags || []).join(' ')}`.toLowerCase().includes(q);
      });
      if (q) {
        list.sort((a, bItem) => {
          const ae = (hb.resolveRace ? hb.resolveRace(a.id || a.name) : null) || a;
          const be = (hb.resolveRace ? hb.resolveRace(bItem.id || bItem.name) : null) || bItem;
          return (_isBookRestricted(ae) ? 1 : 0) - (_isBookRestricted(be) ? 1 : 0);
        });
      }
      rowsHtml = list.map(r => {
        const entry = (hb.resolveRace ? hb.resolveRace(r.id || r.name) : null) || r;
        const isCur = curRace.toLowerCase() === String(r.name).toLowerCase();
        const isExp = st.expandedKey === `r:${r.name}`;
        const la = Number(entry?.levelAdjustment) || 0;
        const speed = entry?.baseSpeed || r.speed || 30;
        const size = entry?.size || r.size || 'Medium';
        const raceEntryId = String(entry?.id || r.id || '');
        const raceEntryName = String(entry?.name || r.name || '');
        const detailHtml = isExp
          ? `${root.UI.Calm.Modal.buildEntryDetailHtml(entry, 'race', [
              { label: 'Size', val: size },
              { label: 'Speed', val: `${speed} ft` },
              la ? { label: 'LA', val: `+${la}` } : null
            ].filter(Boolean))}<div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;"><button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-rt:edit-crafter" data-kind="race" data-entry-id="${_escAttr(raceEntryId)}" data-entry-name="${_escAttr(raceEntryName)}">🛠️ Edit in Rule Crafter</button></div>`
          : '';
        return _buildBuildModalRowHtml({
          title: `${r.icon || '🧬'} ${r.name}`,
          subtitle: `${size} · Speed ${speed} ft${r.category ? ` · ${r.category}` : ''}`,
          metaBadges: [
            isCur ? { label: 'Selected', cls: 'is-accent' } : null,
            la > 0 ? { label: `LA +${la}`, cls: 'is-warn' } : null,
            _restrictedBookMeta(entry)
          ].filter(Boolean),
          rowAction: 'calm-rt:toggle-expand',
          rowData: { key: `r:${r.name}` },
          expanded: isExp,
          detailHtml,
          ctaLabel: isCur ? 'Selected' : 'Select',
          ctaAction: isCur ? '' : 'calm-rt:select-race',
          ctaData: { race: r.name },
          ctaDisabled: isCur,
          ctaCls: 'calm-m-btn-row-cta'
        });
      }).join('');
    } else {
      const list = (hb.getAllTemplates ? hb.getAllTemplates() : []).filter(t => {
        if (!t || !t.name) return false;
        const tidKey = String(t.id || t.name).toLowerCase();
        const isTplOn = activeTplSet.has(tidKey) || activeTplSet.has(String(t.name).toLowerCase());
        if (!isTplOn && !q && !_isBookAllowed(t)) return false;
        if (!q) return true;
        return `${t.name} ${t.category || ''} ${t.shortDescription || ''} ${(t.tags || []).join(' ')}`.toLowerCase().includes(q);
      });
      if (q) {
        list.sort((a, bItem) => (_isBookRestricted(a) ? 1 : 0) - (_isBookRestricted(bItem) ? 1 : 0));
      }
      rowsHtml = list.map(t => {
        const tid = String(t.id || t.name);
        const isOn = activeTplSet.has(tid.toLowerCase()) || activeTplSet.has(String(t.name).toLowerCase());
        const isExp = st.expandedKey === `t:${tid}`;
        const la = Number(t.levelAdjustment) || 0;
        const cr = Number(t.crIncrease) || 0;
        const tplEntryId = String(t.id || '');
        const tplEntryName = String(t.name || '');
        const detailHtml = isExp
          ? `${root.UI.Calm.Modal.buildEntryDetailHtml(t, 'template')}<div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;"><button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-rt:edit-crafter" data-kind="template" data-entry-id="${_escAttr(tplEntryId)}" data-entry-name="${_escAttr(tplEntryName)}">🛠️ Edit in Rule Crafter</button></div>`
          : '';
        return _buildBuildModalRowHtml({
          title: `${isOn ? '✅' : '🧬'} ${t.name}`,
          subtitle: _cleanDesc(t.shortDescription || t.category || 'Character Template'),
          metaBadges: [
            isOn ? { label: 'Active', cls: 'is-accent' } : null,
            la > 0 ? { label: `LA +${la}` } : null,
            cr > 0 ? { label: `CR +${cr}` } : null,
            _restrictedBookMeta(t)
          ].filter(Boolean),
          rowAction: 'calm-rt:toggle-expand',
          rowData: { key: `t:${tid}` },
          expanded: isExp,
          detailHtml,
          ctaLabel: isOn ? 'Remove' : 'Add',
          ctaAction: 'calm-rt:toggle-template',
          ctaData: { id: tid },
          ctaCls: isOn ? 'calm-m-btn-danger' : 'calm-m-btn-row-cta'
        });
      }).join('');
    }

    const rawRtQ = String(st.query || '').trim();
    const emptyRtHtml = rawRtQ
      ? `<div class="calm-m-empty"><p class="calm-m-empty-title">No matching ${_escHtml(st.tab === 'templates' ? 'templates' : 'races')} for "${_escHtml(rawRtQ)}".</p><div class="calm-m-empty-acts"><button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-rt:crafter">✨ Craft "${_escHtml(rawRtQ)}" in Rule Crafter</button></div></div>`
      : '<div class="calm-m-empty">Loading entries…</div>';
    root.UI.Calm.Modal.update(RACE_TPL_ID, {
      badge: `${curRace}${activeTpls.length ? ` + ${activeTpls.length}` : ''}`,
      resetScroll: Boolean(opts && opts.resetScroll),
      bodyHtml: `<div class="calm-modal-scroll">${banner}${rowsHtml || emptyRtHtml}</div>`,
      footerLeftHtml: `<button type="button" class="calm-m-btn" data-action="calm-rt:crafter">✨ Custom ${_escHtml(st.tab === 'templates' ? 'Template' : 'Race')} (Rule Crafter)</button>`
    });
  }

  function openRaceTemplateModal(initialTab = 'races') {
    if (!isCalmActive()) return false;
    _state.raceTpl = {
      tab: initialTab === 'templates' ? 'templates' : 'races',
      query: '',
      expandedKey: ''
    };
    const tabs = _renderSegTrack('calm-rt:tab', [
      { val: 'races', label: '🧬 Races' },
      { val: 'templates', label: '⚡ Templates' }
    ], _state.raceTpl.tab, 'tab');

    root.UI.Calm.Modal.open({
      id: RACE_TPL_ID,
      size: 'lg',
      icon: '🧬',
      title: 'Race & Character Templates',
      badge: 'RAW',
      toolbarHtml: `
        <div class="calm-m-toolbar-top">
          <input type="search" id="calm-rt-search" class="calm-search-input" placeholder="Search Human, Elf, Warforged, Half-Dragon, Lichen…" value="" data-input-action="calm-rt:search" />
        </div>
        <div class="calm-m-toolbar-filters">${tabs}</div>
      `,
      bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading…</div></div>',
      footerLeftHtml: '',
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${RACE_TPL_ID}">Done</button>`
    });

    if (root.SrdCompendium && typeof root.SrdCompendium.ensureTypesLoaded === 'function') {
      root.SrdCompendium.ensureTypesLoaded(['Race', 'Template']).then(() => {
        if (isOpen(RACE_TPL_ID)) _renderRaceTemplateBodyAndFooter();
      }).catch(err => {
        if (typeof root.reportError === 'function') root.reportError('sheet_modals:raceTplLoad', err);
      });
    }
    _renderRaceTemplateBodyAndFooter();
    return true;
  }

  // ===========================================================================
  // 13. BUILD: ABILITY SCORES MODAL (`md` 560px — Point Buy | 4d6 Roll | Manual)
  // ===========================================================================
  function _getStatPointBuyCost(val) {
    const hb = _bridges.hud || null;
    const s = Number(val) || 10;
    if (hb && typeof hb.getPointBuyCost === 'function') return hb.getPointBuyCost(s);
    if (s <= 8) return 0;
    if (s >= 18) return 16;
    return POINT_BUY_COSTS[s] ?? 0;
  }

  function _getPointBuySpent(scores) {
    return ['str', 'dex', 'con', 'int', 'wis', 'cha'].reduce((acc, k) => acc + _getStatPointBuyCost(scores[k]), 0);
  }

  function _renderAbilityScoresBodyAndFooter() {
    const st = _state.abilityModal;
    const stats = [
      { key: 'str', code: 'STR', name: 'Strength' },
      { key: 'dex', code: 'DEX', name: 'Dexterity' },
      { key: 'con', code: 'CON', name: 'Constitution' },
      { key: 'int', code: 'INT', name: 'Intelligence' },
      { key: 'wis', code: 'WIS', name: 'Wisdom' },
      { key: 'cha', code: 'CHA', name: 'Charisma' }
    ];

    let modeBarHtml = '';
    if (st.mode === 'pointbuy') {
      const spent = _getPointBuySpent(st.scores);
      const rem = st.budget - spent;
      const budgets = [25, 28, 32, 36].map(b => `<button type="button" class="calm-m-btn${st.budget === b ? ' is-active' : ''}" data-action="calm-abm:budget" data-budget="${b}">${b} Pts</button>`).join('');
      modeBarHtml = `
        <div class="calm-abm-top">
          <div class="calm-abm-budgets">${budgets}</div>
          <span class="calm-m-pill${rem < 0 ? ' is-warn' : ' is-accent'} calm-num">Spent ${spent} / ${st.budget} (${rem >= 0 ? `${rem} left` : `Over ${Math.abs(rem)}`})</span>
        </div>
      `;
    } else if (st.mode === 'roll') {
      const chips = st.rollPool.map((val, i) => `
        <button type="button" class="calm-abm-chip${st.selectedPoolIdx === i ? ' is-selected' : ''}" data-action="calm-abm:pick-chip" data-idx="${i}">
          <span class="calm-num">${val}</span>
        </button>
      `).join('');
      modeBarHtml = `
        <div class="calm-abm-top">
          <button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-abm:roll-pool">⚡ Roll 6× (4d6 Drop Lowest)</button>
          ${st.rollPool.length === 6 ? `<button type="button" class="calm-m-btn" data-action="calm-abm:auto-assign">Auto-Assign</button>` : ''}
        </div>
        <div class="calm-abm-pool">${chips || '<span class="calm-muted">Click Roll 6× above, then click a rolled chip and a target stat below.</span>'}</div>
      `;
    }

    const isPb = st.mode === 'pointbuy';
    const minV = isPb ? 8 : 3;
    const maxV = isPb ? 18 : 45;
    const rowsHtml = stats.map(sm => {
      const val = Number(st.scores[sm.key]) || 10;
      const mod = Math.floor((val - 10) / 2);
      const modTxt = `${mod >= 0 ? '+' : ''}${mod}`;
      const canAssign = st.mode === 'roll' && st.selectedPoolIdx >= 0 && st.rollPool[st.selectedPoolIdx] !== undefined;
      const costHtml = isPb ? `<span class="calm-abm-cost calm-num" title="Point Buy cost">${_getStatPointBuyCost(val)} pt</span>` : '';
      return `
        <div class="calm-abm-row${isPb ? ' is-pointbuy' : ''}">
          <div class="calm-abm-stat">
            <strong>${_escHtml(sm.code)}</strong>
            <span>${_escHtml(sm.name)}</span>
          </div>
          ${canAssign
            ? `<button type="button" class="calm-m-btn calm-m-btn-row-cta calm-abm-assign-btn" data-action="calm-abm:assign-stat" data-stat="${_escAttr(sm.key)}">Assign (${_escHtml(st.rollPool[st.selectedPoolIdx])})</button>`
            : `<div class="calm-build-stepper">
                 <button type="button" class="calm-step-btn" data-action="calm-abm:delta" data-stat="${_escAttr(sm.key)}" data-delta="-1" aria-label="Decrease ${_escAttr(sm.name)}">−</button>
                 <input type="number" inputmode="numeric" min="${minV}" max="${maxV}" step="1" class="calm-step-val calm-step-input calm-num" value="${val}" data-change-action="calm-abm:set" data-stat="${_escAttr(sm.key)}" aria-label="${_escAttr(sm.name)} base score" />
                 <button type="button" class="calm-step-btn" data-action="calm-abm:delta" data-stat="${_escAttr(sm.key)}" data-delta="1" aria-label="Increase ${_escAttr(sm.name)}">+</button>
               </div>`
          }
          ${costHtml}
          <span class="calm-abm-mod calm-num">${modTxt}</span>
        </div>
      `;
    }).join('');

    root.UI.Calm.Modal.update(ABILITY_SCORES_ID, {
      badge: st.mode === 'pointbuy' ? `${st.budget} Pt Buy` : (st.mode === 'roll' ? '4d6 Drop Low' : 'Manual'),
      bodyHtml: `<div class="calm-modal-scroll">${modeBarHtml}<div class="calm-abm-grid">${rowsHtml}</div></div>`,
      footerLeftHtml: `<button type="button" class="calm-m-btn" data-action="calm-abm:reset">↺ Standard 10s</button>`
    });
  }

  function openAbilityScoresModal(initialMode = 'pointbuy') {
    if (!isCalmActive()) return false;
    const hb = _bridges.hud || null;
    const curScores = {};
    ['str', 'dex', 'con', 'int', 'wis', 'cha'].forEach(k => {
      curScores[k] = hb && hb.getRolledBaseAbility
        ? hb.getRolledBaseAbility(k)
        : (hb && hb.getBaseAbility ? hb.getBaseAbility(k) : 10);
    });
    const mode = ['pointbuy', 'roll', 'manual'].includes(initialMode) ? initialMode : 'pointbuy';
    _state.abilityModal = {
      mode,
      budget: 28,
      scores: curScores,
      rollPool: [],
      selectedPoolIdx: -1
    };

    const modeTrack = _renderSegTrack('calm-abm:mode', [
      { val: 'pointbuy', label: 'Point Buy' },
      { val: 'roll', label: '4d6 Roll' },
      { val: 'manual', label: 'Manual' }
    ], mode, 'mode');

    root.UI.Calm.Modal.open({
      id: ABILITY_SCORES_ID,
      size: 'md',
      icon: '⚡',
      title: 'Base Ability Scores',
      badge: 'D&D 3.5e',
      toolbarHtml: `<div class="calm-m-toolbar-filters">${modeTrack}</div>`,
      bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading…</div></div>',
      footerLeftHtml: '',
      footerRightHtml: `
        <button type="button" class="calm-m-btn" data-action="calm-modal:close" data-modal-id="${ABILITY_SCORES_ID}">Cancel</button>
        <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-abm:apply">Apply Base Scores</button>
      `
    });
    _renderAbilityScoresBodyAndFooter();
    return true;
  }

  // ===========================================================================
  // 14. BUILD: PORTRAIT EDITOR (`sm` 460px — Interactive Pan & Zoom)
  // ===========================================================================
  function _parsePortraitPos(posStr) {
    const m = String(posStr || '50% 20%').match(/(-?\d+(?:\.\d+)?)%\s+(-?\d+(?:\.\d+)?)%/);
    return {
      x: m ? Math.max(0, Math.min(100, Number(m[1]))) : 50,
      y: m ? Math.max(0, Math.min(100, Number(m[2]))) : 20
    };
  }

  function _bindPortraitStageInteractions() {
    if (typeof document === 'undefined') return;
    const stage = document.getElementById('calm-port-stage');
    if (!stage || stage.dataset.bound === '1') return;
    const img = stage.querySelector('img');
    if (!img) return;
    stage.dataset.bound = '1';

    let dragging = false;
    let startClientX = 0;
    let startClientY = 0;
    let startPosX = 50;
    let startPosY = 20;
    let curX = 50;
    let curY = 20;
    let wheelTimer = null;

    const getCurScale = () => {
      const rng = document.getElementById('calm-port-zoom-range');
      return Math.max(1, Math.min(3, Number(rng ? rng.value : stage.dataset.scale) || 1));
    };

    const applyLive = (x, y, s) => {
      const pos = `${Math.round(x)}% ${Math.round(y)}%`;
      img.style.objectPosition = pos;
      img.style.transformOrigin = pos;
      img.style.transform = `scale(${s})`;
      stage.dataset.posX = String(Math.round(x));
      stage.dataset.posY = String(Math.round(y));
      stage.dataset.scale = String(s);
    };

    stage.addEventListener('pointerdown', (ev) => {
      if (ev.button !== undefined && ev.button !== 0) return;
      dragging = true;
      startClientX = ev.clientX;
      startClientY = ev.clientY;
      const p = _parsePortraitPos(img.style.objectPosition || '50% 20%');
      startPosX = p.x;
      startPosY = p.y;
      curX = startPosX;
      curY = startPosY;
      stage.classList.add('is-dragging');
      if (typeof stage.setPointerCapture === 'function') {
        try { stage.setPointerCapture(ev.pointerId); } catch (_) {}
      }
      ev.preventDefault();
    });

    stage.addEventListener('pointermove', (ev) => {
      if (!dragging) return;
      const rect = stage.getBoundingClientRect();
      const s = getCurScale();
      const factor = 100 / Math.max(80, Math.min(rect.width, rect.height) * s * 0.65);
      curX = Math.max(0, Math.min(100, startPosX - (ev.clientX - startClientX) * factor));
      curY = Math.max(0, Math.min(100, startPosY - (ev.clientY - startClientY) * factor));
      applyLive(curX, curY, s);
    });

    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      stage.classList.remove('is-dragging');
      const hb = _bridges.hud || null;
      if (hb && typeof hb.setPortraitTransform === 'function') {
        hb.setPortraitTransform(curX, curY, getCurScale());
      }
    };
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);

    stage.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      const prev = getCurScale();
      const next = Math.max(1, Math.min(3, Math.round((prev + (ev.deltaY < 0 ? 0.1 : -0.1)) * 100) / 100));
      const rng = document.getElementById('calm-port-zoom-range');
      if (rng) rng.value = String(next);
      const lbl = document.getElementById('calm-port-zoom-val');
      if (lbl) lbl.textContent = `${Math.round(next * 100)}%`;
      const p = _parsePortraitPos(img.style.objectPosition || '50% 20%');
      applyLive(p.x, p.y, next);
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => {
        const hb = _bridges.hud || null;
        if (hb && typeof hb.setPortraitScale === 'function') hb.setPortraitScale(next);
      }, 140);
    }, { passive: false });
  }

  function _renderPortraitBodyAndFooter() {
    const hb = _bridges.hud || null;
    const pst = hb && hb.getPortraitState ? hb.getPortraitState() : { portrait: '', fit: 'cover', position: '50% 20%', scale: 1 };
    const hasImg = Boolean(pst.portrait);
    const scale = Math.max(1, Math.min(3, Number(pst.scale) || 1));
    const parsed = _parsePortraitPos(pst.position);
    const previewInner = hasImg
      ? `<img src="${_escAttr(pst.portrait)}" alt="Portrait Preview" style="object-fit:${_escAttr(pst.fit)};object-position:${_escAttr(pst.position)};transform:scale(${scale});transform-origin:${_escAttr(pst.position)};" />`
      : `<span class="calm-muted">No custom portrait set</span>`;

    const bodyHtml = `
      <div class="calm-modal-scroll">
        <div id="calm-port-stage" class="calm-port-preview${hasImg ? ' is-draggable' : ''}" data-pos-x="${_escAttr(parsed.x)}" data-pos-y="${_escAttr(parsed.y)}" data-scale="${_escAttr(scale)}">${previewInner}</div>
        ${hasImg ? `<div class="calm-port-hint">Drag image to pan freely · Scroll or slide to zoom</div>` : ''}
        <div class="calm-port-controls">
          <input type="file" id="calm-port-file-input" accept="image/*" hidden data-change-action="calm-port:upload-file" />
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-port:trigger-upload">📁 Upload Image</button>
            ${hasImg ? `<button type="button" class="calm-m-btn" data-action="calm-port:reset">↺ Reset View</button>` : ''}
            ${hasImg ? `<button type="button" class="calm-m-btn calm-m-btn-danger" data-action="calm-port:remove">Remove</button>` : ''}
          </div>
          <label class="calm-build-field">
            <span>Or Image URL</span>
            <div style="display:flex;gap:6px;">
              <input type="url" id="calm-port-url-input" class="calm-build-input" placeholder="https://example.com/hero.jpg" value="${_escAttr(_state.portrait.urlInput || (hasImg && !pst.portrait.startsWith('data:') ? pst.portrait : ''))}" data-input-action="calm-port:url-input" />
              <button type="button" class="calm-m-btn" data-action="calm-port:apply-url">Set</button>
            </div>
          </label>
          ${hasImg ? `
          <div class="calm-port-zoom-row">
            <span class="calm-muted" style="font-size:11px;font-weight:700;">Zoom</span>
            <input type="range" id="calm-port-zoom-range" class="calm-port-slider" min="1" max="3" step="0.05" value="${_escAttr(scale)}" data-input-action="calm-port:zoom-live" data-change-action="calm-port:zoom-commit" aria-label="Portrait zoom" />
            <span id="calm-port-zoom-val" class="calm-num" style="min-width:40px;text-align:right;font-size:11.5px;font-weight:700;">${_escHtml(Math.round(scale * 100))}%</span>
          </div>` : ''}
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <div style="display:flex;gap:6px;">
              <button type="button" class="calm-m-btn${pst.fit === 'cover' ? ' is-active' : ''}" data-action="calm-port:fit" data-fit="cover">Cover</button>
              <button type="button" class="calm-m-btn${pst.fit === 'contain' ? ' is-active' : ''}" data-action="calm-port:fit" data-fit="contain">Contain</button>
            </div>
            <div style="display:flex;gap:6px;">
              <button type="button" class="calm-m-btn" data-action="calm-port:pos" data-x="50" data-y="15">Top</button>
              <button type="button" class="calm-m-btn" data-action="calm-port:pos" data-x="50" data-y="50">Center</button>
              <button type="button" class="calm-m-btn" data-action="calm-port:pos" data-x="50" data-y="85">Bottom</button>
            </div>
          </div>
        </div>
      </div>
    `;
    root.UI.Calm.Modal.update(PORTRAIT_ID, { bodyHtml });
    _bindPortraitStageInteractions();
  }

  function openPortraitModal() {
    if (!isCalmActive()) return false;
    _state.portrait = { urlInput: '' };
    root.UI.Calm.Modal.open({
      id: PORTRAIT_ID,
      size: 'sm',
      icon: '🖼️',
      title: 'Character Portrait',
      badge: 'Avatar',
      toolbarHtml: '',
      bodyHtml: '<div class="calm-modal-scroll">Loading…</div>',
      footerLeftHtml: '',
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${PORTRAIT_ID}">Done</button>`
    });
    _renderPortraitBodyAndFooter();
    return true;
  }

  // ===========================================================================
  // 15. BUILD: UNIFIED TABLE & HOUSE RULES (`lg` 760px)
  // ===========================================================================
  function _renderTableRulesBodyAndFooter() {
    const hb = _bridges.hud || null;
    const r = hb && typeof hb.getTableRulesState === 'function' ? hb.getTableRulesState() : {
      hpMethod: 'avg',
      featMode: 'Standard 3.5e (1, 3, 6, 9, 12, 15, 18)',
      babSaveSystem: 'standard',
      mergeSkills: true,
      strictMulticlassSkillCost: false,
      clMode: 'Class Level',
      casterType: 'spontaneous',
      ignoreAsf: true,
      noCritConfirm: true,
      maneuverCrit: false,
      critCapMin: 15,
      keenImpCritStacking: 'stack_diminishing',
      precisionDamageRule: 'once_per_turn',
      longRestHealing: 'full'
    };

    const doc = _getDoc();
    const _rsTableRules = (root.RuleEngine && typeof root.RuleEngine.getActiveRuleset === 'function')
      ? root.RuleEngine.getActiveRuleset(doc, { allowNull: true })
      : null;
    const _isPf1Rules = Boolean(_rsTableRules && _rsTableRules.id === 'pf1');
    const validBoons = ['spontaneous', 'prepared', 'divine', 'martial', 'warlock'];
    const rawBoons = Array.isArray(doc?.settings?.boonDisciplines)
      ? doc.settings.boonDisciplines.map(d => String(d || '').toLowerCase().trim()).filter(d => validBoons.includes(d))
      : [];
    if ((doc?.settings?.warlockBoon === true || String(r.clMode || '').includes('Warlock Boon')) && !rawBoons.includes('warlock')) {
      rawBoons.push('warlock');
    }
    const settingsBoons = Array.from(new Set(rawBoons));
    const entrySources = (root.RuleEngine && typeof root.RuleEngine.getEntryCasterBoonSources === 'function' && doc)
      ? root.RuleEngine.getEntryCasterBoonSources(doc)
      : [];
    const prog = Array.isArray(doc?.levelProgression) ? doc.levelProgression : [];
    const activeLevels = prog.filter(p => p && p.active !== false).length || Number(doc?.level) || 1;
    const discLvls = (typeof root.getMagicDisciplineClassLevels === 'function' && doc)
      ? root.getMagicDisciplineClassLevels(doc)
      : {};
    const hasWarlockClass = prog.some(p => p && p.active !== false && String(p.className || '').toLowerCase().includes('warlock'))
      || String(doc?.classes || '').toLowerCase().includes('warlock');
    const boonSpecs = [
      { key: 'spontaneous', icon: '🔮', label: 'Spontaneous', classLvl: Number(discLvls.spontaneous) || 0 },
      { key: 'prepared', icon: '📖', label: 'Prepared', classLvl: Number(discLvls.prepared) || 0 },
      { key: 'divine', icon: '✨', label: 'Divine', classLvl: Number(discLvls.divine) || 0 },
      { key: 'martial', icon: '⚔️', label: 'Martial', classLvl: Number(discLvls.martial) || 0 },
      { key: 'warlock', icon: '👁️', label: 'Warlock', classLvl: hasWarlockClass ? activeLevels : 0 }
    ];
    const boonButtonsHtml = boonSpecs.map(d => {
      const isBoon = settingsBoons.includes(d.key);
      const entrySrc = entrySources.find(s => s && s.disc === d.key) || null;
      const isEntryOnly = Boolean(entrySrc && !isBoon);
      const hasClass = d.classLvl > 0;
      const btnStyle = isEntryOnly
        ? 'display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 8px;border-radius:8px;border:1px solid rgba(34,211,238,0.45);background:rgba(34,211,238,0.10);color:var(--calm-text);font-size:11px;font-weight:600;cursor:pointer;text-align:left;'
        : (isBoon
          ? 'display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 8px;border-radius:8px;border:1px solid var(--calm-accent);background:rgba(99,102,241,0.18);color:var(--calm-text);font-size:11px;font-weight:600;cursor:pointer;text-align:left;'
          : 'display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 8px;border-radius:8px;border:1px solid var(--calm-border);background:var(--calm-elevated);color:var(--calm-text-muted);font-size:11px;font-weight:600;cursor:pointer;text-align:left;');
      const badgeText = isEntryOnly
        ? `🧬 ${String(entrySrc.sourceKind || 'V3')} (CL ${activeLevels})`
        : (isBoon && hasClass
          ? `🌟 Boon + Class (CL ${activeLevels})`
          : (isBoon
            ? `🌟 DM Boon (CL ${activeLevels})`
            : (hasClass ? `Class Lvl ${d.classLvl}` : '+ Add Boon')));
      const badgeStyle = isEntryOnly
        ? 'font-size:10px;padding:1px 6px;border-radius:999px;background:rgba(34,211,238,0.18);color:var(--calm-text);white-space:nowrap;'
        : (isBoon
          ? 'font-size:10px;padding:1px 6px;border-radius:999px;background:rgba(99,102,241,0.28);color:var(--calm-text);white-space:nowrap;'
          : 'font-size:10px;padding:1px 6px;border-radius:999px;background:rgba(148,163,184,0.12);color:var(--calm-text-muted);white-space:nowrap;');
      const titleText = isEntryOnly
        ? `Granted by ${String(entrySrc.sourceKind || 'Entry')}: ${String(entrySrc.sourceName || '')} (V3 Caster Chassis). Edit in Rule Crafter to modify.`
        : `Click to toggle ${d.label} as a DM Boon (CL = Character Level ${activeLevels}) without overwriting class disciplines.`;
      return `
        <button type="button" data-action="calm-rules:toggle-boon" data-discipline="${_escAttr(d.key)}" style="${_escAttr(btnStyle)}" title="${_escAttr(titleText)}">
          <span style="display:inline-flex;align-items:center;gap:5px;min-width:0;">
            <span>${_escHtml(d.icon)}</span>
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${_escHtml(d.label)}</span>
          </span>
          <span class="calm-num" style="${_escAttr(badgeStyle)}">${_escHtml(badgeText)}</span>
        </button>
      `;
    }).join('');

    const bodyHtml = `
      <div class="calm-modal-scroll">
        <div class="calm-rules-grid">
          <section class="calm-rules-card">
            <div class="calm-rules-card-head">
              <span>📈 Progression &amp; Hit Points</span>
            </div>
            <div class="calm-rules-body">
              <label class="calm-build-field">
                <span>HP Gain on Level Up</span>
                <select class="calm-build-select" data-change-action="calm-rules:set" data-ns="settings" data-key="hpMethod">
                  <option value="avg"${r.hpMethod === 'avg' ? ' selected' : ''}>Average (Half HD + 1 · Standard)</option>
                  <option value="max"${r.hpMethod === 'max' ? ' selected' : ''}>Max Hit Die Every Level</option>
                  <option value="roll"${r.hpMethod === 'roll' ? ' selected' : ''}>Roll Hit Die (RAW 3.5e)</option>
                </select>
              </label>
              <label class="calm-build-field">
                <span>Feat Cadence</span>
                <select class="calm-build-select" data-change-action="calm-rules:set" data-ns="settings" data-key="featMode">
                  ${_isPf1Rules ? `
                  <option value="Every 2 Levels (1, 3, 5, 7, 9, 11, 13, 15, 17, 19)"${String(r.featMode).startsWith('Every 2') || String(r.featMode).startsWith('Standard PF1') ? ' selected' : ''}>Standard PF1e (1, 3, 5, 7, 9, 11, 13, 15, 17, 19)</option>
                  <option value="Standard 3.5e (1, 3, 6, 9, 12, 15, 18)"${r.featMode === 'Standard 3.5e (1, 3, 6, 9, 12, 15, 18)' ? ' selected' : ''}>Standard 3.5e (1, 3, 6, 9, 12, 15, 18)</option>` : `
                  <option value="Standard 3.5e (1, 3, 6, 9, 12, 15, 18)"${r.featMode === 'Standard 3.5e (1, 3, 6, 9, 12, 15, 18)' ? ' selected' : ''}>Standard 3.5e (1, 3, 6, 9, 12, 15, 18)</option>
                  <option value="Every 2 Levels (1, 3, 5, 7, 9, 11, 13, 15, 17, 19)"${String(r.featMode).startsWith('Every 2') ? ' selected' : ''}>Every 2 Levels (1, 3, 5, 7, 9, 11, 13, 15, 17, 19)</option>`}
                  <option value="Every 4 Levels (1, 4, 8, 12, 16, 20)"${String(r.featMode).startsWith('Every 4') ? ' selected' : ''}>Every 4 Levels (1, 4, 8, 12, 16, 20)</option>
                  <option value="All Free / Custom"${String(r.featMode).startsWith('All Free') ? ' selected' : ''}>All Free / Custom (Every Level)</option>
                </select>
              </label>
              <label class="calm-build-field">
                <span>BAB &amp; Base Saves</span>
                <select class="calm-build-select" data-change-action="calm-rules:set" data-ns="settings" data-key="babSaveSystem">
                  <option value="standard"${r.babSaveSystem === 'standard' ? ' selected' : ''}>Standard Core 3.5e (RAW)</option>
                  <option value="fractional"${r.babSaveSystem === 'fractional' ? ' selected' : ''}>Fractional (Unearthed Arcana)</option>
                </select>
              </label>
            </div>
          </section>

          <section class="calm-rules-card">
            <div class="calm-rules-card-head">
              <span>🎯 Skills System</span>
            </div>
            <div class="calm-rules-body">
              <div class="calm-build-field">
                <span>Skill Consolidation Mode</span>
                <div class="calm-seg-track">
                  <button type="button" class="calm-seg-btn${r.mergeSkills ? ' active' : ''}" data-action="calm-rules:skill-mode" data-merged="1">Consolidated</button>
                  <button type="button" class="calm-seg-btn${!r.mergeSkills ? ' active' : ''}" data-action="calm-rules:skill-mode" data-merged="0">RAW 46 Skills</button>
                </div>
              </div>
              <p class="calm-muted" style="font-size:11px;line-height:1.4;margin:0;">Consolidates Athletics, Perception, Stealth, Acrobatics, Social, Lore &amp; Trickery while preserving RAW skill ranks.</p>
              <label class="calm-rules-check" title="Strict D&amp;D 3.5e PHB p.62: ranks added to a previous class's skill while leveling another class cost 2 pts/rank unless Able Learner is active. Off by default (★ Class skills always cost 1 pt/rank).">
                <input type="checkbox" ${r.strictMulticlassSkillCost ? 'checked' : ''} data-change-action="calm-rules:set" data-ns="settings" data-key="strictMulticlassSkillCost" />
                <span>Strict Multiclass Skill Cost (PHB p.62: 2 pts/rank if not current class's skill)</span>
              </label>
              <button type="button" class="calm-m-btn" data-action="calm-rules:open-skill-groups">🔗 Configure Skill Groups…</button>
            </div>
          </section>

          <section class="calm-rules-card">
            <div class="calm-rules-card-head">
              <span>🔮 Casting &amp; Arcana</span>
            </div>
            <div class="calm-rules-body">
              <label class="calm-build-field">
                <span>Caster Level Mode</span>
                <select class="calm-build-select" data-change-action="calm-rules:set" data-ns="settings" data-key="clMode">
                  <option value="Class Level"${r.clMode === 'Class Level' ? ' selected' : ''}>Class Level (Strict RAW Class Level)</option>
                  <option value="Character Level (Homebrew)"${(r.clMode === 'Character Level (Homebrew)' || r.clMode === 'Character Level (DM Boon)') ? ' selected' : ''}>Character Level (DM Boon: CL = Character Level)</option>
                  <option value="Warlock Boon (Invocations & Eldritch Blast)"${String(r.clMode).startsWith('Warlock Boon') ? ' selected' : ''}>Warlock Boon (CL = Character Level + Invocations)</option>
                  <option value="Custom"${r.clMode === 'Custom' ? ' selected' : ''}>Custom (Manual)</option>
                </select>
              </label>
              <label class="calm-build-field">
                <span>Primary Caster Type</span>
                <select class="calm-build-select" data-change-action="calm-rules:set" data-ns="settings" data-key="casterType">
                  <option value="spontaneous"${r.casterType === 'spontaneous' ? ' selected' : ''}>🔮 Spontaneous Arcane (Sorcerer, Bard)</option>
                  <option value="prepared"${r.casterType === 'prepared' ? ' selected' : ''}>📖 Prepared Arcane (Wizard, Wu Jen)</option>
                  <option value="divine"${r.casterType === 'divine' ? ' selected' : ''}>✨ Divine Prayer (Cleric, Druid, Paladin)</option>
                  <option value="martial"${r.casterType === 'martial' ? ' selected' : ''}>⚔️ Martial Maneuvers (Tome of Battle / IL)</option>
                  <option value="warlock"${r.casterType === 'warlock' ? ' selected' : ''}>👁️ Warlock (Invocations &amp; Eldritch Blast)</option>
                </select>
              </label>
              <div class="calm-build-field">
                <span>Multi-Discipline DM Boons (CL = Character Level)</span>
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:6px;">
                  ${boonButtonsHtml}
                </div>
              </div>
              <label class="calm-rules-check">
                <input type="checkbox" ${r.ignoreAsf ? 'checked' : ''} data-change-action="calm-rules:set" data-ns="settings" data-key="ignoreAsf" />
                <span>Ignore Arcane Spell Failure (ASF)</span>
              </label>
            </div>
          </section>

          <section class="calm-rules-card">
            <div class="calm-rules-card-head">
              <span>⚔️ Combat &amp; Critical Hits</span>
            </div>
            <div class="calm-rules-body">
              <label class="calm-rules-check">
                <input type="checkbox" ${r.noCritConfirm ? 'checked' : ''} data-change-action="calm-rules:set" data-ns="houseRules" data-key="noCritConfirm" />
                <span>Auto-Confirm Critical Hits (Skip Confirm Roll)</span>
              </label>
              <label class="calm-rules-check">
                <input type="checkbox" ${r.maneuverCrit ? 'checked' : ''} data-change-action="calm-rules:set" data-ns="houseRules" data-key="maneuverCrit" />
                <span>Allow Martial Maneuver Bonus Dice to Crit</span>
              </label>
              <label class="calm-build-field">
                <span>Critical Threat Range Cap</span>
                <select class="calm-build-select" data-change-action="calm-rules:set" data-ns="houseRules" data-key="critCapMin">
                  <option value="15"${Number(r.critCapMin) === 15 ? ' selected' : ''}>Max 15-20 (DM Cap)</option>
                  <option value="16"${Number(r.critCapMin) === 16 ? ' selected' : ''}>Max 16-20</option>
                  <option value="17"${Number(r.critCapMin) === 17 ? ' selected' : ''}>Max 17-20</option>
                  <option value="18"${Number(r.critCapMin) === 18 ? ' selected' : ''}>Max 18-20</option>
                  <option value="12"${Number(r.critCapMin) === 12 ? ' selected' : ''}>Max 12-20 (Expanded)</option>
                  <option value="1"${Number(r.critCapMin) === 1 ? ' selected' : ''}>Uncapped (No Limit)</option>
                </select>
              </label>
              <label class="calm-build-field">
                <span>Keen &amp; Improved Critical Stacking</span>
                <select class="calm-build-select" data-change-action="calm-rules:set" data-ns="houseRules" data-key="keenImpCritStacking">
                  <option value="stack_diminishing"${r.keenImpCritStacking === 'stack_diminishing' ? ' selected' : ''}>House Rule: Stacks (+1 Threat Range)</option>
                  <option value="none"${r.keenImpCritStacking === 'none' ? ' selected' : ''}>RAW Core 3.5e: Does Not Stack</option>
                  <option value="full"${r.keenImpCritStacking === 'full' ? ' selected' : ''}>3.0e Legacy: Full Stacking (3×)</option>
                </select>
              </label>
              <label class="calm-build-field">
                <span>Precision Damage Rule</span>
                <select class="calm-build-select" data-change-action="calm-rules:set" data-ns="houseRules" data-key="precisionDamageRule">
                  <option value="once_per_turn"${r.precisionDamageRule === 'once_per_turn' ? ' selected' : ''}>First Hit per Round (Tactical Limit)</option>
                  <option value="every_hit"${r.precisionDamageRule === 'every_hit' ? ' selected' : ''}>Every Qualifying Hit (Standard RAW 3.5e)</option>
                </select>
              </label>
              <label class="calm-build-field">
                <span>Long Rest Healing (8 Hours)</span>
                <select class="calm-build-select" data-change-action="calm-rules:set" data-ns="houseRules" data-key="longRestHealing">
                  <option value="full"${r.longRestHealing !== 'raw' ? ' selected' : ''}>House Rule: Full HP Recovery (Max HP)</option>
                  <option value="raw"${r.longRestHealing === 'raw' ? ' selected' : ''}>RAW D&amp;D 3.5e: Natural Healing (1 HP / Level)</option>
                </select>
              </label>
            </div>
          </section>
        </div>
      </div>
    `;

    root.UI.Calm.Modal.update(TABLE_RULES_ID, {
      bodyHtml,
      footerLeftHtml: `<span class="calm-m-foot-count">Changes apply immediately across Build, Play, Prep &amp; Level Up</span>`
    });
  }

  function openTableRulesModal() {
    if (!isCalmActive()) return false;
    root.UI.Calm.Modal.open({
      id: TABLE_RULES_ID,
      size: 'lg',
      icon: '⚖️',
      title: 'Table & House Rules',
      badge: 'D&D 3.5e',
      toolbarHtml: '',
      bodyHtml: '<div class="calm-modal-scroll">Loading…</div>',
      footerLeftHtml: '',
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${TABLE_RULES_ID}">Done</button>`
    });
    _renderTableRulesBodyAndFooter();
    return true;
  }

  // ===========================================================================
  // 16. SHELL: NATIVE CALM SETTINGS (`lg` 760px)
  // ===========================================================================
  function _buildSplatbooksGridData(splatbooks, query, disabledBooks, bookCounts) {
    const q = String(query || '').toLowerCase().trim();
    const list = Array.isArray(splatbooks) ? splatbooks : [];
    const disabledSet = new Set(Array.isArray(disabledBooks) ? disabledBooks : []);
    const counts = (bookCounts && typeof bookCounts === 'object')
      ? bookCounts
      : ((root.SrdCompendium && typeof root.SrdCompendium.getBookCounts === 'function') ? root.SrdCompendium.getBookCounts() : {});
    const activeList = list.filter(b => Number(counts[String(b?.code || '')] || 0) > 0);
    const completeCodes = new Set(['CW', 'CD', 'CA', 'CAd', 'CM', 'CS', 'CC', 'PHB2']);
    const hasCompletes = activeList.some(b => completeCodes.has(String(b?.code || '')));
    const enabledCount = activeList.filter(b => !disabledSet.has(b.code)).length;
    const totalCount = activeList.length;
    const books = activeList.filter(b => {
      if (!q) return true;
      return `${b.code || ''} ${b.name || ''} ${b.cat || ''} ${b.note || ''}`.toLowerCase().includes(q);
    });
    const html = books.map(b => {
      const code = String(b.code || '');
      const isEnabled = !disabledSet.has(code);
      const pillStyle = isEnabled
        ? 'color:var(--calm-emerald);border-color:rgba(16,185,129,0.45);background:rgba(16,185,129,0.12);'
        : '';
      const localCount = Number(counts[code] || 0);
      const countBadgeHtml = `<span class="calm-m-pill calm-num" title="${_escAttr(`${localCount.toLocaleString('en-US')} local indexed entries`)}">${_escHtml(localCount.toLocaleString('en-US'))} local</span>`;
      return `
        <button type="button" class="calm-set-book-card" data-action="calm-set:toggle-book" data-book-code="${_escAttr(code)}" aria-pressed="${isEnabled ? 'true' : 'false'}" style="text-align:left;cursor:pointer;font:inherit;color:inherit;width:100%;${isEnabled ? '' : 'opacity:0.48;'}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;width:100%;">
            <span class="calm-num" style="font-weight:800;color:var(--spark-amber);">${_escHtml(code)}</span>
            <span style="display:inline-flex;align-items:center;gap:4px;">
              <span class="calm-m-pill">${_escHtml(b.cat || '')}</span>
              <span class="calm-m-pill" style="${pillStyle}">${isEnabled ? 'ON' : 'OFF'}</span>
            </span>
          </div>
          <strong style="font-size:11.5px;">${_escHtml(b.name || '')}</strong>
          <span class="calm-muted" style="font-size:10.5px;">${_escHtml(b.note || '')}</span>
          <div style="display:flex;align-items:center;justify-content:flex-start;gap:4px;margin-top:2px;">${countBadgeHtml}</div>
        </button>
      `;
    }).join('') || '<span class="calm-muted">No matching sourcebooks loaded.</span>';
    return { count: books.length, enabledCount, totalCount, hasCompletes, html };
  }

  function _refreshAllowedBooksGrid() {
    const hb = _bridges.hud || null;
    const ss = hb && typeof hb.getSettingsState === 'function' ? hb.getSettingsState() : { splatbooks: [], disabledBooks: [], bookCounts: {} };
    const gridEl = typeof document !== 'undefined' ? document.getElementById('calm-set-books-grid') : null;
    const countEl = typeof document !== 'undefined' ? document.getElementById('calm-set-books-count') : null;
    if (gridEl) {
      const booksData = _buildSplatbooksGridData(ss.splatbooks, _state.settings.sourcesQuery, ss.disabledBooks, ss.bookCounts);
      gridEl.innerHTML = booksData.html;
      if (countEl) countEl.textContent = `${booksData.enabledCount}/${booksData.totalCount}`;
    } else if (isOpen(SETTINGS_ID) && _state.settings.tab === 'sources') {
      _renderSettingsBodyAndFooter();
    }
  }

  function _copyTextWithFeedback(text, label = 'Copied to clipboard') {
    const done = () => {
      if (typeof root.notify === 'function') root.notify(label, 'success');
      else if (typeof root.showToast === 'function') root.showToast(label, 'success');
    };
    const fallbackCopy = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = String(text || '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        done();
      } catch (err) {
        if (typeof root.reportError === 'function') root.reportError('sheet_modals:copyText', err);
        if (typeof root.notify === 'function') root.notify('Could not copy to clipboard', 'error');
      }
    };
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(String(text || '')).then(done, fallbackCopy);
    } else {
      fallbackCopy();
    }
  }

  async function _refreshUserPacksCache(rerenderIfOpen = true, opts = {}) {
    const rpi = root.RulePackImporter;
    if (!rpi || typeof rpi.listPacks !== 'function') return [];
    try {
      const isSignedIn = Boolean(root.SupabaseAuth && typeof root.SupabaseAuth.isLocalMode === 'function' && !root.SupabaseAuth.isLocalMode());
      const curCloudSt = typeof rpi.getCloudStatus === 'function' ? rpi.getCloudStatus() : null;
      if (isSignedIn && (opts.syncCloud || !curCloudSt || !curCloudSt.checked) && typeof rpi.syncCloudPacks === 'function') {
        await rpi.syncCloudPacks();
      }
      const list = await rpi.listPacks();
      _state.settings.packsCache = Array.isArray(list) ? list : [];
      if (typeof rpi.getCloudStatus === 'function') {
        _state.settings.cloudPackStatus = rpi.getCloudStatus();
      }
      if (isSignedIn && _state.settings.cloudPackStatus?.allowed && typeof root.SupabaseAuth.fetchAllMyCampaigns === 'function') {
        try {
          _state.settings.myCampaignsCache = await root.SupabaseAuth.fetchAllMyCampaigns();
        } catch (campErr) {
          if (typeof root.reportError === 'function') root.reportError('sheet_modals:fetchAllMyCampaigns', campErr);
        }
      }
      if (rerenderIfOpen && isOpen(SETTINGS_ID) && _state.settings.tab === 'sources') {
        _renderSettingsBodyAndFooter();
      }
      return _state.settings.packsCache;
    } catch (err) {
      if (typeof root.reportError === 'function') root.reportError('sheet_modals:_refreshUserPacksCache', err);
      return _state.settings.packsCache || [];
    }
  }

  function _syncUiAfterPackMutation() {
    if (root.CharStore && typeof root.CharStore.recompute === 'function') {
      try { root.CharStore.recompute(); } catch (_) {}
    }
    if (typeof root.renderAll === 'function') {
      try { root.renderAll({ skipRecompute: true }); } catch (_) {}
    }
    if (root.RuleMaster && typeof root.RuleMaster.renderTable === 'function') {
      try { root.RuleMaster.renderTable(); } catch (_) {}
    }
    if (isOpen(SETTINGS_ID) && _state.settings.tab === 'sources') {
      _renderSettingsBodyAndFooter();
    }
  }

  function _getActiveSheetRuleset() {
    const ch = root.character || (root.CharStore && typeof root.CharStore.getState === 'function' ? root.CharStore.getState()?.character : null);
    if (root.RulesetRegistry && typeof root.RulesetRegistry.resolveEntityRuleset === 'function') {
      return root.RulesetRegistry.resolveEntityRuleset(ch, { allowLegacyDefault: true }) || root.RulesetRegistry.DEFAULT_RULESET || 'dnd35';
    }
    return String(ch?.ruleset || 'dnd35').trim().toLowerCase() || 'dnd35';
  }

  function _renderCustomPacksSection(ss) {
    const activeSheetRs = _getActiveSheetRuleset();
    const st = _state.settings;
    const packs = Array.isArray(st.packsCache) ? st.packsCache : [];
    const ownPacks = packs.filter(p => p && p.isOwner !== false);
    const sharedPacks = packs.filter(p => p && p.isOwner === false && p.activeInCurrentCampaign);
    const visiblePacks = ownPacks.concat(sharedPacks);
    const totalCustomEntries = visiblePacks.reduce((sum, p) => {
      if (!p || p.enabled === false) return sum;
      const pRs = String(p.ruleset || 'dnd35').trim().toLowerCase();
      return pRs === activeSheetRs ? sum + Number(p.entryCount || 0) : sum;
    }, 0);
    const hasAiKey = Boolean(
      (root.RuleMaster && typeof root.RuleMaster.getProviderApiKey === 'function' && root.RuleMaster.getProviderApiKey())
      || ss.apiKey
    );
    const busy = Boolean(st.packBusy);
    const isSignedIn = Boolean(root.SupabaseAuth && typeof root.SupabaseAuth.isLocalMode === 'function' && !root.SupabaseAuth.isLocalMode());
    const cloudSt = st.cloudPackStatus || (root.RulePackImporter && typeof root.RulePackImporter.getCloudStatus === 'function' ? root.RulePackImporter.getCloudStatus() : null) || {};
    const cloudAllowed = Boolean(isSignedIn && cloudSt.allowed && !cloudSt.missingTable);
    const myCampaigns = Array.isArray(st.myCampaignsCache) ? st.myCampaignsCache : [];

    const ownPacksHtml = ownPacks.length > 0
      ? `<div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;">
          ${ownPacks.map((p) => {
            const packRs = String(p.ruleset || 'dnd35').trim().toLowerCase();
            const rsMismatch = packRs !== activeSheetRs;
            const on = p.enabled !== false && !rsMismatch;
            const pid = String(p.id || '');
            const pillStyle = on
              ? 'color:var(--calm-emerald);border-color:rgba(16,185,129,0.45);background:rgba(16,185,129,0.12);'
              : '';
            const toggleLabel = rsMismatch ? 'N/A' : (on ? 'ON' : 'OFF');
            const disabledAttr = busy ? 'disabled' : '';
            const toggleDisabledAttr = (busy || rsMismatch) ? 'disabled' : '';
            const cardOpacity = on ? '' : 'opacity:0.6;';
            const mismatchPillHtml = rsMismatch
              ? `<span class="calm-m-pill is-warn" title="Does not match this character's game system">${_escHtml('Wrong System (' + packRs.toUpperCase() + ')')}</span>`
              : '';
            const shareCount = Array.isArray(p.sharedCampaignIds) ? p.sharedCampaignIds.length : 0;
            const cloudMeta = p.cloudSynced
              ? (p.shareMode === 'campaigns' ? `☁️ Shared (${shareCount})` : '☁️ Cloud · Only Me')
              : 'Local Only';
            const metaLine = `${Number(p.entryCount || 0).toLocaleString()} entries · ${String(p.ruleset || 'dnd35').toUpperCase()} · ${cloudMeta}`;
            const dirtyPillHtml = p.cloudDirty ? '<span class="calm-m-pill is-warn">Local Changes</span>' : '';
            const pushBtnHtml = (cloudAllowed && p.cloudSynced && p.cloudDirty)
              ? `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-set:pack-cloud-upload" data-pack-id="${_escAttr(pid)}" title="Push local changes to cloud" ${disabledAttr}>☁️ Push</button>`
              : '';
            const shareBtnHtml = (cloudAllowed && p.cloudSynced)
              ? `<button type="button" class="calm-m-btn" data-action="calm-set:pack-cloud-share-open" data-pack-id="${_escAttr(pid)}" ${disabledAttr}>🔗 Share</button>`
              : '';
            const cloudRemoveBtnHtml = (!cloudAllowed && isSignedIn && p.cloudSynced)
              ? `<button type="button" class="calm-m-btn calm-m-btn-danger" data-action="calm-set:pack-cloud-remove" data-pack-id="${_escAttr(pid)}" title="Remove from cloud (keeps local copy)" ${disabledAttr}>Remove Cloud</button>`
              : '';
            const cloudUploadBtnHtml = (cloudAllowed && !p.cloudSynced)
              ? `<button type="button" class="calm-m-btn" data-action="calm-set:pack-cloud-upload" data-pack-id="${_escAttr(pid)}" ${disabledAttr}>☁️ Cloud</button>`
              : '';
            const cloudBtnsHtml = `${cloudUploadBtnHtml}${pushBtnHtml}${shareBtnHtml}${cloudRemoveBtnHtml}`;
            let shareEditorHtml = '';
            if (cloudAllowed && st.shareEditorPackId === pid) {
              const draftMode = st.shareDraftMode === 'campaigns' ? 'campaigns' : 'private';
              const draftIds = Array.isArray(st.shareDraftCampaignIds) ? st.shareDraftCampaignIds : [];
              const matchingCampaigns = myCampaigns.filter(c => c && !c.rulesetUnknown && c.ruleset && String(c.ruleset).trim().toLowerCase() === packRs);
              const campsHtml = draftMode === 'campaigns'
                ? (matchingCampaigns.length > 0
                  ? `<div style="display:flex;flex-direction:column;gap:4px;max-height:140px;overflow:auto;">
                      ${matchingCampaigns.map((c) => {
                        const checked = draftIds.includes(c.id) ? 'checked' : '';
                        const roleLabel = c.role === 'dm' ? 'DM' : 'Player';
                        return `<label style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;padding:3px 6px;border-radius:6px;border:1px solid var(--calm-border);cursor:pointer;">
                          <span style="display:inline-flex;align-items:center;gap:6px;"><input type="checkbox" ${checked} data-change-action="calm-set:pack-cloud-share-camp" data-camp-id="${_escAttr(c.id)}" /><span>${_escHtml(c.name || 'Campaign')}</span></span>
                          <span class="calm-m-pill">${_escHtml(roleLabel)}</span>
                        </label>`;
                      }).join('')}
                    </div>`
                  : `<div class="calm-muted" style="font-size:11px;">${_escHtml('No matching ' + packRs.toUpperCase() + ' cloud campaigns found on your account.')}</div>`)
                : '';
              shareEditorHtml = `
                <div style="width:100%;margin-top:6px;padding-top:8px;border-top:1px solid var(--calm-border);display:flex;flex-direction:column;gap:6px;">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <button type="button" class="calm-m-btn ${draftMode === 'private' ? 'calm-m-btn-primary' : ''}" data-action="calm-set:pack-cloud-share-mode" data-share-mode="private" ${disabledAttr}>🔒 Only Me (All My Devices)</button>
                    <button type="button" class="calm-m-btn ${draftMode === 'campaigns' ? 'calm-m-btn-primary' : ''}" data-action="calm-set:pack-cloud-share-mode" data-share-mode="campaigns" ${disabledAttr}>👥 Selected Campaigns</button>
                  </div>
                  ${campsHtml}
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
                    <button type="button" class="calm-m-btn calm-m-btn-danger" data-action="calm-set:pack-cloud-remove" data-pack-id="${_escAttr(pid)}" title="Remove from cloud (keeps local copy)" ${disabledAttr}>Remove from Cloud</button>
                    <div style="display:inline-flex;align-items:center;gap:6px;">
                      <button type="button" class="calm-m-btn" data-action="calm-set:pack-cloud-share-cancel" ${disabledAttr}>Cancel</button>
                      <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-set:pack-cloud-share-save" data-pack-id="${_escAttr(pid)}" ${disabledAttr}>Save Sharing</button>
                    </div>
                  </div>
                </div>
              `;
            }
            return `
              <div class="calm-set-book-card" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;${cardOpacity}">
                <div style="display:flex;flex-direction:column;gap:2px;min-width:160px;flex:1;">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <strong style="font-size:12px;">${_escHtml(p.name || pid)}</strong>
                    ${mismatchPillHtml}
                    ${dirtyPillHtml}
                  </div>
                  <span class="calm-muted calm-num" style="font-size:11px;">${_escHtml(metaLine)}</span>
                  ${p.sourceUrl ? `<span class="calm-muted" style="font-size:10.5px;word-break:break-all;">${_escHtml(p.sourceUrl)}</span>` : ''}
                </div>
                <div style="display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap;">
                  <button type="button" class="calm-m-btn" style="${pillStyle}" data-action="calm-set:pack-toggle" data-pack-id="${_escAttr(pid)}" ${toggleDisabledAttr}>${_escHtml(toggleLabel)}</button>
                  ${cloudBtnsHtml}
                  ${p.sourceUrl ? `<button type="button" class="calm-m-btn" data-action="calm-set:pack-refresh" data-pack-id="${_escAttr(pid)}" ${disabledAttr}>🔄 Update</button>` : ''}
                  <button type="button" class="calm-m-btn" data-action="calm-set:pack-export" data-pack-id="${_escAttr(pid)}" ${disabledAttr}>💾 Export</button>
                  <button type="button" class="calm-m-btn calm-m-btn-danger" data-action="calm-set:pack-delete" data-pack-id="${_escAttr(pid)}" ${disabledAttr}>🗑️</button>
                </div>
                ${shareEditorHtml}
              </div>
            `;
          }).join('')}
        </div>`
      : `<div class="calm-muted" style="font-size:11.5px;margin-top:6px;">${_escHtml(
          cloudAllowed
            ? 'No custom rule packs installed yet. Click 📁 Import .json to load a .v3pack.json file — allowlisted accounts sync automatically to Private Cloud; click 🔗 Share to share with campaigns.'
            : (!isSignedIn
              ? 'No custom rule packs installed yet. Import a V3 .json pack below. Sign in with Google to enable Cloud Sync.'
              : 'No custom rule packs installed yet. Import a V3 .json pack, fetch from a raw GitHub URL, or paste rules below.')
        )}</div>`;

    const sharedPacksHtml = sharedPacks.length > 0
      ? `<div style="display:flex;flex-direction:column;gap:6px;margin-top:10px;padding-top:10px;border-top:1px solid var(--calm-border);">
          <strong class="calm-muted" style="font-size:11.5px;">👥 Shared in This Campaign (Read-Only)</strong>
          ${sharedPacks.map((p) => {
            const on = p.enabled !== false;
            const pid = String(p.id || '');
            const pillStyle = on
              ? 'color:var(--calm-emerald);border-color:rgba(16,185,129,0.45);background:rgba(16,185,129,0.12);'
              : '';
            const toggleLabel = on ? 'ON' : 'OFF';
            const disabledAttr = busy ? 'disabled' : '';
            const cardOpacity = on ? '' : 'opacity:0.6;';
            return `
              <div class="calm-set-book-card" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;${cardOpacity}">
                <div style="display:flex;flex-direction:column;gap:2px;min-width:160px;flex:1;">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <strong style="font-size:12px;">${_escHtml(p.name || pid)}</strong>
                  </div>
                  <span class="calm-muted calm-num" style="font-size:11px;">${_escHtml(`${Number(p.entryCount || 0).toLocaleString()} entries · ${String(p.ruleset || 'dnd35').toUpperCase()} · 👥 Shared (Read-Only)`)}</span>
                </div>
                <div style="display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap;">
                  <button type="button" class="calm-m-btn" style="${pillStyle}" data-action="calm-set:pack-toggle" data-pack-id="${_escAttr(pid)}" ${disabledAttr}>${_escHtml(toggleLabel)}</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>`
      : '';

    const packsListHtml = `${ownPacksHtml}${sharedPacksHtml}`;

    let subPanelHtml = '';
    if (st.packMode === 'url') {
      subPanelHtml = `
        <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--calm-border);display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input type="text" id="calm-set-pack-name" class="calm-build-input" style="flex:1;min-width:160px;" placeholder="Optional Pack Name (e.g. Complete Arcane)" value="${_escAttr(st.packName || '')}" data-input-action="calm-set:pack-name-input" />
            <input type="url" id="calm-set-pack-url" class="calm-build-input" style="flex:2;min-width:220px;" placeholder="https://raw.githubusercontent.com/.../pack.json or github.com/.../blob/..." value="${_escAttr(st.packUrl || '')}" data-input-action="calm-set:pack-url-input" />
            <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-set:pack-import-url" ${busy ? 'disabled' : ''}>${busy ? 'Fetching…' : 'Import URL'}</button>
          </div>
          <span class="calm-muted" style="font-size:11px;">Browser-direct HTTPS fetch (nothing uploaded to server). Supports github.com/blob links and raw V3 .json files.</span>
        </div>
      `;
    } else if (st.packMode === 'paste') {
      const catOpts = [
        { val: '', label: 'Auto / Feat (Default)' },
        { val: 'spell', label: 'Spell / Power / Maneuver' },
        { val: 'feat', label: 'Feat / Flaw / Trait' },
        { val: 'item', label: 'Magic Item / Wondrous' },
        { val: 'weapon', label: 'Weapon' },
        { val: 'armor', label: 'Armor / Shield' },
        { val: 'classAbility', label: 'Class Ability' },
        { val: 'domain', label: 'Cleric Domain' },
        { val: 'race', label: 'Race' },
        { val: 'monster', label: 'Monster' }
      ];
      const preview = st.stagedPreview;
      let previewHtml = '';
      if (preview && preview.kind === 'json') {
        const s = preview.stats || {};
        previewHtml = `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:8px;border:1px solid var(--calm-border);border-radius:8px;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <strong style="font-size:12px;">${_escHtml(preview.packName || 'JSON Pack')}</strong>
              <span class="calm-m-pill is-accent calm-num">${_escHtml(`${Number(preview.entries?.length || 0)} valid`)}</span>
              ${Number(s.warnings || 0) > 0 ? `<span class="calm-m-pill is-warn calm-num">${_escHtml(`${s.warnings} migrated/warnings`)}</span>` : ''}
              ${Number(s.errors || 0) > 0 ? `<span class="calm-m-pill is-warn calm-num">${_escHtml(`${s.errors} skipped`)}</span>` : ''}
            </div>
            <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-set:pack-commit-staged" ${busy || !(preview.entries && preview.entries.length) ? 'disabled' : ''}>Save Pack</button>
          </div>
          ${Array.isArray(preview.issues) && preview.issues.length > 0 ? `<div class="calm-muted" style="font-size:11px;">${_escHtml(preview.issues.slice(0, 4).join(' | '))}</div>` : ''}
        `;
      } else if (preview && preview.kind === 'text') {
        const s = preview.stats || {};
        const items = Array.isArray(preview.items) ? preview.items : [];
        const needAi = Number(s.partial || 0) + Number(s.error || 0);
        previewHtml = `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:8px;border:1px solid var(--calm-border);border-radius:8px;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span class="calm-m-pill is-accent calm-num">${_escHtml(`${Number(s.ready || 0)} Ready`)}</span>
              ${Number(s.partial || 0) > 0 ? `<span class="calm-m-pill is-warn calm-num">${_escHtml(`${s.partial} Partial`)}</span>` : ''}
              ${Number(s.error || 0) > 0 ? `<span class="calm-m-pill is-warn calm-num">${_escHtml(`${s.error} Error`)}</span>` : ''}
            </div>
            <div style="display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;">
              ${needAi > 0 && hasAiKey ? `<button type="button" class="calm-m-btn" data-action="calm-set:pack-polish-ai" ${busy ? 'disabled' : ''}>✨ Polish Partial with AI</button>` : ''}
              <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-set:pack-commit-staged" ${busy || items.filter(x => x.status !== 'error').length === 0 ? 'disabled' : ''}>Save Pack</button>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:4px;max-height:140px;overflow:auto;">
            ${items.slice(0, 12).map((it) => `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;padding:3px 6px;border-bottom:1px solid var(--calm-border);">
                <span><strong>${_escHtml(it.title || 'Rule')}</strong> <span class="calm-muted">(${_escHtml(it.entry?.type || 'Feat')})</span></span>
                <span class="calm-m-pill ${it.status === 'ready' ? 'is-accent' : 'is-warn'}">${_escHtml(String(it.status || 'partial').toUpperCase())}</span>
              </div>
            `).join('')}
          </div>
        `;
      }

      subPanelHtml = `
        <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--calm-border);display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <button type="button" class="calm-m-btn ${st.pasteKind === 'json' ? 'calm-m-btn-primary' : ''}" data-action="calm-set:pack-paste-kind" data-paste-kind="json">V3 JSON Pack</button>
            <button type="button" class="calm-m-btn ${st.pasteKind === 'text' ? 'calm-m-btn-primary' : ''}" data-action="calm-set:pack-paste-kind" data-paste-kind="text">Bulk Rule Text (---)</button>
            <button type="button" class="calm-m-btn" data-action="calm-set:pack-mode" data-pack-mode="prompt">✨ AI Prompt</button>
            <input type="text" id="calm-set-pack-name" class="calm-build-input" style="flex:1;min-width:150px;" placeholder="Pack Name (e.g. House Spells)" value="${_escAttr(st.packName || '')}" data-input-action="calm-set:pack-name-input" />
            ${st.pasteKind === 'text' ? `
              <select class="calm-build-select is-sm" data-change-action="calm-set:pack-cat-change">
                ${catOpts.map(c => `<option value="${_escAttr(c.val)}" ${st.textCategory === c.val ? 'selected' : ''}>${_escHtml(c.label)}</option>`).join('')}
              </select>
            ` : ''}
          </div>
          <textarea id="calm-set-pack-paste" class="calm-build-input" style="min-height:110px;width:100%;font-family:monospace;font-size:11.5px;" placeholder="${_escAttr(st.pasteKind === 'json' ? 'Paste V3 JSON pack ({ "schemaVersion": 3, "format": "v3-rule-pack", "entries": [...] }) or markdown ```json block...' : 'Paste multiple rule entries separated by --- lines...')}" data-input-action="calm-set:pack-paste-input">${_escHtml(st.pasteText || '')}</textarea>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <span class="calm-muted" style="font-size:11px;">${st.pasteKind === 'json' ? '0-token validation & automatic V3 migration.' : 'Uses 0-token RuleEngine scriber; complex clauses can optionally use AI polish.'}</span>
            <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-set:pack-preview" ${busy ? 'disabled' : ''}>Preview / Validate</button>
          </div>
          ${previewHtml}
        </div>
      `;
    } else if (st.packMode === 'prompt') {
      const bpOpts = [
        { val: 'all', label: 'All Rule Types' },
        { val: 'spell', label: 'Spell / Power / Maneuver' },
        { val: 'feat', label: 'Feat / Flaw / Trait' },
        { val: 'item', label: 'Magic Item / Wondrous / Ring' },
        { val: 'weapon', label: 'Weapon' },
        { val: 'armor', label: 'Armor / Shield' },
        { val: 'class', label: 'Base or Prestige Class' },
        { val: 'classAbility', label: 'Class Ability / ACF' },
        { val: 'domain', label: 'Cleric Domain' },
        { val: 'race', label: 'Race' },
        { val: 'monster', label: 'Monster / Creature' }
      ];
      const promptText = (root.RulePackImporter && typeof root.RulePackImporter.buildAiBulkConverterPrompt === 'function')
        ? root.RulePackImporter.buildAiBulkConverterPrompt({
            blueprint: st.promptBlueprint || 'all',
            packName: st.packName || 'My Custom Rule Pack'
          })
        : '';
      subPanelHtml = `
        <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--calm-border);display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <button type="button" class="calm-m-btn" data-action="calm-set:pack-mode" data-pack-mode="paste">← Back to Paste</button>
            <input type="text" class="calm-build-input" style="flex:1;min-width:150px;" placeholder="Target Pack Name" value="${_escAttr(st.packName || '')}" data-input-action="calm-set:pack-name-input" />
            <select class="calm-build-select is-sm" data-change-action="calm-set:pack-prompt-bp">
              ${bpOpts.map(b => `<option value="${_escAttr(b.val)}" ${st.promptBlueprint === b.val ? 'selected' : ''}>${_escHtml(b.label)}</option>`).join('')}
            </select>
            <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-set:pack-copy-prompt">📋 Copy Prompt</button>
          </div>
          <span class="calm-muted" style="font-size:11px;">Copy this prompt into ChatGPT, Claude, or Gemini web chat, paste your rules at the bottom, then paste the returned JSON into "Paste JSON / Text".</span>
          <textarea readonly class="calm-build-input" style="min-height:130px;width:100%;font-family:monospace;font-size:11px;">${_escHtml(promptText)}</textarea>
        </div>
      `;
    }

    const disabledSyncAttr = busy ? 'disabled' : '';
    const syncBtnHtml = isSignedIn
      ? `<button type="button" class="calm-m-btn" data-action="calm-set:pack-cloud-sync" ${disabledSyncAttr}>🔄 Sync Cloud</button>`
      : '';
    const cloudStatusPillHtml = !isSignedIn
      ? '<span class="calm-m-pill">Local Mode</span>'
      : (cloudAllowed
        ? '<span class="calm-m-pill is-accent">☁️ Cloud Enabled</span>'
        : (cloudSt.missingTable
          ? '<span class="calm-m-pill is-warn">⚠️ Cloud SQL Pending</span>'
          : (!cloudSt.checked
            ? '<span class="calm-m-pill">⏳ Checking Cloud…</span>'
            : '<span class="calm-m-pill">Local Storage</span>')));
    const storageHintText = cloudAllowed
      ? 'Stored locally in browser IndexedDB; cloud sync enabled for your allowlisted account.'
      : 'Local browser packs stay in IndexedDB; items picked for a character travel inside it as snapshots across all devices.';

    return `
      <section id="calm-set-packs-section" class="calm-set-card">
        <div class="calm-set-card-head">
          <div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <strong>📦 Custom Rule Packs &amp; Bulk Import (${_escHtml(`${visiblePacks.length} packs · ${totalCustomEntries} active`)})</strong>
              ${cloudStatusPillHtml}
            </div>
            <span>${_escHtml(storageHintText)}</span>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:8px;">
          <input type="file" id="calm-set-pack-file" accept=".json,application/json" hidden data-change-action="calm-set:pack-file-change" />
          <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-set:pack-file-trigger" ${disabledSyncAttr}>📁 Import .json</button>
          <button type="button" class="calm-m-btn ${st.packMode === 'url' ? 'calm-m-btn-primary' : ''}" data-action="calm-set:pack-mode" data-pack-mode="url">🔗 From URL</button>
          <button type="button" class="calm-m-btn ${st.packMode === 'paste' || st.packMode === 'prompt' ? 'calm-m-btn-primary' : ''}" data-action="calm-set:pack-mode" data-pack-mode="paste">📋 Paste</button>
          ${syncBtnHtml}
        </div>
        ${st.packStatus ? `<div id="calm-set-pack-status" class="calm-muted" style="font-size:11px;margin-top:6px;">${_escHtml(st.packStatus)}</div>` : '<div id="calm-set-pack-status" class="calm-muted" style="font-size:11px;margin-top:6px;display:none;"></div>'}
        ${subPanelHtml}
        ${packsListHtml}
      </section>
    `;
  }

  function _renderSettingsBodyAndFooter() {
    const doc = _getDoc();
    const hb = _bridges.hud || null;
    const st = _state.settings;
    const ss = hb && typeof hb.getSettingsState === 'function' ? hb.getSettingsState() : {
      apiKey: '', apiState: 'idle', apiModel: '', campaignName: '', errorLog: [], sourcesCatalog: [], splatbooks: [], bookCounts: {}
    };

    let bodyInner = '';
    if (st.tab === 'appearance') {
      const curTheme = root.Sheet && root.Sheet.theme ? root.Sheet.theme.get() : 'slate';
      const themes = [
        { id: 'slate', label: 'A · Muted Slate' },
        { id: 'obsidian', label: 'B · Obsidian & Bronze' },
        { id: 'midnight', label: 'C · Midnight Minimal' }
      ];
      const diceInstant = Boolean(root.Dice3D && root.Dice3D.instantMode);
      const diceScale = root.Dice3D && Number.isFinite(root.Dice3D.timeScale) ? root.Dice3D.timeScale : 1.15;
      const activeSpeed = diceInstant
        ? 'instant'
        : (diceScale >= 1.35 ? '1.5' : (diceScale <= 0.9 ? '0.75' : '1.15'));
      const speedOpts = [
        { val: 'instant', label: '⚡ Instant (No 3D)' },
        { val: '1.5', label: 'Fast (1.5×)' },
        { val: '1.15', label: 'Normal (1.15×)' },
        { val: '0.75', label: 'Dramatic (0.75×)' }
      ];

      bodyInner = `
        <div class="calm-set-stack">
          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div>
                <strong>🎨 Sheet Theme</strong>
                <span>Choose your color palette for the character sheet.</span>
              </div>
            </div>
            <div class="calm-set-pills">
              ${themes.map(t => `<button type="button" class="calm-set-pill ${curTheme === t.id ? 'active' : ''}" data-action="calm:set-theme" data-theme="${_escAttr(t.id)}">${_escHtml(t.label)}</button>`).join('')}
            </div>
          </section>

          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div>
                <strong>✨ 3D Dice Tray Animation</strong>
                <span>Controls roll speed or disables 3D animation for instant results.</span>
              </div>
            </div>
            <div class="calm-set-pills calm-set-pills-4">
              ${speedOpts.map(s => `<button type="button" class="calm-set-pill ${activeSpeed === s.val ? 'active' : ''}" data-action="calm:set-dice-speed" data-speed="${_escAttr(s.val)}">${_escHtml(s.label)}</button>`).join('')}
            </div>
          </section>

          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div>
                <strong>⚖️ Table &amp; House Rules</strong>
                <span>HP gain policy, Feat cadence, Fractional BAB/Saves, Skill Consolidation, Casting &amp; Crit rules.</span>
              </div>
              <button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-set:open-rules">⚖️ Open Table Rules →</button>
            </div>
          </section>

          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div>
                <strong>👤 Account &amp; Session</strong>
                <span>${_escHtml((() => {
                  const isLocalAuth = Boolean(typeof localStorage !== 'undefined' && localStorage.getItem('dnd35_local_mode') === 'true');
                  const slotTitle = typeof document !== 'undefined' ? document.querySelector('#user-profile-slot span.truncate')?.getAttribute('title') : '';
                  if (slotTitle && !isLocalAuth) return `Signed in: ${slotTitle}`;
                  return isLocalAuth ? 'Running in Local Offline Mode (browser storage).' : 'Cloud session active.';
                })())}</span>
              </div>
              <button type="button" class="calm-m-btn calm-m-btn-danger" data-action="auth:sign-out">${(typeof localStorage !== 'undefined' && localStorage.getItem('dnd35_local_mode') === 'true') ? '🚪 Exit Local Mode' : '🚪 Sign Out'}</button>
            </div>
          </section>
        </div>
      `;
    } else if (st.tab === 'ai') {
      const activeProvider = String(ss.aiProvider || 'gemini').toLowerCase();
      const presets = ss.aiProviderPresets || {};
      const providerOpts = [
        { id: 'gemini', label: 'Google Gemini (Free / Paid)' },
        { id: 'groq', label: 'Groq (Free Tier — GPT-OSS / Qwen)' },
        { id: 'openrouter', label: 'OpenRouter (Multi-Model)' },
        { id: 'claude', label: 'Anthropic Claude (BYOK)' },
        { id: 'openai_compat', label: 'OpenAI-Compatible Endpoint' }
      ];
      const providerSelectHtml = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <span class="calm-muted" style="font-size:11.5px;">Active AI Provider</span>
          <select id="calm-set-ai-provider" class="calm-build-select is-sm" data-change-action="calm-set:ai-provider">
            ${providerOpts.map(p => `<option value="${_escAttr(p.id)}" ${activeProvider === p.id ? 'selected' : ''}>${_escHtml(p.label)}</option>`).join('')}
          </select>
        </div>
      `;

      let aiCardHtml = '';
      if (activeProvider === 'gemini') {
        const keyVal = st.apiInput !== '' ? st.apiInput : (ss.apiKey || '');
        const statusBadge = ss.apiState === 'connected'
          ? `<span class="calm-m-pill is-accent">🟢 Connected${ss.apiModel ? ` · ${_escHtml(ss.apiModel)}` : ''}</span>`
          : (ss.apiState === 'error'
            ? `<span class="calm-m-pill is-warn">🔴 Connection Error / Invalid Key</span>`
            : (ss.apiState === 'checking'
              ? `<span class="calm-m-pill">🔄 Checking Connection…</span>`
              : `<span class="calm-m-pill">${keyVal ? '🟡 Saved (Not Tested)' : '🟡 No API Key Set'}</span>`));

        aiCardHtml = `
          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div>
                <strong>✨ AI Provider &amp; API Key</strong>
                <span>Powers Rule Master, Chronicler, and AI Compendium / Rule Crafter.</span>
              </div>
              ${statusBadge}
            </div>
            ${providerSelectHtml}
            <div class="calm-set-api-row">
              <input type="password" id="calm-set-api-input" class="calm-build-input" placeholder="AIzaSy…" value="${_escAttr(keyVal)}" data-input-action="calm-set:api-input" />
              <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-set:api-save">Save &amp; Verify</button>
              <button type="button" class="calm-m-btn" data-action="calm-set:api-verify">Test</button>
              <button type="button" class="calm-m-btn calm-m-btn-danger" data-action="calm-set:api-clear">Clear</button>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;flex-wrap:wrap;">
              <span class="calm-muted" style="font-size:11px;">Stored locally in your browser (never committed).</span>
              <button type="button" class="calm-m-btn" data-action="calm-set:api-diag">🩺 Run AI Diagnostics</button>
            </div>
          </section>
        `;
      } else {
        const cfg = ss.aiProviderCfg || {};
        const preset = presets[activeProvider] || {};
        const extKey = st.extApiInput !== null ? st.extApiInput : (cfg.apiKey || '');
        const extModel = st.extModelInput !== null ? st.extModelInput : (cfg.model || preset.defaultModel || '');
        const extEndpoint = st.extEndpointInput !== null ? st.extEndpointInput : (cfg.endpoint || preset.endpoint || '');
        const showEndpointRow = activeProvider === 'openai_compat';
        const isReadyExt = Boolean(String(extKey).trim()) && (!showEndpointRow || Boolean(String(extEndpoint).trim()));
        const extBadge = isReadyExt
          ? `<span class="calm-m-pill is-accent">🟢 Configured${extModel ? ` · ${_escHtml(extModel)}` : ''}</span>`
          : `<span class="calm-m-pill">${showEndpointRow && extKey ? '🟡 Endpoint URL Required' : '🟡 No API Key Set'}</span>`;

        aiCardHtml = `
          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div>
                <strong>✨ AI Provider &amp; API Key (${_escHtml(cfg.label || preset.label || activeProvider)})</strong>
                <span>Powers Rule Master, Chronicler, and AI Compendium / Rule Crafter.</span>
              </div>
              ${extBadge}
            </div>
            ${providerSelectHtml}
            <div class="calm-set-api-row">
              <input type="password" id="calm-set-ext-api-input" class="calm-build-input" placeholder="Paste provider API key…" value="${_escAttr(extKey)}" data-input-action="calm-set:ext-api-input" />
              <input type="text" id="calm-set-ext-model-input" class="calm-build-input" style="max-width:210px;" placeholder="Model ID" value="${_escAttr(extModel)}" data-input-action="calm-set:ext-model-input" />
              <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-set:ext-save">Save</button>
              <button type="button" class="calm-m-btn calm-m-btn-danger" data-action="calm-set:ext-clear">Clear</button>
            </div>
            ${showEndpointRow ? `
              <div style="margin-top:8px;">
                <input type="url" id="calm-set-ext-endpoint-input" class="calm-build-input" style="width:100%;" placeholder="https://api.example.com/v1/chat/completions" value="${_escAttr(extEndpoint)}" data-input-action="calm-set:ext-endpoint-input" />
              </div>
            ` : ''}
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;flex-wrap:wrap;">
              <span class="calm-muted" style="font-size:11px;">Stored locally in your browser. Active provider routes Rule Master, Copilot &amp; Bulk AI Polish.</span>
            </div>
          </section>
        `;
      }

      bodyInner = `
        <div class="calm-set-stack">
          ${aiCardHtml}

          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div>
                <strong>🌐 Web Search API Key (Tavily — Optional)</strong>
                <span>${(() => {
                  const _mRs = (root.RuleEngine && typeof root.RuleEngine.getActiveRuleset === 'function')
                    ? root.RuleEngine.getActiveRuleset(doc, { allowNull: true })
                    : null;
                  return (_mRs && _mRs.id === 'pf1')
                    ? '1,000 free searches/mo across trusted PF1e sites (aonprd.com, d20pfsrd.com — 3rd-party excluded).'
                    : '1,000 free searches/mo across 5 clean 3.5e sites (d20srd.org, dndtools.net, dnd.arkalseif.info, imarvintpa.com).';
                })()}</span>
              </div>
              ${(st.tavilyInput !== '' ? st.tavilyInput : (ss.tavilyApiKey || ''))
                ? '<span class="calm-m-pill is-accent">🟢 Configured</span>'
                : '<span class="calm-m-pill">Optional</span>'}
            </div>
            <div class="calm-set-api-row">
              <input type="password" id="calm-set-tavily-input" class="calm-build-input" placeholder="tvly-…" value="${_escAttr(st.tavilyInput !== '' ? st.tavilyInput : (ss.tavilyApiKey || ''))}" data-input-action="calm-set:tavily-input" />
              <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-set:tavily-save">Save</button>
              <button type="button" class="calm-m-btn calm-m-btn-danger" data-action="calm-set:tavily-clear">Clear</button>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;flex-wrap:wrap;">
              <span class="calm-muted" style="font-size:11px;">Stored locally in your browser (stateless proxy, never logged).</span>
              <a href="https://app.tavily.com" target="_blank" rel="noopener noreferrer" class="calm-m-btn">🔑 Get Free Key (1,000/mo) ↗</a>
            </div>
          </section>

          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div>
                <strong>🌐 Campaign Link &amp; Cloud Sync</strong>
                <span>${ss.campaignName ? `Linked to campaign: ${_escHtml(ss.campaignName)}` : 'Active character syncs via the top bar Hub &amp; Save controls.'}</span>
              </div>
              <button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-set:manage-campaign">🎟️ Manage Campaign</button>
            </div>
          </section>
        </div>
      `;
    } else if (st.tab === 'backup') {
      bodyInner = `
        <div class="calm-set-stack">
          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div>
                <strong>💾 Export JSON Backups</strong>
                <span>Download portable V3 snapshots for offline archival or sharing.</span>
              </div>
            </div>
            <div class="calm-set-backup-grid">
              <button type="button" class="calm-m-btn calm-m-btn-row-cta" data-action="calm-set:export-full">📦 Full Bundle (.json)</button>
              <button type="button" class="calm-m-btn" data-action="calm-set:export-char">🧙 Character Only (.json)</button>
              <button type="button" class="calm-m-btn" data-action="calm-set:export-db">📚 Custom DB (.json)</button>
            </div>
          </section>

          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div>
                <strong>📥 Restore / Import JSON</strong>
                <span>Import a character sheet, full backup bundle, or campaign pack JSON.</span>
              </div>
              <div>
                <input type="file" id="calm-set-import-file" accept=".json,application/json" hidden data-change-action="calm-set:import-file" />
                <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-set:import-trigger">📁 Choose JSON File…</button>
              </div>
            </div>
          </section>

          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div>
                <strong>⚠️ Reset &amp; Factory Defaults</strong>
                <span>Reset the active character to a blank level-1 sheet, or wipe all local browser storage.</span>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px;">
              <button type="button" class="calm-m-btn calm-m-btn-danger" data-action="calm-set:reset-char">🗑️ Reset Character</button>
              <button type="button" class="calm-m-btn calm-m-btn-danger" data-action="calm-set:factory-reset">🧹 Factory Reset</button>
            </div>
          </section>
        </div>
      `;
    } else {
      const q = String(st.sourcesQuery || '').toLowerCase().trim();
      const sourcesHtml = (ss.sourcesCatalog || []).map(src => {
        const isExt = src.url && String(src.url).startsWith('http');
        return `
          <div class="calm-set-book-card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
              <strong>${_escHtml(src.priority)}. ${_escHtml(src.name)}</strong>
              <span class="calm-m-pill is-accent">${_escHtml(src.status || 'Active')}</span>
            </div>
            <span class="calm-muted" style="font-size:11px;">${_escHtml(src.scope || '')}</span>
            <div style="display:flex;align-items:center;justify-content:space-between;font-size:10.5px;margin-top:4px;">
              <span class="calm-num calm-muted">${_escHtml(src.type || '')}</span>
              ${isExt ? `<a href="${_escAttr(src.url)}" target="_blank" rel="noopener" style="color:var(--calm-accent);">Open ↗</a>` : `<span style="color:var(--calm-emerald);">⚡ Built-In</span>`}
            </div>
          </div>
        `;
      }).join('');

      const charDbCount = _collectCharDbEntries().length;
      const charDbPriority = (ss.sourcesCatalog || []).length + 1;
      const charDbCardHtml = `
        <div class="calm-set-book-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <strong>${_escHtml(charDbPriority)}. Character DB (${_escHtml(charDbCount)})</strong>
            <span class="calm-m-pill is-accent">Active</span>
          </div>
          <span class="calm-muted" style="font-size:11px;">Browse, edit in Rule Crafter, or delete this character's custom entries, overrides, and snapshots.</span>
          <div style="display:flex;align-items:center;justify-content:space-between;font-size:10.5px;margin-top:4px;">
            <span class="calm-num calm-muted">Character Local &amp; Cloud DB</span>
            <button type="button" data-action="calm-set:open-char-db" style="display:inline-flex;align-items:center;gap:4px;padding:2px 9px;border-radius:999px;border:1px solid rgba(16,185,129,0.45);background:rgba(16,185,129,0.14);color:var(--calm-emerald);font-size:10.5px;font-weight:700;line-height:1.35;cursor:pointer;">Open →</button>
          </div>
        </div>
      `;

      const booksData = _buildSplatbooksGridData(ss.splatbooks, st.sourcesQuery, ss.disabledBooks, ss.bookCounts);

      const errs = ss.errorLog || [];
      const errHtml = errs.length > 0
        ? `<div class="calm-set-error-list" data-error-log-list="1">${errs.map(e => `<div class="calm-set-error-item"><strong>${_escHtml(e.context || e.source || 'Error')}</strong><span>${_escHtml(e.message || String(e))}</span></div>`).join('')}</div>`
        : `<div class="calm-muted" data-error-log-list="1" style="font-size:11.5px;">No errors recorded.</div>`;

      bodyInner = `
        <div class="calm-set-stack">
          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div><strong>📚 Active Rule Sources</strong><span>Core 3.5e SRD &amp; indexed compendium packs.</span></div>
            </div>
            <div class="calm-set-sources-grid">${sourcesHtml ? (sourcesHtml + charDbCardHtml) : charDbCardHtml}</div>
          </section>

          ${_renderCustomPacksSection(ss)}

          <section class="calm-set-card">
            <div class="calm-set-card-head">
              <div>
                <strong>📖 Allowed Sourcebooks (<span id="calm-set-books-count">${_escHtml(`${booksData.enabledCount}/${booksData.totalCount}`)}</span>)</strong>
                <span>Toggle books on/off to filter pickers, Level-Up &amp; Compendium search. Existing choices stay intact.</span>
              </div>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;margin:6px 0 8px;">
              <div style="display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <button type="button" class="calm-m-btn" data-action="calm-set:book-preset" data-preset="all">All</button>
                <button type="button" class="calm-m-btn" data-action="calm-set:book-preset" data-preset="core">Core Only</button>
                ${booksData.hasCompletes ? '<button type="button" class="calm-m-btn" data-action="calm-set:book-preset" data-preset="completes">Core + Completes</button>' : ''}
              </div>
              <input type="search" class="calm-search-input" style="max-width:220px;height:28px;" placeholder="Filter books…" value="${_escAttr(st.sourcesQuery || '')}" data-input-action="calm-set:sources-search" />
            </div>
            <div id="calm-set-books-grid" class="calm-set-sources-grid">${booksData.html}</div>
          </section>

          <section id="calm-error-log-section" class="calm-set-card">
            <div class="calm-set-card-head">
              <div><strong>🩺 Session Error Log (${errs.length})</strong></div>
              ${errs.length > 0 ? `<div style="display:inline-flex;align-items:center;gap:6px;flex-shrink:0;"><button type="button" class="calm-m-btn" data-action="calm-set:copy-errors" data-error-log-copy="1">📋 Copy</button><button type="button" class="calm-m-btn" data-action="calm-set:clear-errors" data-error-log-clear="1">Clear Log</button></div>` : ''}
            </div>
            ${errHtml}
          </section>
        </div>
      `;
    }

    root.UI.Calm.Modal.update(SETTINGS_ID, {
      bodyHtml: `<div class="calm-modal-scroll">${bodyInner}</div>`,
      footerLeftHtml: ''
    });
  }

  function refreshSettingsModal() {
    if (isOpen(SETTINGS_ID)) _renderSettingsBodyAndFooter();
  }

  function openSettingsModal(initialTab = 'appearance') {
    if (!isCalmActive()) return false;
    const validTabs = ['appearance', 'ai', 'backup', 'sources'];
    const tab = validTabs.includes(initialTab) ? initialTab : 'appearance';
    _state.settings = {
      tab,
      apiInput: '',
      tavilyInput: '',
      extApiInput: null,
      extModelInput: null,
      extEndpointInput: null,
      sourcesQuery: '',
      packMode: 'none',
      pasteKind: 'json',
      packName: '',
      packUrl: '',
      pasteText: '',
      textCategory: '',
      promptBlueprint: 'all',
      stagedPreview: null,
      packsCache: Array.isArray(_state.settings.packsCache) ? _state.settings.packsCache : [],
      packBusy: false,
      packStatus: '',
      cloudPackStatus: _state.settings.cloudPackStatus || null,
      myCampaignsCache: Array.isArray(_state.settings.myCampaignsCache) ? _state.settings.myCampaignsCache : [],
      shareEditorPackId: '',
      shareDraftMode: 'private',
      shareDraftCampaignIds: []
    };
    if (tab === 'sources') _refreshUserPacksCache(true, { syncCloud: true });

    const tabTrack = _renderSegTrack('calm-set:tab', [
      { val: 'appearance', label: '🎨 Appearance & Dice' },
      { val: 'ai', label: '✨ AI & Campaign' },
      { val: 'backup', label: '💾 Backup & JSON' },
      { val: 'sources', label: '📚 Sources & Logs' }
    ], tab, 'tab');

    root.UI.Calm.Modal.open({
      id: SETTINGS_ID,
      size: 'lg',
      icon: '⚙️',
      title: 'Sheet Settings',
      badge: 'Calm Sheet',
      toolbarHtml: `<div class="calm-m-toolbar-filters">${tabTrack}</div>`,
      bodyHtml: '<div class="calm-modal-scroll">Loading…</div>',
      footerLeftHtml: '',
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${SETTINGS_ID}">Done</button>`
    });
    _renderSettingsBodyAndFooter();
    return true;
  }

  // ===========================================================================
  // 13b. CHARACTER DB MANAGER (`lg` 760x680)
  // ===========================================================================
  function _resolveCharDbMeta(entry) {
    const rawType = String(entry?.type || entry?.blueprint || entry?.category || 'Custom').trim();
    const t = rawType.toLowerCase();
    let icon = '📦';
    let kindForCrafter = 'feat';
    if (t.includes('spell') || t.includes('power')) {
      icon = '✨';
      kindForCrafter = 'spell';
    } else if (t.includes('feat')) {
      icon = '⭐';
      kindForCrafter = 'feat';
    } else if (t.includes('weapon')) {
      icon = '⚔️';
      kindForCrafter = 'weapon';
    } else if (t.includes('armor') || t.includes('shield')) {
      icon = '🛡️';
      kindForCrafter = 'armor';
    } else if (t.includes('consum') || t.includes('potion') || t.includes('scroll') || t.includes('wand') || t.includes('ammo')) {
      icon = '🧪';
      kindForCrafter = 'item';
    } else if (t.includes('item') || t.includes('wondrous') || t.includes('ring') || t.includes('rod') || t.includes('staff') || t.includes('gear') || t.includes('crystal')) {
      icon = '💍';
      kindForCrafter = 'item';
    } else if (t.includes('classability') || t.includes('class ability') || t.includes('special')) {
      icon = '🏛️';
      kindForCrafter = 'classAbility';
    } else if (t.includes('class')) {
      icon = '🏛️';
      kindForCrafter = 'class';
    } else if (t.includes('maneuver') || t.includes('stance')) {
      icon = '🥋';
      kindForCrafter = 'maneuver';
    } else if (t.includes('race') || t.includes('template') || t.includes('monster')) {
      icon = '🧬';
      kindForCrafter = 'race';
    } else if (t.includes('domain')) {
      icon = '⛪';
      kindForCrafter = 'domain';
    } else if (t.includes('deity')) {
      icon = '⛪';
      kindForCrafter = 'deity';
    } else if (t.includes('buff') || t.includes('condition') || t.includes('status') || t.includes('aura')) {
      icon = '🔮';
      kindForCrafter = 'buff';
    }
    const blueprint = String(entry?.blueprint || '').trim();
    if (blueprint) kindForCrafter = blueprint;
    return { typeLabel: rawType || 'Custom', icon, kindForCrafter };
  }

  function _collectCharDbEntries() {
    const doc = _getDoc();
    if (!doc) return [];
    const SC = root.SrdCompendium;
    const seenIds = new Set();
    const seenNameType = new Set();
    const items = [];

    const pushEntry = (entry, opts = {}) => {
      if (!entry || typeof entry !== 'object') return;
      const name = String(entry.name || entry.id || opts.storeKey || '').trim();
      if (!name) return;
      const id = String(entry.id || '').trim();
      const { typeLabel, icon, kindForCrafter } = _resolveCharDbMeta(entry);
      const ntKey = `${name.toLowerCase()}::${typeLabel.toLowerCase()}`;
      if (id && seenIds.has(id)) return;
      if (!id && seenNameType.has(ntKey)) return;
      if (id) seenIds.add(id);
      seenNameType.add(ntKey);

      const isUserModifiedSnap = Boolean(entry._snapshot && entry._snapshot.origin === 'srd-snapshot' && SC && typeof SC.isUserCustomizedEntry === 'function' && SC.isUserCustomizedEntry(entry));
      let origin = opts.origin || 'custom';
      let originLabel = opts.originLabel || 'Custom';
      if (!opts.origin) {
        if (entry._campaignPack || entry._packId || entry.packId) {
          origin = 'campaign';
          originLabel = 'Campaign Pack';
        } else if (entry._snapshot && entry._snapshot.origin === 'srd-snapshot' && !isUserModifiedSnap) {
          origin = 'snapshot';
          originLabel = String(entry._snapshot.chunk || '').startsWith('upack:') ? 'Rule Pack Snapshot' : 'SRD Snapshot';
        }
      }

      const rawSummary = String(entry.shortDescription || entry.text || entry.benefit || entry.description || entry.desc || '').replace(/\s+/g, ' ').trim();
      const summary = rawSummary.length > 140 ? `${rawSummary.slice(0, 137)}…` : rawSummary;
      const key = `${origin}:${id || opts.storeKey || ntKey}:${items.length}`;

      items.push({
        key,
        id,
        name,
        typeLabel,
        kindForCrafter,
        icon,
        source: String(entry.source || originLabel || 'Homebrew').trim(),
        summary,
        origin,
        originLabel,
        storeKey: opts.storeKey || null,
        entry
      });
    };

    if (doc.customEntries && typeof doc.customEntries === 'object' && !Array.isArray(doc.customEntries)) {
      Object.keys(doc.customEntries).forEach((k) => {
        pushEntry(doc.customEntries[k], { origin: 'override', originLabel: 'Override', storeKey: k });
      });
    }

    if (Array.isArray(doc.customDb)) {
      doc.customDb.forEach((entry) => {
        pushEntry(entry);
      });
    }

    items.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    return items;
  }

  function _deleteCharDbEntry(item) {
    const doc = _getDoc();
    if (!doc || !item) return false;
    let removed = false;
    const targetId = String(item.id || '').trim();
    const targetName = String(item.name || '').toLowerCase().trim();
    const targetType = String(item.typeLabel || '').toLowerCase().trim();

    if (doc.customEntries && typeof doc.customEntries === 'object' && !Array.isArray(doc.customEntries)) {
      if (item.storeKey && Object.prototype.hasOwnProperty.call(doc.customEntries, item.storeKey)) {
        delete doc.customEntries[item.storeKey];
        removed = true;
      }
      Object.keys(doc.customEntries).forEach((k) => {
        const val = doc.customEntries[k];
        if (!val) return;
        const sameRef = val === item.entry;
        const sameId = Boolean(targetId && (val.id === targetId || val.baseEntryId === targetId));
        if (sameRef || sameId) {
          delete doc.customEntries[k];
          removed = true;
        }
      });
    }

    if (Array.isArray(doc.customDb)) {
      const nextDb = doc.customDb.filter((e) => {
        if (!e) return false;
        const sameRef = e === item.entry;
        const sameId = Boolean(targetId && String(e.id || '').trim() === targetId);
        const eType = String(e.type || e.blueprint || e.category || 'Custom').trim().toLowerCase();
        const sameNameType = Boolean(!targetId && String(e.name || '').toLowerCase().trim() === targetName && eType === targetType);
        if (sameRef || sameId || sameNameType) {
          removed = true;
          return false;
        }
        return true;
      });
      if (removed) {
        doc.customDb = nextDb;
        root.masterDb = nextDb;
      }
    }

    if (!removed) return false;

    if (root.SrdCompendium && typeof root.SrdCompendium.invalidateEntryCache === 'function' && item.entry) {
      root.SrdCompendium.invalidateEntryCache(item.entry);
    }
    if (root.RuleEngine && typeof root.RuleEngine.clearClassDefsCache === 'function') {
      root.RuleEngine.clearClassDefsCache();
    }
    root._customClassCacheVer = (root._customClassCacheVer || 0) + 1;
    if (typeof root.syncCustomClassesToRuleEngine === 'function') root.syncCustomClassesToRuleEngine();
    if (typeof root.syncClericDomainsToCharacterSpecialAbilities === 'function') root.syncClericDomainsToCharacterSpecialAbilities();

    if (root.CharStore && typeof root.CharStore.recompute === 'function') {
      root.CharStore.recompute('crafter');
    }
    if (typeof root.saveStateToStorage === 'function') {
      root.saveStateToStorage(true);
    }
    if (typeof root.renderAll === 'function') {
      root.renderAll({ skipRecompute: true });
    }
    return true;
  }

  function _buildCharDbFilterTrack(allItems, activeFilter) {
    const customCnt = allItems.filter(it => it.origin === 'custom' || it.origin === 'override').length;
    const campCnt = allItems.filter(it => it.origin === 'campaign').length;
    const snapCnt = allItems.filter(it => it.origin === 'snapshot').length;
    return _renderSegTrack('calm-chardb:filter', [
      { val: 'all', label: 'All', count: allItems.length },
      { val: 'custom', label: 'Custom & Overrides', count: customCnt },
      { val: 'campaign', label: 'Campaign Pack', count: campCnt },
      { val: 'snapshot', label: 'SRD Snapshots', count: snapCnt }
    ], activeFilter, 'filter');
  }

  function _renderCharDbBodyAndFooter() {
    const st = _state.charDb;
    const allItems = _collectCharDbEntries();
    const q = String(st.query || '').toLowerCase().trim();

    let filtered = allItems;
    if (st.filter === 'custom') {
      filtered = filtered.filter(it => it.origin === 'custom' || it.origin === 'override');
    } else if (st.filter === 'campaign') {
      filtered = filtered.filter(it => it.origin === 'campaign');
    } else if (st.filter === 'snapshot') {
      filtered = filtered.filter(it => it.origin === 'snapshot');
    }
    if (q) {
      filtered = filtered.filter(it =>
        it.name.toLowerCase().includes(q)
        || it.typeLabel.toLowerCase().includes(q)
        || it.source.toLowerCase().includes(q)
        || it.originLabel.toLowerCase().includes(q)
        || it.summary.toLowerCase().includes(q)
        || String(it.id || '').toLowerCase().includes(q)
      );
    }

    const modalEl = typeof document !== 'undefined' ? document.getElementById(CHAR_DB_ID) : null;
    const filterHost = modalEl ? modalEl.querySelector('.calm-m-toolbar-filters') : null;
    if (filterHost) {
      filterHost.innerHTML = _buildCharDbFilterTrack(allItems, st.filter);
    }

    let bodyHtml = '';
    if (filtered.length === 0) {
      let emptyTitle = allItems.length === 0
        ? 'Character DB is empty.'
        : 'No Character DB entries match this filter or search.';
      let emptySub = allItems.length === 0
        ? 'Craft custom feats, spells, items, or rule overrides in Rule Crafter to save them on this character.'
        : 'Try another filter tab or clear the search box above.';
      if (allItems.length > 0 && st.filter === 'custom' && !q) {
        emptyTitle = 'No custom entries or overrides on this character yet.';
        emptySub = 'Use SRD Snapshots or Campaign Pack tabs above to inspect cached references, or craft a new rule in Rule Crafter.';
      }
      bodyHtml = `
        <div class="calm-modal-scroll">
          <div class="calm-m-empty">
            <div class="calm-m-empty-ico">📦</div>
            <p class="calm-m-empty-title">${_escHtml(emptyTitle)}</p>
            <p class="calm-m-empty-sub">${_escHtml(emptySub)}</p>
            <div class="calm-m-empty-acts">
              <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-chardb:new">⚒️ Create in Rule Crafter</button>
            </div>
          </div>
        </div>
      `;
    } else {
      const displaySlice = filtered.slice(0, 80);
      const rowsHtml = displaySlice.map((item) => {
        const expanded = st.expandedKey === item.key;
        const detailHtml = expanded ? root.UI.Calm.Modal.buildEntryDetailHtml(item.entry, item.kindForCrafter) : '';
        const actionHtml = `
          <button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-chardb:edit" data-key="${_escAttr(item.key)}" title="Edit in Rule Crafter">⚒️ Edit</button>
          <button type="button" class="calm-m-btn calm-m-btn-danger" data-action="calm-chardb:delete" data-key="${_escAttr(item.key)}" title="Delete from Character DB" aria-label="Delete entry">🗑️</button>
        `;
        return root.UI.Calm.Modal.buildRowHtml({
          id: item.key,
          title: `${item.icon} ${item.name}`,
          meta: `${_escHtml(item.typeLabel)} · ${_escHtml(item.originLabel)} · ${_escHtml(item.source)}`,
          chips: root.UI.Calm.Modal.collectRowChips(item.entry, item.kindForCrafter),
          summary: item.summary,
          actionHtml,
          expanded,
          detailHtml,
          rowAction: 'calm-chardb:toggle-expand'
        });
      }).join('');

      const truncNote = filtered.length > displaySlice.length
        ? `<div class="calm-m-trunc-note">Showing ${displaySlice.length} of ${filtered.length} entries — search above to narrow results.</div>`
        : '';
      bodyHtml = `<div class="calm-modal-scroll">${rowsHtml}${truncNote}</div>`;
    }

    const shownCount = Math.min(filtered.length, 80);
    const countLabel = `${shownCount}${filtered.length > shownCount ? ` of ${filtered.length}` : ''} shown`;

    root.UI.Calm.Modal.update(CHAR_DB_ID, {
      badge: `${allItems.length} ${allItems.length === 1 ? 'entry' : 'entries'}`,
      bodyHtml,
      footerRightHtml: `
        <span class="calm-m-foot-count calm-num">${_escHtml(countLabel)}</span>
        <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${CHAR_DB_ID}">Done</button>
      `
    });
  }

  function openCharDbModal(opts = {}) {
    if (!isCalmActive()) return false;
    _state.charDb = {
      query: '',
      filter: opts.filter || 'custom',
      expandedKey: ''
    };
    const allItems = _collectCharDbEntries();
    const toolbarHtml = `
      <div class="calm-m-toolbar-top">
        <input type="search" id="calm-chardb-search" class="calm-search-input" placeholder="Search Character DB entries by name, type, or source…" value="" data-input-action="calm-chardb:search" />
      </div>
      <div class="calm-m-toolbar-filters">${_buildCharDbFilterTrack(allItems, _state.charDb.filter)}</div>
    `;
    root.UI.Calm.Modal.open({
      id: CHAR_DB_ID,
      size: 'lg',
      icon: '📦',
      title: 'Character DB',
      badge: `${allItems.length} ${allItems.length === 1 ? 'entry' : 'entries'}`,
      toolbarHtml,
      bodyHtml: '<div class="calm-modal-scroll">Loading…</div>',
      footerLeftHtml: `
        <button type="button" class="calm-m-btn" data-action="calm-chardb:back-settings">← Settings</button>
        <button type="button" class="calm-m-btn calm-m-btn-ghost" data-action="calm-chardb:new">⚒️ + New in Rule Crafter</button>
      `,
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${CHAR_DB_ID}">Done</button>`
    });
    _renderCharDbBodyAndFooter();
    return true;
  }

  function refreshCharDbModal() {
    if (isOpen(CHAR_DB_ID)) _renderCharDbBodyAndFooter();
  }

  // ===========================================================================
  // 14. SPELL SLOTS & SUBSYSTEM POOLS MANAGER (`md` 560px)
  // ===========================================================================
  function _commitSlotSubsystemMutation() {
    if (root.CharStore && typeof root.CharStore.recompute === 'function') {
      root.CharStore.recompute();
    }
    if (typeof root.saveStateToStorage === 'function') {
      root.saveStateToStorage(false);
    }
    if (root.CharStore && typeof root.CharStore.notifyRegions === 'function') {
      root.CharStore.notifyRegions();
    }
    if (root.Sheet?.prep?.scheduleRender) root.Sheet.prep.scheduleRender();
    if (root.Sheet?.play?.scheduleRender) root.Sheet.play.scheduleRender();
    refreshSpellSlotsModal();
  }

  function _renderSpellSlotsModalBody() {
    const doc = _getDoc();
    const cb = _bridges.combat || null;
    if (!doc || !cb || typeof cb.getAvailableSpellSlotSources !== 'function') return;

    const sheet = root.CharStore?.getSheet?.() || {};
    const sub = sheet.subsystems || {};
    const initInfo = typeof cb.getInitiatorInfo === 'function'
      ? cb.getInitiatorInfo()
      : { adeptClass: 'Martial Adept', il: 0, maxReadied: 3, maxKnownManeuvers: 3, maxKnownStances: 1 };

    const shortLabelMap = {
      spontaneous: 'Spontaneous',
      prepared: 'Prepared',
      divine: 'Divine',
      martial: 'Martial'
    };
    const baseSources = (cb.getAvailableSpellSlotSources() || []).map(src => ({
      ...src,
      shortLabel: shortLabelMap[src.key] || src.shortLabel || src.label
    }));
    const allSources = [
      ...baseSources,
      { key: 'psionics', icon: '🧠', shortLabel: 'Psionics', label: 'Psionics Power Points' },
      { key: 'incarnum', icon: '💠', shortLabel: 'Incarnum', label: 'Incarnum Essentia & Binds' },
      { key: 'pact', icon: '🕯️', shortLabel: 'Pact', label: 'Pact Magic Vestiges' }
    ].map(src => {
      let isOwned = false;
      if (src.key === 'spontaneous') {
        isOwned = (Array.isArray(src.slots) && src.slots.some(s => (Number(s?.daily) || 0) > 0))
          || (Array.isArray(doc.spellcasting?.knownSpells) && doc.spellcasting.knownSpells.length > 0);
      } else if (src.key === 'prepared') {
        isOwned = (Array.isArray(src.slots) && src.slots.some(s => (Number(s?.daily) || 0) > 0))
          || (Array.isArray(doc.spellcasting?.preparedSpells) && doc.spellcasting.preparedSpells.length > 0)
          || (Array.isArray(doc.spellcasting?.spellbook) && doc.spellcasting.spellbook.length > 0);
      } else if (src.key === 'divine') {
        isOwned = (Array.isArray(src.slots) && src.slots.some(s => (Number(s?.daily) || 0) > 0))
          || (Array.isArray(doc.spellcasting?.divineSpells) && doc.spellcasting.divineSpells.length > 0);
      } else if (src.key === 'martial') {
        isOwned = (Number(initInfo.il) || 0) > 0
          || (Array.isArray(doc.tomeOfBattle?.maneuversKnown) && doc.tomeOfBattle.maneuversKnown.length > 0)
          || (Array.isArray(doc.tomeOfBattle?.readiedManeuvers) && doc.tomeOfBattle.readiedManeuvers.length > 0)
          || (Number(doc.tomeOfBattle?.dmReadiedBonus) || 0) !== 0;
      } else if (src.key === 'psionics') {
        isOwned = (Number(sub.psionics?.manifesterLevel) || 0) > 0
          || (Number(sub.psionics?.maxPP) || 0) > 0
          || (Array.isArray(doc.psionics?.powers) && doc.psionics.powers.length > 0)
          || (Number(doc.psionics?.dmBonusPP) || 0) !== 0;
      } else if (src.key === 'incarnum') {
        isOwned = (Number(sub.incarnum?.meldshaperLevel) || 0) > 0
          || (Number(sub.incarnum?.essentiaPool) || 0) > 0
          || (Array.isArray(doc.incarnum?.soulmelds) && doc.incarnum.soulmelds.length > 0)
          || (Number(doc.incarnum?.dmBonusEssentia) || 0) !== 0
          || (Number(doc.incarnum?.dmBonusSoulmelds) || 0) !== 0
          || (Number(doc.incarnum?.dmBonusBinds) || 0) !== 0;
      } else if (src.key === 'pact') {
        isOwned = (Number(sub.pact?.effectiveBinderLevel) || 0) > 0
          || (Number(sub.pact?.maxVestiges) || 0) > 0
          || (Array.isArray(doc.pactMagic?.vestiges) && doc.pactMagic.vestiges.length > 0)
          || (Number(doc.pactMagic?.dmBonusVestiges) || 0) !== 0;
      }
      return { ...src, isOwned };
    });

    const requestedKey = _state.slots.sourceKey ? String(_state.slots.sourceKey) : '';
    let visibleSources = _state.slots.showAll
      ? allSources
      : allSources.filter(s => s.isOwned || (requestedKey && s.key === requestedKey));
    if (!visibleSources.length) visibleSources = allSources.slice(0, 4);

    const activeSrc = (requestedKey && visibleSources.find(s => s.key === requestedKey)) || visibleSources[0];
    _state.slots.sourceKey = activeSrc.key;

    const toolbarItems = visibleSources.map(s => ({ val: s.key, label: `${s.icon || '✨'} ${s.shortLabel || s.label}` }));
    const toolbarHtml = visibleSources.length > 1
      ? `<div class="calm-m-toolbar-filters">${_renderSegTrack('calm-slots:source', toolbarItems, activeSrc.key, 'source')}</div>`
      : '';
    const footerLeftHtml = `<button type="button" class="calm-m-btn" data-action="calm-slots:toggle-all">${_state.slots.showAll ? 'Show Active Only' : _escHtml(`All Pools (${allSources.length})`)}</button>`;

    let bodyInner = '';
    if (activeSrc.key === 'psionics') {
      const psi = sub.psionics || {};
      const ml = Number(psi.manifesterLevel) || 0;
      const maxPP = Number(psi.maxPP) || 0;
      const curPP = psi.currentPP !== undefined ? Number(psi.currentPP) : maxPP;
      const dmPP = Number(doc.psionics?.dmBonusPP) || 0;
      bodyInner = `
        <div class="calm-slots-stack">
          <div class="calm-slot-mgr-row">
            <div class="calm-slot-mgr-info">
              <strong>Power Points (PP)</strong>
              <span class="calm-muted calm-num">ML ${_escHtml(ml)}${dmPP !== 0 ? ` · ${_escHtml(dmPP > 0 ? `+${dmPP}` : dmPP)} DM Bonus` : ''}</span>
            </div>
            <div class="calm-slot-mgr-controls">
              <div class="calm-slot-mgr-grp calm-num">
                <span class="calm-slot-mgr-lbl">DM Pool</span>
                <button type="button" class="calm-m-btn" data-action="calm-slots:subsys-delta" data-sys="psionics" data-field="dmBonusPP" data-delta="-5">−5</button>
                <button type="button" class="calm-m-btn" data-action="calm-slots:subsys-delta" data-sys="psionics" data-field="dmBonusPP" data-delta="-1">−1</button>
                <span class="calm-slot-mgr-val">${_escHtml(curPP)} / ${_escHtml(maxPP)}</span>
                <button type="button" class="calm-m-btn" data-action="calm-slots:subsys-delta" data-sys="psionics" data-field="dmBonusPP" data-delta="1">+1</button>
                <button type="button" class="calm-m-btn" data-action="calm-slots:subsys-delta" data-sys="psionics" data-field="dmBonusPP" data-delta="5">+5 DM</button>
              </div>
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;padding-top:4px;">
            <button type="button" class="calm-m-btn" data-action="calm-slots:restore-pp">🔄 Restore Full PP</button>
          </div>
        </div>
      `;
    } else if (activeSrc.key === 'incarnum') {
      const inc = sub.incarnum || {};
      const essPool = Number(inc.essentiaPool) || 0;
      const availEss = Number(inc.availableEssentia ?? essPool) || 0;
      const maxSoulmelds = Number(inc.maxSoulmelds) || 0;
      const shapedCount = Array.isArray(doc.incarnum?.soulmelds) ? doc.incarnum.soulmelds.filter(s => s && s.shaped !== false).length : 0;
      const maxBinds = Number(inc.maxChakraBinds) || 0;
      const dmEss = Number(doc.incarnum?.dmBonusEssentia) || 0;
      const dmSm = Number(doc.incarnum?.dmBonusSoulmelds) || 0;
      const dmBinds = Number(doc.incarnum?.dmBonusBinds) || 0;
      bodyInner = `
        <div class="calm-slots-stack">
          <div class="calm-slot-mgr-row">
            <div class="calm-slot-mgr-info">
              <strong>Essentia Pool</strong>
              <span class="calm-muted calm-num">${_escHtml(availEss)} avail / ${_escHtml(essPool)} total${dmEss !== 0 ? ` · ${_escHtml(dmEss > 0 ? `+${dmEss}` : dmEss)} DM` : ''}</span>
            </div>
            <div class="calm-slot-mgr-grp calm-num">
              <button type="button" class="calm-m-btn" data-action="calm-slots:subsys-delta" data-sys="incarnum" data-field="dmBonusEssentia" data-delta="-1">−1</button>
              <span class="calm-slot-mgr-val">${_escHtml(essPool)}</span>
              <button type="button" class="calm-m-btn" data-action="calm-slots:subsys-delta" data-sys="incarnum" data-field="dmBonusEssentia" data-delta="1">+1 DM</button>
            </div>
          </div>
          <div class="calm-slot-mgr-row">
            <div class="calm-slot-mgr-info">
              <strong>Max Soulmelds</strong>
              <span class="calm-muted calm-num">${dmSm !== 0 ? `${_escHtml(dmSm > 0 ? `+${dmSm}` : dmSm)} DM Bonus` : 'Standard'}</span>
            </div>
            <div class="calm-slot-mgr-grp calm-num">
              <button type="button" class="calm-m-btn" data-action="calm-slots:subsys-delta" data-sys="incarnum" data-field="dmBonusSoulmelds" data-delta="-1">−1</button>
              <span class="calm-slot-mgr-val">${_escHtml(shapedCount)} / ${_escHtml(maxSoulmelds)}</span>
              <button type="button" class="calm-m-btn" data-action="calm-slots:subsys-delta" data-sys="incarnum" data-field="dmBonusSoulmelds" data-delta="1">+1 DM</button>
            </div>
          </div>
          <div class="calm-slot-mgr-row">
            <div class="calm-slot-mgr-info">
              <strong>Max Chakra Binds</strong>
              <span class="calm-muted calm-num">${dmBinds !== 0 ? `${_escHtml(dmBinds > 0 ? `+${dmBinds}` : dmBinds)} DM Bonus` : 'Standard'}</span>
            </div>
            <div class="calm-slot-mgr-grp calm-num">
              <button type="button" class="calm-m-btn" data-action="calm-slots:subsys-delta" data-sys="incarnum" data-field="dmBonusBinds" data-delta="-1">−1</button>
              <span class="calm-slot-mgr-val">${_escHtml(maxBinds)}</span>
              <button type="button" class="calm-m-btn" data-action="calm-slots:subsys-delta" data-sys="incarnum" data-field="dmBonusBinds" data-delta="1">+1 DM</button>
            </div>
          </div>
        </div>
      `;
    } else if (activeSrc.key === 'pact') {
      const pact = sub.pact || {};
      const ebl = Number(pact.effectiveBinderLevel) || 0;
      const maxVestiges = Number(pact.maxVestiges) || 0;
      const maxVLvl = Number(pact.maxVestigeLevel) || 0;
      const boundCount = Array.isArray(doc.pactMagic?.vestiges) ? doc.pactMagic.vestiges.filter(v => v && v.active !== false).length : 0;
      const dmVest = Number(doc.pactMagic?.dmBonusVestiges) || 0;
      bodyInner = `
        <div class="calm-slots-stack">
          <div class="calm-slot-mgr-row">
            <div class="calm-slot-mgr-info">
              <strong>Max Bound Vestiges</strong>
              <span class="calm-muted calm-num">EBL ${_escHtml(ebl)} · Max Vestige Lv ${_escHtml(maxVLvl)}${dmVest !== 0 ? ` · ${_escHtml(dmVest > 0 ? `+${dmVest}` : dmVest)} DM` : ''}</span>
            </div>
            <div class="calm-slot-mgr-grp calm-num">
              <button type="button" class="calm-m-btn" data-action="calm-slots:subsys-delta" data-sys="pact" data-field="dmBonusVestiges" data-delta="-1">−1</button>
              <span class="calm-slot-mgr-val">${_escHtml(boundCount)} / ${_escHtml(maxVestiges)}</span>
              <button type="button" class="calm-m-btn" data-action="calm-slots:subsys-delta" data-sys="pact" data-field="dmBonusVestiges" data-delta="1">+1 DM</button>
            </div>
          </div>
        </div>
      `;
    } else if (activeSrc.key === 'martial') {
      const tob = doc.tomeOfBattle || {};
      const readied = Array.isArray(tob.readiedManeuvers) ? tob.readiedManeuvers : [];
      const maneuvers = Array.isArray(tob.maneuversKnown) ? tob.maneuversKnown : [];
      const stances = Array.isArray(tob.stancesKnown) ? tob.stancesKnown : [];
      const maxReadied = initInfo.maxReadied || 3;
      bodyInner = `
        <div class="calm-slots-stack">
          <div class="calm-slot-mgr-row">
            <div class="calm-slot-mgr-info">
              <strong>Readied Maneuver Capacity</strong>
              <span class="calm-muted calm-num">${_escHtml(initInfo.adeptClass || 'Martial Adept')} · IL ${_escHtml(initInfo.il || 0)}${initInfo.dmReadiedBonus ? ` · +${_escHtml(initInfo.dmReadiedBonus)} DM` : ''}</span>
            </div>
            <div class="calm-slot-mgr-grp calm-num">
              <button type="button" class="calm-m-btn" data-action="combat:modify-martial-readied-quota" data-delta="-1">−1</button>
              <span class="calm-slot-mgr-val">${_escHtml(readied.length)} / ${_escHtml(maxReadied)}</span>
              <button type="button" class="calm-m-btn" data-action="combat:modify-martial-readied-quota" data-delta="1">+1 DM</button>
            </div>
          </div>
          <div class="calm-slot-mgr-row">
            <div class="calm-slot-mgr-info">
              <strong>Maneuvers Known Quota</strong>
              <span class="calm-muted calm-num">${initInfo.dmKnownBonus ? `+${_escHtml(initInfo.dmKnownBonus)} DM` : 'Standard'}</span>
            </div>
            <div class="calm-slot-mgr-grp calm-num">
              <button type="button" class="calm-m-btn" data-action="combat:modify-martial-known-quota" data-type="maneuver" data-delta="-1">−1</button>
              <span class="calm-slot-mgr-val">${_escHtml(maneuvers.length)} / ${_escHtml(initInfo.maxKnownManeuvers || 0)}</span>
              <button type="button" class="calm-m-btn" data-action="combat:modify-martial-known-quota" data-type="maneuver" data-delta="1">+1 DM</button>
            </div>
          </div>
          <div class="calm-slot-mgr-row">
            <div class="calm-slot-mgr-info">
              <strong>Stances Known Quota</strong>
              <span class="calm-muted calm-num">${initInfo.dmStanceBonus ? `+${_escHtml(initInfo.dmStanceBonus)} DM` : 'Standard'}</span>
            </div>
            <div class="calm-slot-mgr-grp calm-num">
              <button type="button" class="calm-m-btn" data-action="combat:modify-martial-known-quota" data-type="stance" data-delta="-1">−1</button>
              <span class="calm-slot-mgr-val">${_escHtml(stances.length)} / ${_escHtml(initInfo.maxKnownStances || 0)}</span>
              <button type="button" class="calm-m-btn" data-action="combat:modify-martial-known-quota" data-type="stance" data-delta="1">+1 DM</button>
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;padding-top:4px;">
            <button type="button" class="calm-m-btn" data-action="combat:recover-all-maneuvers-modal">🔄 Recover All Maneuvers</button>
          </div>
        </div>
      `;
    } else {
      const slots = Array.isArray(activeSrc.slots) ? activeSrc.slots : [];
      const isSpont = activeSrc.key === 'spontaneous' && typeof cb.getSpellsKnownQuota === 'function';
      const rows = [];
      for (let lvl = 0; lvl <= 11; lvl++) {
        const s = slots.find(item => item && Number(item.level) === lvl);
        const daily = s ? (Number(s.daily) || 0) : 0;
        const used = s ? (Number(s.used) || 0) : 0;
        const rem = Math.max(0, daily - used);
        const dmBonus = s ? (Number(s.dmBonus) || 0) : 0;
        const lvlShort = lvl === 0 ? 'Lv 0' : `Lv ${lvl}`;
        const lvlSub = lvl === 0 ? 'Cantrips' : (lvl >= 10 ? 'Epic' : '');

        if (daily > 0) {
          let knownCellHtml = '';
          if (isSpont) {
            const curKnown = (doc.spellcasting?.knownSpells || []).filter(sp => Number(sp?.level) === lvl).length;
            const quota = s.known !== undefined ? s.known : cb.getSpellsKnownQuota(lvl);
            knownCellHtml = `
              <div class="calm-slot-tbl-known">
                <span class="calm-slot-mob-lbl">Known</span>
                <div class="calm-slot-mgr-grp calm-num">
                  <button type="button" class="calm-m-btn calm-slot-btn" data-action="combat:modify-spells-known-quota" data-level="${lvl}" data-delta="-1" title="Decrease Spells Known Quota">−1</button>
                  <span class="calm-slot-mgr-val">${_escHtml(curKnown)} / ${_escHtml(quota)}</span>
                  <button type="button" class="calm-m-btn calm-slot-btn" data-action="combat:modify-spells-known-quota" data-level="${lvl}" data-delta="1" title="Increase Spells Known Quota">+1</button>
                </div>
              </div>
            `;
          }
          rows.push(`
            <div class="calm-slot-tbl-row${isSpont ? ' has-known' : ''}">
              <div class="calm-slot-tbl-lvl">
                <div class="calm-slot-lvl-line">
                  <strong class="calm-num">${_escHtml(lvlShort)}</strong>
                  ${lvlSub ? `<span class="calm-muted calm-slot-lvl-sub">${_escHtml(lvlSub)}</span>` : ''}
                </div>
                ${dmBonus > 0 ? `<span class="calm-slot-dm-tag calm-num">+${_escHtml(dmBonus)} DM</span>` : ''}
              </div>
              <div class="calm-slot-tbl-slots">
                <span class="calm-slot-mob-lbl">Daily Slots</span>
                <div class="calm-slot-mgr-grp calm-num">
                  <button type="button" class="calm-m-btn calm-slot-btn" data-action="combat:modify-spell-slot-used" data-level="${lvl}" data-delta="1" data-source-key="${_escAttr(activeSrc.key)}" title="Spend 1 Slot">−1</button>
                  <span class="calm-slot-mgr-val">${_escHtml(rem)} / ${_escHtml(daily)}</span>
                  <button type="button" class="calm-m-btn calm-slot-btn" data-action="combat:modify-spell-slot-used" data-level="${lvl}" data-delta="-1" data-source-key="${_escAttr(activeSrc.key)}" title="Restore 1 Slot (+1 DM Slot if full)">+1</button>
                  <span class="calm-slot-div" aria-hidden="true"></span>
                  <button type="button" class="calm-m-btn calm-slot-dm-btn" data-action="combat:modify-spell-slot-daily" data-level="${lvl}" data-delta="1" data-source-key="${_escAttr(activeSrc.key)}" title="Grant +1 DM Bonus Slot">+DM</button>
                  ${dmBonus > 0 ? `<button type="button" class="calm-m-btn calm-slot-del-btn" data-action="combat:revoke-spell-slot-level" data-level="${lvl}" data-source-key="${_escAttr(activeSrc.key)}" title="Clear DM Bonus Slots">🗑️</button>` : ''}
                </div>
              </div>
              ${knownCellHtml}
            </div>
          `);
        } else {
          rows.push(`
            <div class="calm-slot-tbl-row is-locked${isSpont ? ' has-known' : ''}">
              <div class="calm-slot-tbl-lvl">
                <div class="calm-slot-lvl-line">
                  <strong class="calm-num">${_escHtml(lvlShort)}</strong>
                  ${lvlSub ? `<span class="calm-muted calm-slot-lvl-sub">${_escHtml(lvlSub)}</span>` : ''}
                </div>
              </div>
              <div class="calm-slot-tbl-slots">
                <span class="calm-muted calm-num calm-slot-locked-lbl">0 / 0 · Locked</span>
              </div>
              <div class="calm-slot-tbl-unlock">
                <button type="button" class="calm-m-btn calm-slot-dm-btn" data-action="combat:modify-spell-slot-daily" data-level="${lvl}" data-delta="1" data-source-key="${_escAttr(activeSrc.key)}">+ Unlock DM Slot</button>
              </div>
            </div>
          `);
        }
      }
      const headRow = `
        <div class="calm-slot-tbl-head${isSpont ? ' has-known' : ''}">
          <span>Level</span>
          <span>Daily Slots (Rem / Max)</span>
          ${isSpont ? '<span>Spells Known</span>' : ''}
        </div>
      `;
      bodyInner = `<div class="calm-slots-stack">${headRow}${rows.join('')}</div>`;
    }

    root.UI.Calm.Modal.update(SLOTS_ID, {
      toolbarHtml,
      bodyHtml: `<div class="calm-modal-scroll">${bodyInner}</div>`,
      footerLeftHtml
    });
  }

  function refreshSpellSlotsModal() {
    if (isOpen(SLOTS_ID)) _renderSpellSlotsModalBody();
  }

  function openSpellSlotsModal(focusLvl, sourceKey) {
    if (!isCalmActive()) return false;
    _state.slots = {
      sourceKey: sourceKey || '',
      focusLvl,
      showAll: false
    };
    root.UI.Calm.Modal.open({
      id: SLOTS_ID,
      size: 'md',
      icon: '✨',
      title: 'Spell Slots & Pools',
      badge: 'Calm Prep',
      toolbarHtml: '',
      bodyHtml: '<div class="calm-modal-scroll">Loading…</div>',
      footerLeftHtml: '',
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-modal:close" data-modal-id="${SLOTS_ID}">Done</button>`
    });
    _renderSpellSlotsModalBody();
    return true;
  }

  // ===========================================================================
  // 19. ADD BUFF / DEBUFF MODAL (`lg` 760x680)
  // ===========================================================================
  async function _refreshAddBuffSearch() {
    const ib = _bridges.inventory || null;
    if (!ib || typeof ib.searchBuffCandidates !== 'function') return;
    const st = _state.addBuff;
    const list = await ib.searchBuffCandidates(st.query, st.mode === 'debuff', st.cl);
    st.candidates = Array.isArray(list) ? list : [];
    if (isOpen(ADD_BUFF_ID)) _renderAddBuffBodyAndFooter();
  }

  function _selectAddBuffEntry(entry, keepEnergy = false) {
    const ib = _bridges.inventory || null;
    const st = _state.addBuff;
    if (!entry) return;
    st.selectedEntry = JSON.parse(JSON.stringify(entry));
    const entryCh0 = (Array.isArray(entry.choices) && entry.choices.length > 0 && Array.isArray(entry.choices[0].options) && entry.choices[0].options.length > 0)
      ? entry.choices[0]
      : null;
    if (!keepEnergy) {
      st.chosenEnergy = entry.chosenEnergy || entry.chosenOption || entry.choice || (entryCh0 ? entryCh0.options[0] : 'Fire');
    }
    const prev = ib && typeof ib.resolveBuffPreview === 'function'
      ? ib.resolveBuffPreview(st.selectedEntry, st.cl, st.chosenEnergy)
      : null;
    if (prev) {
      if (prev.isCond && st.mode !== 'debuff') st.mode = 'debuff';
      const hasChoice = prev.choices.length > 0;
      st.name = hasChoice ? `${entry.name} (${st.chosenEnergy})` : entry.name;
      st.source = prev.sourceVal || (st.mode === 'debuff' ? 'Condition' : 'Spell');
      st.bonusType = prev.primaryBonusType || (st.mode === 'debuff' ? 'Penalty' : 'Enhancement');
      st.rounds = prev.rounds !== null && prev.rounds !== undefined ? String(prev.rounds) : '';
      st.durationText = prev.durText || '';
      st.notes = prev.cleanDesc || '';
      st.statRows = Array.isArray(prev.statRows) ? prev.statRows.map(r => ({ ...r })) : [];
      st.rollRows = Array.isArray(prev.rollRows) ? prev.rollRows.map(r => ({ ...r })) : [];
      st.defenseRows = Array.isArray(prev.defenseRows) ? prev.defenseRows.map(r => ({ ...r })) : [];
      st.ruleFlags = Object.assign({}, prev.ruleFlags || {});
      st.children = Array.isArray(prev.children) ? prev.children : [];
      st.flagDetails = {
        negativeLevels: st.ruleFlags.negativeLevels ? String(st.ruleFlags.negativeLevels) : '',
        actionRestriction: st.ruleFlags.actionRestriction ? String(st.ruleFlags.actionRestriction) : ''
      };
      if (prev.targetMode === 'weapon' && prev.weapons.length > 0 && !st.targetWeapon) {
        st.targetWeapon = prev.weapons[0].name;
      }
      st.manualEdited = false;
    }
    _renderAddBuffBodyAndFooter();
  }

  function _renderAddBuffBodyAndFooter(opts = {}) {
    const ib = _bridges.inventory || null;
    const st = _state.addBuff;
    const isDebuff = st.mode === 'debuff';
    const meta = ib && typeof ib.getBuffV2Meta === 'function'
      ? ib.getBuffV2Meta()
      : { targetGroups: [], bonusTypes: [], booleanFlags: [], buffQuickPicks: [], debuffQuickPicks: [] };

    let toolbarHtml;
    if (opts && opts.updateToolbar) {
      const modeTrack = _renderSegTrack('calm-buff:mode', [
        { val: 'buff', label: '✨ Buff / Spell' },
        { val: 'debuff', label: '🩸 Debuff / Condition' }
      ], st.mode, 'mode');
      const tabTrack = _renderSegTrack('calm-buff:tab', [
        { val: 'spotlight', label: '🔮 Spotlight & Presets' },
        { val: 'manual', label: '🛠️ Manual V3 Builder' }
      ], st.tab, 'tab');

      toolbarHtml = `
        <div class="calm-m-toolbar-top">
          <input type="search" id="calm-buff-search" class="calm-search-input" placeholder="${isDebuff ? 'Search Sickened, Shaken, Slow, Energy Drain…' : 'Search Haste, Barkskin, Shield of Faith, Heroism…'}" value="${_escAttr(st.query)}" data-input-action="calm-buff:search" data-keydown-action="calm-buff:search-key" />
          <label class="calm-m-pill calm-num" style="gap:5px;">
            <span>CL</span>
            <input type="number" min="1" max="40" value="${_escAttr(st.cl)}" data-input-action="calm-buff:cl" style="width:44px;background:transparent;border:none;color:var(--calm-text);font-weight:800;text-align:center;outline:none;" aria-label="Caster Level" />
          </label>
          <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-buff:ai">${_getRmWizardIcon()}<span>Rule Master</span></button>
        </div>
        <div class="calm-m-toolbar-filters">
          ${modeTrack}
          ${tabTrack}
        </div>
      `;
    }

    let bodyInner = '';
    if (st.tab === 'spotlight') {
      const quickPicks = ib && typeof ib.getBuffPresets === 'function' ? ib.getBuffPresets(isDebuff) : [];
      const quickChipsHtml = quickPicks.map(p => (
        `<button type="button" class="calm-m-btn" style="min-height:26px;padding:2px 9px;font-size:11px;" data-action="calm-buff:quick-pick" data-preset="${_escAttr(p.key)}">${_escHtml(p.label)}</button>`
      )).join('');

      const aiBannerHtml = st.aiStatus
        ? `<div class="calm-m-subbanner" style="margin-bottom:8px;"><span>${_escHtml(st.aiStatus)}</span></div>`
        : '';

      let selectedPreviewHtml = '';
      if (st.selectedEntry) {
        const prev = ib && typeof ib.resolveBuffPreview === 'function'
          ? ib.resolveBuffPreview(st.selectedEntry, st.cl, st.chosenEnergy)
          : null;
        const pillsHtml = (prev?.labels || []).map(l => `<span class="calm-v3-chip">${_escHtml(l)}</span>`).join('');
        const flagPills = [];
        if (prev?.spec?.summaryText && !(prev?.labels?.length)) flagPills.push(`<span class="calm-v3-chip">${_escHtml(prev.spec.summaryText)}</span>`);
        if (prev?.ruleFlags?.actionRestriction) flagPills.push(`<span class="calm-v3-chip">⚠️ ${_escHtml(prev.ruleFlags.actionRestriction)}</span>`);
        if (prev?.ruleFlags?.loseDexToAC) flagPills.push('<span class="calm-v3-chip">Lose DEX to AC</span>');
        if (prev?.ruleFlags?.halfSpeed) flagPills.push('<span class="calm-v3-chip">Half Speed</span>');

        const choicesHtml = prev && prev.choices.length > 0
          ? `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:6px;">
               <span class="calm-muted" style="font-size:11px;font-weight:700;">Option:</span>
               ${prev.choices.map(opt => `<button type="button" class="calm-m-btn${String(st.chosenEnergy).toLowerCase() === String(opt).toLowerCase() ? ' calm-m-btn-primary' : ''}" style="min-height:26px;padding:2px 8px;font-size:11px;" data-action="calm-buff:energy" data-energy="${_escAttr(opt)}">${_escHtml(opt)}</button>`).join('')}
             </div>`
          : '';

        const weaponHtml = prev && prev.targetMode === 'weapon'
          ? `<label class="calm-build-field" style="margin-top:6px;">
               <span>Target Weapon</span>
               <select class="calm-build-select" data-change-action="calm-buff:target-weapon">
                 ${prev.weapons.length > 0
                   ? prev.weapons.map(w => { const sel = st.targetWeapon === w.name ? ' selected' : ''; return `<option value="${_escAttr(w.name)}"${sel}>⚔️ ${_escHtml(w.name)}</option>`; }).join('')
                   : '<option value="">-- No Personal Weapon Equipped --</option>'}
               </select>
             </label>`
          : '';

        selectedPreviewHtml = `
          <div class="calm-set-card" style="margin-bottom:8px;border-color:var(--calm-accent);">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong>✨ ${_escHtml(st.name || st.selectedEntry.name)}</strong>
              <span class="calm-m-pill">${_escHtml(st.selectedEntry._spotlightKind || st.selectedEntry.source || ((typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRulesetDisplayName === 'function') ? RuleEngine.getRulesetDisplayName(typeof character !== 'undefined' ? character : null) : 'SRD 3.5e'))}</span>
            </div>
            ${prev?.cleanDesc ? `<div class="calm-muted" style="font-size:11.5px;margin-top:4px;">${_escHtml(prev.cleanDesc.slice(0, 220))}</div>` : ''}
            <div class="calm-v3-chips" style="margin-top:6px;">${pillsHtml}${flagPills.join('') || (!pillsHtml ? '<span class="calm-muted" style="font-size:11px;">Narrative / custom effect — edit in Manual V3 Builder.</span>' : '')}</div>
            ${choicesHtml}
            ${weaponHtml}
            <div style="display:grid;grid-template-columns:1fr 2fr;gap:8px;margin-top:8px;">
              <label class="calm-build-field">
                <span>Rounds</span>
                <input type="number" min="0" class="calm-build-input calm-num" placeholder="Perm / blank" value="${_escAttr(st.rounds)}" data-input-action="calm-buff:field" data-field="rounds" />
              </label>
              <label class="calm-build-field">
                <span>Duration Text</span>
                <input type="text" class="calm-build-input" placeholder="e.g. 1 min/level" value="${_escAttr(st.durationText)}" data-input-action="calm-buff:field" data-field="durationText" />
              </label>
            </div>
          </div>
        `;
      }

      const candidatesHtml = st.candidates.slice(0, 50).map((cand, idx) => {
        const key = String(cand.id || `${cand.name}:${idx}`);
        const isSel = Boolean(st.selectedEntry && String(st.selectedEntry.id || st.selectedEntry.name) === String(cand.id || cand.name));
        const isExp = st.expandedKey === key;
        const kindLbl = cand._spotlightKind || cand.type || ((typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRulesetDisplayName === 'function') ? RuleEngine.getRulesetDisplayName(typeof character !== 'undefined' ? character : null) : 'SRD 3.5e');
        const desc = _cleanDesc(cand.shortDescription || cand.benefit || cand.description || '');
        return _buildBuildModalRowHtml({
          title: cand.name,
          subtitle: desc || kindLbl,
          metaBadges: [
            { label: kindLbl },
            isSel ? { label: 'Selected', cls: 'is-accent' } : null
          ].filter(Boolean),
          rowAction: 'calm-buff:toggle-expand',
          rowData: { key },
          expanded: isExp,
          detailHtml: isExp ? root.UI.Calm.Modal.buildEntryDetailHtml(cand, isDebuff ? 'condition' : 'spell') : '',
          ctaLabel: isSel ? 'Selected' : 'Select',
          ctaAction: 'calm-buff:pick-entry',
          ctaData: { idx: String(idx) },
          ctaCls: isSel ? 'calm-m-btn-primary' : 'calm-m-btn-row-cta'
        });
      }).join('');

      bodyInner = `
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:6px 0 8px;">
          <span class="calm-muted" style="font-size:11px;font-weight:700;">Quick Picks:</span>
          ${quickChipsHtml}
        </div>
        ${aiBannerHtml}
        ${selectedPreviewHtml}
        ${candidatesHtml || '<div class="calm-m-empty">No matching SRD buffs/conditions. Press Enter or click Rule Master, or switch to Manual V3 Builder.</div>'}
      `;
    } else {
      const sourceOpts = ['Spell', 'Condition', 'Potion', 'Item / Equipment', 'Stance / Maneuver', 'Undead / Monster', 'Class Ability', 'Custom'];
      const btypes = meta.bonusTypes || [];
      const targetOptsHtml = (selectedTarget) => (meta.targetGroups || []).map(grp => `
        <optgroup label="${_escAttr(grp.group)}">
          ${(grp.options || []).map(opt => `<option value="${_escAttr(opt.value)}"${opt.value === selectedTarget ? ' selected' : ''}>${_escHtml(opt.label)}</option>`).join('')}
        </optgroup>
      `).join('');
      const btypeOptsHtml = (selectedType) => btypes.map(t => `<option value="${_escAttr(t.value)}"${t.value === String(selectedType || '').toLowerCase() ? ' selected' : ''}>${_escHtml(t.label)}</option>`).join('');

      const condOptsList = [
        '', 'vs. Evil', 'vs. Good', 'vs. Chaos', 'vs. Law',
        'vs. Magic', 'vs. Spells & SLAs', 'vs. Poison', 'vs. Fear', 'vs. Mind-Affecting',
        'While Flanking', 'While Charging', 'While Raging', 'Melee Only', 'Ranged Only'
      ];
      const condOptsHtml = (selectedCond) => {
        const cur = String(selectedCond || '').trim();
        const optsArr = cur && !condOptsList.includes(cur) ? [cur, ...condOptsList] : condOptsList;
        return optsArr.map(c => `<option value="${_escAttr(c)}"${c === cur ? ' selected' : ''}>${_escHtml(c || 'Always On')}</option>`).join('');
      };

      const rowsHtml = st.statRows.map((m, idx) => `
        <div class="calm-buff-v3-row">
          <select class="calm-build-select" data-change-action="calm-buff:row-change" data-idx="${idx}" data-field="target">${targetOptsHtml(m.target)}</select>
          <input type="text" class="calm-build-input calm-num" value="${_escAttr(m.formula !== undefined && m.formula !== '' ? m.formula : (m.value ?? ''))}" placeholder="+2 or @cl" data-input-action="calm-buff:row-change" data-idx="${idx}" data-field="formula" />
          <select class="calm-build-select" data-change-action="calm-buff:row-change" data-idx="${idx}" data-field="type">${btypeOptsHtml(m.type)}</select>
          <select class="calm-build-select" data-change-action="calm-buff:row-change" data-idx="${idx}" data-field="condition">${condOptsHtml(m.condition)}</select>
          <button type="button" class="calm-m-btn calm-m-btn-danger" style="min-height:28px;padding:2px 8px;" data-action="calm-buff:remove-row" data-idx="${idx}" title="Remove row">✕</button>
        </div>
      `).join('');

      const rollKinds = ['Damage', 'Temp HP', 'Healing'];
      const dmgTypes = ['', 'Fire', 'Cold', 'Acid', 'Electricity', 'Sonic', 'Force', 'Positive', 'Negative', 'Slashing', 'Piercing', 'Bludgeoning', 'Untyped'];
      const rollRowsHtml = (st.rollRows || []).map((r, idx) => `
        <div class="calm-buff-v3-roll-row">
          <select class="calm-build-select" data-change-action="calm-buff:roll-change" data-idx="${idx}" data-field="kind">
            ${rollKinds.map(k => `<option value="${_escAttr(k)}"${r.kind === k ? ' selected' : ''}>${_escHtml(k)}</option>`).join('')}
          </select>
          <input type="text" class="calm-build-input calm-num" value="${_escAttr(r.dice || '')}" placeholder="e.g. 1d6 or 1d8+@cl" data-input-action="calm-buff:roll-change" data-idx="${idx}" data-field="dice" />
          ${r.kind === 'Damage'
            ? `<select class="calm-build-select" data-change-action="calm-buff:roll-change" data-idx="${idx}" data-field="dmgType">${dmgTypes.map(dt => `<option value="${_escAttr(dt)}"${(r.dmgType || '') === dt ? ' selected' : ''}>${_escHtml(dt || 'Any Type')}</option>`).join('')}</select>`
            : '<span class="calm-muted" style="font-size:11px;padding:0 6px;">Evaluated on activate</span>'}
          <button type="button" class="calm-m-btn calm-m-btn-danger" style="min-height:28px;padding:2px 8px;" data-action="calm-buff:remove-roll" data-idx="${idx}" title="Remove roll">✕</button>
        </div>
      `).join('');

      const defModes = ['DR', 'Energy Resistance', 'Immunity', 'Spell Resistance', 'Concealment %', 'Sense / Movement'];
      const defenseRowsHtml = (st.defenseRows || []).map((d, idx) => `
        <div class="calm-buff-v3-def-row">
          <select class="calm-build-select" data-change-action="calm-buff:defense-change" data-idx="${idx}" data-field="mode">
            ${defModes.map(dm => `<option value="${_escAttr(dm)}"${d.mode === dm ? ' selected' : ''}>${_escHtml(dm)}</option>`).join('')}
          </select>
          ${d.mode === 'Immunity'
            ? '<span class="calm-muted" style="font-size:11px;padding:0 6px;">Full Immune</span>'
            : `<input type="text" class="calm-build-input calm-num" value="${_escAttr(d.value ?? '')}" placeholder="${d.mode === 'Concealment %' ? '20 / 50' : (d.mode === 'Sense / Movement' ? '60 (ft.)' : 'Amount / @cl')}" data-input-action="calm-buff:defense-change" data-idx="${idx}" data-field="value" />`}
          ${(d.mode === 'Spell Resistance' || d.mode === 'Concealment %')
            ? '<span class="calm-muted" style="font-size:11px;padding:0 6px;">—</span>'
            : `<input type="text" class="calm-build-input" value="${_escAttr(d.what || '')}" placeholder="${d.mode === 'DR' ? 'magic / adamantine / -' : (d.mode === 'Energy Resistance' ? 'Fire / Acid / Cold' : (d.mode === 'Sense / Movement' ? 'Darkvision / Blindsense' : 'Fear / Poison / Acid'))}" data-input-action="calm-buff:defense-change" data-idx="${idx}" data-field="what" />`}
          <button type="button" class="calm-m-btn calm-m-btn-danger" style="min-height:28px;padding:2px 8px;" data-action="calm-buff:remove-defense" data-idx="${idx}" title="Remove defense">✕</button>
        </div>
      `).join('');

      bodyInner = `
        <div class="calm-build-rules-form" style="padding:8px 0;">
          <div class="calm-buff-v3-meta">
            <label class="calm-build-field">
              <span>${isDebuff ? 'Debuff / Condition Name *' : 'Buff / Effect Name *'}</span>
              <input type="text" class="calm-build-input" placeholder="e.g. Heroism, Blessed Aim…" value="${_escAttr(st.name)}" data-input-action="calm-buff:field" data-field="name" />
            </label>
            <label class="calm-build-field">
              <span>Source</span>
              <select class="calm-build-select" data-change-action="calm-buff:field" data-field="source">
                ${sourceOpts.map(s => `<option value="${_escAttr(s)}"${st.source === s ? ' selected' : ''}>${_escHtml(s)}</option>`).join('')}
              </select>
            </label>
            <label class="calm-build-field">
              <span>Bonus Type</span>
              <select class="calm-build-select" data-change-action="calm-buff:field" data-field="bonusType">
                ${btypes.map(b => { const sel = (st.bonusType.toLowerCase() === b.value || st.bonusType === b.label) ? ' selected' : ''; return `<option value="${_escAttr(b.label)}"${sel}>${_escHtml(b.label)}</option>`; }).join('')}
              </select>
            </label>
          </div>

          <div style="display:grid;grid-template-columns:1fr 2fr;gap:8px;">
            <label class="calm-build-field">
              <span>Rounds</span>
              <input type="number" min="0" class="calm-build-input calm-num" placeholder="Blank = Perm" value="${_escAttr(st.rounds)}" data-input-action="calm-buff:field" data-field="rounds" />
            </label>
            <label class="calm-build-field">
              <span>Duration Text</span>
              <input type="text" class="calm-build-input" placeholder="e.g. 10 min/level" value="${_escAttr(st.durationText)}" data-input-action="calm-buff:field" data-field="durationText" />
            </label>
          </div>

          <div class="calm-set-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;">
              <strong>📊 Stat Modifiers</strong>
              <button type="button" class="calm-m-btn" data-action="calm-buff:add-row">+ Add Stat</button>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              ${rowsHtml || '<div class="calm-muted" style="font-size:11.5px;">No V3 stat modifiers yet. Click + Add Stat.</div>'}
            </div>
          </div>

          <div class="calm-set-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;">
              <strong>💥 Roll / Damage / Temp HP</strong>
              <button type="button" class="calm-m-btn" data-action="calm-buff:add-roll">+ Add Roll</button>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              ${rollRowsHtml || '<div class="calm-muted" style="font-size:11.5px;">Optional extra damage dice, Temp HP, or Healing roll.</div>'}
            </div>
          </div>

          <div class="calm-set-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;">
              <strong>🛡️ Defenses &amp; Senses</strong>
              <button type="button" class="calm-m-btn" data-action="calm-buff:add-defense">+ Add Defense</button>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              ${defenseRowsHtml || '<div class="calm-muted" style="font-size:11.5px;">Optional DR, Energy Resistance, Immunity, SR, Concealment %, or Sense.</div>'}
            </div>
          </div>

          <div class="calm-set-card">
            <strong style="display:block;margin-bottom:6px;">🔀 Rule Switches &amp; Restrictions</strong>
            <div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:8px;">
              ${(meta.booleanFlags || []).map(f => {
                const on = Boolean(st.ruleFlags && st.ruleFlags[f.key]);
                return `<button type="button" class="calm-m-btn${on ? ' calm-m-btn-primary' : ''}" style="min-height:26px;padding:2px 8px;font-size:11px;" data-action="calm-buff:toggle-flag" data-flag-key="${_escAttr(f.key)}">${_escHtml(f.label)}</button>`;
              }).join('')}
            </div>
            <div style="display:grid;grid-template-columns:130px 1fr;gap:6px;">
              <label class="calm-build-field"><span>Negative Levels</span><input type="number" class="calm-build-input calm-num" placeholder="0" value="${_escAttr(st.flagDetails.negativeLevels)}" data-input-action="calm-buff:flag-detail" data-fkey="negativeLevels" /></label>
              <label class="calm-build-field"><span>Action Restriction</span><input type="text" class="calm-build-input" placeholder="e.g. Cannot Run or Charge" value="${_escAttr(st.flagDetails.actionRestriction)}" data-input-action="calm-buff:flag-detail" data-fkey="actionRestriction" /></label>
            </div>
          </div>

          <label class="calm-build-field">
            <span>Notes / Description</span>
            <textarea class="calm-build-input" rows="2" style="height:auto;padding:6px 8px;" placeholder="Effect summary or house-rule notes…" data-input-action="calm-buff:field" data-field="notes">${_escHtml(st.notes)}</textarea>
          </label>
          <label class="calm-build-check"><input type="checkbox"${st.saveToDb ? ' checked' : ''} data-change-action="calm-buff:field" data-field="saveToDb" /><span>Save custom buff to Character DB</span></label>
        </div>
      `;
    }

    const crafterBtnHtml = st.tab === 'manual'
      ? '<button type="button" class="calm-m-btn" data-action="calm-buff:open-crafter" title="Edit complex triggers or nested blocks in full Rule Crafter">🧱 Open in Rule Crafter</button>'
      : '';
    const patch = {
      badge: isDebuff ? 'Debuff' : 'Buff',
      bodyHtml: `<div class="calm-modal-scroll">${bodyInner}</div>`,
      footerLeftHtml: `<button type="button" class="calm-m-btn" data-action="calm-modal:close" data-modal-id="${ADD_BUFF_ID}">Cancel</button>${crafterBtnHtml}`,
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-buff:save">${isDebuff ? '🩸 Apply Debuff' : '✨ Activate Buff'}</button>`
    };
    if (toolbarHtml !== undefined) patch.toolbarHtml = toolbarHtml;
    root.UI.Calm.Modal.update(ADD_BUFF_ID, patch);
  }

  function openAddBuffModal(opts = null) {
    if (!isCalmActive()) return false;
    const doc = _getDoc();
    const defCl = Math.max(1, Number(doc?.level) || 6);
    _state.addBuff = {
      mode: opts?.mode === 'debuff' ? 'debuff' : 'buff',
      tab: 'spotlight',
      cl: defCl,
      query: '',
      candidates: [],
      expandedKey: '',
      selectedEntry: null,
      chosenEnergy: 'Fire',
      targetWeapon: '',
      manualEdited: false,
      aiStatus: '',
      aiTone: 'info',
      name: '',
      source: opts?.mode === 'debuff' ? 'Condition' : 'Spell',
      bonusType: opts?.mode === 'debuff' ? 'Penalty' : 'Enhancement',
      rounds: '10',
      durationText: '1 min/level',
      notes: '',
      saveToDb: true,
      statRows: [],
      rollRows: [],
      defenseRows: [],
      ruleFlags: {},
      flagDetails: { negativeLevels: '', actionRestriction: '' },
      children: []
    };

    root.UI.Calm.Modal.open({
      id: ADD_BUFF_ID,
      size: 'lg',
      icon: '✨',
      title: 'Add Buff / Debuff',
      badge: 'Buff',
      toolbarHtml: '',
      bodyHtml: '<div class="calm-modal-scroll"><div class="calm-m-empty">Loading buffs…</div></div>',
      footerLeftHtml: '',
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-buff:save">✨ Activate Buff</button>`
    });
    _renderAddBuffBodyAndFooter({ updateToolbar: true });
    _refreshAddBuffSearch();
    return true;
  }

  // ===========================================================================
  // 20. PERIODIC HP (DoT / HoT / REGEN) MODAL (`md` 560px)
  // ===========================================================================
  function _renderPeriodicHpBodyAndFooter() {
    const hb = _bridges.hud || null;
    const st = _state.periodicHp;
    const isDmg = st.mode === 'damage';
    const presetsMap = (hb && typeof hb.getPeriodicPresets === 'function' ? hb.getPeriodicPresets() : null) || { damage: [], heal: [] };
    const presets = presetsMap[st.mode] || [];
    const activeList = (hb && typeof hb.getActivePeriodicEffects === 'function' ? hb.getActivePeriodicEffects() : []) || [];

    const modeTrack = _renderSegTrack('calm-per:mode', [
      { val: 'damage', label: '🩸 Damage (DoT)' },
      { val: 'heal', label: '💖 Healing / Regen (HoT)' }
    ], st.mode, 'mode');

    const presetsHtml = presets.map((p, idx) => {
      const durLbl = p.infinite ? '∞' : `${p.rounds}rd`;
      const sign = isDmg ? '-' : '+';
      return `<button type="button" class="calm-m-btn" style="min-height:28px;padding:3px 9px;font-size:11px;" data-action="calm-per:preset" data-idx="${idx}">${_escHtml(p.icon || '')} ${_escHtml(p.name)} <span class="calm-muted calm-num">(${sign}${_escHtml(p.amount)}/${durLbl})</span></button>`;
    }).join('');

    const activeHtml = activeList.length === 0
      ? '<div class="calm-muted" style="font-size:11.5px;text-align:center;padding:8px;">No active periodic HP effects.</div>'
      : activeList.map(eff => {
          const effDmg = eff.type === 'damage';
          const rate = `${effDmg ? '-' : '+'}${eff.amount} HP/rd`;
          const dur = eff.roundsLeft !== null && eff.roundsLeft !== undefined ? `${eff.roundsLeft} rds left` : 'Permanent';
          return `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border-radius:7px;background:var(--calm-inset);border:1px solid var(--calm-border);font-size:12px;">
              <div style="min-width:0;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span>${effDmg ? '🩸' : '💖'}</span>
                <strong>${_escHtml(eff.name)}</strong>
                <span class="calm-num">${_escHtml(rate)}</span>
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                <span class="calm-m-pill calm-num">${_escHtml(dur)}</span>
                <button type="button" class="calm-m-btn calm-m-btn-danger" style="min-height:26px;padding:2px 8px;" data-action="calm-per:remove" data-eff-id="${_escAttr(eff.id)}" title="Remove">✕</button>
              </div>
            </div>
          `;
        }).join('');

    const bodyHtml = `
      <div class="calm-modal-scroll">
        <div class="calm-build-rules-form" style="padding:8px 0;">
          <div>
            <span class="calm-muted" style="font-size:11px;font-weight:700;display:block;margin-bottom:5px;">Quick Presets</span>
            <div style="display:flex;flex-wrap:wrap;gap:5px;">${presetsHtml}</div>
          </div>
          <label class="calm-build-field">
            <span>Effect Name</span>
            <input type="text" id="calm-per-name" class="calm-build-input" placeholder="${isDmg ? 'e.g. Poison, Acid Arrow, Bleed' : 'e.g. Fast Healing, Lesser Vigor'}" value="${_escAttr(st.name)}" data-input-action="calm-per:field" data-field="name" />
          </label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <label class="calm-build-field">
              <span>${isDmg ? 'Damage per Round (HP / 1d6+2)' : 'Healing per Round (HP / 1d8+1)'}</span>
              <input type="text" id="calm-per-amount" class="calm-build-input calm-num" placeholder="1d6" value="${_escAttr(st.amount)}" data-input-action="calm-per:field" data-field="amount" />
            </label>
            <label class="calm-build-field">
              <span>Rounds</span>
              <input type="number" id="calm-per-rounds" min="1" class="calm-build-input calm-num" value="${_escAttr(st.rounds)}"${st.infinite ? ' disabled' : ''} data-input-action="calm-per:field" data-field="rounds" />
            </label>
          </div>
          <div style="display:flex;gap:14px;flex-wrap:wrap;">
            <label class="calm-build-check"><input type="checkbox"${st.infinite ? ' checked' : ''} data-change-action="calm-per:field" data-field="infinite" /><span>Infinite (Permanent until removed)</span></label>
            <label class="calm-build-check"><input type="checkbox"${st.applyNow ? ' checked' : ''} data-change-action="calm-per:field" data-field="applyNow" /><span>Apply 1st tick immediately</span></label>
          </div>
          <div class="calm-set-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;">
              <strong>Active Periodic Effects (${activeList.length})</strong>
              ${activeList.length > 0 ? '<button type="button" class="calm-m-btn calm-m-btn-danger" style="min-height:26px;padding:2px 8px;font-size:11px;" data-action="calm-per:clear-all">Clear All</button>' : ''}
            </div>
            <div style="display:flex;flex-direction:column;gap:5px;">${activeHtml}</div>
          </div>
        </div>
      </div>
    `;

    root.UI.Calm.Modal.update(PERIODIC_HP_ID, {
      badge: isDmg ? 'DoT' : 'HoT',
      toolbarHtml: `<div class="calm-m-toolbar-filters">${modeTrack}</div>`,
      bodyHtml,
      footerLeftHtml: `<button type="button" class="calm-m-btn" data-action="calm-modal:close" data-modal-id="${PERIODIC_HP_ID}">Close</button>`,
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-per:save">${isDmg ? '🩸 Add DoT' : '💖 Add HoT'}</button>`
    });
  }

  function openPeriodicHpModal(defaultMode = null) {
    if (!isCalmActive()) return false;
    const mode = defaultMode === 'heal' ? 'heal' : 'damage';
    _state.periodicHp = {
      mode,
      name: '',
      amount: mode === 'heal' ? '1' : '1d6',
      rounds: '3',
      infinite: false,
      applyNow: false
    };
    root.UI.Calm.Modal.open({
      id: PERIODIC_HP_ID,
      size: 'md',
      icon: '⏳',
      title: 'Periodic HP (DoT & Regeneration)',
      badge: mode === 'heal' ? 'HoT' : 'DoT',
      toolbarHtml: '',
      bodyHtml: '<div class="calm-modal-scroll">Loading…</div>',
      footerLeftHtml: '',
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-per:save">Add Effect</button>`
    });
    _renderPeriodicHpBodyAndFooter();
    return true;
  }

  // ===========================================================================
  // 21. JOIN CAMPAIGN MODAL (`sm` 460px)
  // ===========================================================================
  function _renderJoinCampaignBodyAndFooter() {
    const hb = _bridges.hud || null;
    const st = _state.joinCampaign;
    const camp = hb && typeof hb.getCampaignState === 'function' ? hb.getCampaignState() : { id: '', code: '', name: '' };
    const isLinked = Boolean(camp.id || camp.code);

    const activeCardHtml = isLinked
      ? `<div class="calm-set-card" style="display:flex;align-items:center;justify-content:space-between;gap:8px;border-color:var(--calm-emerald);">
           <div>
             <strong>🎟️ ${_escHtml(camp.name || 'Active Campaign')}</strong>
             <div class="calm-muted calm-num" style="font-size:11px;">CODE: ${_escHtml(camp.code || 'CLOUD')}</div>
           </div>
           <button type="button" class="calm-m-btn calm-m-btn-danger" data-action="calm-camp:leave">Leave</button>
         </div>`
      : '';

    const bodyHtml = `
      <div class="calm-modal-scroll">
        <div class="calm-build-rules-form" style="padding:10px 0;">
          ${activeCardHtml}
          <label class="calm-build-field">
            <span>Campaign Invite Code</span>
            <input type="text" id="calm-camp-code-input" class="calm-build-input calm-num" style="text-transform:uppercase;letter-spacing:0.08em;" placeholder="e.g. A7K9P2" value="${_escAttr(st.code)}" data-input-action="calm-camp:code" data-keydown-action="calm-camp:keydown" />
          </label>
          <div class="calm-muted" style="font-size:11.5px;">Enter your DM's campaign invite code to sync live buffs, HP, and shared campaign packs.</div>
        </div>
      </div>
    `;

    root.UI.Calm.Modal.update(JOIN_CAMPAIGN_ID, {
      badge: isLinked ? 'Linked' : 'Standalone',
      bodyHtml,
      footerLeftHtml: `<button type="button" class="calm-m-btn" data-action="calm-modal:close" data-modal-id="${JOIN_CAMPAIGN_ID}">Cancel</button>`,
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-camp:join"${st.busy ? ' disabled' : ''}>${st.busy ? 'Connecting…' : '🎟️ Join Campaign'}</button>`
    });
  }

  function openJoinCampaignModal(prefilledCode = '') {
    if (!isCalmActive()) return false;
    const hb = _bridges.hud || null;
    const camp = hb && typeof hb.getCampaignState === 'function' ? hb.getCampaignState() : { code: '' };
    _state.joinCampaign = {
      code: String(prefilledCode || camp.code || '').toUpperCase().trim(),
      busy: false
    };
    root.UI.Calm.Modal.open({
      id: JOIN_CAMPAIGN_ID,
      size: 'sm',
      icon: '🎟️',
      title: 'Join Cloud Campaign',
      badge: 'Cloud',
      toolbarHtml: '',
      bodyHtml: '<div class="calm-modal-scroll">Loading…</div>',
      footerLeftHtml: '',
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-camp:join">Join Campaign</button>`
    });
    _renderJoinCampaignBodyAndFooter();
    return true;
  }

  // ===========================================================================
  // 22. SAVE ATTACK PROFILE MODAL (`sm` 460px)
  // ===========================================================================
  function openSaveProfileModal() {
    if (!isCalmActive()) return false;
    const cb = _bridges.combat || null;
    const prev = cb && typeof cb.getProfilePreview === 'function'
      ? cb.getProfilePreview()
      : { mode: 'melee', isRanged: false, weapon: 'Unarmed Strike', grip: '1-Hand', summary: 'Base' };
    _state.saveProfile = { name: '' };

    const bodyHtml = `
      <div class="calm-modal-scroll">
        <div class="calm-build-rules-form" style="padding:10px 0;">
          <div class="calm-set-card" style="font-size:12px;display:flex;flex-direction:column;gap:4px;">
            <div><strong>Mode:</strong> ${prev.isRanged ? '🏹 Ranged Combat' : '⚔️ Melee Combat'}</div>
            <div><strong>Weapon:</strong> ${_escHtml(prev.weapon)}${prev.isRanged ? '' : ` (${_escHtml(prev.grip)})`}</div>
            <div><strong>Active Modifiers:</strong> ${_escHtml(prev.summary || 'Base')}</div>
          </div>
          <label class="calm-build-field">
            <span>Profile Name</span>
            <input type="text" id="calm-prof-name-input" class="calm-build-input" placeholder="e.g. Full PA + Charge, Rapid Shot Burst…" value="" data-input-action="calm-prof:name" data-keydown-action="calm-prof:keydown" />
          </label>
        </div>
      </div>
    `;

    root.UI.Calm.Modal.open({
      id: SAVE_PROFILE_ID,
      size: 'sm',
      icon: '💾',
      title: 'Save Combat Profile',
      badge: prev.isRanged ? 'Ranged' : 'Melee',
      toolbarHtml: '',
      bodyHtml,
      footerLeftHtml: `<button type="button" class="calm-m-btn" data-action="calm-modal:close" data-modal-id="${SAVE_PROFILE_ID}">Cancel</button>`,
      footerRightHtml: `<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="calm-prof:save">💾 Save Profile</button>`
    });
    return true;
  }

  // ===========================================================================
  // 23. SPELL WEAPON TARGET MODAL (`md` 560px)
  // ===========================================================================
  function openSpellWeaponTargetModal(spell, cl, eligibleWeapons) {
    if (!isCalmActive() || !spell) return false;
    const list = Array.isArray(eligibleWeapons) ? eligibleWeapons : [];
    _state.spellWeaponTarget = { spell, cl: Number(cl) || 1, eligibleWeapons: list };

    let steps = 1;
    if (spell.sizeModifier?.scaling?.type === 'per_caster_level') {
      const clDiv = spell.sizeModifier.scaling.clDivisor || 4;
      const maxSteps = spell.sizeModifier.scaling.maxSteps || 5;
      steps = Math.min(maxSteps, Math.floor((Number(cl) || 1) / clDiv));
    } else if (spell.sizeModifier?.scaling?.type === 'flat') {
      steps = spell.sizeModifier.scaling.steps || 1;
    }

    const doc = _getDoc();
    const rowsHtml = list.map(w => {
      const rawDice = w.dice || '1d8';
      const steppedDice = (root.RuleEngine && typeof root.RuleEngine.stepDamageDice === 'function')
        ? root.RuleEngine.stepDamageDice(rawDice, steps)
        : rawDice;
      const isActive = doc?.activeWeapon === w.name;
      return _buildBuildModalRowHtml({
        title: w.name,
        subtitle: `${w.dmgType || 'Bludgeoning'} · ${w.grip || '1-Hand'} · ${rawDice} ➔ ${steppedDice}`,
        metaBadges: [isActive ? { label: 'Equipped', cls: 'is-accent' } : null].filter(Boolean),
        ctaLabel: 'Apply',
        ctaAction: 'calm-swt:pick',
        ctaData: { weaponName: w.name, weaponId: w.id || '' },
        ctaCls: 'calm-m-btn-primary'
      });
    }).join('');

    const bodyHtml = `
      <div class="calm-modal-scroll">
        <div class="calm-m-subbanner">
          <span><strong>${_escHtml(spell.name)}</strong> (CL ${_escHtml(cl)}) increases weapon damage size by <strong>+${_escHtml(steps)} step(s)</strong>.</span>
        </div>
        ${rowsHtml || '<div class="calm-m-empty">No eligible weapons found.</div>'}
      </div>
    `;

    root.UI.Calm.Modal.open({
      id: SPELL_WEAPON_TARGET_ID,
      size: 'md',
      icon: '⚔️',
      title: `${spell.name} — Select Weapon`,
      badge: `CL ${cl}`,
      toolbarHtml: '',
      bodyHtml,
      footerLeftHtml: `<button type="button" class="calm-m-btn" data-action="calm-modal:close" data-modal-id="${SPELL_WEAPON_TARGET_ID}">Cancel</button>`,
      footerRightHtml: ''
    });
    return true;
  }

  // ===========================================================================
  // DELEGATED ACTIONS REGISTRATION
  // ===========================================================================
  function _registerActions() {
    if (!root.Actions || typeof root.Actions.register !== 'function') return;
    if (root.Actions.has('calm-learn:search')) return;

    // 1. Learn Modal actions
    root.Actions.register('calm-learn:search', (el) => {
      _state.learn.query = el ? el.value : '';
      _renderLearnModalBodyAndFooter();
    });
    const _suspendModalForCrafter = (modalId, onRestore) => {
      const modalEl = typeof document !== 'undefined' ? document.getElementById(modalId) : null;
      const wasOpen = Boolean(modalEl && !modalEl.hidden && modalEl.isConnected);
      if (wasOpen) {
        modalEl.setAttribute('data-calm-suspended', '1');
        modalEl.hidden = true;
      }
      return (savedMsg) => {
        if (!wasOpen) return;
        const el = typeof document !== 'undefined' ? document.getElementById(modalId) : null;
        if (el && el.isConnected) {
          el.removeAttribute('data-calm-suspended');
          el.style.display = '';
          el.hidden = false;
          if (typeof onRestore === 'function') onRestore(savedMsg);
        }
      };
    };

    const _hideLearnWhileCrafterOpen = () => _suspendModalForCrafter(LEARN_ID, (savedMsg) => {
      const b = _getSpellsBridge();
      if (b && typeof b.resetCatalogCache === 'function') b.resetCatalogCache();
      if (savedMsg && savedMsg.type === 'crafter:saveEntry' && savedMsg.entry && savedMsg.entry.name) {
        refreshLearnModal([savedMsg.entry]);
      } else {
        _renderLearnModalBodyAndFooter();
      }
    });

    const _openLearnEntryInCrafter = (entryObj, fallbackType = 'Spell') => {
      if (!root.DnDUI || typeof root.DnDUI.openRuleCrafter !== 'function') return;
      const typeStr = String(fallbackType || 'Spell').toLowerCase();
      const kind = typeStr === 'maneuver' ? 'maneuver' : (typeStr === 'stance' ? 'stance' : 'spell');
      const bridge = root.CharStore && root.CharStore.StudioBridge;
      let resolvedEntry = entryObj || null;
      let resolvedId = entryObj && entryObj.id ? entryObj.id : null;
      if (entryObj && bridge && typeof bridge.resolveEntity === 'function') {
        const res = bridge.resolveEntity({ kind, id: entryObj.id, name: entryObj.name });
        if (res && res.entry) {
          resolvedEntry = res.entry;
          resolvedId = res.resolvedId || resolvedEntry.id || resolvedId;
        }
      }
      const rawEntry = (resolvedEntry && resolvedEntry.schemaVersion !== 3) ? resolvedEntry : null;
      const draft = (resolvedEntry && bridge && typeof bridge.toV3CrafterDraft === 'function')
        ? bridge.toV3CrafterDraft(resolvedEntry, kind)
        : resolvedEntry;
      const restoreLearn = _hideLearnWhileCrafterOpen();
      root.DnDUI.openRuleCrafter({
        rawEntry,
        entry: draft,
        kind,
        blueprint: 'spell',
        originalId: resolvedId || (draft && draft.id) || null,
        allowCharacterScope: true,
        context: {
          allowCharacterScope: true,
          kind,
          originalName: (entryObj && entryObj.name) || (draft && draft.name) || ''
        },
        onClose: restoreLearn,
        onAfterSave: restoreLearn
      });
    };

    root.Actions.register('calm-learn:keydown', (el, data, ev) => {
      if (ev && ev.key === 'Enter') {
        ev.preventDefault();
        const b = _getSpellsBridge();
        const q = String(_state.learn.query || '').trim();
        if (!b || !q || typeof b.triggerAiSearch !== 'function') return;
        const curMatches = _computeLearnRowsData().matches || [];
        if (curMatches.length === 0) {
          b.triggerAiSearch(q);
        }
      }
    });
    root.Actions.register('calm-learn:source', (el) => {
      _state.learn.sourceFilter = el ? el.value : 'auto';
      _renderLearnModalBodyAndFooter();
    });
    root.Actions.register('calm-learn:level', (el, data) => {
      const next = data?.level ?? 'all';
      _state.learn.levelFilter = String(next);
      const wrap = el ? el.closest('.calm-seg-track') : null;
      if (wrap) {
        wrap.querySelectorAll('.calm-seg-btn').forEach(btn => {
          const act = btn.getAttribute('data-level') === String(next);
          btn.classList.toggle('active', act);
          btn.classList.toggle('is-active', act);
        });
      }
      _renderLearnModalBodyAndFooter();
    });
    root.Actions.register('calm-learn:toggle-mm', (el, data) => {
      const b = _getSpellsBridge();
      const doc = _getDoc();
      const featId = String(data?.featId || '').trim();
      if (!b || !featId) return;
      const cur = b.getMetamagic().slice();
      const idx = cur.findIndex(m => m && m.featId === featId);
      if (idx >= 0) {
        cur.splice(idx, 1);
      } else {
        const owned = (root.RuleEngine?.getOwnedMetamagicFeats ? root.RuleEngine.getOwnedMetamagicFeats(doc) : []) || [];
        const def = owned.find(f => f && f.featId === featId);
        if (def) {
          const entry = { featId: def.featId, name: def.name };
          if (def.variableSlot || def.isHeighten) entry.heightenDelta = 1;
          cur.push(entry);
        }
      }
      b.setMetamagic(cur);
      if (el) {
        const on = cur.some(m => m && m.featId === featId);
        el.classList.toggle('active', on);
        el.classList.toggle('is-active', on);
      }
      _renderLearnModalBodyAndFooter();
    });
    root.Actions.register('calm-learn:toggle-expand', (el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta') && !ev.target.closest('.calm-m-info-btn')) return;
      const key = String(data?.entryId || '');
      _state.learn.expandedKey = (_state.learn.expandedKey === key) ? '' : key;
      _renderLearnModalBodyAndFooter();
    });
    root.Actions.register('calm-learn:add', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const b = _getSpellsBridge();
      const doc = _getDoc();
      if (!b || !data?.name) return;
      const countPools = (d) => {
        if (!d) return 0;
        const sc = d.spellcasting || {};
        const sbCount = sc.spellbooks ? Object.values(sc.spellbooks).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0) : 0;
        return (sc.knownSpells?.length || 0)
          + (sc.preparedSpells?.length || 0)
          + (sc.divineSpells?.length || 0)
          + sbCount
          + (d.tomeOfBattle?.maneuversKnown?.length || 0)
          + (d.tomeOfBattle?.stancesKnown?.length || 0);
      };
      const beforeCnt = countPools(doc);
      b.addPickerItem(data.name, b.getMetamagic());
      const afterDoc = _getDoc();
      if (countPools(afterDoc) > beforeCnt) {
        _state.learn.sessionAdded = (Number(_state.learn.sessionAdded) || 0) + 1;
      }
      _renderLearnModalBodyAndFooter();
    });
    root.Actions.register('calm-learn:dismiss-crafted', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      _state.learn.recentlyCrafted = null;
      _renderLearnModalBodyAndFooter();
    });
    root.Actions.register('calm-learn:undo-crafted', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const entryId = String(data?.entryId || '').trim();
      const nameDecoded = (() => {
        if (!data?.name) return '';
        try { return decodeURIComponent(String(data.name)); } catch (_) { return String(data.name); }
      })();
      const nameLow = nameDecoded.toLowerCase().trim();
      const targetItem = _collectCharDbEntries().find(it => (entryId && String(it.id || '').trim() === entryId) || (nameLow && String(it.name || '').toLowerCase().trim() === nameLow))
        || { id: entryId, name: nameDecoded, typeLabel: 'Spell' };
      _deleteCharDbEntry(targetItem);
      if (Array.isArray(root.masterDb)) {
        for (let i = root.masterDb.length - 1; i >= 0; i--) {
          const m = root.masterDb[i];
          if (m && ((entryId && String(m.id || '').trim() === entryId) || (nameLow && String(m.name || '').toLowerCase().trim() === nameLow))) {
            root.masterDb.splice(i, 1);
          }
        }
      }
      _state.learn.recentlyCrafted = null;
      _state.learn.query = '';
      if (_state.learn.levelFilter === 'all') _state.learn.levelFilter = 'all';
      const searchEl = document.getElementById('calm-learn-search');
      if (searchEl) searchEl.value = '';
      if (typeof root.saveStateToStorage === 'function') root.saveStateToStorage();
      if (typeof root.showToast === 'function') {
        root.showToast(`Removed "${nameDecoded || entryId}" from Character DB.`, 'info', { wrap: true });
      }
      _renderLearnModalBodyAndFooter();
    });
    root.Actions.register('calm-learn:edit-crafter', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const b = _getSpellsBridge();
      if (!b) return;
      const entryId = String(data?.entryId || '').trim();
      const nameDecoded = (() => {
        if (!data?.name) return '';
        try { return decodeURIComponent(String(data.name)); } catch (_) { return String(data.name); }
      })();
      const nameLow = nameDecoded.toLowerCase().trim();
      const allDb = b.getCombinedCatalog();
      let item = allDb.find(m => m && ((entryId && m.id === entryId) || (nameLow && String(m.name || '').toLowerCase().trim() === nameLow)));
      if (!item && root.SrdCompendium && typeof root.SrdCompendium.getByName === 'function' && nameDecoded) {
        item = root.SrdCompendium.getByName(nameDecoded);
      }
      if (item) {
        _openLearnEntryInCrafter(item, _state.learn.type || 'Spell');
      }
    });
    root.Actions.register('calm-learn:ai', () => {
      const b = _getSpellsBridge();
      if (!b) return;
      const type = _state.learn.type || 'Spell';
      const q = String(_state.learn.query || '').trim();
      if (!q) {
        if (root.DnDUI && typeof root.DnDUI.openRuleCrafter === 'function') {
          const kind = String(type).toLowerCase() === 'maneuver' ? 'maneuver' : (String(type).toLowerCase() === 'stance' ? 'stance' : 'spell');
          const restoreLearn = _hideLearnWhileCrafterOpen();
          root.DnDUI.openRuleCrafter({
            kind,
            blueprint: 'spell',
            allowCharacterScope: true,
            onClose: restoreLearn,
            onAfterSave: restoreLearn
          });
        }
        return;
      }
      const qLow = q.toLowerCase();
      const typeLow = String(type).toLowerCase();
      const allDb = typeof b.getCombinedCatalog === 'function' ? b.getCombinedCatalog() : [];
      const exactMatch = allDb.find(m => {
        if (!m || !m.name) return false;
        if (String(m.name).toLowerCase().trim() !== qLow) return false;
        const mType = String(m.type || m.category || '').toLowerCase();
        const mSys = String(m.spell?.system || '').toLowerCase();
        const mManType = String(m.spell?.maneuverType || '').toLowerCase();
        if (typeLow === 'spell') return (!mSys || mSys === 'spell') && (mType.includes('spell') || m.blueprint === 'spell');
        if (typeLow === 'maneuver') return (m.blueprint === 'spell' && mSys === 'maneuver' && mManType !== 'stance') || (mType.includes('maneuver') && !mType.includes('stance'));
        if (typeLow === 'stance') return (m.blueprint === 'spell' && mSys === 'maneuver' && mManType === 'stance') || mType.includes('stance');
        return mType.includes(typeLow);
      });
      if (exactMatch) {
        const visibleMatches = _computeLearnRowsData().matches || [];
        const emId = exactMatch.id ? String(exactMatch.id).toLowerCase().trim() : '';
        const emName = String(exactMatch.name || '').toLowerCase().trim();
        const isAlreadyVisible = visibleMatches.some(m => m && ((emId && String(m.id || '').toLowerCase().trim() === emId) || String(m.name || '').toLowerCase().trim() === emName));
        if (!isAlreadyVisible) {
          _refreshLearnModalWithMode([exactMatch], 'revealed');
          return;
        }
        _openLearnEntryInCrafter(exactMatch, type);
        return;
      }
      if (typeof b.triggerAiSearch === 'function') {
        b.triggerAiSearch(q);
      }
    });

    // 2. Add Item Modal actions
    root.Actions.register('calm-item:search', (el) => {
      _state.addItem.query = el ? el.value : '';
      _state.addItem.aiStatus = null;
      _state.addItem.aiEntries = null;
      _state.addItem.aiError = '';
      if (_itemSearchTimer) clearTimeout(_itemSearchTimer);
      _itemSearchTimer = setTimeout(() => _renderAddItemBodyAndFooter(), 100);
    });
    root.Actions.register('calm-item:keydown', (el, data, ev) => {
      if (ev && ev.key === 'Enter') {
        ev.preventDefault();
        root.Actions.invoke('calm-item:ai');
      }
    });
    root.Actions.register('calm-item:cat', (el, data) => {
      _state.addItem.catFilter = data?.category || 'all';
      _state.addItem.aiStatus = null;
      _state.addItem.aiEntries = null;
      _renderAddItemBodyAndFooter();
    });
    root.Actions.register('calm-item:toggle-expand', (el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta') && !ev.target.closest('.calm-m-info-btn')) return;
      const key = String(data?.entryId || '');
      _state.addItem.expandedKey = (_state.addItem.expandedKey === key) ? '' : key;
      _renderAddItemBodyAndFooter();
    });
    root.Actions.register('calm-item:add', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const b = _getInvBridge();
      if (!b) return;
      b.addPoolSpotlightItem(Number(data?.index) || 0);
      _renderAddItemBodyAndFooter();
    });
    root.Actions.register('calm-item:add-ai', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const b = _getInvBridge();
      if (!b) return;
      b.addAiPoolItem(Number(data?.index) || 0);
      _renderAddItemBodyAndFooter();
    });
    root.Actions.register('calm-item:forge', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const b = _getInvBridge();
      if (!b) return;
      b.openForgeForSpotlightItem(Number(data?.index) || 0, data?.isAi === 'true');
    });
    root.Actions.register('calm-item:craft', () => {
      const b = _getInvBridge();
      if (!b) return;
      const rawQ = String(_state.addItem.query || '').trim();
      const parsed = _parseAddItemQuery(rawQ);
      b.openNewItemCrafter(rawQ, parsed.activeFilter, {
        prefixKey: parsed.inlinePrefixKey || null,
        slotKey: _state.addItem.slotKey || null,
        companion: Boolean(_state.addItem.companion)
      });
    });
    root.Actions.register('calm-item:ai', () => {
      const b = _getInvBridge();
      if (!b) return;
      const rawQ = String(_state.addItem.query || '').trim();
      const parsed = _parseAddItemQuery(rawQ);
      b.searchAiPoolItem(rawQ, {
        category: parsed.activeFilter,
        prefixKey: parsed.inlinePrefixKey || null,
        slotKey: _state.addItem.slotKey || null
      });
    });
    root.Actions.register('calm-item:clear-ai', () => {
      _state.addItem.aiStatus = null;
      _state.addItem.aiEntries = null;
      _state.addItem.aiError = '';
      _renderAddItemBodyAndFooter();
    });

    // 3. Slot Equip Modal actions
    root.Actions.register('calm-equip:search', (el) => {
      _state.equip.query = el ? el.value : '';
      _renderSlotEquipBodyAndFooter();
    });
    root.Actions.register('calm-equip:show-all', (el) => {
      _state.equip.showAll = Boolean(el && el.checked);
      _renderSlotEquipBodyAndFooter();
    });
    root.Actions.register('calm-equip:toggle-expand', (el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta') && !ev.target.closest('.calm-m-info-btn')) return;
      const key = String(data?.entryId || '');
      _state.equip.expandedKey = (_state.equip.expandedKey === key) ? '' : key;
      _renderSlotEquipBodyAndFooter();
    });
    root.Actions.register('calm-equip:pick', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const b = _getInvBridge();
      if (!b || data?.itemId === undefined) return;
      if (_state.equip.companion) {
        b.equipCompanionItem(data.itemId, _state.equip.slotKey);
      } else {
        b.equipPoolItem(data.itemId, _state.equip.slotKey);
      }
      close(SLOT_EQUIP_ID);
    });
    root.Actions.register('calm-equip:unequip', () => {
      const b = _getInvBridge();
      if (!b || !_state.equip.slotKey) return;
      if (_state.equip.companion) b.unequipCompanionSlot(_state.equip.slotKey);
      else b.unequipSlot(_state.equip.slotKey);
      close(SLOT_EQUIP_ID);
    });
    root.Actions.register('calm-equip:forge-slot', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const b = _getInvBridge();
      if (!b || !data?.slotKey) return;
      close(SLOT_EQUIP_ID);
      b.openForgeForSlotItem(data.slotKey);
    });
    root.Actions.register('calm-equip:forge-pool', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const b = _getInvBridge();
      if (!b || data?.itemId === undefined) return;
      close(SLOT_EQUIP_ID);
      b.openForgeForPoolItem(data.itemId);
    });
    root.Actions.register('calm-equip:browse', () => {
      const slotKey = _state.equip.slotKey || null;
      const companion = Boolean(_state.equip.companion);
      const browseCat = slotKey === 'mainHand'
        ? 'weapon'
        : ((slotKey === 'armor' || slotKey === 'offHand') ? 'armor' : 'wondrous');
      close(SLOT_EQUIP_ID);
      openAddItemModal({ category: browseCat, slotKey, companion });
    });

    // 4. Ready Maneuver Modal actions
    root.Actions.register('calm-ready:toggle-expand', (el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta') && !ev.target.closest('.calm-m-info-btn')) return;
      const key = String(data?.entryId || '');
      _state.ready.expandedKey = (_state.ready.expandedKey === key) ? '' : key;
      openReadyManeuverModal(_state.ready.slotIdx);
    });
    root.Actions.register('calm-ready:pick', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const b = _getSpellsBridge();
      if (!b || !data?.name) return;
      close(READY_MNV_ID);
      b.readyManeuver(data.name);
    });
    root.Actions.register('calm-ready:learn', () => {
      close(READY_MNV_ID);
      openSpellManeuverPicker('Maneuver', 'all', 'martial');
    });

    // 5. Subsystem Picker actions
    root.Actions.register('calm-subsys:search', (el) => {
      _state.subsys.query = el ? el.value : '';
      _renderSubsysBodyAndFooter();
    });
    root.Actions.register('calm-subsys:level', (el, data) => {
      const next = String(data?.level ?? 'all');
      _state.subsys.levelFilter = next;
      const wrap = el ? el.closest('.calm-seg-track') : null;
      if (wrap) {
        wrap.querySelectorAll('.calm-seg-btn').forEach(btn => {
          const act = btn.getAttribute('data-level') === next;
          btn.classList.toggle('active', act);
          btn.classList.toggle('is-active', act);
        });
      }
      _renderSubsysBodyAndFooter();
    });
    root.Actions.register('calm-subsys:toggle-expand', (el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta') && !ev.target.closest('.calm-m-info-btn')) return;
      const key = String(data?.entryId || '');
      _state.subsys.expandedKey = (_state.subsys.expandedKey === key) ? '' : key;
      _renderSubsysBodyAndFooter();
    });
    root.Actions.register('calm-subsys:add', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      root.Actions.invoke('spells:subsys-picker-add', {
        discipline: data?.discipline || _state.subsys.discipline,
        entryId: data?.entryId || '',
        entryName: data?.entryName || ''
      });
      if (root.Sheet && root.Sheet.bus) root.Sheet.bus.emit('sheet:derived');
    });
    root.Actions.register('calm-subsys:crafter', () => {
      const b = _getSpellsBridge();
      const meta = (b && typeof b.getSubsystemMeta === 'function') ? b.getSubsystemMeta(_state.subsys.discipline) : null;
      const subKind = String(meta?.srdType || 'spell').toLowerCase().trim() || 'spell';
      const initialPrompt = String(_state.subsys.query || '').trim();
      const restore = _suspendModalForCrafter(SUBSYS_ID, (savedMsg) => {
        if (savedMsg && savedMsg.type === 'crafter:saveEntry' && savedMsg.entry && savedMsg.entry.name) {
          _state.subsys.query = String(savedMsg.entry.name || '');
          _state.subsys.levelFilter = 'all';
          const inp = document.getElementById('calm-subsys-search');
          if (inp) inp.value = _state.subsys.query;
        }
        _renderSubsysBodyAndFooter();
      });
      if (root.DnDUI && typeof root.DnDUI.openRuleCrafter === 'function') {
        root.DnDUI.openRuleCrafter({ kind: subKind, blueprint: 'spell', initialPrompt, allowCharacterScope: true, onClose: restore, onAfterSave: restore });
      }
    });

    // 6. Wild Shape actions
    root.Actions.register('calm-ws:search', (el) => {
      _state.wildShape.query = el ? el.value : '';
      _renderWildShapeBodyAndFooter();
    });
    root.Actions.register('calm-ws:type', (el, data) => {
      const next = String(data?.type || 'all');
      _state.wildShape.typeFilter = next;
      const wrap = el ? el.closest('.calm-seg-track') : null;
      if (wrap) {
        wrap.querySelectorAll('.calm-seg-btn').forEach(btn => {
          const act = btn.getAttribute('data-type') === next;
          btn.classList.toggle('active', act);
          btn.classList.toggle('is-active', act);
        });
      }
      _renderWildShapeBodyAndFooter();
    });
    root.Actions.register('calm-ws:toggle-expand', (el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta') && !ev.target.closest('.calm-m-info-btn')) return;
      const key = String(data?.entryId || '');
      _state.wildShape.expandedKey = (_state.wildShape.expandedKey === key) ? '' : key;
      _renderWildShapeBodyAndFooter();
    });
    root.Actions.register('calm-ws:assume', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      const cb = _bridges.combat || null;
      if (!cb || !data?.monsterId) return;
      close(WILD_SHAPE_ID);
      cb.assumeWildShape(data.monsterId, data.monsterName || data.monsterId);
    });

    // 7. Build: Level-Up / Change Class actions
    root.Actions.register('calm-lvlup:search', (el) => {
      _state.levelUp.query = el ? el.value : '';
      if (_state.levelUp.query.trim()) _state.levelUp.showCatalog = true;
      _renderLevelUpBodyAndFooter();
    });
    root.Actions.register('calm-lvlup:toggle-catalog', () => {
      _state.levelUp.showCatalog = !_state.levelUp.showCatalog;
      _renderLevelUpBodyAndFooter();
    });
    root.Actions.register('calm-lvlup:open-rules', () => {
      close(LEVEL_UP_ID);
      openTableRulesModal();
    });
    root.Actions.register('calm-lvlup:mode', (el, data) => {
      _state.levelUp.plan = data?.plan === '1';
      const wrap = el ? el.closest('.calm-seg-track') : null;
      if (wrap) wrap.querySelectorAll('.calm-seg-btn').forEach(b => {
        const on = b.getAttribute('data-plan') === (data?.plan || '0');
        b.classList.toggle('is-active', on);
        b.classList.toggle('active', on);
      });
      _renderLevelUpBodyAndFooter();
    });
    root.Actions.register('calm-lvlup:cat', (el, data) => {
      _state.levelUp.catFilter = data?.cat || 'all';
      const wrap = el ? el.closest('.calm-seg-track') : null;
      if (wrap) wrap.querySelectorAll('.calm-seg-btn').forEach(b => {
        const on = b.getAttribute('data-cat') === _state.levelUp.catFilter;
        b.classList.toggle('is-active', on);
        b.classList.toggle('active', on);
      });
      _renderLevelUpBodyAndFooter();
    });
    root.Actions.register('calm-lvlup:toggle-expand', (el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta') && !ev.target.closest('.calm-m-info-btn')) return;
      const cn = String(data?.className || '');
      _state.levelUp.expandedKey = (_state.levelUp.expandedKey === cn) ? '' : cn;
      _renderLevelUpBodyAndFooter();
    });
    root.Actions.register('calm-lvlup:pick', (_el, data, ev) => {
      if (ev) ev.stopPropagation();
      const pb = _getProgBridge();
      const cn = data?.className;
      if (!pb || !cn) return;
      const ok = _state.levelUp.mode === 'change'
        ? pb.changeLevelClass(_state.levelUp.levelIdx, cn)
        : pb.addLevelWithClass(cn, { plan: _state.levelUp.plan });
      if (ok) {
        close(LEVEL_UP_ID);
        if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
      }
    });
    root.Actions.register('calm-lvlup:crafter', () => {
      const initialPrompt = String(_state.levelUp.query || '').trim();
      const restore = _suspendModalForCrafter(LEVEL_UP_ID, (savedMsg) => {
        if (savedMsg && savedMsg.type === 'crafter:saveEntry' && savedMsg.entry && savedMsg.entry.name) {
          _state.levelUp.query = String(savedMsg.entry.name || '');
          _state.levelUp.showCatalog = true;
          _state.levelUp.catFilter = 'all';
          const inp = document.getElementById('calm-lvlup-search');
          if (inp) inp.value = _state.levelUp.query;
        }
        _renderLevelUpBodyAndFooter();
      });
      if (root.DnDUI && typeof root.DnDUI.openRuleCrafter === 'function') {
        root.DnDUI.openRuleCrafter({ kind: 'class', initialPrompt, allowCharacterScope: true, onClose: restore, onAfterSave: restore });
      }
    });

    // 8. Build: Feat Picker actions
    root.Actions.register('calm-feat:search', (el) => {
      _state.featPicker.query = el ? el.value : '';
      _state.featPicker.showAll = false;
      _renderFeatPickerBodyAndFooter();
    });
    root.Actions.register('calm-feat:cat', (el, data) => {
      const nextCat = data?.cat || 'Regular Feat';
      _state.featPicker.category = nextCat;
      if (Array.isArray(_state.featPicker.openSlots) && _state.featPicker.openSlots.length > 0) {
        _state.featPicker.locked = _state.featPicker.openSlots.includes(nextCat);
      }
      _state.featPicker.showAll = false;
      const wrap = el ? el.closest('.calm-seg-track') : null;
      if (wrap) wrap.querySelectorAll('.calm-seg-btn').forEach(b => {
        const on = b.getAttribute('data-cat') === _state.featPicker.category;
        b.classList.toggle('is-active', on);
        b.classList.toggle('active', on);
      });
      _renderFeatPickerBodyAndFooter();
    });
    root.Actions.register('calm-feat:toggle-eligible', (el) => {
      _state.featPicker.eligibleOnly = !_state.featPicker.eligibleOnly;
      if (el) el.classList.toggle('is-active', _state.featPicker.eligibleOnly);
      _renderFeatPickerBodyAndFooter();
    });
    root.Actions.register('calm-feat:show-all', () => {
      _state.featPicker.showAll = true;
      _renderFeatPickerBodyAndFooter();
    });
    root.Actions.register('calm-feat:toggle-expand', (_el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta') && !ev.target.closest('.calm-m-info-btn')) return;
      const k = String(data?.key || '');
      _state.featPicker.expandedKey = (_state.featPicker.expandedKey === k) ? '' : k;
      _state.featPicker.targetText = '';
      _renderFeatPickerBodyAndFooter();
    });
    root.Actions.register('calm-feat:target', (el) => {
      _state.featPicker.targetText = el ? el.value : '';
    });
    root.Actions.register('calm-feat:add', (_el, data, ev) => {
      if (ev) ev.stopPropagation();
      const pb = _getProgBridge();
      const fn = data?.featName;
      if (!pb || !fn) return;
      const ok = pb.addFeatToLevel(_state.featPicker.levelIdx, fn, {
        category: _state.featPicker.category,
        locked: _state.featPicker.locked,
        targetText: _state.featPicker.targetText
      });
      if (ok) {
        close(FEAT_PICKER_ID);
        if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
      }
    });
    root.Actions.register('calm-feat:crafter', () => {
      const cat = String(_state.featPicker.category || 'Regular Feat');
      const initialPrompt = String(_state.featPicker.query || '').trim();
      const isInv = cat === 'Warlock Invocation';
      const subFeatType = (cat === 'Flaw' || cat === 'Trait' || cat === 'Skill Trick' || cat === 'Racial Trait') ? cat : null;
      const seedEntry = subFeatType
        ? {
            schemaVersion: 3,
            blueprint: 'feat',
            featKind: 'feat',
            id: 'crafted_' + Date.now(),
            name: initialPrompt || ('Custom ' + subFeatType),
            type: subFeatType,
            category: subFeatType,
            source: 'Homebrew',
            effects: []
          }
        : undefined;
      const restore = _suspendModalForCrafter(FEAT_PICKER_ID, (savedMsg) => {
        if (savedMsg && savedMsg.type === 'crafter:saveEntry' && savedMsg.entry && savedMsg.entry.name) {
          const se = savedMsg.entry;
          const seType = String(se.type || '').toLowerCase().trim();
          const seCat = String(se.category || '').toLowerCase().trim();
          const seSys = String(se.spell?.system || '').toLowerCase().trim();
          if (seSys === 'invocation' || seType === 'invocation' || seCat === 'warlock invocation') {
            _state.featPicker.category = 'Warlock Invocation';
          } else if (seType === 'flaw' || seCat === 'flaw') {
            _state.featPicker.category = 'Flaw';
          } else if (seType === 'trait' || seCat === 'trait') {
            _state.featPicker.category = 'Trait';
          } else if (seType === 'skill trick' || seCat === 'skill trick') {
            _state.featPicker.category = 'Skill Trick';
          } else if (seType === 'homebrew' || seCat === 'homebrew' || se.featKind === 'boon') {
            _state.featPicker.category = 'Homebrew';
          } else if (_state.featPicker.category === 'Warlock Invocation' || ['Flaw', 'Trait', 'Skill Trick'].includes(_state.featPicker.category)) {
            _state.featPicker.category = 'Regular Feat';
          }
          _state.featPicker.query = String(se.name || '');
          _state.featPicker.showAll = true;
          const inp = document.getElementById('calm-feat-search');
          if (inp) inp.value = _state.featPicker.query;
          const wrap = document.getElementById(FEAT_PICKER_ID)?.querySelector('.calm-seg-track');
          if (wrap) {
            wrap.querySelectorAll('.calm-seg-btn').forEach(b => {
              const on = b.getAttribute('data-cat') === _state.featPicker.category;
              b.classList.toggle('is-active', on);
              b.classList.toggle('active', on);
            });
          }
        }
        _renderFeatPickerBodyAndFooter();
      });
      if (root.DnDUI && typeof root.DnDUI.openRuleCrafter === 'function') {
        root.DnDUI.openRuleCrafter({
          kind: isInv ? 'invocation' : 'feat',
          blueprint: isInv ? 'spell' : 'feat',
          entry: seedEntry,
          initialPrompt,
          allowCharacterScope: true,
          onClose: restore,
          onAfterSave: restore
        });
      }
    });

    // 9. Build: Domain Picker actions
    root.Actions.register('calm-domain:search', (el) => {
      _state.domainPicker.query = el ? el.value : '';
      _renderDomainPickerBodyAndFooter();
    });
    root.Actions.register('calm-domain:toggle-dm', (el) => {
      _state.domainPicker.dmOverride = !_state.domainPicker.dmOverride;
      const pb = _getProgBridge();
      if (pb && typeof pb.setClericDomainDmOverride === 'function') {
        pb.setClericDomainDmOverride(_state.domainPicker.dmOverride);
      }
      if (el) el.classList.toggle('is-active', _state.domainPicker.dmOverride);
      _renderDomainPickerBodyAndFooter();
    });
    root.Actions.register('calm-domain:toggle-expand', (_el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta') && !ev.target.closest('.calm-m-info-btn')) return;
      const n = String(data?.name || '');
      _state.domainPicker.expandedKey = (_state.domainPicker.expandedKey === n) ? '' : n;
      _renderDomainPickerBodyAndFooter();
    });
    root.Actions.register('calm-domain:pick', (_el, data, ev) => {
      if (ev) ev.stopPropagation();
      const pb = _getProgBridge();
      if (!pb || !data?.name) return;
      pb.selectClericDomainForSlot(_state.domainPicker.levelIdx, _state.domainPicker.slotIdx, data.name);
      close(DOMAIN_PICKER_ID);
      if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
    });
    root.Actions.register('calm-domain:clear', () => {
      const pb = _getProgBridge();
      if (pb) pb.clearClericDomainSlot(_state.domainPicker.slotIdx);
      _renderDomainPickerBodyAndFooter();
      if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
    });
    root.Actions.register('calm-domain:crafter', () => {
      const initialPrompt = String(_state.domainPicker.query || '').trim();
      const restore = _suspendModalForCrafter(DOMAIN_PICKER_ID, (savedMsg) => {
        if (savedMsg && savedMsg.type === 'crafter:saveEntry' && savedMsg.entry && savedMsg.entry.name) {
          _state.domainPicker.query = String(savedMsg.entry.name || '');
          const inp = document.getElementById('calm-domain-search');
          if (inp) inp.value = _state.domainPicker.query;
        }
        _renderDomainPickerBodyAndFooter();
      });
      if (root.DnDUI && typeof root.DnDUI.openRuleCrafter === 'function') {
        root.DnDUI.openRuleCrafter({ kind: 'domain', initialPrompt, allowCharacterScope: true, onClose: restore, onAfterSave: restore });
      }
    });

    // 10. Build: Companion actions (Native Calm Tabs + PF1 Eidolon Evolution Builder)
    root.Actions.register('calm-comp:tab', (_el, data) => {
      const next = ['overview', 'feats', 'skills', 'evolutions', 'phantom'].includes(data?.tab) ? data.tab : 'overview';
      _state.companion.tab = next;
      _renderCompanionBodyAndFooter();
    });
    root.Actions.register('calm-comp:evo-form', (_el, data) => {
      const nextForm = String(data?.form || '').toLowerCase().trim();
      if (!['biped', 'quadruped', 'serpentine'].includes(nextForm)) return;
      _state.companion.baseForm = nextForm;
      _state.companion.animalId = `cmp-eidolon-${nextForm}`;
      _renderCompanionBodyAndFooter();
    });
    root.Actions.register('calm-comp:evo-filter', (_el, data) => {
      _state.companion.evoCostFilter = String(data?.cost || 'all');
      _renderCompanionBodyAndFooter();
    });
    root.Actions.register('calm-comp:evo-choice', (el, data) => {
      const eid = String(data?.evoId || '');
      if (!eid || !el) return;
      if (!_state.companion.evoPendingChoice) _state.companion.evoPendingChoice = {};
      _state.companion.evoPendingChoice[eid] = String(el.value || '');
    });
    root.Actions.register('calm-comp:evo-delta', (_el, data) => {
      const eid = String(data?.evoId || '').trim();
      const delta = Number(data?.delta) || 0;
      if (!eid || !delta) return;
      if (!Array.isArray(_state.companion.evolutions)) _state.companion.evolutions = [];
      if (delta > 0) {
        const doc = _getDoc();
        const activeCompDelta = _getProgBridge()?.getActiveCompanion?.(doc);
        const rs = (root.RuleEngine && typeof root.RuleEngine.getActiveRuleset === 'function') ? root.RuleEngine.getActiveRuleset(doc, { allowNull: true }) : null;
        if (rs && typeof rs.resolveEidolonBuilder === 'function') {
          const cur = rs.resolveEidolonBuilder(doc, { baseForm: _state.companion.baseForm || 'biped', evolutions: _state.companion.evolutions }, { effectiveLevel: activeCompDelta?.effectiveLevel });
          const item = cur.catalog.find(c => c.id === eid);
          if (item && !item.canAdd) {
            if (typeof root.showToast === 'function') root.showToast(item.disabledReason || 'Cannot add evolution', 'warn');
            return;
          }
          const choiceVal = item?.choices ? ((_state.companion.evoPendingChoice && _state.companion.evoPendingChoice[eid]) || item.choices[0]) : '';
          _state.companion.evolutions.push(choiceVal ? { id: eid, choice: choiceVal } : { id: eid });
        }
      } else {
        for (let i = _state.companion.evolutions.length - 1; i >= 0; i--) {
          const p = _state.companion.evolutions[i];
          const pid = typeof p === 'string' ? p : String(p?.id || '');
          if (pid === eid) { _state.companion.evolutions.splice(i, 1); break; }
        }
      }
      _renderCompanionBodyAndFooter();
    });
    root.Actions.register('calm-comp:evo-remove-idx', (_el, data) => {
      const idx = Number(data?.idx);
      if (!Array.isArray(_state.companion.evolutions) || !Number.isInteger(idx) || idx < 0 || idx >= _state.companion.evolutions.length) return;
      _state.companion.evolutions.splice(idx, 1);
      _renderCompanionBodyAndFooter();
    });
    root.Actions.register('calm-comp:evo-merge', () => {
      const doc = _getDoc();
      const activeCompMerge = _getProgBridge()?.getActiveCompanion?.(doc);
      const rs = (root.RuleEngine && typeof root.RuleEngine.getActiveRuleset === 'function') ? root.RuleEngine.getActiveRuleset(doc, { allowNull: true }) : null;
      if (!rs || typeof rs.resolveEidolonBuilder !== 'function') return;
      const cur = rs.resolveEidolonBuilder(doc, { baseForm: _state.companion.baseForm || 'biped', evolutions: _state.companion.evolutions || [] }, { effectiveLevel: activeCompMerge?.effectiveLevel });
      if (!cur.mergeForms?.unlocked) {
        if (typeof root.showToast === 'function') root.showToast('Merge Forms requires Summoner level 16.', 'warn');
        return;
      }
      _state.companion.mergeForms = !Boolean(_state.companion.mergeForms);
      _renderCompanionBodyAndFooter();
    });
    root.Actions.register('calm-comp:phantom-phase', (_el, data) => {
      const nextPhase = String(data?.phase || '').toLowerCase().trim() === 'incorporeal' ? 'incorporeal' : 'ectoplasmic';
      _state.companion.phantomPhase = nextPhase;
      _renderCompanionBodyAndFooter();
    });
    root.Actions.register('calm-comp:phantom-focus', (el) => {
      const nextFocus = String(el?.value || 'dedication').toLowerCase().trim() || 'dedication';
      _state.companion.phantomFocus = nextFocus;
      _renderCompanionBodyAndFooter();
    });
    root.Actions.register('calm-comp:search', (el) => {
      _state.companion.query = el ? el.value : '';
      _renderCompanionBodyAndFooter();
    });
    root.Actions.register('calm-comp:name', (el) => {
      _state.companion.customName = el ? el.value : '';
    });
    root.Actions.register('calm-comp:kind', (el, data) => {
      _state.companion.kind = data?.kind || 'animal_companion';
      _state.companion.animalId = _state.companion.kind === 'phantom' ? 'cmp-phantom' : '';
      _state.companion.draftProg = null;
      if (_state.companion.kind === 'phantom') {
        if (!_state.companion.phantomPhase) _state.companion.phantomPhase = 'ectoplasmic';
        if (!_state.companion.phantomFocus) _state.companion.phantomFocus = 'dedication';
      }
      const wrap = el ? el.closest('.calm-seg-track') : null;
      if (wrap) wrap.querySelectorAll('.calm-seg-btn').forEach(b => {
        const on = b.getAttribute('data-kind') === _state.companion.kind;
        b.classList.toggle('is-active', on);
        b.classList.toggle('active', on);
      });
      _renderCompanionBodyAndFooter();
    });
    root.Actions.register('calm-comp:toggle-expand', (_el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta') && !ev.target.closest('.calm-m-info-btn')) return;
      const id = String(data?.id || '');
      _state.companion.expandedKey = (_state.companion.expandedKey === id) ? '' : id;
      _renderCompanionBodyAndFooter();
    });
    root.Actions.register('calm-comp:bind', (_el, data, ev) => {
      if (ev) ev.stopPropagation();
      const pb = _getProgBridge();
      if (!pb || !data?.id) return;
      _state.companion.animalId = data.id;
      const isEid = _state.companion.kind === 'eidolon';
      const isPh = _state.companion.kind === 'phantom';
      const formFromMon = { 'cmp-eidolon-biped': 'biped', 'cmp-eidolon-quadruped': 'quadruped', 'cmp-eidolon-serpentine': 'serpentine' };
      const bindForm = isEid ? (formFromMon[data.id] || _state.companion.baseForm || 'biped') : undefined;
      if (isEid) _state.companion.baseForm = bindForm;
      const ok = pb.saveCompanionDirect ? pb.saveCompanionDirect({
        entityKind: _state.companion.kind,
        baseMonsterId: data.id,
        name: _state.companion.customName || data.name || data.id,
        progression: _state.companion.draftProg,
        ...(isEid ? { baseForm: bindForm, evolutions: _state.companion.evolutions || [], mergeForms: Boolean(_state.companion.mergeForms) } : {}),
        ...(isPh ? { phase: _state.companion.phantomPhase || 'ectoplasmic', emotionalFocus: _state.companion.phantomFocus || 'dedication' } : {})
      }) : pb.bindCompanion({
        entityKind: _state.companion.kind,
        baseMonsterId: data.id,
        name: _state.companion.customName || data.name || data.id
      });
      if (ok !== false) {
        close(COMPANION_ID);
        if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
      }
    });
    root.Actions.register('calm-comp:save', () => {
      const pb = _getProgBridge();
      const isEid = _state.companion.kind === 'eidolon';
      const isPh = _state.companion.kind === 'phantom';
      if (!pb || (!_state.companion.animalId && !isEid && !isPh)) return;
      const doc = _getDoc();
      const activeComp = pb.getActiveCompanion ? pb.getActiveCompanion(doc) : null;
      const effBaseMon = _state.companion.animalId || (isPh ? 'cmp-phantom' : `cmp-eidolon-${_state.companion.baseForm || 'biped'}`);
      if (isEid) {
        const rs = (root.RuleEngine && typeof root.RuleEngine.getActiveRuleset === 'function') ? root.RuleEngine.getActiveRuleset(doc, { allowNull: true }) : null;
        if (rs && typeof rs.resolveEidolonBuilder === 'function') {
          const checkRes = rs.resolveEidolonBuilder(doc, { baseForm: _state.companion.baseForm || 'biped', evolutions: _state.companion.evolutions || [], mergeForms: Boolean(_state.companion.mergeForms) }, { effectiveLevel: activeComp?.effectiveLevel });
          if (!checkRes.valid) {
            if (typeof root.showToast === 'function') root.showToast(checkRes.errors[0]?.message || 'Invalid Eidolon evolutions.', 'error');
            return;
          }
        }
      }
      const ok = pb.saveCompanionDirect ? pb.saveCompanionDirect({
        id: (activeComp && (!activeComp.entityKind || activeComp.entityKind === _state.companion.kind)) ? activeComp.id : undefined,
        entityKind: _state.companion.kind,
        baseMonsterId: effBaseMon,
        name: _state.companion.customName || activeComp?.name || (isEid ? 'Eidolon' : (isPh ? 'Phantom' : 'Companion')),
        progression: _state.companion.draftProg,
        ...(isEid ? { baseForm: _state.companion.baseForm || 'biped', evolutions: _state.companion.evolutions || [], mergeForms: Boolean(_state.companion.mergeForms) } : {}),
        ...(isPh ? { phase: _state.companion.phantomPhase || 'ectoplasmic', emotionalFocus: _state.companion.phantomFocus || 'dedication' } : {})
      }) : false;
      if (ok) {
        close(COMPANION_ID);
        if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
      }
    });
    root.Actions.register('calm-comp:abi-inc', (el, data) => {
      const hd = String(data?.hd || '');
      if (!hd || !_state.companion.draftProg) return;
      const val = String(el?.value || '').toLowerCase();
      if (val) _state.companion.draftProg.abilityIncreases[hd] = val;
      else delete _state.companion.draftProg.abilityIncreases[hd];
      _renderCompanionBodyAndFooter();
    });
    root.Actions.register('calm-comp:feat-pick', (el, data) => {
      const hd = Number(data?.hd);
      if (!hd || !_state.companion.draftProg) return;
      const featId = String(el?.value || '').trim();
      _state.companion.draftProg.feats = (_state.companion.draftProg.feats || []).filter(f => Number(f.hd) !== hd);
      if (featId) {
        const lbl = el.options[el.selectedIndex]?.textContent?.replace(/^⚒️\s*/, '') || featId;
        _state.companion.draftProg.feats.push({ hd, featId, name: lbl, choice: '' });
      }
      _renderCompanionBodyAndFooter();
    });
    root.Actions.register('calm-comp:craft-feat', () => {
      const initialPrompt = String(_state.companion.query || '').trim();
      const restore = _suspendModalForCrafter(COMPANION_ID, () => {
        _renderCompanionBodyAndFooter();
      });
      if (root.DnDUI && typeof root.DnDUI.openRuleCrafter === 'function') {
        root.DnDUI.openRuleCrafter({ kind: 'feat', initialPrompt, allowCharacterScope: true, onClose: restore, onAfterSave: restore });
      }
    });
    root.Actions.register('calm-comp:skill-delta', (_el, data) => {
      const k = String(data?.skillKey || '');
      const delta = Number(data?.delta) || 0;
      if (!k || !delta || !_state.companion.draftProg) return;
      if (!_state.companion.draftProg.skillRanks) _state.companion.draftProg.skillRanks = {};
      const cur = Number(_state.companion.draftProg.skillRanks[k]) || 0;
      _state.companion.draftProg.skillRanks[k] = Math.max(0, cur + delta);
      _renderCompanionBodyAndFooter();
    });
    root.Actions.register('calm-comp:toggle-trick', (_el, data) => {
      const tr = String(data?.trick || '');
      if (!tr || !_state.companion.draftProg) return;
      const list = _state.companion.draftProg.tricks || (_state.companion.draftProg.tricks = []);
      const idx = list.indexOf(tr);
      if (idx >= 0) list.splice(idx, 1);
      else list.push(tr);
      _renderCompanionBodyAndFooter();
    });
    root.Actions.register('calm-comp:add-custom-trick', () => {
      if (!_state.companion.draftProg) return;
      const inp = document.getElementById('calm-comp-custom-trick');
      const val = inp ? inp.value.trim() : '';
      if (!val) return;
      if (!Array.isArray(_state.companion.draftProg.customTricks)) _state.companion.draftProg.customTricks = [];
      _state.companion.draftProg.customTricks.push(val);
      _renderCompanionBodyAndFooter();
    });
    root.Actions.register('calm-comp:remove-custom-trick', (_el, data) => {
      const idx = Number(data?.idx);
      if (!_state.companion.draftProg || !Array.isArray(_state.companion.draftProg.customTricks)) return;
      if (Number.isInteger(idx) && idx >= 0) {
        _state.companion.draftProg.customTricks.splice(idx, 1);
        _renderCompanionBodyAndFooter();
      }
    });
    root.Actions.register('calm-comp:dismiss', () => {
      const pb = _getProgBridge();
      close(COMPANION_ID);
      if (pb) pb.dismissCompanion();
    });
    root.Actions.register('calm-comp:crafter', () => {
      const initialPrompt = String(_state.companion.query || '').trim();
      const restore = _suspendModalForCrafter(COMPANION_ID, (savedMsg) => {
        if (savedMsg && savedMsg.type === 'crafter:saveEntry' && savedMsg.entry && savedMsg.entry.name) {
          _state.companion.query = String(savedMsg.entry.name || '');
          const inp = document.getElementById('calm-comp-search');
          if (inp) inp.value = _state.companion.query;
        }
        _renderCompanionBodyAndFooter();
      });
      if (root.DnDUI && typeof root.DnDUI.openRuleCrafter === 'function') {
        root.DnDUI.openRuleCrafter({ kind: 'monster', initialPrompt, allowCharacterScope: true, onClose: restore, onAfterSave: restore });
      }
    });

    // 11. Build: Custom Skill & Skill Consolidation actions
    root.Actions.register('calm-csk:preset', (el) => {
      const parts = String(el?.value || '').split('|');
      if (!parts[0]) return;
      _state.customSkill.name = parts[0];
      _state.customSkill.stat = parts[1] || 'int';
      _state.customSkill.untrained = parts[2] === 'true';
      _state.customSkill.acp = parts[3] === 'true';
      const nEl = document.getElementById('calm-csk-name');
      const sEl = document.getElementById('calm-csk-stat');
      const uEl = document.getElementById('calm-csk-untrained');
      const aEl = document.getElementById('calm-csk-acp');
      if (nEl) nEl.value = _state.customSkill.name;
      if (sEl) sEl.value = _state.customSkill.stat;
      if (uEl) uEl.checked = _state.customSkill.untrained;
      if (aEl) aEl.checked = _state.customSkill.acp;
    });
    root.Actions.register('calm-csk:name', (el) => { _state.customSkill.name = el ? el.value : ''; });
    root.Actions.register('calm-csk:stat', (el) => { _state.customSkill.stat = el ? el.value : 'int'; });
    root.Actions.register('calm-csk:ranks', (el) => { _state.customSkill.ranks = Number(el?.value) || 0; });
    root.Actions.register('calm-csk:class', (el) => { _state.customSkill.isClass = Boolean(el?.checked); });
    root.Actions.register('calm-csk:untrained', (el) => { _state.customSkill.untrained = Boolean(el?.checked); });
    root.Actions.register('calm-csk:acp', (el) => { _state.customSkill.acp = Boolean(el?.checked); });
    root.Actions.register('calm-csk:save', () => {
      const ib = _bridges.inventory || null;
      if (!ib || typeof ib.saveCustomSkillDirect !== 'function') return;
      if (!String(_state.customSkill.name || '').trim()) {
        if (typeof root.showToast === 'function') root.showToast('Please enter a skill name.', 'error');
        return;
      }
      if (ib.saveCustomSkillDirect(_state.customSkill)) {
        close(CUSTOM_SKILL_ID);
        if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
      }
    });
    root.Actions.register('calm-scm:mode', (_el, data) => {
      _state.skillConsol.merged = data?.merged === '1';
      _renderSkillConsolidationModal();
    });
    root.Actions.register('calm-scm:group-name', (el, data) => {
      const gIdx = Number(data?.groupIdx);
      const grp = _state.skillConsol.groups[gIdx];
      if (!grp || !el) return;
      const val = String(el.value || '');
      grp.name = val.trim() || 'Custom Group';
      grp.key = grp.name.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 32) || `group_${gIdx}`;
    });
    root.Actions.register('calm-scm:group-stat', (el, data) => {
      const gIdx = Number(data?.groupIdx);
      const grp = _state.skillConsol.groups[gIdx];
      if (!grp || !el) return;
      grp.stat = String(el.value || 'int').toLowerCase();
    });
    root.Actions.register('calm-scm:remove-skill', (_el, data) => {
      const gIdx = Number(data?.groupIdx);
      const skillKey = String(data?.skillKey || '');
      const grp = _state.skillConsol.groups[gIdx];
      if (!grp || !skillKey) return;
      const pb = _getProgBridge();
      const coreSkills = pb && typeof pb.getCoreSkills === 'function' ? pb.getCoreSkills() : [];
      grp.components = (grp.components || []).filter(k => k !== skillKey);
      _recalcScmGroup(grp, coreSkills);
      _renderSkillConsolidationModal();
    });
    root.Actions.register('calm-scm:add-skill', (el, data) => {
      const gIdx = Number(data?.groupIdx);
      const skillKey = el ? String(el.value || '') : '';
      const groups = _state.skillConsol.groups;
      const grp = groups[gIdx];
      if (!grp || !skillKey) return;
      const pb = _getProgBridge();
      const coreSkills = pb && typeof pb.getCoreSkills === 'function' ? pb.getCoreSkills() : [];
      groups.forEach((g, idx) => {
        if (idx !== gIdx && Array.isArray(g.components) && g.components.includes(skillKey)) {
          g.components = g.components.filter(k => k !== skillKey);
          _recalcScmGroup(g, coreSkills);
        }
      });
      if (!Array.isArray(grp.components)) grp.components = [];
      if (!grp.components.includes(skillKey)) grp.components.push(skillKey);
      _recalcScmGroup(grp, coreSkills);
      _renderSkillConsolidationModal();
    });
    root.Actions.register('calm-scm:delete-group', (_el, data) => {
      const gIdx = Number(data?.groupIdx);
      if (Number.isInteger(gIdx) && gIdx >= 0 && gIdx < _state.skillConsol.groups.length) {
        _state.skillConsol.groups.splice(gIdx, 1);
        _renderSkillConsolidationModal();
      }
    });
    root.Actions.register('calm-scm:add-group', () => {
      const groups = _state.skillConsol.groups;
      const newIdx = groups.length + 1;
      groups.push({
        key: `custom_group_${Date.now()}`,
        name: `Custom Group ${newIdx}`,
        stat: 'dex',
        acp: false,
        icon: '✨',
        components: [],
        compLabels: '',
        desc: 'Custom consolidated skill group.'
      });
      _renderSkillConsolidationModal(true);
    });
    root.Actions.register('calm-scm:reset', () => {
      const pb = _getProgBridge();
      if (pb && typeof pb.getDefaultConsolidatedSkillGroups === 'function') {
        _state.skillConsol.groups = pb.getDefaultConsolidatedSkillGroups();
        _renderSkillConsolidationModal();
      }
    });
    root.Actions.register('calm-scm:save-db', (el) => {
      _state.skillConsol.saveMasterDb = Boolean(el && el.checked);
    });
    root.Actions.register('calm-scm:dedup-raw', (el) => {
      _state.skillConsol.dedupRawRanks = Boolean(el && el.checked);
    });
    root.Actions.register('calm-scm:save', () => {
      const pb = _getProgBridge();
      if (pb && typeof pb.saveSkillConsolidation === 'function') {
        pb.saveSkillConsolidation(
          _state.skillConsol.merged,
          _state.skillConsol.groups,
          {
            saveMasterDb: _state.skillConsol.saveMasterDb,
            dedupRawRanks: Boolean(!_state.skillConsol.merged && _state.skillConsol.dedupRawRanks)
          }
        );
      }
      close(SKILL_CONSOL_ID);
      if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
      if (root.Sheet?.play?.scheduleRender) root.Sheet.play.scheduleRender();
    });

    // 12. Build: Race & Templates actions
    root.Actions.register('calm-rt:search', (el) => {
      _state.raceTpl.query = el ? el.value : '';
      _renderRaceTemplateBodyAndFooter({ resetScroll: true });
    });
    root.Actions.register('calm-rt:tab', (el, data) => {
      _state.raceTpl.tab = data?.tab === 'templates' ? 'templates' : 'races';
      const wrap = el ? el.closest('.calm-seg-track') : null;
      if (wrap) wrap.querySelectorAll('.calm-seg-btn').forEach(b => {
        const on = b.getAttribute('data-tab') === _state.raceTpl.tab;
        b.classList.toggle('is-active', on);
        b.classList.toggle('active', on);
      });
      _renderRaceTemplateBodyAndFooter({ resetScroll: true });
    });
    root.Actions.register('calm-rt:toggle-expand', (_el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta') && !ev.target.closest('.calm-m-info-btn')) return;
      if (ev && ev.target && ev.target.closest && ev.target.closest('[data-action="calm-rt:edit-crafter"]')) return;
      const k = String(data?.key || '');
      _state.raceTpl.expandedKey = (_state.raceTpl.expandedKey === k) ? '' : k;
      _renderRaceTemplateBodyAndFooter();
    });
    root.Actions.register('calm-rt:set-race-ability', (_el, data, ev) => {
      if (ev) ev.stopPropagation();
      const rawAb = String(data?.ability || '').toLowerCase().trim();
      const ab = ['str', 'dex', 'con', 'int', 'wis', 'cha'].includes(rawAb) ? rawAb : '';
      const hb = _bridges.hud || null;
      if (hb && typeof hb.setRaceAbilityChoice === 'function') {
        hb.setRaceAbilityChoice(ab);
      } else if (root.CharStore && typeof root.CharStore.dispatch === 'function') {
        root.CharStore.dispatch({
          type: 'hud/setRaceAbilityChoice',
          payload: { ability: ab },
          meta: { label: 'Racial +2 Ability', cloudSync: true }
        });
      }
      _renderRaceTemplateBodyAndFooter();
      if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
    });
    root.Actions.register('calm-rt:select-race', (_el, data, ev) => {
      if (ev) ev.stopPropagation();
      const hb = _bridges.hud || null;
      if (hb && hb.applyRace && data?.race) {
        hb.applyRace(data.race);
        _renderRaceTemplateBodyAndFooter();
        if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
      }
    });
    root.Actions.register('calm-rt:toggle-template', (_el, data, ev) => {
      if (ev) ev.stopPropagation();
      const hb = _bridges.hud || null;
      if (hb && hb.toggleTemplate && data?.id) {
        hb.toggleTemplate(data.id);
        _renderRaceTemplateBodyAndFooter();
        if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
      }
    });
    root.Actions.register('calm-rt:crafter', () => {
      const kind = _state.raceTpl.tab === 'templates' ? 'template' : 'race';
      const initialPrompt = String(_state.raceTpl.query || '').trim();
      const restore = _suspendModalForCrafter(RACE_TPL_ID, (savedMsg) => {
        if (savedMsg && savedMsg.type === 'crafter:saveEntry' && savedMsg.entry && savedMsg.entry.name) {
          _state.raceTpl.query = String(savedMsg.entry.name || '');
          const inp = document.getElementById('calm-rt-search');
          if (inp) inp.value = _state.raceTpl.query;
        }
        _renderRaceTemplateBodyAndFooter();
      });
      if (root.DnDUI && typeof root.DnDUI.openRuleCrafter === 'function') {
        root.DnDUI.openRuleCrafter({ kind, initialPrompt, allowCharacterScope: true, onClose: restore, onAfterSave: restore });
      }
    });
    root.Actions.register('calm-rt:edit-crafter', (_el, data, ev) => {
      if (ev) ev.stopPropagation();
      if (!root.DnDUI || typeof root.DnDUI.openRuleCrafter !== 'function') {
        if (typeof root.showToast === 'function') {
          root.showToast('Rule Crafter is currently unavailable.', 'warning', { wrap: true });
        }
        return;
      }
      const kind = data?.kind === 'template' ? 'template' : 'race';
      const entryId = String(data?.entryId || '').trim();
      const entryName = String(data?.entryName || '').trim();
      const hb = _bridges.hud || null;
      const doc = _getDoc();
      let entry = null;
      if (kind === 'template') {
        entry = (hb && hb.resolveTemplate ? hb.resolveTemplate(entryId || entryName) : null);
      } else {
        entry = (hb && hb.resolveRace ? hb.resolveRace(entryId || entryName) : null);
      }
      if (!entry && doc?.customEntries && typeof doc.customEntries === 'object') {
        const keyLow = entryName.toLowerCase();
        entry = (entryId && doc.customEntries[entryId])
          || Object.values(doc.customEntries).find(e => e && e.name && e.name.toLowerCase().trim() === keyLow)
          || null;
      }
      if (!entry && Array.isArray(doc?.customDb)) {
        const keyLow = entryName.toLowerCase();
        entry = doc.customDb.find(e => e && ((entryId && e.id === entryId) || (keyLow && e.name && e.name.toLowerCase().trim() === keyLow))) || null;
      }
      if (!entry && root.SrdCompendium && entryId && typeof root.SrdCompendium.getById === 'function') {
        entry = root.SrdCompendium.getById(entryId) || null;
      }
      const bridge = root.CharStore && root.CharStore.StudioBridge;
      const draft = (entry && bridge && typeof bridge.toV3CrafterDraft === 'function')
        ? bridge.toV3CrafterDraft(entry, kind)
        : entry;
      const restore = _suspendModalForCrafter(RACE_TPL_ID, (savedMsg) => {
        if (savedMsg && savedMsg.type === 'crafter:saveEntry' && savedMsg.entry && savedMsg.entry.name) {
          _state.raceTpl.query = String(savedMsg.entry.name || '');
          const inp = document.getElementById('calm-rt-search');
          if (inp) inp.value = _state.raceTpl.query;
        }
        _renderRaceTemplateBodyAndFooter();
      });
      root.DnDUI.openRuleCrafter({
        entry: draft || undefined,
        rawEntry: (entry && entry.schemaVersion !== 3) ? entry : null,
        kind,
        originalId: (entry && entry.id) || entryId || entryName || null,
        allowCharacterScope: true,
        context: {
          allowCharacterScope: true,
          kind,
          originalName: (entry && entry.name) || entryName || ''
        },
        onClose: restore,
        onAfterSave: restore
      });
    });

    // 13. Build: Ability Scores actions
    root.Actions.register('calm-abm:mode', (el, data) => {
      _state.abilityModal.mode = ['pointbuy', 'roll', 'manual'].includes(data?.mode) ? data.mode : 'pointbuy';
      _state.abilityModal.selectedPoolIdx = -1;
      const wrap = el ? el.closest('.calm-seg-track') : null;
      if (wrap) wrap.querySelectorAll('.calm-seg-btn').forEach(b => {
        const on = b.getAttribute('data-mode') === _state.abilityModal.mode;
        b.classList.toggle('is-active', on);
        b.classList.toggle('active', on);
      });
      _renderAbilityScoresBodyAndFooter();
    });
    root.Actions.register('calm-abm:budget', (_el, data) => {
      _state.abilityModal.budget = Number(data?.budget) || 28;
      _renderAbilityScoresBodyAndFooter();
    });
    root.Actions.register('calm-abm:delta', (_el, data) => {
      const k = data?.stat;
      const d = Number(data?.delta) || 0;
      if (!k || !d) return;
      const cur = Number(_state.abilityModal.scores[k]) || 10;
      const minV = _state.abilityModal.mode === 'pointbuy' ? 8 : 3;
      const maxV = _state.abilityModal.mode === 'pointbuy' ? 18 : 45;
      _state.abilityModal.scores[k] = Math.max(minV, Math.min(maxV, cur + d));
      _renderAbilityScoresBodyAndFooter();
    });
    root.Actions.register('calm-abm:set', (el, data) => {
      const k = data?.stat;
      if (!k || !el) return;
      const rawStr = String(el.value ?? '').trim();
      const parsed = Number(rawStr);
      if (!rawStr || !Number.isFinite(parsed)) {
        _renderAbilityScoresBodyAndFooter();
        return;
      }
      const minV = _state.abilityModal.mode === 'pointbuy' ? 8 : 3;
      const maxV = _state.abilityModal.mode === 'pointbuy' ? 18 : 45;
      _state.abilityModal.scores[k] = Math.max(minV, Math.min(maxV, Math.round(parsed)));
      _renderAbilityScoresBodyAndFooter();
    });
    root.Actions.register('calm-abm:roll-pool', () => {
      const pool = [];
      for (let i = 0; i < 6; i++) {
        const rolls = [0, 0, 0, 0].map(() => Math.floor(Math.random() * 6) + 1).sort((a, b) => a - b);
        pool.push(rolls[1] + rolls[2] + rolls[3]);
      }
      pool.sort((a, b) => b - a);
      _state.abilityModal.rollPool = pool;
      _state.abilityModal.selectedPoolIdx = 0;
      _renderAbilityScoresBodyAndFooter();
    });
    root.Actions.register('calm-abm:pick-chip', (_el, data) => {
      const idx = Number(data?.idx);
      _state.abilityModal.selectedPoolIdx = (_state.abilityModal.selectedPoolIdx === idx) ? -1 : idx;
      _renderAbilityScoresBodyAndFooter();
    });
    root.Actions.register('calm-abm:assign-stat', (_el, data) => {
      const k = data?.stat;
      const idx = _state.abilityModal.selectedPoolIdx;
      const val = _state.abilityModal.rollPool[idx];
      if (!k || val === undefined) return;
      _state.abilityModal.scores[k] = val;
      _state.abilityModal.rollPool.splice(idx, 1);
      _state.abilityModal.selectedPoolIdx = _state.abilityModal.rollPool.length > 0 ? 0 : -1;
      _renderAbilityScoresBodyAndFooter();
    });
    root.Actions.register('calm-abm:auto-assign', () => {
      const sorted = [..._state.abilityModal.rollPool].sort((a, b) => b - a);
      ['str', 'dex', 'con', 'int', 'wis', 'cha'].forEach((k, i) => {
        if (sorted[i] !== undefined) _state.abilityModal.scores[k] = sorted[i];
      });
      _state.abilityModal.rollPool = [];
      _state.abilityModal.selectedPoolIdx = -1;
      _renderAbilityScoresBodyAndFooter();
    });
    root.Actions.register('calm-abm:reset', () => {
      _state.abilityModal.scores = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
      _state.abilityModal.rollPool = [];
      _state.abilityModal.selectedPoolIdx = -1;
      _renderAbilityScoresBodyAndFooter();
    });
    root.Actions.register('calm-abm:apply', () => {
      const hb = _bridges.hud || null;
      if (hb && hb.setAllBaseAbilities) hb.setAllBaseAbilities(_state.abilityModal.scores, { preserveLevelIncreases: true });
      close(ABILITY_SCORES_ID);
      if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
    });

    // 14. Build: Portrait actions
    root.Actions.register('calm-port:trigger-upload', () => {
      document.getElementById('calm-port-file-input')?.click();
    });
    root.Actions.register('calm-port:upload-file', async (el) => {
      const file = el?.files?.[0];
      const hb = _bridges.hud || null;
      if (file && hb && hb.uploadPortraitFile) {
        await hb.uploadPortraitFile(file);
        _renderPortraitBodyAndFooter();
      }
    });
    root.Actions.register('calm-port:url-input', (el) => {
      _state.portrait.urlInput = el ? el.value : '';
    });
    root.Actions.register('calm-port:apply-url', () => {
      const hb = _bridges.hud || null;
      const inp = document.getElementById('calm-port-url-input');
      const val = inp ? inp.value.trim() : _state.portrait.urlInput.trim();
      if (hb && hb.setPortraitUrl) {
        hb.setPortraitUrl(val);
        _renderPortraitBodyAndFooter();
      }
    });
    root.Actions.register('calm-port:fit', (_el, data) => {
      const hb = _bridges.hud || null;
      if (hb && hb.setPortraitFit && data?.fit) {
        hb.setPortraitFit(data.fit);
        _renderPortraitBodyAndFooter();
      }
    });
    root.Actions.register('calm-port:pos', (_el, data) => {
      const hb = _bridges.hud || null;
      if (hb && hb.setPortraitPosition) {
        hb.setPortraitPosition(Number(data?.x) || 50, Number(data?.y) || 20);
        _renderPortraitBodyAndFooter();
      }
    });
    root.Actions.register('calm-port:remove', async () => {
      const hb = _bridges.hud || null;
      if (hb && hb.removePortrait) {
        await hb.removePortrait();
        _renderPortraitBodyAndFooter();
      }
    });
    root.Actions.register('calm-port:zoom-live', (el) => {
      const s = Math.max(1, Math.min(3, Number(el?.value) || 1));
      const stage = typeof document !== 'undefined' ? document.getElementById('calm-port-stage') : null;
      const img = stage ? stage.querySelector('img') : null;
      if (img) {
        img.style.transform = `scale(${s})`;
      }
      if (stage) stage.dataset.scale = String(s);
      const lbl = typeof document !== 'undefined' ? document.getElementById('calm-port-zoom-val') : null;
      if (lbl) lbl.textContent = `${Math.round(s * 100)}%`;
    });
    root.Actions.register('calm-port:zoom-commit', (el) => {
      const hb = _bridges.hud || null;
      const s = Math.max(1, Math.min(3, Number(el?.value) || 1));
      if (hb && typeof hb.setPortraitScale === 'function') {
        hb.setPortraitScale(s);
      }
    });
    root.Actions.register('calm-port:reset', () => {
      const hb = _bridges.hud || null;
      if (hb && typeof hb.setPortraitFit === 'function') hb.setPortraitFit('cover');
      if (hb && typeof hb.setPortraitTransform === 'function') {
        hb.setPortraitTransform(50, 20, 1);
      }
      _renderPortraitBodyAndFooter();
    });

    // 15. Table & House Rules actions
    root.Actions.register('calm-rules:set', (el, data) => {
      const hb = _bridges.hud || null;
      const ns = data?.ns || 'settings';
      const key = data?.key;
      if (!hb || typeof hb.applyTableRule !== 'function' || !key || !el) return;
      const val = el.type === 'checkbox' ? Boolean(el.checked) : el.value;
      hb.applyTableRule(ns, key, val);
      _renderTableRulesBodyAndFooter();
      if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
    });
    root.Actions.register('calm-rules:skill-mode', (_el, data) => {
      const hb = _bridges.hud || null;
      if (!hb || typeof hb.applyTableRule !== 'function') return;
      hb.applyTableRule('settings', 'mergeSkills', data?.merged === '1');
      _renderTableRulesBodyAndFooter();
      if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
    });
    root.Actions.register('calm-rules:toggle-boon', (_el, data) => {
      const disc = String(data?.discipline || '').toLowerCase().trim();
      const validBoons = ['spontaneous', 'prepared', 'divine', 'martial', 'warlock'];
      if (!validBoons.includes(disc)) return;
      const doc = _getDoc();
      const settingsBoons = Array.isArray(doc?.settings?.boonDisciplines)
        ? doc.settings.boonDisciplines.map(d => String(d || '').toLowerCase().trim())
        : [];
      const wasActive = settingsBoons.includes(disc)
        || (disc === 'warlock' && (doc?.settings?.warlockBoon === true || String(doc?.settings?.clMode || '').includes('Warlock Boon')));
      const entrySources = (root.RuleEngine && typeof root.RuleEngine.getEntryCasterBoonSources === 'function' && doc)
        ? root.RuleEngine.getEntryCasterBoonSources(doc)
        : [];
      const entrySrc = entrySources.find(s => s && s.disc === disc);
      if (entrySrc && !wasActive) {
        if (typeof root.showToast === 'function') {
          root.showToast(`${entrySrc.sourceKind || 'Entry'} "${entrySrc.sourceName || ''}" already grants this casting discipline via V3 Caster Chassis. Edit it in Rule Crafter to change.`, 'info', { wrap: true });
        }
        return;
      }
      if (root.CharStore && typeof root.CharStore.dispatch === 'function') {
        root.CharStore.dispatch({
          type: 'spells/toggleHomebrew',
          payload: { discipline: disc, key: disc },
          meta: { label: `Toggle Caster Boon (${disc})` }
        });
      } else if (typeof root.toggleDisciplineHomebrew === 'function') {
        root.toggleDisciplineHomebrew(disc);
      }
      _renderTableRulesBodyAndFooter();
      if (typeof root.renderCasterBoonUI === 'function') root.renderCasterBoonUI();
      if (root.Sheet?.prep?.scheduleRender) root.Sheet.prep.scheduleRender();
      if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
      if (root.Sheet?.play?.scheduleRender) root.Sheet.play.scheduleRender();
    });
    root.Actions.register('calm-rules:open-skill-groups', () => {
      close(TABLE_RULES_ID);
      openSkillConsolidationModal();
    });
    root.Actions.register('progression:open-skill-consolidation', () => {
      if (typeof document !== 'undefined') {
        document.querySelectorAll('.calm-popover:not([hidden])').forEach(p => { p.hidden = true; });
      }
      openSkillConsolidationModal();
    });

    // 16. Calm Settings actions
    root.Actions.register('calm-set:tab', (el, data) => {
      const next = ['appearance', 'ai', 'backup', 'sources'].includes(data?.tab) ? data.tab : 'appearance';
      _state.settings.tab = next;
      const wrap = el ? el.closest('.calm-seg-track') : null;
      if (wrap) wrap.querySelectorAll('.calm-seg-btn').forEach(b => {
        const on = b.getAttribute('data-tab') === next;
        b.classList.toggle('is-active', on);
        b.classList.toggle('active', on);
      });
      _renderSettingsBodyAndFooter();
      if (next === 'sources') _refreshUserPacksCache(true, { syncCloud: true });
    });
    root.Actions.register('calm-set:open-rules', () => {
      close(SETTINGS_ID);
      openTableRulesModal();
    });
    root.Actions.register('calm-set:api-input', (el) => {
      _state.settings.apiInput = el ? el.value : '';
    });
    root.Actions.register('calm-set:api-save', async () => {
      const hb = _bridges.hud || null;
      const inp = typeof document !== 'undefined' ? document.getElementById('calm-set-api-input') : null;
      const val = inp ? inp.value : _state.settings.apiInput;
      if (hb && typeof hb.saveApiKey === 'function') {
        await hb.saveApiKey(val);
        _state.settings.apiInput = val;
        refreshSettingsModal();
      }
    });
    root.Actions.register('calm-set:api-verify', async () => {
      const hb = _bridges.hud || null;
      if (hb && typeof hb.verifyApiKey === 'function') {
        await hb.verifyApiKey();
        refreshSettingsModal();
      }
    });
    root.Actions.register('calm-set:api-clear', async () => {
      const hb = _bridges.hud || null;
      if (hb && typeof hb.clearApiKey === 'function') {
        await hb.clearApiKey();
        _state.settings.apiInput = '';
        refreshSettingsModal();
      }
    });
    root.Actions.register('calm-set:api-diag', () => {
      const hb = _bridges.hud || null;
      if (hb && typeof hb.diagnoseApiKey === 'function') hb.diagnoseApiKey();
    });
    root.Actions.register('calm-set:ai-provider', (el) => {
      const hb = _bridges.hud || null;
      const nextP = el ? el.value : 'gemini';
      if (hb && typeof hb.setAiProvider === 'function') hb.setAiProvider(nextP);
      _state.settings.extApiInput = null;
      _state.settings.extModelInput = null;
      _state.settings.extEndpointInput = null;
      refreshSettingsModal();
    });
    root.Actions.register('calm-set:ext-api-input', (el) => {
      _state.settings.extApiInput = el ? el.value : '';
    });
    root.Actions.register('calm-set:ext-model-input', (el) => {
      _state.settings.extModelInput = el ? el.value : '';
    });
    root.Actions.register('calm-set:ext-endpoint-input', (el) => {
      _state.settings.extEndpointInput = el ? el.value : '';
    });
    root.Actions.register('calm-set:ext-save', () => {
      const hb = _bridges.hud || null;
      const ss = hb && typeof hb.getSettingsState === 'function' ? hb.getSettingsState() : {};
      const provider = ss.aiProvider || 'groq';
      const keyInp = typeof document !== 'undefined' ? document.getElementById('calm-set-ext-api-input') : null;
      const modInp = typeof document !== 'undefined' ? document.getElementById('calm-set-ext-model-input') : null;
      const epInp = typeof document !== 'undefined' ? document.getElementById('calm-set-ext-endpoint-input') : null;
      const apiKey = keyInp ? keyInp.value : _state.settings.extApiInput;
      const model = modInp ? modInp.value : _state.settings.extModelInput;
      const endpoint = epInp ? epInp.value : _state.settings.extEndpointInput;
      if (!String(apiKey || '').trim()) {
        if (typeof root.showToast === 'function') root.showToast('Please enter a provider API key.', 'error');
        return;
      }
      if (provider === 'openai_compat' && !String(endpoint || '').trim()) {
        if (typeof root.showToast === 'function') root.showToast('Please enter an OpenAI-Compatible endpoint URL.', 'error');
        return;
      }
      if (hb && typeof hb.saveExternalProviderConfig === 'function') {
        hb.saveExternalProviderConfig({ provider, apiKey, model, endpoint });
        _state.settings.extApiInput = apiKey;
        _state.settings.extModelInput = model;
        _state.settings.extEndpointInput = endpoint;
        refreshSettingsModal();
      }
    });
    root.Actions.register('calm-set:ext-clear', async () => {
      const hb = _bridges.hud || null;
      const ss = hb && typeof hb.getSettingsState === 'function' ? hb.getSettingsState() : {};
      if (hb && typeof hb.clearExternalProviderConfig === 'function') {
        const cleared = await hb.clearExternalProviderConfig(ss.aiProvider);
        if (cleared) {
          _state.settings.extApiInput = null;
          refreshSettingsModal();
        }
      }
    });
    root.Actions.register('calm-set:tavily-input', (el) => {
      _state.settings.tavilyInput = el ? el.value : '';
    });
    root.Actions.register('calm-set:tavily-save', () => {
      const hb = _bridges.hud || null;
      const inp = typeof document !== 'undefined' ? document.getElementById('calm-set-tavily-input') : null;
      const val = inp ? inp.value : _state.settings.tavilyInput;
      if (hb && typeof hb.saveTavilyKey === 'function') {
        const res = hb.saveTavilyKey(val);
        if (res && res.ok) {
          _state.settings.tavilyInput = val;
          refreshSettingsModal();
        }
      }
    });
    root.Actions.register('calm-set:tavily-clear', async () => {
      const hb = _bridges.hud || null;
      if (hb && typeof hb.clearTavilyKey === 'function') {
        const cleared = await hb.clearTavilyKey();
        if (cleared) {
          _state.settings.tavilyInput = '';
          refreshSettingsModal();
        }
      }
    });
    root.Actions.register('calm-set:manage-campaign', () => {
      close(SETTINGS_ID);
      openJoinCampaignModal();
    });
    root.Actions.register('calm-set:export-full', () => {
      const ib = _bridges.inventory || null;
      if (ib && typeof ib.exportFullBackup === 'function') ib.exportFullBackup();
    });
    root.Actions.register('calm-set:export-char', () => {
      const ib = _bridges.inventory || null;
      if (ib && typeof ib.exportCharacter === 'function') ib.exportCharacter();
    });
    root.Actions.register('calm-set:export-db', () => {
      const ib = _bridges.inventory || null;
      if (ib && typeof ib.exportMasterDb === 'function') ib.exportMasterDb();
    });
    root.Actions.register('calm-set:import-trigger', () => {
      document.getElementById('calm-set-import-file')?.click();
    });
    root.Actions.register('calm-set:import-file', (el) => {
      const file = el?.files?.[0];
      const ib = _bridges.inventory || null;
      if (file && ib && typeof ib.importBackupFile === 'function') {
        ib.importBackupFile(file);
        close(SETTINGS_ID);
      }
    });
    root.Actions.register('calm-set:reset-char', () => {
      close(SETTINGS_ID);
      if (typeof root.resetToCleanCharacter === 'function') root.resetToCleanCharacter();
    });
    root.Actions.register('calm-set:factory-reset', () => {
      close(SETTINGS_ID);
      if (typeof root.resetAllLocalDataToFactoryDefaults === 'function') root.resetAllLocalDataToFactoryDefaults();
    });
    root.Actions.register('calm-set:sources-search', (el) => {
      _state.settings.sourcesQuery = el ? el.value : '';
      _refreshAllowedBooksGrid();
    });
    root.Actions.register('calm-set:toggle-book', (_el, data) => {
      const code = String(data?.bookCode || '').trim();
      const hb = _bridges.hud || null;
      if (!code || !hb || typeof hb.applyTableRule !== 'function') return;
      const ss = typeof hb.getSettingsState === 'function' ? hb.getSettingsState() : { disabledBooks: [] };
      const cur = Array.isArray(ss.disabledBooks) ? ss.disabledBooks.slice() : [];
      const idx = cur.indexOf(code);
      if (idx >= 0) cur.splice(idx, 1);
      else cur.push(code);
      hb.applyTableRule('settings', 'disabledBooks', cur);
      _refreshAllowedBooksGrid();
    });
    root.Actions.register('calm-set:book-preset', (_el, data) => {
      const preset = String(data?.preset || 'all').trim();
      const hb = _bridges.hud || null;
      if (!hb || typeof hb.applyTableRule !== 'function') return;
      const ss = typeof hb.getSettingsState === 'function' ? hb.getSettingsState() : { splatbooks: [], bookCounts: {} };
      const counts = (ss.bookCounts && typeof ss.bookCounts === 'object')
        ? ss.bookCounts
        : ((root.SrdCompendium && typeof root.SrdCompendium.getBookCounts === 'function') ? root.SrdCompendium.getBookCounts() : {});
      const allCodes = (Array.isArray(ss.splatbooks) ? ss.splatbooks : [])
        .map(b => String(b?.code || '').trim())
        .filter(c => c && Number(counts[c] || 0) > 0);
      let next = [];
      if (preset === 'core') {
        const allow = new Set(['PHB', 'DMG', 'MM']);
        next = allCodes.filter(c => !allow.has(c));
      } else if (preset === 'completes') {
        const allow = new Set(['PHB', 'DMG', 'MM', 'CW', 'CD', 'CA', 'CAd', 'CM', 'CS', 'CC', 'PHB2']);
        next = allCodes.filter(c => !allow.has(c));
      }
      hb.applyTableRule('settings', 'disabledBooks', next);
      _refreshAllowedBooksGrid();
    });
    root.Actions.register('calm-set:pack-mode', (_el, data) => {
      const mode = String(data?.packMode || 'none').trim();
      _state.settings.packMode = _state.settings.packMode === mode ? 'none' : mode;
      _state.settings.packStatus = '';
      _renderSettingsBodyAndFooter();
    });
    root.Actions.register('calm-set:pack-paste-kind', (_el, data) => {
      const kind = data?.pasteKind === 'text' ? 'text' : 'json';
      _state.settings.pasteKind = kind;
      _state.settings.stagedPreview = null;
      _state.settings.packStatus = '';
      _renderSettingsBodyAndFooter();
    });
    root.Actions.register('calm-set:pack-name-input', (el) => {
      _state.settings.packName = el ? el.value : '';
    });
    root.Actions.register('calm-set:pack-url-input', (el) => {
      _state.settings.packUrl = el ? el.value : '';
    });
    root.Actions.register('calm-set:pack-cat-change', (el) => {
      _state.settings.textCategory = el ? el.value : '';
    });
    root.Actions.register('calm-set:pack-paste-input', (el) => {
      _state.settings.pasteText = el ? el.value : '';
    });
    root.Actions.register('calm-set:pack-prompt-bp', (el) => {
      _state.settings.promptBlueprint = el ? el.value : 'all';
      _renderSettingsBodyAndFooter();
    });
    root.Actions.register('calm-set:pack-copy-prompt', () => {
      const rpi = root.RulePackImporter;
      if (!rpi || typeof rpi.buildAiBulkConverterPrompt !== 'function') return;
      const text = rpi.buildAiBulkConverterPrompt({
        blueprint: _state.settings.promptBlueprint || 'all',
        packName: _state.settings.packName || 'My Custom Rule Pack'
      });
      _copyTextWithFeedback(text, 'AI Bulk Converter prompt copied');
    });
    const _maybeAutoUploadPack = async (rpi, saved, baseLabel) => {
      if (!rpi || !saved || typeof rpi.autoUploadPackIfAllowed !== 'function') {
        _state.settings.packStatus = `${baseLabel}.`;
        if (typeof root.showToast === 'function') root.showToast(baseLabel, 'success', { wrap: true });
        return;
      }
      _state.settings.packStatus = `${baseLabel} — syncing to private cloud…`;
      _renderSettingsBodyAndFooter();
      const up = await rpi.autoUploadPackIfAllowed(saved.id);
      if (up && up.uploaded) {
        const kb = Math.ceil(Number(up.record?.byteSize || 0) / 1024);
        _state.settings.packStatus = `${baseLabel} & synced to private cloud (${kb} KB gzip).`;
        if (typeof root.showToast === 'function') {
          root.showToast(`${baseLabel} & synced to private cloud`, 'success', { wrap: true });
        }
      } else if (up && up.attempted && up.error) {
        _state.settings.packStatus = `${baseLabel} locally (cloud sync failed: ${up.error}).`;
        if (typeof root.showToast === 'function') {
          root.showToast(`${baseLabel} locally; cloud sync failed: ${up.error}`, 'warning', { wrap: true });
        }
      } else {
        _state.settings.packStatus = `${baseLabel}.`;
        if (typeof root.showToast === 'function') root.showToast(baseLabel, 'success', { wrap: true });
      }
    };
    root.Actions.register('calm-set:pack-file-trigger', () => {
      if (typeof document !== 'undefined') document.getElementById('calm-set-pack-file')?.click();
    });
    root.Actions.register('calm-set:pack-file-change', (el) => {
      const file = el?.files?.[0];
      const rpi = root.RulePackImporter;
      if (!file || !rpi || typeof rpi.parseJsonPackText !== 'function') return;
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          _state.settings.packBusy = true;
          _state.settings.packStatus = `Importing ${file.name}…`;
          _renderSettingsBodyAndFooter();
          const expectedRs = _getActiveSheetRuleset();
          const parsedRes = rpi.parseJsonPackText(ev.target?.result || '', {
            fileName: file.name,
            packName: _state.settings.packName || '',
            expectedRuleset: expectedRs
          });
          if (!parsedRes.ok) {
            throw new Error((parsedRes.issues && parsedRes.issues[0]) || 'No valid V3 entries found.');
          }
          const saved = await rpi.savePack(parsedRes, { expectedRuleset: expectedRs });
          await _maybeAutoUploadPack(rpi, saved, `Installed "${saved.name}" (${saved.entryCount} entries)`);
          _state.settings.packBusy = false;
          await _refreshUserPacksCache(false);
          _syncUiAfterPackMutation();
          _renderSettingsBodyAndFooter();
        } catch (err) {
          _state.settings.packBusy = false;
          _state.settings.packStatus = `Import failed: ${err?.message || err}`;
          if (typeof root.showToast === 'function') {
            root.showToast(`Pack import failed: ${err?.message || err}`, 'error', { wrap: true });
          }
          _renderSettingsBodyAndFooter();
        } finally {
          if (el) el.value = '';
        }
      };
      reader.readAsText(file);
    });
    root.Actions.register('calm-set:pack-import-url', async () => {
      const rpi = root.RulePackImporter;
      const url = String(_state.settings.packUrl || '').trim();
      if (!rpi || typeof rpi.importFromUrl !== 'function') return;
      if (!url) {
        if (typeof root.showToast === 'function') root.showToast('Please enter a raw .json or GitHub URL.', 'error');
        return;
      }
      _state.settings.packBusy = true;
      _state.settings.packStatus = 'Fetching remote pack…';
      _renderSettingsBodyAndFooter();
      try {
        const expectedRs = _getActiveSheetRuleset();
        const res = await rpi.importFromUrl(url, { packName: _state.settings.packName || '', expectedRuleset: expectedRs });
        if (!res.ok || !res.saved) {
          throw new Error((res.issues && res.issues[0]) || 'Invalid remote pack.');
        }
        _state.settings.packMode = 'none';
        await _maybeAutoUploadPack(rpi, res.saved, `Installed "${res.saved.name}" (${res.saved.entryCount} entries) from URL`);
        _state.settings.packBusy = false;
        await _refreshUserPacksCache(false);
        _syncUiAfterPackMutation();
      } catch (err) {
        _state.settings.packBusy = false;
        _state.settings.packStatus = `URL import failed: ${err?.message || err}`;
        if (typeof root.showToast === 'function') {
          root.showToast(`URL import failed: ${err?.message || err}`, 'error', { wrap: true });
        }
      }
      _renderSettingsBodyAndFooter();
    });
    root.Actions.register('calm-set:pack-preview', () => {
      const rpi = root.RulePackImporter;
      const raw = String(_state.settings.pasteText || '').trim();
      if (!rpi || !raw) {
        if (typeof root.showToast === 'function') root.showToast('Paste JSON or rule text first.', 'error');
        return;
      }
      const activeRs = _getActiveSheetRuleset();
      if (_state.settings.pasteKind === 'json') {
        const res = rpi.parseJsonPackText(raw, { packName: _state.settings.packName || 'Pasted Rule Pack', expectedRuleset: activeRs });
        _state.settings.stagedPreview = {
          kind: 'json',
          res,
          packName: res.pack?.name || _state.settings.packName || 'Pasted Rule Pack',
          entries: res.entries,
          stats: res.stats,
          issues: res.issues
        };
        _state.settings.packStatus = res.ok
          ? `Validated ${res.entries.length} V3 entries.`
          : ((res.issues && res.issues[0]) || 'Validation failed.');
      } else {
        const res = rpi.parseBulkRuleText(raw, {
          packName: _state.settings.packName || 'Pasted Text Pack',
          categoryHint: _state.settings.textCategory || '',
          ruleset: activeRs
        });
        _state.settings.stagedPreview = {
          kind: 'text',
          packName: _state.settings.packName || 'Pasted Text Pack',
          items: res.items,
          stats: res.stats
        };
        _state.settings.packStatus = `Parsed ${res.stats.total} block(s): ${res.stats.ready} ready, ${res.stats.partial} partial.`;
      }
      _renderSettingsBodyAndFooter();
    });
    root.Actions.register('calm-set:pack-polish-ai', async () => {
      const rpi = root.RulePackImporter;
      const prev = _state.settings.stagedPreview;
      if (!rpi || !prev || prev.kind !== 'text' || !Array.isArray(prev.items)) return;
      _state.settings.packBusy = true;
      _state.settings.packStatus = 'Polishing partial rules with AI…';
      _renderSettingsBodyAndFooter();
      try {
        const outcome = await rpi.polishStagedItemsWithAi(prev.items, {
          categoryHint: _state.settings.textCategory || '',
          onProgress: (p) => {
            const msg = `AI polishing ${p.done}/${p.total}: ${p.current || ''}`;
            _state.settings.packStatus = msg;
            if (typeof document !== 'undefined') {
              const stEl = document.getElementById('calm-set-pack-status');
              if (stEl) {
                stEl.style.display = '';
                stEl.textContent = msg;
              }
            }
          }
        });
        let ready = 0; let partial = 0; let error = 0;
        prev.items.forEach((it) => {
          if (it.status === 'ready') ready++;
          else if (it.status === 'partial') partial++;
          else error++;
        });
        prev.stats = { total: prev.items.length, ready, partial, error };
        _state.settings.packBusy = false;
        _state.settings.packStatus = `AI upgraded ${outcome.upgraded}/${outcome.totalTargets} partial entry(s).`;
      } catch (err) {
        _state.settings.packBusy = false;
        _state.settings.packStatus = `AI polish failed: ${err?.message || err}`;
        if (typeof root.showToast === 'function') root.showToast(`AI polish failed: ${err?.message || err}`, 'error', { wrap: true });
      }
      _renderSettingsBodyAndFooter();
    });
    root.Actions.register('calm-set:pack-commit-staged', async () => {
      const rpi = root.RulePackImporter;
      const prev = _state.settings.stagedPreview;
      if (!rpi || !prev) return;
      _state.settings.packBusy = true;
      _state.settings.packStatus = 'Saving pack to IndexedDB…';
      _renderSettingsBodyAndFooter();
      try {
        const expectedRs = _getActiveSheetRuleset();
        let saved;
        if (prev.kind === 'json') {
          saved = await rpi.savePack(prev.res, { packName: _state.settings.packName || prev.packName, expectedRuleset: expectedRs });
        } else {
          const validEntries = (prev.items || []).filter(it => it && it.status !== 'error' && it.entry).map(it => it.entry);
          saved = await rpi.savePack(validEntries, { packName: _state.settings.packName || prev.packName || 'Bulk Text Pack', ruleset: expectedRs, expectedRuleset: expectedRs });
        }
        _state.settings.packMode = 'none';
        _state.settings.pasteText = '';
        _state.settings.stagedPreview = null;
        await _maybeAutoUploadPack(rpi, saved, `Saved "${saved.name}" (${saved.entryCount} entries)`);
        _state.settings.packBusy = false;
        await _refreshUserPacksCache(false);
        _syncUiAfterPackMutation();
      } catch (err) {
        _state.settings.packBusy = false;
        _state.settings.packStatus = `Save failed: ${err?.message || err}`;
        if (typeof root.showToast === 'function') root.showToast(`Save failed: ${err?.message || err}`, 'error', { wrap: true });
      }
      _renderSettingsBodyAndFooter();
    });
    root.Actions.register('calm-set:pack-toggle', async (_el, data) => {
      const rpi = root.RulePackImporter;
      const packId = String(data?.packId || '').trim();
      if (!rpi || !packId) return;
      const cur = (_state.settings.packsCache || []).find(p => p && p.id === packId);
      const activeRs = _getActiveSheetRuleset();
      if (cur && String(cur.ruleset || 'dnd35').trim().toLowerCase() !== activeRs) {
        if (typeof root.showToast === 'function') root.showToast(`Cannot enable ${String(cur.ruleset || 'unknown').toUpperCase()} pack on ${activeRs.toUpperCase()} character.`, 'error');
        return;
      }
      const nextEnabled = cur ? cur.enabled === false : true;
      await rpi.setPackEnabled(packId, nextEnabled);
      await _refreshUserPacksCache(false);
      _syncUiAfterPackMutation();
      _renderSettingsBodyAndFooter();
    });
    root.Actions.register('calm-set:pack-refresh', async (_el, data) => {
      const rpi = root.RulePackImporter;
      const packId = String(data?.packId || '').trim();
      if (!rpi || !packId) return;
      _state.settings.packBusy = true;
      _state.settings.packStatus = 'Checking remote URL for updates…';
      _renderSettingsBodyAndFooter();
      try {
        const res = await rpi.refreshPackFromUrl(packId);
        if (!res || !res.ok || !res.saved) {
          throw new Error((res && res.issues && res.issues[0]) || 'Remote pack returned no valid V3 entries.');
        }
        _state.settings.packBusy = false;
        _state.settings.packStatus = `Updated "${res.saved.name}" (v${res.saved.version}, ${res.saved.entryCount} entries).`;
        if (typeof root.showToast === 'function') root.showToast(`Updated "${res.saved.name}"`, 'success');
        await _refreshUserPacksCache(false);
        _syncUiAfterPackMutation();
      } catch (err) {
        _state.settings.packBusy = false;
        _state.settings.packStatus = `Update failed: ${err?.message || err}`;
        if (typeof root.showToast === 'function') root.showToast(`Update failed: ${err?.message || err}`, 'error', { wrap: true });
      }
      _renderSettingsBodyAndFooter();
    });
    root.Actions.register('calm-set:pack-export', async (_el, data) => {
      const rpi = root.RulePackImporter;
      const packId = String(data?.packId || '').trim();
      if (!rpi || !packId) return;
      const ok = await rpi.downloadPackJson(packId);
      if (ok && typeof root.showToast === 'function') root.showToast('Rule pack exported as V3 .json', 'success');
    });
    root.Actions.register('calm-set:pack-delete', async (_el, data) => {
      const rpi = root.RulePackImporter;
      const packId = String(data?.packId || '').trim();
      if (!rpi || !packId) return;
      const target = (_state.settings.packsCache || []).find(p => p && p.id === packId);
      const label = target ? target.name : packId;
      const isSignedIn = Boolean(root.SupabaseAuth && typeof root.SupabaseAuth.isLocalMode === 'function' && !root.SupabaseAuth.isLocalMode());
      const deleteFromCloudToo = Boolean(target && target.cloudSynced && isSignedIn);
      const confirmMsg = deleteFromCloudToo
        ? `Delete "${label}" from BOTH browser storage and Supabase Cloud? (Deleting only locally would re-download it on next sync.)`
        : `Delete custom rule pack "${label}" from browser storage?`;
      const ok = (root.DnDUI && typeof root.DnDUI.confirm === 'function')
        ? await root.DnDUI.confirm(confirmMsg, { tone: 'danger' })
        : false;
      if (!ok) return;
      try {
        if (deleteFromCloudToo && typeof rpi.removePackFromCloud === 'function') {
          await rpi.removePackFromCloud(packId);
        }
        await rpi.deletePack(packId);
        _state.settings.packStatus = deleteFromCloudToo
          ? `Deleted "${label}" from browser and cloud.`
          : `Deleted "${label}".`;
      } catch (err) {
        _state.settings.packStatus = `Delete failed: ${err?.message || err}`;
        if (typeof root.showToast === 'function') root.showToast(`Delete failed: ${err?.message || err}`, 'error', { wrap: true });
      }
      await _refreshUserPacksCache(false);
      _syncUiAfterPackMutation();
      _renderSettingsBodyAndFooter();
    });
    root.Actions.register('calm-set:pack-cloud-sync', async () => {
      const rpi = root.RulePackImporter;
      if (!rpi || typeof rpi.syncCloudPacks !== 'function') return;
      _state.settings.packBusy = true;
      _state.settings.packStatus = 'Syncing cloud rule packs…';
      _renderSettingsBodyAndFooter();
      try {
        const res = await rpi.syncCloudPacks();
        _state.settings.packBusy = false;
        _state.settings.packStatus = res.missingTable
          ? 'Cloud rule pack schema is not configured in Supabase yet.'
          : (res.synced
            ? `Cloud sync done (${res.cloudPacks} cloud, ${res.downloaded} updated, ${res.pruned} removed).`
            : (res.error
              ? `Cloud sync failed: ${res.error}`
              : 'Cloud sync unavailable in local/offline mode.'));
        if (res.synced && typeof root.showToast === 'function') {
          root.showToast(`Cloud packs synced (${res.cloudPacks})`, 'success');
        } else if (!res.synced && res.error && typeof root.showToast === 'function') {
          root.showToast(`Cloud sync failed: ${res.error}`, 'error', { wrap: true });
        }
        await _refreshUserPacksCache(false);
        _syncUiAfterPackMutation();
      } catch (err) {
        _state.settings.packBusy = false;
        _state.settings.packStatus = `Cloud sync failed: ${err?.message || err}`;
        if (typeof root.showToast === 'function') root.showToast(`Cloud sync failed: ${err?.message || err}`, 'error', { wrap: true });
      }
      _renderSettingsBodyAndFooter();
    });
    root.Actions.register('calm-set:pack-cloud-upload', async (_el, data) => {
      const rpi = root.RulePackImporter;
      const packId = String(data?.packId || '').trim();
      if (!rpi || !packId || typeof rpi.uploadPackToCloud !== 'function') return;
      _state.settings.packBusy = true;
      _state.settings.packStatus = 'Compressing and uploading pack to private cloud…';
      _renderSettingsBodyAndFooter();
      try {
        const saved = await rpi.uploadPackToCloud(packId);
        _state.settings.packBusy = false;
        _state.settings.packStatus = `Uploaded "${saved.name}" to private cloud (${Math.ceil(Number(saved.byteSize || 0) / 1024)} KB gzip).`;
        if (typeof root.showToast === 'function') root.showToast(`Uploaded "${saved.name}" to private cloud`, 'success');
        await _refreshUserPacksCache(false);
      } catch (err) {
        _state.settings.packBusy = false;
        _state.settings.packStatus = `Cloud upload failed: ${err?.message || err}`;
        if (typeof root.showToast === 'function') root.showToast(`Cloud upload failed: ${err?.message || err}`, 'error', { wrap: true });
      }
      _renderSettingsBodyAndFooter();
    });
    root.Actions.register('calm-set:pack-cloud-share-open', async (_el, data) => {
      const packId = String(data?.packId || '').trim();
      if (!packId) return;
      const target = (_state.settings.packsCache || []).find(p => p && p.id === packId);
      if (!target) return;
      if (_state.settings.shareEditorPackId === packId) {
        _state.settings.shareEditorPackId = '';
        _renderSettingsBodyAndFooter();
        return;
      }
      _state.settings.shareEditorPackId = packId;
      _state.settings.shareDraftMode = target.shareMode === 'campaigns' ? 'campaigns' : 'private';
      _state.settings.shareDraftCampaignIds = Array.isArray(target.sharedCampaignIds) ? target.sharedCampaignIds.slice() : [];
      if (root.SupabaseAuth && typeof root.SupabaseAuth.fetchAllMyCampaigns === 'function') {
        try {
          const camps = await root.SupabaseAuth.fetchAllMyCampaigns();
          if (_state.settings.shareEditorPackId !== packId) return;
          _state.settings.myCampaignsCache = camps;
        } catch (err) {
          if (typeof root.reportError === 'function') root.reportError('calm-set:fetchAllMyCampaigns', err);
        }
      }
      if (_state.settings.shareEditorPackId !== packId) return;
      _renderSettingsBodyAndFooter();
    });
    root.Actions.register('calm-set:pack-cloud-share-mode', (_el, data) => {
      const next = data?.shareMode === 'campaigns' ? 'campaigns' : 'private';
      _state.settings.shareDraftMode = next;
      _renderSettingsBodyAndFooter();
    });
    root.Actions.register('calm-set:pack-cloud-share-camp', (el, data) => {
      const cid = String(data?.campId || '').trim();
      if (!cid) return;
      const cur = new Set(Array.isArray(_state.settings.shareDraftCampaignIds) ? _state.settings.shareDraftCampaignIds : []);
      if (el && el.checked) cur.add(cid);
      else cur.delete(cid);
      _state.settings.shareDraftCampaignIds = Array.from(cur);
    });
    root.Actions.register('calm-set:pack-cloud-share-cancel', () => {
      _state.settings.shareEditorPackId = '';
      _renderSettingsBodyAndFooter();
    });
    root.Actions.register('calm-set:pack-cloud-share-save', async (_el, data) => {
      const rpi = root.RulePackImporter;
      const packId = String(data?.packId || _state.settings.shareEditorPackId || '').trim();
      if (!rpi || !packId || typeof rpi.updatePackCloudSharing !== 'function') return;
      _state.settings.packBusy = true;
      _state.settings.packStatus = 'Updating cloud sharing settings…';
      _renderSettingsBodyAndFooter();
      try {
        const rawMode = _state.settings.shareDraftMode === 'campaigns' ? 'campaigns' : 'private';
        const rawCids = rawMode === 'campaigns' ? (_state.settings.shareDraftCampaignIds || []) : [];
        const coercedToPrivate = rawMode === 'campaigns' && rawCids.length === 0;
        const mode = coercedToPrivate ? 'private' : rawMode;
        const cids = mode === 'campaigns' ? rawCids : [];
        await rpi.updatePackCloudSharing(packId, { shareMode: mode, sharedCampaignIds: cids });
        _state.settings.packBusy = false;
        _state.settings.shareEditorPackId = '';
        _state.settings.packStatus = mode === 'campaigns'
          ? `Shared with ${cids.length} campaign(s).`
          : (coercedToPrivate ? 'No campaigns selected — saved as Private (Only Me).' : 'Set to Only Me (Private).');
        if (typeof root.showToast === 'function') {
          root.showToast(coercedToPrivate ? 'No campaigns selected — saved as Private (Only Me).' : 'Pack sharing updated', coercedToPrivate ? 'info' : 'success');
        }
        await _refreshUserPacksCache(false);
        _syncUiAfterPackMutation();
      } catch (err) {
        _state.settings.packBusy = false;
        _state.settings.packStatus = `Sharing update failed: ${err?.message || err}`;
        if (typeof root.showToast === 'function') root.showToast(`Sharing update failed: ${err?.message || err}`, 'error', { wrap: true });
      }
      _renderSettingsBodyAndFooter();
    });
    root.Actions.register('calm-set:pack-cloud-remove', async (_el, data) => {
      const rpi = root.RulePackImporter;
      const packId = String(data?.packId || '').trim();
      if (!rpi || !packId || typeof rpi.removePackFromCloud !== 'function') return;
      const target = (_state.settings.packsCache || []).find(p => p && p.id === packId);
      const label = target ? target.name : packId;
      const ok = (root.DnDUI && typeof root.DnDUI.confirm === 'function')
        ? await root.DnDUI.confirm(`Remove "${label}" from cloud storage and unshare it from campaigns? (Your local browser copy will remain.)`, { tone: 'danger' })
        : false;
      if (!ok) return;
      _state.settings.packBusy = true;
      _state.settings.packStatus = `Removing "${label}" from cloud…`;
      _renderSettingsBodyAndFooter();
      try {
        await rpi.removePackFromCloud(packId);
        _state.settings.packBusy = false;
        if (_state.settings.shareEditorPackId === packId) _state.settings.shareEditorPackId = '';
        _state.settings.packStatus = `Removed "${label}" from cloud (kept locally).`;
        if (typeof root.showToast === 'function') root.showToast('Removed pack from cloud', 'success');
        await _refreshUserPacksCache(false);
        _syncUiAfterPackMutation();
      } catch (err) {
        _state.settings.packBusy = false;
        _state.settings.packStatus = `Cloud remove failed: ${err?.message || err}`;
        if (typeof root.showToast === 'function') root.showToast(`Cloud remove failed: ${err?.message || err}`, 'error', { wrap: true });
      }
      _renderSettingsBodyAndFooter();
    });
    root.Actions.register('calm-set:copy-errors', () => {
      const ss = _bridges.hud && typeof _bridges.hud.getSettingsState === 'function' ? _bridges.hud.getSettingsState() : { errorLog: [] };
      const errs = Array.isArray(ss.errorLog) ? ss.errorLog : [];
      const text = (typeof root.errorLogAsText === 'function')
        ? root.errorLogAsText()
        : errs.map(e => `[${e.at ? new Date(e.at).toISOString() : ''}] ${e.context || e.source || 'Error'}: ${e.message || String(e)}`).join('\n');
      const done = () => {
        if (typeof root.notify === 'function') root.notify('Error log copied', 'success');
        else if (typeof root.showToast === 'function') root.showToast('Error log copied', 'success');
      };
      const fallbackCopy = () => {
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
        } catch (err) {
          if (typeof root.reportError === 'function') root.reportError('calm-set:copyErrors', err);
          if (typeof root.notify === 'function') root.notify('Could not copy the error log', 'error');
        }
      };
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(done, fallbackCopy);
      } else {
        fallbackCopy();
      }
    });
    root.Actions.register('calm-set:clear-errors', async () => {
      const ok = (root.DnDUI && typeof root.DnDUI.confirm === 'function')
        ? await root.DnDUI.confirm('Clear all recorded session errors?', { tone: 'danger' })
        : true;
      if (!ok) return;
      try { localStorage.removeItem('dnd_error_log'); } catch (err) { if (typeof root.reportError === 'function') root.reportError('calm-set:clearErrors', err); }
      if (typeof root.reportError === 'function') root.reportError._log = [];
      const hb = _bridges.hud || null;
      if (hb && typeof hb.clearErrorLog === 'function') hb.clearErrorLog();
      refreshSettingsModal();
    });
    root.Actions.register('calm-set:open-char-db', () => {
      close(SETTINGS_ID);
      openCharDbModal();
    });
    root.Actions.register('calm-chardb:search', (el) => {
      _state.charDb.query = el ? el.value : '';
      _state.charDb.expandedKey = '';
      _renderCharDbBodyAndFooter();
    });
    root.Actions.register('calm-chardb:filter', (_el, data) => {
      const next = ['all', 'custom', 'campaign', 'snapshot'].includes(data?.filter) ? data.filter : 'all';
      _state.charDb.filter = next;
      _state.charDb.expandedKey = '';
      _renderCharDbBodyAndFooter();
    });
    root.Actions.register('calm-chardb:toggle-expand', (_el, data) => {
      const key = String(data?.entryId || data?.key || '');
      if (!key) return;
      _state.charDb.expandedKey = _state.charDb.expandedKey === key ? '' : key;
      _renderCharDbBodyAndFooter();
    });
    root.Actions.register('calm-chardb:edit', (_el, data) => {
      const key = String(data?.key || '');
      const item = _collectCharDbEntries().find(it => it.key === key);
      if (!item) return;
      if (!root.DnDUI || typeof root.DnDUI.openRuleCrafter !== 'function') {
        if (typeof root.showToast === 'function') {
          root.showToast('Rule Crafter is currently unavailable.', 'warning', { wrap: true });
        }
        return;
      }
      close(CHAR_DB_ID);
      root.DnDUI.openRuleCrafter({
        entry: item.entry,
        rawEntry: item.entry && item.entry.schemaVersion !== 3 ? item.entry : null,
        kind: item.kindForCrafter,
        originalId: item.id || item.name,
        allowCharacterScope: true
      });
    });
    root.Actions.register('calm-chardb:new', () => {
      if (!root.DnDUI || typeof root.DnDUI.openRuleCrafter !== 'function') {
        if (typeof root.showToast === 'function') {
          root.showToast('Rule Crafter is currently unavailable.', 'warning', { wrap: true });
        }
        return;
      }
      close(CHAR_DB_ID);
      root.DnDUI.openRuleCrafter({ allowCharacterScope: true });
    });
    root.Actions.register('calm-chardb:delete', async (_el, data) => {
      const key = String(data?.key || '');
      const item = _collectCharDbEntries().find(it => it.key === key);
      if (!item) return;
      const ok = (root.DnDUI && typeof root.DnDUI.confirm === 'function')
        ? await root.DnDUI.confirm(`Delete "${item.name}" (${item.originLabel}) from Character DB?`, {
          title: 'Delete Character DB Entry',
          confirmLabel: 'Delete Entry',
          tone: 'danger'
        })
        : false;
      if (!ok) return;
      if (_deleteCharDbEntry(item)) {
        if (typeof root.showToast === 'function') {
          root.showToast(`Removed "${item.name}" from Character DB.`, 'info', { wrap: true });
        }
        refreshCharDbModal();
      }
    });
    root.Actions.register('calm-chardb:back-settings', () => {
      close(CHAR_DB_ID);
      openSettingsModal('sources');
    });
    root.Actions.register('calm-slots:source', (el, data) => {
      if (!data?.source) return;
      _state.slots.sourceKey = String(data.source);
      if (_state.slots.sourceKey === 'psionics' || _state.slots.sourceKey === 'incarnum' || _state.slots.sourceKey === 'pact') {
        _renderSpellSlotsModalBody();
        return;
      }
      const cb = _bridges.combat || null;
      if (cb && typeof cb.switchModalSlotSource === 'function') cb.switchModalSlotSource(_state.slots.sourceKey);
      else _renderSpellSlotsModalBody();
    });
    root.Actions.register('calm-slots:toggle-all', () => {
      _state.slots.showAll = !_state.slots.showAll;
      _renderSpellSlotsModalBody();
    });
    root.Actions.register('calm-slots:subsys-delta', (_el, data) => {
      const doc = _getDoc();
      if (!doc) return;
      const sys = String(data?.sys || '');
      const field = String(data?.field || '');
      const delta = Number(data?.delta) || 0;
      if (!delta) return;
      if (sys === 'psionics' && field === 'dmBonusPP') {
        if (!doc.psionics || typeof doc.psionics !== 'object') doc.psionics = {};
        const prevMax = Number(root.CharStore?.getSheet?.()?.subsystems?.psionics?.maxPP) || 0;
        const prevCur = doc.psionics.currentPP !== undefined ? Number(doc.psionics.currentPP) : prevMax;
        doc.psionics.dmBonusPP = (Number(doc.psionics.dmBonusPP) || 0) + delta;
        const nextSheet = root.CharStore?.recompute?.();
        const nextMax = Number(nextSheet?.subsystems?.psionics?.maxPP) || 0;
        if (delta > 0) doc.psionics.currentPP = Math.min(nextMax, Math.max(0, prevCur + delta));
        else doc.psionics.currentPP = Math.min(nextMax, Math.max(0, prevCur));
      } else if (sys === 'incarnum' && ['dmBonusEssentia', 'dmBonusSoulmelds', 'dmBonusBinds'].includes(field)) {
        if (!doc.incarnum || typeof doc.incarnum !== 'object') doc.incarnum = {};
        doc.incarnum[field] = (Number(doc.incarnum[field]) || 0) + delta;
      } else if (sys === 'pact' && field === 'dmBonusVestiges') {
        if (!doc.pactMagic || typeof doc.pactMagic !== 'object') doc.pactMagic = {};
        doc.pactMagic.dmBonusVestiges = (Number(doc.pactMagic.dmBonusVestiges) || 0) + delta;
      } else {
        return;
      }
      _commitSlotSubsystemMutation();
    });
    root.Actions.register('calm-slots:restore-pp', () => {
      const doc = _getDoc();
      if (!doc) return;
      if (!doc.psionics || typeof doc.psionics !== 'object') doc.psionics = {};
      const nextSheet = root.CharStore?.recompute?.();
      const maxPP = Number(nextSheet?.subsystems?.psionics?.maxPP) || 0;
      doc.psionics.currentPP = maxPP;
      _commitSlotSubsystemMutation();
    });
    root.Actions.register('build:open-skill-breakdown', () => {
      openSkillBreakdownModal();
    });
    root.Actions.register('calm-skb:clear-cc', () => {
      const pb = _getProgBridge();
      if (pb && typeof pb.clearClassSkillCrossCosts === 'function') pb.clearClassSkillCrossCosts();
      const parts = _buildSkillBreakdownParts();
      if (parts) root.UI.Calm.Modal.update(SKILL_BREAKDOWN_ID, parts);
    });
    root.Actions.register('calm-skb:dedup-raw', () => {
      const pb = _getProgBridge();
      if (pb && typeof pb.saveSkillConsolidation === 'function') {
        const groups = pb.getConsolidatedSkillGroups ? pb.getConsolidatedSkillGroups() : [];
        pb.saveSkillConsolidation(false, groups, { dedupRawRanks: true });
      }
      if (root.Sheet?.build?.scheduleRender) root.Sheet.build.scheduleRender();
      const parts = _buildSkillBreakdownParts();
      if (parts) root.UI.Calm.Modal.update(SKILL_BREAKDOWN_ID, parts);
    });
    root.Actions.register('calm-skb:recalc-budget', () => {
      const pb = _getProgBridge();
      if (pb && typeof pb.recalculateSkillPoints === 'function') pb.recalculateSkillPoints();
      const parts = _buildSkillBreakdownParts();
      if (parts) root.UI.Calm.Modal.update(SKILL_BREAKDOWN_ID, parts);
    });
    root.Actions.register('calm-skb:open-scm', () => {
      close(SKILL_BREAKDOWN_ID);
      openSkillConsolidationModal();
    });

    // 19. Add Buff / Debuff Modal actions
    root.Actions.register('calm-buff:mode', (_el, data) => {
      _state.addBuff.mode = data?.mode === 'debuff' ? 'debuff' : 'buff';
      _state.addBuff.selectedEntry = null;
      _state.addBuff.source = _state.addBuff.mode === 'debuff' ? 'Condition' : 'Spell';
      _state.addBuff.bonusType = _state.addBuff.mode === 'debuff' ? 'Penalty' : 'Enhancement';
      _state.addBuff.aiStatus = '';
      _renderAddBuffBodyAndFooter({ updateToolbar: true });
      _refreshAddBuffSearch();
    });
    root.Actions.register('calm-buff:tab', (_el, data) => {
      _state.addBuff.tab = data?.tab === 'manual' ? 'manual' : 'spotlight';
      _renderAddBuffBodyAndFooter({ updateToolbar: true });
    });
    root.Actions.register('calm-buff:cl', (el) => {
      const n = Math.max(1, Math.min(40, parseInt(el?.value, 10) || 1));
      _state.addBuff.cl = n;
      if (_state.addBuff.selectedEntry) {
        _selectAddBuffEntry(_state.addBuff.selectedEntry, true);
      }
    });
    root.Actions.register('calm-buff:search', (el) => {
      _state.addBuff.query = el ? el.value : '';
      _state.addBuff.aiStatus = '';
      _refreshAddBuffSearch();
    });
    root.Actions.register('calm-buff:search-key', (_el, _data, ev) => {
      if (ev && ev.key === 'Enter') {
        ev.preventDefault();
        root.Actions.invoke('calm-buff:ai');
      }
    });
    root.Actions.register('calm-buff:ai', async () => {
      const ib = _bridges.inventory || null;
      const q = String(_state.addBuff.query || '').trim();
      if (!ib || typeof ib.queryAiBuffDirect !== 'function') return;
      if (!q) {
        _state.addBuff.aiStatus = 'Type a spell, buff, or condition name above first.';
        _renderAddBuffBodyAndFooter();
        return;
      }
      _state.addBuff.aiStatus = `Querying Rule Master for "${q}"…`;
      _renderAddBuffBodyAndFooter();
      const res = await ib.queryAiBuffDirect(q, _state.addBuff.mode === 'debuff');
      if (res && res.ok && res.entry) {
        _state.addBuff.aiStatus = `✓ Loaded "${res.entry.name}" (${res.source}).`;
        _selectAddBuffEntry(res.entry);
      } else {
        _state.addBuff.aiStatus = res?.error || `"${q}" not found.`;
        _renderAddBuffBodyAndFooter();
      }
    });
    root.Actions.register('calm-buff:quick-pick', async (_el, data) => {
      const ib = _bridges.inventory || null;
      if (!ib) return;
      const presets = ib.getBuffPresets ? ib.getBuffPresets(_state.addBuff.mode === 'debuff') : [];
      const found = presets.find(p => p.key === data?.preset);
      if (!found) return;
      if (found.entry) {
        _selectAddBuffEntry(found.entry);
        return;
      }
      if (found.query && ib.searchBuffCandidates) {
        const list = await ib.searchBuffCandidates(found.query, _state.addBuff.mode === 'debuff', _state.addBuff.cl);
        const exact = (list || []).find(c => String(c.name || '').toLowerCase() === found.query.toLowerCase()) || (list || [])[0];
        if (exact) _selectAddBuffEntry(exact);
      }
    });
    root.Actions.register('calm-buff:toggle-expand', (_el, data, ev) => {
      if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-m-row-cta') && !ev.target.closest('.calm-m-info-btn')) return;
      const key = String(data?.key || '');
      _state.addBuff.expandedKey = _state.addBuff.expandedKey === key ? '' : key;
      _renderAddBuffBodyAndFooter();
    });
    root.Actions.register('calm-buff:pick-entry', (_el, data, ev) => {
      if (ev) ev.stopPropagation();
      const idx = Number(data?.idx);
      const cand = _state.addBuff.candidates[idx];
      if (cand) _selectAddBuffEntry(cand);
    });
    root.Actions.register('calm-buff:energy', (_el, data) => {
      if (!data?.energy) return;
      _state.addBuff.chosenEnergy = data.energy;
      if (_state.addBuff.selectedEntry) {
        _selectAddBuffEntry(_state.addBuff.selectedEntry, true);
      }
    });
    root.Actions.register('calm-buff:target-weapon', (el) => {
      _state.addBuff.targetWeapon = el ? el.value : '';
    });
    root.Actions.register('calm-buff:field', (el, data) => {
      const f = data?.field;
      if (!f || !el) return;
      if (f === 'saveToDb') _state.addBuff.saveToDb = Boolean(el.checked);
      else _state.addBuff[f] = el.value;
      if (['name', 'source', 'bonusType', 'notes'].includes(f)) _state.addBuff.manualEdited = true;
    });
    root.Actions.register('calm-buff:add-row', () => {
      const isDebuff = _state.addBuff.mode === 'debuff';
      _state.addBuff.manualEdited = true;
      const rawBt = String(_state.addBuff.bonusType || (isDebuff ? 'penalty' : 'enhancement')).toLowerCase().trim();
      const btSlug = rawBt.replace(/\s*\(stacks\)\s*/g, '').replace(/[^a-z]+/g, '_').replace(/^_|_$/g, '');
      const seedType = btSlug === 'natural_armor' ? 'natural_enhancement' : (btSlug || (isDebuff ? 'penalty' : 'enhancement'));
      _state.addBuff.statRows.push({
        target: isDebuff ? 'attack.all' : 'ability.str',
        value: isDebuff ? -2 : 2,
        formula: isDebuff ? '-2' : '2',
        type: seedType,
        condition: null
      });
      _renderAddBuffBodyAndFooter();
    });
    root.Actions.register('calm-buff:remove-row', (_el, data) => {
      const idx = Number(data?.idx);
      if (!Number.isInteger(idx)) return;
      _state.addBuff.manualEdited = true;
      _state.addBuff.statRows.splice(idx, 1);
      _renderAddBuffBodyAndFooter();
    });
    root.Actions.register('calm-buff:row-change', (el, data) => {
      const idx = Number(data?.idx);
      const f = data?.field;
      const row = _state.addBuff.statRows[idx];
      if (!row || !f || !el) return;
      _state.addBuff.manualEdited = true;
      if (f === 'formula') {
        row.formula = String(el.value || '').trim();
        const num = Number(row.formula);
        row.value = !Number.isNaN(num) ? num : 0;
      } else if (f === 'condition') {
        row.condition = String(el.value || '').trim() || null;
      } else {
        row[f] = el.value;
      }
    });
    root.Actions.register('calm-buff:add-roll', () => {
      _state.addBuff.manualEdited = true;
      _state.addBuff.rollRows.push({ kind: 'Damage', dice: '1d6', dmgType: 'Fire' });
      _renderAddBuffBodyAndFooter();
    });
    root.Actions.register('calm-buff:remove-roll', (_el, data) => {
      const idx = Number(data?.idx);
      if (!Number.isInteger(idx)) return;
      _state.addBuff.manualEdited = true;
      _state.addBuff.rollRows.splice(idx, 1);
      _renderAddBuffBodyAndFooter();
    });
    root.Actions.register('calm-buff:roll-change', (el, data) => {
      const idx = Number(data?.idx);
      const f = data?.field;
      const row = _state.addBuff.rollRows[idx];
      if (!row || !f || !el) return;
      _state.addBuff.manualEdited = true;
      const prevKind = row.kind;
      row[f] = f === 'dice' ? String(el.value || '').trim() : el.value;
      if (f === 'kind' && row.kind !== prevKind) _renderAddBuffBodyAndFooter();
    });
    root.Actions.register('calm-buff:add-defense', () => {
      _state.addBuff.manualEdited = true;
      _state.addBuff.defenseRows.push({ mode: 'DR', value: '5', what: 'magic' });
      _renderAddBuffBodyAndFooter();
    });
    root.Actions.register('calm-buff:remove-defense', (_el, data) => {
      const idx = Number(data?.idx);
      if (!Number.isInteger(idx)) return;
      _state.addBuff.manualEdited = true;
      _state.addBuff.defenseRows.splice(idx, 1);
      _renderAddBuffBodyAndFooter();
    });
    root.Actions.register('calm-buff:defense-change', (el, data) => {
      const idx = Number(data?.idx);
      const f = data?.field;
      const row = _state.addBuff.defenseRows[idx];
      if (!row || !f || !el) return;
      _state.addBuff.manualEdited = true;
      row[f] = String(el.value || '');
      if (f === 'mode') _renderAddBuffBodyAndFooter();
    });
    root.Actions.register('calm-buff:open-crafter', () => {
      const st = _state.addBuff;
      const ib = _bridges.inventory || null;
      const meta = (ib && typeof ib.getBuffV2Meta === 'function') ? ib.getBuffV2Meta() : {};
      const validFlags = new Set((meta.booleanFlags || []).map(f => f.key));
      const reNormBtype = (t) => (root.RuleEngine && typeof root.RuleEngine.normalizeV3BonusType === 'function')
        ? root.RuleEngine.normalizeV3BonusType(t)
        : String(t || 'Untyped').replace(/\b\w/g, c => c.toUpperCase());
      const effects = [];
      (st.statRows || []).forEach(m => {
        if (!m || !m.target) return;
        const fStr = m.formula !== undefined && m.formula !== null ? String(m.formula).trim() : '';
        const isFx = Boolean(fStr && isNaN(Number(fStr)));
        const val = !isFx ? (Number(fStr || m.value) || 0) : 0;
        const blk = { type: 'stat', targets: [m.target], mode: isFx ? 'formula' : 'flat', value: val, btype: reNormBtype(m.type) };
        if (isFx || (fStr && fStr !== String(val))) blk.formula = fStr;
        if (m.condition) blk.condition = m.condition;
        effects.push(blk);
      });
      (st.rollRows || []).forEach(r => {
        if (!r || !String(r.dice || '').trim()) return;
        const dStr = String(r.dice).trim();
        const isFx = /@|\b(?:floor|ceil|min|max)\b/i.test(dStr);
        const blk = { type: 'roll', kind: r.kind || 'Damage', scaling: isFx ? 'formula' : 'flat', dice: dStr };
        if (r.kind === 'Temp HP') blk.tempHpFormula = dStr;
        if (r.dmgType && r.kind === 'Damage') blk.dmgType = r.dmgType;
        effects.push(blk);
      });
      (st.defenseRows || []).forEach(d => {
        if (!d || !d.mode) return;
        if (String(d.mode).toLowerCase().startsWith('sense')) {
          effects.push({ type: 'effect', effectKind: 'sense', sense: d.what || 'Darkvision', value: Number(d.value) || 60 });
        } else {
          const blk = { type: 'defense', mode: d.mode };
          if (d.mode === 'Spell Resistance' && /@level|@hd/i.test(String(d.value || ''))) blk.srMode = 'level';
          if (d.value !== '') blk.value = d.value;
          if (d.what) blk.what = d.what;
          effects.push(blk);
        }
      });
      const rf = st.ruleFlags || {};
      if (rf.extraAttackFullAttack) {
        effects.push({ type: 'attack', attackMode: 'extra', extraKind: 'extraFull', count: 1 });
      }
      Object.keys(rf).forEach(fk => {
        if (!rf[fk] || fk === 'extraAttackFullAttack' || !validFlags.has(fk)) return;
        effects.push({ type: 'effect', effectKind: 'ruleSwitch', flag: fk });
      });
      const fd = st.flagDetails || {};
      const negLv = parseInt(fd.negativeLevels || '', 10);
      if (!Number.isNaN(negLv) && negLv > 0) {
        for (let k = 0; k < Math.min(20, negLv); k++) {
          effects.push({ type: 'defense', mode: 'State Flag', flag: 'negLevel' });
        }
      }
      if (String(fd.actionRestriction || '').trim()) {
        effects.push({ type: 'effect', effectKind: 'rule', text: String(fd.actionRestriction).trim() });
      }
      const rawDur = String(st.durationText || '').trim();
      const rdNum = parseInt(st.rounds || '', 10);
      let lifeDur = 'permanent';
      if (/min\s*\/\s*(?:lvl|level|cl)/i.test(rawDur)) lifeDur = 'minPerLevel';
      else if (/hour\s*\/\s*(?:lvl|level|cl)/i.test(rawDur)) lifeDur = 'hourPerLevel';
      else if (/round\s*\/\s*(?:lvl|level|cl)/i.test(rawDur)) lifeDur = 'roundsPerLevel';
      else if (/day\s*\/\s*(?:lvl|level|cl)/i.test(rawDur)) lifeDur = 'days';
      else if (!Number.isNaN(rdNum) && rdNum > 0) lifeDur = 'rounds';
      else if (rawDur && !/^permanent$/i.test(rawDur)) lifeDur = 'text';
      const draft = {
        id: st.selectedEntry?.id || ((st.mode === 'debuff' ? 'debuff_' : 'buff_') + Date.now()),
        schemaVersion: 3,
        blueprint: 'buff',
        buffKind: st.mode === 'debuff' ? 'Condition' : 'Buff',
        type: st.mode === 'debuff' ? 'Condition' : 'Buff',
        name: st.name || st.selectedEntry?.name || 'Custom Buff',
        source: st.source || 'Spell',
        duration: rawDur || (!Number.isNaN(rdNum) && rdNum > 0 ? `${rdNum} Rounds` : 'Permanent'),
        lifecycle: { duration: lifeDur, durationText: rawDur || (!Number.isNaN(rdNum) && rdNum > 0 ? `${rdNum} Rounds` : 'Permanent') },
        text: st.notes || '',
        effects
      };
      const savedOpts = {
        cl: st.cl,
        isDebuff: st.mode === 'debuff',
        rounds: st.rounds,
        durationText: st.durationText
      };
      const restoreBuff = _suspendModalForCrafter(ADD_BUFF_ID, () => {
        _renderAddBuffBodyAndFooter();
      });
      if (root.DnDUI && typeof root.DnDUI.openRuleCrafter === 'function') {
        root.DnDUI.openRuleCrafter({
          kind: 'buff',
          blueprint: 'buff',
          entry: draft,
          allowCharacterScope: true,
          onClose: restoreBuff,
          onSave: (msg) => {
            if (msg && msg.entry && _bridges.inventory && typeof _bridges.inventory.applyCraftedBuffEntry === 'function') {
              _bridges.inventory.applyCraftedBuffEntry(msg.entry, Object.assign({}, savedOpts, { saveScope: msg.saveScope }));
            }
            close(ADD_BUFF_ID);
          }
        });
      }
    });
    root.Actions.register('calm-buff:toggle-flag', (_el, data) => {
      const k = data?.flagKey;
      if (!k) return;
      _state.addBuff.manualEdited = true;
      if (_state.addBuff.ruleFlags[k]) delete _state.addBuff.ruleFlags[k];
      else _state.addBuff.ruleFlags[k] = true;
      _renderAddBuffBodyAndFooter();
    });
    root.Actions.register('calm-buff:flag-detail', (el, data) => {
      const k = data?.fkey;
      if (!k || !el) return;
      _state.addBuff.manualEdited = true;
      _state.addBuff.flagDetails[k] = el.value;
    });
    root.Actions.register('calm-buff:save', () => {
      const ib = _bridges.inventory || null;
      if (!ib || typeof ib.saveBuffDirect !== 'function') return;
      const st = _state.addBuff;
      const ok = ib.saveBuffDirect({
        isDebuff: st.mode === 'debuff',
        tab: st.tab,
        cl: st.cl,
        spotlightEntry: st.selectedEntry,
        chosenEnergy: st.chosenEnergy,
        targetWeapon: st.targetWeapon,
        manualEdited: st.manualEdited,
        name: st.name || st.selectedEntry?.name || st.query,
        source: st.source,
        bonusType: st.bonusType,
        rounds: st.rounds,
        durationText: st.durationText,
        notes: st.notes,
        saveToDb: st.saveToDb,
        statRows: st.statRows,
        rollRows: st.rollRows,
        defenseRows: st.defenseRows,
        ruleFlags: st.ruleFlags,
        flagDetails: st.flagDetails,
        children: st.children
      });
      if (ok) close(ADD_BUFF_ID);
    });

    // 20. Periodic HP Modal actions
    root.Actions.register('calm-per:mode', (_el, data) => {
      _state.periodicHp.mode = data?.mode === 'heal' ? 'heal' : 'damage';
      _renderPeriodicHpBodyAndFooter();
    });
    root.Actions.register('calm-per:preset', (_el, data) => {
      const hb = _bridges.hud || null;
      const presets = (hb && typeof hb.getPeriodicPresets === 'function' ? hb.getPeriodicPresets()[_state.periodicHp.mode] : null) || [];
      const p = presets[Number(data?.idx)];
      if (!p) return;
      _state.periodicHp.name = p.name;
      _state.periodicHp.amount = p.amount;
      _state.periodicHp.infinite = Boolean(p.infinite);
      _state.periodicHp.rounds = p.infinite ? '' : String(p.rounds || 3);
      _renderPeriodicHpBodyAndFooter();
    });
    root.Actions.register('calm-per:field', (el, data) => {
      const f = data?.field;
      if (!f || !el) return;
      if (f === 'infinite' || f === 'applyNow') {
        _state.periodicHp[f] = Boolean(el.checked);
        if (f === 'infinite') _renderPeriodicHpBodyAndFooter();
      } else {
        _state.periodicHp[f] = el.value;
      }
    });
    root.Actions.register('calm-per:save', () => {
      const hb = _bridges.hud || null;
      if (!hb || typeof hb.savePeriodicEffect !== 'function') return;
      if (hb.savePeriodicEffect(_state.periodicHp)) {
        close(PERIODIC_HP_ID);
      }
    });
    root.Actions.register('calm-per:remove', (_el, data) => {
      const hb = _bridges.hud || null;
      if (!hb || typeof hb.removePeriodicEffect !== 'function' || !data?.effId) return;
      hb.removePeriodicEffect(data.effId);
      _renderPeriodicHpBodyAndFooter();
    });
    root.Actions.register('calm-per:clear-all', async () => {
      const hb = _bridges.hud || null;
      if (!hb || typeof hb.clearAllPeriodicEffects !== 'function') return;
      await hb.clearAllPeriodicEffects();
      if (isOpen(PERIODIC_HP_ID)) _renderPeriodicHpBodyAndFooter();
    });

    // 21. Join Campaign Modal actions
    root.Actions.register('calm-camp:code', (el) => {
      _state.joinCampaign.code = el ? el.value.toUpperCase() : '';
    });
    root.Actions.register('calm-camp:keydown', (_el, _data, ev) => {
      if (ev && ev.key === 'Enter') {
        ev.preventDefault();
        root.Actions.invoke('calm-camp:join');
      }
    });
    root.Actions.register('calm-camp:join', async () => {
      const hb = _bridges.hud || null;
      if (!hb || typeof hb.joinCampaign !== 'function' || _state.joinCampaign.busy) return;
      const inp = document.getElementById('calm-camp-code-input');
      const code = inp ? inp.value.trim() : _state.joinCampaign.code;
      _state.joinCampaign.code = code;
      _state.joinCampaign.busy = true;
      _renderJoinCampaignBodyAndFooter();
      const res = await hb.joinCampaign(code);
      _state.joinCampaign.busy = false;
      if (res && res.ok) close(JOIN_CAMPAIGN_ID);
      else if (isOpen(JOIN_CAMPAIGN_ID)) _renderJoinCampaignBodyAndFooter();
    });
    root.Actions.register('calm-camp:leave', async () => {
      const hb = _bridges.hud || null;
      if (!hb || typeof hb.leaveCampaign !== 'function') return;
      await hb.leaveCampaign();
      if (isOpen(JOIN_CAMPAIGN_ID)) _renderJoinCampaignBodyAndFooter();
    });

    // 22. Save Profile Modal actions
    root.Actions.register('calm-prof:name', (el) => {
      _state.saveProfile.name = el ? el.value : '';
    });
    root.Actions.register('calm-prof:keydown', (_el, _data, ev) => {
      if (ev && ev.key === 'Enter') {
        ev.preventDefault();
        root.Actions.invoke('calm-prof:save');
      }
    });
    root.Actions.register('calm-prof:save', () => {
      const cb = _bridges.combat || null;
      if (!cb || typeof cb.saveCurrentProfile !== 'function') return;
      const inp = document.getElementById('calm-prof-name-input');
      const name = inp ? inp.value : _state.saveProfile.name;
      if (cb.saveCurrentProfile(name)) close(SAVE_PROFILE_ID);
    });

    // 23. Spell Weapon Target Modal actions
    root.Actions.register('calm-swt:pick', (_el, data) => {
      const cb = _bridges.combat || null;
      if (!cb || typeof cb.confirmSpellOnWeapon !== 'function' || !data?.weaponName) return;
      close(SPELL_WEAPON_TARGET_ID);
      cb.confirmSpellOnWeapon(data.weaponName, data.weaponId || null);
    });

    // 24. E6 + Spell Config Migrated Calm Modals actions
    root.Actions.register('calm-e6:submit', (formEl) => {
      if (!formEl) return;
      const modalId = String(formEl.id || '').replace(/-form$/, '');
      const handler = _e6FormHandlers.get(modalId);
      if (typeof handler !== 'function') return;
      const fd = typeof FormData === 'function' ? new FormData(formEl) : null;
      if (!fd) return;
      _e6SubmittedSet.add(modalId);
      const keepOpen = handler(fd, () => close(modalId));
      if (keepOpen !== true) close(modalId);
    });
    root.Actions.register('calm-e6:routine-sync', (el) => {
      _syncE6RoutineModalForm(el);
    });
  }

  // ===========================================================================
  // 24. MIGRATED E6 & SPELL CONFIG CALM MODALS (100% Native Calm Modal v2)
  // ===========================================================================
  const _e6FormHandlers = new Map();
  const _e6SubmittedSet = new Set();
  let _e6RoutineCtx = { charSpells: [], weapons: [] };
  let _prepMmCtx = null;

  function _openE6CalmFormModal(opts = {}) {
    const id = String(opts.id || '');
    const formId = `${id}-form`;
    _e6SubmittedSet.delete(id);
    if (typeof opts.handleSubmit === 'function') _e6FormHandlers.set(id, opts.handleSubmit);
    else _e6FormHandlers.delete(id);

    const submitLabel = String(opts.submitLabel || 'Save');
    root.UI.Calm.Modal.open({
      id,
      size: opts.size || 'md',
      icon: opts.icon || '✨',
      title: opts.title || 'Configure',
      badge: opts.badge || '',
      formId,
      formSubmitAction: 'calm-e6:submit',
      bodyHtml: `<div class="calm-modal-scroll"><div class="calm-e6-stack">${opts.bodyHtml || ''}</div></div>`,
      footerLeftHtml: opts.footerLeftHtml || '',
      footerRightHtml: `
        <button type="button" class="calm-m-btn" data-action="calm-modal:close" data-modal-id="${_escAttr(id)}">Cancel</button>
        <button type="submit" class="calm-m-btn calm-m-btn-primary">${_escHtml(submitLabel)}</button>
      `,
      onClose: () => {
        const wasSubmitted = _e6SubmittedSet.delete(id);
        _e6FormHandlers.delete(id);
        if (!wasSubmitted && typeof opts.onCancel === 'function') {
          try { opts.onCancel(); } catch (_) {}
        }
      }
    });
  }

  function _inspectE6RoutineSpellMeta(spellName, doc) {
    const clean = String(spellName || '').trim();
    const db = clean && root.RuleEngine && typeof root.RuleEngine.getMasterDbEntry === 'function'
      ? (root.RuleEngine.getMasterDbEntry({ name: clean }, 'Spell') || root.RuleEngine.getMasterDbEntry({ name: clean }, 'Power'))
      : null;
    const cl = Math.max(1, Number(doc?.level) || 1);
    const spec = db && root.RuleEngine && typeof root.RuleEngine.resolveSpellBuffSpec === 'function'
      ? root.RuleEngine.resolveSpellBuffSpec(db, doc, cl)
      : null;
    const effects = Array.isArray(db?.effects) ? db.effects : [];
    const choices = Array.isArray(db?.choices) ? db.choices : [];
    const needsWeapon = Boolean(
      (spec && spec.targetScope === 'weapon') ||
      effects.some(ef => ef && (
        String(ef.recipient || '').toLowerCase() === 'weapon' ||
        String(ef.swapScope || '').toLowerCase() === 'weapon' ||
        /\bweapon\b/i.test(String(ef.target || '')) ||
        (Array.isArray(ef.targets) && ef.targets.some(t => /\bweapon\b/i.test(String(t))))
      ))
    );
    const needsEnergy = Boolean(
      (spec && spec.needsEnergyChoice) ||
      effects.some(ef => ef && (ef.element === '@Choice' || ef.dmgType === '@Choice' || ef.energy === '@Choice')) ||
      choices.some(c => c && /energy|element/i.test(String(c.id || c.name || c.prompt || '')))
    );
    return { db, spec, needsWeapon, needsEnergy };
  }

  function _buildE6RoutinePreviewHtml(spellName, discipline, doc) {
    if (!spellName) {
      return '<span>Custom daily item, wand, or free buff — runs at Morning Routine without spending a spell slot.</span>';
    }
    const { db, spec } = _inspectE6RoutineSpellMeta(spellName, doc);
    const parts = [];
    const discLbl = discipline === 'noSlot' ? 'No Slot (Item/Free)' : (discipline === 'prepared' ? 'Prepared' : (discipline === 'divine' ? 'Divine' : 'Spontaneous'));
    parts.push(`<strong>${_escHtml(spellName)}</strong>`);
    parts.push(_escHtml(discLbl));
    const dur = (spec && spec.durationText) || (db && (db.duration || db.delivery?.duration)) || '';
    if (dur) parts.push(`Duration: ${_escHtml(dur)}`);
    const sum = (spec && (spec.summary || spec.benefit)) || (db && db.shortDescription) || '';
    if (sum) {
      const cleanSum = String(sum).replace(/\s+/g, ' ').trim();
      parts.push(_escHtml(cleanSum.length > 90 ? `${cleanSum.slice(0, 88)}…` : cleanSum));
    }
    return parts.join(' · ');
  }

  function _syncE6RoutineModalForm(triggerEl = null) {
    const doc = _getDoc();
    const modalEl = document.getElementById(E6_ROUTINE_ID);
    if (!modalEl || !doc) return;
    const pickEl = modalEl.querySelector('#e6-routine-spell-pick');
    const discEl = modalEl.querySelector('#e6-routine-disc');
    const customWrap = modalEl.querySelector('#e6-routine-custom-wrap');
    const customInp = modalEl.querySelector('#e6-routine-custom-name');
    const lvlEl = modalEl.querySelector('#e6-routine-slot-lvl');
    const optRow = modalEl.querySelector('#e6-routine-opt-row');
    const wepWrap = modalEl.querySelector('#e6-routine-weapon-wrap');
    const enWrap = modalEl.querySelector('#e6-routine-energy-wrap');
    const mmWrap = modalEl.querySelector('#e6-routine-mm-wrap');
    const previewEl = modalEl.querySelector('#e6-routine-spell-preview');

    const val = pickEl ? String(pickEl.value || '') : '__custom__';
    const isCustom = val === '__custom__';
    const fromPick = !triggerEl || triggerEl === pickEl;
    const weapons = _e6RoutineCtx.weapons || [];
    const charSpells = _e6RoutineCtx.charSpells || [];

    if (customWrap) customWrap.hidden = !isCustom;
    if (isCustom) {
      if (discEl && fromPick) discEl.value = 'noSlot';
      if (lvlEl && fromPick) lvlEl.value = '';
      if (wepWrap) wepWrap.hidden = weapons.length === 0;
      if (enWrap) enWrap.hidden = false;
      if (optRow) optRow.hidden = false;
    } else if (fromPick) {
      const match = charSpells.find(s => s.name === val);
      if (match) {
        if (discEl) discEl.value = match.discipline;
        if (lvlEl) lvlEl.value = String(match.level);
      }
      const caps = _inspectE6RoutineSpellMeta(val, doc);
      if (wepWrap) wepWrap.hidden = !caps.needsWeapon;
      if (enWrap) enWrap.hidden = !caps.needsEnergy;
      if (optRow) optRow.hidden = !caps.needsWeapon && !caps.needsEnergy;
    }
    if (mmWrap) {
      mmWrap.hidden = (discEl && discEl.value === 'noSlot') || isCustom;
    }
    if (previewEl) {
      const dispName = isCustom ? String(customInp?.value || '').trim() : val;
      previewEl.innerHTML = _buildE6RoutinePreviewHtml(dispName, discEl ? discEl.value : 'spontaneous', doc);
    }
  }

  function openE6TimerModal() {
    if (!isCalmActive()) return false;
    const cb = _bridges.combat || null;
    const e6 = cb && typeof cb.getE6Helpers === 'function' ? cb.getE6Helpers() : null;
    const bodyHtml = `
      <label class="calm-build-field">
        <span>Timer Name</span>
        <input name="name" class="calm-build-input" required placeholder="e.g. Acid Arrow, Delayed Blast Fireball, Call Lightning" />
      </label>
      <div class="calm-e6-grid-2">
        <label class="calm-build-field">
          <span>Timer Kind</span>
          <select name="kind" class="calm-build-select">
            <option value="periodic">Periodic (Every N Rounds)</option>
            <option value="delayed">Delayed Detonation (N Rounds)</option>
            <option value="sustained">Sustained / Concentration</option>
          </select>
        </label>
        <label class="calm-build-field">
          <span>HP Effect (Optional)</span>
          <select name="hpEffect" class="calm-build-select">
            <option value="">Reminder / Manual Roll</option>
            <option value="damage">Self Damage (DoT / Bleed)</option>
            <option value="heal">Self Heal (Fast Healing / Vigor)</option>
          </select>
        </label>
      </div>
      <div class="calm-e6-grid-3">
        <label class="calm-build-field">
          <span>Duration (Rds)</span>
          <input name="durationRounds" type="number" min="1" value="5" class="calm-build-input calm-num" />
        </label>
        <label class="calm-build-field">
          <span>Every N Rds</span>
          <input name="intervalRounds" type="number" min="1" value="1" class="calm-build-input calm-num" />
        </label>
        <label class="calm-build-field">
          <span>Formula / Dice</span>
          <input name="formula" placeholder="2d4 or 5" class="calm-build-input calm-num" />
        </label>
      </div>
      <div class="calm-e6-grid-2">
        <label class="calm-build-field">
          <span>Save DC (Optional)</span>
          <input name="dc" type="number" min="1" placeholder="e.g. 21" class="calm-build-input calm-num" />
        </label>
        <label class="calm-build-field">
          <span>Damage Type / Note</span>
          <input name="damageType" placeholder="Acid, Fire, Reflex half..." class="calm-build-input" />
        </label>
      </div>
    `;
    _openE6CalmFormModal({
      id: E6_TIMER_ID,
      size: 'md',
      icon: '⏱️',
      title: 'Add Combat Timer',
      badge: 'Round Tracking',
      submitLabel: 'Add Timer',
      bodyHtml,
      handleSubmit: (fd) => {
        if (!root.CharStore || typeof root.CharStore.dispatch !== 'function') return;
        root.CharStore.dispatch({
          type: 'combat/addTimer',
          payload: {
            name: String(fd.get('name') || '').trim(),
            kind: String(fd.get('kind') || 'periodic'),
            hpEffect: String(fd.get('hpEffect') || '') || null,
            durationRounds: Number(fd.get('durationRounds')) || null,
            intervalRounds: Number(fd.get('intervalRounds')) || 1,
            formula: String(fd.get('formula') || '').trim(),
            dc: fd.get('dc') ? Number(fd.get('dc')) : null,
            damageType: String(fd.get('damageType') || '').trim()
          },
          meta: { label: 'Add Combat Timer' }
        });
        if (e6 && typeof e6.renderAll === 'function') e6.renderAll({ skipRecompute: true });
      }
    });
    return true;
  }

  function openE6RoutineModal(preset = {}) {
    if (!isCalmActive()) return false;
    const doc = _getDoc();
    const cb = _bridges.combat || null;
    const e6 = cb && typeof cb.getE6Helpers === 'function' ? cb.getE6Helpers() : null;
    if (!doc || !e6) return false;

    const charSpells = e6.getCharacterSpellOptionsForE6();
    const weapons = (root.RuleEngine && typeof root.RuleEngine.getBuffableWeapons === 'function')
      ? root.RuleEngine.getBuffableWeapons(doc)
      : (Array.isArray(doc.weapons) ? doc.weapons.filter(w => w && w.name) : []);
    const ownedMeta = (root.RuleEngine && typeof root.RuleEngine.getOwnedMetamagicFeats === 'function')
      ? root.RuleEngine.getOwnedMetamagicFeats(doc)
      : [];
    _e6RoutineCtx = { charSpells, weapons };

    const weaponOptions = weapons.map(w => `<option value="${_escAttr(w.name)}">${_escHtml(w.name)}</option>`).join('');
    const preName = String(preset.spellName || '').trim();
    const defaultDisc = charSpells.length > 0
      ? charSpells[0].discipline
      : ((doc.spellcasting?.preparedSpells?.length || doc.spellcasting?.spellbook?.length)
        ? 'prepared'
        : (doc.spellcasting?.divineSpells?.length ? 'divine' : 'spontaneous'));
    const matchedPre = preName ? charSpells.find(s => s.name.toLowerCase() === preName.toLowerCase()) : null;
    const initialSelectVal = matchedPre
      ? matchedPre.name
      : (preName ? '__custom__' : (charSpells.length > 0 ? charSpells[0].name : '__custom__'));
    const initialSpellName = initialSelectVal === '__custom__' ? preName : initialSelectVal;
    const initialCharHit = initialSelectVal === '__custom__' ? null : charSpells.find(s => s.name === initialSelectVal);
    const preDisc = String(preset.discipline || initialCharHit?.discipline || defaultDisc || 'spontaneous');
    const preLvl = (preset.slotLevel !== undefined && preset.slotLevel !== null && preset.slotLevel !== '')
      ? String(preset.slotLevel)
      : (initialCharHit ? String(initialCharHit.level) : '');

    const discLabel = d => (d === 'prepared' ? 'Prepared' : (d === 'divine' ? 'Divine' : 'Spontaneous'));
    const spellSelectOptions = charSpells.map(s => {
      const selAttr = initialSelectVal === s.name ? ' selected' : '';
      return `<option value="${_escAttr(s.name)}"${selAttr}>${_escHtml(s.name)} (Lv ${_escHtml(s.level)} · ${_escHtml(discLabel(s.discipline))})</option>`;
    }).join('');
    const initialCaps = initialSelectVal === '__custom__'
      ? { needsWeapon: weapons.length > 0, needsEnergy: true }
      : _inspectE6RoutineSpellMeta(initialSpellName, doc);

    const mmHiddenInit = preDisc === 'noSlot' || initialSelectVal === '__custom__';
    const metamagicSectionHtml = ownedMeta.length > 0 ? `
      <div id="e6-routine-mm-wrap"${mmHiddenInit ? ' hidden' : ''}>
        <div class="calm-m-sec-title" style="margin-bottom:6px;">Metamagic</div>
        <div class="calm-e6-mm-grid">
          ${ownedMeta.map(f => {
            const adj = f.variableSlot ? 'Var Slot' : `+${f.slotAdj} Slot`;
            return `
              <label class="calm-e6-mm-item">
                <span style="display:flex;align-items:center;gap:6px;min-width:0;">
                  <input type="checkbox" name="mmFeat" value="${_escAttr(f.featId)}" />
                  <span style="font-weight:700;color:var(--calm-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${_escHtml(f.name)}</span>
                </span>
                <span class="calm-muted calm-num">${_escHtml(adj)}</span>
              </label>
            `;
          }).join('')}
        </div>
      </div>
    ` : '';

    const bodyHtml = `
      <label class="calm-build-field">
        <span>Spell / Daily Buff</span>
        <select name="spellPick" id="e6-routine-spell-pick" class="calm-build-select" data-change-action="calm-e6:routine-sync">
          ${spellSelectOptions}
          <option value="__custom__"${initialSelectVal === '__custom__' ? ' selected' : ''}>Other / Item / Wand Buff...</option>
        </select>
      </label>
      ${charSpells.length === 0 ? '<div class="calm-e6-callout">No spells found on sheet yet — add spells in Prep first or enter an item/wand buff below.</div>' : ''}
      <div id="e6-routine-custom-wrap"${initialSelectVal === '__custom__' ? '' : ' hidden'}>
        <label class="calm-build-field">
          <span>Custom Buff Name</span>
          <input name="customSpellName" id="e6-routine-custom-name" class="calm-build-input" value="${_escAttr(initialSelectVal === '__custom__' ? preName : '')}" placeholder="Enter item or wand buff name..." data-input-action="calm-e6:routine-sync" />
        </label>
      </div>
      <div class="calm-e6-grid-2">
        <label class="calm-build-field">
          <span>Slot Discipline</span>
          <select name="discipline" id="e6-routine-disc" class="calm-build-select" data-change-action="calm-e6:routine-sync">
            <option value="prepared"${preDisc === 'prepared' ? ' selected' : ''}>Prepared Slot</option>
            <option value="spontaneous"${preDisc === 'spontaneous' ? ' selected' : ''}>Spontaneous Slot</option>
            <option value="divine"${preDisc === 'divine' ? ' selected' : ''}>Divine Slot</option>
            <option value="noSlot"${preDisc === 'noSlot' ? ' selected' : ''}>No Slot (Wand / Item / Free)</option>
          </select>
        </label>
        <label class="calm-build-field">
          <span>Slot Level (Auto if blank)</span>
          <input name="slotLevel" id="e6-routine-slot-lvl" type="number" min="0" max="9" value="${_escAttr(preLvl)}" placeholder="Auto" class="calm-build-input calm-num" />
        </label>
      </div>
      <div id="e6-routine-opt-row" class="calm-e6-grid-2"${(initialCaps.needsWeapon || initialCaps.needsEnergy) ? '' : ' hidden'}>
        <div id="e6-routine-weapon-wrap"${initialCaps.needsWeapon ? '' : ' hidden'}>
          <label class="calm-build-field">
            <span>Target Weapon (Optional)</span>
            <select name="targetWeapon" class="calm-build-select">
              <option value="">None / Self</option>
              ${weaponOptions}
            </select>
          </label>
        </div>
        <div id="e6-routine-energy-wrap"${initialCaps.needsEnergy ? '' : ' hidden'}>
          <label class="calm-build-field">
            <span>Energy Choice (Optional)</span>
            <select name="chosenEnergy" class="calm-build-select">
              <option value="">None</option>
              <option value="Fire">Fire</option>
              <option value="Cold">Cold</option>
              <option value="Acid">Acid</option>
              <option value="Electricity">Electricity</option>
              <option value="Sonic">Sonic</option>
            </select>
          </label>
        </div>
      </div>
      ${metamagicSectionHtml}
      <div id="e6-routine-spell-preview" class="calm-e6-preview-bar">${_buildE6RoutinePreviewHtml(initialSpellName, preDisc, doc)}</div>
      <label class="calm-build-check">
        <input type="checkbox" name="autoCast" value="1" checked />
        <span>Auto-Cast after Long Rest</span>
      </label>
    `;

    _openE6CalmFormModal({
      id: E6_ROUTINE_ID,
      size: 'md',
      icon: '☀️',
      title: 'Add Morning Buff Routine',
      badge: 'Daily Prep',
      submitLabel: 'Save Routine',
      bodyHtml,
      handleSubmit: (fd) => {
        const curDoc = _getDoc() || doc;
        const picked = String(fd.get('spellPick') || '').trim();
        const spellName = (picked === '__custom__' || !picked)
          ? String(fd.get('customSpellName') || '').trim()
          : picked;
        if (!spellName) {
          if (e6.showToast) e6.showToast('Please select a spell or enter a custom buff name.', 'amber');
          return true;
        }
        const dbHit = (root.RuleEngine && root.RuleEngine.getMasterDbEntry)
          ? root.RuleEngine.getMasterDbEntry({ name: spellName }, 'Spell')
          : null;
        const charHit = charSpells.find(s => s.name.toLowerCase() === spellName.toLowerCase()) || null;
        const chosenDisc = String(fd.get('discipline') || 'spontaneous');
        const mmFeatIds = (chosenDisc === 'noSlot' || picked === '__custom__')
          ? []
          : fd.getAll('mmFeat').map(x => String(x || '').trim()).filter(Boolean);
        const metamagic = mmFeatIds.map(featId => ({ featId }));
        const derivedLvl = charHit ? Number(charHit.level) : (dbHit && Number.isFinite(Number(dbHit.level)) ? Number(dbHit.level) : null);
        const rawSlotLvl = String(fd.get('slotLevel') || '').trim();
        const typedLvl = rawSlotLvl !== '' ? Math.max(0, Number(rawSlotLvl) || 0) : null;
        const baseLvl = (derivedLvl !== null)
          ? (typedLvl !== null ? Math.max(derivedLvl, typedLvl) : derivedLvl)
          : (typedLvl !== null ? typedLvl : 1);
        let effectiveSlotLevel = baseLvl;
        if (metamagic.length > 0 && root.RuleEngine && typeof root.RuleEngine.resolveMetamagic === 'function') {
          const mmRes = root.RuleEngine.resolveMetamagic(
            { level: baseLvl, name: spellName, id: (charHit && charHit.id) || (dbHit && dbHit.id) || '' },
            curDoc,
            { metamagicOverride: metamagic }
          );
          if (mmRes && Number.isFinite(Number(mmRes.effectiveSlotLevel))) {
            effectiveSlotLevel = Number(mmRes.effectiveSlotLevel);
          }
        }
        const wepWrap = document.getElementById('e6-routine-weapon-wrap');
        const enWrap = document.getElementById('e6-routine-energy-wrap');
        const targetWeapon = (wepWrap && !wepWrap.hidden) ? (String(fd.get('targetWeapon') || '') || null) : null;
        const chosenEnergy = (enWrap && !enWrap.hidden) ? (String(fd.get('chosenEnergy') || '') || null) : null;

        if (root.CharStore && typeof root.CharStore.dispatch === 'function') {
          root.CharStore.dispatch({
            type: 'spells/addRoutine',
            payload: {
              spellId: (charHit && charHit.id) || (dbHit && dbHit.id) || null,
              spellName: (dbHit && dbHit.name) || spellName,
              discipline: chosenDisc,
              slotLevel: baseLvl,
              effectiveSlotLevel,
              metamagic,
              targetWeapon,
              chosenEnergy,
              consumeSlot: chosenDisc !== 'noSlot',
              autoCastOnLongRest: fd.get('autoCast') === '1',
              enabled: true
            },
            meta: { label: `Add Morning Routine: ${spellName}` }
          });
        }
        if (e6.renderAll) e6.renderAll({ skipRecompute: true });
        if (root.Sheet && root.Sheet.prep && typeof root.Sheet.prep.refreshRoutinesPopover === 'function') {
          root.Sheet.prep.refreshRoutinesPopover();
        }
      }
    });
    return true;
  }

  function openE6MatrixModal(preset = {}) {
    if (!isCalmActive()) return false;
    const doc = _getDoc();
    const cb = _bridges.combat || null;
    const e6 = cb && typeof cb.getE6Helpers === 'function' ? cb.getE6Helpers() : null;
    if (!doc || !e6) return false;

    const configureOnly = Boolean(preset.configureOnly);
    const preTier = String(preset.tier || 'lesser');
    const tierToId = { lesser: 'spl-lesser-spell-matrix', standard: 'spl-spell-matrix', greater: 'spl-greater-spell-matrix' };
    const spellId = String(preset.spellId || tierToId[preTier] || 'spl-spell-matrix').toLowerCase().trim();
    const saved = (typeof e6.getSavedSpellPreset === 'function' ? e6.getSavedSpellPreset(spellId) : null) || {};
    const savedSpells = Array.isArray(saved.storedSpells) ? saved.storedSpells : [];
    const charCl = Math.max(1, Number(preset.casterLevel || doc.level) || 1);
    const slotAlreadySpent = Boolean(preset.slotAlreadySpent);
    const preDisc = slotAlreadySpent ? 'noSlot' : String(preset.discipline || 'prepared');
    const maxSlots = preTier === 'greater' ? 3 : (preTier === 'standard' ? 2 : 1);
    const eligibleSpells = e6.getCharacterSpellOptionsForE6().filter(s => (s.effectiveSlotLevel ?? s.level) <= 3);
    const spellOptions = eligibleSpells.map(s => `<option value="${_escAttr(s.name)}">${_escHtml(s.name)} (Lvl ${_escHtml(s.level)} ${_escHtml(s.discipline)})</option>`).join('');

    if (configureOnly) {
      const slotInputs = Array.from({ length: maxSlots }, (_, idx) => `
        <label class="calm-build-field">
          <span>Planned Spell #${idx + 1} (≤3rd Level)</span>
          <input name="storedSpell${idx}" list="e6-matrix-preset-list" value="${_escAttr(savedSpells[idx] || '')}" placeholder="e.g. Shield, Magic Missile, Haste..." class="calm-build-input" />
        </label>
      `).join('');
      _openE6CalmFormModal({
        id: E6_MATRIX_PRESET_ID,
        size: 'md',
        icon: '🔷',
        title: 'Configure Spell Matrix Preset',
        badge: 'Loadout Preset',
        submitLabel: 'Save Preset',
        bodyHtml: `
          <div class="calm-e6-callout">Save a default loadout preset for this Spell Matrix. No spell slot is spent and no backlash HP is rolled until you cast it.</div>
          ${slotInputs}
          <datalist id="e6-matrix-preset-list">${spellOptions}</datalist>
        `,
        handleSubmit: (fd) => {
          const storedSpells = Array.from({ length: maxSlots }, (_, idx) => String(fd.get(`storedSpell${idx}`) || '').trim()).filter(Boolean);
          root.CharStore.dispatch({
            type: 'spells/setPreset',
            payload: { spellId, preset: storedSpells.length > 0 ? { tier: preTier, storedSpells } : null },
            meta: { label: 'Configure Spell Matrix Preset' }
          });
          if (e6.renderAll) e6.renderAll({ skipRecompute: true });
        }
      });
      return true;
    }

    const presetSummaryHtml = savedSpells.length > 0
      ? `<div class="calm-e6-callout is-info">🔷 Preset Loadout: <strong>${_escHtml(savedSpells.join(' + '))}</strong> (quick-pick available when loading spells)</div>`
      : '';
    _openE6CalmFormModal({
      id: E6_MATRIX_ID,
      size: 'md',
      icon: '🔷',
      title: 'Cast Spell Matrix',
      badge: 'SC p.199–200',
      submitLabel: 'Cast Matrix',
      onCancel: preset.onCancel,
      bodyHtml: `
        <label class="calm-build-field">
          <span>Matrix Tier (Spell Compendium p.199–200)</span>
          <select name="tier" class="calm-build-select">
            <option value="lesser"${preTier === 'lesser' ? ' selected' : ''}>Lesser Spell Matrix (Lvl 5 — 1 spell ≤3rd, 1d6 backlash)</option>
            <option value="standard"${preTier === 'standard' ? ' selected' : ''}>Spell Matrix (Lvl 7 — 2 spells ≤3rd, 2d6 backlash, Sequence)</option>
            <option value="greater"${preTier === 'greater' ? ' selected' : ''}>Greater Spell Matrix (Lvl 9 — 3 spells ≤3rd, 3d6 backlash, Sequence + Auto-Trigger)</option>
          </select>
        </label>
        <div class="calm-e6-grid-2">
          <label class="calm-build-field">
            <span>Slot Discipline</span>
            <select name="discipline" class="calm-build-select">
              <option value="prepared"${preDisc === 'prepared' ? ' selected' : ''}>Prepared Slot</option>
              <option value="spontaneous"${preDisc === 'spontaneous' ? ' selected' : ''}>Spontaneous Slot</option>
              <option value="noSlot"${preDisc === 'noSlot' ? ' selected' : ''}>${slotAlreadySpent ? 'Slot Already Expended by Cast' : 'No Slot (Scroll / Staff / Manual)'}</option>
            </select>
          </label>
          <label class="calm-build-field">
            <span>Caster Level</span>
            <input name="casterLevel" type="number" min="1" value="${_escAttr(charCl)}" class="calm-build-input calm-num" />
          </label>
        </div>
        ${presetSummaryHtml}
        <div class="calm-e6-callout is-warn">⚠️ Casting rolls backlash damage (1d6 / 2d6 / 3d6) in 3D and deducts it from HP. Per RAW, this damage cannot be healed while the matrix persists.</div>
      `,
      handleSubmit: (fd) => {
        const tier = String(fd.get('tier') || preTier);
        const discipline = String(fd.get('discipline') || preDisc);
        const casterLevel = Math.max(1, Number(fd.get('casterLevel')) || charCl);
        const _matRs = root.RuleEngine?.getActiveRuleset?.(doc, { allowNull: true });
        const tierDef = _matRs?.spellMatrixTiers?.[tier] || { backlashDice: '1d6', name: 'Lesser Spell Matrix' };
        e6.rollDiceFormulaWith3D(tierDef.backlashDice || '1d6', (rollRes) => {
          root.CharStore.dispatch({
            type: 'spells/openMatrix',
            payload: { tier, discipline, consumeSlot: discipline !== 'noSlot', casterLevel, backlashDamage: rollRes.total },
            meta: { label: `Cast ${tierDef.name}` }
          });
          const out = root.CharStore.getLastOutcome ? root.CharStore.getLastOutcome() : null;
          if (out && out.status === 'matrix_opened') {
            if (e6.renderAll) e6.renderAll({ skipRecompute: true });
            if (e6.showDiceTopToast) {
              e6.showDiceTopToast({
                icon: '🔷',
                title: `${tierDef.name} Active!`,
                breakdown: `Backlash: -${rollRes.total} HP (${rollRes.rollDesc}) — locked until matrix ends • Duration: ${casterLevel * 10} min`,
                total: `-${rollRes.total} HP`
              });
            }
          } else if (e6.showDiceTopToast) {
            e6.showDiceTopToast({
              icon: '⚠️',
              title: 'Cannot Cast Spell Matrix',
              breakdown: _escHtml((out && out.detail) || 'No available spell slot.'),
              total: 'Blocked'
            });
          }
        });
      }
    });
    return true;
  }

  function openE6LoadMatrixModal() {
    if (!isCalmActive()) return false;
    const doc = _getDoc();
    const cb = _bridges.combat || null;
    const e6 = cb && typeof cb.getE6Helpers === 'function' ? cb.getE6Helpers() : null;
    const mat = doc?.spellcasting?.matrix;
    if (!doc || !e6 || !mat || !mat.active) return false;

    const tierToId = { lesser: 'spl-lesser-spell-matrix', standard: 'spl-spell-matrix', greater: 'spl-greater-spell-matrix' };
    const saved = (typeof e6.getSavedSpellPreset === 'function' ? e6.getSavedSpellPreset(tierToId[mat.tier || 'lesser']) : null) || {};
    const loadedNames = new Set((Array.isArray(mat.stored) ? mat.stored : []).filter(x => x && !x.released).map(x => String(x.spellName || '').toLowerCase()));
    const nextPresetSpell = (Array.isArray(saved.storedSpells) ? saved.storedSpells : []).find(n => n && !loadedNames.has(String(n).toLowerCase())) || '';
    const charSpells = e6.getCharacterSpellOptionsForE6().filter(s => (s.effectiveSlotLevel ?? s.level) <= (mat.maxStoredSpellLevel || 3));
    const spellOptions = charSpells.map(s => `<option value="${_escAttr(s.name)}">${_escHtml(s.name)} (Lvl ${_escHtml(s.level)} ${_escHtml(s.discipline)})</option>`).join('');

    _openE6CalmFormModal({
      id: E6_LOAD_MATRIX_ID,
      size: 'md',
      icon: '🔷',
      title: 'Load Spell into Matrix',
      badge: '≤ 3rd Level',
      submitLabel: 'Load Spell',
      bodyHtml: `
        <label class="calm-build-field">
          <span>Spell to Store (≤3rd Level, ≤1 Standard Action)</span>
          <input name="spellName" list="e6-matrix-spell-list" required value="${_escAttr(nextPresetSpell)}" placeholder="e.g. Shield, Magic Missile, Haste, Mirror Image" class="calm-build-input" />
          <datalist id="e6-matrix-spell-list">${spellOptions}</datalist>
        </label>
        <div class="calm-e6-grid-3">
          <label class="calm-build-field">
            <span>Slot Level (Auto)</span>
            <input name="level" type="number" min="0" max="9" placeholder="Auto" class="calm-build-input calm-num" />
          </label>
          <label class="calm-build-field">
            <span>Discipline</span>
            <select name="discipline" class="calm-build-select">
              <option value="prepared">Prepared</option>
              <option value="spontaneous">Spontaneous</option>
              <option value="noSlot">No Slot</option>
            </select>
          </label>
          <label class="calm-build-field">
            <span>Save DC</span>
            <input name="dc" type="number" min="1" placeholder="Optional" class="calm-build-input calm-num" />
          </label>
        </div>
      `,
      handleSubmit: (fd) => {
        const spellName = String(fd.get('spellName') || '').trim();
        const dbHit = (root.RuleEngine && root.RuleEngine.getMasterDbEntry)
          ? root.RuleEngine.getMasterDbEntry({ name: spellName }, 'Spell')
          : null;
        const charHit = charSpells.find(s => s.name.toLowerCase() === spellName.toLowerCase()) || null;
        const derivedLvl = charHit ? Number(charHit.effectiveSlotLevel ?? charHit.level) : (dbHit && Number.isFinite(Number(dbHit.level)) ? Number(dbHit.level) : null);
        const rawLvlStr = String(fd.get('level') || '').trim();
        const typedLvl = rawLvlStr !== '' ? Math.max(0, Number(rawLvlStr) || 0) : null;
        const level = (derivedLvl !== null)
          ? (typedLvl !== null ? Math.max(derivedLvl, typedLvl) : derivedLvl)
          : (typedLvl !== null ? typedLvl : 0);
        const discipline = String(fd.get('discipline') || 'prepared');
        root.CharStore.dispatch({
          type: 'spells/loadMatrixSpell',
          payload: {
            spellId: (charHit && charHit.id) || (dbHit ? dbHit.id : null),
            spellName: dbHit ? dbHit.name : spellName,
            level,
            effectiveSlotLevel: level,
            castingTime: (dbHit && (dbHit.castingTime || dbHit.delivery?.castingTime)) || (charHit && charHit.castingTime) || '1 standard action',
            discipline,
            consumeSlot: discipline !== 'noSlot',
            casterLevel: mat.casterLevel || Number(doc.level) || 1,
            dc: fd.get('dc') ? Number(fd.get('dc')) : null
          },
          meta: { label: `Load Matrix: ${spellName}` }
        });
        const out = root.CharStore.getLastOutcome ? root.CharStore.getLastOutcome() : null;
        if (out && out.status === 'matrix_spell_loaded') {
          if (e6.renderAll) e6.renderAll({ skipRecompute: true });
        } else if (e6.showDiceTopToast) {
          e6.showDiceTopToast({
            icon: '⚠️',
            title: 'Cannot Load Spell into Matrix',
            breakdown: _escHtml((out && (out.reason || out.detail)) || 'Spell ineligible or no slot remaining.'),
            total: 'Blocked'
          });
        }
      }
    });
    return true;
  }

  function openE6ContingencyModal(preset = {}) {
    if (!isCalmActive()) return false;
    const doc = _getDoc();
    const cb = _bridges.combat || null;
    const e6 = cb && typeof cb.getE6Helpers === 'function' ? cb.getE6Helpers() : null;
    if (!doc || !e6) return false;

    const configureOnly = Boolean(preset.configureOnly);
    const spellId = String(preset.spellId || (preset.kind === 'psionic' ? 'pwr-contingency-psionic' : 'spl-contingency')).toLowerCase().trim();
    const saved = (typeof e6.getSavedSpellPreset === 'function' ? e6.getSavedSpellPreset(spellId) : null) || {};
    const charCl = Math.max(1, Number(preset.casterLevel || doc.level) || 1);
    const preKind = String(preset.kind || saved.kind || 'contingency');
    const preTrigger = String(preset.triggerText ?? saved.triggerText ?? '');
    const preSpellName = String(preset.spellName ?? saved.spellName ?? '');
    const preSpellLvl = (preset.spellLevel !== undefined && preset.spellLevel !== null && preset.spellLevel !== '')
      ? String(preset.spellLevel)
      : (saved.spellLevel !== undefined && saved.spellLevel !== null && saved.spellLevel !== '' ? String(saved.spellLevel) : '');
    const preDc = (preset.dc !== undefined && preset.dc !== null && preset.dc !== '')
      ? String(preset.dc)
      : (saved.dc !== undefined && saved.dc !== null && saved.dc !== '' ? String(saved.dc) : '');
    const _contRs = root.RuleEngine?.getActiveRuleset?.(doc, { allowNull: true });
    const maxCompLvl = _contRs?.contingencyRules?.maxCompanionSpellLevel
      ? _contRs.contingencyRules.maxCompanionSpellLevel(charCl)
      : Math.min(6, Math.floor(charCl / 3));
    const charSpells = e6.getCharacterSpellOptionsForE6();
    const spellOptions = charSpells.map(s => `<option value="${_escAttr(s.name)}">${_escHtml(s.name)} (Lvl ${_escHtml(s.level)})</option>`).join('');

    _openE6CalmFormModal({
      id: E6_CONTINGENCY_ID,
      size: 'md',
      icon: '🔮',
      title: configureOnly ? 'Configure Contingency Preset' : 'Set Contingency',
      badge: 'PHB p.213',
      submitLabel: configureOnly ? 'Save Preset' : 'Set Contingency',
      onCancel: preset.onCancel,
      bodyHtml: `
        ${configureOnly ? '<div class="calm-e6-callout">Save your default Contingency plan. No spell slot is spent until you cast Contingency.</div>' : ''}
        <label class="calm-build-field">
          <span>Type</span>
          <select name="kind" class="calm-build-select">
            <option value="contingency"${preKind === 'contingency' ? ' selected' : ''}>Contingency (PHB — max 1 active, companion ≤ Lvl ${maxCompLvl}, 1 day/CL)</option>
            <option value="psionic"${preKind === 'psionic' ? ' selected' : ''}>Contingency, Psionic (XPH — max 1 active, companion ≤ Lvl ${maxCompLvl}, 1 day/ML)</option>
            <option value="crafted"${preKind === 'crafted' ? ' selected' : ''}>Craft Contingent Spell (CArc — up to HD concurrent, permanent until triggered)</option>
          </select>
        </label>
        <label class="calm-build-field">
          <span>Trigger Condition</span>
          <input name="triggerText" required value="${_escAttr(preTrigger)}" placeholder="e.g. If I drop below 25% HP, If I am grappled..." class="calm-build-input" />
        </label>
        <label class="calm-build-field">
          <span>Companion Spell</span>
          <input name="spellName" list="e6-ctg-spell-list" required value="${_escAttr(preSpellName)}" placeholder="e.g. Dimension Door, Heal, Stoneskin, Greater Invisibility" class="calm-build-input" />
          <datalist id="e6-ctg-spell-list">${spellOptions}</datalist>
        </label>
        <div class="calm-e6-grid-3">
          <label class="calm-build-field">
            <span>Spell Level (Auto)</span>
            <input name="spellLevel" type="number" min="0" max="9" value="${_escAttr(preSpellLvl)}" placeholder="Auto" class="calm-build-input calm-num" />
          </label>
          <label class="calm-build-field">
            <span>Caster Level</span>
            <input name="casterLevel" type="number" min="1" value="${_escAttr(charCl)}" class="calm-build-input calm-num" />
          </label>
          <label class="calm-build-field">
            <span>Save DC</span>
            <input name="dc" type="number" min="1" value="${_escAttr(preDc)}" placeholder="Optional" class="calm-build-input calm-num" />
          </label>
        </div>
      `,
      handleSubmit: (fd, closeFn) => {
        const curDoc = _getDoc() || doc;
        const kind = String(fd.get('kind') || 'contingency');
        const spellName = String(fd.get('spellName') || '').trim();
        const triggerText = String(fd.get('triggerText') || '').trim();
        const dbHit = (root.RuleEngine && root.RuleEngine.getMasterDbEntry)
          ? (root.RuleEngine.getMasterDbEntry({ name: spellName }, 'Spell') || root.RuleEngine.getMasterDbEntry({ name: spellName }, 'Power'))
          : null;
        const charHit = charSpells.find(s => s.name.toLowerCase() === spellName.toLowerCase()) || null;
        const derivedLvl = charHit ? Number(charHit.level) : (dbHit && Number.isFinite(Number(dbHit.level)) ? Number(dbHit.level) : null);
        const rawSpellLvl = String(fd.get('spellLevel') || '').trim();
        const typedLvl = rawSpellLvl !== '' ? Math.max(0, Number(rawSpellLvl) || 0) : null;
        const spellLevel = (derivedLvl !== null)
          ? (typedLvl !== null ? Math.max(derivedLvl, typedLvl) : derivedLvl)
          : (typedLvl !== null ? typedLvl : 0);
        const casterLevel = Math.max(1, Number(fd.get('casterLevel')) || charCl);
        const dc = fd.get('dc') ? Number(fd.get('dc')) : null;
        const canonicalSpellName = dbHit ? dbHit.name : spellName;

        root.CharStore.dispatch({
          type: 'spells/setPreset',
          payload: { spellId, preset: { kind, triggerText, spellName: canonicalSpellName, spellLevel: rawSpellLvl !== '' ? typedLvl : null, dc } },
          meta: { label: `Save Contingency Preset: ${canonicalSpellName}` }
        });

        if (configureOnly) {
          if (e6.renderAll) e6.renderAll({ skipRecompute: true });
          return;
        }

        const commitAdd = () => {
          root.CharStore.dispatch({
            type: 'spells/addContingency',
            payload: { kind, spellId: dbHit ? dbHit.id : null, spellName: dbHit ? dbHit.name : spellName, spellLevel, casterLevel, dc, triggerText },
            meta: { label: `Set Contingency: ${spellName}` }
          });
          const out = root.CharStore.getLastOutcome ? root.CharStore.getLastOutcome() : null;
          if (out && out.status === 'contingency_added') {
            if (e6.renderAll) e6.renderAll({ skipRecompute: true });
          } else if (e6.showDiceTopToast) {
            const msg = out && out.status === 'companion_level_exceeded'
              ? `Companion spell level (${out.spellLvl}) exceeds floor(CL/3) cap (max Lvl ${out.maxLvl}).`
              : (out && out.status === 'crafted_hd_cap_reached'
                ? `Crafted Contingent Spell cap reached (${out.activeCrafted}/${out.maxCrafted} HD).`
                : 'Could not add Contingency.');
            e6.showDiceTopToast({ icon: '⚠️', title: 'Contingency Blocked', breakdown: msg, total: 'RAW Cap' });
          }
        };

        const existingSpellCtg = (Array.isArray(curDoc?.spellcasting?.contingencies) ? curDoc.spellcasting.contingencies : [])
          .find(c => c && !c.discharged && (c.kind === 'contingency' || c.kind === 'psionic'));
        if ((kind === 'contingency' || kind === 'psionic') && existingSpellCtg && root.DnDUI && typeof root.DnDUI.confirm === 'function') {
          closeFn();
          root.DnDUI.confirm(
            `Casting a new Contingency dispels your active "${existingSpellCtg.spellName}" Contingency (PHB p.213). Continue?`,
            { title: 'Replace Active Contingency?', confirmLabel: 'Replace', tone: 'danger' }
          ).then(ok => {
            if (ok) commitAdd();
            else if (typeof preset.onCancel === 'function') preset.onCancel();
          });
          return true;
        }
        commitAdd();
      }
    });
    return true;
  }

  function openDivineSpontaneousConfigModal() {
    if (!isCalmActive()) return false;
    const doc = _getDoc();
    const sb = _getSpellsBridge();
    if (!doc || !sb || typeof sb.getDivineSpontaneousProfile !== 'function' || typeof sb.resolveClericEnergyPolicy !== 'function') return false;

    const profile = sb.getDivineSpontaneousProfile(doc);
    const energyPolicy = sb.resolveClericEnergyPolicy(doc);
    const chosenDomains = typeof sb.getDomains === 'function' ? sb.getDomains(doc) : [];
    const curClericAcf = profile.clericAcf || (profile.hasDomainAcf ? 'domain' : 'default');
    const curDruidAcf = profile.druidAcf || (profile.hasRejuvAcf ? 'rejuvenation' : 'default');
    const curDom = profile.spontaneousDomain || chosenDomains[0] || '';
    const curChannelPref = String(doc.spellcasting?.divineSpontaneousChannel || (profile.conversionType === 'sna' || profile.conversionType === 'rejuvenation' ? 'druid' : 'cleric')).toLowerCase();

    const bodyHtml = `
      <div class="calm-modal-scroll">
        <div class="calm-e6-stack">
          ${profile.hasCleric ? `
            <section class="calm-divsp-card">
              <div class="calm-divsp-head">Cleric Spontaneous Casting</div>
              <label class="calm-divsp-radio">
                <input type="radio" name="divine-spont-acf" value="default" ${curClericAcf !== 'domain' ? 'checked' : ''} />
                <span><strong>Standard (PHB p. 32):</strong> Convert non-domain spells into <strong>${profile.clericMode === 'inflict' ? 'Inflict Wounds' : 'Cure Wounds'}</strong> (Level 0–9).</span>
              </label>
              ${!energyPolicy.locked ? (
                doc.spellcasting?.energyChannelLocked
                  ? `<div class="calm-divsp-sub">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;color:var(--calm-text-secondary);">
                        <span>🔒 <strong>Permanent Choice (PHB p. 32):</strong> ${profile.clericMode === 'inflict' ? 'Negative Energy (Inflict / Rebuke)' : 'Positive Energy (Cure / Turn)'}</span>
                        <button type="button" class="calm-m-btn" data-action="spells:dm-reset-neutral-energy">DM Reset</button>
                      </div>
                    </div>`
                  : `<div class="calm-divsp-sub">
                      <div style="font-size:11px;color:var(--calm-text-secondary);">Neutral Cleric (PHB p. 32): Choose your permanent energy channel (cannot be reversed without DM Reset):</div>
                      <div style="display:flex;flex-wrap:wrap;gap:6px;">
                        <button type="button" class="calm-m-btn${profile.clericMode === 'cure' ? ' calm-m-btn-primary' : ''}" data-action="spells:lock-neutral-energy" data-mode="cure">💚 Lock Positive (Cure / Turn)</button>
                        <button type="button" class="calm-m-btn${profile.clericMode === 'inflict' ? ' calm-m-btn-danger' : ''}" data-action="spells:lock-neutral-energy" data-mode="inflict">💀 Lock Negative (Inflict / Rebuke)</button>
                      </div>
                    </div>`
              ) : `<div class="calm-divsp-sub"><span style="font-size:11px;color:var(--calm-text-muted);">🔒 ${_escHtml(energyPolicy.reason)}</span></div>`}
              <label class="calm-divsp-radio">
                <input type="radio" name="divine-spont-acf" value="domain" ${curClericAcf === 'domain' ? 'checked' : ''} />
                <span><strong>Spontaneous Domain Casting (PHB II p. 37 ACF):</strong> Replaces Cure/Inflict conversion with your chosen Domain's spells (Level 1–9). Turn/Rebuke Undead is unchanged.</span>
              </label>
              <div class="calm-divsp-sub">
                <label class="calm-build-field">
                  <span>Spontaneous Domain</span>
                  <select id="divine-spont-domain-select" class="calm-build-select">
                    ${chosenDomains.length > 0
                      ? chosenDomains.map(d => `<option value="${_escAttr(d)}" ${d === curDom ? 'selected' : ''}>${_escHtml(d)} Domain</option>`).join('')
                      : '<option value="">Select Cleric Domains first</option>'
                    }
                  </select>
                </label>
              </div>
            </section>
          ` : ''}
          ${profile.hasDruid ? `
            <section class="calm-divsp-card">
              <div class="calm-divsp-head">Druid Spontaneous Casting</div>
              <label class="calm-divsp-radio">
                <input type="radio" name="divine-spont-druid-acf" value="default" ${curDruidAcf !== 'rejuvenation' ? 'checked' : ''} />
                <span><strong>Summon Nature's Ally (PHB p. 35):</strong> Convert prepared spells (Level 1–9) into <strong>Summon Nature's Ally I–IX</strong> (1 Round casting time).</span>
              </label>
              <label class="calm-divsp-radio">
                <input type="radio" name="divine-spont-druid-acf" value="rejuvenation" ${curDruidAcf === 'rejuvenation' ? 'checked' : ''} />
                <span><strong>Spontaneous Rejuvenation (PHB II p. 39 ACF):</strong> Replaces SNA; expend a Level 1–9 spell (Standard Action) to grant allies within 30 ft. <strong>Fast Healing = Spell Level</strong> for 3 rounds.</span>
              </label>
            </section>
          ` : ''}
          ${(profile.hasCleric && profile.hasDruid) ? `
            <section class="calm-divsp-card">
              <div class="calm-divsp-head">Active Multiclass Conversion Channel</div>
              <select id="divine-spont-channel-select" class="calm-build-select">
                <option value="cleric" ${curChannelPref === 'cleric' ? 'selected' : ''}>Cleric (${profile.hasDomainAcf ? 'Spontaneous Domain' : (profile.clericMode === 'inflict' ? 'Inflict Wounds' : 'Cure Wounds')})</option>
                <option value="druid" ${curChannelPref === 'druid' ? 'selected' : ''}>Druid (${profile.hasRejuvAcf ? 'Spontaneous Rejuvenation' : "Summon Nature's Ally"})</option>
              </select>
            </section>
          ` : ''}
        </div>
      </div>
    `;

    root.UI.Calm.Modal.open({
      id: DIVINE_SPONT_ID,
      size: 'md',
      icon: '✨',
      title: 'Divine Spontaneous Casting',
      badge: '3.5e RAW',
      bodyHtml,
      footerLeftHtml: '',
      footerRightHtml: `
        <button type="button" class="calm-m-btn" data-action="spells:close-spontaneous-config">Cancel</button>
        <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="spells:apply-spontaneous-config">Save</button>
      `
    });
    return true;
  }

  function _collectPreparedMetamagicModalSelection() {
    const modal = document.getElementById(PREP_MM_ID);
    if (!modal) return [];
    const selected = [];
    modal.querySelectorAll('input[data-mm-feat]:checked').forEach(inp => {
      const featId = inp.dataset.mmFeat;
      if (!featId) return;
      const item = { featId };
      const safeId = (typeof CSS !== 'undefined' && typeof CSS.escape === 'function')
        ? CSS.escape(featId)
        : featId.replace(/"/g, '\\"');
      const htSel = modal.querySelector(`select[data-mm-heighten="${safeId}"]`);
      if (htSel) item.heightenTo = Number(htSel.value);
      selected.push(item);
    });
    return selected;
  }

  function refreshPreparedMetamagicModalPreview() {
    const modal = document.getElementById(PREP_MM_ID);
    const prevEl = document.getElementById('preparedMetamagicPreview');
    const doc = _getDoc();
    const sb = _getSpellsBridge();
    if (!modal || !prevEl || !doc || !_prepMmCtx) return;

    const disc = _prepMmCtx.discipline;
    const spell = _prepMmCtx.isPrepareMode
      ? (doc.spellcasting?.spellbook || []).find(e => e && e.entryId === _prepMmCtx.entryId)
      : (disc === 'divine' ? (doc.spellcasting?.divineSpells || []) : (doc.spellcasting?.preparedSpells || []))[_prepMmCtx.idx];
    if (!spell) return;
    const sel = _collectPreparedMetamagicModalSelection();
    const mm = (root.RuleEngine && typeof root.RuleEngine.resolveMetamagic === 'function')
      ? root.RuleEngine.resolveMetamagic(spell, doc, { metamagicOverride: sel })
      : null;
    if (!mm) return;
    const baseDc = sb && typeof sb.getSpellDc === 'function' ? sb.getSpellDc(mm.baseLevel, disc) : (10 + mm.baseLevel);
    const effDc = sb && typeof sb.getSpellDc === 'function' ? sb.getSpellDc(mm.effectiveSpellLevel, disc) : (10 + mm.effectiveSpellLevel);
    const maxLvlCfg = Number(root.RuleEngine?.getActiveRuleset?.(doc, { allowNull: true })?.metamagicRules?.maxSpellLevel) || 9;
    const warn = mm.exceedsMaxLevel
      ? `<div style="color:#fb7185;font-weight:700;width:100%;">⚠️ Slot Level ${_escHtml(mm.effectiveSlotLevel)} exceeds Level ${_escHtml(maxLvlCfg)} maximum!</div>`
      : '';
    prevEl.innerHTML = `<span>Slot: <strong style="color:var(--calm-accent);">L${_escHtml(mm.baseLevel)} → L${_escHtml(mm.effectiveSlotLevel)}</strong></span> · <span>Save DC: <strong style="color:var(--calm-emerald);">${_escHtml(baseDc)}${effDc !== baseDc ? ` → ${_escHtml(effDc)}` : ''}</strong></span> · <span>Action: <strong style="color:#fbbf24;">${_escHtml(mm.castAction)}</strong></span>${warn}`;
  }

  function applyPreparedMetamagicModal() {
    const sb = _getSpellsBridge();
    if (!_prepMmCtx || !isOpen(PREP_MM_ID)) return false;
    const metamagic = _collectPreparedMetamagicModalSelection();
    if (_prepMmCtx.isPrepareMode) {
      const entryId = _prepMmCtx.entryId || '';
      close(PREP_MM_ID);
      if (sb && typeof sb.prepareFromSpellbook === 'function') sb.prepareFromSpellbook(entryId, metamagic);
      return true;
    }
    const { discipline: disc, idx, instanceId } = _prepMmCtx;
    if (root.CharStore && typeof root.CharStore.dispatch === 'function') {
      root.CharStore.dispatch({
        type: 'spells/setPreparedMetamagic',
        payload: { discipline: disc, index: idx, instanceId: instanceId || undefined, metamagic },
        meta: { label: 'Update Prepared Spell Metamagic' }
      });
      const out = root.CharStore.getLastOutcome ? root.CharStore.getLastOutcome() : null;
      if (!out || out.status !== 'metamagic_updated') {
        const msg = out?.reason || 'Cannot apply selected metamagic feats.';
        if (typeof root.showDiceTopToast === 'function') {
          root.showDiceTopToast({ icon: '⚠️', title: 'Metamagic Rejected', breakdown: _escHtml(msg), total: 'Blocked' });
        }
        return false;
      }
      if (sb && typeof sb.renderAll === 'function') sb.renderAll({ skipRecompute: true });
    }
    close(PREP_MM_ID);
    return true;
  }

  function openPreparedMetamagicModal(discipline, idx, instanceId = '', modalOpts = {}) {
    if (!isCalmActive()) return false;
    const doc = _getDoc();
    if (!doc) return false;
    const disc = discipline === 'divine' ? 'divine' : 'prepared';
    const isPrepareMode = Boolean(modalOpts && modalOpts.mode === 'prepare' && modalOpts.spellbookEntry);
    const list = disc === 'divine' ? (doc.spellcasting?.divineSpells || []) : (doc.spellcasting?.preparedSpells || []);
    let resolvedIdx = Number(idx);
    if (!isPrepareMode && instanceId) {
      const byId = list.findIndex(s => s && s.instanceId === instanceId);
      if (byId >= 0) resolvedIdx = byId;
    }
    const spell = isPrepareMode ? modalOpts.spellbookEntry : list[resolvedIdx];
    if (!spell) return false;

    const ownedFeats = (root.RuleEngine && typeof root.RuleEngine.getOwnedMetamagicFeats === 'function')
      ? root.RuleEngine.getOwnedMetamagicFeats(doc)
      : [];
    const existingMap = new Map((!isPrepareMode && Array.isArray(spell.metamagic) ? spell.metamagic : []).map(m => [String(m.featId || m.id || ''), m]));
    const baseLevel = Math.max(0, Number(spell.level) || 0);

    _prepMmCtx = {
      discipline: disc,
      idx: resolvedIdx,
      instanceId: String(spell.instanceId || ''),
      isPrepareMode,
      entryId: isPrepareMode ? String(spell.entryId || '') : ''
    };

    const featRowsHtml = ownedFeats.length > 0
      ? ownedFeats.map(f => {
          const cur = existingMap.get(f.featId);
          const checked = Boolean(cur);
          const htVal = cur && cur.heightenTo ? Number(cur.heightenTo) : Math.min(9, baseLevel + 1);
          let heightenSelectHtml = '';
          if (f.variableSlot && baseLevel < 9) {
            const opts = [];
            for (let l = baseLevel + 1; l <= 9; l++) {
              opts.push(`<option value="${l}"${l === htVal ? ' selected' : ''}>Level ${l} (+${l - baseLevel} Slot, +${l - baseLevel} DC)</option>`);
            }
            heightenSelectHtml = `<select data-mm-heighten="${_escAttr(f.featId)}" data-change-action="spells:metamagic-modal-refresh" class="calm-build-select is-sm">${opts.join('')}</select>`;
          }
          const adjLabel = f.variableSlot ? 'Variable Slot' : `+${f.slotAdj} Slot`;
          return `
            <div class="calm-e6-mm-item">
              <label style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;cursor:pointer;">
                <input type="checkbox" data-mm-feat="${_escAttr(f.featId)}" data-change-action="spells:metamagic-modal-refresh" ${checked ? 'checked' : ''} />
                <strong style="color:var(--calm-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${_escHtml(f.name)}</strong>
                <span class="calm-muted calm-num" style="flex-shrink:0;white-space:nowrap;">(${_escHtml(adjLabel)})</span>
              </label>
              ${heightenSelectHtml}
            </div>
          `;
        }).join('')
      : '<div class="calm-e6-callout">No metamagic feats owned. Add metamagic feats (e.g. Empower Spell, Quicken Spell, Heighten Spell) in Build → Feats.</div>';

    root.UI.Calm.Modal.open({
      id: PREP_MM_ID,
      size: 'sm',
      icon: '✨',
      title: `Metamagic — ${spell.name || 'Spell'}`,
      badge: `Base L${baseLevel} · ${disc === 'divine' ? 'Divine' : 'Prepared'}`,
      bodyHtml: `
        <div class="calm-modal-scroll">
          <div class="calm-e6-stack">
            ${featRowsHtml}
            <div id="preparedMetamagicPreview" class="calm-e6-preview-bar calm-num">Loading…</div>
          </div>
        </div>
      `,
      footerLeftHtml: '',
      footerRightHtml: `
        <button type="button" class="calm-m-btn" data-action="spells:metamagic-modal-close">${ownedFeats.length > 0 ? 'Cancel' : 'Close'}</button>
        ${ownedFeats.length > 0 ? '<button type="button" class="calm-m-btn calm-m-btn-primary" data-action="spells:metamagic-modal-apply">Apply Metamagic</button>' : ''}
      `
    });
    refreshPreparedMetamagicModalPreview();
    return true;
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', _registerActions);
    } else {
      _registerActions();
    }
  } else {
    _registerActions();
  }

  if (typeof root.addEventListener === 'function' && !root.__calmModalsSrdReadyBound) {
    root.__calmModalsSrdReadyBound = true;
    root.addEventListener('srdCompendiumReady', () => {
      if (isOpen(ADD_ITEM_ID)) _renderAddItemBodyAndFooter();
      if (isOpen(LEARN_ID)) _renderLearnModalBodyAndFooter();
      if (isOpen(FEAT_PICKER_ID)) _renderFeatPickerBodyAndFooter();
      if (isOpen(RACE_TPL_ID)) _renderRaceTemplateBodyAndFooter();
    });
  }

  root.CalmModals = {
    IDS: {
      LEARN: LEARN_ID,
      ADD_ITEM: ADD_ITEM_ID,
      SLOT_EQUIP: SLOT_EQUIP_ID,
      READY_MANEUVER: READY_MNV_ID,
      SUBSYSTEM: SUBSYS_ID,
      WILD_SHAPE: WILD_SHAPE_ID,
      LEVEL_UP: LEVEL_UP_ID,
      FEAT_PICKER: FEAT_PICKER_ID,
      DOMAIN_PICKER: DOMAIN_PICKER_ID,
      COMPANION: COMPANION_ID,
      CUSTOM_SKILL: CUSTOM_SKILL_ID,
      SKILL_CONSOL: SKILL_CONSOL_ID,
      SKILL_BREAKDOWN: SKILL_BREAKDOWN_ID,
      RACE_TPL: RACE_TPL_ID,
      ABILITY_SCORES: ABILITY_SCORES_ID,
      PORTRAIT: PORTRAIT_ID,
      TABLE_RULES: TABLE_RULES_ID,
      SETTINGS: SETTINGS_ID,
      CHAR_DB: CHAR_DB_ID,
      SLOTS: SLOTS_ID,
      ADD_BUFF: ADD_BUFF_ID,
      PERIODIC_HP: PERIODIC_HP_ID,
      JOIN_CAMPAIGN: JOIN_CAMPAIGN_ID,
      SAVE_PROFILE: SAVE_PROFILE_ID,
      SPELL_WEAPON_TARGET: SPELL_WEAPON_TARGET_ID,
      E6_TIMER: E6_TIMER_ID,
      E6_ROUTINE: E6_ROUTINE_ID,
      E6_MATRIX: E6_MATRIX_ID,
      E6_MATRIX_PRESET: E6_MATRIX_PRESET_ID,
      E6_LOAD_MATRIX: E6_LOAD_MATRIX_ID,
      E6_CONTINGENCY: E6_CONTINGENCY_ID,
      DIVINE_SPONT: DIVINE_SPONT_ID,
      PREP_MM: PREP_MM_ID
    },
    registerBridge,
    getBridge: (name) => _bridges[String(name)] || null,
    isCalmActive,
    isOpen,
    close,
    openSpellManeuverPicker,
    getLearnFilterState: () => ({ levelFilter: _state.learn.levelFilter, sourceFilter: _state.learn.sourceFilter }),
    refreshLearnModal,
    openAddItemModal,
    refreshAddItemModal: () => { if (isOpen(ADD_ITEM_ID)) _renderAddItemBodyAndFooter(); },
    setAddItemAiState,
    openSlotEquipModal,
    openReadyManeuverModal,
    openSubsysPickerModal,
    openWildShapeModal,
    openLevelUpModal,
    refreshLevelUpModal: () => { if (isOpen(LEVEL_UP_ID)) _renderLevelUpBodyAndFooter(); },
    openFeatPickerModal,
    openClericDomainPickerModal,
    openCompanionModal,
    openCustomSkillModal,
    openSkillConsolidationModal,
    openSkillBreakdownModal,
    openRaceTemplateModal,
    openAbilityScoresModal,
    openPortraitModal,
    openTableRulesModal,
    openSettingsModal,
    refreshSettingsModal,
    openCharDbModal,
    refreshCharDbModal,
    openSpellSlotsModal,
    refreshSpellSlotsModal,
    openAddBuffModal,
    openPeriodicHpModal,
    openJoinCampaignModal,
    openSaveProfileModal,
    openSpellWeaponTargetModal,
    openE6TimerModal,
    openE6RoutineModal,
    openE6MatrixModal,
    openE6LoadMatrixModal,
    openE6ContingencyModal,
    openDivineSpontaneousConfigModal,
    openPreparedMetamagicModal,
    refreshPreparedMetamagicModalPreview,
    applyPreparedMetamagicModal
  };
})(typeof window !== 'undefined' ? window : globalThis);
