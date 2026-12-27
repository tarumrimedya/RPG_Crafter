/**
 * Joyful-Fermi — Calm Sheet Top Bar, 272px 3x2 Left Spine, Pin-to-Right Effects Rail,
 * Center Rule Master Sync & Floating Dice Drawer (Phase 1)
 *
 * Attaches onto existing `window.Sheet.spine` (`0` new window.* globals, `0` inline events).
 */
(function (root) {
  'use strict';

  const STORAGE_RIGHT_PIN_KEY = 'dnd35_calm_right_pinned';
  const STORAGE_RM_COLLAPSED_KEY = 'dnd35_calm_rm_collapsed';
  const LENS_TO_TAB = {
    play: 'tab-combat',
    prep: 'tab-spells',
    gear: 'tab-inventory',
    build: 'tab-core'
  };
  const TAB_TO_LENS = {
    'tab-combat': 'play',
    'tab-spells': 'prep',
    'tab-inventory': 'gear',
    'tab-core': 'build',
    'tab-defense': 'build'
  };

  let _activeEntityId = 'self';
  let _hpMode = 'damage';
  let _hpPopoverOpen = false;
  let _rightPinned = false;
  let _rightTab = 'live';
  let _openedViaDice = false;
  let _diceOpen = false;
  let _spineDrawerOpen = false;
  let _activeLens = 'play';
  let _booted = false;
  let _rmObserver = null;
  let _spineRafId = 0;
  const _slotHtmlCache = {};

  function _resolveHpState(hp) {
    const c = Number(hp && hp.current) || 0;
    const m = Math.max(1, Number(hp && hp.max) || 1);
    const rawCond = (hp && hp.condition && typeof hp.condition === 'object')
      ? String(hp.condition.label || hp.condition.status || '')
      : String((hp && hp.condition) || '');
    const norm = rawCond.trim();
    const low = norm.toLowerCase();
    if (norm && low !== 'healthy') {
      const tone = /dead|dying|unconscious|disabled/.test(low) ? 'crit' : 'warn';
      return { label: norm, tone };
    }
    const pct = c / m;
    const chForThr = (typeof CharStore !== 'undefined' && typeof CharStore.getDoc === 'function' ? CharStore.getDoc() : null)
      || (typeof character !== 'undefined' ? character : null);
    const deathThr = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
      ? (RuleEngine.getActiveRuleset(chForThr, { allowNull: true })?.getDeathHpThreshold?.({ conScore: Number(chForThr?.abilities?.con) || 10 }) ?? -10)
      : -10;
    if (c <= deathThr) return { label: 'Dead', tone: 'crit' };
    if (c < 0) return { label: 'Dying', tone: 'crit' };
    if (c === 0) return { label: 'Disabled', tone: 'crit' };
    if (pct <= 0.25) return { label: 'Critical', tone: 'crit' };
    if (pct <= 0.5) return { label: 'Wounded', tone: 'warn' };
    return { label: 'Healthy', tone: 'ok' };
  }

  function _patchCachedEl(el, cacheKey, html) {
    if (!el) return false;
    if (_slotHtmlCache[cacheKey] === html && el.childElementCount > 0) return false;
    _slotHtmlCache[cacheKey] = html;
    el.innerHTML = html;
    return true;
  }

  function _scheduleSpineRender() {
    if (_spineRafId) return;
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn => setTimeout(fn, 0));
    _spineRafId = raf(() => {
      _spineRafId = 0;
      if (!_isCalmDesktop()) return;
      renderTopbar();
      renderSpine();
    });
  }

  function _escHtml(val) {
    if (typeof root !== 'undefined' && root.UI && typeof root.UI.escapeHtml === 'function') {
      return root.UI.escapeHtml(val);
    }
    return String(val === undefined || val === null ? '' : val).replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function _escAttr(val) {
    if (typeof root !== 'undefined' && root.UI && typeof root.UI.escapeAttr === 'function') {
      return root.UI.escapeAttr(val);
    }
    return _escHtml(val);
  }

  function _fmtSigned(n) {
    const num = Number(n) || 0;
    return num >= 0 ? `+${num}` : String(num);
  }

  function _getDoc() {
    if (root.CharStore && typeof root.CharStore.getDoc === 'function') {
      const d = root.CharStore.getDoc();
      if (d) return d;
    }
    return root.character || null;
  }

  function _getDerived() {
    if (root.CharStore) {
      if (typeof root.CharStore.getSheet === 'function') {
        const s = root.CharStore.getSheet();
        if (s) return s;
      }
      if (typeof root.CharStore.getState === 'function') {
        const st = root.CharStore.getState();
        if (st && st.sheet) return st.sheet;
      }
    }
    return null;
  }

  function _isCalmDesktop() {
    return Boolean(
      root.Sheet &&
      root.Sheet.shell &&
      (typeof root.Sheet.shell.isCalmLayout === 'function'
        ? root.Sheet.shell.isCalmLayout()
        : root.Sheet.shell.isCalm())
    );
  }

  function _readPinPref() {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) return false;
    try {
      const saved = localStorage.getItem(STORAGE_RIGHT_PIN_KEY);
      if (saved === '1') return true;
      if (saved === '0') return false;
      return typeof window !== 'undefined' && window.innerWidth >= 1280;
    } catch (err) {
      if (typeof reportError === 'function') reportError('sheet_spine:pinPref', err);
      return false;
    }
  }

  function _writePinPref(val) {
    try {
      localStorage.setItem(STORAGE_RIGHT_PIN_KEY, val ? '1' : '0');
    } catch (err) {
      if (typeof reportError === 'function') reportError('sheet_spine:pinPrefWrite', err);
    }
  }

  function _syncDatasetFlags() {
    if (typeof document === 'undefined' || !document.documentElement) return;
    document.documentElement.dataset.calmLens = _activeLens;
    document.documentElement.dataset.calmRightPinned = _rightPinned ? '1' : '0';
    document.documentElement.dataset.calmRightTab = _rightTab;
    document.documentElement.dataset.calmDiceOpen = _diceOpen ? '1' : '0';
    document.documentElement.dataset.calmSpineOpen = _spineDrawerOpen ? '1' : '0';
    if (!document.documentElement.style.getPropertyValue('--calm-dice-color')) {
      try {
        const rawDc = typeof localStorage !== 'undefined' ? (localStorage.getItem('dnd_dice_color') || '#851316') : '#851316';
        const dc = /^#[0-9a-f]{3}$/i.test(rawDc) ? `#${rawDc[1]}${rawDc[1]}${rawDc[2]}${rawDc[2]}${rawDc[3]}${rawDc[3]}` : rawDc;
        let r = 133, g = 19, b = 22;
        if (dc.length >= 7) {
          r = parseInt(dc.slice(1, 3), 16) || 0;
          g = parseInt(dc.slice(3, 5), 16) || 0;
          b = parseInt(dc.slice(5, 7), 16) || 0;
        }
        const isLight = ((0.299 * r + 0.587 * g + 0.114 * b) / 255) > 0.62;
        document.documentElement.style.setProperty('--calm-dice-color', dc);
        document.documentElement.style.setProperty('--calm-dice-ink', isLight ? '#0f172a' : '#ffffff');
      } catch (e) {
        if (typeof root.reportError === 'function') root.reportError('sheet_spine:diceColor', e);
      }
    }
    const diceFab = document.getElementById('calm-dice-fab');
    if (diceFab) diceFab.setAttribute('aria-expanded', _diceOpen ? 'true' : 'false');
    const liveFab = document.getElementById('calm-live-fab');
    if (liveFab) liveFab.setAttribute('aria-expanded', (_rightPinned && _rightTab === 'live') ? 'true' : 'false');
  }

  function _syncAuthNodes() {
    if (typeof document === 'undefined') return;
    const slot = document.getElementById('user-profile-slot');
    const pill = document.getElementById('sync-status-pill');
    const topbarAuth = document.getElementById('calm-topbar-auth');
    if (topbarAuth) {
      if (pill && pill.parentElement !== topbarAuth) topbarAuth.appendChild(pill);
      if (slot && slot.parentElement !== topbarAuth) topbarAuth.appendChild(slot);
    }
  }

  function _syncOwnership() {
    if (!root.Sheet || !root.Sheet.regions) return;
    _syncAuthNodes();
    root.Sheet.regions.claim('hud', 'sheet_spine');
    root.Sheet.regions.claim('abilities', 'sheet_spine');
    root.Sheet.regions.claim('profile', 'sheet_spine');
  }

  // ---------------------------------------------------------------------------
  // 1. Topbar (Hub, 4 Equal Lenses, Auth/Sync, Notes / Theme / Settings)
  // ---------------------------------------------------------------------------
  function renderMobileNav() {
    const mob = typeof document !== 'undefined' ? document.getElementById('calm-mobile-nav') : null;
    if (!mob) return;
    const isDockOpen = Boolean(_rightPinned || _diceOpen);
    const hasLiveResult = Boolean(root.Sheet && root.Sheet.results && typeof root.Sheet.results.getLatest === 'function' && root.Sheet.results.getLatest());
    const lenses = [
      { id: 'play', icon: '⚔️', label: 'Play' },
      { id: 'prep', icon: '☀️', label: 'Prep' },
      { id: 'gear', icon: '🎒', label: 'Gear' },
      { id: 'build', icon: '🛠️', label: 'Build' }
    ];
    const d20NavSvg = '<svg class="calm-tb-dice-ico" width="16" height="16" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><polygon points="50,4 90,27 90,73 50,96 10,73 10,27" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="6" stroke-linejoin="round"/><text x="50" y="59" text-anchor="middle" fill="currentColor" font-size="24" font-weight="900" font-family="system-ui, sans-serif">20</text></svg>';
    const html = `
      ${lenses.map(l => `
        <button type="button" role="tab" aria-selected="${_activeLens === l.id && !isDockOpen ? 'true' : 'false'}"
          class="calm-mob-tab${_activeLens === l.id && !isDockOpen ? ' active' : ''}"
          data-action="calm:lens" data-lens="${_escAttr(l.id)}">
          <span class="calm-mob-ico" aria-hidden="true">${l.icon}</span>
          <span class="calm-mob-lbl">${_escHtml(l.label)}</span>
        </button>
      `).join('')}
      <button type="button"
        class="calm-mob-tab${isDockOpen ? ' active' : ''}"
        data-action="calm:dice-toggle"
        aria-expanded="${isDockOpen ? 'true' : 'false'}">
        <span class="calm-mob-ico" aria-hidden="true">${d20NavSvg}</span>
        <span class="calm-mob-lbl" style="display:inline-flex;align-items:center;gap:4px;">Dice${hasLiveResult && !isDockOpen ? '<span class="calm-live-dot" aria-hidden="true"></span>' : ''}</span>
      </button>
    `;
    _patchCachedEl(mob, 'mobile-nav', html);
  }

  function renderTopbar() {
    const bar = typeof document !== 'undefined' ? document.getElementById('calm-topbar') : null;
    if (!bar) return;

    const curTheme = root.Sheet && root.Sheet.theme ? root.Sheet.theme.get() : 'slate';
    const themeLabel = curTheme === 'obsidian' ? 'Obsidian' : (curTheme === 'midnight' ? 'Midnight' : 'Slate');

    const lenses = [
      { id: 'play', icon: '⚔️', label: 'Play' },
      { id: 'prep', icon: '☀️', label: 'Prep' },
      { id: 'gear', icon: '🎒', label: 'Gear' },
      { id: 'build', icon: '🛠️', label: 'Build' }
    ];

    const hasLiveResult = Boolean(root.Sheet && root.Sheet.results && typeof root.Sheet.results.getLast === 'function' && root.Sheet.results.getLast());
    const isDockOpen = Boolean(_rightPinned || _diceOpen);
    const d20BtnSvg = '<svg class="calm-tb-dice-ico" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><polygon points="50,4 90,27 90,73 50,96 10,73 10,27" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="6" stroke-linejoin="round"/><polygon points="28,33 72,33 50,73" fill="currentColor" fill-opacity="0.32" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/><line x1="28" y1="33" x2="50" y2="4" stroke="currentColor" stroke-width="4.5"/><line x1="72" y1="33" x2="50" y2="4" stroke="currentColor" stroke-width="4.5"/><text x="50" y="58" text-anchor="middle" fill="currentColor" font-size="22" font-weight="900" font-family="system-ui, sans-serif">20</text></svg>';

    const leftEl = document.getElementById('calm-topbar-left');
    const navEl = document.getElementById('calm-topbar-nav');
    const actionsEl = document.getElementById('calm-topbar-actions');

    const leftHtml = `
      <a href="hub.html" class="calm-tb-btn" title="Return to Campaign Hub"><span>≡</span><span class="calm-tb-lbl">Hub</span></a>
    `;
    const navHtml = lenses.map(l => `
      <button type="button" role="tab" aria-selected="${_activeLens === l.id ? 'true' : 'false'}"
        class="calm-lens-tab ${_activeLens === l.id ? 'active' : ''}"
        data-action="calm:lens" data-lens="${_escAttr(l.id)}">
        <span aria-hidden="true">${l.icon}</span>
        <span>${_escHtml(l.label)}</span>
      </button>
    `).join('');
    const actionsHtml = `
      <button type="button" id="calm-dice-fab" class="calm-tb-btn calm-tb-dice${isDockOpen ? ' active' : ''}" data-action="calm:dice-toggle" aria-expanded="${isDockOpen ? 'true' : 'false'}" title="Open Live Roll Log &amp; 3D Dice Tray">
        ${d20BtnSvg}<span class="calm-tb-lbl">Dice &amp; Logs</span>${hasLiveResult && !isDockOpen ? '<span class="calm-live-dot" aria-hidden="true"></span>' : ''}
      </button>
      <button type="button" class="calm-tb-btn" data-action="hud:open-quest-notebook" title="Open Quest Logs &amp; Mindmap">📝 <span class="calm-tb-lbl">Notes</span></button>
      <button type="button" class="calm-tb-btn" data-action="hud:open-settings-modal" title="Settings, Theme (${_escAttr(themeLabel)}) &amp; Dice Speed">⚙️</button>
    `;

    if (leftEl && navEl && actionsEl) {
      _patchCachedEl(leftEl, 'topbar-left', leftHtml);
      _patchCachedEl(navEl, 'topbar-nav', navHtml);
      _patchCachedEl(actionsEl, 'topbar-actions', actionsHtml);
    } else {
      const topbarHtml = `
        <div id="calm-topbar-left" class="calm-tb-left">${leftHtml}</div>
        <nav id="calm-topbar-nav" class="calm-lens-nav" role="tablist" aria-label="Sheet lenses">${navHtml}</nav>
        <div id="calm-topbar-right" class="calm-tb-right">
          <div id="calm-topbar-auth" class="calm-tb-auth"></div>
          <div id="calm-topbar-actions" class="calm-tb-actions">${actionsHtml}</div>
        </div>
      `;
      _patchCachedEl(bar, 'topbar', topbarHtml);
    }
    _syncAuthNodes();
    renderMobileNav();
  }

  // ---------------------------------------------------------------------------
  // 2. Data Extractors for Spine & Popovers (RAW Single Source of Truth)
  // ---------------------------------------------------------------------------
  function _getEntityView() {
    const doc = _getDoc();
    const derived = _getDerived();
    if (root.RuleEngine && typeof root.RuleEngine.deriveEntityView === 'function' && derived) {
      return root.RuleEngine.deriveEntityView(derived, _activeEntityId);
    }
    const hp = (doc && doc.hp) || { current: 10, max: 10, temp: 0, nonlethal: 0 };
    return {
      id: 'self',
      isCompanion: false,
      name: (doc && doc.name) || 'Hero',
      hp: {
        current: Number(hp.current ?? hp.max ?? 10),
        max: Math.max(1, Number(hp.max ?? 10)),
        temp: Math.max(0, Number(hp.temp ?? 0)),
        nonlethal: Math.max(0, Number(hp.nonlethal ?? 0)),
        condition: Number(hp.current) <= 0 ? (Number(hp.current) === 0 ? 'Disabled' : 'Dying') : 'Healthy'
      },
      ac: (doc && doc.acBreakdown) || { total: 10, touch: 10, flatFooted: 10 },
      saves: {
        fort: Number(doc && doc.evaluatedSaves && doc.evaluatedSaves.fort) || 0,
        ref: Number(doc && doc.evaluatedSaves && doc.evaluatedSaves.ref) || 0,
        will: Number(doc && doc.evaluatedSaves && doc.evaluatedSaves.will) || 0
      },
      speed: { land: Number(doc && (doc.effectiveSpeed || doc.baseSpeed)) || 30 }
    };
  }

  function _getCompanionsList() {
    const derived = _getDerived();
    if (derived && derived.companions && Array.isArray(derived.companions.list)) {
      return derived.companions.list;
    }
    const doc = _getDoc();
    return Array.isArray(doc && doc.companions) ? doc.companions : [];
  }

  function _getActiveEffectsData() {
    const doc = _getDoc();
    const derived = _getDerived();
    const buffs = (derived && Array.isArray(derived.activeBuffs) ? derived.activeBuffs : null)
      || (doc && Array.isArray(doc.buffs) ? doc.buffs.filter(b => b && b.active !== false) : []);
    const condRaw = (derived && Array.isArray(derived.conditions) ? derived.conditions : null)
      || (doc && Array.isArray(doc.conditions) ? doc.conditions : []);
    const conditions = condRaw.filter(Boolean).map(c => (typeof c === 'string' ? c : (c.name || c.label || c.id || 'Condition')));
    return { buffs, conditions };
  }

  function _getSituationalMap() {
    const doc = _getDoc();
    const derived = _getDerived();
    const acList = (derived && derived.ac && Array.isArray(derived.ac.conditionalBonuses) && derived.ac.conditionalBonuses)
      || (derived && derived.acBreakdown && Array.isArray(derived.acBreakdown.situational) && derived.acBreakdown.situational)
      || (doc && Array.isArray(doc.conditionalAcBonuses) ? doc.conditionalAcBonuses : [])
      || (doc && doc.acBreakdown && Array.isArray(doc.acBreakdown.conditionalBonuses) ? doc.acBreakdown.conditionalBonuses : []);

    const allSaveConds = (derived && derived.saves && Array.isArray(derived.saves.conditionalBonuses) ? derived.saves.conditionalBonuses : null)
      || (doc && Array.isArray(doc.conditionalSaveBonuses) ? doc.conditionalSaveBonuses : null)
      || (doc && doc.evaluatedSaves && Array.isArray(doc.evaluatedSaves.conditionalBonuses) ? doc.evaluatedSaves.conditionalBonuses : []);

    const saveSituational = (key) => {
      const sNode = derived && derived.saves && derived.saves[key];
      if (sNode && Array.isArray(sNode.situational)) return sNode.situational;
      return allSaveConds.filter(x => {
        const tgt = String((x && (x.target || x.save)) || 'all').toLowerCase().trim();
        return !tgt || tgt === 'all' || tgt === 'all saves' || tgt === 'saves' || tgt === 'all_saves' || tgt === key || tgt.startsWith(key);
      });
    };

    return {
      ac: acList,
      fort: saveSituational('fort'),
      ref: saveSituational('ref'),
      will: saveSituational('will')
    };
  }

  function _computeDefenseAndSaveBuffDeltas(doc, derived, isCompanion) {
    const zero = { ac: 0, touch: 0, ff: 0, fort: 0, ref: 0, will: 0 };
    if (isCompanion || !doc || !derived) return zero;
    const activeBuffNames = new Set();
    const pushName = (raw) => {
      const s = String(raw || '').toLowerCase().replace(/^buff:\s*/i, '').trim();
      if (s) activeBuffNames.add(s);
    };
    if (Array.isArray(derived.activeBuffs)) derived.activeBuffs.forEach(b => pushName(b && (b.name || b.label)));
    if (Array.isArray(doc.buffs)) doc.buffs.filter(b => b && b.active !== false).forEach(b => pushName(b.name || b.label));
    if (Array.isArray(doc.activeLegoBuffs)) doc.activeLegoBuffs.filter(b => b && b.active !== false).forEach(b => pushName(b.name || b.label));
    if (Array.isArray(derived.conditions)) derived.conditions.forEach(c => pushName(typeof c === 'string' ? c : (c && (c.name || c.label))));
    if (Array.isArray(doc.conditions)) doc.conditions.forEach(c => pushName(typeof c === 'string' ? c : (c && (c.name || c.label))));
    if (activeBuffNames.size === 0) return zero;

    const isBuffSource = (srcName) => {
      const low = String(srcName || '').toLowerCase().replace(/^buff:\s*/i, '').trim();
      if (!low) return false;
      if (activeBuffNames.has(low)) return true;
      for (const bn of activeBuffNames) {
        if (low.startsWith(bn + ' ') || low.startsWith(bn + '(')) return true;
      }
      return false;
    };

    const stackFn = (root.RuleEngine && typeof root.RuleEngine.resolveBonusStacking === 'function')
      ? (list) => root.RuleEngine.resolveBonusStacking(list, doc)
      : (list) => (Array.isArray(list) ? list.reduce((s, x) => s + (Number(x?.val) || 0), 0) : 0);

    const bucketBuffDelta = (list) => {
      if (!Array.isArray(list) || list.length === 0) return 0;
      const nonBuff = list.filter(item => !isBuffSource(item && item.source));
      if (nonBuff.length === list.length) return 0;
      return stackFn(list) - stackFn(nonBuff);
    };

    const dSaveSources = (derived.saves && derived.saves.sources) || (doc.evaluatedSaves && doc.evaluatedSaves.sources) || {};
    const acSources = (derived.acBreakdown && derived.acBreakdown.sources) || (doc.acBreakdown && doc.acBreakdown.sources) || {};
    const tacDelta = Number(derived.acBreakdown?.tacticalDelta ?? doc.acBreakdown?.tacticalDelta) || 0;

    const dArmor = bucketBuffDelta(acSources.armor);
    const dShield = bucketBuffDelta(acSources.shield);
    const dNatural = bucketBuffDelta(acSources.natural);
    const dDefl = bucketBuffDelta(acSources.deflection);
    const dDodge = bucketBuffDelta(acSources.dodge);
    const dMisc = bucketBuffDelta(acSources.misc);
    const dSize = bucketBuffDelta(acSources.size);

    return {
      ac: dArmor + dShield + dNatural + dDefl + dDodge + dMisc + dSize + tacDelta,
      touch: dDefl + dDodge + dMisc + dSize + tacDelta,
      ff: dArmor + dShield + dNatural + dDefl + dMisc + dSize + tacDelta,
      fort: bucketBuffDelta(dSaveSources.fort),
      ref: bucketBuffDelta(dSaveSources.ref),
      will: bucketBuffDelta(dSaveSources.will)
    };
  }

  // ---------------------------------------------------------------------------
  // 3. 272px Left Spine Granular Renderer
  // ---------------------------------------------------------------------------
  function renderSpine() {
    const spine = typeof document !== 'undefined' ? document.getElementById('calm-spine') : null;
    if (!spine) return;

    const doc = _getDoc();
    const derived = _getDerived();
    const view = _getEntityView();
    const comps = _getCompanionsList();
    if (_activeEntityId !== 'self' && !comps.some(c => c && String(c.id) === _activeEntityId)) {
      _activeEntityId = 'self';
    }

    const hp = view.hp;
    const totalPool = Math.max(1, hp.max + hp.temp);
    const realPct = Math.max(0, Math.min(100, Math.round((Math.max(0, hp.current) / totalPool) * 100)));
    const tempPct = Math.max(0, Math.min(100 - realPct, Math.round((hp.temp / totalPool) * 100)));
    const nlPct = hp.nonlethal > 0 ? Math.max(0, Math.min(100 - realPct - tempPct, Math.round((hp.nonlethal / totalPool) * 100))) : 0;
    const periodicCount = (!view.isCompanion && doc && Array.isArray(doc.periodicHpEffects)) ? doc.periodicHpEffects.length : 0;

    // Entity switcher (up to 2 quick tabs when companion exists)
    let entityHtml = '';
    if (comps.length > 0) {
      const firstComp = comps[0];
      const compId = String(firstComp.id || 'comp-0');
      const compName = firstComp.customName || firstComp.baseName || firstComp.name || 'Companion';
      const compHp = Number(firstComp.hp && (firstComp.hp.current ?? firstComp.hp.max)) || 0;
      const mergedBadge = (firstComp.entityKind === 'eidolon' && firstComp.mergeForms && firstComp.mergeForms.active) ? '🔮 ' : '';
      const heroHp = Number((derived && derived.hp && derived.hp.current) ?? (doc && doc.hp && doc.hp.current)) || 0;
      entityHtml = `
        <div class="calm-entity-seg">
          <button type="button" class="calm-entity-pill ${_activeEntityId === 'self' ? 'active' : ''}" data-action="calm:entity-switch" data-entity="self">${mergedBadge}Hero · ${_escHtml(heroHp)}</button>
          <button type="button" class="calm-entity-pill ${_activeEntityId === compId ? 'active' : ''}" data-action="calm:entity-switch" data-entity="${_escAttr(compId)}">${mergedBadge}${_escHtml(compName)} · ${_escHtml(compHp)}</button>
        </div>
      `;
    }

    // 3x2 Abilities (Physical row: STR, DEX, CON | Mental row: INT, WIS, CHA)
    const AB_KEYS = [
      { k: 'str', l: 'STR' }, { k: 'dex', l: 'DEX' }, { k: 'con', l: 'CON' },
      { k: 'int', l: 'INT' }, { k: 'wis', l: 'WIS' }, { k: 'cha', l: 'CHA' }
    ];
    const abDerived = (derived && derived.abilities) || {};
    const abDoc = (doc && doc.abilities) || {};
    const abBaseDoc = (doc && doc.baseAbilities) || abDoc;

    const abilitiesHtml = view.isCompanion
      ? AB_KEYS.map(ab => {
          const rawComp = view.rawCompanion || {};
          const score = Number((rawComp.abilities && rawComp.abilities[ab.k]) ?? 10);
          const mod = Math.floor((score - 10) / 2);
          return `
            <div class="calm-cell calm-num calm-cell-clickable" role="button" tabindex="0" data-action="calm:info" data-kind="ability" data-key="${ab.k}" title="Click for ${ab.l} breakdown">
              <div class="calm-cell-top">
                <span class="calm-cell-lbl calm-cell-lbl-btn">${ab.l}</span>
              </div>
              <div class="calm-cell-val">${score}</div>
              <div class="calm-cell-sub">${_fmtSigned(mod)}</div>
            </div>
          `;
        }).join('')
      : AB_KEYS.map(ab => {
          const dAb = abDerived[ab.k];
          const eff = Number((dAb && dAb.total) ?? (abDoc[ab.k]) ?? 10);
          const base = Number((dAb && dAb.base) ?? (abBaseDoc[ab.k]) ?? eff);
          const isNonAbility = Boolean((dAb && dAb.isNonAbility) || (doc && doc.nonabilities && doc.nonabilities.includes(ab.k)));
          const mod = isNonAbility ? '—' : _fmtSigned(Math.floor((eff - 10) / 2));
          const delta = isNonAbility ? 0 : (eff - base);
          const cellCls = delta > 0 ? 'buffed' : (delta < 0 ? 'debuffed' : '');
          const deltaHtml = delta > 0
            ? `<span class="calm-delta-up">↑${delta}</span>`
            : (delta < 0 ? `<span class="calm-delta-dn">↓${Math.abs(delta)}</span>` : '');
          return `
            <div class="calm-cell calm-num calm-cell-clickable ${cellCls}" role="button" tabindex="0" data-action="calm:info" data-kind="ability" data-key="${ab.k}" title="Click for ${ab.l} breakdown">
              <div class="calm-cell-top">
                <span class="calm-cell-lbl calm-cell-lbl-btn">${ab.l}</span>
                ${deltaHtml}
              </div>
              <div class="calm-cell-val">${isNonAbility ? '—' : eff}</div>
              <div class="calm-cell-sub">${mod}</div>
            </div>
          `;
        }).join('');

    // 3x2 Defense & Saves (AC / Touch / Flat-F | Fort / Ref / Will)
    const sitMap = view.isCompanion ? { ac: [], fort: [], ref: [], will: [] } : _getSituationalMap();
    const countSitFn = root.UI && root.UI.Calm && typeof root.UI.Calm.countSituationalGroups === 'function'
      ? (list) => root.UI.Calm.countSituationalGroups(list, doc)
      : (list) => (Array.isArray(list) ? list.length : 0);
    const defDeltas = _computeDefenseAndSaveBuffDeltas(doc, derived, view.isCompanion);
    const acTotal = Number(view.ac && view.ac.total) || 10;
    const acTouch = Number(view.ac && view.ac.touch) || 10;
    const acFlat = Number((view.ac && (view.ac.flatFooted ?? view.ac.flat)) ?? 10);
    const rawSpd = (view.speed && view.speed.land !== undefined) ? view.speed.land : view.speed;
    const speedVal = Number.isFinite(Number(rawSpd)) ? Number(rawSpd) : 30;

    const defCells = [
      { key: 'ac', label: 'AC', val: String(acTotal), roll: false, cls: 'calm-cell-ac calm-cell-clickable', spark: countSitFn(sitMap.ac), delta: defDeltas.ac },
      { key: 'touch', label: 'Touch', val: String(acTouch), roll: false, cls: 'calm-cell-ac-sub calm-cell-touch calm-cell-clickable', spark: 0, delta: defDeltas.touch },
      { key: 'ff', label: 'Flat-F', val: String(acFlat), roll: false, cls: 'calm-cell-ac-sub calm-cell-ff calm-cell-clickable', spark: 0, delta: defDeltas.ff },
      { key: 'fort', label: 'Fort', val: _fmtSigned(view.saves.fort), roll: true, cls: 'calm-rollable calm-cell-fort', saveKey: 'Fortitude', spark: countSitFn(sitMap.fort), delta: defDeltas.fort },
      { key: 'ref', label: 'Ref', val: _fmtSigned(view.saves.ref), roll: true, cls: 'calm-rollable calm-cell-ref', saveKey: 'Reflex', spark: countSitFn(sitMap.ref), delta: defDeltas.ref },
      { key: 'will', label: 'Will', val: _fmtSigned(view.saves.will), roll: true, cls: 'calm-rollable calm-cell-will', saveKey: 'Will', spark: countSitFn(sitMap.will), delta: defDeltas.will }
    ];

    const defenseHtml = defCells.map(c => {
      const toneCls = c.delta > 0 ? ' buffed' : (c.delta < 0 ? ' debuffed' : '');
      const deltaBadge = c.delta > 0
        ? `<button type="button" class="calm-delta-up calm-delta-btn" data-action="calm:info" data-kind="defense" data-key="${_escAttr(c.key)}" title="Click for ${_escAttr(c.label)} bonus breakdown">↑${c.delta}</button>`
        : (c.delta < 0 ? `<button type="button" class="calm-delta-dn calm-delta-btn" data-action="calm:info" data-kind="defense" data-key="${_escAttr(c.key)}" title="Click for ${_escAttr(c.label)} penalty breakdown">↓${Math.abs(c.delta)}</button>` : '');
      const rightMeta = (deltaBadge || c.spark > 0)
        ? `<span class="calm-cell-badges">${deltaBadge}${c.spark > 0 ? `<button type="button" class="calm-spark" data-action="calm:spark" data-key="${_escAttr(c.key)}" title="Situational bonus reminder">✦${c.spark > 1 ? c.spark : ''}</button>` : ''}</span>`
        : '';
      return `
      <div class="calm-cell calm-num ${c.cls}${toneCls}"
        ${c.roll
          ? `data-action="calm:roll-save" data-save-key="${_escAttr(c.saveKey)}" data-lp-action="calm:info" data-lp-kind="defense" data-lp-key="${_escAttr(c.key)}" title="Click to roll ${_escAttr(c.saveKey)} save"`
          : `data-action="calm:info" data-kind="defense" data-key="${_escAttr(c.key)}" title="Click for ${_escAttr(c.label)} breakdown"`}>
        <div class="calm-cell-top">
          ${c.roll
            ? `<button type="button" class="calm-cell-lbl-btn" data-action="calm:info" data-kind="defense" data-key="${_escAttr(c.key)}" title="Click for ${_escAttr(c.saveKey)} save breakdown">${_escHtml(c.label)}</button>`
            : `<button type="button" class="calm-cell-lbl-btn" data-action="calm:info" data-kind="defense" data-key="${_escAttr(c.key)}" title="Click for ${_escAttr(c.label)} breakdown">${_escHtml(c.label)}</button>`}
          ${rightMeta}
        </div>
        <div class="calm-cell-val">${_escHtml(c.val)}</div>
      </div>
    `;
    }).join('');

    const { buffs, conditions } = _getActiveEffectsData();
    const effectsSummary = `✨ ${buffs.length} Buff${buffs.length === 1 ? '' : 's'} · ⚠ ${conditions.length} Condition${conditions.length === 1 ? '' : 's'}`;
    const specialDefItems = _collectSpecialDefenseItems(view, derived);
    _lastSpecialDefenseMap = new Map(specialDefItems.map(it => [it.id, it]));
    const specialDefHtml = _renderSpecialDefensesHtml(specialDefItems, false);

    const hpState = _resolveHpState(hp);
    const activeRsSpine = (root.RuleEngine && typeof root.RuleEngine.getActiveRuleset === 'function')
      ? root.RuleEngine.getActiveRuleset(doc, { allowNull: true })
      : null;
    const isDyingHero = !view.isCompanion && hpState.label === 'Dying';
    const stabInfo = (isDyingHero && activeRsSpine && typeof activeRsSpine.resolveStabilizeCheck === 'function')
      ? activeRsSpine.resolveStabilizeCheck({
          currentHp: hp.current,
          conScore: Number((derived?.abilities?.con?.total ?? derived?.abilities?.con ?? doc?.abilities?.con) ?? 10)
        })
      : null;
    const stabilizeBtnHtml = stabInfo
      ? `<button type="button" class="calm-btn-l calm-btn-dmg" style="width:100%;margin-top:6px;" data-action="calm:roll-stabilize" title="${_escAttr(stabInfo.successText || '')}">🩺 ${_escHtml(stabInfo.label)}</button>`
      : '';

    const rawComp = view.isCompanion ? (view.rawCompanion || {}) : null;
    const pName = view.isCompanion
      ? (view.name || 'Companion')
      : ((derived && derived.meta && derived.meta.name) || (doc && doc.name) || 'Hero');
    const levelNum = (derived && derived.meta && derived.meta.level) || (doc && doc.level) || 1;
    const pBadge = view.isCompanion
      ? (rawComp && rawComp.hd ? `HD ${rawComp.hd}` : 'Comp.')
      : `Lv ${levelNum}`;
    const pAvatar = view.isCompanion
      ? ((rawComp && (rawComp.portrait || rawComp.avatarUrl || rawComp.portraitUrl))
        ? String(rawComp.portrait || rawComp.avatarUrl || rawComp.portraitUrl)
        : '')
      : ((doc && (doc.portrait || doc.avatarUrl || doc.portraitUrl))
        ? String(doc.portrait || doc.avatarUrl || doc.portraitUrl)
        : '');
    const pFit = view.isCompanion ? 'cover' : ((doc && doc.portraitFit) ? String(doc.portraitFit) : 'cover');
    const pPos = view.isCompanion ? '50% 20%' : ((doc && doc.portraitPosition) ? String(doc.portraitPosition) : '50% 20%');
    const pScale = view.isCompanion ? 1 : Math.max(1, Math.min(3, Number(doc && doc.portraitScale) || 1));
    const pRace = view.isCompanion
      ? ((rawComp && (rawComp.type || rawComp.race)) ? String(rawComp.type || rawComp.race).trim() : 'Companion')
      : ((doc && doc.race) ? String(doc.race).trim() : 'Race Unset');
    const pClasses = view.isCompanion
      ? ((rawComp && rawComp.role) ? String(rawComp.role).trim() : '')
      : ((derived && derived.meta && derived.meta.classes) || (doc && doc.classes) || ('Level ' + levelNum));
    const portraitMediaHtml = pAvatar
      ? `<img class="calm-spine-portrait-img" src="${_escAttr(pAvatar)}" alt="${_escAttr(pName)}" style="object-fit:${_escAttr(pFit)};object-position:${_escAttr(pPos)};transform:scale(${pScale});transform-origin:${_escAttr(pPos)};" />`
      : `<span class="calm-portrait-empty"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg><span>Add Portrait</span></span>`;

    if (!document.getElementById('calm-spine-portrait-slot')) {
      spine.innerHTML = `
        <div id="calm-spine-portrait-slot"></div>
        <div id="calm-spine-hp-slot"></div>
        <div id="calm-spine-abilities-slot"></div>
        <div id="calm-spine-defense-slot"></div>
        <div id="calm-spine-effects-slot"></div>
      `;
    }

    const portraitSlotHtml = `
      <section class="calm-spine-card calm-spine-portrait-card">
        <button type="button" class="calm-spine-portrait-frame" data-action="hud:open-profile-edit" data-profile-tab="portrait" title="Click to edit Portrait">
          ${portraitMediaHtml}
          <span class="calm-spine-portrait-edit">✎</span>
        </button>
        <div class="calm-spine-ident">
          <div class="calm-spine-ident-top">
            <span class="calm-spine-ident-name" title="${_escAttr(pName)}">${_escHtml(pName)}</span>
            <span class="calm-spine-lvl-pill calm-num">${_escHtml(pBadge)}</span>
          </div>
          <div class="calm-spine-ident-race" title="${_escAttr(pRace)}">${_escHtml(pRace)}</div>
          ${pClasses ? `<div class="calm-spine-ident-classes" title="${_escAttr(pClasses)}">${_escHtml(pClasses)}</div>` : ''}
        </div>
      </section>
    `;

    const hpSlotHtml = `
      <section class="calm-spine-card">
        ${entityHtml}
        <div class="calm-hp-head">
          <button type="button" class="calm-hp-val calm-hp-val-btn calm-num calm-hp-tone-${hpState.tone}" data-action="calm:info" data-kind="hp" title="Click for Hit Points breakdown">${_escHtml(hp.current)} / ${_escHtml(hp.max)}</button>
          <div class="calm-hp-chips calm-num">
            ${hp.temp > 0 ? `<span class="calm-chip-temp">+${_escHtml(hp.temp)} Temp</span>` : ''}
            ${hp.nonlethal > 0 ? `<span class="calm-chip-nl">${_escHtml(hp.nonlethal)} NL</span>` : ''}
            <span class="calm-hp-status calm-hp-tone-${hpState.tone}">${_escHtml(hpState.label)}</span>
          </div>
        </div>
        <div class="calm-hp-track" aria-label="Hit Points Bar">
          <div class="calm-hp-fill-real calm-hp-tone-${hpState.tone}" style="width:${realPct}%;"></div>
          <div class="calm-hp-fill-temp" style="width:${tempPct}%;"></div>
          ${nlPct > 0 ? `<div class="calm-hp-fill-nl" style="width:${nlPct}%;"></div>` : ''}
        </div>
        <div class="calm-hp-btns${view.isCompanion ? ' is-companion' : ''}">
          <button type="button" class="calm-btn-l calm-btn-dmg" data-action="calm:hp-open" data-mode="damage">− Damage</button>
          <button type="button" class="calm-btn-l calm-btn-heal" data-action="calm:hp-open" data-mode="heal">+ Heal</button>
          ${view.isCompanion ? '' : '<button type="button" class="calm-btn-l calm-btn-temp" data-action="calm:hp-open" data-mode="temp">+ Temp</button>'}
          <button type="button" class="calm-btn-l calm-hp-periodic-icon${periodicCount > 0 ? ' has-active' : ''}" data-action="hud:open-periodic-hp" aria-label="Periodic HP Effects" title="Manage Periodic HP (Bleed, Fast Healing, Regen)${periodicCount > 0 ? ` (${periodicCount} active)` : ''}">⏱${periodicCount > 0 ? `<span class="calm-periodic-dot" aria-hidden="true"></span>` : ''}</button>
        </div>
        ${stabilizeBtnHtml}
        <div class="calm-hp-popover" id="calm-hp-popover" ${_hpPopoverOpen ? '' : 'hidden'}>
          <div class="calm-hp-pop-row">
            <input type="text" inputmode="numeric" id="calm-hp-input" class="calm-hp-input calm-num" data-keydown-action="calm:hp-keydown" placeholder="${_hpMode === 'damage' ? 'Damage' : ((!view.isCompanion && _hpMode === 'temp') ? 'Temp HP' : 'Heal')}" />
            <button type="button" class="calm-btn-s calm-btn-primary" data-action="calm:hp-apply">OK</button>
            ${(!view.isCompanion && _hpMode === 'temp' && hp.temp > 0) ? `<button type="button" class="calm-btn-s" data-action="calm:hp-clear-temp" title="Clear current Temp HP">Clear</button>` : ''}
            <button type="button" class="calm-btn-s" data-action="calm:hp-close">Esc</button>
          </div>
        </div>
      </section>
    `;

    const abilitiesSlotHtml = `
      <section class="calm-spine-card">
        <div class="calm-grid-head">
          <span class="calm-sec-label">Abilities</span>
        </div>
        <div class="calm-3x2-grid">${abilitiesHtml}</div>
      </section>
    `;

    const defenseSlotHtml = `
      <section class="calm-spine-card">
        <div class="calm-grid-head">
          <span class="calm-sec-label">Defense &amp; Saves</span>
          <button type="button" class="calm-speed-pill calm-num" data-action="calm:info" data-kind="defense" data-key="speed" title="Click for Speed breakdown">Speed ${_escHtml(speedVal)} ft</button>
        </div>
        <div class="calm-3x2-grid">${defenseHtml}</div>
        ${specialDefHtml}
      </section>
    `;

    const effectsSlotHtml = `
      <button type="button" class="calm-effects-bar" id="calm-effects-btn" data-action="calm:effects-flyout" title="View all active Buffs &amp; Conditions or Pin to Right">
        <span>${_escHtml(effectsSummary)}</span>
        <span class="calm-sec-label">${_rightPinned ? 'Pinned' : '▾'}</span>
      </button>
    `;

    _patchCachedEl(document.getElementById('calm-spine-portrait-slot'), 'portrait', portraitSlotHtml);
    _patchCachedEl(document.getElementById('calm-spine-hp-slot'), 'hp', hpSlotHtml);
    _patchCachedEl(document.getElementById('calm-spine-abilities-slot'), 'abilities', abilitiesSlotHtml);
    _patchCachedEl(document.getElementById('calm-spine-defense-slot'), 'defense', defenseSlotHtml);
    _patchCachedEl(document.getElementById('calm-spine-effects-slot'), 'effects', effectsSlotHtml);

    const MV_AB_ORDER = [
      { k: 'str', l: 'STR' }, { k: 'int', l: 'INT' },
      { k: 'dex', l: 'DEX' }, { k: 'wis', l: 'WIS' },
      { k: 'con', l: 'CON' }, { k: 'cha', l: 'CHA' }
    ];
    const abEntries = MV_AB_ORDER.map(ab => {
      if (view.isCompanion) {
        const rawComp = view.rawCompanion || {};
        const eff = Number((rawComp.abilities && rawComp.abilities[ab.k]) ?? 10);
        return { k: ab.k, l: ab.l, eff, base: eff, mod: _fmtSigned(Math.floor((eff - 10) / 2)), delta: 0, isNonAbility: false };
      }
      const dAb = abDerived[ab.k];
      const eff = Number((dAb && dAb.total) ?? (abDoc[ab.k]) ?? 10);
      const base = Number((dAb && dAb.base) ?? (abBaseDoc[ab.k]) ?? eff);
      const isNonAbility = Boolean((dAb && dAb.isNonAbility) || (doc && doc.nonabilities && doc.nonabilities.includes(ab.k)));
      const mod = isNonAbility ? '—' : _fmtSigned(Math.floor((eff - 10) / 2));
      const delta = isNonAbility ? 0 : (eff - base);
      return { k: ab.k, l: ab.l, eff, base, mod, delta, isNonAbility };
    });

    renderMobileVitals({
      view, doc, derived, pName, pBadge, pAvatar, hp, hpState,
      realPct, tempPct, nlPct, periodicCount, entityHtml,
      acTotal, acTouch, acFlat, speedVal, sitMap, buffs, conditions, abEntries, specialDefItems
    });
    renderRightRail();
  }

  function renderMobileVitals(ctxArg) {
    const strip = typeof document !== 'undefined' ? document.getElementById('calm-mobile-vitals') : null;
    if (!strip) return;
    const ctx = (ctxArg && typeof ctxArg === 'object' && ctxArg.hp) ? ctxArg : null;
    const view = (ctx && ctx.view) || _getEntityView();
    const doc = (ctx && ctx.doc) || _getDoc();
    const derived = (ctx && ctx.derived) || _getDerived();
    const hp = (ctx && ctx.hp) || (view && view.hp) || { current: 10, max: 10, temp: 0, nonlethal: 0 };
    const hpState = (ctx && ctx.hpState) || _resolveHpState(hp);
    const activeRsMv = (root.RuleEngine && typeof root.RuleEngine.getActiveRuleset === 'function')
      ? root.RuleEngine.getActiveRuleset(doc, { allowNull: true })
      : null;
    const isDyingMvHero = !view?.isCompanion && hpState.label === 'Dying';
    const stabInfoMv = (isDyingMvHero && activeRsMv && typeof activeRsMv.resolveStabilizeCheck === 'function')
      ? activeRsMv.resolveStabilizeCheck({
          currentHp: hp.current,
          conScore: Number((derived?.abilities?.con?.total ?? derived?.abilities?.con ?? doc?.abilities?.con) ?? 10)
        })
      : null;
    const mvStabilizeBtnHtml = stabInfoMv
      ? `<button type="button" class="calm-btn-l calm-btn-dmg" style="width:100%;margin-top:6px;" data-action="calm:roll-stabilize" title="${_escAttr(stabInfoMv.successText || '')}">🩺 ${_escHtml(stabInfoMv.label)}</button>`
      : '';
    const pName = (ctx && ctx.pName) || (view && view.name) || (doc && doc.name) || 'Hero';
    const levelNum = (derived && derived.meta && derived.meta.level) || (doc && doc.level) || 1;
    const pBadge = (ctx && ctx.pBadge) || (view && view.isCompanion ? 'Comp.' : `Lv ${levelNum}`);
    const pAvatar = (ctx && ctx.pAvatar !== undefined)
      ? ctx.pAvatar
      : ((doc && (doc.portrait || doc.avatarUrl || doc.portraitUrl)) ? String(doc.portrait || doc.avatarUrl || doc.portraitUrl) : '');
    const acTotal = (ctx && ctx.acTotal !== undefined) ? ctx.acTotal : (Number(view?.ac?.total) || 10);
    const acTouch = (ctx && ctx.acTouch !== undefined) ? ctx.acTouch : (Number(view?.ac?.touch) || 10);
    const acFlat = (ctx && ctx.acFlat !== undefined) ? ctx.acFlat : (Number(view?.ac?.flatFooted ?? view?.ac?.flat) || 10);
    const speedVal = (ctx && ctx.speedVal !== undefined) ? ctx.speedVal : (Number((view?.speed && view.speed.land) ?? view?.speed ?? 30) || 30);
    const initTotal = (typeof derived?.combat?.initiative === 'number' && Number.isFinite(derived.combat.initiative))
      ? derived.combat.initiative
      : (Number(derived?.initiative?.total ?? derived?.initiative ?? doc?.initiative ?? 0) || 0);
    const saves = view?.saves || { fort: 0, ref: 0, will: 0 };
    const sitMap = (ctx && ctx.sitMap) || (view?.isCompanion ? { ac: [], fort: [], ref: [], will: [] } : _getSituationalMap());
    const effData = (ctx && ctx.buffs) ? { buffs: ctx.buffs, conditions: ctx.conditions || [] } : _getActiveEffectsData();
    const buffs = effData.buffs || [];
    const conditions = effData.conditions || [];
    const specialDefItems = (ctx && Array.isArray(ctx.specialDefItems)) ? ctx.specialDefItems : _collectSpecialDefenseItems(view, derived);
    _lastSpecialDefenseMap = new Map(specialDefItems.map(it => [it.id, it]));
    const mvSpecialDefHtml = specialDefItems.length > 0
      ? `
        <section class="calm-mv-card">
          <div class="calm-mv-card-head">
            <span>🛡️ Defenses &amp; Senses</span>
            <span class="calm-mv-hint">Tap for sources</span>
          </div>
          ${_renderSpecialDefensesHtml(specialDefItems, true)}
        </section>
      `
      : '';
    const totalPool = Math.max(1, hp.max + hp.temp);
    const realPct = (ctx && ctx.realPct !== undefined) ? ctx.realPct : Math.max(0, Math.min(100, Math.round((Math.max(0, hp.current) / totalPool) * 100)));
    const tempPct = (ctx && ctx.tempPct !== undefined) ? ctx.tempPct : Math.max(0, Math.min(100 - realPct, Math.round((hp.temp / totalPool) * 100)));
    const nlPct = (ctx && ctx.nlPct !== undefined) ? ctx.nlPct : (hp.nonlethal > 0 ? Math.max(0, Math.min(100 - realPct - tempPct, Math.round((hp.nonlethal / totalPool) * 100))) : 0);
    const periodicCount = (ctx && ctx.periodicCount !== undefined) ? ctx.periodicCount : ((!view?.isCompanion && doc && Array.isArray(doc.periodicHpEffects)) ? doc.periodicHpEffects.length : 0);
    const entityHtml = (ctx && ctx.entityHtml !== undefined) ? ctx.entityHtml : '';
    const abDerived = (derived && derived.abilities) || {};
    const abDoc = (doc && doc.abilities) || {};
    const abBaseDoc = (doc && doc.baseAbilities) || abDoc;
    const abEntries = (ctx && Array.isArray(ctx.abEntries)) ? ctx.abEntries : [
      { k: 'str', l: 'STR' }, { k: 'int', l: 'INT' },
      { k: 'dex', l: 'DEX' }, { k: 'wis', l: 'WIS' },
      { k: 'con', l: 'CON' }, { k: 'cha', l: 'CHA' }
    ].map(ab => {
      const dAb = abDerived[ab.k];
      const eff = Number((dAb && dAb.total) ?? (abDoc[ab.k]) ?? 10);
      const base = Number((dAb && dAb.base) ?? (abBaseDoc[ab.k]) ?? eff);
      const isNonAbility = Boolean((dAb && dAb.isNonAbility) || (doc && doc.nonabilities && doc.nonabilities.includes(ab.k)));
      return { k: ab.k, l: ab.l, eff, base, mod: isNonAbility ? '—' : _fmtSigned(Math.floor((eff - 10) / 2)), delta: isNonAbility ? 0 : (eff - base), isNonAbility };
    });

    const avatarThumb = pAvatar
      ? `<img class="calm-mv-avatar" src="${_escAttr(pAvatar)}" alt="${_escAttr(pName)}" />`
      : `<span class="calm-mv-avatar is-empty">${_escHtml(String(pName).charAt(0).toUpperCase() || 'H')}</span>`;

    const saveTilesHtml = [
      { key: 'fort', label: 'FORT', saveKey: 'Fortitude', val: _fmtSigned(saves.fort), cls: 'calm-val-fort', spark: sitMap.fort.length },
      { key: 'ref', label: 'REF', saveKey: 'Reflex', val: _fmtSigned(saves.ref), cls: 'calm-val-ref', spark: sitMap.ref.length },
      { key: 'will', label: 'WILL', saveKey: 'Will', val: _fmtSigned(saves.will), cls: 'calm-val-will', spark: sitMap.will.length }
    ].map(sv => `
      <div class="calm-mv-save-tile calm-rollable calm-num" data-action="calm:roll-save" data-save-key="${_escAttr(sv.saveKey)}" data-lp-action="calm:info" data-lp-kind="defense" data-lp-key="${_escAttr(sv.key)}" title="Tap to roll ${_escAttr(sv.saveKey)} save · Hold for breakdown">
        ${sv.spark > 0 ? `<button type="button" class="calm-spark calm-mv-tile-spark" data-action="calm:spark" data-key="${_escAttr(sv.key)}" title="Situational bonus reminder">✦</button>` : ''}
        <span class="calm-mv-save-val ${sv.cls}">${_escHtml(sv.val)}</span>
        <span class="calm-mv-save-lbl">${_escHtml(sv.label)}</span>
      </div>
    `).join('');

    const abTilesHtml = abEntries.map(ab => {
      const toneCls = ab.delta > 0 ? ' buffed' : (ab.delta < 0 ? ' debuffed' : '');
      const deltaTag = ab.delta > 0
        ? `<span class="calm-delta-up">↑${ab.delta}</span>`
        : (ab.delta < 0 ? `<span class="calm-delta-dn">↓${Math.abs(ab.delta)}</span>` : '');
      return `
        <button type="button" class="calm-mv-ab-tile calm-num${toneCls}" data-action="calm:info" data-kind="ability" data-key="${_escAttr(ab.k)}" title="${_escAttr(ab.l)} breakdown">
          <div class="calm-mv-ab-top">
            <span class="calm-mv-ab-lbl">${_escHtml(ab.l)}</span>
            ${deltaTag}
          </div>
          <div class="calm-mv-ab-main">
            <strong class="calm-mv-ab-score">${ab.isNonAbility ? '—' : _escHtml(ab.eff)}</strong>
            <span class="calm-mv-ab-mod">${_escHtml(ab.mod)}</span>
            ${ab.delta !== 0 ? `<span class="calm-mv-ab-base">Base ${_escHtml(ab.base)}</span>` : ''}
          </div>
        </button>
      `;
    }).join('');

    const html = `
      <div class="calm-mv-summary">
        <div class="calm-mv-row1">
          <button type="button" class="calm-mv-ident" data-action="calm:spine-toggle" aria-expanded="${_spineDrawerOpen ? 'true' : 'false'}" title="Expand or collapse Character Vitals drawer">
            ${avatarThumb}
            <span class="calm-mv-name">${_escHtml(pName)}</span>
            <span class="calm-spine-lvl-pill calm-num">${_escHtml(pBadge)}</span>
          </button>
          <div class="calm-mv-row1-right">
            <button type="button" class="calm-mv-chip is-hp calm-num calm-hp-tone-${_escAttr(hpState.tone)}" data-action="calm:spine-toggle" aria-expanded="${_spineDrawerOpen ? 'true' : 'false'}" title="HP ${hp.current}/${hp.max}">
              <span>💚 ${_escHtml(hp.current)}/${_escHtml(hp.max)}${hp.temp > 0 ? ` +${_escHtml(hp.temp)}` : ''}</span>
            </button>
            <button type="button" class="calm-mv-toggle-btn" data-action="calm:spine-toggle" aria-expanded="${_spineDrawerOpen ? 'true' : 'false'}" aria-label="${_spineDrawerOpen ? 'Collapse Vitals Drawer' : 'Expand Vitals Drawer'}">${_spineDrawerOpen ? '▴' : '▾'}</button>
          </div>
        </div>
        <div class="calm-mv-chips calm-num">
          <button type="button" class="calm-mv-chip" data-action="calm:info" data-kind="defense" data-key="ac" title="Armor Class Breakdown">
            <span>🛡️ <span class="calm-val-ac">${_escHtml(acTotal)}</span> <span class="calm-mv-ac-sub">(<span class="calm-val-touch">${_escHtml(acTouch)}</span>/<span class="calm-val-ff">${_escHtml(acFlat)}</span>)</span></span>
          </button>
          <button type="button" class="calm-mv-chip calm-rollable" data-action="calm:roll-save" data-save-key="Fortitude" data-lp-action="calm:info" data-lp-kind="defense" data-lp-key="fort" title="Tap to roll Fortitude · Hold for breakdown">F <span class="calm-val-fort">${_escHtml(_fmtSigned(saves.fort))}</span></button>
          <button type="button" class="calm-mv-chip calm-rollable" data-action="calm:roll-save" data-save-key="Reflex" data-lp-action="calm:info" data-lp-kind="defense" data-lp-key="ref" title="Tap to roll Reflex · Hold for breakdown">R <span class="calm-val-ref">${_escHtml(_fmtSigned(saves.ref))}</span></button>
          <button type="button" class="calm-mv-chip calm-rollable" data-action="calm:roll-save" data-save-key="Will" data-lp-action="calm:info" data-lp-kind="defense" data-lp-key="will" title="Tap to roll Will · Hold for breakdown">W <span class="calm-val-will">${_escHtml(_fmtSigned(saves.will))}</span></button>
          <button type="button" class="calm-mv-chip calm-rollable" data-action="hud:roll-initiative" data-lp-action="calm:init-breakdown" title="Tap to roll Initiative · Hold for breakdown">⚡ <span class="calm-val-init">${_escHtml(_fmtSigned(initTotal))}</span></button>
        </div>
      </div>
      <div class="calm-mv-drawer"${_spineDrawerOpen ? '' : ' hidden'}>
        ${entityHtml}
        <div class="calm-mv-grid-2">
          <section class="calm-mv-card">
            <div class="calm-mv-card-head">
              <span>🩸 HP</span>
              <div class="calm-mv-head-actions">
                <span class="calm-hp-status calm-hp-tone-${_escAttr(hpState.tone)}">${_escHtml(hpState.label)}</span>
                <button type="button" class="calm-mv-head-link calm-mv-periodic-ico${periodicCount > 0 ? ' has-active' : ''}" data-action="hud:open-periodic-hp" aria-label="Periodic HP Effects" title="Manage Periodic HP (Bleed, Fast Healing, Regen)${periodicCount > 0 ? ` (${periodicCount} active)` : ''}">⏱${periodicCount > 0 ? `<span class="calm-periodic-dot" aria-hidden="true"></span>` : ''}</button>
              </div>
            </div>
            <button type="button" class="calm-mv-hp-big calm-hp-val-btn calm-num calm-hp-tone-${_escAttr(hpState.tone)}" data-action="calm:info" data-kind="hp" title="Tap for Hit Points breakdown">${_escHtml(hp.current)} <span>/ ${_escHtml(hp.max)}</span></button>
            ${(hp.temp > 0 || hp.nonlethal > 0) ? `
              <div class="calm-hp-chips calm-num" style="justify-content:flex-start;">
                ${hp.temp > 0 ? `<span class="calm-chip-temp">+${_escHtml(hp.temp)} Temp</span>` : ''}
                ${hp.nonlethal > 0 ? `<span class="calm-chip-nl">${_escHtml(hp.nonlethal)} NL</span>` : ''}
              </div>
            ` : ''}
            <div class="calm-hp-track" aria-label="Hit Points Bar">
              <div class="calm-hp-fill-real calm-hp-tone-${_escAttr(hpState.tone)}" style="width:${realPct}%;"></div>
              <div class="calm-hp-fill-temp" style="width:${tempPct}%;"></div>
              ${nlPct > 0 ? `<div class="calm-hp-fill-nl" style="width:${nlPct}%;"></div>` : ''}
            </div>
            <div class="calm-mv-hp-controls${view.isCompanion ? ' is-companion' : ''}">
              <button type="button" class="calm-mv-hp-btn is-dmg${_hpPopoverOpen && _hpMode === 'damage' ? ' is-open' : ''}" data-action="calm:hp-open" data-mode="damage" title="Apply Damage" aria-label="Apply Damage">−</button>
              <button type="button" class="calm-mv-hp-btn is-heal${_hpPopoverOpen && _hpMode === 'heal' ? ' is-open' : ''}" data-action="calm:hp-open" data-mode="heal" title="Apply Healing" aria-label="Apply Healing">+</button>
              ${view.isCompanion ? '' : `<button type="button" class="calm-mv-hp-btn is-temp${_hpPopoverOpen && _hpMode === 'temp' ? ' is-open' : ''}" data-action="calm:hp-open" data-mode="temp" title="Set Temporary HP" aria-label="Set Temporary HP">Temp</button>`}
            </div>
            ${mvStabilizeBtnHtml}
          </section>

          <section class="calm-mv-card">
            <div class="calm-mv-card-head">
              <span>🛡️ Armor Class</span>
              <button type="button" class="calm-mv-head-link" data-action="calm:info" data-kind="defense" data-key="ac" title="Armor Class Breakdown">ⓘ</button>
            </div>
            <div class="calm-mv-ac-grid calm-num">
              <button type="button" class="calm-mv-ac-box" data-action="calm:info" data-kind="defense" data-key="ac">
                <strong class="calm-mv-ac-num calm-val-ac">${_escHtml(acTotal)}</strong>
                <span class="calm-mv-ac-lbl">TOTAL</span>
              </button>
              <button type="button" class="calm-mv-ac-box" data-action="calm:info" data-kind="defense" data-key="touch">
                <strong class="calm-mv-ac-num calm-val-touch">${_escHtml(acTouch)}</strong>
                <span class="calm-mv-ac-lbl">TOUCH</span>
              </button>
              <button type="button" class="calm-mv-ac-box" data-action="calm:info" data-kind="defense" data-key="ff">
                <strong class="calm-mv-ac-num calm-val-ff">${_escHtml(acFlat)}</strong>
                <span class="calm-mv-ac-lbl">FLAT-F</span>
              </button>
            </div>
            ${sitMap.ac.length > 0
              ? `<div class="calm-mv-ac-foot"><button type="button" class="calm-mv-sit-btn" data-action="calm:spark" data-key="ac">✦ ${_escHtml(sitMap.ac.length)} Situational AC</button><button type="button" class="calm-speed-pill calm-num" data-action="calm:info" data-kind="defense" data-key="speed" title="Speed breakdown">${_escHtml(speedVal)} ft</button></div>`
              : `<button type="button" class="calm-mv-ac-note calm-speed-pill calm-num" data-action="calm:info" data-kind="defense" data-key="speed" title="Click for Speed breakdown">Speed ${_escHtml(speedVal)} ft · No situational AC</button>`}
          </section>
        </div>

        <div class="calm-mv-hp-popover${_hpMode === 'heal' ? ' is-heal' : (_hpMode === 'temp' ? ' is-temp' : ' is-dmg')}" id="calm-mv-hp-popover"${_hpPopoverOpen ? '' : ' hidden'}>
          <div class="calm-mv-hp-pop-head">
            <span class="calm-mv-hp-pop-lbl">${_hpMode === 'heal' ? '💚 Heal HP' : (_hpMode === 'temp' ? '🛡️ Temporary HP' : '🩸 Take Damage')}</span>
            ${(_hpMode === 'temp' && hp.temp > 0) ? `<button type="button" class="calm-btn-s" style="margin-left:auto;margin-right:6px" data-action="calm:hp-clear-temp">Clear</button>` : ''}
            <button type="button" class="calm-mv-hp-pop-close" data-action="calm:hp-close" aria-label="Close">✕</button>
          </div>
          <div class="calm-mv-hp-pop-row">
            <input type="text" id="calm-mv-hp-input" class="calm-mv-hp-input calm-num" inputmode="numeric" data-keydown-action="calm:hp-keydown" placeholder="${_hpMode === 'heal' ? 'Heal amount…' : (_hpMode === 'temp' ? 'Temp HP amount…' : 'Damage amount…')}" />
            <button type="button" class="calm-mv-hp-apply-btn ${_hpMode === 'heal' ? 'is-heal' : (_hpMode === 'temp' ? 'is-temp' : 'is-dmg')}" data-action="calm:hp-apply">Apply</button>
          </div>
          <div class="calm-mv-hp-presets calm-num">
            ${[1, 5, 10, 20].map(n => `<button type="button" class="calm-mv-hp-preset" data-action="calm:mv-hp-preset" data-amount="${n}">${_hpMode === 'damage' ? '−' : '+'}${n}</button>`).join('')}
          </div>
        </div>

        <section class="calm-mv-card">
          <div class="calm-mv-card-head">
            <span>⚡ Saving Throws</span>
            <span class="calm-mv-hint">Tap to roll</span>
          </div>
          <div class="calm-mv-saves-grid">${saveTilesHtml}</div>
        </section>
        ${mvSpecialDefHtml}

        <section class="calm-mv-card">
          <div class="calm-mv-card-head">
            <span>📊 Ability Scores</span>
            <span class="calm-mv-hint">Physical · Mental</span>
          </div>
          <div class="calm-mv-ab-grid">${abTilesHtml}</div>
        </section>

        <button type="button" class="calm-effects-bar calm-mv-effects-bar" data-action="calm:effects-flyout" title="View active Buffs &amp; Conditions">
          <span>✨ ${_escHtml(buffs.length)} Buff${buffs.length === 1 ? '' : 's'} · ⚠ ${_escHtml(conditions.length)} Condition${conditions.length === 1 ? '' : 's'}</span>
          <span class="calm-sec-label">▾</span>
        </button>
      </div>
    `;
    _patchCachedEl(strip, 'mobile-vitals', html);
  }

  let _expandedResultId = '';
  const _expandedResultStrikes = new Set();

  function _formatBreakdownPartVal(part) {
    if (part && Array.isArray(part.rolls) && part.rolls.length > 0) {
      return `${part.label} [${part.rolls.join('+')}] = ${part.value}${part.dmgType ? ' ' + part.dmgType : ''}`;
    }
    const v = Number(part && part.value) || 0;
    return `${part.label} ${v >= 0 ? '+' : ''}${v}`;
  }

  function _renderResultCardHtml() {
    const resApi = root.Sheet && root.Sheet.results ? root.Sheet.results : null;
    const last = resApi && typeof resApi.getLast === 'function' ? resApi.getLast() : null;
    const hist = resApi && typeof resApi.getHistory === 'function' ? resApi.getHistory().slice(1, 4) : [];
    const kindIcons = { attack: '⚔️', aoo: '⚡', save: '⚡', spell: '🔮', special: '🔥', sr: '✨', skill: '🎯', heal: '💚', buff: '✨', item: '🧪' };
    if (!last) {
      _expandedResultId = '';
      _expandedResultStrikes.clear();
      return `
        <div class="calm-right-card calm-result-card">
          <div class="calm-right-head">
            <span class="calm-sec-label">Latest Resolution</span>
          </div>
          <div class="calm-buff-meta">Roll an attack, spell, save, or check to see live resolution here.</div>
        </div>
      `;
    }
    if (last.id && last.id !== _expandedResultId) {
      _expandedResultId = last.id;
      _expandedResultStrikes.clear();
    }
    const icon = kindIcons[last.kind] || '⚔️';
    const strikesHtml = Array.isArray(last.strikes) && last.strikes.length > 0
      ? `<div class="calm-result-strikes">${last.strikes.map((s, sIdx) => {
          const dmgList = s.dmgBreakdownParts;
          const hasDetail = (Array.isArray(s.attackParts) && s.attackParts.length > 0) || (Array.isArray(dmgList) && dmgList.length > 0);
          const isExp = hasDetail && _expandedResultStrikes.has(sIdx);
          const detailHtml = isExp
            ? `<div class="calm-result-detail-box">
                 ${Array.isArray(s.attackParts) && s.attackParts.length > 0
                   ? `<div class="calm-result-detail-line"><span class="calm-result-detail-k">Atk:</span> <span class="calm-result-detail-v calm-num">${_escHtml(s.attackParts.map(_formatBreakdownPartVal).join(' · '))} = ${_escHtml(_fmtSigned(s.totalAtk))}</span></div>`
                   : ''}
                 ${Array.isArray(dmgList) && dmgList.length > 0
                   ? `<div class="calm-result-detail-line"><span class="calm-result-detail-k">Dmg:</span> <span class="calm-result-detail-v calm-num">${_escHtml(dmgList.map(_formatBreakdownPartVal).join(' · '))} = ${_escHtml(s.damage)}</span></div>`
                   : ''}
               </div>`
            : '';
          return `
            <div class="calm-result-strike-row${s.isCrit ? ' crit' : ''}${isExp ? ' is-expanded' : ''}"${hasDetail ? ` role="button" tabindex="0" data-action="calm:toggle-result-strike" data-strike-idx="${sIdx}" aria-expanded="${isExp ? 'true' : 'false'}" title="Click to toggle attack &amp; damage math breakdown"` : ''}>
              <div class="calm-result-strike-top">
                <span class="calm-result-strike-lbl">${hasDetail ? `<span class="calm-result-chevron">${isExp ? '▾' : '▸'}</span> ` : ''}${_escHtml(s.label)}</span>
                <span class="calm-num calm-result-strike-nums">Atk ${_escHtml(_fmtSigned(s.totalAtk))} <span class="calm-sec-label">(d20:${_escHtml(s.d20)})</span> · <strong>${_escHtml(s.damage)}</strong></span>
              </div>
              ${!isExp && Array.isArray(s.extraDetails) && s.extraDetails.length > 0 ? `<div class="calm-result-strike-extra">${_escHtml(s.extraDetails.join(', '))}</div>` : ''}
              ${detailHtml}
            </div>
          `;
        }).join('')}</div>`
      : '';
    const metaRowsHtml = Array.isArray(last.metaRows) && last.metaRows.length > 0
      ? `<div class="calm-result-meta-grid">${last.metaRows.map(r => `
          <span class="calm-result-meta-lbl">${_escHtml(r.label)}</span>
          <span class="calm-result-meta-val calm-num">${_escHtml(r.value)}</span>
        `).join('')}</div>`
      : '';
    const recentHtml = hist.length > 0
      ? `<div class="calm-result-recent">
          <div class="calm-sec-label">Recent</div>
          ${hist.map(h => `<div class="calm-result-recent-row"><span>${_escHtml(kindIcons[h.kind] || '•')} ${_escHtml(h.title)}</span><strong class="calm-num">${_escHtml(h.total || h.summary)}</strong></div>`).join('')}
        </div>`
      : '';

    const sitOpts = Array.isArray(last.situationalOptions) ? last.situationalOptions : [];
    const activeSitSet = new Set(Array.isArray(last.activeSitKeys) ? last.activeSitKeys : []);
    const sitPillsHtml = sitOpts.length > 0
      ? `<div class="calm-result-sit-bar">${sitOpts.map(opt => {
          const isOn = activeSitSet.has(opt.key);
          const signTxt = (Number(opt.net) >= 0 ? '+' : '') + opt.net;
          return `<button type="button" class="calm-sit-pill${isOn ? ' active' : ''}" data-action="calm:toggle-result-sit" data-sit-key="${_escAttr(opt.key)}" title="Toggle situational bonus">✦ ${_escHtml(signTxt)} ${_escHtml(opt.displayCond)}</button>`;
        }).join('')}</div>`
      : '';

    return `
      <div class="calm-right-card calm-result-card${last.isCrit ? ' is-crit' : ''}">
        <div class="calm-right-head">
          <span class="calm-sec-label">${icon} ${_escHtml(String(last.kind || 'roll').toUpperCase())}</span>
          <div style="display:flex;align-items:center;gap:4px;">
            ${last.isCrit ? '<span class="calm-crit-pill">CRIT</span>' : ''}
            <button type="button" class="calm-btn-s" style="height:22px;padding:0 7px;" data-action="calm:clear-result" title="Dismiss result">Clear</button>
          </div>
        </div>
        <div class="calm-result-title-row">
          <span class="calm-result-title">${_escHtml(last.title)}</span>
          ${last.total ? `<span class="calm-result-total calm-num">${_escHtml(last.total)}</span>` : ''}
        </div>
        ${metaRowsHtml}
        ${strikesHtml}
        ${!metaRowsHtml && !strikesHtml && last.breakdown ? `<div class="calm-result-breakdown">${_escHtml(last.breakdown)}</div>` : ''}
        ${sitPillsHtml}
        ${recentHtml}
      </div>
    `;
  }

  function renderRightRail() {
    const rail = typeof document !== 'undefined' ? document.getElementById('calm-right-rail') : null;
    if (!rail) return;
    if (!_rightPinned) {
      if (_slotHtmlCache.rightRail !== '') {
        _slotHtmlCache.rightRail = '';
        rail.innerHTML = '';
      }
      return;
    }
    const d20TabSvg = '<svg class="calm-tb-dice-ico" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><polygon points="50,4 90,27 90,73 50,96 10,73 10,27" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="6" stroke-linejoin="round"/><text x="50" y="58" text-anchor="middle" fill="currentColor" font-size="24" font-weight="900" font-family="system-ui, sans-serif">20</text></svg>';
    const dockHeadHtml = `
      <div class="calm-dock-head">
        <div class="calm-dock-tabs" role="tablist" aria-label="Right Dock Mode">
          <button type="button" role="tab" aria-selected="${_rightTab === 'live' ? 'true' : 'false'}" class="calm-dock-tab${_rightTab === 'live' ? ' active' : ''}" data-action="calm:right-tab" data-tab="live">📜 Logs</button>
          <button type="button" role="tab" aria-selected="${_rightTab === 'dice' ? 'true' : 'false'}" class="calm-dock-tab${_rightTab === 'dice' ? ' active' : ''}" data-action="calm:right-tab" data-tab="dice">${d20TabSvg} Dice</button>
        </div>
        <button type="button" class="calm-btn-s" style="height:24px; padding:0 8px;" data-action="calm:unpin-right" title="Close Right Dock">✕</button>
      </div>
    `;

    if (_rightTab === 'dice') {
      const railHtml = `
        <div class="calm-right-card calm-dock-shell-card">
          ${dockHeadHtml}
          <div class="calm-buff-meta calm-dice-dock-hint">3D Dice &amp; Roll History active below.</div>
        </div>
      `;
      _patchCachedEl(rail, 'rightRail', railHtml);
      return;
    }

    const { buffs, conditions } = _getActiveEffectsData();
    const condHtml = conditions.length > 0
      ? `<div class="calm-cond-list">${conditions.map(c => `<span class="calm-cond-chip">⚠ ${_escHtml(c)}</span>`).join('')}</div>`
      : '';
    const buffsHtml = buffs.length > 0
      ? `<div class="calm-buff-list">${buffs.map((b, bIdx) => {
          const bId = (b && b.id !== undefined && b.id !== null) ? String(b.id) : '';
          const bName = (b && (b.name || b.label)) || 'Buff';
          const bDur = (b && (b.durationText || b.duration || (b.roundsLeft !== undefined ? `${b.roundsLeft} r` : ''))) || '';
          const bSummary = (b && (b.summary || b.note)) || '';
          return `
            <div class="calm-buff-item">
              <div style="min-width:0;flex:1;">
                <div style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${_escHtml(bName)}</div>
                ${bSummary ? `<div class="calm-buff-meta">${_escHtml(bSummary)}</div>` : ''}
              </div>
              <div class="calm-buff-right">
                ${bDur ? `<span class="calm-sec-label calm-num">${_escHtml(bDur)}</span>` : ''}
                <button type="button" class="calm-buff-remove" data-action="calm:remove-buff" data-buff-id="${_escAttr(bId)}" data-buff-name="${_escAttr(bName)}" data-buff-idx="${_escAttr(bIdx)}" title="Cancel ${_escAttr(bName)}" aria-label="Cancel ${_escAttr(bName)}">×</button>
              </div>
            </div>
          `;
        }).join('')}</div>`
      : '<div class="calm-buff-meta">No active buffs.</div>';

    const railHtml = `
      <div class="calm-right-card calm-dock-shell-card">
        ${dockHeadHtml}
      </div>
      ${_renderResultCardHtml()}
      <div class="calm-right-card">
        <div class="calm-right-head">
          <span class="calm-sec-label">Active Buffs &amp; Conditions</span>
          <button type="button" class="calm-btn-s" style="height:24px; padding:0 8px;" data-action="combat:open-add-buff">+ Buff</button>
        </div>
        ${condHtml}
        ${buffsHtml}
      </div>
    `;
    _patchCachedEl(rail, 'rightRail', railHtml);
  }

  // ---------------------------------------------------------------------------
  // 4. Anchored Popover (ⓘ Breakdown, ✦ Situational, Effects Flyout, Themes)
  // ---------------------------------------------------------------------------
  const _spinePopover = (root.UI && root.UI.Calm && typeof root.UI.Calm.createPopover === 'function')
    ? root.UI.Calm.createPopover({ id: 'calm-popover', ariaLabel: 'Sheet details', closeAction: 'calm:pop-close' })
    : null;

  function _showPopover(anchorEl, title, bodyHtml, widthPx = 336, kind = 'info') {
    if (_spinePopover) {
      _spinePopover.show(anchorEl, title, bodyHtml, widthPx, kind);
      return;
    }
    const pop = document.getElementById('calm-popover');
    if (!pop) return;
    pop.innerHTML = `
      <div class="calm-pop-head">
        <span class="calm-pop-title">${_escHtml(title)}</span>
        <button type="button" class="calm-pop-close" data-action="calm:pop-close" title="Close">✕</button>
      </div>
      <div class="calm-pop-body">${bodyHtml}</div>
    `;
    pop.hidden = false;
  }

  function _closePopover() {
    if (_spinePopover) {
      _spinePopover.close();
      return;
    }
    const pop = document.getElementById('calm-popover');
    if (pop) pop.hidden = true;
  }

  function _openInfoPopover(anchorEl, kind, key) {
    const doc = _getDoc();
    const derived = _getDerived();
    const bdRows = [];
    const pushBdRow = (label, valStr, subLines = [], opts = {}) => {
      const subHtml = (Array.isArray(subLines) ? subLines : []).filter(Boolean)
        .map(line => `<span class="calm-bd-sub">${_escHtml(line)}</span>`).join('');
      bdRows.push(
        `<div class="calm-bd-row${opts.isTotal ? ' is-total' : ''}${opts.isDim ? ' is-dim' : ''}">` +
        `<div class="calm-bd-left"><span class="calm-bd-lbl">${_escHtml(label)}</span>${subHtml}</div>` +
        `<span class="calm-bd-val calm-num${opts.isNeg ? ' is-neg' : ''}">${_escHtml(valStr)}</span>` +
        `</div>`
      );
    };
    const renderBdList = () => `<div class="calm-bd-list">${bdRows.join('')}</div>`;

    if (kind === 'hp') {
      const hp = derived?.hp || doc?.hp || {};
      const bd = hp.breakdown || null;
      const totalHD = Number(bd?.totalHD ?? doc?.level) || 1;
      if (bd) {
        if (bd.hdOverride > 0) {
          pushBdRow(`Hit Dice (d${bd.hdOverride})`, `+${bd.baseMax}`, [`Template override: d${bd.hdOverride} × ${totalHD} HD`]);
        } else if (Array.isArray(bd.classGroups) && bd.classGroups.length > 0) {
          const grpSummary = bd.classGroups.map(g => `${g.className} ${g.levels} (${g.hp})`).join(' · ');
          pushBdRow('Class Hit Dice', `+${bd.progHpSum}`, [grpSummary]);
          if (bd.baseAdjustment !== 0) {
            pushBdRow('Base HP Adjustment', _fmtSigned(bd.baseAdjustment), ['Manual / Feat base adjustment'], { isNeg: bd.baseAdjustment < 0 });
          }
        } else {
          pushBdRow('Base Hit Dice', `+${bd.baseMax}`, [`${totalHD} HD`]);
        }
        if (bd.abilityLabel !== 'No CON Score' || bd.conBonusHp !== 0) {
          pushBdRow(bd.abilityLabel || 'Constitution', _fmtSigned(bd.conBonusHp), [`${_fmtSigned(bd.abilityMod)} × ${totalHD} HD`], { isNeg: bd.conBonusHp < 0 });
        }
        (Array.isArray(bd.bonuses) ? bd.bonuses : []).forEach(b => {
          pushBdRow(b.source || 'Bonus', _fmtSigned(b.val), b.note ? [b.note] : []);
        });
        (Array.isArray(bd.penalties) ? bd.penalties : []).forEach(p => {
          pushBdRow(p.source || 'Penalty', _fmtSigned(p.val), p.note ? [p.note] : [], { isNeg: true });
        });
        pushBdRow('Total Max HP', String(bd.max), [], { isTotal: true });
      } else {
        const baseM = Number(hp.baseMax ?? hp.max ?? 0);
        const conHp = Number(hp.conBonusHp) || 0;
        const featHp = Number(hp.bonusFeatHp) || 0;
        const penHp = (Number(hp.flawHpPenalty) || 0) + (Number(hp.debuffHpPenalty) || 0);
        pushBdRow('Base Hit Dice', `+${baseM}`);
        if (conHp !== 0) pushBdRow('Constitution', _fmtSigned(conHp), [`× ${totalHD} HD`], { isNeg: conHp < 0 });
        if (featHp !== 0) pushBdRow('Bonus HP', _fmtSigned(featHp));
        if (penHp > 0) pushBdRow('Penalties', `-${penHp}`, [], { isNeg: true });
        pushBdRow('Total Max HP', String(hp.max ?? baseM), [], { isTotal: true });
      }
      const noteParts = [];
      const curHp = Number(hp.current ?? hp.max ?? 0);
      const maxHp = Number(hp.max ?? 0);
      if (curHp !== maxHp) noteParts.push(`Current: ${curHp}/${maxHp}`);
      if (Number(hp.temp) > 0) noteParts.push(`Temp HP: +${Number(hp.temp)}`);
      if (Number(hp.nonlethal) > 0) noteParts.push(`Nonlethal: ${Number(hp.nonlethal)}`);
      if (noteParts.length > 0) {
        bdRows.push(`<div class="calm-bd-note">${_escHtml(noteParts.join(' · '))}</div>`);
      }
      _showPopover(anchorEl, 'Hit Points Breakdown', renderBdList(), 340, 'info');
      return;
    }

    if (kind === 'ability') {
      const dAb = derived && derived.abilities ? derived.abilities : null;
      const isNonability = Boolean(dAb && Object.prototype.hasOwnProperty.call(dAb, key) && dAb[key] === null);
      if (isNonability) {
        pushBdRow('Effective', '—', ['Nonability — no modifier'], { isTotal: true });
        _showPopover(anchorEl, `${key.toUpperCase()} Breakdown`, renderBdList(), 320, 'ability');
        return;
      }
      const val = Number((dAb && typeof dAb[key] === 'number' ? dAb[key] : null) ?? (doc && doc.abilities && doc.abilities[key]) ?? 10);
      const base = Number((doc && doc.baseAbilities && doc.baseAbilities[key]) ?? val);
      const rawSources = (dAb && dAb.sources && Array.isArray(dAb.sources[key]) ? dAb.sources[key] : null)
        || (doc && doc.abilitySources && Array.isArray(doc.abilitySources[key]) ? doc.abilitySources[key] : []);
      const taggedSources = (root.RuleEngine && typeof root.RuleEngine.tagAppliedBonuses === 'function')
        ? root.RuleEngine.tagAppliedBonuses(rawSources.map(s => Object.assign({}, s, { val: Number(s?.val ?? s?.value ?? 0) })), doc)
        : rawSources.map(s => Object.assign({}, s, { applied: true }));
      pushBdRow('Base Score', String(base));
      const diff = val - base;
      const netStacked = (root.RuleEngine && typeof root.RuleEngine.resolveBonusStacking === 'function')
        ? root.RuleEngine.resolveBonusStacking(rawSources, doc)
        : null;
      if (netStacked !== null && diff !== netStacked) {
        const isPhys = key === 'str' || key === 'dex' || key === 'con';
        const af = derived && derived.activeForm;
        const formLabel = (af && af.active && isPhys)
          ? `Wild Shape base (${af.name || 'Form'})`
          : 'Form / Template / Adjustment';
        const adj = diff - netStacked;
        pushBdRow(formLabel, _fmtSigned(adj), [], { isNeg: adj < 0 });
      }
      taggedSources.forEach(s => {
        const mVal = Number(s?.val ?? s?.value ?? 0);
        const sType = String(s?.type || '').trim();
        const subs = [];
        if (sType && sType.toLowerCase() !== 'untyped') subs.push(sType);
        if (s.applied === false) subs.push('Not stacking');
        pushBdRow(String(s?.source || s?.label || 'Modifier'), _fmtSigned(mVal), subs, { isNeg: mVal < 0, isDim: s.applied === false });
      });
      const modStr = _fmtSigned(Math.floor((val - 10) / 2));
      pushBdRow(`Effective ${key.toUpperCase()}`, `${val} (${modStr})`, [], { isTotal: true });
      _showPopover(anchorEl, `${key.toUpperCase()} Breakdown`, renderBdList(), 336, 'ability');
      return;
    }

    if (key === 'speed') {
      const view = _getEntityView();
      const dSpd = (view.isCompanion ? view.speed : (derived?.combat?.speed || derived?.speed)) || {};
      const rawEffLand = (view.speed && view.speed.land !== undefined) ? view.speed.land : (dSpd.land ?? dSpd.effective ?? doc?.effectiveSpeed ?? doc?.speed ?? doc?.baseSpeed);
      const effLand = Number.isFinite(Number(rawEffLand)) ? Number(rawEffLand) : 30;
      const rawBaseLand = view.isCompanion
        ? (view.rawCompanion?.baseSpeed ?? effLand)
        : (dSpd.base ?? derived?._workingSnapshot?.baseSpeed ?? doc?.baseSpeed ?? doc?.speed);
      const baseLand = Number.isFinite(Number(rawBaseLand)) ? Number(rawBaseLand) : 30;
      const mods = Array.isArray(dSpd.sources) ? dSpd.sources : (Array.isArray(dSpd.modifiers) ? dSpd.modifiers : []);
      pushBdRow('Base Land Speed', `${baseLand} ft`);
      mods.forEach(m => {
        if (!m) return;
        const mVal = Number(m.val ?? m.value ?? 0);
        if (!mVal) return;
        const sType = String(m.type || '').trim();
        const subs = (sType && sType.toLowerCase() !== 'untyped') ? [sType] : [];
        pushBdRow(String(m.source || m.label || 'Modifier'), `${_fmtSigned(mVal)} ft`, subs, { isNeg: mVal < 0 });
      });
      if (mods.length === 0 && effLand !== baseLand) {
        const delta = effLand - baseLand;
        pushBdRow('Active Buffs / Armor / Load', `${_fmtSigned(delta)} ft`, [], { isNeg: delta < 0 });
      }
      if (Number(dSpd.fly) > 0) pushBdRow('Fly', `${dSpd.fly} ft`);
      if (Number(dSpd.swim) > 0) pushBdRow('Swim', `${dSpd.swim} ft`);
      if (Number(dSpd.climb) > 0) pushBdRow('Climb', `${dSpd.climb} ft`);
      if (Number(dSpd.burrow) > 0) pushBdRow('Burrow', `${dSpd.burrow} ft`);
      pushBdRow('Effective Land Speed', `${effLand} ft`, [], { isTotal: true });
      _showPopover(anchorEl, 'Speed Breakdown', renderBdList(), 336, 'info');
      return;
    }

    if (key === 'ac' || key === 'touch' || key === 'ff') {
      const bd = (derived && derived.acBreakdown) || (doc && doc.acBreakdown) || {};
      const src = (bd && bd.sources && typeof bd.sources === 'object') ? bd.sources : {};
      const totalVal = key === 'ac'
        ? (bd.total ?? 10)
        : (key === 'touch' ? (bd.touch ?? 10) : (bd.flatFooted ?? bd.flat ?? 10));
      const acTitle = key === 'ac' ? 'AC Breakdown' : (key === 'touch' ? 'Touch AC Breakdown' : 'Flat-Footed AC Breakdown');
      const totalLabel = key === 'ac' ? 'Total AC' : (key === 'touch' ? 'Total Touch AC' : 'Total Flat-Footed AC');
      const _cleanAcSrc = (raw) => String(raw || '')
        .replace(/\(\s*\+?(\d+)\s*base\s*,\s*\+?(\d+)\s*enhancement\s*\)/gi, '· $1 base + $2 enh')
        .replace(/\s*\((Race|Template|Item|Buff|Feat)\)\s*$/i, ' · $1')
        .replace(/\s{2,}/g, ' ')
        .trim();
      const pushSrcGroup = (label, netVal, arr, fallbackNote, includeType = false) => {
        const n = Number(netVal) || 0;
        const entries = (Array.isArray(arr) ? arr : []).filter(s => s && Number(s.val) !== 0);
        if (!n && entries.length === 0) return;
        const showPerEntryVal = entries.length > 1;
        const subs = entries.map(s => {
          const cleanName = _cleanAcSrc(s.source || fallbackNote || label);
          const sTyp = String(s.type || '').trim();
          const typSuffix = (includeType && sTyp && sTyp.toLowerCase() !== 'untyped') ? ` · ${sTyp}` : '';
          return showPerEntryVal ? `${cleanName}${typSuffix} (${_fmtSigned(s.val)})` : `${cleanName}${typSuffix}`;
        });
        if (subs.length === 0 && fallbackNote) subs.push(fallbackNote);
        pushBdRow(label, _fmtSigned(n), subs, { isNeg: n < 0 });
        if (entries.length > 1) {
          const rawSum = entries.reduce((acc, s) => acc + (Number(s.val) || 0), 0);
          if (rawSum !== n && n !== 0) {
            bdRows.push(`<div class="calm-bd-note">Same-type bonuses overlap (net ${_escHtml(_fmtSigned(n))})</div>`);
          }
        }
      };

      pushBdRow('Base', '10');
      if (key === 'ac' || key === 'ff') {
        pushSrcGroup('Armor', bd.armor, src.armor);
      }
      if (key === 'ac' || key === 'ff' || (key === 'touch' && bd.hasShieldWard)) {
        pushSrcGroup('Shield', bd.shield, src.shield);
      }
      if (key === 'ff') {
        const ffDex = bd.flatDex !== undefined
          ? Number(bd.flatDex)
          : (bd.hasUncannyDodge ? Number(bd.effectiveDex || 0) : Math.min(0, Number(bd.effectiveDex || 0)));
        if (ffDex !== 0 || bd.hasUncannyDodge) {
          pushBdRow('Dex', _fmtSigned(ffDex), [bd.hasUncannyDodge ? 'Uncanny Dodge' : 'Flat-Footed'], { isNeg: ffDex < 0 });
        }
      } else if (bd.effectiveDex !== undefined) {
        const dexSubs = [];
        if (bd.loseDexToAC) dexSubs.push('Lost Dex');
        else if (bd.maxDex !== null && bd.maxDex !== undefined && Number(bd.effectiveDex) === Number(bd.maxDex)) dexSubs.push(`Max Dex +${bd.maxDex}`);
        pushBdRow('Dex', _fmtSigned(bd.effectiveDex), dexSubs, { isNeg: Number(bd.effectiveDex) < 0 });
      }
      if (key === 'ac' || key === 'ff') {
        pushSrcGroup('Natural', bd.natural, src.natural);
      }
      pushSrcGroup('Deflection', bd.deflection, src.deflection);
      if (key === 'ac' || key === 'touch' || (key === 'ff' && bd.hasUncannyDodge)) {
        const dodgeVal = key === 'ff' ? Number(bd.flatDodge ?? bd.dodge ?? 0) : Number(bd.dodge || 0);
        const allDodge = [...(Array.isArray(src.dodge) ? src.dodge : []), ...(Array.isArray(src.tacticalDodge) ? src.tacticalDodge : [])];
        if (dodgeVal !== 0 || allDodge.length > 0) {
          pushSrcGroup('Dodge', dodgeVal, allDodge);
        }
      }
      pushSrcGroup('Size', bd.size, src.size, 'Creature Size');
      pushSrcGroup('Misc', bd.misc, src.misc, '', true);
      if (key === 'touch' && Array.isArray(src.touchOnly) && src.touchOnly.length > 0) {
        src.touchOnly.filter(s => s && Number(s.val) !== 0).forEach(s => {
          pushBdRow('Touch-Only', _fmtSigned(s.val), [_cleanAcSrc(s.source || 'Bonus')], { isNeg: Number(s.val) < 0 });
        });
      }
      if (key === 'ff' && Array.isArray(src.flatFootedOnly) && src.flatFootedOnly.length > 0) {
        src.flatFootedOnly.filter(s => s && Number(s.val) !== 0).forEach(s => {
          pushBdRow('Flat-Footed', _fmtSigned(s.val), [_cleanAcSrc(s.source || 'Bonus')], { isNeg: Number(s.val) < 0 });
        });
      }
      if (bd.penalty) {
        pushSrcGroup('Penalty', -Math.abs(bd.penalty), src.penalty);
      }
      pushBdRow(totalLabel, String(totalVal), [], { isTotal: true });
      _showPopover(anchorEl, acTitle, renderBdList(), 340);
      return;
    }

    const view = _getEntityView();
    const sv = view.saves[key] ?? 0;
    const dSaves = (derived && derived.saves) || {};
    const dDetail = (dSaves.detail && dSaves.detail[key]) || (doc && doc.saves && doc.saves[key]) || {};
    const baseSv = (dDetail.base !== undefined ? Number(dDetail.base) : ((doc && doc.baseSaves && doc.baseSaves[key]) || 0));
    const defaultAbKey = key === 'fort' ? 'CON' : (key === 'ref' ? 'DEX' : 'WIS');
    const abKeyRaw = key === 'will'
      ? (dSaves.willAbility || doc?.evaluatedSaves?.willAbility || dDetail.abilityKey || defaultAbKey)
      : (dSaves[`${key}Ability`] || doc?.evaluatedSaves?.[`${key}Ability`] || defaultAbKey);
    const abKeyUpper = String(abKeyRaw || defaultAbKey).toUpperCase();
    const hasSteadfast = Boolean(dSaves.hasSteadfastDetermination || doc?.evaluatedSaves?.hasSteadfastDetermination);
    const abLabel = (key === 'will' && hasSteadfast && abKeyUpper === 'CON') ? 'CON (Steadfast)' : abKeyUpper;
    const abModVal = dDetail.ability !== undefined
      ? Number(dDetail.ability)
      : (dSaves[`${key}AbilityMod`] !== undefined ? Number(dSaves[`${key}AbilityMod`]) : null);

    const netBonusKey = `bonus${key.charAt(0).toUpperCase() + key.slice(1)}`;
    const netBonusVal = dSaves[netBonusKey] !== undefined
      ? Number(dSaves[netBonusKey])
      : (sv - baseSv - (abModVal || 0));
    const rawSources = (dSaves.sources && Array.isArray(dSaves.sources[key]))
      ? dSaves.sources[key]
      : (doc?.evaluatedSaves?.sources && Array.isArray(doc.evaluatedSaves.sources[key]) ? doc.evaluatedSaves.sources[key] : []);
    const fullSaveName = key === 'fort' ? 'Fortitude' : (key === 'ref' ? 'Reflex' : 'Will');

    pushBdRow('Base Save', _fmtSigned(baseSv), [], { isNeg: baseSv < 0 });
    if (abModVal !== null) {
      pushBdRow('Ability', _fmtSigned(abModVal), [abLabel], { isNeg: abModVal < 0 });
    }
    if (rawSources.length > 0) {
      const sumRaw = rawSources.reduce((acc, s) => acc + (Number(s.val) || 0), 0);
      rawSources.forEach(s => {
        const sTyp = String(s.type || '').trim();
        const subs = (sTyp && sTyp.toLowerCase() !== 'untyped') ? [sTyp] : [];
        const sVal = Number(s.val) || 0;
        pushBdRow(String(s.source || 'Bonus'), _fmtSigned(sVal), subs, { isNeg: sVal < 0 });
      });
      if (sumRaw !== netBonusVal) {
        bdRows.push(`<div class="calm-bd-note">Same-type bonuses overlap (net ${_escHtml(_fmtSigned(netBonusVal))})</div>`);
      }
    } else if (netBonusVal !== 0) {
      const magVal = Number(dDetail.magic) || 0;
      const miscVal = dDetail.misc !== undefined ? Number(dDetail.misc) : (netBonusVal - magVal);
      if (magVal !== 0) pushBdRow('Resistance / Magic', _fmtSigned(magVal), [], { isNeg: magVal < 0 });
      if (miscVal !== 0) pushBdRow('Items / Buffs / Feats', _fmtSigned(miscVal), [], { isNeg: miscVal < 0 });
    }
    pushBdRow(`Total ${fullSaveName} Save`, _fmtSigned(sv), [], { isTotal: true, isNeg: sv < 0 });
    _showPopover(anchorEl, `${fullSaveName} Save Breakdown`, renderBdList(), 340);
  }

  let _lastSpecialDefenseMap = new Map();
  let _lastHiddenDefenseItems = [];
  let _lastSpecialDefenseIsCompanion = false;

  function _capWords(str) {
    return String(str || '').replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).trim();
  }

  function _formatImmunityChipLabel(rawKey, labelCap) {
    const cleanCap = String(labelCap || '').replace(/^immun(?:e|ity)\s*[:\-]?\s*/i, '').trim() || String(labelCap || '').trim();
    const norm = String(rawKey || labelCap || '').toLowerCase().replace(/^immun(?:e|ity)\s*[:\-]?\s*/i, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (norm === 'freedom of movement') return 'Freedom of Mov.';
    const shortMap = {
      'mind affecting': 'Mind-Aff.',
      'mind affecting effects': 'Mind-Aff.',
      'death': 'Death',
      'death effects': 'Death',
      'critical hits': 'Crits',
      'criticals': 'Crits',
      'crit': 'Crits',
      'sneak attack': 'Sneak Atk',
      'precision damage': 'Precision',
      'ability damage': 'Abil. Dmg',
      'ability drain': 'Abil. Drain',
      'energy drain': 'Ener. Drain',
      'nonlethal': 'Nonlethal',
      'nonlethal damage': 'Nonlethal',
      'petrification': 'Petrify',
      'stunning': 'Stun',
      'stun': 'Stun'
    };
    const shortName = shortMap[norm] || cleanCap;
    return `Imm: ${shortName}`;
  }

  function _collectSpecialDefenseItems(view, derived) {
    const defs = (view && view.defenses) || (derived && derived.defenses) || {};
    const srcs = (defs && defs.sources) || {};
    const rFlags = (defs && defs.ruleFlags) || (derived && derived.ruleFlags) || {};
    const rawImm = Array.isArray(defs.immunities) ? defs.immunities : (defs.immunities instanceof Set ? Array.from(defs.immunities) : []);
    const immSet = new Set(rawImm.map(x => String(x || '').toLowerCase().trim()).filter(Boolean));
    const items = [];

    Object.entries(defs.resistances || {}).forEach(([k, v]) => {
      const amt = Number(v) || 0;
      const keyLow = String(k || '').toLowerCase().trim();
      if (amt <= 0 || !keyLow || immSet.has(keyLow)) return;
      const nameCap = _capWords(keyLow);
      const srcRows = Array.isArray(srcs.resistances?.[keyLow]) ? srcs.resistances[keyLow] : [];
      items.push({
        id: `res_${keyLow}`,
        label: `${nameCap} Res ${amt}`,
        title: `${nameCap} Resistance ${amt}`,
        tone: 'is-resist',
        rows: srcRows.map(r => ({ source: r.source, detail: String(r.value) })),
        note: 'Highest resistance per energy type applies (non-stacking).'
      });
    });

    (Array.isArray(defs.dr) ? defs.dr : []).forEach((d, idx) => {
      const amt = Number(d?.value) || 0;
      if (amt <= 0) return;
      const bypass = String(d?.bypass || '-').trim() || '-';
      items.push({
        id: `dr_${idx}`,
        label: `DR ${amt}/${bypass}`,
        title: `Damage Reduction ${amt}/${bypass}`,
        tone: 'is-dr',
        rows: d?.source ? [{ source: d.source, detail: `${amt}/${bypass}` }] : [],
        note: 'Reduces physical weapon/natural attack damage.'
      });
    });

    const srVal = Number(defs.sr) || 0;
    if (srVal > 0) {
      const srRows = Array.isArray(srcs.sr) ? srcs.sr : [];
      items.push({
        id: 'sr',
        label: `SR ${srVal}`,
        title: `Spell Resistance ${srVal}`,
        tone: 'is-sr',
        rows: srRows.map(r => ({ source: r.source, detail: `SR ${r.value}` })),
        note: 'Highest Spell Resistance applies.'
      });
    }

    const addedImmKeys = new Set();
    rawImm.forEach(rawKey => {
      const k = String(rawKey || '').toLowerCase().trim();
      const kNorm = k.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!k || addedImmKeys.has(k) || (kNorm && addedImmKeys.has(kNorm))) return;
      addedImmKeys.add(k);
      if (kNorm) addedImmKeys.add(kNorm);
      const labelCap = _capWords(k);
      const rawImmSrcs = Array.isArray(srcs.immunities?.[k]) ? srcs.immunities[k] : [];
      const seenImmSrc = new Set();
      const dedupedImmSrcs = rawImmSrcs.filter(s => {
        const key = String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
        if (!key || seenImmSrc.has(key)) return false;
        seenImmSrc.add(key);
        return true;
      });
      items.push({
        id: `imm_${k}`,
        label: _formatImmunityChipLabel(k, labelCap),
        title: `Immunity: ${labelCap}`,
        tone: 'is-immune',
        rows: dedupedImmSrcs.map(s => ({ source: s, detail: 'Immune' })),
        note: ''
      });
    });

    const doc = _getDoc();
    const isComp = Boolean(view && view.isCompanion);
    const activeRuleset = (root.RuleEngine && typeof root.RuleEngine.getActiveRuleset === 'function')
      ? root.RuleEngine.getActiveRuleset(doc)
      : null;
    const defRegistry = Array.isArray(activeRuleset?.defenseFlagRegistry)
      ? activeRuleset.defenseFlagRegistry
      : [];
    const legoEntries = (!isComp && Array.isArray(derived?.lego?.entries)) ? derived.lego.entries : [];
    const resolveFlagSources = (flagKey) => {
      const out = [];
      const seen = new Set();
      legoEntries.forEach(en => {
        if (!en || !en.ruleFlags || !en.ruleFlags[flagKey]) return;
        const nm = String(en.name || en.id || 'Trait').trim();
        const k = nm.toLowerCase();
        if (!nm || seen.has(k)) return;
        seen.add(k);
        out.push({ source: nm, detail: 'Rule Switch' });
      });
      return out;
    };

    defRegistry.forEach(reg => {
      if (!reg || !reg.flag || reg.senseKey) return;
      if (!rFlags[reg.flag]) return;
      if (reg.supersededBy && rFlags[reg.supersededBy]) return;
      if (reg.immKey) {
        const immNorm = String(reg.immKey).toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
        const lblNorm = String(reg.title || reg.label || '').toLowerCase().replace(/^immunity\s*[:\-]?\s*/i, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
        if (addedImmKeys.has(reg.immKey) || addedImmKeys.has(immNorm) || (lblNorm && addedImmKeys.has(lblNorm))) return;
        addedImmKeys.add(reg.immKey);
        addedImmKeys.add(immNorm);
      }
      items.push({
        id: reg.id || `flag_${reg.flag}`,
        icon: reg.icon || '',
        label: reg.label || reg.title || reg.flag,
        title: reg.title || reg.label || reg.flag,
        tone: reg.tone || 'is-rule',
        rows: resolveFlagSources(reg.flag),
        note: reg.note || ''
      });
    });

    const fhVal = Number(defs.fastHealing) || 0;
    if (fhVal > 0) {
      const fhRows = Array.isArray(srcs.fastHealing) ? srcs.fastHealing : [];
      items.push({
        id: 'fast_healing',
        label: `Fast Heal ${fhVal}`,
        title: `Fast Healing ${fhVal}`,
        tone: 'is-heal',
        rows: fhRows.map(r => ({ source: r.source, detail: `${r.value} HP/round` })),
        note: 'Restores HP automatically at the start of your turn.'
      });
    }

    const regenVal = Number(defs.regen) || 0;
    if (regenVal > 0) {
      const rgRows = Array.isArray(srcs.regen) ? srcs.regen : [];
      items.push({
        id: 'regen',
        label: `Regen ${regenVal}`,
        title: `Regeneration ${regenVal}`,
        tone: 'is-heal',
        rows: rgRows.map(r => ({ source: r.source, detail: `${r.value} HP/round` })),
        note: ''
      });
    }

    const fortVal = Number(defs.fortification) || 0;
    if (fortVal > 0) {
      const ftRows = Array.isArray(srcs.fortification) ? srcs.fortification : [];
      items.push({
        id: 'fortification',
        label: `Fortif. ${fortVal}%`,
        title: `Fortification ${fortVal}%`,
        tone: 'is-dr',
        rows: ftRows.map(r => ({ source: r.source, detail: `${r.value}%` })),
        note: 'Chance to negate critical hits and sneak attacks.'
      });
    }

    const rawVuln = Array.isArray(defs.vulnerabilities) ? defs.vulnerabilities : (defs.vulnerabilities instanceof Set ? Array.from(defs.vulnerabilities) : []);
    rawVuln.forEach(rawV => {
      const k = String(rawV || '').toLowerCase().trim();
      if (!k) return;
      const vCap = _capWords(k);
      const vSrcs = Array.isArray(srcs.vulnerabilities?.[k]) ? srcs.vulnerabilities[k] : [];
      items.push({
        id: `vuln_${k}`,
        label: `Vuln: ${vCap}`,
        title: `Vulnerability: ${vCap}`,
        tone: 'is-vuln',
        rows: vSrcs.map(s => ({ source: s, detail: '+50% damage' })),
        note: 'Takes +50% damage from this energy/effect type.'
      });
    });

    // Situational save bonuses belong strictly on the ✦ diamond popovers of Fort / Ref / Will
    const rawSenses = (Array.isArray(defs.senses) && defs.senses.length > 0)
      ? defs.senses
      : ((!view || !view.isCompanion) && Array.isArray(derived?.lego?.grantedCapabilities?.senses)
        ? derived.lego.grantedCapabilities.senses
        : []);
    const seenSenses = new Set();
    rawSenses.forEach((rawS, idx) => {
      if (!rawS) return;
      const baseType = String(rawS.label || rawS.name || rawS.type || '').trim();
      if (!baseType) return;
      const numRange = Number(rawS.range) || 0;
      const labelText = (rawS.label || /\d+\s*(?:ft\.?|feet)/i.test(baseType))
        ? baseType
        : (numRange > 1 ? `${baseType} ${numRange} ft.` : baseType);
      const dedupeKey = labelText.toLowerCase().replace(/\s+/g, ' ').trim();
      if (seenSenses.has(dedupeKey)) return;
      seenSenses.add(dedupeKey);
      const isSense = /vision|sight|sense|scent|seeing|tremor|blind|darkvision|low-light/i.test(labelText);
      const icon = isSense ? '👁️' : '✦';
      const srcRowsRaw = Array.isArray(rawS.sources) && rawS.sources.length > 0
        ? rawS.sources
        : (rawS.source ? [{ source: rawS.source, range: numRange }] : []);
      const slug = dedupeKey.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 32) || String(idx);
      items.push({
        id: `sense_${slug}`,
        icon,
        label: `${icon} ${labelText}`,
        title: labelText,
        tone: 'is-sense',
        rows: srcRowsRaw.map(r => ({
          source: String(r.source || 'Trait'),
          detail: Number(r.range) > 1 ? `${Number(r.range)} ft.` : 'Passive'
        })),
        note: isSense ? 'Passive special sense.' : 'Passive trait.'
      });
    });

    defRegistry.forEach(reg => {
      if (!reg || !reg.flag || !reg.senseKey) return;
      if (!rFlags[reg.flag]) return;
      if (reg.supersededBy && rFlags[reg.supersededBy]) return;
      const sk = String(reg.senseKey).toLowerCase().trim();
      if (seenSenses.has(sk)) return;
      seenSenses.add(sk);
      items.push({
        id: reg.id || `flag_${reg.flag}`,
        icon: reg.icon || '👁️',
        label: reg.label || reg.title || reg.flag,
        title: reg.title || reg.label || reg.flag,
        tone: reg.tone || 'is-sense',
        rows: resolveFlagSources(reg.flag),
        note: reg.note || 'Passive special sense.'
      });
    });

    const rawRuleNotes = Array.isArray(defs.ruleNotes) ? defs.ruleNotes : [];
    const ruleChipByLabel = new Map();
    rawRuleNotes.forEach((rn, idx) => {
      if (!rn) return;
      const shortLbl = String(rn.chipLabel || rn.label || rn.text || '').replace(/\s+/g, ' ').trim();
      if (!shortLbl) return;
      const labelKey = shortLbl.toLowerCase();
      const rowSrc = String(rn.source || 'Trait');
      const rowDetail = rn.condition ? String(rn.condition) : 'Passive';
      const noteTxt = String(rn.text || rn.label || '').trim();
      const rKey = String(rn.ruleKey || '').trim();
      const existing = ruleChipByLabel.get(labelKey);
      if (existing) {
        if (!existing.rows.some(r => r.source === rowSrc && r.detail === rowDetail)) {
          existing.rows.push({ source: rowSrc, detail: rowDetail });
        }
        if (noteTxt && !existing.note.includes(noteTxt)) {
          existing.note = existing.note ? `${existing.note}\n• ${noteTxt}` : noteTxt;
        }
        if (!existing.ruleKey && rKey) existing.ruleKey = rKey;
        if (rKey) {
          if (!Array.isArray(existing.ruleKeys)) existing.ruleKeys = existing.ruleKey ? [existing.ruleKey] : [];
          if (!existing.ruleKeys.includes(rKey)) existing.ruleKeys.push(rKey);
        }
        return;
      }
      const slug = labelKey.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 32) || String(idx);
      const chipObj = {
        id: rKey ? `defrule_${rKey}` : `defrule_${slug}_${idx}`,
        ruleKey: rKey,
        ruleKeys: rKey ? [rKey] : [],
        icon: '🛡️',
        label: `🛡️ ${shortLbl}`,
        title: rn.label || rn.source || 'Defensive Rule',
        tone: 'is-rule',
        rows: [{ source: rowSrc, detail: rowDetail }],
        note: noteTxt
      };
      ruleChipByLabel.set(labelKey, chipObj);
      items.push(chipObj);
    });

    const man = (view && view.isCompanion)
      ? (view.rawCompanion && Number.isFinite(Number(view.rawCompanion.cmd))
        ? {
            cmd: Number(view.rawCompanion.cmd),
            cmdFlatFooted: Number.isFinite(Number(view.rawCompanion.cmdFlatFooted)) ? Number(view.rawCompanion.cmdFlatFooted) : Number(view.rawCompanion.cmd),
            cmb: Number(view.rawCompanion.cmb) || 0,
            stability: 0
          }
        : null)
      : ((derived && derived.combat && derived.combat.maneuvers) || null);
    if (man && Number.isFinite(Number(man.cmd))) {
      items.push({
        id: 'pf1_cmd',
        icon: '🛡️',
        label: `CMD ${man.cmd} (FF ${man.cmdFlatFooted})`,
        title: `Combat Maneuver Defense ${man.cmd} (Flat-Footed ${man.cmdFlatFooted})`,
        tone: 'is-dr',
        rows: [
          { source: 'Standard CMD', detail: String(man.cmd) },
          { source: 'Flat-Footed CMD', detail: String(man.cmdFlatFooted) },
          { source: 'Base CMB', detail: _fmtSigned(man.cmb) },
          ...(Number(man.stability) > 0 ? [{ source: 'Stability (vs. Bull Rush/Trip)', detail: `+${man.stability}` }] : [])
        ],
        note: 'Defense against enemy combat maneuvers (BAB + STR + DEX + Size + Deflection/Dodge/Misc AC).'
      });
    }

    // Pillar 4: Per-character Pin / Hide overrides (character-scoped uiPrefs.defenseStrip)
    _lastSpecialDefenseIsCompanion = isComp;
    if (isComp) {
      _lastHiddenDefenseItems = [];
      return items;
    }
    const prefs = (doc && doc.uiPrefs && doc.uiPrefs.defenseStrip && typeof doc.uiPrefs.defenseStrip === 'object')
      ? doc.uiPrefs.defenseStrip
      : {};
    const pinnedKeys = Array.isArray(prefs.pinned) ? prefs.pinned : [];
    const hiddenSet = new Set(Array.isArray(prefs.hidden) ? prefs.hidden : []);
    if (pinnedKeys.length > 0) {
      const allRules = Array.isArray(derived?.activeRules) ? derived.activeRules : [];
      const rulesByKey = new Map();
      allRules.forEach(r => { if (r && r.ruleKey) rulesByKey.set(String(r.ruleKey), r); });
      pinnedKeys.forEach(rawRk => {
        const rk = String(rawRk || '').trim();
        if (!rk) return;
        const existingItem = items.find(it => it && (it.ruleKey === rk || (Array.isArray(it.ruleKeys) && it.ruleKeys.includes(rk))));
        if (existingItem) {
          existingItem.isPinned = true;
          return;
        }
        const r = rulesByKey.get(rk);
        if (!r) return;
        const shortLbl = String(r.chipLabel || r.label || r.text || 'Rule').replace(/\s+/g, ' ').trim();
        items.push({
          id: `pin_${rk}`,
          ruleKey: rk,
          isPinned: true,
          icon: '📌',
          label: `📌 ${shortLbl}`,
          title: r.label || r.source || 'Pinned Rule',
          tone: 'is-rule',
          rows: [{ source: String(r.source || 'Trait'), detail: r.condition ? String(r.condition) : 'Pinned' }],
          note: String(r.text || '')
        });
      });
    }
    const visibleItems = [];
    const hiddenItems = [];
    items.forEach(it => {
      if (it && hiddenSet.has(it.id)) hiddenItems.push(it);
      else visibleItems.push(it);
    });
    _lastHiddenDefenseItems = hiddenItems;
    if (hiddenItems.length > 0) {
      visibleItems.push({
        id: '_hidden_restore',
        isRestoreChip: true,
        label: `👁️ +${hiddenItems.length} Hidden`,
        title: `${hiddenItems.length} hidden defense chip${hiddenItems.length === 1 ? '' : 's'} — click to restore`,
        tone: 'is-muted',
        rows: [],
        note: ''
      });
    }
    return visibleItems;
  }

  function _renderSpecialDefensesHtml(items, isMobile = false) {
    if (!Array.isArray(items) || items.length === 0) return '';
    const isChipWide = (it) => String(it?.label || '').replace(/^[^\w+\-%(]+\s*/, '').trim().length > 15;
    const wideFlags = items.map(isChipWide);
    const spanFlags = new Array(items.length).fill(false);
    let col = 0;
    for (let i = 0; i < items.length; i++) {
      if (wideFlags[i]) {
        spanFlags[i] = true;
        col = 0;
      } else if (col === 0) {
        if (i === items.length - 1 || wideFlags[i + 1]) {
          spanFlags[i] = true;
          col = 0;
        } else {
          col = 1;
        }
      } else {
        col = 0;
      }
    }
    return `<div class="calm-def-strip${isMobile ? ' is-mv' : ''}">${items.map((it, idx) =>
      `<button type="button" class="calm-def-chip calm-num ${_escAttr(it.tone)}${spanFlags[idx] ? ' is-wide' : ''}" data-action="calm:def-info" data-def-id="${_escAttr(it.id)}" title="${_escAttr(it.title)}">${_escHtml(it.label)}</button>`
    ).join('')}</div>`;
  }

  function _openSpecialDefensePopover(anchorEl, defId) {
    const idStr = String(defId || '');
    if (idStr === '_hidden_restore') {
      const listHtml = _lastHiddenDefenseItems.length > 0
        ? `<div class="calm-def-hidden-list">${_lastHiddenDefenseItems.map(it =>
            `<div class="calm-def-hidden-row"><span class="calm-def-hidden-lbl">${_escHtml(it.label)}</span><button type="button" class="calm-def-pop-btn" data-action="calm:def-unhide" data-def-id="${_escAttr(it.id)}">Restore</button></div>`
          ).join('')}</div>`
        : '<div class="calm-bd-note">No hidden chips.</div>';
      const footHtml = _lastHiddenDefenseItems.length > 1
        ? `<div class="calm-def-pop-foot"><button type="button" class="calm-def-pop-btn" data-action="calm:def-restore-all">Restore All (${_escHtml(_lastHiddenDefenseItems.length)})</button></div>`
        : '';
      _showPopover(anchorEl, 'Hidden Defense Chips', listHtml + footHtml, 320, 'info');
      return;
    }
    const item = _lastSpecialDefenseMap.get(idStr);
    if (!item) return;
    const rows = [];
    const seen = new Set();
    if (Array.isArray(item.rows) && item.rows.length > 0) {
      item.rows.forEach(r => {
        const src = String(r.source || 'Source').trim();
        const det = String(r.detail || '').trim();
        const dk = `${src.toLowerCase()}|${det.toLowerCase()}`;
        if (seen.has(dk)) return;
        seen.add(dk);
        rows.push({ label: src, value: det });
      });
    } else {
      rows.push({ label: 'Active on character', value: 'Passive' });
    }
    if (item.note) rows.push({ isNote: true, label: item.note });
    const baseHtml = (root.UI && root.UI.Calm && typeof root.UI.Calm.renderLedgerPopover === 'function')
      ? root.UI.Calm.renderLedgerPopover(rows)
      : rows.filter(r => !r.isNote).map(r => `${_escHtml(r.label)}: <strong>${_escHtml(r.value)}</strong>`).join('<br/>');
    const isComp = Boolean(_lastSpecialDefenseIsCompanion);
    let footHtml = '';
    if (!isComp && root.CharStore && typeof root.CharStore.dispatch === 'function') {
      const btns = [];
      if (item.isPinned && item.ruleKey) {
        btns.push(`<button type="button" class="calm-def-pop-btn" data-action="calm:def-unpin" data-rule-key="${_escAttr(item.ruleKey)}">📌 Unpin</button>`);
      }
      if (!item.isPinned || String(item.id || '').startsWith('defrule_')) {
        btns.push(`<button type="button" class="calm-def-pop-btn" data-action="calm:def-toggle-hide" data-def-id="${_escAttr(item.id)}">Hide from Strip</button>`);
      }
      if (btns.length > 0) footHtml = `<div class="calm-def-pop-foot">${btns.join('')}</div>`;
    }
    const popTitle = (item.icon ? item.icon + ' ' : '') + (item.title || '');
    _showPopover(anchorEl, popTitle, baseHtml + footHtml, 336, 'info');
  }

  function _openInitBreakdownPopover(anchorEl) {
    const doc = _getDoc();
    const derived = _getDerived();
    const initTotal = Number(derived?.combat?.initiative ?? doc?.initiative ?? 0);
    const abi = derived?.combat?.initiativeAbility || {
      label: 'Dexterity',
      mod: root.RuleEngine ? root.RuleEngine.getAbilityMod(derived?.abilities?.dex ?? doc?.abilities?.dex ?? 10) : 0,
      addItems: []
    };
    const rows = [{ label: abi.label || 'Dexterity', value: _fmtSigned(abi.mod), isNeg: Number(abi.mod) < 0 }];
    (Array.isArray(abi.addItems) ? abi.addItems : []).forEach(ad => {
      rows.push({ label: ad.source || 'Bonus', value: _fmtSigned(ad.val), isNeg: Number(ad.val) < 0 });
    });
    const rawBuckets = Array.isArray(derived?.combat?.initiativeBreakdown) ? derived.combat.initiativeBreakdown : [];
    const tagged = (root.RuleEngine && typeof root.RuleEngine.tagAppliedBonuses === 'function')
      ? root.RuleEngine.tagAppliedBonuses(rawBuckets.map(b => Object.assign({}, b, { val: Number(b?.val ?? b?.value ?? 0) })), doc)
      : rawBuckets.map(b => Object.assign({}, b, { applied: true, val: Number(b?.val ?? b?.value ?? 0) }));
    tagged.forEach(b => {
      if (!b || !b.val) return;
      const tLow = String(b.type || '').toLowerCase().trim();
      const subParts = [];
      if (b.type && tLow !== 'untyped') subParts.push(b.type);
      if (b.applied === false) subParts.push('does not stack');
      rows.push({
        label: b.source || 'Modifier',
        sub: subParts.length ? [subParts.join(' · ')] : [],
        value: _fmtSigned(b.val),
        isNeg: b.val < 0,
        isDim: b.applied === false
      });
    });
    rows.push({ label: 'Total Initiative', value: _fmtSigned(initTotal), isTotal: true, isNeg: initTotal < 0 });
    const html = (root.UI && root.UI.Calm && typeof root.UI.Calm.renderLedgerPopover === 'function')
      ? root.UI.Calm.renderLedgerPopover(rows)
      : rows.map(r => `${_escHtml(r.label)}: <strong>${_escHtml(r.value)}</strong>`).join('<br/>');
    _showPopover(anchorEl, 'Initiative Breakdown', html, 336, 'info');
  }

  function _openSparkPopover(anchorEl, key) {
    const sitMap = _getSituationalMap();
    const list = sitMap[key] || [];
    const buildFn = root.UI && root.UI.Calm && typeof root.UI.Calm.buildSituationalPopoverHtml === 'function'
      ? root.UI.Calm.buildSituationalPopoverHtml
      : null;
    const html = buildFn
      ? buildFn(list, _getDoc(), 'No active situational notes.')
      : (list.length > 0
        ? list.map(item => {
            const sign = _fmtSigned(item.val ?? item.value ?? 0);
            const cond = item.condition || item.label || 'Situational';
            return `${_escHtml(item.source || 'Modifier')} · ${_escHtml(cond)}: <strong>${_escHtml(sign)}</strong>`;
          }).join('<br/>')
        : 'No active situational notes.');
    _showPopover(anchorEl, `${key.toUpperCase()} Situational Breakdown`, html, 336, 'info');
  }

  // ---------------------------------------------------------------------------
  // 5. Center Rule Master Sync + Settings Appearance Card
  // ---------------------------------------------------------------------------
  function _syncRmBarState() {
    if (typeof document === 'undefined' || !document.documentElement) return;
    const quick = document.getElementById('rm-assist-quickbar');
    const panel = document.getElementById('rm-assist-panel');
    const isOpen = Boolean(
      (quick && !quick.classList.contains('is-hidden')) ||
      (panel && !panel.classList.contains('is-hidden'))
    );
    document.documentElement.dataset.calmRmOpen = isOpen ? '1' : '0';
  }

  function _initCenterRuleMaster() {
    if (typeof document === 'undefined') return;
    const fab = document.getElementById('rm-assist-fab');
    const quick = document.getElementById('rm-assist-quickbar');
    const panel = document.getElementById('rm-assist-panel');
    if (!fab || !quick || !panel) return;
    const isWideDesktop = () => typeof window !== 'undefined' && window.innerWidth >= 1024;

    if (!_rmObserver && typeof MutationObserver === 'function') {
      _rmObserver = new MutationObserver(() => {
        _syncRmBarState();
        if (_isCalmDesktop() && isWideDesktop()) {
          const openNow = !quick.classList.contains('is-hidden') || !panel.classList.contains('is-hidden');
          try { localStorage.setItem(STORAGE_RM_COLLAPSED_KEY, openNow ? '0' : '1'); } catch (err) {
            if (typeof reportError === 'function') reportError('sheet_spine:rmPref', err);
          }
        }
      });
      _rmObserver.observe(quick, { attributes: true, attributeFilter: ['class'] });
      _rmObserver.observe(panel, { attributes: true, attributeFilter: ['class'] });
    }

    // Keep Rule Master bar collapsed at boot on all viewports (open via corner FAB, Alt+M, Ctrl+K, or '/')
    _syncRmBarState();
  }

  // ---------------------------------------------------------------------------
  // 6. Delegated Actions (0 inline events)
  // ---------------------------------------------------------------------------
  function _registerActions() {
    if (!root.Actions || typeof root.Actions.register !== 'function') return;

    root.Actions.register('calm:lens', (el, data) => {
      const lens = (data && data.lens) || 'play';
      const tabId = LENS_TO_TAB[lens] || 'tab-combat';
      _activeLens = lens;
      _spineDrawerOpen = false;
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        _rightPinned = false;
        _diceOpen = false;
      }
      _syncDatasetFlags();
      renderTopbar();
      if (typeof root.switchTab === 'function') {
        root.switchTab(tabId);
      }
    });

    root.Actions.register('calm:spine-toggle', () => {
      _spineDrawerOpen = !_spineDrawerOpen;
      if (_spineDrawerOpen && typeof window !== 'undefined' && window.innerWidth < 1024) {
        _rightPinned = false;
        _diceOpen = false;
      }
      _syncDatasetFlags();
      renderTopbar();
      renderSpine();
    });

    root.Actions.register('calm:drawer-close', () => {
      _spineDrawerOpen = false;
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        _rightPinned = false;
        _diceOpen = false;
      }
      _syncDatasetFlags();
      renderTopbar();
      renderMobileNav();
      renderRightRail();
    });

    root.Actions.register('calm:theme-menu', (el) => {
      const curTheme = root.Sheet && root.Sheet.theme ? root.Sheet.theme.get() : 'slate';
      const themes = [
        { id: 'slate', label: 'A · Muted Slate' },
        { id: 'obsidian', label: 'B · Obsidian & Bronze' },
        { id: 'midnight', label: 'C · Midnight Minimal' }
      ];
      const html = `
        <div class="calm-theme-grid">
          ${themes.map(t => `
            <button type="button" class="calm-theme-btn ${curTheme === t.id ? 'active' : ''}" data-action="calm:set-theme" data-theme="${_escAttr(t.id)}">
              <span>${_escHtml(t.label)}</span>
              <span>${curTheme === t.id ? '✓' : ''}</span>
            </button>
          `).join('')}
        </div>
      `;
      _showPopover(el, '🎨 Sheet Theme', html);
    });

    root.Actions.register('calm:set-theme', (el, data) => {
      const val = (data && data.theme) || 'slate';
      if (root.Sheet && root.Sheet.theme) root.Sheet.theme.set(val);
      _closePopover();
      renderTopbar();
      if (root.CalmModals && typeof root.CalmModals.refreshSettingsModal === 'function') {
        root.CalmModals.refreshSettingsModal();
      }
      if (typeof root.showToast === 'function') root.showToast(`Theme switched to ${val}`, 'info');
    });

    root.Actions.register('calm:entity-switch', (el, data) => {
      _activeEntityId = (data && data.entity) || 'self';
      if (_activeEntityId !== 'self' && _hpMode === 'temp') {
        _hpMode = 'damage';
        _hpPopoverOpen = false;
      }
      renderSpine();
    });

    root.Actions.register('calm:hp-open', (el, data) => {
      const m = data && data.mode;
      _hpMode = (m === 'heal' || (m === 'temp' && _activeEntityId === 'self')) ? m : 'damage';
      _hpPopoverOpen = true;
      renderSpine();
      const isMob = typeof window !== 'undefined' && window.innerWidth < 1024;
      const inp = document.getElementById(isMob ? 'calm-mv-hp-input' : 'calm-hp-input') || document.getElementById('calm-hp-input');
      if (inp) {
        inp.focus();
        inp.select();
      }
    });

    root.Actions.register('calm:hp-close', () => {
      _hpPopoverOpen = false;
      renderSpine();
    });

    root.Actions.register('calm:roll-stabilize', () => {
      const doc = _getDoc();
      const derived = _getDerived();
      const rs = (root.RuleEngine && typeof root.RuleEngine.getActiveRuleset === 'function')
        ? root.RuleEngine.getActiveRuleset(doc, { allowNull: true })
        : null;
      if (!doc || !rs || typeof rs.resolveStabilizeCheck !== 'function') return;
      const curHp = Number((derived && derived.hp && derived.hp.current) ?? (doc.hp && doc.hp.current) ?? 0);
      const conScore = Number((derived?.abilities?.con?.total ?? derived?.abilities?.con ?? doc?.abilities?.con) ?? 10);
      const info = rs.resolveStabilizeCheck({ currentHp: curHp, conScore });
      if (!info) return;
      let roll = 0;
      let total = 0;
      let ok = false;
      let summary = '';
      if (info.kind === 'percent') {
        roll = Math.floor(Math.random() * 100) + 1;
        total = roll;
        ok = roll <= info.targetMax;
        summary = `${info.label}: d% = ${roll} — ${ok ? 'Stabilized!' : 'Failed Stabilize — lose 1 HP'}`;
      } else {
        roll = Math.floor(Math.random() * 20) + 1;
        total = roll + (Number(info.modifier) || 0);
        ok = total >= info.dc;
        const modStr = info.modifier >= 0 ? `+${info.modifier}` : `${info.modifier}`;
        summary = `${info.label}: 1d20(${roll})${modStr} = ${total} vs DC ${info.dc} — ${ok ? 'Stabilized!' : 'Failed Stabilize — lose 1 HP'}`;
      }
      if (typeof root.addDiceRollToLog === 'function') {
        root.addDiceRollToLog({
          label: info.label,
          formula: info.formula,
          total,
          detail: summary,
          kind: 'check'
        });
      }
      if (typeof root.showToast === 'function') {
        root.showToast(summary, ok ? 'success' : 'error');
      }
    });

    root.Actions.register('calm:hp-clear-temp', () => {
      _hpPopoverOpen = false;
      if (_activeEntityId === 'self') {
        if (typeof root.applyHpModalAdjustment === 'function') {
          root.applyHpModalAdjustment('clearTemp', 0, 'Manual Clear');
        } else if (root.CharStore && typeof root.CharStore.dispatch === 'function') {
          root.CharStore.dispatch({ type: 'hud/adjustHp', payload: { mode: 'clearTemp', amount: 0 }, meta: { label: 'Clear Temp HP', cloudSync: true } });
        }
        if (typeof root.showToast === 'function') root.showToast('Temp HP cleared.', 'info');
      }
      renderSpine();
    });

    function _parseHpInputAmount(rawVal) {
      const str = String(rawVal ?? '').trim();
      if (!str) return 0;
      if (typeof root.evaluateHpAmount === 'function') {
        const cleaned = str.startsWith('-') ? str.slice(1).trim() : str;
        const ev = root.evaluateHpAmount(cleaned);
        if (ev && Number.isFinite(Number(ev.total)) && ev.total > 0) return Math.floor(Number(ev.total));
      }
      const num = parseInt(str, 10);
      return Number.isFinite(num) ? Math.abs(num) : 0;
    }

    function _applyHpAdjustment(mode, rawVal) {
      const val = _parseHpInputAmount(rawVal);
      if (val <= 0) return false;
      const isDmg = mode === 'damage';
      const isTemp = mode === 'temp';
      const undoHint = (typeof window !== 'undefined' && window.innerWidth >= 1024) ? ' (Ctrl+Z to Undo)' : '';
      if (isTemp && _activeEntityId !== 'self') return false;
      if (_activeEntityId !== 'self' && root.CharStore && typeof root.CharStore.dispatch === 'function') {
        const delta = isDmg ? -val : val;
        root.CharStore.dispatch({
          type: 'companion/adjustHp',
          payload: { compId: _activeEntityId, delta },
          meta: { label: `Companion ${isDmg ? 'Damage' : 'Heal'} (${val})`, cloudSync: false }
        });
        if (root.Sheet && root.Sheet.bus && typeof root.Sheet.bus.emit === 'function') {
          root.Sheet.bus.emit(['hp', 'combat'], { source: 'spine:companionHp' });
        }
        if (typeof root.showToast === 'function') root.showToast(`Companion ${isDmg ? '-' : '+'}${val} HP${undoHint}`, 'info');
      } else if (isTemp) {
        if (typeof root.applyHpModalAdjustment === 'function') {
          root.applyHpModalAdjustment('temp', val, 'Temp HP');
        } else if (root.CharStore && typeof root.CharStore.dispatch === 'function') {
          root.CharStore.dispatch({
            type: 'hud/adjustHp',
            payload: { mode: 'temp', amount: val },
            meta: { label: `Set Temp HP (${val})`, cloudSync: true }
          });
          if (root.Sheet && root.Sheet.bus && typeof root.Sheet.bus.emit === 'function') {
            root.Sheet.bus.emit(['hp', 'combat'], { source: 'spine:tempHp' });
          }
        }
        if (typeof root.showToast === 'function') root.showToast(`+${val} Temp HP (highest applies)${undoHint}`, 'info');
      } else if (typeof root.applyHpModalAdjustment === 'function') {
        root.applyHpModalAdjustment(isDmg ? 'damage' : 'heal', val, isDmg ? 'Damage' : 'Healing');
        if (typeof root.showToast === 'function') root.showToast(`${isDmg ? '-' : '+'}${val} HP applied${undoHint}`, 'info');
      }
      return true;
    }

    function _commitHpFromInput(explicitInp) {
      const isMob = typeof window !== 'undefined' && window.innerWidth < 1024;
      const inp = explicitInp || document.getElementById(isMob ? 'calm-mv-hp-input' : 'calm-hp-input') || document.getElementById('calm-hp-input');
      const raw = inp ? inp.value : '';
      const ok = _applyHpAdjustment(_hpMode, raw);
      if (ok && inp) inp.value = '';
      _hpPopoverOpen = false;
      renderSpine();
    }

    root.Actions.register('calm:hp-apply', () => {
      _commitHpFromInput(null);
    });

    root.Actions.register('calm:hp-keydown', (el, _data, ev) => {
      if (!ev) return;
      if (ev.key === 'Enter' || ev.code === 'NumpadEnter') {
        ev.preventDefault();
        ev.stopPropagation();
        _commitHpFromInput(el);
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        _hpPopoverOpen = false;
        renderSpine();
      }
    });

    root.Actions.register('calm:mv-hp-preset', (el, data) => {
      const amt = data && data.amount;
      _hpPopoverOpen = false;
      _applyHpAdjustment(_hpMode, amt);
      renderSpine();
    });

    root.Actions.register('calm:roll-save', (el, data) => {
      if (data && data.saveKey && typeof root.rollSave3D === 'function') {
        root.rollSave3D(data.saveKey);
      }
    });

    root.Actions.register('calm:info', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      _openInfoPopover(el, (data && data.kind) || 'defense', (data && data.key) || 'ac');
    });

    root.Actions.register('calm:spark', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      _openSparkPopover(el, (data && data.key) || 'ac');
    });

    root.Actions.register('calm:def-info', (el, data, ev) => {
      if (ev) ev.stopPropagation();
      _openSpecialDefensePopover(el, (data && data.defId) || '');
    });

    const _dispatchDefenseStrip = (payload) => {
      if (!root.CharStore || typeof root.CharStore.dispatch !== 'function') return;
      root.CharStore.dispatch({ type: 'play/toggleDefenseChip', payload, meta: { label: 'Update Defense Strip', source: 'spine:defenseStrip' } });
      _closePopover();
      _scheduleSpineRender();
      if (root.Sheet && root.Sheet.play && typeof root.Sheet.play.scheduleRender === 'function') {
        root.Sheet.play.scheduleRender();
      }
    };

    root.Actions.register('calm:def-toggle-hide', (_el, data, ev) => {
      if (ev) ev.stopPropagation();
      const chipId = String((data && data.defId) || '').trim();
      if (chipId) _dispatchDefenseStrip({ mode: 'hide', chipId });
    });

    root.Actions.register('calm:def-unhide', (_el, data, ev) => {
      if (ev) ev.stopPropagation();
      const chipId = String((data && data.defId) || '').trim();
      if (chipId) _dispatchDefenseStrip({ mode: 'unhide', chipId });
    });

    root.Actions.register('calm:def-restore-all', (_el, _data, ev) => {
      if (ev) ev.stopPropagation();
      _dispatchDefenseStrip({ mode: 'resetHidden' });
    });

    root.Actions.register('calm:def-unpin', (_el, data, ev) => {
      if (ev) ev.stopPropagation();
      const ruleKey = String((data && data.ruleKey) || '').trim();
      if (ruleKey) _dispatchDefenseStrip({ mode: 'unpin', ruleKey });
    });

    root.Actions.register('calm:pop-close', () => {
      _closePopover();
    });

    function _renderEffectsFlyoutBodyHtml() {
      const { buffs, conditions } = _getActiveEffectsData();
      const condHtml = conditions.length > 0
        ? `<div class="calm-cond-list" style="margin-bottom:8px;">${conditions.map(c => `<span class="calm-cond-chip">⚠ ${_escHtml(c)}</span>`).join('')}</div>`
        : '';
      const buffsHtml = buffs.length > 0
        ? `<div class="calm-buff-list">${buffs.map((b, bIdx) => {
            const bId = (b && b.id !== undefined && b.id !== null) ? String(b.id) : '';
            const bName = (b && (b.name || b.label)) || 'Buff';
            const bDur = (b && (b.durationText || b.duration || '')) || '';
            return `<div class="calm-buff-item"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"><strong>${_escHtml(bName)}</strong></span><div class="calm-buff-right">${bDur ? `<span class="calm-sec-label calm-num">${_escHtml(bDur)}</span>` : ''}<button type="button" class="calm-buff-remove" data-action="calm:remove-buff" data-buff-id="${_escAttr(bId)}" data-buff-name="${_escAttr(bName)}" data-buff-idx="${_escAttr(bIdx)}" title="Cancel ${_escAttr(bName)}" aria-label="Cancel ${_escAttr(bName)}">×</button></div></div>`;
          }).join('')}</div>`
        : '<div>No active buffs.</div>';
      const isCompact = typeof window !== 'undefined' && window.innerWidth < 1024;
      const pinLbl = _rightPinned
        ? (isCompact ? 'Close Logs' : 'Unpin Right')
        : (isCompact ? '📜 Open in Logs' : '📌 Pin to Right');
      const actionsRow = `
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-bottom:8px;">
          <button type="button" class="calm-btn-m" data-action="combat:open-add-buff">+ Add Buff</button>
          <button type="button" class="calm-btn-m" data-action="${_rightPinned ? 'calm:unpin-right' : 'calm:pin-right'}">${pinLbl}</button>
        </div>
      `;
      return actionsRow + condHtml + buffsHtml;
    }

    let _effectsFlyoutAnchor = null;
    root.Actions.register('calm:effects-flyout', (el) => {
      _effectsFlyoutAnchor = el;
      _showPopover(el, 'Active Buffs & Conditions', _renderEffectsFlyoutBodyHtml(), 336, 'effects');
    });

    root.Actions.register('calm:remove-buff', (_el, data) => {
      const doc = _getDoc();
      if (!doc || !Array.isArray(doc.buffs) || !root.CharStore || typeof root.CharStore.dispatch !== 'function') return;
      const bId = String(data?.buffId || '').trim();
      const bName = String(data?.buffName || '').trim();
      let idx = bId ? doc.buffs.findIndex(b => b && String(b.id || '') === bId && b.active !== false) : -1;
      if (idx < 0 && bId) idx = doc.buffs.findIndex(b => b && String(b.id || '') === bId);
      if (idx < 0 && bName) {
        const low = bName.toLowerCase();
        idx = doc.buffs.findIndex(b => b && String(b.name || b.label || '').trim().toLowerCase() === low && b.active !== false);
      }
      if (idx < 0) return;
      const targetB = doc.buffs[idx];
      if (targetB && targetB._outgoingOfferId && typeof root.sendCampaignBuffRevoke === 'function') {
        root.sendCampaignBuffRevoke(targetB._outgoingOfferId, targetB.name);
      }
      const wasActive = targetB && targetB.active !== false;
      const grantedTempHp = (wasActive && typeof root.getBuffGrantedTempHp === 'function')
        ? root.getBuffGrantedTempHp(targetB)
        : (Number(targetB?._tempHpDelta ?? targetB?.grantedTempHp ?? targetB?.ruleFlags?.tempHp) || 0);
      root.CharStore.dispatch({
        type: 'combat/removeBuff',
        payload: { index: idx, id: targetB?.id, name: targetB?.name, grantedTempHp },
        meta: { label: `Cancel Buff: ${targetB?.name || bName || 'Buff'}` }
      });
      if (root.Sheet && root.Sheet.bus && typeof root.Sheet.bus.emit === 'function') {
        root.Sheet.bus.emit(['effects', 'abilities', 'defense', 'combat', 'hp'], { source: 'spine:removeBuff' });
      }
      renderSpine();
      renderRightRail();
      if (_spinePopover && _spinePopover.isOpenKind('effects')) {
        const anchor = _effectsFlyoutAnchor && _effectsFlyoutAnchor.isConnected ? _effectsFlyoutAnchor : document.getElementById('calm-effects-btn');
        if (anchor) _showPopover(anchor, 'Active Buffs & Conditions', _renderEffectsFlyoutBodyHtml(), 336, 'effects');
      }
      if (typeof root.renderAll === 'function') root.renderAll({ allTabs: false, skipRecompute: true });
      if (typeof root.showToast === 'function') {
        root.showToast(`Cancelled buff: ${targetB?.name || bName || 'Buff'} (Ctrl+Z to Undo)`, 'info');
      }
    });

    root.Actions.register('calm:pin-right', () => {
      _rightPinned = true;
      _rightTab = 'live';
      _openedViaDice = false;
      _diceOpen = false;
      _writePinPref(true);
      _syncDatasetFlags();
      _closePopover();
      renderTopbar();
      renderSpine();
    });

    root.Actions.register('calm:unpin-right', () => {
      _rightPinned = false;
      _diceOpen = false;
      _openedViaDice = false;
      _writePinPref(false);
      _syncDatasetFlags();
      _closePopover();
      renderTopbar();
      renderSpine();
    });

    root.Actions.register('calm:live-toggle', () => {
      if (_rightPinned && _rightTab === 'live') {
        _rightPinned = false;
        _diceOpen = false;
        _openedViaDice = false;
        _writePinPref(false);
      } else {
        _rightPinned = true;
        _rightTab = 'live';
        _diceOpen = false;
        _openedViaDice = false;
        _writePinPref(true);
      }
      _syncDatasetFlags();
      _closePopover();
      renderTopbar();
      renderRightRail();
    });

    root.Actions.register('calm:right-tab', (_el, data) => {
      const nextTab = (data && data.tab === 'dice') ? 'dice' : 'live';
      _rightPinned = true;
      _rightTab = nextTab;
      _diceOpen = nextTab === 'dice';
      _openedViaDice = false;
      _writePinPref(true);
      _syncDatasetFlags();
      renderTopbar();
      renderMobileNav();
      renderRightRail();
      if (_diceOpen) _syncDiceDrawerUI();
    });

    root.Actions.register('calm:clear-result', () => {
      _expandedResultStrikes.clear();
      if (root.Sheet && root.Sheet.results && typeof root.Sheet.results.clear === 'function') {
        root.Sheet.results.clear();
      }
    });

    root.Actions.register('calm:toggle-result-sit', (_el, data) => {
      if (!data?.sitKey) return;
      const cb = root.CalmModals && typeof root.CalmModals.getBridge === 'function'
        ? root.CalmModals.getBridge('combat')
        : null;
      if (cb && typeof cb.toggleResultSituationalCondition === 'function') {
        cb.toggleResultSituationalCondition(data.sitKey);
      } else if (typeof root.toggleResultSituationalCondition === 'function') {
        root.toggleResultSituationalCondition(data.sitKey);
      }
    });

    root.Actions.register('calm:toggle-result-strike', (_el, data) => {
      const idx = Number(data && data.strikeIdx);
      if (!Number.isInteger(idx)) return;
      if (_expandedResultStrikes.has(idx)) _expandedResultStrikes.delete(idx);
      else _expandedResultStrikes.add(idx);
      renderRightRail();
    });

    function _syncDiceDrawerUI() {
      if (typeof root.initDiceColor === 'function') root.initDiceColor();
      if (typeof root.renderCustomTemplates === 'function') root.renderCustomTemplates();
      if (typeof root.renderDiceHistory === 'function') root.renderDiceHistory();
    }

    root.Actions.register('calm:set-dice-speed', (_el, data) => {
      const sp = String((data && data.speed) || '1.15');
      if (root.Dice3D) {
        if (sp === 'instant') {
          if (typeof root.Dice3D.setInstantMode === 'function') root.Dice3D.setInstantMode(true);
        } else {
          if (typeof root.Dice3D.setInstantMode === 'function') root.Dice3D.setInstantMode(false);
          if (typeof root.Dice3D.setTimeScale === 'function') root.Dice3D.setTimeScale(parseFloat(sp) || 1.15);
        }
      }
      if (root.CalmModals && typeof root.CalmModals.refreshSettingsModal === 'function') {
        root.CalmModals.refreshSettingsModal();
      }
      if (typeof root.showToast === 'function') {
        root.showToast(sp === 'instant' ? 'Dice Tray: Instant (No 3D)' : `Dice Speed: ${sp}×`, 'info');
      }
    });

    root.Actions.register('calm:init-breakdown', (el, _data, ev) => {
      if (ev) ev.stopPropagation();
      _openInitBreakdownPopover(el);
    });

    root.Actions.register('calm:dice-toggle', () => {
      if (_rightPinned || _diceOpen) {
        _rightPinned = false;
        _diceOpen = false;
        _openedViaDice = false;
        _writePinPref(false);
      } else {
        _openedViaDice = true;
        _rightPinned = true;
        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
          _spineDrawerOpen = false;
        }
        if (!_rightTab) _rightTab = 'live';
        _diceOpen = _rightTab === 'dice';
        _writePinPref(true);
      }
      _syncDatasetFlags();
      renderTopbar();
      renderMobileNav();
      renderRightRail();
      if (_diceOpen) _syncDiceDrawerUI();
    });
  }

  // ---------------------------------------------------------------------------
  // 7. Boot & Lifecycle Hooks
  // ---------------------------------------------------------------------------
  function onTabChanged(tabId) {
    if (!tabId) return;
    if (tabId === 'tab-dice' && _isCalmDesktop()) {
      _diceOpen = true;
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        _spineDrawerOpen = false;
        _rightPinned = true;
        _rightTab = 'dice';
      }
      _syncDatasetFlags();
      renderTopbar();
      renderMobileNav();
      renderRightRail();
      if (typeof root.initDiceColor === 'function') root.initDiceColor();
      if (typeof root.renderCustomTemplates === 'function') root.renderCustomTemplates();
      if (typeof root.renderDiceHistory === 'function') root.renderDiceHistory();
      return;
    }
    const mapped = TAB_TO_LENS[tabId];
    if (mapped) {
      _activeLens = mapped;
      _spineDrawerOpen = false;
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        _rightPinned = false;
        _diceOpen = false;
      }
      _syncDatasetFlags();
      renderTopbar();
      if (mapped === 'play' && root.Sheet && root.Sheet.play) {
        if (typeof root.Sheet.play.activate === 'function') root.Sheet.play.activate();
        else if (typeof root.Sheet.play.scheduleRender === 'function') root.Sheet.play.scheduleRender();
      } else if (mapped === 'prep' && root.Sheet && root.Sheet.prep) {
        if (typeof root.Sheet.prep.activate === 'function') root.Sheet.prep.activate();
        else if (typeof root.Sheet.prep.scheduleRender === 'function') root.Sheet.prep.scheduleRender();
      } else if (mapped === 'gear' && root.Sheet && root.Sheet.gear) {
        if (typeof root.Sheet.gear.activate === 'function') root.Sheet.gear.activate();
        else if (typeof root.Sheet.gear.scheduleRender === 'function') root.Sheet.gear.scheduleRender();
      } else if (mapped === 'build' && root.Sheet && root.Sheet.build) {
        if (typeof root.Sheet.build.activate === 'function') root.Sheet.build.activate();
        else if (typeof root.Sheet.build.scheduleRender === 'function') root.Sheet.build.scheduleRender();
      }
    }
  }

  function _init() {
    if (_booted) return;
    _booted = true;

    _rightPinned = _readPinPref();
    try {
      const savedTab = localStorage.getItem('dnd35_active_tab');
      if (savedTab && TAB_TO_LENS[savedTab]) _activeLens = TAB_TO_LENS[savedTab];
    } catch (err) {
      if (typeof reportError === 'function') reportError('sheet_spine:savedTab', err);
    }

    _syncDatasetFlags();
    _syncOwnership();
    _registerActions();

    if (root.Sheet && root.Sheet.regions) {
      root.Sheet.regions.register('calm.spine', {
        slices: ['hp', 'abilities', 'defense', 'saves', 'effects', '*'],
        render: () => {
          _scheduleSpineRender();
        }
      });
    }

    if (root.Sheet && root.Sheet.regions) {
      root.Sheet.regions.register('calm.topbar-dock', {
        slices: ['result', 'theme'],
        render: () => {
          if (!_isCalmDesktop()) return;
          renderTopbar();
          renderRightRail();
        }
      });
    }

    document.addEventListener('wheel', (ev) => {
      const target = ev.target;
      if (!target || target.id !== 'calm-hp-input') return;
      ev.preventDefault();
      const step = ev.deltaY < 0 ? 1 : -1;
      const cur = parseInt(target.value, 10);
      const next = Math.max(1, (Number.isFinite(cur) ? cur : 0) + step);
      target.value = String(next);
    }, { passive: false });

    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        if (_spineDrawerOpen) { _spineDrawerOpen = false; _syncDatasetFlags(); renderTopbar(); return; }
        if (_hpPopoverOpen) { _hpPopoverOpen = false; renderSpine(); return; }
        if (!_spinePopover) {
          const pop = document.getElementById('calm-popover');
          if (pop && !pop.hidden) { _closePopover(); return; }
        }
        if (_diceOpen || (_rightPinned && typeof window !== 'undefined' && window.innerWidth < 1024)) {
          _diceOpen = false;
          if (typeof window !== 'undefined' && window.innerWidth < 1024) _rightPinned = false;
          _syncDatasetFlags();
          renderTopbar();
          renderRightRail();
          return;
        }
        return;
      }

      if ((ev.key === 'Enter' || ev.code === 'NumpadEnter') && !ev.defaultPrevented && ev.target && (ev.target.id === 'calm-hp-input' || ev.target.id === 'calm-mv-hp-input')) {
        ev.preventDefault();
        _commitHpFromInput(ev.target);
        return;
      }

      if (!_isCalmDesktop()) return;
      const tag = (ev.target && ev.target.tagName || '').toLowerCase();
      if (tag !== 'input' && tag !== 'textarea' && tag !== 'select' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        const lensMap = { '1': 'play', '2': 'prep', '3': 'gear', '4': 'build' };
        if (lensMap[ev.key]) {
          const l = lensMap[ev.key];
          _activeLens = l;
          _syncDatasetFlags();
          renderTopbar();
          if (typeof root.switchTab === 'function') root.switchTab(LENS_TO_TAB[l]);
        }
      }
    });

    window.addEventListener('resize', () => {
      if (typeof window !== 'undefined' && window.innerWidth < 1024 && (_rightPinned || _diceOpen)) {
        _rightPinned = false;
        _diceOpen = false;
        _syncDatasetFlags();
      }
      if (typeof window !== 'undefined' && window.innerWidth >= 1024 && _spineDrawerOpen) {
        _spineDrawerOpen = false;
        _syncDatasetFlags();
      }
      _syncOwnership();
      if (_isCalmDesktop()) {
        _scheduleSpineRender();
      }
    });

    if (root.Sheet && root.Sheet.shell && typeof root.Sheet.shell.onModeChange === 'function') {
      root.Sheet.shell.onModeChange(() => {
        _syncOwnership();
        if (_isCalmDesktop()) {
          renderTopbar();
          renderSpine();
        }
      });
    }

    renderTopbar();
    renderSpine();

    setTimeout(() => {
      _initCenterRuleMaster();
      if (typeof root.initDiceColor === 'function') root.initDiceColor();
      if (root.Sheet && root.Sheet.warmup && typeof root.Sheet.warmup.schedule === 'function') {
        root.Sheet.warmup.schedule(_getDoc());
      }
    }, 450);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', _init);
    } else {
      _init();
    }
  }

  const spineApi = {
    renderTopbar,
    renderSpine,
    renderRightRail,
    onTabChanged
  };

  if (root && root.Sheet) {
    root.Sheet.spine = spineApi;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = spineApi;
  }
})(typeof window !== 'undefined' ? window : globalThis);
