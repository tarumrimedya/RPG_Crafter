/**
 * Joyful-Fermi D&D 3.5e — Character HUD, Cloud Sync, Profile, Race/Size/Deity, NPC Studio & Point Buy
 */
    function getDiceIconSvg(die, cls = "w-4 h-4 inline-block align-middle") {
      const d = String(die || '20').toLowerCase().replace('d', '').trim();
      switch (d) {
        case '4':
          return `<svg class="${cls}" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
            <polygon points="50,10 92,78 12,86" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>
            <polygon points="50,10 54,54 12,86" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
            <polygon points="50,10 92,78 54,54" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
            <polygon points="12,86 54,54 92,78" fill="currentColor" fill-opacity="0.34" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
            <text x="53" y="49" text-anchor="middle" fill="currentColor" font-size="22" font-weight="900" font-family="system-ui, -apple-system, sans-serif">4</text>
          </svg>`;
        case '6':
          return `<svg class="${cls}" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
            <polygon points="50,12 85,31 85,69 50,88 15,69 15,31" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>
            <polygon points="50,12 85,31 50,50 15,31" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
            <polygon points="15,31 50,50 50,88 15,69" fill="currentColor" fill-opacity="0.35" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
            <line x1="50" y1="50" x2="85" y2="69" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="50" y1="50" x2="50" y2="88" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="50" y1="50" x2="15" y2="31" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <text x="32" y="66" text-anchor="middle" fill="currentColor" font-size="24" font-weight="900" font-family="system-ui, -apple-system, sans-serif">6</text>
          </svg>`;
        case '8':
          return `<svg class="${cls}" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
            <polygon points="50,8 86,32 86,68 50,92 14,68 14,32" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>
            <polygon points="50,14 82,65 18,65" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="4.5" stroke-linejoin="round"/>
            <line x1="50" y1="14" x2="50" y2="8" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="18" y1="65" x2="14" y2="68" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="82" y1="65" x2="86" y2="68" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="18" y1="65" x2="14" y2="32" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="82" y1="65" x2="86" y2="32" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="18" y1="65" x2="50" y2="92" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="82" y1="65" x2="50" y2="92" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <text x="50" y="54" text-anchor="middle" fill="currentColor" font-size="24" font-weight="900" font-family="system-ui, -apple-system, sans-serif">8</text>
          </svg>`;
        case '10':
          return `<svg class="${cls}" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
            <polygon points="50,6 86,34 76,76 50,94 24,76 14,34" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>
            <polygon points="50,14 74,44 50,70 26,44" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="4.5" stroke-linejoin="round"/>
            <line x1="50" y1="14" x2="50" y2="6" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="26" y1="44" x2="14" y2="34" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="74" y1="44" x2="86" y2="34" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="26" y1="44" x2="24" y2="76" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="74" y1="44" x2="76" y2="76" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="50" y1="70" x2="50" y2="94" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="50" y1="70" x2="24" y2="76" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="50" y1="70" x2="76" y2="76" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <text x="50" y="49" text-anchor="middle" fill="currentColor" font-size="20" font-weight="900" font-family="system-ui, -apple-system, sans-serif" letter-spacing="-0.5">10</text>
          </svg>`;
        case '12':
          return `<svg class="${cls}" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
            <polygon points="50,6 78,16 94,40 90,70 68,92 32,92 10,70 6,40 22,16" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>
            <polygon points="50,28 73,45 64,72 36,72 27,45" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="4.5" stroke-linejoin="round"/>
            <line x1="50" y1="28" x2="50" y2="6" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="73" y1="45" x2="94" y2="40" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="64" y1="72" x2="68" y2="92" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="36" y1="72" x2="32" y2="92" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="27" y1="45" x2="6" y2="40" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <text x="50" y="58" text-anchor="middle" fill="currentColor" font-size="22" font-weight="900" font-family="system-ui, -apple-system, sans-serif" letter-spacing="-0.5">12</text>
          </svg>`;
        case '100':
          return `<svg class="${cls}" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="50" cy="50" r="44" stroke="currentColor" stroke-width="4.5" fill="currentColor" fill-opacity="0.12"/>
            <circle cx="50" cy="50" r="33" stroke="currentColor" stroke-width="2.5" stroke-dasharray="5 2.5" fill="none" opacity="0.6"/>
            <circle cx="50" cy="50" r="21" stroke="currentColor" stroke-width="3.5" fill="currentColor" fill-opacity="0.3"/>
            <line x1="50" y1="29" x2="50" y2="6" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
            <line x1="60.5" y1="31.8" x2="72" y2="11.9" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
            <line x1="68.2" y1="39.5" x2="88.1" y2="28" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
            <line x1="71" y1="50" x2="94" y2="50" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
            <line x1="68.2" y1="60.5" x2="88.1" y2="72" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
            <line x1="60.5" y1="68.2" x2="72" y2="88.1" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
            <line x1="50" y1="71" x2="50" y2="94" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
            <line x1="39.5" y1="68.2" x2="28" y2="88.1" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
            <line x1="31.8" y1="60.5" x2="11.9" y2="72" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
            <line x1="29" y1="50" x2="6" y2="50" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
            <line x1="31.8" y1="39.5" x2="11.9" y2="28" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
            <line x1="39.5" y1="31.8" x2="28" y2="11.9" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
            <text x="50" y="56" text-anchor="middle" fill="currentColor" font-size="16" font-weight="900" font-family="system-ui, -apple-system, sans-serif" letter-spacing="-0.8">100</text>
          </svg>`;
        case '20':
        default:
          return `<svg class="${cls}" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
            <polygon points="50,4 90,27 90,73 50,96 10,73 10,27" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>
            <polygon points="28,33 72,33 50,73" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="4.5" stroke-linejoin="round"/>
            <line x1="28" y1="33" x2="50" y2="4" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="72" y1="33" x2="50" y2="4" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="28" y1="33" x2="10" y2="27" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="72" y1="33" x2="90" y2="27" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="28" y1="33" x2="10" y2="73" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="72" y1="33" x2="90" y2="73" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="50" y1="73" x2="10" y2="73" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="50" y1="73" x2="90" y2="73" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <line x1="50" y1="73" x2="50" y2="96" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <text x="50" y="58" text-anchor="middle" fill="currentColor" font-size="22" font-weight="900" font-family="system-ui, -apple-system, sans-serif" letter-spacing="-0.5">20</text>
          </svg>`;
      }
    }
    window.getDiceIconSvg = getDiceIconSvg;

    function getD20IconSvg(cls = "w-4 h-4 inline-block align-middle") {
      return getDiceIconSvg(20, cls);
    }
    window.getD20IconSvg = getD20IconSvg;

    function getFormulaDiceIconSvg(formula, cls = "w-4 h-4 inline-block align-middle") {
      const str = String(formula || '').toLowerCase();
      let die = '20';
      if (str.includes('d100') || str.includes('d%')) die = '100';
      else if (str.includes('d12')) die = '12';
      else if (str.includes('d10')) die = '10';
      else if (str.includes('d8')) die = '8';
      else if (str.includes('d6')) die = '6';
      else if (str.includes('d4') || str.includes('d3') || str.includes('d2')) die = '4';
      else if (str.includes('d20')) die = '20';
      return getDiceIconSvg(die, cls);
    }
    window.getFormulaDiceIconSvg = getFormulaDiceIconSvg;

    let character = null;
    try {
      Object.defineProperty(window, 'character', {
        get: () => character,
        set: (v) => {
          character = v;
          if (window.CharStore && typeof window.CharStore._syncExternalCharacterRef === 'function') {
            window.CharStore._syncExternalCharacterRef(v);
          }
        },
        configurable: true
      });
    } catch (e) { reportError('char_hud:defineCharacterGlobal', e); }
    let masterDb = [];
    let _bootAuthPromise = null;
    let _cloudRevalidatedAfterAuth = false;
    let _cloudRevalInFlight = null;
    const _lastCloudSyncDiag = { at: 0, status: 'idle', source: '', localCloudTs: '', localModTs: '', cloudRowTs: '', decision: '', quotaWarn: '', bootPhase: 'init' };
    function _publishCloudSyncDiag() {
      try {
        if (window.SupabaseAuth) window.SupabaseAuth._syncDiag = _lastCloudSyncDiag;
      } catch (_) {}
    }
    try { Object.defineProperty(window, 'masterDb', { get: () => masterDb, set: (v) => { masterDb = v; }, configurable: true }); } catch (e) { reportError('char_hud:defineMasterDbGlobal', e); }

    // =========================================================================
    // DM CANLI SENKRONİZASYON (VIGNETTE FLASH, TOAST & DİNAMİK HP GÜNCELLEMESİ)
    // =========================================================================
    function triggerDamageVignette(type = 'damage') {
      const overlay = document.getElementById('dm-vignette-overlay');
      if (!overlay) return;
      if (type === 'damage') {
        overlay.style.background = 'radial-gradient(circle, transparent 40%, rgba(225, 29, 72, 0.45) 90%), rgba(225, 29, 72, 0.2)';
      } else {
        overlay.style.background = 'radial-gradient(circle, transparent 40%, rgba(16, 185, 129, 0.45) 90%), rgba(16, 185, 129, 0.18)';
      }
      overlay.classList.remove('opacity-0');
      overlay.classList.add('opacity-100');
      setTimeout(() => {
        overlay.classList.remove('opacity-100');
        overlay.classList.add('opacity-0');
      }, 650);
    }
    window.triggerDamageVignette = triggerDamageVignette;

    window.handleIncomingDmHpEvent = function(evt) {
      if (!evt || evt.type !== 'DM_HP_UPDATE') return;
      if (!character) return;

      const urlParams = new URLSearchParams(window.location.search);
      const reqId = urlParams.get('id') || localStorage.getItem('dnd35_active_character_id');
      const myId = character._hubId || character.id || reqId;

      const matchesId = myId && myId === evt.charId;
      const matchesName = character.name && evt.charName && character.name.toLowerCase().trim() === evt.charName.toLowerCase().trim();

      if (!matchesId && !matchesName) return;

      if (!character._hubId && evt.charId) {
        character._hubId = evt.charId;
      }

      // Tekrarlanan paketleri önleme (Timestamp kontrolü)
      if (window._lastHandledDmEventTs && window._lastHandledDmEventTs >= evt.timestamp) {
        return;
      }
      window._lastHandledDmEventTs = evt.timestamp;

      const delta = evt.delta;
      const isDamage = delta < 0;
      const absDelta = Math.abs(delta);

      if (!character.hp) {
        character.hp = { current: evt.currentHp, max: evt.maxHp, temp: evt.tempHp || 0 };
      }
      character.hp.current = evt.currentHp;
      character.hp.temp = evt.tempHp || 0;
      character.hp._lastDmUpdateTs = evt.timestamp;
      character.hp._lastPlayerChangeTs = 0; // DM HP takes precedence

      // Yerel hafızaya kaydet (tekrar buluta fırlatıp döngü oluşturmamak için triggerCloudSync = false)
      saveStateToStorage(false);

      // DOM'u güncelle (renderAll zaten aktif sekme Combat ise renderCombatCockpit'i çağırır)
      if (typeof renderAll === 'function') {
        try { renderAll(); } catch (e) { reportError('char_hud:window.handleIncomingDmHpEvent', e); }
      } else if (typeof renderCombatCockpit === 'function') {
        try { renderCombatCockpit(); } catch (e) { reportError('char_hud:window.handleIncomingDmHpEvent', e); }
      }

      // 1. Ekran Kırmızı / Yeşil Parlama Efekti
      triggerDamageVignette(isDamage ? 'damage' : 'heal');

      // 2. Toast Bildirimi (showDiceTopToast)
      if (typeof showDiceTopToast === 'function') {
        if (isDamage) {
          showDiceTopToast({
            icon: '🩸',
            title: 'DM Applied Damage',
            breakdown: `${absDelta} Damage applied. Remaining HP: ${evt.currentHp}/${evt.maxHp}${evt.tempHp > 0 ? ` (+${evt.tempHp} Temp)` : ''}`,
            total: `-${absDelta} HP`
          });
        } else {
          showDiceTopToast({
            icon: '💚',
            title: 'DM Applied Healing',
            breakdown: `${absDelta} Healing applied. Current HP: ${evt.currentHp}/${evt.maxHp}`,
            total: `+${absDelta} HP`
          });
        }
      }
    };

    // Aynı Cihaz Canlı Senkronizasyon Dinleyicileri (BroadcastChannel & Storage Event)
    let _campaignLiveBc = null;
    try {
      _campaignLiveBc = new BroadcastChannel('dnd35_live_sync');
      _campaignLiveBc.onmessage = (e) => {
        if (!e || !e.data) return;
        if (e.data.type === 'DM_HP_UPDATE') {
          window.handleIncomingDmHpEvent(e.data);
        } else if (e.data.type === 'CAMPAIGN_LIVE_EVENT' && typeof handleCampaignLiveBcMessage === 'function') {
          handleCampaignLiveBcMessage(e.data);
        }
      };
    } catch (e) { reportError('char_hud:liveBc.onmessage', e); }

    window.addEventListener('storage', (e) => {
      if (e.key === 'dnd35_latest_dm_event' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          window.handleIncomingDmHpEvent(parsed);
        } catch (err) { reportError('char_hud:liveBc.onmessage', err); }
      } else if (e.key === 'dnd35_hub_db' && typeof handleCampaignHubDbStorageChange === 'function') {
        handleCampaignHubDbStorageChange();
      } else if (e.key && e.key.startsWith('dnd35_pbo:') && e.newValue && typeof _drainLocalPendingOffers === 'function') {
        _drainLocalPendingOffers();
      }
    });

    window.addEventListener('DOMContentLoaded', async () => {
      // Redirect root (/) without ?id immediately to /hub
      const _urlParams = new URLSearchParams(window.location.search);
      const _hasCharId = _urlParams.get('id');
      const _isRootPath = window.location.pathname === '/' || window.location.pathname === '';
      if (_isRootPath && !_hasCharId) {
        window.location.replace('/hub' + window.location.hash);
        return;
      }

      // 1. Check local character presence — defer 1.43 MB srd_index.json on warm snapshotted characters!
      const hadLocalSavedChar = (() => {
        try { return Boolean(localStorage.getItem('dnd35_character') || localStorage.getItem('dnd35_hub_db')); } catch (_) { return false; }
      })();

      const authPromise = (window.SupabaseAuth && typeof window.SupabaseAuth.requireAuth === 'function')
        ? window.SupabaseAuth.requireAuth().catch(e => { console.warn('Auth check warning:', e); return null; })
        : Promise.resolve(true);
      _bootAuthPromise = authPromise;

      // 2. Load local character data immediately (0ms network wait; self-contained customDb snapshots resolve synchronously)
      _lastCloudSyncDiag.bootPhase = 'loadInitialData';
      _publishCloudSyncDiag();
      try {
        await loadInitialData();
      } catch (err) {
        console.error('loadInitialData failed, attempting fallback to bundled data:', err);
      }
      if (!character && window.BUNDLED_CHARACTER_DATA) {
        character = JSON.parse(JSON.stringify(window.BUNDLED_CHARACTER_DATA));
      }
      if (_unsupportedRulesetLock) {
        _renderUnsupportedRulesetGuard(_unsupportedRulesetLock);
        document.documentElement.dataset.sheetBoot = 'ready';
        return;
      }

      ensureCustomRacesLoaded();
      const syncDefaultRaceTraitsIfEmpty = () => {
        try {
          if (character && character.race && Array.isArray(character.specialAbilities) && character.specialAbilities.length === 0) {
            const raceObj = resolveRaceEntry(character.race);
            if (raceObj && Array.isArray(raceObj.traits) && raceObj.traits.length > 0) {
              raceObj.traits.forEach(t => {
                character.specialAbilities.push({
                  name: `${t.name} (${raceObj.name})`,
                  source: `${raceObj.name} Race`,
                  benefit: t.desc || '',
                  action: 'Passive',
                  duration: 'Continuous',
                  active: true
                });
              });
              if (!character.size && raceObj.size) character.size = raceObj.size;
              if (!character.baseSpeed && raceObj.baseSpeed) character.baseSpeed = raceObj.baseSpeed;
              return true;
            }
          }
        } catch (e) {
          console.warn('Auto race sync warning:', e);
        }
        return false;
      };
      syncDefaultRaceTraitsIfEmpty();


      const comp = window.SrdCompendium;
      const _bootRsId = (window.RulesetRegistry && typeof window.RulesetRegistry.resolveEntityRuleset === 'function'
        ? window.RulesetRegistry.resolveEntityRuleset(character, { allowLegacyDefault: true })
        : null) || 'dnd35';
      const _compRsNeedsSwitch = Boolean(comp && typeof comp.getActiveRuleset === 'function' && comp.getActiveRuleset() !== _bootRsId);
      let hasUnresolvedRefs = true;
      if (hadLocalSavedChar && character && comp && typeof comp.hasUnresolvedBootRefs === 'function') {
        try {
          hasUnresolvedRefs = Boolean(comp.hasUnresolvedBootRefs(character));
        } catch (uErr) {
          console.warn('hasUnresolvedBootRefs warning:', uErr);
          hasUnresolvedRefs = false;
        }
      }
      const isWarmSnapshottedChar = Boolean(
        hadLocalSavedChar &&
        character &&
        comp &&
        typeof comp.hasUnresolvedBootRefs === 'function' &&
        !hasUnresolvedRefs
      );

      if (isWarmSnapshottedChar) {
        if (_compRsNeedsSwitch && typeof comp.initForRuleset === 'function') {
          try { await comp.initForRuleset(_bootRsId, { indexOnly: true }); } catch (e) { console.warn('SrdCompendium ruleset switch warning:', e); }
        }
        // 3A. Warm snapshotted character: 0 KB SRD chunk + 0 KB blocking index parse -> instant ready cockpit!
        try { renderAll(); } catch (e) { console.error('Initial renderAll error:', e); }
        try { restoreActiveTabAndScroll(); } catch (e) { reportError('char_hud:restoreActiveTabAndScroll', e); }
        _lastCloudSyncDiag.bootPhase = 'ready';
        _publishCloudSyncDiag();
        document.documentElement.dataset.sheetBoot = 'ready';

        // Quiet idle check for rare upstream SRD hash updates (0 KB download when hashes match)
        const runQuietReconcile = () => {
          if (!comp || (typeof comp.initForRuleset !== 'function' && typeof comp.initIndex !== 'function') || typeof comp.reconcileCharacterBootData !== 'function') return;
          const idxProm = (typeof comp.initForRuleset === 'function')
            ? comp.initForRuleset(_bootRsId, { indexOnly: true })
            : comp.initIndex();
          idxProm.then(() => comp.reconcileCharacterBootData(character)).then((rec) => {
            if (rec && rec.changed) {
              if (window.CharStore && typeof window.CharStore.recompute === 'function') window.CharStore.recompute();
              renderAll({ skipRecompute: true });
              saveStateToStorage(false);
            }
            // Smart idle warm-up: if this character is a spellcaster and not on data-saver,
            // quietly warm the Spell compendium chunk in a separate idle slice so first picker/cast is instant.
            const saveData = Boolean(navigator.connection && navigator.connection.saveData);
            const sc = character && character.spellcasting;
            const isCaster = Boolean(sc && (
              (Array.isArray(sc.slots) && sc.slots.some(s => (Number(s?.daily) || 0) > 0)) ||
              (Array.isArray(sc.preparedSlots) && sc.preparedSlots.some(s => (Number(s?.daily) || 0) > 0)) ||
              (Array.isArray(sc.divineSlots) && sc.divineSlots.some(s => (Number(s?.daily) || 0) > 0)) ||
              (Array.isArray(sc.knownSpells) && sc.knownSpells.length > 0) ||
              (Array.isArray(sc.preparedSpells) && sc.preparedSpells.length > 0) ||
              (Array.isArray(sc.divineSpells) && sc.divineSpells.length > 0)
            ));
            if (!saveData && isCaster && typeof comp.ensureTypesLoaded === 'function') {
              const warmSpells = () => { comp.ensureTypesLoaded(['Spell']).catch(() => null); };
              if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(warmSpells);
              else setTimeout(warmSpells, 1000);
            }
          }).catch(e => console.warn('Background snapshot reconciliation warning:', e));
        };
        if (typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(runQuietReconcile, { timeout: 6000 });
        } else {
          setTimeout(runQuietReconcile, 4000);
        }
      } else {
        // 3B. Cold / Migration Boot: paint loaded character immediately first so a slow/blocked SRD chunk
        // or IndexedDB call can NEVER strand the screen on Hero Lv 1 + blank workspace!
        if (character) {
          if (window.CharStore && typeof window.CharStore._syncExternalCharacterRef === 'function') {
            window.CharStore._syncExternalCharacterRef(character);
          }
          try { renderAll(); } catch (e) { console.error('Pre-compendium renderAll error:', e); }
          try { restoreActiveTabAndScroll(); } catch (e) { reportError('char_hud:restoreActiveTabAndScroll', e); }
          _lastCloudSyncDiag.bootPhase = 'rendered';
          _publishCloudSyncDiag();
        }
        const _withBootTimeout = (promise, ms) => Promise.race([
          promise,
          new Promise((_, rej) => setTimeout(() => rej(new Error('boot_timeout_' + ms)), ms))
        ]);
        if (comp && (typeof comp.initForRuleset === 'function' || typeof comp.init === 'function')) {
          try {
            const initProm = typeof comp.initForRuleset === 'function'
              ? comp.initForRuleset(_bootRsId, { yieldBetweenChunks: false })
              : comp.init({ yieldBetweenChunks: false });
            await _withBootTimeout(initProm, 8000);
          } catch (e) { console.warn('SrdCompendium init warning:', e); }
        }
        syncDefaultRaceTraitsIfEmpty();
        if (comp && typeof comp.syncCharacterBootSnapshots === 'function' && character) {
          try { comp.syncCharacterBootSnapshots(character); } catch (e) { console.warn('syncCharacterBootSnapshots warning:', e); }
        }
        if (comp && typeof comp.reconcileCharacterBootData === 'function' && character) {
          try { await _withBootTimeout(comp.reconcileCharacterBootData(character), 8000); } catch (_) {}
        }
        let recomputedOk = false;
        if (window.CharStore && typeof window.CharStore.recompute === 'function') {
          try {
            if (typeof window.CharStore._syncExternalCharacterRef === 'function') {
              window.CharStore._syncExternalCharacterRef(character);
            }
            window.CharStore.recompute();
            recomputedOk = true;
          } catch (e) {
            console.warn('Cold boot CharStore recompute warning:', e);
          }
        }
        try { renderAll(recomputedOk ? { skipRecompute: true } : undefined); } catch (e) { console.error('Initial renderAll error:', e); }
        try { restoreActiveTabAndScroll(); } catch (e) { reportError('char_hud:restoreActiveTabAndScroll', e); }
        if (hadLocalSavedChar) saveStateToStorage(false);
        _lastCloudSyncDiag.bootPhase = 'ready';
        _publishCloudSyncDiag();
        document.documentElement.dataset.sheetBoot = 'ready';
      }

      // 5. Verify Auth & Non-Blocking Background Services (deferred past first paint)
      const startBackgroundSync = () => {
        try { initCharacterRealtimeSync(); } catch (e) { reportError('char_hud:liveBc.onmessage', e); }
        initHpLiveSync().catch(e => console.warn('Live Hit Points join notice:', e));
        try { initTabVisibilitySync(); } catch (e) { reportError('char_hud:liveBc.onmessage', e); }
      };
      if (window.SupabaseAuth) {
        const authUser = await authPromise;
        if (!authUser) return;
      }
      if (!_cloudRevalidatedAfterAuth && window.SupabaseAuth && !window.SupabaseAuth.isLocalMode()) {
        revalidateCharacterFromCloudInBackground(_hasCharId || character?.id || null).catch(e => console.warn('Post-auth cloud revalidation notice:', e));
      }
      if (typeof syncRulePackCloudContext === 'function') {
        syncRulePackCloudContext(character?.cloudCampaignId || null, { cloudSync: true });
      }
      if (typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(() => {
          if (typeof window.requestIdleCallback === 'function') {
            window.requestIdleCallback(startBackgroundSync, { timeout: 1200 });
          } else {
            setTimeout(startBackgroundSync, 50);
          }
        });
      } else {
        startBackgroundSync();
      }
    });

    let _geminiVerifiedState = null; // null | 'checking' | 'connected' | 'error' | 'empty'
    let _geminiVerifiedModel = '';

    async function verifySettingsGeminiApiKey(forceRefresh = false) {
      const apiKey = (localStorage.getItem('gemini_api_key') || '').trim();
      const liveBadge = document.getElementById('settings-gemini-live-status');
      const maskedSpan = document.getElementById('settings-masked-key');
      const input = document.getElementById('settings-gemini-api-key');

      const notifyCalmSettings = () => {
        const ae = typeof document !== 'undefined' ? document.activeElement : null;
        if (ae && (
          /^(?:calm-set-(?:api|tavily|ext|pack)-)/.test(ae.id || '') ||
          (typeof ae.closest === 'function' && ae.closest('#calm-modal-settings') && /^(INPUT|TEXTAREA|SELECT)$/i.test(ae.tagName || ''))
        )) {
          return;
        }
        if (window.CalmModals && typeof window.CalmModals.refreshSettingsModal === 'function') {
          window.CalmModals.refreshSettingsModal();
        }
      };

      if (input && document.activeElement !== input) {
        input.value = apiKey;
      }

      if (!apiKey) {
        _geminiVerifiedState = 'empty';
        _geminiVerifiedModel = '';
        if (liveBadge) {
          liveBadge.innerHTML = '<span class="text-amber-400">🟡 No API Key Set</span>';
        }
        if (maskedSpan) {
          maskedSpan.innerHTML = '<span class="text-amber-400">Not Configured (Get Free Key)</span>';
        }
        notifyCalmSettings();
        return false;
      }

      const masked = apiKey.length > 10
        ? (apiKey.substring(0, 6) + '...' + apiKey.substring(apiKey.length - 4))
        : 'AIza...';

      if (!forceRefresh && _geminiVerifiedState === 'connected') {
        if (liveBadge) {
          liveBadge.innerHTML = `<span class="text-emerald-400 font-bold">🟢 Gemini AI Active & Online${_geminiVerifiedModel ? ` (${_geminiVerifiedModel})` : ''}</span>`;
        }
        if (maskedSpan) {
          maskedSpan.innerHTML = `<span class="text-emerald-400 font-bold">🟢 ${masked} (Connected & Active)</span>`;
        }
        notifyCalmSettings();
        return true;
      }

      _geminiVerifiedState = 'checking';
      if (liveBadge) {
        liveBadge.innerHTML = '<span class="text-indigo-400 font-bold">🔄 Checking Connection...</span>';
      }
      if (maskedSpan) {
        maskedSpan.innerHTML = `<span class="text-indigo-300">${masked} (Verifying...)</span>`;
      }
      notifyCalmSettings();

      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = await res.json().catch(() => ({}));
        const liveList = (data.models || [])
          .filter(m => m.supportedGenerationMethods && m.supportedGenerationMethods.includes('generateContent'))
          .map(m => String(m.name || '').replace(/^models\//, ''))
          .filter(Boolean);
        const models = window.RuleMaster
          ? await RuleMaster.getAvailableGeminiModels(apiKey, forceRefresh)
          : liveList;
        _geminiVerifiedState = 'connected';
        _geminiVerifiedModel = (models && models[0]) || liveList[0] || 'Dynamic AI Ready';

        if (liveBadge) {
          liveBadge.innerHTML = `<span class="text-emerald-400 font-bold">🟢 Gemini AI Active & Online (${_geminiVerifiedModel})</span>`;
        }
        if (maskedSpan) {
          maskedSpan.innerHTML = `<span class="text-emerald-400 font-bold">🟢 ${masked} (Connected • ${models.length} Optimized Models Ready)</span>`;
        }
        notifyCalmSettings();
        return true;
      } catch (err) {
        _geminiVerifiedState = 'error';
        _geminiVerifiedModel = '';
        if (liveBadge) {
          liveBadge.innerHTML = '<span class="text-rose-400 font-bold">🔴 Connection Error / Invalid Key</span>';
        }
        if (maskedSpan) {
          maskedSpan.innerHTML = `<span class="text-rose-400 font-bold">🔴 ${masked} (Verification Failed)</span>`;
        }
        notifyCalmSettings();
        return false;
      }
    }

    function createCleanDnd35Character(summary = {}) {
      const rs = (summary && (summary.ruleset ?? summary.rulesetId)) || 'dnd35';
      if (window.RulesetRegistry && typeof window.RulesetRegistry.createCleanCharacter === 'function') {
        return window.RulesetRegistry.createCleanCharacter(summary, rs, {
          defaultSpellcasting: {
            cl: 0,
            ability: 'cha',
            statName: 'CHA',
            slots: []
          },
          defaultSettings: {
            pinDrawerLimit: 5,
            clMode: 'Class Level',
            babSaveSystem: 'standard'
          }
        });
      }
      return Object.assign({ schemaVersion: 3, ruleset: 'dnd35' }, summary);
    }

    const _DISPOSABLE_LS_KEYS = ['dnd_dice_history', 'dnd35_latest_dm_event', 'dnd35_assistant_state'];
    const _DISPOSABLE_LS_PREFIXES = ['dnd35_srd_', 'dnd35_compendium_', 'dnd35_assistant_mru_', 'dnd35_scroll_'];

    function _evictDisposableLocalStorage(activeCharId) {
      try {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k) keys.push(k);
        }
        for (const k of keys) {
          if (_DISPOSABLE_LS_KEYS.includes(k) || _DISPOSABLE_LS_PREFIXES.some(p => k.startsWith(p))) {
            try { localStorage.removeItem(k); } catch (_) {}
          }
        }
      } catch (_) {}
      if (activeCharId) {
        try {
          const keepKey = 'dnd35_char_' + activeCharId;
          const keys = [];
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith('dnd35_char_') && k !== keepKey) keys.push(k);
          }
          for (const k of keys) {
            try { localStorage.removeItem(k); } catch (_) {}
          }
        } catch (_) {}
      }
    }

    function _safeLocalStorageSet(key, value, opts = {}) {
      try {
        localStorage.setItem(key, value);
        if (_lastCloudSyncDiag && _lastCloudSyncDiag.quotaWarn && _lastCloudSyncDiag.quotaWarn.includes(key)) {
          _lastCloudSyncDiag.quotaWarn = '';
          _publishCloudSyncDiag();
        }
        return true;
      } catch (_) {
        _evictDisposableLocalStorage(opts.activeCharId || '');
        try {
          localStorage.setItem(key, value);
          return true;
        } catch (err2) {
          if (_lastCloudSyncDiag) {
            _lastCloudSyncDiag.quotaWarn = 'localStorage quota full (' + key + ')';
            _publishCloudSyncDiag();
          }
          if (opts.removeOnFail) {
            try { localStorage.removeItem(key); } catch (_) {}
          }
          console.warn('localStorage quota exceeded for ' + key + ':', err2);
          return false;
        }
      }
    }

    const _CharSnapshotIdb = (() => {
      const DB_NAME = 'dnd35_char_snapshots_v1';
      const STORE = 'chars';
      let _dbPromise = null;
      const openDb = () => {
        if (typeof indexedDB === 'undefined') return Promise.resolve(null);
        if (_dbPromise) return _dbPromise;
        _dbPromise = new Promise((resolve) => {
          let settled = false;
          const finish = (db) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (!db) _dbPromise = null;
            resolve(db || null);
          };
          const timer = setTimeout(() => finish(null), 3000);
          try {
            const req = indexedDB.open(DB_NAME, 1);
            req.onupgradeneeded = () => {
              const db = req.result;
              if (!db.objectStoreNames.contains(STORE)) {
                db.createObjectStore(STORE, { keyPath: 'id' });
              }
            };
            req.onsuccess = () => finish(req.result);
            req.onerror = () => finish(null);
            req.onblocked = () => finish(null);
          } catch (_) {
            finish(null);
          }
        });
        return _dbPromise;
      };
      return {
        put(charObj) {
          try {
            if (!charObj || !charObj.id || typeof indexedDB === 'undefined') return;
            openDb().then((db) => {
              if (!db) return;
              try {
                const tx = db.transaction(STORE, 'readwrite');
                tx.objectStore(STORE).put({
                  id: String(charObj.id),
                  updatedAt: String(charObj._cloudUpdatedAt || charObj.lastModified || ''),
                  data: charObj
                });
              } catch (_) {}
            }).catch(() => {});
          } catch (_) {}
        },
        get(charId) {
          if (!charId || typeof indexedDB === 'undefined') return Promise.resolve(null);
          return openDb().then((db) => {
            if (!db) return null;
            return new Promise((resolve) => {
              try {
                const tx = db.transaction(STORE, 'readonly');
                const req = tx.objectStore(STORE).get(String(charId));
                req.onsuccess = () => resolve(req.result ? req.result.data : null);
                req.onerror = () => resolve(null);
              } catch (_) {
                resolve(null);
              }
            });
          }).catch(() => null);
        }
      };
    })();

    const CLOUD_SYNC_REV = 2;

    function _parseIsoMs(ts) {
      if (!ts) return 0;
      const ms = new Date(ts).getTime();
      return Number.isFinite(ms) ? ms : 0;
    }

    function _sameIsoTs(a, b) {
      if (!a || !b) return false;
      if (a === b) return true;
      const aMs = _parseIsoMs(a);
      const bMs = _parseIsoMs(b);
      return aMs > 0 && bMs > 0 && aMs === bMs;
    }

    function _evaluateCloudSnapshotSync(localSaved, matchedCloudRowUpdatedAt, cloudFd) {
      const localModTs = _parseIsoMs(localSaved?.lastModified);
      const localCloudTs = _parseIsoMs(localSaved?._cloudUpdatedAt);
      const cloudRowTs = _parseIsoMs(matchedCloudRowUpdatedAt);
      const cloudFdTs = _parseIsoMs(cloudFd?.lastModified);
      const cloudTs = cloudFdTs > 0 ? Math.max(cloudRowTs, cloudFdTs) : cloudRowTs;
      const localTs = Math.max(localModTs, localCloudTs);
      const hasVerifiedSyncRev = Number(localSaved?._cloudSyncRev || 0) >= CLOUD_SYNC_REV;

      const isSameSnapshot = Boolean(
        localSaved && (
          (matchedCloudRowUpdatedAt && hasVerifiedSyncRev && _sameIsoTs(localSaved._cloudUpdatedAt, matchedCloudRowUpdatedAt)) ||
          (!matchedCloudRowUpdatedAt && _sameIsoTs(localSaved.lastModified, cloudFd?.lastModified))
        )
      );
      const hasUnsyncedLocalEdits = Boolean(
        _pendingCloudSync || _cloudSaveTimer || localSaved?._dirtySinceCloudSync === true
      );
      const cloudDiffersFromLastSync = Boolean(
        matchedCloudRowUpdatedAt && (!hasVerifiedSyncRev || !_sameIsoTs(localSaved?._cloudUpdatedAt, matchedCloudRowUpdatedAt))
      );
      const shouldAdoptCloud = Boolean(
        cloudTs > localTs + 500 ||
        (!hasUnsyncedLocalEdits && cloudDiffersFromLastSync)
      );
      const shouldPushLocal = Boolean(
        hasUnsyncedLocalEdits && (!cloudDiffersFromLastSync || localModTs > cloudTs + 1000)
      );
      return { isSameSnapshot, hasUnsyncedLocalEdits, cloudDiffersFromLastSync, shouldAdoptCloud, shouldPushLocal, cloudTs, localTs, localModTs, hasVerifiedSyncRev };
    }

    async function revalidateCharacterFromCloudInBackground(reqId) {
      if (_cloudRevalInFlight) return _cloudRevalInFlight;
      const runReval = async () => {
        if (_bootAuthPromise) {
          try { await _bootAuthPromise; } catch (_) {}
        }
        if (!window.SupabaseAuth || window.SupabaseAuth.isLocalMode()) return false;
        try {
          const explicitId = new URLSearchParams(window.location.search).get('id');
          const isPlaceholderChar = Boolean(
            !character ||
            character.id === 'char_active_player' ||
            ((character.name === 'New Hero' || character.name === 'New Character') &&
              Number(character.level || 1) <= 1 &&
              (!Array.isArray(character.feats) || character.feats.length === 0) &&
              (!Array.isArray(character.levelProgression) || character.levelProgression.length === 0) &&
              (!Array.isArray(character.progression) || character.progression.length === 0))
          );
          const rawTargetId = reqId || explicitId || (character && !isPlaceholderChar ? (character._hubId || character.id) : null) || null;
          const targetId = rawTargetId === 'char_active_player' ? null : rawTargetId;
          const localSavedPre = character || (() => {
            try {
              const raw = localStorage.getItem('dnd35_character');
              return raw ? JSON.parse(raw) : null;
            } catch (e) { return null; }
          })();
          const localLvlPre = localSavedPre ? (Number(localSavedPre.level) || (Array.isArray(localSavedPre.progression) ? localSavedPre.progression.length : 0)) : 0;
          const hasAnyContentPre = Boolean(
            localSavedPre && (
              (Array.isArray(localSavedPre.feats) && localSavedPre.feats.length > 0) ||
              (Array.isArray(localSavedPre.levelProgression) && localSavedPre.levelProgression.length > 0) ||
              (Array.isArray(localSavedPre.progression) && localSavedPre.progression.length > 0) ||
              (Array.isArray(localSavedPre.weapons) && localSavedPre.weapons.length > 0) ||
              (Array.isArray(localSavedPre.inventory) && localSavedPre.inventory.length > 0) ||
              (Array.isArray(localSavedPre.gearPool) && localSavedPre.gearPool.length > 0) ||
              (Array.isArray(localSavedPre.smartNotes) && localSavedPre.smartNotes.length > 0)
            )
          );
          const isLocalEmptyPre = !localSavedPre || !hasAnyContentPre ||
            (!localSavedPre.classes && !localSavedPre.class && localLvlPre <= 1 && (!localSavedPre.feats || localSavedPre.feats.length === 0) && (!localSavedPre.smartNotes || localSavedPre.smartNotes.length === 0));

          const useSingleCharDelta = Boolean(
            targetId &&
            typeof window.SupabaseAuth.fetchUserCharacterMetaById === 'function' &&
            typeof window.SupabaseAuth.fetchUserCharacterById === 'function'
          );

          let matchedCloud = null;
          if (useSingleCharDelta) {
            let metaRes = await window.SupabaseAuth.fetchUserCharacterMetaById(targetId);
            if (metaRes && !metaRes.ok) {
              await new Promise(r => setTimeout(r, 1000));
              metaRes = await window.SupabaseAuth.fetchUserCharacterMetaById(targetId);
            }
            if (!metaRes || !metaRes.ok) {
              if (_lastCloudSyncDiag) {
                _lastCloudSyncDiag.at = Date.now();
                _lastCloudSyncDiag.status = 'error';
                _lastCloudSyncDiag.source = 'single-meta';
                _lastCloudSyncDiag.decision = 'meta_fetch_failed';
              }
              if (typeof window.SupabaseAuth.updateSyncStatusPill === 'function') {
                window.SupabaseAuth.updateSyncStatusPill('error');
              }
              return false;
            }
            if (!metaRes.row) {
              _cloudRevalidatedAfterAuth = true;
              if (_lastCloudSyncDiag) {
                _lastCloudSyncDiag.at = Date.now();
                _lastCloudSyncDiag.status = 'ok';
                _lastCloudSyncDiag.source = 'single-meta';
                _lastCloudSyncDiag.cloudRowTs = '';
                _lastCloudSyncDiag.decision = 'not_in_cloud';
              }
              if (explicitId || (character && !isPlaceholderChar)) return false;
            } else {
              const isSamePre = Boolean(localSavedPre && (localSavedPre.id === metaRes.row.id || localSavedPre._hubId === metaRes.row.id));
              if (_lastCloudSyncDiag) {
                _lastCloudSyncDiag.at = Date.now();
                _lastCloudSyncDiag.source = 'single-meta';
                _lastCloudSyncDiag.localCloudTs = String(localSavedPre?._cloudUpdatedAt || '');
                _lastCloudSyncDiag.localModTs = String(localSavedPre?.lastModified || '');
                _lastCloudSyncDiag.cloudRowTs = String(metaRes.row.updated_at || '');
              }
              if (isSamePre && !isLocalEmptyPre && !localSavedPre?._dirtySinceCloudSync && Number(localSavedPre?._cloudSyncRev || 0) >= CLOUD_SYNC_REV && _sameIsoTs(localSavedPre?._cloudUpdatedAt, metaRes.row.updated_at)) {
                _cloudRevalidatedAfterAuth = true;
                if (_lastCloudSyncDiag) {
                  _lastCloudSyncDiag.status = 'ok';
                  _lastCloudSyncDiag.decision = 'up_to_date_meta';
                }
                if (typeof window.SupabaseAuth.updateSyncStatusPill === 'function') {
                  window.SupabaseAuth.updateSyncStatusPill('cloud_synced');
                }
                return false;
              }
              let rowRes = await window.SupabaseAuth.fetchUserCharacterById(targetId);
              if (rowRes && !rowRes.ok) {
                await new Promise(r => setTimeout(r, 1000));
                rowRes = await window.SupabaseAuth.fetchUserCharacterById(targetId);
              }
              if (!rowRes || !rowRes.ok) {
                if (_lastCloudSyncDiag) {
                  _lastCloudSyncDiag.at = Date.now();
                  _lastCloudSyncDiag.status = 'error';
                  _lastCloudSyncDiag.source = 'single-full';
                  _lastCloudSyncDiag.decision = 'full_fetch_failed';
                }
                if (typeof window.SupabaseAuth.updateSyncStatusPill === 'function') {
                  window.SupabaseAuth.updateSyncStatusPill('error');
                }
                return false;
              }
              matchedCloud = rowRes.row || null;
              _cloudRevalidatedAfterAuth = true;
            }
          }

          if (!matchedCloud) {
            if (useSingleCharDelta && (explicitId || (character && !isPlaceholderChar))) return false;
            const cloudChars = await window.SupabaseAuth.fetchUserCharacters();
            if (!Array.isArray(cloudChars) || cloudChars.length === 0) return false;
            _cloudRevalidatedAfterAuth = true;

            if (reqId && reqId !== 'char_active_player') {
              matchedCloud = cloudChars.find(c => c.id === reqId);
            }
            // The sheet asked for one character (?id=) or already shows one: a cloud row with another id must never
            // replace it. A character that is not uploaded yet stays local. The fallbacks below only pick a character
            // when the sheet has none (or only a blank placeholder) and no id was asked for.
            if (!matchedCloud && (explicitId || (character && !isPlaceholderChar))) return false;
            if (!matchedCloud) {
              const activeId = localStorage.getItem('dnd35_active_character_id');
              if (activeId) {
                matchedCloud = cloudChars.find(c => c.id === activeId);
              }
            }
            if (!matchedCloud) {
              matchedCloud = cloudChars.find(c => !c.is_npc) || cloudChars[0];
            }
          }

          if (!matchedCloud || !matchedCloud.full_data) return false;

          const cloudFd = matchedCloud.full_data;
          cloudFd.id = matchedCloud.id;
          cloudFd._hubId = matchedCloud.id;
          delete cloudFd._dirtySinceCloudSync;

          const localSaved = character || localSavedPre;

          // Protect real character name against accidental 'New Character' placeholder overwrite
          const isSameCharId = Boolean(localSaved && (localSaved.id === matchedCloud.id || localSaved._hubId === matchedCloud.id));
          if ((!cloudFd.name || cloudFd.name === 'New Character') && matchedCloud.name && matchedCloud.name !== 'New Character') {
            cloudFd.name = matchedCloud.name;
          } else if ((!cloudFd.name || cloudFd.name === 'New Character') && isSameCharId && localSaved.name && localSaved.name !== 'New Character') {
            cloudFd.name = localSaved.name;
          }

          const localLvl = localSaved ? (Number(localSaved.level) || (Array.isArray(localSaved.progression) ? localSaved.progression.length : 0)) : 0;
          const hasAnyContent = Boolean(
            localSaved && (
              localSaved._cloudUpdatedAt ||
              (Array.isArray(localSaved.feats) && localSaved.feats.length > 0) ||
              (Array.isArray(localSaved.levelProgression) && localSaved.levelProgression.length > 0) ||
              (Array.isArray(localSaved.progression) && localSaved.progression.length > 0) ||
              (Array.isArray(localSaved.weapons) && localSaved.weapons.length > 0) ||
              (Array.isArray(localSaved.inventory) && localSaved.inventory.length > 0) ||
              (Array.isArray(localSaved.gearPool) && localSaved.gearPool.length > 0) ||
              (Array.isArray(localSaved.smartNotes) && localSaved.smartNotes.length > 0)
            )
          );
          const isLocalEmpty = !localSaved || !hasAnyContent ||
                               (!localSaved.classes && !localSaved.class && localLvl <= 1 && (!localSaved.feats || localSaved.feats.length === 0) && (!localSaved.smartNotes || localSaved.smartNotes.length === 0));

          const syncEval = _evaluateCloudSnapshotSync(isSameCharId ? localSaved : null, matchedCloud.updated_at || '', cloudFd);
          if (_lastCloudSyncDiag) {
            _lastCloudSyncDiag.at = Date.now();
            _lastCloudSyncDiag.status = 'ok';
            _lastCloudSyncDiag.localCloudTs = String(localSaved?._cloudUpdatedAt || '');
            _lastCloudSyncDiag.localModTs = String(localSaved?.lastModified || '');
            _lastCloudSyncDiag.cloudRowTs = String(matchedCloud.updated_at || '');
          }

          if (isSameCharId && syncEval.isSameSnapshot && !isLocalEmpty) {
            if (matchedCloud.updated_at && character && !_sameIsoTs(character._cloudUpdatedAt, matchedCloud.updated_at)) {
              character._cloudUpdatedAt = matchedCloud.updated_at;
              delete character._dirtySinceCloudSync;
              _safeLocalStorageSet('dnd35_character', JSON.stringify(character), { activeCharId: character.id });
            }
            if (_lastCloudSyncDiag) _lastCloudSyncDiag.decision = 'same_snapshot';
            return false;
          }

          // Adopt cloud when local is empty, different ID, cloud timestamp is strictly newer, or local has no unsynced edits and cloud row changed (clock-skew safe)
          const shouldAdoptCloud = isLocalEmpty || !isSameCharId || syncEval.shouldAdoptCloud;

          if (!shouldAdoptCloud) {
            if (isSameCharId && syncEval.shouldPushLocal && character) {
              _pendingCloudSync = true;
              if (_cloudSaveTimer) clearTimeout(_cloudSaveTimer);
              _cloudSaveTimer = setTimeout(_commitCloudSave, 400);
              if (_lastCloudSyncDiag) _lastCloudSyncDiag.decision = 'kept_local_push';
            } else if (_lastCloudSyncDiag) {
              _lastCloudSyncDiag.decision = 'kept_local';
            }
            return false;
          }

          if (matchedCloud.updated_at) {
            cloudFd._cloudUpdatedAt = matchedCloud.updated_at;
            if (!cloudFd.lastModified || new Date(matchedCloud.updated_at).getTime() > new Date(cloudFd.lastModified).getTime()) {
              cloudFd.lastModified = matchedCloud.updated_at;
            }
          }

          const earlyLockInfo = _getUnsupportedRulesetInfo(cloudFd);
          if (earlyLockInfo) {
            character = cloudFd;
          character._cloudSyncRev = CLOUD_SYNC_REV;
            _unsupportedRulesetLock = earlyLockInfo;
            _renderUnsupportedRulesetGuard(earlyLockInfo);
            return false;
          }

          try {
            const hubRawPre = localStorage.getItem('dnd35_hub_db');
            const hubDbPre = hubRawPre ? JSON.parse(hubRawPre) : null;
            const hubCharPre = (hubDbPre?.characters || []).find(c => c.id === matchedCloud.id);
            let splitCharPre = null;
            try {
              const rawSplit = matchedCloud.id ? localStorage.getItem('dnd35_char_' + matchedCloud.id) : null;
              if (rawSplit) splitCharPre = JSON.parse(rawSplit);
            } catch (_) {}
            const hubNotes = hubCharPre?.smartNotes || hubCharPre?.notesList || splitCharPre?.smartNotes || hubCharPre?.fullData?.smartNotes || [];
            const localNotes = (localSaved && (localSaved.id === matchedCloud.id || localSaved._hubId === matchedCloud.id)) ? (localSaved.smartNotes || localSaved.notesList || []) : [];
            const cloudNotes = cloudFd.smartNotes || cloudFd.notesList || [];
            const hubNTs = Number(hubCharPre?._notesUpdatedAt || splitCharPre?._notesUpdatedAt || hubCharPre?.fullData?._notesUpdatedAt || 0);
            const localNTs = Number(localSaved?._notesUpdatedAt || 0);
            const cloudNTs = Number(cloudFd._notesUpdatedAt || 0);
            let bestNotes = cloudNotes;
            let bestNTs = cloudNTs;
            if (hubNTs > bestNTs || (hubNotes.length > bestNotes.length && hubNTs >= bestNTs)) {
              bestNotes = hubNotes;
              bestNTs = hubNTs;
            }
            if (localNTs > bestNTs || (localNotes.length > bestNotes.length && localNTs >= bestNTs)) {
              bestNotes = localNotes;
              bestNTs = localNTs;
            }
            if (Array.isArray(bestNotes) && bestNotes.length > 0) {
              cloudFd.smartNotes = bestNotes;
              cloudFd.notesList = bestNotes;
              if (bestNTs > 0) cloudFd._notesUpdatedAt = bestNTs;
            }
            if (hubDbPre && Array.isArray(hubDbPre.characters)) {
              const hIdx = hubDbPre.characters.findIndex(c => c.id === matchedCloud.id);
              if (hIdx >= 0) {
                delete hubDbPre.characters[hIdx].fullData;
                if (Array.isArray(cloudFd.smartNotes)) {
                  hubDbPre.characters[hIdx].smartNotes = cloudFd.smartNotes;
                  hubDbPre.characters[hIdx].notesList = cloudFd.smartNotes;
                  if (cloudFd._notesUpdatedAt) hubDbPre.characters[hIdx]._notesUpdatedAt = cloudFd._notesUpdatedAt;
                }
                const bestCloudName = (cloudFd.name && cloudFd.name !== 'New Character')
                  ? cloudFd.name
                  : ((matchedCloud.name && matchedCloud.name !== 'New Character') ? matchedCloud.name : (hubDbPre.characters[hIdx].name || cloudFd.name));
                hubDbPre.characters[hIdx].name = bestCloudName;
                if (bestCloudName && (!cloudFd.name || cloudFd.name === 'New Character')) {
                  cloudFd.name = bestCloudName;
                }
                hubDbPre.characters[hIdx].classes = cloudFd.classes || hubDbPre.characters[hIdx].classes;
                hubDbPre.characters[hIdx].level = Number(cloudFd.level) || hubDbPre.characters[hIdx].level;
                hubDbPre.characters[hIdx].maxHp = cloudFd.hp?.max || hubDbPre.characters[hIdx].maxHp;
                hubDbPre.characters[hIdx].currentHp = matchedCloud.current_hp !== undefined ? matchedCloud.current_hp : (cloudFd.hp?.current ?? hubDbPre.characters[hIdx].currentHp);
                hubDbPre.characters[hIdx].tempHp = matchedCloud.temp_hp || 0;
                _safeLocalStorageSet('dnd35_hub_db', JSON.stringify(hubDbPre), { activeCharId: matchedCloud.id });
              }
            }
          } catch (nErr) { reportError('char_hud:revalidateCharacterFromCloudInBackground', nErr); }

          const lockInfo = _getUnsupportedRulesetInfo(cloudFd);
          if (lockInfo) {
            character = cloudFd;
          character._cloudSyncRev = CLOUD_SYNC_REV;
            _unsupportedRulesetLock = lockInfo;
            _renderUnsupportedRulesetGuard(lockInfo);
            return false;
          }
          character = cloudFd;
          character._cloudSyncRev = CLOUD_SYNC_REV;
          if (!character.ruleset) {
            character.ruleset = (window.RulesetRegistry && window.RulesetRegistry.resolveEntityRuleset(character, { allowLegacyDefault: true })) || 'dnd35';
          }
          if (!Array.isArray(character.customDb)) character.customDb = [];
          masterDb = character.customDb;
          if (window.CharStore && typeof window.CharStore._syncExternalCharacterRef === 'function') {
            window.CharStore._syncExternalCharacterRef(character);
          }
          const cloudCharJson = JSON.stringify(character);
          _safeLocalStorageSet('dnd35_character', cloudCharJson, { activeCharId: character.id });
          if (character.id) _safeLocalStorageSet('dnd35_char_' + character.id, cloudCharJson, { activeCharId: character.id, removeOnFail: true });
          try { localStorage.setItem('dnd35_active_character_id', character.id); } catch (_) {}
          if (typeof _CharSnapshotIdb !== 'undefined' && _CharSnapshotIdb) _CharSnapshotIdb.put(character);
          if (_lastCloudSyncDiag) _lastCloudSyncDiag.decision = 'adopted_cloud';
          if (typeof window.SupabaseAuth.updateSyncStatusPill === 'function') {
            window.SupabaseAuth.updateSyncStatusPill('cloud_synced');
          }
          renderAll();
          if (typeof syncRulePackCloudContext === 'function') {
            syncRulePackCloudContext(character?.cloudCampaignId || null, { cloudSync: true });
          }
          return true;
        } catch (cloudErr) {
          console.warn('Background cloud revalidation notice:', cloudErr);
          if (_lastCloudSyncDiag) {
            _lastCloudSyncDiag.at = Date.now();
            _lastCloudSyncDiag.status = 'error';
            _lastCloudSyncDiag.decision = 'exception';
          }
          if (typeof window.SupabaseAuth?.updateSyncStatusPill === 'function') {
            window.SupabaseAuth.updateSyncStatusPill('error');
          }
          return false;
        }
      };

      const p = runReval();
      _publishCloudSyncDiag();
      if (p && typeof p.finally === 'function') {
        _cloudRevalInFlight = p;
        return p.finally(() => {
          _publishCloudSyncDiag();
          if (_cloudRevalInFlight === p) _cloudRevalInFlight = null;
        });
      }
      return p;
    }

    let _unsupportedRulesetLock = null;

    function _getUnsupportedRulesetInfo(doc) {
      if (!doc || typeof doc !== 'object') return null;
      const reg = window.RulesetRegistry;
      const rs = (reg && typeof reg.resolveEntityRuleset === 'function')
        ? reg.resolveEntityRuleset(doc, { allowLegacyDefault: true })
        : String(doc.ruleset || 'dnd35').trim().toLowerCase();
      if (rs && (!reg || typeof reg.isActive !== 'function' || reg.isActive(rs))) {
        return null;
      }
      const m = (reg && typeof reg.getManifest === 'function' && rs) ? reg.getManifest(rs) : null;
      return {
        ruleset: String(doc.ruleset || rs || 'unknown'),
        rulesetLabel: (m && m.name) ? m.name : String(doc.ruleset || rs || 'Unknown System'),
        charName: String(doc.name || 'Character')
      };
    }

    function _renderUnsupportedRulesetGuard(info) {
      if (typeof document === 'undefined' || !document.body) return;
      const esc = (window.UI && typeof window.UI.escapeHtml === 'function')
        ? window.UI.escapeHtml
        : (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      let el = document.getElementById('unsupported-ruleset-guard');
      if (!el) {
        el = document.createElement('div');
        el.id = 'unsupported-ruleset-guard';
        el.setAttribute('role', 'alertdialog');
        el.setAttribute('aria-modal', 'true');
        el.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(10,15,28,0.94);display:flex;align-items:center;justify-content:center;padding:20px;color:#e2e8f0;font-family:Inter,system-ui,sans-serif;';
        document.body.appendChild(el);
      }
      el.innerHTML = `<div style="max-width:460px;width:100%;background:#131d33;border:1px solid #334155;border-radius:14px;padding:24px;box-shadow:0 20px 50px rgba(0,0,0,0.6);display:flex;flex-direction:column;gap:12px;">
        <div style="font-size:16px;font-weight:800;color:#f8fafc;">Game System Not Yet Supported</div>
        <div style="font-size:13px;line-height:1.5;color:#cbd5e1;">
          <strong>${esc(info.charName)}</strong> uses the <strong>${esc(info.rulesetLabel)}</strong> ruleset, which is not active in this sheet yet.
          To protect your character data from accidental 3.5e recalculation, editing and auto-saving have been locked.
        </div>
        <div style="display:flex;justify-content:flex-end;gap:10px;padding-top:8px;">
          <a href="hub.html" style="display:inline-flex;align-items:center;justify-content:center;padding:9px 16px;border-radius:10px;background:#4f46e5;color:#ffffff;font-size:12.5px;font-weight:700;text-decoration:none;">Return to Hub</a>
        </div>
      </div>`;
    }

    function syncCharacterDisabledBooks(doc = character) {
      if (window.SrdCompendium && typeof window.SrdCompendium.setDisabledBooks === 'function') {
        const list = Array.isArray(doc?.settings?.disabledBooks) ? doc.settings.disabledBooks : [];
        window.SrdCompendium.setDisabledBooks(list);
      }
    }

    async function loadInitialData() {
      // Single-pass Local-First Hydration: read dnd35_hub_db and dnd35_character at most once
      let loadedFromHub = false;
      const urlParams = new URLSearchParams(window.location.search);
      const queryId = urlParams.get('id');
      const reqId = queryId || localStorage.getItem('dnd35_active_character_id');

      let hubDb = null;
      try {
        const hubRaw = localStorage.getItem('dnd35_hub_db');
        if (hubRaw) hubDb = JSON.parse(hubRaw);
      } catch (e) {
        console.warn('Hub DB parse notice:', e);
      }

      let parsedSaved = null;
      try {
        const savedChar = localStorage.getItem('dnd35_character');
        if (savedChar) parsedSaved = JSON.parse(savedChar);
      } catch (e) { reportError('char_hud:loadInitialData', e); }

      // 1. Fast Local Hydration from Hub DB or dnd35_character (<2ms, zero network wait)
      try {
        if (reqId && hubDb && Array.isArray(hubDb.characters)) {
          const found = hubDb.characters.find(c => c.id === reqId);
          if (found) {
            let foundData = null;
            try {
              const splitRaw = localStorage.getItem('dnd35_char_' + reqId);
              if (splitRaw) foundData = JSON.parse(splitRaw);
            } catch (_) {}
            if (!foundData && found.fullData) foundData = found.fullData;
            if (!foundData && parsedSaved && (parsedSaved.id === reqId || parsedSaved._hubId === reqId)) {
              foundData = parsedSaved;
            }
            const isEmptyOrCorruptLocal = (obj) => {
              if (!obj || typeof obj !== 'object') return true;
              const hasName = Boolean(String(obj.name || '').trim());
              const hasClasses = Boolean(String(obj.classes || obj.class || '').trim());
              const hasAbilities = Boolean(obj.abilities && typeof obj.abilities === 'object' && Object.keys(obj.abilities).length > 0);
              const hasFeats = Array.isArray(obj.feats) && obj.feats.length > 0;
              const hasProg = (Array.isArray(obj.levelProgression) && obj.levelProgression.length > 0) || (Array.isArray(obj.progression) && obj.progression.length > 0);
              return !hasName && !hasClasses && !hasAbilities && !hasFeats && !hasProg;
            };
            const isCloudBoot = Boolean(window.SupabaseAuth && !window.SupabaseAuth.isLocalMode());
            if (isCloudBoot && isEmptyOrCorruptLocal(foundData)) {
              foundData = null;
            }
            if (foundData) {
              const foundTs = Math.max(
                foundData.lastModified ? new Date(foundData.lastModified).getTime() : 0,
                foundData._cloudUpdatedAt ? new Date(foundData._cloudUpdatedAt).getTime() : 0
              );
              const savedMatchesReq = Boolean(parsedSaved && (parsedSaved.id === reqId || parsedSaved._hubId === reqId));
              const savedTs = savedMatchesReq ? Math.max(
                parsedSaved.lastModified ? new Date(parsedSaved.lastModified).getTime() : 0,
                parsedSaved._cloudUpdatedAt ? new Date(parsedSaved._cloudUpdatedAt).getTime() : 0
              ) : 0;
              if (savedMatchesReq && savedTs > foundTs) {
                foundData = parsedSaved;
              }
              character = foundData;
              character._hubId = reqId;
              const isFoundDefaultName = !found.name || found.name === 'New Character';
              const isCharRealName = Boolean(character.name && character.name !== 'New Character');
              if (isFoundDefaultName && isCharRealName) {
                found.name = character.name;
              } else if (found.name && !isFoundDefaultName && character.name !== found.name) {
                character.name = found.name;
              }
              if (found.isNpc !== undefined && character.isNpc === undefined) {
                character.isNpc = found.isNpc;
              }
              if (found.campaignId !== undefined) {
                character.campaignId = found.campaignId;
              }
              if (found.cr && !character.cr) character.cr = found.cr;
              if (!Array.isArray(character.levelProgression) || character.levelProgression.length === 0) {
                if (Array.isArray(found.levelProgression) && found.levelProgression.length > 0) {
                  character.levelProgression = found.levelProgression;
                } else if (Array.isArray(character.progression) && character.progression.length > 0) {
                  character.levelProgression = character.progression;
                } else if (Array.isArray(found.progression) && found.progression.length > 0) {
                  character.levelProgression = found.progression;
                }
              }
              if (!Array.isArray(character.feats) || character.feats.length === 0) {
                if (Array.isArray(found.feats)) character.feats = found.feats;
              }
              if (!Array.isArray(character.specialAbilities) || character.specialAbilities.length === 0) {
                if (Array.isArray(found.specialAbilities)) character.specialAbilities = found.specialAbilities;
              }
              if (!Array.isArray(character.spells) || character.spells.length === 0) {
                if (Array.isArray(found.spells)) character.spells = found.spells;
                else if (Array.isArray(character.spellcasting?.knownSpells)) character.spells = character.spellcasting.knownSpells;
              }
              if (found.spellcasting && (!character.spellcasting || !character.spellcasting.cl)) {
                character.spellcasting = Object.assign({}, found.spellcasting, character.spellcasting || {});
              }
              if (character.spellcasting && (!character.spellcasting.knownSpells || character.spellcasting.knownSpells.length === 0)) {
                if (Array.isArray(character.spells) && character.spells.length > 0) {
                  character.spellcasting.knownSpells = character.spells;
                }
              }
              if (found.currentHp !== undefined) {
                if (!character.hp) character.hp = {};
                const hubHpTs = Number(found.lastHpUpdateTs) || 0;
                const playerHpTs = Number(character.hp._lastPlayerChangeTs) || 0;
                if (hubHpTs >= playerHpTs) {
                  character.hp.current = found.currentHp;
                  character.hp.max = found.maxHp || character.hp.max || 10;
                  character.hp.temp = found.tempHp || 0;
                  character.hp._lastDmUpdateTs = hubHpTs;
                }
              }
              loadedFromHub = true;
            } else {
              const isCloudMode = Boolean(window.SupabaseAuth && !window.SupabaseAuth.isLocalMode());
              if (isCloudMode) {
                character = null;
                loadedFromHub = false;
              } else {
                character = createCleanDnd35Character(found);
                character._hubId = reqId;
                _safeLocalStorageSet('dnd35_char_' + reqId, JSON.stringify(character), { activeCharId: reqId, removeOnFail: true });
                delete found.fullData;
                _safeLocalStorageSet('dnd35_hub_db', JSON.stringify(hubDb), { activeCharId: reqId });
                loadedFromHub = true;
              }
            }
          }
        }
      } catch (err) {
        console.warn('Hub character load notice:', err);
      }

      if (!loadedFromHub) {
        const isCloudBoot = Boolean(window.SupabaseAuth && !window.SupabaseAuth.isLocalMode());
        const isSavedCorrupt = Boolean(
          parsedSaved && typeof parsedSaved === 'object' &&
          !String(parsedSaved.name || '').trim() &&
          !String(parsedSaved.classes || parsedSaved.class || '').trim() &&
          !(parsedSaved.abilities && typeof parsedSaved.abilities === 'object' && Object.keys(parsedSaved.abilities).length > 0) &&
          !(Array.isArray(parsedSaved.feats) && parsedSaved.feats.length > 0) &&
          !(Array.isArray(parsedSaved.levelProgression) && parsedSaved.levelProgression.length > 0) &&
          !(Array.isArray(parsedSaved.progression) && parsedSaved.progression.length > 0)
        );
        if (queryId && parsedSaved && parsedSaved.id !== queryId && parsedSaved._hubId !== queryId) {
          // Do not immediately overwrite with a blank 'New Character' before giving Cloud a chance to hydrate queryId
          character = null;
        } else if (isCloudBoot && isSavedCorrupt) {
          character = null;
        } else if (parsedSaved) {
          character = parsedSaved;
        }
      }

      // If local storage did not have the requested character, await cloud once (with timeout guard); otherwise revalidate non-blocking during idle
      if (!character && window.SupabaseAuth && !window.SupabaseAuth.isLocalMode()) {
        try {
          await Promise.race([
            revalidateCharacterFromCloudInBackground(reqId),
            new Promise((r) => setTimeout(r, 10000))
          ]);
        } catch (revalErr) {
          console.warn('Initial cloud hydration warning:', revalErr);
        }
      } else if (window.SupabaseAuth && !window.SupabaseAuth.isLocalMode()) {
        const runCloudReval = () => { revalidateCharacterFromCloudInBackground(reqId); };
        if (typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(runCloudReval, { timeout: 2500 });
        } else {
          setTimeout(runCloudReval, 800);
        }
      }

      if (!character && queryId) {
        character = createCleanDnd35Character({ id: queryId, name: 'New Character' });
        character._hubId = queryId;
      }

      // Reconcile HP with already-parsed Hub DB if available
      try {
        if (hubDb && Array.isArray(hubDb.characters) && character) {
          const myHubId = character._hubId || character.id;
          const myName = (character.name || '').trim().toLowerCase();
          const hubMatch = hubDb.characters.find(c => (myHubId && c.id === myHubId) || (myName && (c.name || '').trim().toLowerCase() === myName));
          if (hubMatch) {
            if (!character._hubId && hubMatch.id) character._hubId = hubMatch.id;
            const hubHpTs = Number(hubMatch.lastHpUpdateTs) || 0;
            const playerHpTs = Number(character.hp?._lastPlayerChangeTs) || 0;
            if (hubHpTs >= playerHpTs && hubMatch.currentHp !== undefined) {
              if (!character.hp) character.hp = {};
              character.hp.current = hubMatch.currentHp;
              character.hp.max = hubMatch.maxHp || character.hp.max || 10;
              character.hp.temp = hubMatch.tempHp || 0;
              character.hp._lastDmUpdateTs = hubHpTs;
            }
            if (window.HubNotes && typeof window.HubNotes.getActiveNotesTarget === 'function') {
              window.HubNotes.getActiveNotesTarget();
            }
          }
        }
      } catch (reconErr) {
        console.warn('HP reconciliation warning:', reconErr);
      }

      // Guard unsupported / inactive rulesets BEFORE any 3.5e migration, recalculation, or snapshot write
      if (character) {
        const lockInfo = _getUnsupportedRulesetInfo(character);
        if (lockInfo) {
          _unsupportedRulesetLock = lockInfo;
          _renderUnsupportedRulesetGuard(lockInfo);
          return;
        }
        _unsupportedRulesetLock = null;
        if (!character.ruleset) {
          character.ruleset = (window.RulesetRegistry && typeof window.RulesetRegistry.resolveEntityRuleset === 'function'
            ? window.RulesetRegistry.resolveEntityRuleset(character, { allowLegacyDefault: true })
            : null) || 'dnd35';
        }
      }

      // Initialize pure V3 character shell when opening sheet directly with empty storage
      try {
        bindMasterDbToLoadedCharacter();
        if (!character) {
          character = {
            schemaVersion: 3,
            ruleset: 'dnd35',
            id: 'char_active_player',
            _hubId: 'char_active_player',
            name: 'New Hero',
            race: 'Human',
            classes: 'Fighter 1',
            level: 1,
            bab: 1,
            baseSpeed: 30,
            abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
            hp: { current: 10, max: 10, temp: 0 },
            ac: { total: 10, touch: 10, flatFooted: 10 },
            baseSaves: { fort: 2, ref: 0, will: 0 },
            saves: { fort: { total: 2 }, ref: { total: 0 }, will: { total: 0 } },
            feats: [],
            buffs: [],
            weapons: [],
            inventory: [],
            gearPool: [],
            bodySlots: _defaultBodySlotsForRuleset('dnd35'),
            tomeOfBattle: { stances: [], readiedManeuvers: [] },
            periodicHpEffects: [],
            combatPins: { offense_melee: [], offense_ranged: [], offense_spell: [], spell_control: [], spell_support: [], defense: [] },
            weaponAttackProfiles: {},
            customEntries: {},
            customDb: []
          };
          bindMasterDbToLoadedCharacter();
          if (!window.SupabaseAuth || window.SupabaseAuth.isLocalMode()) {
            saveStateToStorage(false, true);
          }
        } else {
          let updated = false;
          if (!character.bodySlots) {
            character.bodySlots = _defaultBodySlotsForRuleset(character?.ruleset);
            updated = true;
          }
          if (!Array.isArray(character.gearPool)) {
            character.gearPool = [];
            updated = true;
          }
          if (!Array.isArray(character.inventory)) {
            character.inventory = [];
            updated = true;
          }
          if (!character.tomeOfBattle) {
            character.tomeOfBattle = { stances: [], readiedManeuvers: [] };
            updated = true;
          }
          if (character && !Array.isArray(character.periodicHpEffects)) {
            character.periodicHpEffects = [];
          }
          if (typeof ensureAllSkills === 'function') {
            ensureAllSkills(character);
          }
          if (typeof normalizeCharacterSpellcasting === 'function') {
            normalizeCharacterSpellcasting(character);
          }
          if (!character.combatPins || (!character.combatPins.offense_melee && !character.combatPins.offense)) {
            character.combatPins = { offense_melee: [], offense_ranged: [], offense_spell: [], spell_control: [], spell_support: [], defense: [] };
            updated = true;
          }
          if (!character.weaponAttackProfiles) {
            character.weaponAttackProfiles = {};
            updated = true;
          }
          if (!character.tactical) {
            character.tactical = {
              powerAttack: 0, flanking: false, charge: false, higherGround: false, combatExpertise: 0, fightingDefensively: false, totalDefense: false, shieldBlockActive: false, round: 1
            };
            updated = true;
          }
          if (character.tactical && character.tactical.round === undefined) {
            character.tactical.round = 1;
            updated = true;
          }
          if (!character.settings) character.settings = {};
          if (!character.settings.pinDrawerLimit) {
            character.settings.pinDrawerLimit = 5;
            updated = true;
          }
          if (window.SchemaMigrator && typeof window.SchemaMigrator.upgradeCharacterToV3 === 'function' && character.schemaVersion !== 3) {
            character = window.SchemaMigrator.upgradeCharacterToV3(character);
            bindMasterDbToLoadedCharacter();
            updated = true;
          }
          if (updated) saveStateToStorage(false);
        }
      } catch (e) {
        console.error('Error hydrating character defaults:', e);
      }

      // 2. Load Character-Scoped Custom DB (character.customDb <-> masterDb)
      if (character) {
        if (!Array.isArray(character.customDb)) {
          character.customDb = [];
        }
        try {
          let rawList = character.customDb.filter(m => m && typeof m === 'object' && m.name);
          rawList = rawList.map(item => {
            if (item.name) item.name = sanitizeMojibakeString(item.name);
            if (item.parent) item.parent = sanitizeMojibakeString(item.parent);
            if (item.benefit) item.benefit = sanitizeMojibakeString(item.benefit);
            if (item.description) item.description = sanitizeMojibakeString(item.description);
            return item;
          });
          if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.normalizeDatabaseList === 'function') {
            rawList = RuleMaster.normalizeDatabaseList(rawList);
          } else if (window.SchemaMigrator && typeof window.SchemaMigrator.migrateMasterDbEntryToV2 === 'function') {
            rawList = rawList.map(m => window.SchemaMigrator.migrateMasterDbEntryToV2(m));
          }
          const seen = new Set();
          const deduped = [];
          rawList.forEach(item => {
            if (!item || !item.name) return;
            const k = String(item.id || item.name || '').toLowerCase().trim();
            if (seen.has(k)) return;
            seen.add(k);
            if ((item.type === 'Spell' || (item.category || '').includes('Spell')) && item.level === undefined) {
              if (Array.isArray(item.tags) && item.tags.some(t => String(t).toLowerCase() === 'cantrip')) {
                item.level = 0;
              }
            }
            deduped.push(item);
          });
          character.customDb = deduped;
        } catch (syncErr) {
          console.warn('Canonical V2 character.customDb sync warning:', syncErr);
        }
        masterDb = character.customDb;
      } else {
        masterDb = [];
      }
      window.CORE_SPELLS_AND_MANEUVERS_35E = [];

      if (typeof syncCustomClassesToRuleEngine === 'function') {
        syncCustomClassesToRuleEngine();
      }
      syncCharacterDisabledBooks(character);

      // Enforce D&D 3.5e RAW slot integrity & V2 gearPool/ability sanitization on loaded character
      if (typeof SchemaMigrator !== 'undefined' && typeof SchemaMigrator.sanitizeCharacterAbilitiesAndPool === 'function' && character) {
        SchemaMigrator.sanitizeCharacterAbilitiesAndPool(character);
      }
      if (typeof sanitizeBodySlots === 'function' && character) {
        if (sanitizeBodySlots(character)) {
          saveStateToStorage(false);
        }
      }

      // Multi-User Cloud Campaign Integration
      if (typeof updateCampaignNavButton === 'function') {
        updateCampaignNavButton();
      }
      const urlCode = new URLSearchParams(window.location.search).get('code');
      if (urlCode && typeof openJoinCampaignModal === 'function') {
        setTimeout(() => {
          openJoinCampaignModal(urlCode.toUpperCase().trim());
        }, 500);
      }
      if (character?.cloudCampaignId && typeof initCampaignRealtimeListener === 'function') {
        initCampaignRealtimeListener(character.cloudCampaignId);
        initCampaignDbSync(character.cloudCampaignId, 'load');
      }
      if (typeof syncRulePackCloudContext === 'function') {
        syncRulePackCloudContext(character?.cloudCampaignId || null, { cloudSync: false });
      }
    }

    let _storageSaveTimer = null;
    let _cloudSaveTimer = null;
    let _pendingCloudSync = false;
    let _storagePending = false;
    let _storageDeferStart = 0;

    function _commitLocalStorageSave() {
      if (_storageSaveTimer) {
        clearTimeout(_storageSaveTimer);
        _storageSaveTimer = null;
      }
      _storagePending = false;
      _storageDeferStart = 0;
      if (!character || _unsupportedRulesetLock) return;
      if (window.SrdCompendium && typeof window.SrdCompendium.syncCharacterBootSnapshots === 'function') {
        try { window.SrdCompendium.syncCharacterBootSnapshots(character); } catch (_) {}
      }
      // Phase P6 (#13): Persist lightweight derived companionSummary snapshot (HP stays live on companions[i].currentHp)
      try {
        const rawComps = Array.isArray(character.companions) && character.companions.length > 0
          ? character.companions
          : (character.activeCompanion ? [character.activeCompanion] : []);
        if (rawComps.length > 0 && window.RuleEngine && typeof window.RuleEngine.calculateCompanionStats === 'function') {
          character.companionSummary = rawComps.filter(c => c && c.baseMonsterId).map(c => {
            const st = window.RuleEngine.calculateCompanionStats(character, c);
            if (!st) return null;
            return {
              id: c.id || '',
              name: c.name || st.baseName || 'Companion',
              baseName: st.baseName || '',
              type: c.type || st.type || 'companion',
              totalHd: Number(st.totalHd) || 1,
              size: st.size || 'Medium',
              maxHp: Number(st.hp?.max) || 10,
              acTotal: Number(st.ac?.total) || 10,
              acTouch: Number(st.ac?.touch) || 10,
              acFlatFooted: Number(st.ac?.flatFooted) || 10,
              saves: {
                fort: Number(st.saves?.fort) || 0,
                ref: Number(st.saves?.ref) || 0,
                will: Number(st.saves?.will) || 0
              },
              speedLand: Number(st.speed?.land) || 30,
              bab: Number(st.bab) || 0,
              initBonus: Number(st.abilityMods?.dex) || 0,
              attacks: Array.isArray(st.attacks) ? st.attacks.map(a => ({
                name: a.name,
                count: Number(a.count) || 1,
                attackBonus: Number(a.attackBonus) || 0,
                damageDice: a.damageDice || '1d4',
                damageBonus: Number(a.damageBonus) || 0,
                formattedAttack: a.formattedAttack || '+0',
                formattedDamage: a.formattedDamage || '1d4'
              })) : []
            };
          }).filter(Boolean);
        } else {
          character.companionSummary = [];
        }
      } catch (compSumErr) {
        console.warn('companionSummary snapshot warning:', compSumErr);
      }

      // Update DM HP & Notes reconciliation from lightweight hubDb index before single serialization
      let hubDb = null;
      let hubIdx = -1;
      let resolvedCharId = character._hubId || character.id || null;
      try {
        const hubRaw = localStorage.getItem('dnd35_hub_db');
        if (hubRaw) {
          hubDb = JSON.parse(hubRaw);
          const urlParams = new URLSearchParams(window.location.search);
          const requestedId = urlParams.get('id') || localStorage.getItem('dnd35_active_character_id');
          if (!resolvedCharId) resolvedCharId = requestedId;
          const charName = (character.name || '').trim().toLowerCase();
          if (Array.isArray(hubDb.characters)) {
            hubIdx = resolvedCharId ? hubDb.characters.findIndex(c => c.id === resolvedCharId) : -1;
            if (hubIdx < 0 && charName) {
              hubIdx = hubDb.characters.findIndex(c => (c.name || '').trim().toLowerCase() === charName);
            }
            if (hubIdx >= 0) {
              if (character._hubId && hubDb.characters[hubIdx].id && character._hubId !== hubDb.characters[hubIdx].id) {
                console.warn(`saveStateToStorage guard: character._hubId (${character._hubId}) !== summary.id (${hubDb.characters[hubIdx].id}). Aborting hub overwrite.`);
                hubIdx = -1;
              } else {
                const hubChar = hubDb.characters[hubIdx];
                if (!resolvedCharId && hubChar.id) resolvedCharId = hubChar.id;
                const hubHpTs = Number(hubChar.lastHpUpdateTs) || 0;
                const playerHpTs = Number(character.hp?._lastPlayerChangeTs) || 0;
                const localHpTs = Math.max(playerHpTs, Number(character.hp?._lastDmUpdateTs) || 0);
                if (localHpTs > hubHpTs) {
                  hubChar.currentHp = character.hp?.current ?? hubChar.currentHp;
                  hubChar.tempHp = character.hp?.temp ?? 0;
                  hubChar.lastHpUpdateTs = localHpTs;
                } else if (hubHpTs > 0 && hubChar.currentHp !== undefined) {
                  character.hp.current = hubChar.currentHp;
                  character.hp.temp = hubChar.tempHp || 0;
                  character.hp._lastDmUpdateTs = hubHpTs;
                }
                const hubNotesTs = Number(hubChar._notesUpdatedAt || hubChar.fullData?._notesUpdatedAt || 0);
                const charNotesTs = Number(character._notesUpdatedAt || 0);
                if (hubNotesTs > charNotesTs && Array.isArray(hubChar.smartNotes)) {
                  character.smartNotes = hubChar.smartNotes;
                  character.notesList = hubChar.smartNotes;
                  character.notes = hubChar.notes || '';
                  character._notesUpdatedAt = hubNotesTs;
                } else if (Array.isArray(character.smartNotes) || Array.isArray(character.notesList)) {
                  const syncedNotes = character.smartNotes || character.notesList || [];
                  hubChar.smartNotes = syncedNotes;
                  hubChar.notesList = syncedNotes;
                  hubChar.notes = character.notes || '';
                  if (charNotesTs > 0) hubChar._notesUpdatedAt = charNotesTs;
                }
              }
            }
          }
        }
      } catch (preHubErr) {
        console.warn('Hub pre-sync warning:', preHubErr);
      }

      // Single serialization reused for dnd35_character AND per-character dnd35_char_<id>
      try {
        const charJson = JSON.stringify(character);
        _safeLocalStorageSet('dnd35_character', charJson, { activeCharId: resolvedCharId });
        if (resolvedCharId) {
          _safeLocalStorageSet('dnd35_char_' + resolvedCharId, charJson, { activeCharId: resolvedCharId, removeOnFail: true });
        }
        if (typeof _CharSnapshotIdb !== 'undefined' && _CharSnapshotIdb) _CharSnapshotIdb.put(character);
      } catch (e) {
        console.warn('dnd35_character save warning:', e);
      }

      // Persist lightweight summary index back to dnd35_hub_db (NO inline fullData)
      try {
        if (hubDb && hubIdx >= 0 && Array.isArray(hubDb.characters)) {
          const hubChar = hubDb.characters[hubIdx];
          const activeWep = (character.weapons || []).find(w => w.name === character.activeWeapon) || (character.weapons || [])[0] || {};
          hubChar.name = character.name || hubChar.name;
          hubChar.race = character.race || hubChar.race;
          hubChar.classes = character.classes || (character.class ? (character.class + ' ' + (character.level || 1)) : hubChar.classes);
          hubChar.level = Number(character.level) || hubChar.level;
          hubChar.maxHp = character.hp?.max ?? hubChar.maxHp;
          hubChar.ac = character.acBreakdown?.total ?? character.ac?.total ?? hubChar.ac;
          hubChar.touchAc = character.acBreakdown?.touch ?? character.ac?.touch ?? hubChar.touchAc;
          hubChar.flatFootedAc = character.acBreakdown?.flat ?? character.ac?.flatFooted ?? hubChar.flatFootedAc;
          hubChar.mainWeapon = activeWep.name || hubChar.mainWeapon || 'Weapon';
          hubChar.attackFormula = (activeWep.dice ? `${activeWep.dice}` : '') || hubChar.attackFormula || '+0';
          hubChar.fortSave = character.evaluatedSaves?.fort ?? character.saves?.fort?.total ?? hubChar.fortSave;
          hubChar.refSave = character.evaluatedSaves?.ref ?? character.saves?.ref?.total ?? hubChar.refSave;
          hubChar.willSave = character.evaluatedSaves?.will ?? character.saves?.will?.total ?? hubChar.willSave;
          hubChar.initBonus = (typeof getCharacterInitiative === 'function') ? getCharacterInitiative().total : (hubChar.initBonus ?? 0);
          if (character.portrait || character.avatarUrl || character.portraitUrl) {
            hubChar.portrait = character.portrait || character.avatarUrl || character.portraitUrl;
            hubChar.avatarUrl = hubChar.portrait;
            hubChar.portraitPosition = character.portraitPosition || '50% 50%';
            hubChar.portraitFit = character.portraitFit || '125%';
          }
          // Migrate any legacy inline fullData entries into per-character keys and strip fullData from dnd35_hub_db
          for (let i = 0; i < hubDb.characters.length; i++) {
            const hc = hubDb.characters[i];
            if (hc && hc.fullData) {
              if (hc.id && hc !== hubChar && !localStorage.getItem('dnd35_char_' + hc.id)) {
                try { localStorage.setItem('dnd35_char_' + hc.id, JSON.stringify(hc.fullData)); } catch (_) {}
              }
              delete hc.fullData;
            }
          }
          _safeLocalStorageSet('dnd35_hub_db', JSON.stringify(hubDb), { activeCharId: resolvedCharId });
        }
      } catch (hubErr) {
        console.warn('Hub auto-sync warning:', hubErr);
      }
    }

    // Cloud rows (and live HP events) are keyed by character id: give an id-less character its cloud id.
    function ensureCloudCharacterId() {
      if (character && !character.id) {
        character.id = character._hubId || 'char_active_player';
        character._hubId = character.id;
      }
    }

    function _commitCloudSave() {
      if (_cloudSaveTimer) {
        clearTimeout(_cloudSaveTimer);
        _cloudSaveTimer = null;
      }
      if (_unsupportedRulesetLock) {
        _pendingCloudSync = false;
        return;
      }
      if (!_pendingCloudSync || !character) return;
      _pendingCloudSync = false;

      if (window.SupabaseAuth && !window.SupabaseAuth.isLocalMode()) {
        ensureCloudCharacterId();
        const curLvl = Number(character.level) || (Array.isArray(character.progression) ? character.progression.length : 0);
        const hasNotes = Array.isArray(character.smartNotes) && character.smartNotes.length > 0;
        if (curLvl === 0 && !character.classes && !character.race && !character.name && !hasNotes && (!character.feats || character.feats.length === 0)) {
          console.warn('saveStateToStorage: Character appears uninitialized/empty, prevented overwriting cloud data.');
        } else {
          const pushedModTs = character.lastModified;
          window.SupabaseAuth.upsertUserCharacter(character).then(savedRow => {
            if (savedRow && savedRow.updated_at && character) {
              character._cloudUpdatedAt = savedRow.updated_at;
              character._cloudSyncRev = CLOUD_SYNC_REV;
              if (character.lastModified === pushedModTs) {
                character.lastModified = savedRow.updated_at;
                delete character._dirtySinceCloudSync;
              }
              _commitLocalStorageSave();
            }
          }).catch(err => {
            console.warn('upsertUserCharacter background notice:', err);
          });
        }
      }
    }

    function flushPendingStorageSave() {
      if (_unsupportedRulesetLock) return;
      if (_storageSaveTimer || _storagePending) {
        _commitLocalStorageSave();
      }
      if (_cloudSaveTimer || _pendingCloudSync) {
        _commitCloudSave();
      }
    }
    window.flushPendingStorageSave = flushPendingStorageSave;
    window.addEventListener('beforeunload', flushPendingStorageSave);
    window.addEventListener('pagehide', flushPendingStorageSave);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushPendingStorageSave();
    });

    // Points masterDb at the loaded character's own customDb (ADR-011). Called whenever the load path picks or
    // replaces `character`, before anything can save.
    function bindMasterDbToLoadedCharacter() {
      if (!character) return;
      if (!Array.isArray(character.customDb)) character.customDb = [];
      masterDb = character.customDb;
    }

    function _scheduleDeferredLocalSave() {
      if (_storageSaveTimer) clearTimeout(_storageSaveTimer);
      _storageSaveTimer = setTimeout(() => {
        if (window.Dice3D && window.Dice3D.isRolling && (Date.now() - _storageDeferStart) < 1500) {
          _scheduleDeferredLocalSave();
          return;
        }
        _commitLocalStorageSave();
      }, 220);
    }

    function saveStateToStorage(triggerCloudSync = true, immediate = false) {
      if (!character || _unsupportedRulesetLock) return;
      if (Array.isArray(masterDb)) {
        character.customDb = masterDb;
      } else if (!Array.isArray(character.customDb)) {
        character.customDb = [];
        masterDb = character.customDb;
      } else {
        masterDb = character.customDb;
      }
      if (triggerCloudSync) {
        character.lastModified = new Date().toISOString();
        character._dirtySinceCloudSync = true;
      }
      try { hpLiveAfterSave(triggerCloudSync); } catch (e) { console.warn('Live Hit Points send notice:', e); }

      _storagePending = true;
      if (immediate) {
        _commitLocalStorageSave();
      } else if (window.Dice3D && window.Dice3D.isRolling) {
        if (!_storageDeferStart) _storageDeferStart = Date.now();
        _scheduleDeferredLocalSave();
      } else {
        if (_storageSaveTimer) clearTimeout(_storageSaveTimer);
        _storageSaveTimer = setTimeout(_commitLocalStorageSave, 180);
      }

      if (triggerCloudSync) {
        _pendingCloudSync = true;
        if (immediate) {
          _commitCloudSave();
        } else {
          if (_cloudSaveTimer) clearTimeout(_cloudSaveTimer);
          _cloudSaveTimer = setTimeout(_commitCloudSave, 1000);
        }
      }
    }

    // =========================================================================
    // ⚡ LIVE HIT POINTS FAST LANE (Realtime Broadcast, see SupabaseAuth.joinHpLive)
    // Sends the player's HP the moment it changes; the debounced cloud save still persists it.
    // =========================================================================
    const _hpLive = { userTopic: null, campaignTopic: null, base: null, lastTs: 0 };

    function _hpLiveCharId() {
      return character ? (character._hubId || character.id || null) : null;
    }

    // Remembers the HP last seen by a save, so a player save can tell whether HP changed.
    function _hpLiveRebase() {
      if (!character || !character.hp) { _hpLive.base = null; return; }
      const hp = character.hp;
      _hpLive.base = { ref: character, charId: _hpLiveCharId(), cur: Number(hp.current), tmp: Math.max(0, Number(hp.temp) || 0) };
      _hpLive.lastTs = Math.max(_hpLive.lastTs, Number(hp._lastPlayerChangeTs) || 0, Number(hp._lastDmUpdateTs) || 0);
    }

    function _hpLiveSyncCampaignTopic() {
      if (!_hpLive.userTopic || !window.SupabaseAuth) return;
      const hier = _resolveCampaignHierarchy();
      const want = window.SupabaseAuth.getHpLiveCampaignTopic(hier.effectiveCloudCampaignId) || null;
      if (want === _hpLive.campaignTopic) return;
      if (_hpLive.campaignTopic) window.SupabaseAuth.leaveHpLive(_hpLive.campaignTopic);
      _hpLive.campaignTopic = want;
      if (want) {
        const joinFn = typeof window.SupabaseAuth.joinCampaignLive === 'function'
          ? window.SupabaseAuth.joinCampaignLive.bind(window.SupabaseAuth)
          : window.SupabaseAuth.joinHpLive.bind(window.SupabaseAuth);
        if (typeof window.SupabaseAuth.joinCampaignLive === 'function') {
          joinFn(want, {
            hp: handleHpLiveEvent,
            campaign_buff: handleIncomingCampaignBuffEvent,
            campaign_buff_ack: handleCampaignBuffAckEvent,
            campaign_buff_revoke: handleCampaignBuffRevokeEvent,
            campaign_round: handleIncomingCampaignRoundEvent,
            roster_ping: handleCampaignRosterPing,
            roster_here: handleCampaignRosterHere
          }).then((ok) => {
            if (ok) _campaignAnnouncePresence(true);
          }).catch(() => {});
        } else {
          joinFn(want, handleHpLiveEvent);
        }
        _campaignSeedDbRoster(hier.effectiveCloudCampaignId);
      }
    }

    async function initHpLiveSync() {
      _campaignSeedLocalHubRoster();
      _campaignAnnouncePresence(true);
      _drainLocalPendingOffers();
      if (!window.SupabaseAuth || window.SupabaseAuth.isLocalMode() || typeof window.SupabaseAuth.joinHpLive !== 'function') return;
      if (!character) return;
      if (!_hpLive.userTopic) {
        const topic = await window.SupabaseAuth.getHpLiveUserTopic();
        if (!topic || !character) return;
        if (!_hpLive.userTopic) {
          _hpLive.userTopic = topic;
          if (typeof window.SupabaseAuth.joinCampaignLive === 'function') {
            window.SupabaseAuth.joinCampaignLive(topic, {
              hp: handleHpLiveEvent,
              campaign_round: handleIncomingCampaignRoundEvent
            });
          } else {
            window.SupabaseAuth.joinHpLive(topic, handleHpLiveEvent);
          }
        }
      }
      ensureCloudCharacterId();
      if (!_hpLive.base || _hpLive.base.ref !== character || !_hpLive.base.charId) _hpLiveRebase();
      _hpLiveSyncCampaignTopic();
      _drainLocalPendingOffers();
    }

    // =========================================================================
    // Sprint E2.1 / E2.2: Campaign Target Toaster, Roster & Incoming Buff Queue
    // =========================================================================
    const _PBO_PREFIX = 'dnd35_pbo:';
    const _campaignTargetState = {
      roster: new Map(),           // charId -> { charId, name, isNpc, online, lastSeen, subCampaignId }
      outbox: new Map(),           // offerId -> { offer, pendingTargets: Set<string>, expiresAt }
      incomingQueue: [],           // sanitized offers awaiting Accept/Dismiss (max 5)
      seenOffers: new Set(),       // offerId dedupe (also mirrored to sessionStorage)
      senderLastTs: new Map(),     // fromCharId -> last accepted ts (1 offer/s rate limit)
      lastScopeId: null,           // tracks scope changes on dnd35_hub_db storage event
      tabId: 'bc_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
    };

    (function _hydrateSeenOffers() {
      try {
        const raw = sessionStorage.getItem('dnd35_seen_buff_offers');
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) arr.slice(-100).forEach(id => _campaignTargetState.seenOffers.add(String(id)));
        }
      } catch (_) { /* ignore storage restrictions */ }
    })();

    function _markOfferSeen(offerId) {
      if (!offerId) return;
      _campaignTargetState.seenOffers.add(String(offerId));
      try {
        const arr = Array.from(_campaignTargetState.seenOffers).slice(-100);
        sessionStorage.setItem('dnd35_seen_buff_offers', JSON.stringify(arr));
      } catch (_) { /* ignore storage restrictions */ }
    }

    function _readHubDbSafe() {
      try {
        const raw = localStorage.getItem('dnd35_hub_db');
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return (parsed && typeof parsed === 'object') ? parsed : null;
      } catch (_) {
        return null;
      }
    }

    /** Real persistent character id (never synthetic `local_<name>` or `char_active_player`). */
    function _getRealTargetCharId() {
      if (!character) return '';
      const rawId = String(character._hubId || character.id || '').trim();
      if (!rawId || rawId === 'char_active_player') return '';
      return rawId;
    }

    function _getMyTargetCharId() {
      const realId = _getRealTargetCharId();
      if (realId) return realId;
      if (!character) return '';
      return character.name ? 'local_' + character.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') : '';
    }

    /**
     * Walks a campaign's `parentId` chain in `hubDb.campaigns` (stopping at the first cloudCampaignId).
     * Authority order: hub row `campaignId` > `character.campaignId` > `character.cloudCampaignId`.
     */
    function _resolveCampaignForIds(campId, fallbackCloudId, hubDb) {
      const camps = (hubDb && Array.isArray(hubDb.campaigns)) ? hubDb.campaigns : [];
      if (window.CampaignDb && typeof window.CampaignDb.resolveCampaignScope === 'function') {
        return window.CampaignDb.resolveCampaignScope(campId, fallbackCloudId, camps);
      }
      let effectiveCloudCampaignId = null;
      let localRootId = null;
      const subCampaignId = campId ? String(campId) : null;

      if (campId && camps.length > 0) {
        const visited = new Set();
        let cur = camps.find(cp => cp && (cp.id === campId || (cp.cloudCampaignId && cp.cloudCampaignId === campId))) || null;
        let hops = 0;
        while (cur && !visited.has(cur.id) && hops < 8) {
          visited.add(cur.id);
          if (!effectiveCloudCampaignId && cur.cloudCampaignId) {
            effectiveCloudCampaignId = String(cur.cloudCampaignId);
          }
          localRootId = String(cur.id);
          if (!cur.parentId) break;
          cur = camps.find(cp => cp && (cp.id === cur.parentId || (cp.cloudCampaignId && cp.cloudCampaignId === cur.parentId))) || null;
          hops++;
        }
      }
      if (!effectiveCloudCampaignId && !localRootId && fallbackCloudId) {
        effectiveCloudCampaignId = String(fallbackCloudId);
      }
      const scopeId = effectiveCloudCampaignId
        ? effectiveCloudCampaignId
        : (localRootId ? `hub:${localRootId}` : (campId ? `hub:${campId}` : 'local'));
      return { effectiveCloudCampaignId, localRootId, subCampaignId, scopeId };
    }

    function _isVerifiedDmSender(fromCharId) {
      const fid = String(fromCharId || '').trim();
      if (!fid.startsWith('dm:')) return false;
      const dmToken = fid.slice(3);
      if (!dmToken) return false;
      const hier = _resolveCampaignHierarchy();
      if (!hier.effectiveCloudCampaignId) {
        return dmToken === 'local';
      }
      const hubDb = _readHubDbSafe();
      const camps = (hubDb && Array.isArray(hubDb.campaigns)) ? hubDb.campaigns : [];
      const rootCamp = camps.find(cp => cp && (cp.cloudCampaignId === hier.effectiveCloudCampaignId || cp.id === hier.localRootId));
      const knownDmUid = String(rootCamp?.dm_user_id || rootCamp?.dmUserId || character?._dmUserId || '').trim();
      return Boolean(knownDmUid && dmToken === knownDmUid);
    }

    function _resolveCampaignHierarchy() {
      if (!character) return { effectiveCloudCampaignId: null, localRootId: null, subCampaignId: null, scopeId: 'local' };
      const hubDb = _readHubDbSafe();
      const myRealId = _getRealTargetCharId();
      let hasHubRow = false;
      let rowCampId = null;
      if (hubDb && Array.isArray(hubDb.characters) && myRealId) {
        const row = hubDb.characters.find(c => c && (String(c.id) === myRealId || (c.fullData && String(c.fullData._hubId || c.fullData.id) === myRealId)));
        if (row) {
          hasHubRow = true;
          rowCampId = row.campaignId || null;
        }
      }
      const activeCampId = hasHubRow ? rowCampId : (character.campaignId || null);
      const fallbackCloud = (hasHubRow && !rowCampId) ? null : (character.cloudCampaignId || null);
      return _resolveCampaignForIds(activeCampId, fallbackCloud, hubDb);
    }

    function _getCampaignScopeId() {
      return _resolveCampaignHierarchy().scopeId;
    }

    function handleCampaignHubDbStorageChange() {
      const nextScope = _getCampaignScopeId();
      if (_campaignTargetState.lastScopeId && _campaignTargetState.lastScopeId !== nextScope) {
        _campaignTargetState.roster.clear();
        _campaignTargetState.incomingQueue = [];
        renderIncomingBuffQueue();
      }
      _campaignTargetState.lastScopeId = nextScope;
      _campaignSeedLocalHubRoster();
      _hpLiveSyncCampaignTopic();
      _drainLocalPendingOffers();
    }

    function _campaignSeedLocalHubRoster() {
      if (!character) return;
      const hubDb = _readHubDbSafe();
      if (!hubDb || !Array.isArray(hubDb.characters)) return;
      const myHier = _resolveCampaignHierarchy();
      _campaignTargetState.lastScopeId = myHier.scopeId;
      if (myHier.scopeId === 'local') return;
      const myRealId = _getRealTargetCharId();
      const inScopeLocalIds = new Set();
      hubDb.characters.forEach(c => {
        if (!c || !c.id) return;
        const cid = String(c.id);
        if (cid === myRealId || cid === 'char_active_player') return;
        const cHier = _resolveCampaignForIds(c.campaignId || c.fullData?.campaignId || null, c.campaignId ? null : (c.fullData?.cloudCampaignId || null), hubDb);
        if (cHier.scopeId !== myHier.scopeId) return;
        inScopeLocalIds.add(cid);
        const cleanName = String(c.name || c.fullData?.name || 'Unnamed Hero').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 60) || 'Unnamed Hero';
        const existing = _campaignTargetState.roster.get(cid);
        if (existing) {
          existing.name = cleanName;
          existing.isNpc = Boolean(c.isNpc || c.fullData?.isNpc);
          existing.subCampaignId = cHier.subCampaignId;
        } else {
          _campaignTargetState.roster.set(cid, {
            charId: cid,
            name: cleanName,
            isNpc: Boolean(c.isNpc || c.fullData?.isNpc),
            online: false,
            lastSeen: 0,
            subCampaignId: cHier.subCampaignId
          });
        }
      });
      // Prune offline local-hub peers that were moved out of this campaign
      _campaignTargetState.roster.forEach((entry, cid) => {
        if (entry && !entry.online && !inScopeLocalIds.has(cid)) {
          _campaignTargetState.roster.delete(cid);
        }
      });
    }

    // ── Race-free per-offer localStorage pending inbox (`dnd35_pbo:<offerId>`) ──
    function _pruneLocalPendingOffers(nowTs = Date.now()) {
      try {
        const entries = [];
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (!k || !k.startsWith(_PBO_PREFIX)) continue;
          try {
            const parsed = JSON.parse(localStorage.getItem(k) || 'null');
            const exp = Math.min(Number(parsed?.expiresAt) || 0, (Number(parsed?.ts) || 0) + 10 * 60 * 1000);
            if (!parsed || !exp || exp < nowTs || !Array.isArray(parsed.targetCharIds) || parsed.targetCharIds.length === 0) {
              localStorage.removeItem(k);
            } else {
              entries.push({ key: k, ts: Number(parsed.ts) || 0 });
            }
          } catch (_) {
            localStorage.removeItem(k);
          }
        }
        if (entries.length > 20) {
          entries.sort((a, b) => a.ts - b.ts);
          entries.slice(0, entries.length - 20).forEach(e => {
            try { localStorage.removeItem(e.key); } catch (_) { /* ignore */ }
          });
        }
      } catch (_) { /* ignore storage restrictions */ }
    }

    function _writeLocalPendingOffer(offer) {
      if (!offer || !offer.offerId || !Array.isArray(offer.targetCharIds) || offer.targetCharIds.length === 0) return;
      const realTargets = offer.targetCharIds.filter(id => id && id !== 'char_active_player' && !String(id).startsWith('local_'));
      if (realTargets.length === 0) return;
      const nowTs = Date.now();
      _pruneLocalPendingOffers(nowTs);
      try {
        const stored = Object.assign({}, offer, {
          targetCharIds: realTargets,
          expiresAt: Math.min(Number(offer.expiresAt) || (nowTs + 10 * 60 * 1000), nowTs + 10 * 60 * 1000)
        });
        const serialized = JSON.stringify(stored);
        if (serialized.length > 16384) return;
        localStorage.setItem(_PBO_PREFIX + offer.offerId, serialized);
      } catch (err) {
        if (typeof reportError === 'function') reportError('char_hud:writeLocalPendingOffer', err);
      }
    }

    function _consumeLocalPendingOffer(offerId, myRealId) {
      if (!offerId || !myRealId) return;
      const k = _PBO_PREFIX + String(offerId);
      try {
        const raw = localStorage.getItem(k);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.targetCharIds)) {
          localStorage.removeItem(k);
          return;
        }
        const remaining = parsed.targetCharIds.filter(id => String(id) !== String(myRealId) && String(id) !== 'ALL');
        if (remaining.length === 0) {
          localStorage.removeItem(k);
        } else {
          parsed.targetCharIds = remaining;
          localStorage.setItem(k, JSON.stringify(parsed));
        }
      } catch (_) { /* ignore */ }
    }

    function _deleteLocalPendingOffer(offerId, fromCharId) {
      if (!offerId) return;
      const k = _PBO_PREFIX + String(offerId);
      try {
        const raw = localStorage.getItem(k);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (!fromCharId || !parsed || String(parsed.fromCharId || '') === String(fromCharId)) {
          localStorage.removeItem(k);
        }
      } catch (_) { /* ignore */ }
    }

    function _activeCharRuleset() {
      const reg = window.RulesetRegistry;
      if (reg && typeof reg.resolveEntityRuleset === 'function') {
        return reg.resolveEntityRuleset(character, { allowLegacyDefault: true }) || 'dnd35';
      }
      return String((character && (character.ruleset || character.rulesetId)) || 'dnd35').trim().toLowerCase();
    }

    function _drainLocalPendingOffers() {
      const myRealId = _getRealTargetCharId();
      if (!myRealId || !character || typeof RuleEngine === 'undefined' || typeof RuleEngine.sanitizeIncomingBuffOffer !== 'function') return;
      const nowTs = Date.now();
      _pruneLocalPendingOffers(nowTs);
      const scopeId = _getCampaignScopeId();
      const myRs = _activeCharRuleset();
      const activeOfferIds = new Set(
        (Array.isArray(character.buffs) ? character.buffs : [])
          .filter(b => b && b.origin && b.origin.offerId)
          .map(b => String(b.origin.offerId))
      );
      let addedAny = false;
      try {
        const pboKeys = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(_PBO_PREFIX)) pboKeys.push(k);
        }
        for (const k of pboKeys) {
          let rawObj = null;
          try { rawObj = JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { continue; }
          if (!rawObj) continue;
          const check = RuleEngine.sanitizeIncomingBuffOffer(rawObj, { campaignId: scopeId, myCharId: myRealId, now: nowTs, ruleset: myRs });
          if (!check.ok || !check.offer) continue;
          const offer = check.offer;
          if (offer.fromCharId === myRealId) continue;
          if (activeOfferIds.has(offer.offerId)) {
            _consumeLocalPendingOffer(offer.offerId, myRealId);
            continue;
          }
          if (_campaignTargetState.seenOffers.has(offer.offerId)) continue;
          if (_campaignTargetState.incomingQueue.some(o => o.offerId === offer.offerId)) continue;
          if (_campaignTargetState.incomingQueue.length >= 5) break; // keep remaining safely in localStorage
          _campaignTargetState.incomingQueue.push(offer);
          addedAny = true;
        }
      } catch (_) { /* ignore */ }
      if (addedAny) renderIncomingBuffQueue();
    }

    function _postCampaignLiveEvent(event, payload) {
      let cloudStatus = 'offline';
      if (_hpLive.campaignTopic && window.SupabaseAuth && typeof window.SupabaseAuth.sendCampaignEvent === 'function') {
        cloudStatus = window.SupabaseAuth.sendCampaignEvent(_hpLive.campaignTopic, event, payload);
      }
      if (_campaignLiveBc) {
        try {
          _campaignLiveBc.postMessage({
            type: 'CAMPAIGN_LIVE_EVENT',
            event,
            payload,
            bcSender: _campaignTargetState.tabId
          });
        } catch (_) { /* channel closed */ }
      }
      return cloudStatus;
    }

    function handleCampaignLiveBcMessage(msg) {
      if (!msg || msg.bcSender === _campaignTargetState.tabId || !msg.payload) return;
      const ev = msg.event;
      const p = msg.payload;
      if (ev === 'campaign_buff') handleIncomingCampaignBuffEvent(p);
      else if (ev === 'campaign_buff_ack') handleCampaignBuffAckEvent(p, { isLocalBc: true });
      else if (ev === 'campaign_buff_revoke') handleCampaignBuffRevokeEvent(p);
      else if (ev === 'campaign_round') handleIncomingCampaignRoundEvent(p, { isLocalBc: true });
      else if (ev === 'roster_ping') handleCampaignRosterPing(p);
      else if (ev === 'roster_here') handleCampaignRosterHere(p);
    }

    async function _campaignSeedDbRoster(campaignId) {
      if (!campaignId || !window.SupabaseAuth || typeof window.SupabaseAuth.fetchCampaignRoster !== 'function') return;
      const rows = await window.SupabaseAuth.fetchCampaignRoster(campaignId);
      const myId = _getMyTargetCharId();
      rows.forEach(r => {
        if (!r || !r.charId || r.charId === myId) return;
        const cur = _campaignTargetState.roster.get(r.charId);
        if (!cur) {
          _campaignTargetState.roster.set(r.charId, {
            charId: r.charId,
            name: r.name,
            isNpc: Boolean(r.isNpc),
            online: false,
            lastSeen: 0
          });
        }
      });
    }

    function _campaignAnnouncePresence(sendPing = false) {
      const myId = _getMyTargetCharId();
      if (!myId || !character) return;
      const scopeId = _getCampaignScopeId();
      _postCampaignLiveEvent('roster_here', {
        campaignId: scopeId,
        charId: myId,
        name: String(character.name || 'Unnamed Hero').slice(0, 60),
        isNpc: Boolean(character.isNpc),
        ts: Date.now()
      });
      if (sendPing) {
        _postCampaignLiveEvent('roster_ping', {
          campaignId: scopeId,
          charId: myId,
          ts: Date.now()
        });
      }
    }

    function handleCampaignRosterPing(evt) {
      if (!evt || String(evt.campaignId || '') !== _getCampaignScopeId()) return;
      _campaignAnnouncePresence(false);
    }

    function handleCampaignRosterHere(evt) {
      if (!evt || String(evt.campaignId || '') !== _getCampaignScopeId()) return;
      const cid = String(evt.charId || '').trim();
      const myId = _getMyTargetCharId();
      if (!cid || cid === myId) return;
      const cleanName = String(evt.name || 'Ally').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 60) || 'Ally';
      _campaignTargetState.roster.set(cid, {
        charId: cid,
        name: cleanName,
        isNpc: Boolean(evt.isNpc),
        online: true,
        lastSeen: Date.now()
      });
      // Outbox replay (E2.2): resend any un-acked non-expired offers targeted to this member
      const now = Date.now();
      _campaignTargetState.outbox.forEach((entry, oid) => {
        if (entry.expiresAt < now) {
          _campaignTargetState.outbox.delete(oid);
          return;
        }
        if (entry.pendingTargets.has(cid) || entry.pendingTargets.has('ALL')) {
          _postCampaignLiveEvent('campaign_buff', entry.offer);
        }
      });
    }

    function getCampaignPartyTargets() {
      _campaignSeedLocalHubRoster();
      const myId = _getMyTargetCharId();
      const mySub = _resolveCampaignHierarchy().subCampaignId;
      const now = Date.now();
      const list = [];
      _campaignTargetState.roster.forEach((entry, cid) => {
        if (!entry || cid === myId) return;
        const isLive = entry.online && (now - entry.lastSeen) <= 120000;
        list.push({
          charId: entry.charId,
          name: entry.name,
          isNpc: Boolean(entry.isNpc),
          online: isLive,
          sameSubParty: Boolean(mySub && entry.subCampaignId && entry.subCampaignId === mySub)
        });
      });
      list.sort((a, b) =>
        (Number(b.sameSubParty) - Number(a.sameSubParty)) ||
        (Number(b.online) - Number(a.online)) ||
        a.name.localeCompare(b.name)
      );
      return list;
    }

    function sendCampaignBuffOffer(spellItem, targetCharIds, opts = {}) {
      if (!spellItem || !character || typeof RuleEngine === 'undefined' || typeof RuleEngine.buildOutgoingBuffPayload !== 'function') {
        return null;
      }
      const targets = Array.isArray(targetCharIds) ? targetCharIds.filter(Boolean) : [];
      if (targets.length === 0) return null;
      const offer = RuleEngine.buildOutgoingBuffPayload(spellItem, character, Object.assign({}, opts, {
        targetCharIds: targets,
        campaignId: _getCampaignScopeId(),
        fromCharId: _getMyTargetCharId(),
        fromCharName: character.name || 'Ally'
      }));
      if (!offer) return null;

      _campaignTargetState.outbox.set(offer.offerId, {
        offer,
        pendingTargets: new Set(targets),
        expiresAt: offer.expiresAt
      });
      _writeLocalPendingOffer(offer);
      const status = _postCampaignLiveEvent('campaign_buff', offer);
      return { offer, status };
    }

    function sendCampaignBuffRevoke(offerId, buffName) {
      if (!offerId || !character) return;
      _campaignTargetState.outbox.delete(String(offerId));
      _deleteLocalPendingOffer(offerId, _getMyTargetCharId());
      _postCampaignLiveEvent('campaign_buff_revoke', {
        v: 1,
        offerId: String(offerId),
        campaignId: _getCampaignScopeId(),
        fromCharId: _getMyTargetCharId(),
        fromCharName: String(character.name || 'Ally').slice(0, 60),
        buffName: String(buffName || 'Buff').slice(0, 80),
        ts: Date.now()
      });
    }

    function handleCampaignBuffAckEvent(evt, meta = {}) {
      if (!evt || String(evt.campaignId || '') !== _getCampaignScopeId()) return;
      const oid = String(evt.offerId || '').trim();
      const cid = String(evt.charId || '').trim();
      if (!oid) return;
      // 1. Caster side: remove verified target from outbox pending set
      const outEntry = _campaignTargetState.outbox.get(oid);
      if (outEntry && cid && (outEntry.pendingTargets.has(cid) || outEntry.pendingTargets.has('ALL'))) {
        outEntry.pendingTargets.delete(cid);
        if (outEntry.pendingTargets.size === 0) _campaignTargetState.outbox.delete(oid);
      }
      // 2. Recipient multi-tab sync: only trust same-browser BroadcastChannel ack to close our own tab's toaster
      if (meta.isLocalBc && cid && cid === _getMyTargetCharId()) {
        const before = _campaignTargetState.incomingQueue.length;
        _campaignTargetState.incomingQueue = _campaignTargetState.incomingQueue.filter(o => o.offerId !== oid);
        _markOfferSeen(oid);
        if (_campaignTargetState.incomingQueue.length !== before) renderIncomingBuffQueue();
      }
    }

    function handleCampaignBuffRevokeEvent(evt) {
      if (!evt || !character || String(evt.campaignId || '') !== _getCampaignScopeId()) return;
      const oid = String(evt.offerId || '').trim();
      const fromCid = String(evt.fromCharId || '').trim();
      if (!oid || !fromCid) return;
      // Remove from pending queue ONLY if sender matches the original offer's fromCharId
      const prevLen = _campaignTargetState.incomingQueue.length;
      _campaignTargetState.incomingQueue = _campaignTargetState.incomingQueue.filter(o => !(o.offerId === oid && o.fromCharId === fromCid));
      if (_campaignTargetState.incomingQueue.length !== prevLen) renderIncomingBuffQueue();

      // If already active on this character, verify origin.fromCharId matches before prompting
      const activeIdx = Array.isArray(character.buffs)
        ? character.buffs.findIndex(b => b && b.active !== false && b.origin && b.origin.offerId === oid && b.origin.fromCharId === fromCid)
        : -1;
      if (activeIdx >= 0 && typeof showDiceTopToast === 'function') {
        const casterSafe = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(evt.fromCharName || 'Ally') : String(evt.fromCharName || 'Ally');
        const buffSafe = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(character.buffs[activeIdx].name || evt.buffName || 'Buff') : String(evt.buffName || 'Buff');
        showDiceTopToast({
          icon: '💨',
          title: `${casterSafe} ended ${buffSafe}`,
          breakdown: 'Caster dismissed or ended this buff. Dismiss it from your sheet?',
          total: 'Ended',
          actions: [
            {
              label: '✕ Dismiss Buff',
              className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-700 hover:bg-rose-600 text-white border border-rose-400 transition shadow cursor-pointer',
              onClick: () => {
                const curIdx = Array.isArray(character.buffs)
                  ? character.buffs.findIndex(b => b && b.origin && b.origin.offerId === oid)
                  : -1;
                if (curIdx >= 0 && typeof CharStore !== 'undefined' && CharStore.dispatch) {
                  CharStore.dispatch({ type: 'combat/removeBuff', payload: { index: curIdx } });
                  saveStateToStorage(true);
                  if (typeof renderAll === 'function') renderAll();
                }
              }
            }
          ]
        }, { stack: true });
      }
    }

    function handleIncomingCampaignBuffEvent(raw) {
      if (!raw || !character || typeof RuleEngine === 'undefined' || typeof RuleEngine.sanitizeIncomingBuffOffer !== 'function') return;
      const myId = _getMyTargetCharId();
      const scopeId = _getCampaignScopeId();
      const check = RuleEngine.sanitizeIncomingBuffOffer(raw, { campaignId: scopeId, myCharId: myId, ruleset: _activeCharRuleset() });
      if (!check.ok || !check.offer) return;
      const offer = check.offer;
      if (offer.fromCharId === myId) return;
      if (_campaignTargetState.seenOffers.has(offer.offerId)) return;
      if (_campaignTargetState.incomingQueue.some(o => o.offerId === offer.offerId)) return;

      // Rate limit: max 1 offer/sec per sender
      const now = Date.now();
      const lastFrom = _campaignTargetState.senderLastTs.get(offer.fromCharId) || 0;
      if (now - lastFrom < 1000) return;
      _campaignTargetState.senderLastTs.set(offer.fromCharId, now);

      // Cap queue size to 5
      if (_campaignTargetState.incomingQueue.length >= 5) {
        _campaignTargetState.incomingQueue.shift();
      }
      _campaignTargetState.incomingQueue.push(offer);
      renderIncomingBuffQueue();
    }

    async function _acceptIncomingOffer(offer, targetWeaponName = null) {
      if (!offer || !offer.buff || !character || typeof CharStore === 'undefined' || !CharStore.dispatch) return;
      const buffToApply = JSON.parse(JSON.stringify(offer.buff));
      if (targetWeaponName) {
        buffToApply.targetWeapon = targetWeaponName;
        const allBuffable = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getBuffableWeapons === 'function')
          ? RuleEngine.getBuffableWeapons(character)
          : (character.weapons || []);
        const wepObj = allBuffable.find(w => w && w.name === targetWeaponName);
        if (wepObj && wepObj.id) buffToApply.targetWeaponId = wepObj.id;
        if (buffToApply.sizeSteps && typeof RuleEngine !== 'undefined' && RuleEngine.stepDamageDice) {
          const oldDice = wepObj?.weapon?.damageDice || wepObj?.dice || '1d8';
          const newDice = RuleEngine.stepDamageDice(oldDice, buffToApply.sizeSteps);
          buffToApply.baseDice = oldDice;
          buffToApply.effectiveDice = newDice;
          buffToApply.summary = `${targetWeaponName}: ${oldDice} ➔ ${newDice} (+${buffToApply.sizeSteps} Size)`;
        } else {
          buffToApply.summary = `${targetWeaponName}: ${buffToApply.summary}`;
        }
      }

      CharStore.dispatch({ type: 'combat/acceptIncomingBuff', payload: { buff: buffToApply } });
      const outcome = CharStore.getLastOutcome ? CharStore.getLastOutcome() : null;
      if (outcome && outcome.status === 'lower_cl_conflict') {
        const msg = `You already have "${outcome.existingName}" active at CL ${outcome.existingCl}. Replace it with CL ${outcome.incomingCl} from ${offer.fromCharName}?`;
        const confirmed = (window.DnDUI && typeof window.DnDUI.confirm === 'function')
          ? await window.DnDUI.confirm({ title: 'Replace Stronger Buff?', message: msg, confirmText: 'Replace', cancelText: 'Keep Current' })
          : false;
        if (!confirmed) {
          _dismissIncomingOffer(offer, 'declined_lower_cl');
          return;
        }
        CharStore.dispatch({ type: 'combat/acceptIncomingBuff', payload: { buff: buffToApply, forceReplace: true } });
      }

      _markOfferSeen(offer.offerId);
      _consumeLocalPendingOffer(offer.offerId, _getRealTargetCharId());
      _campaignTargetState.incomingQueue = _campaignTargetState.incomingQueue.filter(o => o.offerId !== offer.offerId);
      renderIncomingBuffQueue();
      saveStateToStorage(true);
      if (typeof renderAll === 'function') renderAll();
      _postCampaignLiveEvent('campaign_buff_ack', {
        v: 1,
        offerId: offer.offerId,
        campaignId: _getCampaignScopeId(),
        charId: _getMyTargetCharId(),
        charName: String(character.name || 'Ally').slice(0, 60),
        status: 'accepted',
        ts: Date.now()
      });
      if (typeof showToast === 'function') {
        if (outcome && outcome.status === 'heal_accepted') {
          showToast(`💚 Healed +${outcome.healed} HP from ${offer.fromCharName} (${buffToApply.name})`, 'success');
        } else {
          showToast(`✨ Accepted ${buffToApply.name} from ${offer.fromCharName}`, 'success');
        }
      }
      _drainLocalPendingOffers();
    }

    function _dismissIncomingOffer(offer, status = 'dismissed') {
      if (!offer) return;
      _markOfferSeen(offer.offerId);
      _consumeLocalPendingOffer(offer.offerId, _getRealTargetCharId());
      _campaignTargetState.incomingQueue = _campaignTargetState.incomingQueue.filter(o => o.offerId !== offer.offerId);
      renderIncomingBuffQueue();
      _postCampaignLiveEvent('campaign_buff_ack', {
        v: 1,
        offerId: offer.offerId,
        campaignId: _getCampaignScopeId(),
        charId: _getMyTargetCharId(),
        charName: String(character.name || 'Ally').slice(0, 60),
        status,
        ts: Date.now()
      });
      _drainLocalPendingOffers();
    }

    const _seenRoundSyncIds = new Set();

    function _isVerifiedDmRoundSender(fromCharId, meta = null) {
      if (_isVerifiedDmSender(fromCharId)) return true;
      const fid = String(fromCharId || '').trim();
      if (!fid.startsWith('dm:')) return false;
      const dmToken = fid.slice(3);
      if (!dmToken) return false;
      const curUid = (window.SupabaseAuth && typeof window.SupabaseAuth.isLocalMode === 'function' && !window.SupabaseAuth.isLocalMode())
        ? String(window.SupabaseAuth.currentUser?.id || '').trim()
        : '';
      const hier = _resolveCampaignHierarchy();
      if (!hier.effectiveCloudCampaignId && (dmToken === 'local' || (curUid && dmToken === curUid))) {
        return true;
      }
      const isUserTopic = Boolean((meta && meta.isUserTopic) || (typeof meta === 'string' && meta.startsWith('hp:user:')));
      return Boolean(isUserTopic && curUid && dmToken === curUid);
    }

    function sendSheetRoundReport(mode = 'player_sync') {
      if (!character) return;
      const myRealId = _getRealTargetCharId() || _getMyTargetCharId();
      if (!myRealId) return;
      const scopeId = _getCampaignScopeId();
      const round = Math.max(1, Number(character.tactical?.round || character.encounterRound) || 1);
      const epoch = Math.max(0, Number(character.tactical?.encounterEpoch) || 0);
      const payload = {
        v: 1,
        campaignId: scopeId,
        charId: myRealId,
        charName: String(character.name || 'Hero').slice(0, 60),
        round,
        epoch,
        mode,
        ts: Date.now()
      };
      _postCampaignLiveEvent('round_report', payload);
      if (_hpLive.userTopic && window.SupabaseAuth && typeof window.SupabaseAuth.sendCampaignEvent === 'function') {
        window.SupabaseAuth.sendCampaignEvent(_hpLive.userTopic, 'round_report', payload);
      }
    }
    if (typeof DnDUI !== 'undefined' && DnDUI) {
      DnDUI.notifySheetRoundChange = sendSheetRoundReport;
    }

    function handleIncomingCampaignRoundEvent(evt, meta = null) {
      if (!evt || !character || !evt.roundSyncId) return;
      const syncId = String(evt.roundSyncId).trim();
      if (!syncId || _seenRoundSyncIds.has(syncId)) return;

      const myRealId = _getRealTargetCharId();
      const myTargetId = _getMyTargetCharId();
      const targetCid = evt.targetCharId ? String(evt.targetCharId).trim() : '';
      const scopeId = _getCampaignScopeId();
      if (targetCid) {
        if (targetCid !== myRealId && targetCid !== myTargetId) return;
      } else if (String(evt.campaignId || '') !== scopeId) {
        return;
      }
      if (!_isVerifiedDmRoundSender(evt.fromCharId, meta)) return;

      _seenRoundSyncIds.add(syncId);
      if (_seenRoundSyncIds.size > 120) {
        const firstKey = _seenRoundSyncIds.values().next().value;
        if (firstKey) _seenRoundSyncIds.delete(firstKey);
      }

      if (typeof CharStore === 'undefined' || typeof CharStore.dispatch !== 'function') return;
      if (!CharStore.getDoc()) {
        CharStore._syncExternalCharacterRef(character);
      }
      const prevUndo = typeof CharStore.getHistoryCounts === 'function' ? CharStore.getHistoryCounts().undo : null;
      let out = null;

      if (evt.action === 'end_encounter') {
        CharStore.dispatch({
          type: 'combat/endEncounter',
          payload: { epoch: Number(evt.epoch) || undefined },
          meta: { label: 'DM End Encounter', cloudSync: true }
        });
        out = typeof CharStore.getLastOutcome === 'function' ? CharStore.getLastOutcome() : null;
      } else if (evt.action === 'advance_to') {
        const curRound = Math.max(1, Number(character.tactical?.round || character.encounterRound) || 1);
        const targetRound = Math.max(1, Math.floor(Number(evt.targetRound) || curRound));
        const rollFn = typeof rollDiceFormulaSimple === 'function' ? rollDiceFormulaSimple : null;
        CharStore.dispatch({
          type: 'combat/advanceRound',
          payload: {
            targetRound,
            mode: evt.mode === 'snap' ? 'snap' : 'tick',
            epoch: Number(evt.epoch) || undefined,
            rollFn
          },
          meta: { label: `DM Round ${targetRound}`, cloudSync: true }
        });
        out = typeof CharStore.getLastOutcome === 'function' ? CharStore.getLastOutcome() : null;
      } else {
        return;
      }

      const finalRound = Math.max(1, Number(character.tactical?.round || character.encounterRound) || 1);
      const finalEpoch = Math.max(0, Number(character.tactical?.encounterEpoch) || 0);
      const nextUndo = typeof CharStore.getHistoryCounts === 'function' ? CharStore.getHistoryCounts().undo : null;

      if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
      if (typeof updateRoundDisplays === 'function') updateRoundDisplays();
      if (typeof renderAll === 'function') renderAll({ skipRecompute: true });
      if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
        window.Sheet.play.scheduleRender();
      }

      const didApplyAdvance = evt.action === 'advance_to' && out && (out.stepsApplied > 0 || out.status === 'round_snapped');
      const didApplyEnd = evt.action === 'end_encounter' && out && out.status === 'encounter_ended';
      if (didApplyAdvance || didApplyEnd) {
        const undoLabel = didApplyEnd ? '🏁 DM: End Encounter' : `👑 DM: Round ${finalRound}`;
        if (nextUndo !== null && prevUndo !== null && nextUndo > prevUndo && window.Sheet?.play?.armUndo) {
          window.Sheet.play.armUndo(undoLabel, nextUndo);
        }
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: didApplyEnd ? '🏁' : '👑',
            title: undoLabel,
            breakdown: Array.isArray(out?.notes) && out.notes.length > 0
              ? out.notes.slice(0, 3).map(n => UI.escapeHtml(String(n || ''))).join(' • ')
              : (didApplyEnd ? 'Encounter reset to Round 1' : `Synced to Round ${finalRound}`),
            total: `Rd ${finalRound}`
          });
        }
      }

      const ackPayload = {
        v: 1,
        campaignId: scopeId,
        roundSyncId: syncId,
        charId: myRealId || myTargetId,
        charName: String(character.name || 'Hero').slice(0, 60),
        round: finalRound,
        epoch: finalEpoch,
        status: (out && out.status) || 'ok',
        ts: Date.now()
      };
      _postCampaignLiveEvent('round_ack', ackPayload);
      if (_hpLive.userTopic && window.SupabaseAuth && typeof window.SupabaseAuth.sendCampaignEvent === 'function') {
        window.SupabaseAuth.sendCampaignEvent(_hpLive.userTopic, 'round_ack', ackPayload);
      }
    }

    function renderIncomingBuffQueue() {
      let host = document.getElementById('campaign-incoming-buff-queue');
      if (_campaignTargetState.incomingQueue.length === 0) {
        if (host) host.remove();
        return;
      }
      if (!host) {
        host = document.createElement('div');
        host.id = 'campaign-incoming-buff-queue';
        host.setAttribute('role', 'region');
        host.setAttribute('aria-label', 'Incoming Party Buffs');
        host.style.cssText = 'position:fixed;top:16px;right:12px;z-index:10005;display:flex;flex-direction:column;gap:8px;width:330px;max-width:calc(100vw - 24px);pointer-events:none;';
        document.body.appendChild(host);
      }
      host.textContent = '';

      _campaignTargetState.incomingQueue.forEach(offer => {
        const isDmOffer = _isVerifiedDmSender(offer.fromCharId);
        const isHealOffer = Number(offer.buff?.grantedHeal) > 0 && (!offer.buff?.effects || offer.buff.effects.length === 0);
        const card = document.createElement('div');
        card.className = isDmOffer
          ? 'bg-slate-900/95 border border-amber-500/80 rounded-2xl p-3 text-white shadow-xl backdrop-blur-md'
          : (isHealOffer
            ? 'bg-slate-900/95 border border-emerald-500/80 rounded-2xl p-3 text-white shadow-xl backdrop-blur-md'
            : 'bg-slate-900/95 border border-indigo-500/70 rounded-2xl p-3 text-white shadow-xl backdrop-blur-md');
        card.style.cssText = 'pointer-events:auto;box-shadow:0 10px 28px rgba(15,23,42,0.75);';
        card.dataset.offerId = offer.offerId;

        const header = document.createElement('div');
        header.className = 'flex items-center justify-between gap-2 mb-1';
        const titleEl = document.createElement('div');
        titleEl.className = isDmOffer
          ? 'text-xs font-bold text-amber-300 truncate'
          : (isHealOffer
            ? 'text-xs font-bold text-emerald-300 truncate'
            : 'text-xs font-bold text-indigo-300 truncate');
        titleEl.textContent = isDmOffer
          ? `👑 ${offer.fromCharName} applied ${offer.buff.name}`
          : (isHealOffer
            ? `💚 ${offer.fromCharName} cast ${offer.buff.name}`
            : `✨ ${offer.fromCharName} cast ${offer.buff.name}`);
        const ageMins = Math.floor(Math.max(0, Date.now() - (Number(offer.ts) || Date.now())) / 60000);
        const ageSuffix = ageMins >= 1 ? ` • sent ${ageMins}m ago` : '';
        const metaEl = document.createElement('span');
        metaEl.className = 'text-[10px] font-mono text-slate-300 bg-slate-950 px-1.5 py-0.5 rounded border border-slate-700 shrink-0';
        metaEl.textContent = `CL ${offer.buff.casterLevel} • ${offer.buff.durationText || ''}${ageSuffix}`;
        header.appendChild(titleEl);
        header.appendChild(metaEl);

        const summaryEl = document.createElement('div');
        summaryEl.className = 'text-xs text-amber-200/90 mb-2';
        summaryEl.style.cssText = 'word-break:break-word;';
        summaryEl.textContent = offer.buff.summary || 'Active Buff';

        const actionsRow = document.createElement('div');
        actionsRow.className = 'flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-700/80';

        if (offer.targetMode === 'weapon') {
          const weps = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getBuffableWeapons === 'function')
            ? RuleEngine.getBuffableWeapons(character, offer.weaponFilter || null)
            : ((typeof getEligibleBuffWeapons === 'function')
              ? getEligibleBuffWeapons({ sizeModifier: offer.weaponFilter ? { targetFilter: offer.weaponFilter } : null }, character?.weapons || [])
              : (character?.weapons || []).filter(w => w && w.name && w.name !== '-'));
          if (weps.length > 0) {
            weps.slice(0, 4).forEach(w => {
              const wb = document.createElement('button');
              wb.type = 'button';
              wb.className = 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-700 hover:bg-amber-600 text-white border border-amber-400 transition cursor-pointer';
              wb.textContent = `⚔️ ${w.name}`;
              wb.addEventListener('click', () => _acceptIncomingOffer(offer, w.name));
              actionsRow.appendChild(wb);
            });
          } else {
            const noWep = document.createElement('span');
            noWep.className = 'text-[10px] text-slate-400';
            noWep.textContent = 'No eligible weapon';
            actionsRow.appendChild(noWep);
          }
        } else {
          const acceptBtn = document.createElement('button');
          acceptBtn.type = 'button';
          acceptBtn.className = 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-700 hover:bg-emerald-600 text-white border border-emerald-400 transition cursor-pointer';
          acceptBtn.textContent = isHealOffer ? `💚 Accept (+${offer.buff.grantedHeal} HP)` : '✓ Accept';
          acceptBtn.addEventListener('click', () => _acceptIncomingOffer(offer));
          actionsRow.appendChild(acceptBtn);
        }

        const dismissBtn = document.createElement('button');
        dismissBtn.type = 'button';
        dismissBtn.className = 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 transition cursor-pointer';
        dismissBtn.textContent = '✕ Dismiss';
        dismissBtn.addEventListener('click', () => _dismissIncomingOffer(offer, 'dismissed'));
        actionsRow.appendChild(dismissBtn);

        card.appendChild(header);
        card.appendChild(summaryEl);
        card.appendChild(actionsRow);
        host.appendChild(card);
      });
    }

    // Called by every saveStateToStorage. Only a player save of the same character object
    // broadcasts; saves after received events / cloud adoption pass false or a new object and only rebase.
    function hpLiveAfterSave(isPlayerSave) {
      const prev = _hpLive.base;
      const prevTs = _hpLive.lastTs;
      if (_hpLive.userTopic) ensureCloudCharacterId();
      _hpLiveRebase();
      const base = _hpLive.base;
      if (!base) return;
      if (_hpLive.userTopic) _hpLiveSyncCampaignTopic();
      // An id given to the same object since the last save (id-less character) is still the same character.
      if (!isPlayerSave || !prev || prev.ref !== base.ref || !base.charId || (prev.charId && prev.charId !== base.charId)) return;
      if (!Number.isFinite(base.cur) || (base.cur === prev.cur && base.tmp === prev.tmp)) return;
      const hp = character.hp;
      const dmTs = Number(hp._lastDmUpdateTs) || 0;
      let ts = Number(hp._lastPlayerChangeTs) || 0;
      if (ts <= prevTs || ts <= dmTs) {
        // The change site did not stamp it: stamp now so the other devices see it as the newest HP.
        ts = Math.max(Date.now(), dmTs + 100, prevTs + 1);
        hp._lastPlayerChangeTs = ts;
      }
      _hpLive.lastTs = Math.max(_hpLive.lastTs, ts);
      const payload = {
        charId: base.charId,
        charName: character.name || '',
        currentHp: base.cur,
        tempHp: base.tmp,
        maxHp: Number(hp.max) || base.cur,
        delta: Number.isFinite(prev.cur) ? base.cur - prev.cur : 0,
        ts: ts,
        source: 'sheet'
      };
      // Local Mode 0ms same-browser BroadcastChannel lane for live HUB card refresh
      if (_campaignLiveBc) {
        try {
          _campaignLiveBc.postMessage({
            type: 'CAMPAIGN_LIVE_EVENT',
            event: 'sheet_hp_live',
            payload,
            bcSender: _campaignTargetState?.tabId || 'sheet'
          });
        } catch (_) { /* channel closed */ }
      }
      if (_hpLive.userTopic && window.SupabaseAuth && typeof window.SupabaseAuth.sendHpLive === 'function') {
        window.SupabaseAuth.sendHpLive(_hpLive.userTopic, payload);
        if (_hpLive.campaignTopic) window.SupabaseAuth.sendHpLive(_hpLive.campaignTopic, payload);
      }
    }

    function _hpLiveRenderHp() {
      if (typeof renderAll === 'function') {
        try { renderAll(); } catch (e) { reportError('char_hud:hpLiveRender', e); }
      } else if (typeof renderCombatCockpit === 'function') {
        try { renderCombatCockpit(); } catch (e) { reportError('char_hud:hpLiveRender', e); }
      }
    }

    // Live HP event from another tab/device. Hub events reuse the DM HP flow (toast + vignette); sheet events
    // from the same character on another device are applied quietly. Older events than the local HP are dropped.
    function handleHpLiveEvent(evt) {
      if (!evt || !character) return;
      ensureCloudCharacterId();
      const myId = _hpLiveCharId();
      if (!myId || (evt.charId !== myId && evt.charId !== character.id)) return;
      const ts = Number(evt.ts) || 0;
      const newHp = Number(evt.currentHp);
      if (!ts || !Number.isFinite(newHp)) return;
      if (!character.hp) character.hp = {};
      const hp = character.hp;
      if (ts <= (Number(hp._lastPlayerChangeTs) || 0) || ts <= (Number(hp._lastDmUpdateTs) || 0)) return;
      const newTemp = Math.max(0, Number(evt.tempHp) || 0);

      if (evt.source === 'hub') {
        if (typeof window.handleIncomingDmHpEvent === 'function') {
          window.handleIncomingDmHpEvent({
            type: 'DM_HP_UPDATE',
            charId: evt.charId,
            charName: evt.charName || character.name,
            delta: Number(evt.delta) || 0,
            currentHp: newHp,
            maxHp: Number(evt.maxHp) || Number(hp.max) || newHp,
            tempHp: newTemp,
            timestamp: ts
          });
        }
        return;
      }
      if (evt.source !== 'sheet') return;

      const changed = newHp !== Number(hp.current) || newTemp !== (Number(hp.temp) || 0);
      hp.current = newHp;
      hp.temp = newTemp;
      hp._lastPlayerChangeTs = ts;
      saveStateToStorage(false);
      if (changed) _hpLiveRenderHp();
    }

    // A Hub HP edit writes only current_hp / temp_hp / last_dm_hp_update_ts; the row's full_data keeps the old HP.
    // Returns the row's DM HP when it is newer than the HP stamps in hpObj, else null.
    function _rowDmHpNewerThan(row, hpObj) {
      if (!row || row.current_hp === null || row.current_hp === undefined) return null;
      const dmTs = Number(row.last_dm_hp_update_ts) || 0;
      const cur = Number(row.current_hp);
      if (!dmTs || !Number.isFinite(cur)) return null;
      const h = hpObj || {};
      if (dmTs <= (Number(h._lastDmUpdateTs) || 0) || dmTs <= (Number(h._lastPlayerChangeTs) || 0)) return null;
      return { dmTs: dmTs, current: cur, temp: Math.max(0, Number(row.temp_hp) || 0) };
    }

    function _applyRowDmHp(row, dm) {
      if (!dm || !character) return;
      if (!character.hp) character.hp = {};
      const hp = character.hp;
      const curHp = Number(hp.current);
      const delta = Number.isFinite(curHp) ? dm.current - curHp : 0;
      if (delta === 0 && dm.temp === (Number(hp.temp) || 0)) {
        hp._lastDmUpdateTs = dm.dmTs;
        return;
      }
      if (typeof window.handleIncomingDmHpEvent === 'function') {
        window.handleIncomingDmHpEvent({
          type: 'DM_HP_UPDATE',
          charId: row.id,
          charName: character.name,
          delta: delta,
          currentHp: dm.current,
          maxHp: Number(hp.max) || dm.current,
          tempHp: dm.temp,
          timestamp: dm.dmTs
        });
      }
    }

    // =========================================================================
    // ⚡ ÇOKLU CİHAZ CANLI SENKRONİZASYON VE SEKME ODAĞI MOTORU
    // =========================================================================
    function initCharacterRealtimeSync() {
      if (!window.SupabaseAuth || window.SupabaseAuth.isLocalMode()) return;
      if (!character || !character.id) return;

      const myCharId = character._hubId || character.id;
      window.SupabaseAuth.subscribeUserCharactersRealtime((payload) => {
        if (!payload || !payload.new) return;
        const incoming = payload.new;

        // Yalnızca aktif karaktere ait güncellemeleri işle
        if (incoming.id !== myCharId && incoming.id !== character.id && incoming.id !== character._hubId) {
          return;
        }
        // DM HP written to the row columns only (Hub), newer than this sheet's HP.
        const rowDmHp = _rowDmHpNewerThan(incoming, character.hp);
        if (_pendingCloudSync || _cloudSaveTimer) {
          if (rowDmHp) _applyRowDmHp(incoming, rowDmHp);
          return;
        }

        if (incoming.full_data) {
          const remoteFd = incoming.full_data;
          const remoteUpdatedAt = incoming.updated_at || incoming.last_player_update_ts || '';
          const syncEval = _evaluateCloudSnapshotSync(character, remoteUpdatedAt, remoteFd);

          if (syncEval.isSameSnapshot) {
            if (remoteUpdatedAt && !_sameIsoTs(character._cloudUpdatedAt, remoteUpdatedAt)) {
              character._cloudUpdatedAt = remoteUpdatedAt;
              _commitLocalStorageSave();
            }
            if (rowDmHp) _applyRowDmHp(incoming, rowDmHp);
            return;
          }

          const remoteLvl = Number(remoteFd.level) || (Array.isArray(remoteFd.progression) ? remoteFd.progression.length : 0);

          // Adopt cloud when strictly newer OR when this device has no unsynced local edits and cloud row changed (clock-skew safe)
          if (syncEval.shouldAdoptCloud) {
            console.log(`[Realtime Sync] Updated character received from another device: Lvl ${remoteLvl}`);
            // full_data may carry HP older than a later DM HP write to the row columns: take the columns then.
            const fdDmHp = _rowDmHpNewerThan(incoming, remoteFd.hp);
            if (fdDmHp) {
              if (!remoteFd.hp || typeof remoteFd.hp !== 'object') remoteFd.hp = {};
              remoteFd.hp.current = fdDmHp.current;
              remoteFd.hp.temp = fdDmHp.temp;
              remoteFd.hp._lastDmUpdateTs = fdDmHp.dmTs;
              remoteFd.hp._lastPlayerChangeTs = 0;
            }
            // HP that already arrived over the live lane can be newer than this (slower) full save: keep it.
            const locHp = character.hp || {};
            const remHp = remoteFd.hp || {};
            const locHpTs = Math.max(Number(locHp._lastPlayerChangeTs) || 0, Number(locHp._lastDmUpdateTs) || 0);
            const remHpTs = Math.max(Number(remHp._lastPlayerChangeTs) || 0, Number(remHp._lastDmUpdateTs) || 0);
            if (character.hp && locHpTs > remHpTs) {
              if (!remoteFd.hp || typeof remoteFd.hp !== 'object') remoteFd.hp = {};
              remoteFd.hp.current = locHp.current;
              remoteFd.hp.temp = locHp.temp;
              remoteFd.hp._lastPlayerChangeTs = locHp._lastPlayerChangeTs;
              remoteFd.hp._lastDmUpdateTs = locHp._lastDmUpdateTs;
            }
            remoteFd.id = myCharId;
            remoteFd._hubId = myCharId;
            if (remoteUpdatedAt) {
              remoteFd._cloudUpdatedAt = remoteUpdatedAt;
              remoteFd.lastModified = remoteUpdatedAt;
            }
            if (!Array.isArray(remoteFd.customDb)) remoteFd.customDb = [];
            delete remoteFd._dirtySinceCloudSync;
            remoteFd._cloudSyncRev = CLOUD_SYNC_REV;
            character = remoteFd;
            masterDb = character.customDb;
            if (window.CharStore && typeof window.CharStore._syncExternalCharacterRef === 'function') {
              window.CharStore._syncExternalCharacterRef(character);
            }
            try { localStorage.setItem('dnd35_active_character_id', myCharId); } catch (_) {}
            _commitLocalStorageSave();
            if (window.RuleMaster && typeof RuleMaster.renderTable === 'function') {
              RuleMaster.renderTable();
            }

            renderAll();
            if (typeof syncRulePackCloudContext === 'function') {
              syncRulePackCloudContext(character?.cloudCampaignId || null, { cloudSync: true });
            }
            if (typeof showDiceTopToast === 'function') {
              const msg = `Character updated from another device (${character.classes || 'Level ' + character.level})!`;
              showDiceTopToast({
                title: '⚡ Live Cloud Sync',
                text: msg,
                breakdown: msg,
                color: 'emerald'
              });
            }
          } else if (rowDmHp) {
            _applyRowDmHp(incoming, rowDmHp);
          }
        } else if (rowDmHp) {
          _applyRowDmHp(incoming, rowDmHp);
        }
      });
    }

    let _lastVisibilitySyncTs = 0;
    function initTabVisibilitySync() {
      const handleTabFocus = async () => {
        if (document.visibilityState !== 'visible') return;
        const now = Date.now();
        if (now - _lastVisibilitySyncTs < 5000) return;
        _lastVisibilitySyncTs = now;

        if (!window.SupabaseAuth || window.SupabaseAuth.isLocalMode() || !character) return;
        if (_pendingCloudSync || _cloudSaveTimer || _storageSaveTimer) return;
        const myCharId = character._hubId || character.id;
        if (!myCharId) return;

        try {
          let matched = null;
          if (typeof window.SupabaseAuth.fetchUserCharacterMetaById === 'function' && typeof window.SupabaseAuth.fetchUserCharacterById === 'function') {
            const metaRes = await window.SupabaseAuth.fetchUserCharacterMetaById(myCharId);
            if (!metaRes || !metaRes.ok) return;
            if (!metaRes.row) return;
            if (!character._dirtySinceCloudSync && Number(character._cloudSyncRev || 0) >= CLOUD_SYNC_REV && _sameIsoTs(character._cloudUpdatedAt, metaRes.row.updated_at)) {
              if (_lastCloudSyncDiag) {
                _lastCloudSyncDiag.at = Date.now();
                _lastCloudSyncDiag.status = 'ok';
                _lastCloudSyncDiag.source = 'tab-focus-meta';
                _lastCloudSyncDiag.cloudRowTs = String(metaRes.row.updated_at || '');
                _lastCloudSyncDiag.decision = 'up_to_date_meta';
                _publishCloudSyncDiag();
              }
              return;
            }
            const rowRes = await window.SupabaseAuth.fetchUserCharacterById(myCharId);
            if (!rowRes || !rowRes.ok) return;
            matched = rowRes.row || null;
          } else {
            const cloudChars = await window.SupabaseAuth.fetchUserCharacters();
            if (!Array.isArray(cloudChars)) return;
            matched = cloudChars.find(c => c.id === myCharId) || null;
          }
          if (matched && matched.full_data) {
            const remoteFd = matched.full_data;
            const remoteUpdatedAt = matched.updated_at || '';
            const syncEval = _evaluateCloudSnapshotSync(character, remoteUpdatedAt, remoteFd);
            if (_lastCloudSyncDiag) {
              _lastCloudSyncDiag.at = Date.now();
              _lastCloudSyncDiag.status = 'ok';
              _lastCloudSyncDiag.source = 'tab-focus';
              _lastCloudSyncDiag.localCloudTs = String(character._cloudUpdatedAt || '');
              _lastCloudSyncDiag.localModTs = String(character.lastModified || '');
              _lastCloudSyncDiag.cloudRowTs = String(remoteUpdatedAt || '');
            }

            if (syncEval.isSameSnapshot) {
              if (remoteUpdatedAt && !_sameIsoTs(character._cloudUpdatedAt, remoteUpdatedAt)) {
                character._cloudUpdatedAt = remoteUpdatedAt;
                delete character._dirtySinceCloudSync;
                _commitLocalStorageSave();
              }
              if (syncEval.shouldPushLocal) {
                _pendingCloudSync = true;
                _commitCloudSave();
              }
              if (_lastCloudSyncDiag) _lastCloudSyncDiag.decision = 'same_snapshot';
              return;
            }

            const remoteLvl = Number(remoteFd.level) || (Array.isArray(remoteFd.progression) ? remoteFd.progression.length : 0);

            if (syncEval.shouldAdoptCloud) {
              console.log(`[Tab Focus Sync] Pulled latest character from cloud on tab focus: Lvl ${remoteLvl}`);
              remoteFd.id = myCharId;
              remoteFd._hubId = myCharId;
              delete remoteFd._dirtySinceCloudSync;
              if (remoteUpdatedAt) {
                remoteFd._cloudUpdatedAt = remoteUpdatedAt;
                remoteFd.lastModified = remoteUpdatedAt;
              }
              if (!Array.isArray(remoteFd.customDb)) remoteFd.customDb = [];
              remoteFd._cloudSyncRev = CLOUD_SYNC_REV;
              character = remoteFd;
              masterDb = character.customDb;
              if (window.CharStore && typeof window.CharStore._syncExternalCharacterRef === 'function') {
                window.CharStore._syncExternalCharacterRef(character);
              }
              _commitLocalStorageSave();
              if (_lastCloudSyncDiag) {
                _lastCloudSyncDiag.decision = 'adopted_cloud';
                _publishCloudSyncDiag();
              }
              if (typeof window.SupabaseAuth.updateSyncStatusPill === 'function') {
                window.SupabaseAuth.updateSyncStatusPill('cloud_synced');
              }
              if (window.RuleMaster && typeof RuleMaster.renderTable === 'function') {
                RuleMaster.renderTable();
              }
              renderAll();
              if (typeof syncRulePackCloudContext === 'function') {
                syncRulePackCloudContext(character?.cloudCampaignId || null, { cloudSync: true });
              }
              if (typeof showDiceTopToast === 'function') {
                const msg = `Loaded latest version from cloud (${character.classes || 'Level ' + character.level}).`;
                showDiceTopToast({
                  title: '🔄 Tab Sync',
                  text: msg,
                  breakdown: msg,
                  color: 'emerald'
                });
              }
            } else if (syncEval.shouldPushLocal) {
              _pendingCloudSync = true;
              _commitCloudSave();
              if (_lastCloudSyncDiag) _lastCloudSyncDiag.decision = 'kept_local_push';
            }
          }
        } catch (e) {
          console.warn('initTabVisibilitySync error:', e);
        }
      };

      document.addEventListener('visibilitychange', handleTabFocus);
      window.addEventListener('focus', handleTabFocus);
      window.addEventListener('pageshow', (e) => {
        if (e && e.persisted) {
          _lastVisibilitySyncTs = 0;
          handleTabFocus();
          try { initCharacterRealtimeSync(); } catch (_) {}
        }
      });
      window.addEventListener('online', () => {
        _lastVisibilitySyncTs = 0;
        if (_pendingCloudSync || _cloudSaveTimer || (character && character._dirtySinceCloudSync)) {
          _pendingCloudSync = true;
          _commitCloudSave();
        }
        handleTabFocus();
        try { initCharacterRealtimeSync(); } catch (_) {}
      });
    }

    window.forceCloudSyncPull = async function() {
      if (!window.SupabaseAuth || window.SupabaseAuth.isLocalMode()) {
        showToast('You must be signed in with your Google account to perform this action.', 'error', { wrap: true });
        return;
      }
      try {
        if (_storageSaveTimer) { clearTimeout(_storageSaveTimer); _storageSaveTimer = null; }
        if (_cloudSaveTimer) { clearTimeout(_cloudSaveTimer); _cloudSaveTimer = null; }
        _pendingCloudSync = false;

        const myId = character?._hubId || character?.id || localStorage.getItem('dnd35_active_character_id');
        let matched = null;
        if (myId && typeof window.SupabaseAuth.fetchUserCharacterById === 'function') {
          const rowRes = await window.SupabaseAuth.fetchUserCharacterById(myId);
          if (rowRes && rowRes.ok && rowRes.row) matched = rowRes.row;
        }
        if (!matched) {
          const cloudChars = await window.SupabaseAuth.fetchUserCharacters();
          if (!Array.isArray(cloudChars) || cloudChars.length === 0) {
            showToast('No saved character found in the cloud.', 'error', { wrap: true });
            return;
          }
          matched = cloudChars.find(c => c.id === myId) || cloudChars[0];
        }
        if (matched && matched.full_data) {
          delete matched.full_data._dirtySinceCloudSync;
          character = matched.full_data;
          character.id = matched.id;
          character._hubId = matched.id;
          if (!Array.isArray(character.customDb)) character.customDb = [];
          masterDb = character.customDb;
          if (matched.updated_at) {
            character._cloudUpdatedAt = matched.updated_at;
            character.lastModified = matched.updated_at;
          }
          character._cloudSyncRev = CLOUD_SYNC_REV;
          if (window.CharStore && typeof window.CharStore._syncExternalCharacterRef === 'function') {
            window.CharStore._syncExternalCharacterRef(character);
          }
          try { localStorage.setItem('dnd35_active_character_id', character.id); } catch (_) {}
          _commitLocalStorageSave();
          if (_lastCloudSyncDiag) {
            _lastCloudSyncDiag.at = Date.now();
            _lastCloudSyncDiag.status = 'ok';
            _lastCloudSyncDiag.source = 'manual-pull';
            _lastCloudSyncDiag.cloudRowTs = String(matched.updated_at || '');
            _lastCloudSyncDiag.localCloudTs = String(character._cloudUpdatedAt || '');
            _lastCloudSyncDiag.decision = 'adopted_cloud';
            _publishCloudSyncDiag();
          }
          if (typeof window.SupabaseAuth.updateSyncStatusPill === 'function') {
            window.SupabaseAuth.updateSyncStatusPill('cloud_synced');
          }
          if (window.RuleMaster && typeof RuleMaster.renderTable === 'function') {
            RuleMaster.renderTable();
          }
          renderAll();
          if (typeof syncRulePackCloudContext === 'function') {
            syncRulePackCloudContext(character?.cloudCampaignId || null, { cloudSync: true });
          }
          if (typeof showDiceTopToast === 'function') {
            const msg = `"${character.name}" (${character.classes || 'Level ' + character.level}) loaded successfully!`;
            showDiceTopToast({
              title: '✅ Pulled from Cloud',
              text: msg,
              breakdown: msg,
              color: 'emerald'
            });
          } else {
            alert(`"${character.name}" loaded from the cloud successfully!`);
          }
        }
      } catch (err) {
        showToast('Error pulling data from cloud: ' + err.message, 'error', { wrap: true });
      }
    };

    window.forceCloudSyncPush = async function() {
      if (!window.SupabaseAuth || window.SupabaseAuth.isLocalMode()) {
        showToast('You must be signed in with your Google account to perform this action.', 'error', { wrap: true });
        return;
      }
      if (!character) return;
      try {
        if (_storageSaveTimer) { clearTimeout(_storageSaveTimer); _storageSaveTimer = null; }
        if (_cloudSaveTimer) { clearTimeout(_cloudSaveTimer); _cloudSaveTimer = null; }
        _pendingCloudSync = false;
        _lastVisibilitySyncTs = Date.now();

        if (Array.isArray(masterDb)) {
          character.customDb = masterDb;
        }
        const nowIso = new Date().toISOString();
        character.lastModified = nowIso;
        character._cloudUpdatedAt = nowIso;
        _commitLocalStorageSave();

        const res = await window.SupabaseAuth.upsertUserCharacter(character);
        if (res) {
          if (res.updated_at) {
            character._cloudUpdatedAt = res.updated_at;
            character.lastModified = res.updated_at;
            character._cloudSyncRev = CLOUD_SYNC_REV;
            delete character._dirtySinceCloudSync;
            _commitLocalStorageSave();
          }
          if (typeof showDiceTopToast === 'function') {
            const msg = `"${character.name}" saved to the cloud successfully!`;
            showDiceTopToast({
              title: '☁️ Pushed to Cloud',
              text: msg,
              breakdown: msg,
              color: 'emerald'
            });
          } else {
            alert(`"${character.name}" saved to the cloud successfully!`);
          }
        }
      } catch (err) {
        showToast('Error pushing data to cloud: ' + err.message, 'error', { wrap: true });
      }
    };

    // =========================================================================
    // 🎟️ KAMPANYAYA KATILIM VE CANLI REALTIME YÖNETİMİ
    // =========================================================================
    function openJoinCampaignModal(prefilledCode = '') {
      if (window.CalmModals && typeof window.CalmModals.openJoinCampaignModal === 'function') {
        window.CalmModals.openJoinCampaignModal(prefilledCode);
      }
    }

    async function leaveCurrentCampaign() {
      if (!character.cloudCampaignId) return;
      if (!(await DnDUI.confirm('Are you sure you want to leave this campaign?', { tone: 'danger' }))) return;

      try {
        await window.SupabaseAuth.leaveCampaign(character.cloudCampaignId, character.id);
      } catch (e) {
        console.warn('leaveCampaign warning:', e);
      }

      detachCampaignDb(character.cloudCampaignId);
      character.cloudCampaignId = null;
      character.campaignInviteCode = null;
      character.campaignName = null;
      if (typeof syncRulePackCloudContext === 'function') {
        syncRulePackCloudContext(null, { cloudSync: false });
      }
      saveStateToStorage();
      updateCampaignNavButton();
      if (window.CalmModals && typeof window.CalmModals.close === 'function') {
        window.CalmModals.close(window.CalmModals.IDS?.JOIN_CAMPAIGN || 'calm-modal-join-campaign');
      }
      showToast('You have left the campaign. Your character remains safely stored independently.', 'info', { wrap: true });
    }

    function updateCampaignNavButton() {
      const badge = window._modalsMounted !== false ? document.getElementById('settings-campaign-badge') : null;
      if (character?.campaignInviteCode) {
        if (badge) badge.textContent = character.campaignInviteCode;
      } else {
        if (badge) badge.textContent = 'Not Linked';
      }
    }

    // ── Campaign DB (CAMPAIGN_PACKS_DESIGN.md, phase 3) ──
    // The sheet keeps the character's copies of its cloud campaign's rule packs current (campaign_db.js).
    // Copies of a Hub-only (local) campaign are kept current by the Hub; without a cloud campaign the sheet
    // does not touch them.
    let _campaignDbSyncSeq = 0;
    let _campaignDbSubscribedId = null;

    function campaignDbCloudReady() {
      return Boolean(window.CampaignDb && window.SupabaseAuth && typeof window.SupabaseAuth.fetchCampaignPacks === 'function'
        && !(typeof window.SupabaseAuth.isLocalMode === 'function' && window.SupabaseAuth.isLocalMode()));
    }

    function refreshAfterCampaignDbChange() {
      masterDb = character.customDb;
      saveStateToStorage(true);
      if (window.RuleMaster && typeof RuleMaster.renderTable === 'function') {
        try { RuleMaster.renderTable(); } catch (e) { reportError('char_hud:refreshAfterCampaignDbChange', e); }
      }
      if (typeof renderAll === 'function') renderAll();
    }

    async function syncCampaignDbFromCloud(reason) {
      const campId = character && character.cloudCampaignId;
      if (!campId || !campaignDbCloudReady()) return null;
      const seq = ++_campaignDbSyncSeq;
      let packs;
      try {
        packs = await window.SupabaseAuth.fetchCampaignPacks(campId);
      } catch (err) {
        if (!err.missingTable) console.warn('Campaign DB sync:', err.message || err);
        return null;
      }
      // A newer sync started, or the sheet switched character / campaign while this one was loading.
      if (seq !== _campaignDbSyncSeq || !character || character.cloudCampaignId !== campId) return null;
      return applyCampaignDbPacks(campId, packs, reason);
    }

    function applyCampaignDbPacks(campId, packs, reason) {
      if (!Array.isArray(character.customDb)) character.customDb = [];
      const res = CampaignDb.reconcile(character.customDb, packs, {
        campaignId: campId,
        used: CampaignDb.collectUsedRefs(character)
      });
      if (!res.changed) return res;
      refreshAfterCampaignDbChange();
      if (reason !== 'load' && typeof showDiceTopToast === 'function') {
        const parts = [];
        if (res.added) parts.push(`${res.added} added`);
        if (res.updated + res.adopted) parts.push(`${res.updated + res.adopted} updated`);
        if (res.removed) parts.push(`${res.removed} removed`);
        if (res.keptRemoved) parts.push(`${res.keptRemoved} kept (in use, removed by the DM)`);
        showDiceTopToast({
          title: 'Campaign DB Updated',
          formula: character.campaignName || 'Campaign rule packs',
          breakdown: parts.join(' • ') || 'Rule pack entries refreshed.',
          total: 'OK',
          icon: '🏰'
        });
      }
      if (res.skipped.length) {
        console.warn('Campaign DB: skipped entries that clash with this character\'s own entries:', res.skipped.map(s => s.name));
      }
      return res;
    }

    function initCampaignDbSync(campaignId, reason) {
      if (!campaignId || !campaignDbCloudReady()) return;
      if (typeof window.SupabaseAuth.subscribeCampaignPacks === 'function') {
        if (_campaignDbSubscribedId && _campaignDbSubscribedId !== campaignId) {
          window.SupabaseAuth.unsubscribeCampaignPacks(_campaignDbSubscribedId);
        }
        _campaignDbSubscribedId = campaignId;
        window.SupabaseAuth.subscribeCampaignPacks(campaignId, () => { syncCampaignDbFromCloud('realtime'); });
      }
      syncCampaignDbFromCloud(reason || 'load');
    }

    // Leaving the campaign: the copies stay on the character, marked detached, and are no longer updated.
    function detachCampaignDb(campaignId) {
      _campaignDbSyncSeq++;
      if (_campaignDbSubscribedId && window.SupabaseAuth && typeof window.SupabaseAuth.unsubscribeCampaignPacks === 'function') {
        window.SupabaseAuth.unsubscribeCampaignPacks(_campaignDbSubscribedId);
      }
      _campaignDbSubscribedId = null;
      if (!window.CampaignDb || !character || !Array.isArray(character.customDb)) return;
      let changed = false;
      character.customDb.forEach(e => {
        const t = CampaignDb.getTag(e);
        if (t && t.campaignId === campaignId && t.status !== 'detached') { t.status = 'detached'; changed = true; }
      });
      if (changed) refreshAfterCampaignDbChange();
    }

    function syncRulePackCloudContext(campaignId, opts = {}) {
      const rpi = window.RulePackImporter;
      if (!rpi) return;
      const cleanId = campaignId ? String(campaignId).trim() : null;
      const wantCloudSync = Boolean(opts && opts.cloudSync);
      const reg = window.RulesetRegistry;
      const charRs = (reg && typeof reg.resolveEntityRuleset === 'function' && character)
        ? (reg.resolveEntityRuleset(character, { allowLegacyDefault: true }) || 'dnd35')
        : String(character?.ruleset || 'dnd35').trim().toLowerCase();
      try {
        if (typeof rpi.setActiveRulesetContext === 'function') {
          rpi.setActiveRulesetContext(charRs);
        }
        if (wantCloudSync && typeof rpi.syncCloudPacks === 'function') {
          Promise.resolve(rpi.syncCloudPacks({ activeCampaignId: cleanId, activeRuleset: charRs })).catch((err) => {
            if (typeof reportError === 'function') reportError('char_hud:syncRulePackCloudContext', err);
          });
        } else if (typeof rpi.setActiveCampaignContext === 'function') {
          Promise.resolve(rpi.setActiveCampaignContext(cleanId)).catch((err) => {
            if (typeof reportError === 'function') reportError('char_hud:setActiveCampaignContext', err);
          });
        }
      } catch (err) {
        if (typeof reportError === 'function') reportError('char_hud:syncRulePackCloudContext', err);
      }
    }

    function initCampaignRealtimeListener(campaignId) {
      if (!campaignId || !window.SupabaseAuth) return;

      window.SupabaseAuth.subscribeCampaignRealtime(campaignId, {
        onHpChange: (evt) => {
          if (!evt || !character || (evt.characterId !== character.id && evt.characterId !== character._hubId)) return;
          // Realtime's old row carries only the primary key, so every save of this character's row (the player's
          // own autosave, the Hub syncing it) reaches here. Only a DM HP write moves last_dm_hp_update_ts past
          // what this sheet already applied or changed itself; anything else is not a DM event.
          const hp = character.hp || {};
          const dmTs = Number(evt.lastDmHpUpdateTs) || 0;
          if (!dmTs || dmTs <= (Number(hp._lastDmUpdateTs) || 0) || dmTs <= (Number(hp._lastPlayerChangeTs) || 0)) return;
          const newHp = Number(evt.currentHp);
          const newTemp = Number(evt.tempHp) || 0;
          const curHp = Number(hp.current);
          if (!Number.isFinite(newHp)) return;
          const delta = Number.isFinite(curHp) ? newHp - curHp : 0;
          if (delta === 0 && newTemp === (Number(hp.temp) || 0)) {
            hp._lastDmUpdateTs = dmTs;
            return;
          }
          if (typeof window.handleIncomingDmHpEvent === 'function') {
            window.handleIncomingDmHpEvent({
              type: 'DM_HP_UPDATE',
              charId: evt.characterId,
              delta: delta,
              currentHp: newHp,
              maxHp: Number(hp.max) || newHp,
              tempHp: newTemp,
              timestamp: dmTs,
              charName: character.name
            });
          }
        }
      });
    }

    function openSettingsModal(opts = {}) {
      const tab = typeof opts === 'string' ? opts : (opts?.tab || 'appearance');
      if (window.CalmModals && typeof window.CalmModals.openSettingsModal === 'function') {
        window.CalmModals.openSettingsModal(tab);
        verifySettingsGeminiApiKey(false);
      }
    }

    function closeSettingsModal() {
      if (window.CalmModals && typeof window.CalmModals.close === 'function') {
        window.CalmModals.close(window.CalmModals.IDS?.SETTINGS || 'calm-modal-settings');
      }
    }
    if (typeof window !== 'undefined') {
      window.closeSettingsModal = closeSettingsModal;
    }

    function openHouseRulesModal() {
      if (window.CalmModals && typeof window.CalmModals.openTableRulesModal === 'function') {
        window.CalmModals.openTableRulesModal();
      }
    }

    function onHouseRuleCritCapChange(val) {
      if (!character.houseRules) character.houseRules = {};
      character.houseRules.critCapMin = Number(val) || 15;
      saveStateToStorage(true);
      if (typeof recalculateOffense === 'function') recalculateOffense();
      showDiceTopToast({
        icon: '🎯',
        title: 'Critical Threat Cap Updated',
        breakdown: `Critical threat range can expand up to a maximum of ${character.houseRules.critCapMin}-20.`,
        total: `Cap: ${character.houseRules.critCapMin}`
      });
    }

    function onHouseRuleKeenStackingChange(val) {
      if (!character.houseRules) character.houseRules = {};
      character.houseRules.keenImpCritStacking = val;
      saveStateToStorage(true);
      if (typeof recalculateOffense === 'function') recalculateOffense();
      showDiceTopToast({
        icon: '⚔️',
        title: 'Critical Stacking Rule Updated',
        breakdown: val === 'stack_diminishing' ? 'Keen and Imp. Critical stack (+1 threat range).' : (val === 'full' ? 'Full Threat Doubling active (4x).' : 'RAW Core 3.5e: Does not stack.'),
        total: val
      });
    }

    function onHouseRulePrecisionChange(val) {
      if (!character.houseRules) character.houseRules = {};
      character.houseRules.precisionDamageRule = val;
      saveStateToStorage(true);
      if (typeof recalculateOffense === 'function') recalculateOffense();
      showDiceTopToast({
        icon: '🗡️',
        title: 'Precision Damage Rule Updated',
        breakdown: val === 'once_per_turn' ? 'Precision dice apply only to the first hit per turn.' : 'Applies to each qualifying hit.',
        total: val
      });
    }

    function onHouseRuleLongRestHealingChange(val) {
      if (!character.houseRules) character.houseRules = {};
      const nextMode = val === 'raw' ? 'raw' : 'full';
      character.houseRules.longRestHealing = nextMode;
      const doc = window.CharStore?.getDoc?.();
      if (doc && doc !== character) {
        if (!doc.houseRules) doc.houseRules = {};
        doc.houseRules.longRestHealing = nextMode;
      }
      saveStateToStorage(true);
      showDiceTopToast({
        icon: '🌙',
        title: 'Long Rest Healing Rule Updated',
        breakdown: nextMode === 'raw' ? 'RAW 3.5e: Restores 1 HP per character level per 8 hours.' : 'House Rule: Long Rest restores full Max HP.',
        total: nextMode === 'raw' ? 'RAW (+1/Lv)' : 'Full HP'
      });
    }

    function updateActionEconomyUI() {
      if (!character.tactical) character.tactical = {};
      if (!character.tactical.spentActions) character.tactical.spentActions = {};

      if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
        window.Sheet.play.scheduleRender({ dirty: ['turn'] });
      }
    }

    function toggleActionEconomy(type) {
      if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
        window.CharStore._syncExternalCharacterRef(character);
      }
      window.CharStore.dispatch({
        type: 'combat/toggleAction',
        label: `Toggle Action (${type})`,
        payload: { type },
        meta: { label: `Toggle Action (${type})`, cloudSync: false }
      });
      updateActionEconomyUI();
    }

    function resetActionEconomy() {
      if (!character) return;
      if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
        window.CharStore._syncExternalCharacterRef(character);
      }
      window.CharStore.dispatch({
        type: 'combat/resetActions',
        label: 'Reset Action Economy',
        payload: {},
        meta: { label: 'Reset Action Economy', cloudSync: false }
      });
      updateActionEconomyUI();
    }
    window.resetActionEconomy = resetActionEconomy;

    function consumeActionEconomy(actionTypeOrString, sourceLabel = '') {
      if (!character) return false;
      if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
        window.CharStore._syncExternalCharacterRef(character);
      }
      const actLbl = `Consume Action${sourceLabel ? ': ' + sourceLabel : ''}`;
      window.CharStore.dispatch({
        type: 'combat/consumeAction',
        label: actLbl,
        payload: { actionType: actionTypeOrString, sourceLabel },
        meta: { label: actLbl, cloudSync: false }
      });
      const out = typeof window.CharStore.getLastOutcome === 'function' ? window.CharStore.getLastOutcome() : null;
      updateActionEconomyUI();
      if (out && out.alreadySpent && typeof showDiceTopToast === 'function') {
        const roundNum = out.round || Number(character.encounterRound || character.tactical?.round) || 1;
        showDiceTopToast({
          icon: '⚠️',
          title: 'Extra Action Used',
          breakdown: `${out.spentLabel || 'Action'} was already spent in Round ${roundNum}${sourceLabel ? ' • ' + sourceLabel : ''}.`,
          total: 'Extra Action'
        }, { stack: true, toastId: 'action-economy-overuse-toast' });
      }
      return out ? Boolean(out.consumed) : true;
    }
    window.consumeActionEconomy = consumeActionEconomy;

    function setHouseRuleSkillConsolidation(isMerged) {
      if (!character.settings) character.settings = {};
      character.settings.mergeSkills = !!isMerged;
      saveStateToStorage(true);
      updateHouseRuleSkillConsolidationUI();
      renderSkills();
      showDiceTopToast({
        icon: isMerged ? '🔗' : '📂',
        title: 'House Rule Updated',
        breakdown: isMerged
          ? 'Consolidated Skills (7 Groups) enabled.'
          : `Switched to Standard ${(typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRulesetDisplayName === 'function') ? RuleEngine.getRulesetDisplayName(character) : 'D&D 3.5e'} RAW mode.`,
        total: isMerged ? 'Consolidated' : 'RAW'
      });
    }

    function updateHouseRuleSkillConsolidationUI() {
      const isMerged = character?.settings?.mergeSkills !== false;
      const btnMerged = document.getElementById('hr-skill-mode-merged-btn');
      const btnRaw = document.getElementById('hr-skill-mode-raw-btn');
      const checkMerged = document.getElementById('hr-skill-mode-merged-check');
      const checkRaw = document.getElementById('hr-skill-mode-raw-check');

      if (btnMerged && btnRaw) {
        const conGroups = (typeof getConsolidatedSkillGroups === 'function')
          ? getConsolidatedSkillGroups()
          : (typeof window !== 'undefined' && window.getConsolidatedSkillGroups ? window.getConsolidatedSkillGroups() : []);
        const gCount = (conGroups && conGroups.length > 0) ? conGroups.length : 7;
        const mergedTitle = btnMerged.querySelector('.font-black');
        if (mergedTitle) {
          mergedTitle.textContent = `Consolidated Skills (${gCount} Groups)`;
        }

        if (isMerged) {
          btnMerged.className = 'p-2.5 rounded-lg border-2 text-left transition flex items-center justify-between bg-emerald-950/70 border-emerald-500 text-emerald-300 shadow-sm cursor-pointer';
          btnRaw.className = 'p-2.5 rounded-lg border-2 text-left transition flex items-center justify-between bg-slate-900 border-slate-700 text-slate-400 hover:border-slate-500 cursor-pointer';
          if (checkMerged) checkMerged.classList.remove('hidden');
          if (checkRaw) checkRaw.classList.add('hidden');
        } else {
          btnMerged.className = 'p-2.5 rounded-lg border-2 text-left transition flex items-center justify-between bg-slate-900 border-slate-700 text-slate-400 hover:border-slate-500 cursor-pointer';
          btnRaw.className = 'p-2.5 rounded-lg border-2 text-left transition flex items-center justify-between bg-sky-950/70 border-sky-500 text-sky-300 shadow-sm cursor-pointer';
          if (checkMerged) checkMerged.classList.add('hidden');
          if (checkRaw) checkRaw.classList.remove('hidden');
        }
      }
    }

    async function saveSettingsApiKey() {
      const input = document.getElementById('settings-gemini-api-key');
      const val = input?.value?.trim() || '';
      if (!val) {
        showToast('Please enter a valid Gemini API key.', 'error', { wrap: true });
        return;
      }
      localStorage.setItem('gemini_api_key', val);
      if (window.RuleMaster) {
        RuleMaster._cachedTaskModels = {};
        RuleMaster._discoveredApiModels = null;
        RuleMaster._cachedModels = null;
        RuleMaster.updateApiKeyUi();
      }
      const ok = await verifySettingsGeminiApiKey(true);
      if (ok) {
        showToast('Your Google Gemini API Key has been saved and verified (🟢 Active)!', 'success', { wrap: true });
      } else {
        showToast('Key saved, but Google Gemini server could not verify it. Please check your key.', 'warning', { wrap: true });
      }
    }

    async function clearSettingsApiKey() {
      if ((await DnDUI.confirm('Are you sure you want to delete your Gemini API key?', { tone: 'danger' }))) {
        localStorage.removeItem('gemini_api_key');
        localStorage.removeItem('dnd35_gemini_discovered_models');
        const input = document.getElementById('settings-gemini-api-key');
        if (input) input.value = '';
        if (window.RuleMaster) {
          RuleMaster._cachedTaskModels = {};
          RuleMaster._discoveredApiModels = null;
          RuleMaster._cachedModels = null;
          RuleMaster.updateApiKeyUi();
        }
        verifySettingsGeminiApiKey(true);
        showToast('🗑️ Your API Key has been removed.', 'success', { wrap: true });
      }
    }

    async function diagnoseSettingsApiKey() {
      if (window.RuleMaster && typeof RuleMaster.showDiagnosticsModal === 'function') {
        return RuleMaster.showDiagnosticsModal();
      }
      showToast('RuleMaster is not loaded yet. Please refresh the page.', 'error', { wrap: true });
    }

    const TAB_INACTIVE_CLASSES = ['bg-slate-800', 'hover:bg-slate-700', 'text-slate-200', 'hover:text-white', 'border-slate-700', 'hover:border-slate-500', 'shadow-md'];
    const TAB_ACTIVE_CLASSES = ['bg-gradient-to-r', 'from-red-600', 'to-rose-600', 'text-white', 'border-red-400', 'shadow-lg', 'shadow-red-950/60', 'ring-2', 'ring-red-400/40'];

    let _isRestoringScroll = false;
    let _restoreScrollTimers = [];

    function cancelScrollRestoration() {
      if (_isRestoringScroll) {
        _isRestoringScroll = false;
        _restoreScrollTimers.forEach(t => clearTimeout(t));
        _restoreScrollTimers = [];
      }
    }

    // Cancel restoration if user manually scrolls or touches
    window.addEventListener('wheel', cancelScrollRestoration, { passive: true });
    window.addEventListener('touchstart', cancelScrollRestoration, { passive: true });
    window.addEventListener('keydown', (e) => {
      if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Space', 'Home', 'End'].includes(e.code)) {
        cancelScrollRestoration();
      }
    }, { passive: true });

    let _scrollSaveTimer = null;
    function persistScrollPosition() {
      if (_isRestoringScroll) return;
      try {
        const curTab = localStorage.getItem('dnd35_active_tab') || 'tab-combat';
        const y = window.scrollY || document.documentElement.scrollTop || 0;
        localStorage.setItem('dnd35_scroll_' + curTab, y);
        localStorage.setItem('dnd35_last_scroll_y', y);
      } catch (e) { reportError('char_hud:persistScrollPosition', e); }
    }

    window.addEventListener('scroll', () => {
      if (_isRestoringScroll) return;
      if (_scrollSaveTimer) return;
      _scrollSaveTimer = setTimeout(() => {
        _scrollSaveTimer = null;
        persistScrollPosition();
      }, 100);
    }, { passive: true });

    window.addEventListener('beforeunload', persistScrollPosition);
    const _tabScrollMap = new Map();
    window.addEventListener('pagehide', () => {
      persistScrollPosition();
      try { if (character) saveStateToStorage(false); } catch (_) {}
    });

    const ALL_SHEET_TABS = ['tab-combat', 'tab-spells', 'tab-core', 'tab-inventory', 'tab-dice'];
    const _dirtyTabs = new Set(ALL_SHEET_TABS);
    let _calmLastCombatSyncVer = -1;

    function renderTabIfNeeded(tabId, force = false) {
      if (!tabId) tabId = 'tab-combat';
      if (!force && !_dirtyTabs.has(tabId)) return;
      _dirtyTabs.delete(tabId);
      if (tabId === 'tab-core') _dirtyTabs.delete('tab-skills');
      if (tabId === 'tab-skills') _dirtyTabs.delete('tab-core');

      switch (tabId) {
        case 'tab-combat': {
          if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.syncOwnership === 'function') {
            window.Sheet.play.syncOwnership();
          }
          const docVer = (window.CharStore && typeof window.CharStore.getDocVersion === 'function')
            ? window.CharStore.getDocVersion()
            : -2;
          if (docVer !== _calmLastCombatSyncVer) {
            _calmLastCombatSyncVer = docVer;
            try { if (typeof syncAutomatedCombatPins === 'function') syncAutomatedCombatPins(character); } catch (e) { console.error('syncAutomatedCombatPins error:', e); }
            try { if (typeof ensureActiveModifiersPool === 'function') ensureActiveModifiersPool(); } catch (e) { console.error('ensureActiveModifiersPool error:', e); }
            try {
              if (window.DnDUI && typeof window.DnDUI.renderConditionWarningBanner === 'function') {
                window.DnDUI.renderConditionWarningBanner(character, 'combat-condition-warning-banner');
              }
            } catch (e) { console.error('renderConditionWarningBanner error:', e); }
            if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
              window.Sheet.play.scheduleRender({ dirty: ['turn', 'offense', 'drawers', 'maneuvers', 'spells', 'items', 'skills'] });
            }
          } else if (force && window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
            window.Sheet.play.scheduleRender({ dirty: ['turn', 'offense', 'drawers', 'maneuvers', 'spells', 'items', 'skills'] });
          } else if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.activate === 'function') {
            window.Sheet.play.activate();
          }
          break;
        }
        case 'tab-spells': {
          if (window.Sheet && window.Sheet.prep && typeof window.Sheet.prep.syncOwnership === 'function') {
            window.Sheet.prep.syncOwnership();
          }
          if (force && window.Sheet && window.Sheet.prep && typeof window.Sheet.prep.scheduleRender === 'function') {
            window.Sheet.prep.scheduleRender({ dirty: ['rhythm', 'summary', 'workspace', 'routines'] });
          } else if (window.Sheet && window.Sheet.prep && typeof window.Sheet.prep.activate === 'function') {
            window.Sheet.prep.activate();
          }
          break;
        }
        case 'tab-core':
        case 'tab-skills': {
          if (window.Sheet && window.Sheet.build && typeof window.Sheet.build.syncOwnership === 'function') {
            window.Sheet.build.syncOwnership();
          }
          if (force && window.Sheet && window.Sheet.build && typeof window.Sheet.build.scheduleRender === 'function') {
            window.Sheet.build.scheduleRender();
          } else if (window.Sheet && window.Sheet.build && typeof window.Sheet.build.activate === 'function') {
            window.Sheet.build.activate();
          }
          break;
        }
        case 'tab-inventory': {
          if (window.Sheet && window.Sheet.gear && typeof window.Sheet.gear.syncOwnership === 'function') {
            window.Sheet.gear.syncOwnership();
          }
          if (force && window.Sheet && window.Sheet.gear && typeof window.Sheet.gear.scheduleRender === 'function') {
            window.Sheet.gear.scheduleRender();
          } else if (window.Sheet && window.Sheet.gear && typeof window.Sheet.gear.activate === 'function') {
            window.Sheet.gear.activate();
          }
          break;
        }
        case 'tab-dice':
          try { renderDiceHistory(); } catch (e) { console.error('renderDiceHistory error:', e); }
          try { if (typeof updateDicePoolDisplay === 'function') updateDicePoolDisplay(); } catch (e) { reportError('char_hud:renderTabIfNeeded', e); }
          try { if (typeof initDiceColor === 'function') initDiceColor(); } catch (e) { reportError('char_hud:renderTabIfNeeded', e); }
          try { if (typeof renderCustomTemplates === 'function') renderCustomTemplates(); } catch (e) { reportError('char_hud:renderTabIfNeeded', e); }
          break;
      }
    }
    window.renderTabIfNeeded = renderTabIfNeeded;

    function scrollMobileTabIntoView(tabId) {
      const target = document.getElementById(tabId);
      if (!target || !window.matchMedia('(max-width: 767px)').matches) return;
      const tabTop = Math.max(0, Math.round(target.getBoundingClientRect().top + window.scrollY - 8));
      const memY = _tabScrollMap.has(tabId) ? _tabScrollMap.get(tabId) : (parseInt(localStorage.getItem('dnd35_scroll_' + tabId), 10) || 0);
      window.scrollTo({ top: Math.max(tabTop, memY), left: 0, behavior: 'instant' });
    }

    function switchTab(tabId, isRestoration = false) {
      if (tabId === 'tab-defense') tabId = 'tab-core';
      if (tabId === 'tab-database') {
        if (!isRestoration) {
          if (window.DnDUI && typeof window.DnDUI.openRuleCrafter === 'function') {
            window.DnDUI.openRuleCrafter({ allowCharacterScope: true });
          } else if (typeof openSettingsModal === 'function') {
            openSettingsModal('backup');
          }
        }
        return;
      }
      let prevTab = null;
      try {
        prevTab = localStorage.getItem('dnd35_active_tab') || 'tab-combat';
        if (!isRestoration && prevTab && prevTab !== tabId) {
          const curY = window.scrollY || document.documentElement.scrollTop || 0;
          _tabScrollMap.set(prevTab, curY);
          localStorage.setItem('dnd35_scroll_' + prevTab, curY);
          localStorage.setItem('dnd35_last_scroll_y', curY);
        }
        localStorage.setItem('dnd35_active_tab', tabId);
      } catch (e) { reportError('char_hud:switchTab', e); }

      document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
      const target = document.getElementById(tabId);
      if (target) target.classList.remove('hidden');

      renderTabIfNeeded(tabId, false);
      if (!isRestoration && prevTab !== tabId) scrollMobileTabIntoView(tabId);
      if (window.Sheet && window.Sheet.spine && typeof window.Sheet.spine.onTabChanged === 'function') {
        window.Sheet.spine.onTabChanged(tabId);
      }
    }

    function restoreActiveTabAndScroll() {
      try {
        let savedTab = localStorage.getItem('dnd35_active_tab');
        if (savedTab === 'tab-defense') savedTab = 'tab-core';
        if (savedTab === 'tab-database') savedTab = 'tab-combat';
        const targetTab = (savedTab && document.getElementById(savedTab)) ? savedTab : 'tab-combat';

        switchTab(targetTab, true);

        const savedScrollStr = localStorage.getItem('dnd35_scroll_' + targetTab) ?? localStorage.getItem('dnd35_last_scroll_y');
        const targetY = parseInt(savedScrollStr, 10);

        if (!isNaN(targetY) && targetY > 0) {
          _isRestoringScroll = true;
          window.scrollTo({ top: targetY, left: 0, behavior: 'instant' });
          requestAnimationFrame(() => {
            if (_isRestoringScroll) {
              window.scrollTo({ top: targetY, left: 0, behavior: 'instant' });
              _isRestoringScroll = false;
            }
          });
        }
      } catch (e) {
        console.error('restoreActiveTabAndScroll error:', e);
      }
    }

    function normalizeCharacterSpellcasting(char) {
      if (!char) return;
      if (!char.spellcasting || typeof char.spellcasting !== 'object') {
        char.spellcasting = {};
      }
      const sc = char.spellcasting;
      const toSlotsArray = (raw) => {
        if (Array.isArray(raw)) return raw;
        if (raw && typeof raw === 'object') {
          return Object.entries(raw).map(([lvl, val]) => {
            if (val && typeof val === 'object') {
              return {
                level: Number(val.level ?? lvl),
                daily: Number(val.daily ?? val.max ?? 0),
                used: Number(val.used ?? 0),
                dmBonus: Number(val.dmBonus ?? 0)
              };
            }
            return { level: Number(lvl), daily: Number(val) || 0, used: 0 };
          });
        }
        return [];
      };

      sc.slots = toSlotsArray(sc.slots);
      sc.preparedSlots = toSlotsArray(sc.preparedSlots);
      sc.divineSlots = toSlotsArray(sc.divineSlots);

      if (char.spellSlots && typeof char.spellSlots === 'object' && sc.slots.length === 0) {
        sc.slots = toSlotsArray(char.spellSlots);
      }
      if (!Array.isArray(sc.knownSpells)) sc.knownSpells = [];
      if (!Array.isArray(sc.preparedSpells)) sc.preparedSpells = [];
      if (!Array.isArray(sc.divineSpells)) sc.divineSpells = [];
    }

    function renderAll(options = {}) {
      if (_unsupportedRulesetLock) {
        _renderUnsupportedRulesetGuard(_unsupportedRulesetLock);
        return;
      }
      if (!character) {
        if (window.BUNDLED_CHARACTER_DATA) {
          character = JSON.parse(JSON.stringify(window.BUNDLED_CHARACTER_DATA));
        } else {
          console.warn('renderAll: character is null and no bundled data available');
          return;
        }
      }

      if (window.SchemaMigrator && typeof window.SchemaMigrator.upgradeCharacterToV3 === 'function' && character.schemaVersion !== 3) {
        character = window.SchemaMigrator.upgradeCharacterToV3(character);
      }
      if (!Array.isArray(character.skills)) {
        character.skills = Object.values(character.skills || {});
        if (typeof ensureAllSkills === 'function') ensureAllSkills(character);
      }
      normalizeCharacterSpellcasting(character);

      // Recalculate RAW D&D 3.5e character state, equipment bonuses, and active buffs
      if (typeof RuleEngine !== 'undefined' && RuleEngine.recalculateCharacter) {
        try {
          const ceVal = character.tactical?.combatExpertise !== undefined ? character.tactical.combatExpertise : (parseInt(document.getElementById('combat-expertise-val')?.textContent) || 0);
          const fdVal = character.tactical?.fightingDefensively !== undefined ? character.tactical.fightingDefensively : false;
          const tdVal = character.tactical?.totalDefense !== undefined ? character.tactical.totalDefense : false;
          const chargeVal = character.tactical?.charge !== undefined ? character.tactical.charge : false;

          const tacticalOpts = {
            combatExpertise: ceVal,
            fightingDefensively: fdVal,
            totalDefense: tdVal,
            charge: chargeVal
          };
          if (window.CharStore && typeof window.CharStore.recompute === 'function') {
            window.CharStore._syncExternalCharacterRef(character);
            if (!(options && options.skipRecompute)) {
              window.CharStore.recompute(tacticalOpts);
            }
          } else {
            RuleEngine.recalculateCharacter(character, (typeof masterDb !== 'undefined' ? masterDb : []), tacticalOpts);
          }
        } catch (e) {
          console.error('recalculateCharacter error:', e);
        }
      }

      if (typeof applyWallpaperSettings === 'function') applyWallpaperSettings();

      const _sheetOwns = (zone) => !!(window.Sheet && window.Sheet.regions && window.Sheet.regions.owns(zone));

      // 1. Core Hero HUD & Profile (Always rendered immediately so top bar and stats stay live; skip redundant recompute!)
      if (!_sheetOwns('hud')) {
        try { renderHUD({ skipRecompute: true }); } catch (e) { console.error('renderHUD error:', e); }
      }
      if (!_sheetOwns('profile')) {
        try { renderCharacterProfile(); } catch (e) { console.error('renderCharacterProfile error:', e); }
      }

      // 2. Mark all 7 tabs dirty and render only the currently active tab (or all tabs if explicitly requested)
      ALL_SHEET_TABS.forEach(t => _dirtyTabs.add(t));

      if (options && options.allTabs) {
        ALL_SHEET_TABS.forEach(t => renderTabIfNeeded(t, true));
      } else {
        let activeTab = 'tab-combat';
        try {
          const savedTab = localStorage.getItem('dnd35_active_tab');
          if (savedTab && ALL_SHEET_TABS.includes(savedTab)) activeTab = savedTab;
        } catch (e) { reportError('char_hud:renderAll', e); }
        renderTabIfNeeded(activeTab, true);
      }

      if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
        const derived = (window.CharStore && typeof window.CharStore.getSheet === 'function')
          ? window.CharStore.getSheet()
          : (window.CharStore && typeof window.CharStore.getState === 'function' ? window.CharStore.getState().sheet : null);
        window.Sheet.bus.emit(['*'], { source: 'renderAll', derived });
      }
    }

    let _dmModeCache = { raw: null, key: '', value: false };
    function isCurrentCampaignDmMode() {
      if (!character) return false;
      try {
        const hubRaw = localStorage.getItem('dnd35_hub_db');
        if (!hubRaw) {
          _dmModeCache = { raw: null, key: '', value: false };
          return false;
        }
        const cacheKey = `${character._hubId || character.id || ''}|${character.campaignId || ''}|${character.cloudCampaignId || ''}`;
        if (_dmModeCache.raw === hubRaw && _dmModeCache.key === cacheKey) {
          return _dmModeCache.value;
        }
        const hubDb = JSON.parse(hubRaw);
        let result = false;
        if (hubDb && Array.isArray(hubDb.campaigns)) {
          let campId = character.campaignId || character.cloudCampaignId || null;
          if (Array.isArray(hubDb.characters)) {
            const charId = character._hubId || character.id;
            const hubChar = charId ? hubDb.characters.find(c => c.id === charId) : null;
            if (hubChar && hubChar.campaignId !== undefined) {
              campId = hubChar.campaignId;
            }
          }
          if (campId && campId !== 'all' && campId !== 'unassigned') {
            const camp = hubDb.campaigns.find(cp => cp.id === campId || (cp.cloudCampaignId && cp.cloudCampaignId === campId));
            if (camp) {
              if (camp.isDmMode) result = true;
              else if (camp.parentId) {
                const parentCamp = hubDb.campaigns.find(cp => cp.id === camp.parentId || (cp.cloudCampaignId && cp.cloudCampaignId === camp.parentId));
                if (parentCamp && parentCamp.isDmMode) result = true;
              }
            }
          }
        }
        _dmModeCache = { raw: hubRaw, key: cacheKey, value: result };
        return result;
      } catch (e) {
        return false;
      }
    }

    function renderHUD(options = {}) {
      if (!character) return;
      if (typeof updateRoundDisplays === 'function') updateRoundDisplays();
      if (window.Sheet && window.Sheet.bus) window.Sheet.bus.emit(['hud'], { source: 'renderHUD' });
    }

    // 👤 CHARACTER IDENTITY & PROFILE (Karakter Özellikleri)
    function getDynamicCharacterEmoji(race = '', gender = '', classes = '') {
      const r = (race || '').toLowerCase().trim();
      const g = (gender || '').toLowerCase().trim();
      const c = (classes || '').toLowerCase().trim();

      const isFemale = g.includes('fem') || g.includes('woman') || g === 'f';

      const isElf = r.includes('elf');
      const isDwarf = r.includes('dwarf');
      const isOrc = r.includes('orc');
      const isHalfling = r.includes('halfling') || r.includes('gnome');
      const isDragon = r.includes('dragon') || r.includes('kobold');
      const isTiefling = r.includes('tiefling') || r.includes('fiend') || r.includes('demon');
      const isAasimar = r.includes('aasimar') || r.includes('celestial') || r.includes('angel');

      const isArcane = c.includes('sorcerer') || c.includes('wizard') || c.includes('mage') || c.includes('warmage') || c.includes('warlock');
      const isMartial = c.includes('warblade') || c.includes('fighter') || c.includes('barbarian') || c.includes('crusader') || c.includes('swordsage') || c.includes('knight');
      const isDivine = c.includes('cleric') || c.includes('paladin') || c.includes('druid') || c.includes('favored');
      const isRogue = c.includes('rogue') || c.includes('scout') || c.includes('ninja') || c.includes('assassin') || c.includes('thief');
      const isRanger = c.includes('ranger');
      const isBard = c.includes('bard');
      const isMonk = c.includes('monk');

      // Specific race overrides
      if (isDragon) return '🐲';
      if (isTiefling) return '😈';
      if (isOrc) return isArcane ? (isFemale ? '🧙‍♀️' : '🧙‍♂️') : '👹';
      if (isAasimar) return '👼';

      // Specific class / role combinations
      if (isArcane) {
        if (isElf) return isFemale ? '🧝‍♀️' : '🧝‍♂️';
        if (isDwarf) return '🧔';
        return isFemale ? '🧙‍♀️' : '🧙‍♂️';
      }
      if (isBard) return '🪕';
      if (isMonk) return isFemale ? '🧘‍♀️' : '🧘‍♂️';
      if (isRanger) return isElf ? (isFemale ? '🧝‍♀️' : '🧝‍♂️') : '🏹';
      if (isRogue) return '🥷';
      if (isDivine) {
        if (c.includes('druid')) return '🌿';
        if (c.includes('paladin')) return '🛡️';
        return isFemale ? '🧝‍♀️' : '☀️';
      }
      if (isMartial) {
        if (c.includes('barbarian')) return '🪓';
        if (isDwarf) return '🧔';
        if (isElf) return isFemale ? '🧝‍♀️' : '🧝‍♂️';
        return isFemale ? '🤺' : '⚔️';
      }

      // Race fallbacks
      if (isDwarf) return '🧔';
      if (isElf) return isFemale ? '🧝‍♀️' : '🧝‍♂️';
      if (isHalfling) return isFemale ? '🧑‍🌾' : '🧒';

      // Default fallback
      return isFemale ? '🧙‍♀️' : '🧙‍♂️';
    }

    function resizeAndCompressImage(file, maxWidth = 400, maxHeight = 400, quality = 0.85) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = reject;
        reader.onload = (e) => {
          const img = new Image();
          img.onerror = reject;
          img.onload = () => {
            let width = img.width;
            let height = img.height;
            if (width > height) {
              if (width > maxWidth) {
                height = Math.round((height * maxWidth) / width);
                width = maxWidth;
              }
            } else {
              if (height > maxHeight) {
                width = Math.round((width * maxHeight) / height);
                height = maxHeight;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);
            const dataUrl = canvas.toDataURL('image/jpeg', quality);
            resolve(dataUrl);
          };
          img.src = e.target.result;
        };
        reader.readAsDataURL(file);
      });
    }

    function triggerPortraitUpload() {
      const input = document.getElementById('profile-portrait-file-input');
      if (input) {
        input.value = '';
        input.click();
      }
    }

    async function handlePortraitFileUpload(event) {
      const file = event.target?.files?.[0];
      if (!file) return;
      try {
        const compressedUrl = await resizeAndCompressImage(file, 800, 1000, 0.88);
        if (!character) character = {};
        character.portrait = compressedUrl;
        initPortraitSettings();
        applyPortraitSettings();
        renderCharacterProfile();
        saveStateToStorage(true);
      } catch (err) {
        console.warn('Canvas compression error, using direct FileReader:', err);
        const reader = new FileReader();
        reader.onload = (e) => {
          if (!character) character = {};
          character.portrait = e.target.result;
          initPortraitSettings();
          applyPortraitSettings();
          renderCharacterProfile();
          saveStateToStorage(true);
        };
        reader.readAsDataURL(file);
      }
    }

    async function promptPortraitUrl() {
      const current = character?.portrait && !character.portrait.startsWith('data:') ? character.portrait : '';
      const url = await DnDUI.prompt('Enter an image URL for the character portrait:\n(e.g., https://example.com/character.jpg)', current, { inputType: 'url' });
      if (url === null) return;
      const clean = url.trim();
      if (!clean) {
        await removeCharacterPortrait();
      } else {
        if (!character) character = {};
        character.portrait = clean;
        initPortraitSettings();
        applyPortraitSettings();
        renderCharacterProfile();
        saveStateToStorage(true);
      }
    }

    async function removeCharacterPortrait() {
      if (character?.portrait) {
        if (!(await DnDUI.confirm('Are you sure you want to remove the custom portrait and revert to the dynamic class icon?', { tone: 'danger' }))) return;
        delete character.portrait;
        delete character.portraitPosition;
        delete character.portraitFit;
        delete character.portraitScale;
      }
      const input = document.getElementById('profile-portrait-file-input');
      if (input) input.value = '';
      applyPortraitSettings();
      renderCharacterProfile();
      saveStateToStorage(true);
    }

    // 👤 KARAKTER RESMİ ODAKLAMA & BOYUTLANDIRMA SİSTEMİ
    let isDraggingPortrait = false;
    let portraitDragStartX = 0;
    let portraitDragStartY = 0;
    let portraitDragStartPosXPct = 50;
    let portraitDragStartYPct = 20;

    function initPortraitSettings() {
      if (!character) character = {};
      if (!character.portraitPosition) character.portraitPosition = '50% 20%';
      if (!character.portraitFit) character.portraitFit = 'cover';
      if (!Number.isFinite(Number(character.portraitScale))) character.portraitScale = 1;
    }

    function setPortraitScale(scale) {
      initPortraitSettings();
      const s = Math.max(1, Math.min(3, Math.round((Number(scale) || 1) * 100) / 100));
      character.portraitScale = s;
      saveStateToStorage(true);
      renderCharacterProfile();
    }

    function setPortraitTransform(x, y, scale) {
      initPortraitSettings();
      const clampedX = Math.max(0, Math.min(100, Math.round(Number(x) || 0)));
      const clampedY = Math.max(0, Math.min(100, Math.round(Number(y) || 0)));
      const s = Math.max(1, Math.min(3, Math.round((Number(scale) || 1) * 100) / 100));
      character.portraitPosition = `${clampedX}% ${clampedY}%`;
      character.portraitScale = s;
      saveStateToStorage(true);
      renderCharacterProfile();
    }

    function setPortraitPositionPercent(x, y) {
      initPortraitSettings();
      const clampedX = Math.max(0, Math.min(100, Math.round(x)));
      const clampedY = Math.max(0, Math.min(100, Math.round(y)));
      character.portraitPosition = `${clampedX}% ${clampedY}%`;
      saveStateToStorage(true);
      renderCharacterProfile();
    }

    function onPortraitDragStart(e) {
      if (e.target.tagName === 'BUTTON' || e.target.closest('button') || e.target.tagName === 'SELECT') return;
      if (!character?.portrait) return;
      isDraggingPortrait = true;
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      portraitDragStartX = clientX;
      portraitDragStartY = clientY;

      const current = parsePositionPercentages(character?.portraitPosition || '50% 20%');
      portraitDragStartPosXPct = current.x;
      portraitDragStartYPct = current.y;

      const vp = document.getElementById('portrait-interactive-viewport');
      if (vp) {
        vp.classList.remove('cursor-grab');
        vp.classList.add('cursor-grabbing');
      }

      window.addEventListener('mousemove', onPortraitDragMove);
      window.addEventListener('mouseup', onPortraitDragEnd);
      window.addEventListener('touchmove', onPortraitDragMove, { passive: false });
      window.addEventListener('touchend', onPortraitDragEnd);
    }

    function onPortraitDragMove(e) {
      if (!isDraggingPortrait) return;
      if (e.touches) e.preventDefault();

      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;

      const vp = document.getElementById('portrait-interactive-viewport');
      const rect = vp ? vp.getBoundingClientRect() : { width: 160, height: 200 };

      const deltaX = clientX - portraitDragStartX;
      const deltaY = clientY - portraitDragStartY;

      let newX = portraitDragStartPosXPct - (deltaX / (rect.width || 160)) * 100;
      let newY = portraitDragStartYPct - (deltaY / (rect.height || 200)) * 100;

      newX = Math.max(0, Math.min(100, Math.round(newX)));
      newY = Math.max(0, Math.min(100, Math.round(newY)));

      initPortraitSettings();
      character.portraitPosition = `${newX}% ${newY}%`;
      applyPortraitSettings();
    }

    function onPortraitDragEnd() {
      if (!isDraggingPortrait) return;
      isDraggingPortrait = false;

      const vp = document.getElementById('portrait-interactive-viewport');
      if (vp) {
        vp.classList.remove('cursor-grabbing');
        vp.classList.add('cursor-grab');
      }

      window.removeEventListener('mousemove', onPortraitDragMove);
      window.removeEventListener('mouseup', onPortraitDragEnd);
      window.removeEventListener('touchmove', onPortraitDragMove);
      window.removeEventListener('touchend', onPortraitDragEnd);

      saveStateToStorage(true);
      renderCharacterProfile();
    }

    function onPortraitFitChange() {
      const sel = document.getElementById('portrait-fit-select');
      if (!sel) return;
      initPortraitSettings();
      character.portraitFit = sel.value;
      applyPortraitSettings();
      saveStateToStorage(true);
      renderCharacterProfile();
    }

    function setPortraitFitPreset(fit) {
      initPortraitSettings();
      character.portraitFit = fit;
      saveStateToStorage(true);
      renderCharacterProfile();
    }

    function applyPortraitSettings() {
      initPortraitSettings();
      const hasPortrait = Boolean(character && character.portrait);
      const _m = (id) => (window._modalsMounted ? document.getElementById(id) : null);
      const miniImg = _m('portrait-mini-img');
      const miniFallback = _m('portrait-mini-fallback');
      const fallbackIcon = _m('portrait-fallback-icon');
      const statusBadge = _m('portrait-status-badge');
      const removeBtn = _m('profile-portrait-remove-btn');
      const fitSel = _m('portrait-fit-select');
      const coordsBadge = _m('portrait-pos-coords');
      const gridGuide = _m('portrait-grid-guide');

      const parsedPos = parsePositionPercentages(character?.portraitPosition || '50% 20%');
      const position = `${parsedPos.x}% ${parsedPos.y}%`;
      const fit = character?.portraitFit || 'cover';

      if (coordsBadge) {
        coordsBadge.textContent = `📍 X: ${Math.round(parsedPos.x)}%, Y: ${Math.round(parsedPos.y)}%`;
      }
      if (fitSel) fitSel.value = fit;

      const race = _m('profile-edit-race')?.value || character?.race || 'Human';
      const gender = _m('profile-edit-gender')?.value || character?.gender || 'Male';
      const classes = character?.classes || '';
      const emoji = getDynamicCharacterEmoji(race, gender, classes);

      if (!hasPortrait) {
        if (miniImg) {
          miniImg.style.backgroundImage = 'none';
          miniImg.classList.add('hidden');
        }
        if (miniFallback) miniFallback.classList.remove('hidden');
        if (fallbackIcon) fallbackIcon.textContent = emoji;
        if (statusBadge) {
          statusBadge.textContent = 'Dynamic Icon';
          statusBadge.className = 'badge bg-slate-800 text-slate-400 border border-slate-700 text-[10px]';
        }
        if (removeBtn) removeBtn.classList.add('hidden');
        if (gridGuide) gridGuide.classList.add('hidden');
      } else {
        if (miniImg) {
          miniImg.classList.remove('hidden');
          miniImg.style.backgroundImage = `url("${character.portrait}")`;
          miniImg.style.backgroundPosition = position;
          miniImg.style.backgroundSize = fit;
          miniImg.style.filter = 'none';
        }
        if (miniFallback) miniFallback.classList.add('hidden');
        if (statusBadge) {
          statusBadge.textContent = 'Custom Image Active';
          statusBadge.className = 'badge bg-emerald-950 text-emerald-300 border border-emerald-700 text-[10px] font-bold';
        }
        if (removeBtn) removeBtn.classList.remove('hidden');
        if (gridGuide) gridGuide.classList.remove('hidden');
      }

      // Live update hero card if present in DOM
      const topAvatarHeroDiv = document.querySelector('#core-top-avatar-box > div:first-child');
      if (topAvatarHeroDiv && hasPortrait) {
        topAvatarHeroDiv.style.backgroundPosition = position;
        topAvatarHeroDiv.style.backgroundSize = fit;
      }
      if (window.Sheet && window.Sheet.spine && typeof window.Sheet.spine.renderSpine === 'function') {
        window.Sheet.spine.renderSpine();
      }
    }

    // 🌌 FULL PAGE WALLPAPER & ATMOSPHERE SYSTEM
    const WALLPAPER_THEMES = {
      'dark-blue': {
        filter: 'saturate(0.85) contrast(1.1) brightness(0.75)',
        gradient: (op) => `linear-gradient(180deg, rgba(8, 14, 30, ${op * 0.95}) 0%, rgba(15, 23, 42, ${op * 0.85}) 50%, rgba(8, 14, 30, ${op}) 100%)`
      },
      'mystic-purple': {
        filter: 'hue-rotate(250deg) saturate(0.9) contrast(1.1) brightness(0.7)',
        gradient: (op) => `linear-gradient(180deg, rgba(20, 10, 35, ${op * 0.95}) 0%, rgba(35, 15, 60, ${op * 0.85}) 50%, rgba(12, 6, 22, ${op}) 100%)`
      },
      'crimson': {
        filter: 'hue-rotate(330deg) saturate(0.95) contrast(1.1) brightness(0.7)',
        gradient: (op) => `linear-gradient(180deg, rgba(35, 10, 15, ${op * 0.95}) 0%, rgba(60, 15, 25, ${op * 0.85}) 50%, rgba(18, 5, 10, ${op}) 100%)`
      },
      'emerald': {
        filter: 'hue-rotate(85deg) saturate(0.85) contrast(1.05) brightness(0.7)',
        gradient: (op) => `linear-gradient(180deg, rgba(8, 28, 18, ${op * 0.95}) 0%, rgba(14, 45, 28, ${op * 0.85}) 50%, rgba(6, 18, 12, ${op}) 100%)`
      },
      'monochrome': {
        filter: 'grayscale(0.65) contrast(1.15) brightness(0.65)',
        gradient: (op) => `linear-gradient(180deg, rgba(10, 12, 16, ${op * 0.95}) 0%, rgba(16, 20, 26, ${op * 0.85}) 50%, rgba(6, 8, 10, ${op}) 100%)`
      },
      'natural': {
        filter: 'contrast(1.05) brightness(0.7)',
        gradient: (op) => `linear-gradient(180deg, rgba(8, 14, 30, ${op * 0.88}) 0%, rgba(10, 16, 32, ${op * 0.75}) 50%, rgba(8, 14, 30, ${op * 0.92}) 100%)`
      }
    };

    function initWallpaperIfEmpty() {
      if (!character) character = {};
      if (!character.wallpaper) {
        character.wallpaper = {
          image: '',
          position: 'center center',
          fit: 'cover',
          theme: 'dark-blue',
          opacity: 0.75,
          blur: 1
        };
      }
    }

    let isDraggingWallpaper = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragStartPosXPct = 50;
    let dragStartPosYPct = 50;

    function parsePositionPercentages(posStr = '50% 50%') {
      if (!posStr) return { x: 50, y: 50 };
      const s = String(posStr).trim().toLowerCase();
      const map = {
        'center center': { x: 50, y: 50 },
        'center top': { x: 50, y: 0 },
        'center bottom': { x: 50, y: 100 },
        'left top': { x: 0, y: 0 },
        'left center': { x: 0, y: 50 },
        'left bottom': { x: 0, y: 100 },
        'right top': { x: 100, y: 0 },
        'right center': { x: 100, y: 50 },
        'right bottom': { x: 100, y: 100 },
        'top': { x: 50, y: 0 },
        'bottom': { x: 50, y: 100 },
        'left': { x: 0, y: 50 },
        'right': { x: 100, y: 50 },
        'center': { x: 50, y: 50 }
      };
      if (map[s]) return map[s];

      const parts = s.replace(/%/g, '').split(/\s+/);
      if (parts.length === 2) {
        const x = parseFloat(parts[0]);
        const y = parseFloat(parts[1]);
        return {
          x: isNaN(x) ? 50 : Math.max(0, Math.min(100, x)),
          y: isNaN(y) ? 50 : Math.max(0, Math.min(100, y))
        };
      }
      return { x: 50, y: 50 };
    }

    function setWallpaperPositionPercent(x, y) {
      initWallpaperIfEmpty();
      const clampedX = Math.max(0, Math.min(100, Math.round(x)));
      const clampedY = Math.max(0, Math.min(100, Math.round(y)));
      character.wallpaper.position = `${clampedX}% ${clampedY}%`;
      applyWallpaperSettings();
      saveStateToStorage(true);
    }

    function onWallpaperDragStart(e) {
      if (e.target.tagName === 'BUTTON' || e.target.closest('button')) return;
      isDraggingWallpaper = true;
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      dragStartX = clientX;
      dragStartY = clientY;

      const current = parsePositionPercentages(character?.wallpaper?.position || '50% 50%');
      dragStartPosXPct = current.x;
      dragStartPosYPct = current.y;

      const phone = document.getElementById('wallpaper-mini-phone');
      if (phone) {
        phone.classList.remove('cursor-grab');
        phone.classList.add('cursor-grabbing');
      }

      window.addEventListener('mousemove', onWallpaperDragMove);
      window.addEventListener('mouseup', onWallpaperDragEnd);
      window.addEventListener('touchmove', onWallpaperDragMove, { passive: false });
      window.addEventListener('touchend', onWallpaperDragEnd);
    }

    function onWallpaperDragMove(e) {
      if (!isDraggingWallpaper) return;
      if (e.touches) e.preventDefault();

      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;

      const phone = document.getElementById('wallpaper-mini-phone');
      const rect = phone ? phone.getBoundingClientRect() : { width: 300, height: 200 };

      const deltaX = clientX - dragStartX;
      const deltaY = clientY - dragStartY;

      let newX = dragStartPosXPct - (deltaX / (rect.width || 300)) * 100;
      let newY = dragStartPosYPct - (deltaY / (rect.height || 200)) * 100;

      newX = Math.max(0, Math.min(100, Math.round(newX)));
      newY = Math.max(0, Math.min(100, Math.round(newY)));

      if (!character) character = {};
      initWallpaperIfEmpty();
      character.wallpaper.position = `${newX}% ${newY}%`;
      applyWallpaperSettings();
    }

    function onWallpaperDragEnd() {
      if (!isDraggingWallpaper) return;
      isDraggingWallpaper = false;

      const phone = document.getElementById('wallpaper-mini-phone');
      if (phone) {
        phone.classList.remove('cursor-grabbing');
        phone.classList.add('cursor-grab');
      }

      window.removeEventListener('mousemove', onWallpaperDragMove);
      window.removeEventListener('mouseup', onWallpaperDragEnd);
      window.removeEventListener('touchmove', onWallpaperDragMove);
      window.removeEventListener('touchend', onWallpaperDragEnd);

      saveStateToStorage(true);
    }

    function applyWallpaperSettings() {
      const wp = character?.wallpaper;
      const layer = document.getElementById('app-wallpaper-layer');
      const imgEl = document.getElementById('app-wallpaper-img');
      const overlayEl = document.getElementById('app-wallpaper-overlay');

      const _m = (id) => (window._modalsMounted ? document.getElementById(id) : null);
      const miniImg = _m('wallpaper-mini-img');
      const miniOverlay = _m('wallpaper-mini-overlay');
      const statusBadge = _m('wallpaper-status-badge');
      const clearBtn = _m('wallpaper-clear-btn');
      const fitSel = _m('wallpaper-fit-select');
      const themeSel = _m('wallpaper-theme-select');
      const opSlider = _m('wallpaper-opacity-slider');
      const opVal = _m('wallpaper-opacity-val');
      const blurSlider = _m('wallpaper-blur-slider');
      const blurVal = _m('wallpaper-blur-val');
      const coordsBadge = _m('wallpaper-pos-coords');

      if (!wp || !wp.image) {
        document.body.classList.remove('has-wallpaper');
        if (layer) layer.style.display = 'none';
        if (statusBadge) {
          statusBadge.textContent = 'Default Theme';
          statusBadge.className = 'badge bg-slate-800 text-slate-400 border border-slate-700 text-[10px]';
        }
        if (clearBtn) clearBtn.classList.add('hidden');
        if (miniImg) miniImg.style.backgroundImage = 'none';
        if (miniOverlay) miniOverlay.style.background = 'rgba(15, 23, 42, 0.9)';
        if (coordsBadge) coordsBadge.textContent = '📍 X: %50, Y: %50';
        return;
      }

      document.body.classList.add('has-wallpaper');
      if (layer) layer.style.display = 'block';

      const parsedPos = parsePositionPercentages(wp.position || '50% 50%');
      const position = `${parsedPos.x}% ${parsedPos.y}%`;
      const fit = wp.fit || 'cover';
      const themeKey = wp.theme || 'dark-blue';
      const opacity = typeof wp.opacity === 'number' ? wp.opacity : 0.75;
      const blur = typeof wp.blur === 'number' ? wp.blur : 1;

      const themeConf = WALLPAPER_THEMES[themeKey] || WALLPAPER_THEMES['dark-blue'];

      // Apply to full page background
      if (imgEl) {
        imgEl.style.backgroundImage = `url("${wp.image}")`;
        imgEl.style.backgroundPosition = position;
        imgEl.style.backgroundSize = fit;
        imgEl.style.filter = `${themeConf.filter} blur(${blur}px)`;
      }
      if (overlayEl) {
        overlayEl.style.background = themeConf.gradient(opacity);
      }

      // Apply to mini phone preview in modal
      if (miniImg) {
        miniImg.style.backgroundImage = `url("${wp.image}")`;
        miniImg.style.backgroundPosition = position;
        miniImg.style.backgroundSize = fit;
        miniImg.style.filter = `${themeConf.filter} blur(${Math.min(blur, 2)}px)`;
      }
      if (miniOverlay) {
        miniOverlay.style.background = themeConf.gradient(opacity);
      }

      // Update UI controls in modal
      if (statusBadge) {
        statusBadge.textContent = 'Custom Image Active';
        statusBadge.className = 'badge bg-purple-950 text-purple-300 border border-purple-700 text-[10px] font-bold';
      }
      if (clearBtn) clearBtn.classList.remove('hidden');
      if (fitSel) fitSel.value = fit;
      if (themeSel) themeSel.value = themeKey;
      if (opSlider) opSlider.value = Math.round(opacity * 100);
      if (opVal) opVal.textContent = `%${Math.round(opacity * 100)}`;
      if (blurSlider) blurSlider.value = blur;
      if (blurVal) blurVal.textContent = `${blur}px`;
      if (coordsBadge) {
        coordsBadge.textContent = `📍 X: %${Math.round(parsedPos.x)}, Y: %${Math.round(parsedPos.y)}`;
      }
    }

    function triggerWallpaperUpload() {
      const input = document.getElementById('profile-wallpaper-file-input');
      if (input) {
        input.value = '';
        input.click();
      }
    }

    async function handleWallpaperFileUpload(event) {
      const file = event.target?.files?.[0];
      if (!file) return;
      try {
        const compressedUrl = await resizeAndCompressImage(file, 1280, 720, 0.75);
        initWallpaperIfEmpty();
        character.wallpaper.image = compressedUrl;
        applyWallpaperSettings();
        saveStateToStorage(true);
      } catch (err) {
        console.warn('Wallpaper compression error, using FileReader:', err);
        const reader = new FileReader();
        reader.onload = (e) => {
          initWallpaperIfEmpty();
          character.wallpaper.image = e.target.result;
          applyWallpaperSettings();
          saveStateToStorage(true);
        };
        reader.readAsDataURL(file);
      }
    }

    async function promptWallpaperUrl() {
      const current = character?.wallpaper?.image && !character.wallpaper.image.startsWith('data:') ? character.wallpaper.image : '';
      const url = await DnDUI.prompt('Enter an image URL for the page background:\n(e.g., https://images.unsplash.com/photo-xxx.jpg)', current, { inputType: 'url' });
      if (url === null) return;
      const clean = url.trim();
      if (!clean) {
        await clearWallpaper();
      } else {
        initWallpaperIfEmpty();
        character.wallpaper.image = clean;
        applyWallpaperSettings();
        saveStateToStorage(true);
      }
    }

    async function clearWallpaper() {
      if (character?.wallpaper?.image) {
        if (!(await DnDUI.confirm('Are you sure you want to remove the custom page background?', { tone: 'danger' }))) return;
      }
      if (character) {
        character.wallpaper = null;
      }
      const input = document.getElementById('profile-wallpaper-file-input');
      if (input) input.value = '';
      applyWallpaperSettings();
      saveStateToStorage(true);
    }

    function onWallpaperFitChange() {
      initWallpaperIfEmpty();
      const sel = document.getElementById('wallpaper-fit-select');
      if (sel) character.wallpaper.fit = sel.value;
      applyWallpaperSettings();
      saveStateToStorage(true);
    }

    function onWallpaperThemeChange() {
      initWallpaperIfEmpty();
      const sel = document.getElementById('wallpaper-theme-select');
      if (sel) character.wallpaper.theme = sel.value;
      applyWallpaperSettings();
      saveStateToStorage(true);
    }

    function onWallpaperOpacityChange() {
      initWallpaperIfEmpty();
      const slider = document.getElementById('wallpaper-opacity-slider');
      if (slider) {
        const val = parseInt(slider.value) || 75;
        character.wallpaper.opacity = val / 100;
        const label = document.getElementById('wallpaper-opacity-val');
        if (label) label.textContent = `%${val}`;
      }
      applyWallpaperSettings();
      saveStateToStorage(true);
    }

    function onWallpaperBlurChange() {
      initWallpaperIfEmpty();
      const slider = document.getElementById('wallpaper-blur-slider');
      if (slider) {
        const val = parseInt(slider.value) || 1;
        character.wallpaper.blur = val;
        const label = document.getElementById('wallpaper-blur-val');
        if (label) label.textContent = `${val}px`;
      }
      applyWallpaperSettings();
      saveStateToStorage(true);
    }

    function renderCharacterProfile() {
      if (!character) return;
      if (typeof applyWallpaperSettings === 'function') applyWallpaperSettings();
      if (window.Sheet && window.Sheet.bus) window.Sheet.bus.emit(['profile', 'hud'], { source: 'renderCharacterProfile' });
    }

    function openProfileEditModal(focusSection = 'identity') {
      if (!window.CalmModals) return;
      if (['abilities', 'pointbuy', 'roll', 'manual'].includes(focusSection) && typeof window.CalmModals.openAbilityScoresModal === 'function') {
        window.CalmModals.openAbilityScoresModal(focusSection);
        return;
      }
      if (focusSection === 'portrait' && typeof window.CalmModals.openPortraitModal === 'function') {
        window.CalmModals.openPortraitModal();
        return;
      }
      if (typeof window.CalmModals.openRaceTemplateModal === 'function') {
        window.CalmModals.openRaceTemplateModal(focusSection === 'template' ? 'templates' : 'races');
      }
    }

    // =========================================================================
    // 🧬 D&D 3.5E RAW SRD RACIAL SYSTEM (STANDART IRK ENTEGRASYONU)
    // =========================================================================
    function escapeRaceHtml(str) {
      return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function isRaceEntry(e) {
      return !!(window.SrdCompendium && typeof window.SrdCompendium.isRaceEntry === 'function' && window.SrdCompendium.isRaceEntry(e));
    }

    // Homebrew races: character.customEntries (V3 copy-on-write), character.customDb (user-authored entries and
    // campaign pack copies; unmodified SRD snapshots are excluded) merged and de-duplicated by id.
    function getHomebrewRaceEntries() {
      const out = [];
      const seen = new Set();
      const push = (e) => {
        if (!e || typeof e !== 'object' || !e.name || !isRaceEntry(e)) return;
        const id = String(e.id || e.name).toLowerCase();
        if (seen.has(id)) return;
        seen.add(id);
        out.push(e);
      };
      if (character && character.customEntries && typeof character.customEntries === 'object') {
        Object.values(character.customEntries).forEach(push);
      }
      const db = (character && Array.isArray(character.customDb)) ? character.customDb : [];
      db.forEach((e) => {
        if (e && e._snapshot && e._snapshot.origin === 'srd-snapshot' && !(e.origin && /^(override|variant|homebrew)$/.test(e.origin.mode))) return;
        push(e);
      });
      return out;
    }

    // Resolve a race by id or name: homebrew sources first, then the SRD compendium.
    function resolveRaceEntry(nameOrId, allowPartial = false) {
      const q = String(nameOrId || '').trim().toLowerCase();
      if (!q) return null;
      const hb = getHomebrewRaceEntries();
      let hit = hb.find((e) => String(e.id || '').toLowerCase() === q || String(e.name).toLowerCase() === q);
      if (hit) return hit;
      const C = window.SrdCompendium;
      if (C && typeof C.getById === 'function') {
        const byId = C.getById(String(nameOrId).trim());
        if (byId && isRaceEntry(byId)) return byId;
      }
      if (C && typeof C.getByName === 'function') {
        const byName = C.getByName(nameOrId, 'Race');
        if (byName) return byName;
      }
      const catalog = (C && typeof C.getAllLoaded === 'function') ? C.getAllLoaded() : [];
      hit = catalog.find((e) => isRaceEntry(e) && String(e.name || '').toLowerCase().trim() === q);
      if (!hit && allowPartial) hit = hb.concat(catalog.filter(isRaceEntry)).find((e) => String(e.name || '').toLowerCase().includes(q));
      return hit || null;
    }

    // Legacy localStorage 'dnd35_custom_races' is superseded by character.customDb; migrate once, then drop the key.
    function ensureCustomRacesLoaded() {
      try {
        const cachedRacesJson = localStorage.getItem('dnd35_custom_races');
        if (!cachedRacesJson) return;
        const cachedRaces = JSON.parse(cachedRacesJson);
        if (character && Array.isArray(cachedRaces)) {
          const myRs = _activeCharRuleset();
          const reg = window.RulesetRegistry;
          if (!Array.isArray(character.customDb)) character.customDb = [];
          cachedRaces.forEach((r) => {
            if (!r || !r.name) return;
            const rRs = reg && typeof reg.resolveEntityRuleset === 'function' ? reg.resolveEntityRuleset(r, { allowLegacyDefault: true }) : String(r.ruleset || 'dnd35').trim().toLowerCase();
            if (rRs !== myRs) return;
            if (!getHomebrewRaceEntries().some((e) => String(e.name).toLowerCase() === String(r.name).toLowerCase())) {
              addHomebrewRaceEntry(Object.assign({}, r, { ruleset: myRs }));
            }
          });
          localStorage.removeItem('dnd35_custom_races');
        }
      } catch (e) {
        console.warn('Failed to migrate legacy custom races:', e);
      }
    }

    function addHomebrewRaceEntry(raceObj) {
      if (!character || !raceObj || !raceObj.name) return null;
      if (!Array.isArray(character.customDb)) character.customDb = [];
      const slug = String(raceObj.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      const entry = Object.assign({}, raceObj, {
        schemaVersion: 3,
        id: raceObj.id || ('race-hb-' + slug),
        type: 'Race',
        blueprint: raceObj.blueprint || 'race',
        origin: Object.assign({}, raceObj.origin || {}, { mode: 'homebrew' })
      });
      const idx = character.customDb.findIndex((e) => e && (e.id === entry.id || String(e.name).toLowerCase() === String(entry.name).toLowerCase()));
      if (idx >= 0) character.customDb[idx] = entry;
      else character.customDb.push(entry);
      return entry;
    }

    const RACE_PICKER_CORE_CATEGORY = 'Core D&D 3.5e RAW Races';
    const RACE_PICKER_EXPANDED_CATEGORY = 'Expanded Official Races';

    // Picker rows come only from Race records: `icon` and `tags` (the 'core' tag marks the PHB races) are record data.
    function getAllRacesForSpotlight() {
      ensureCustomRacesLoaded();
      const C = window.SrdCompendium;
      const catalog = (C && typeof C.getAllLoaded === 'function') ? C.getAllLoaded() : [];
      const known = new Set();
      const core = [];
      const expanded = [];
      catalog.forEach((item) => {
        if (!item || !item.name || String(item.type || '').toLowerCase() === 'template' || !isRaceEntry(item)) return;
        if (known.has(item.name.toLowerCase())) return;
        known.add(item.name.toLowerCase());
        const tags = Array.isArray(item.tags) ? item.tags.map((t) => String(t).toLowerCase()) : [];
        const isCore = tags.includes('core');
        (isCore ? core : expanded).push({
          id: item.id,
          name: item.name,
          label: item.name,
          category: isCore ? RACE_PICKER_CORE_CATEGORY : RACE_PICKER_EXPANDED_CATEGORY,
          icon: item.icon || '🧬',
          size: item.size || 'Medium',
          speed: item.baseSpeed || 30,
          tags: tags.concat([String(item.source || '').toLowerCase()]).filter(Boolean)
        });
      });
      const byName = (a, b) => a.name.localeCompare(b.name);
      const list = core.sort(byName).concat(expanded.sort(byName));
      getHomebrewRaceEntries().forEach((item) => {
        if (String(item.type || '').toLowerCase() === 'template' || known.has(item.name.toLowerCase())) return;
        known.add(item.name.toLowerCase());
        list.push({
          id: item.id,
          name: item.name,
          label: item.name + ' (Homebrew)',
          category: 'Homebrew Races',
          icon: item.icon || '🔮',
          size: item.size || 'Medium',
          speed: item.baseSpeed || 30,
          tags: ['homebrew', item.name.toLowerCase()]
        });
      });
      return list;
    }


    function selectRaceItem(raceName) {
      if (!character || !raceName) return;
      character.race = raceName;
      if (typeof applyRaceToCharacter === 'function') applyRaceToCharacter(raceName);
      saveStateToStorage(true);
      renderAll();
    }


    function getAllTemplatesForSpotlight() {
      if (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getAllTemplates === 'function') {
        return window.SrdCompendium.getAllTemplates();
      }
      const catalog = (window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function')
        ? window.SrdCompendium.getAllLoaded()
        : [];
      return catalog.filter(item => item && item.type === 'Template');
    }

    function resolveTemplateEntry(idOrName) {
      if (!idOrName) return null;
      if (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getTemplate === 'function') {
        const found = window.SrdCompendium.getTemplate(idOrName);
        if (found) return found;
      }
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getMasterDbEntry === 'function') {
        return RuleEngine.getMasterDbEntry(idOrName, 'Template');
      }
      return null;
    }


    function syncCharacterTemplateAbilities() {
      if (!character) return;
      if (!Array.isArray(character.specialAbilities)) character.specialAbilities = [];

      // Remove old template-granted traits
      character.specialAbilities = character.specialAbilities.filter(a => {
        if (!a || typeof a !== 'object') return true;
        if (a.isTemplateTrait) return false;
        const src = String(a.source || '').toLowerCase();
        return !src.endsWith('template');
      });

      const activeEntries = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getCharacterActiveTemplateEntries === 'function')
        ? RuleEngine.getCharacterActiveTemplateEntries(character)
        : [];

      activeEntries.forEach(t => {
        if (!t) return;
        const srcLabel = `${t.name} Template`;
        const traitsToPush = [
          ...(Array.isArray(t.specialAttacks) ? t.specialAttacks.map(sa => ({ text: sa, action: 'Standard / Attack' })) : []),
          ...(Array.isArray(t.specialQualities) ? t.specialQualities.map(sq => ({ text: sq, action: 'Passive' })) : [])
        ];
        traitsToPush.forEach(item => {
          const rawText = String(item.text || '').trim();
          if (!rawText) return;
          const shortTitle = rawText.split('(')[0].trim() || rawText;
          const fullTitle = `${shortTitle} (${t.name})`;
          const exists = character.specialAbilities.some(a => {
            const an = String(typeof a === 'string' ? a : (a.name || '')).toLowerCase();
            return an === fullTitle.toLowerCase();
          });
          if (!exists) {
            character.specialAbilities.push({
              name: fullTitle,
              source: srcLabel,
              category: 'Special Ability',
              benefit: rawText,
              action: item.action,
              duration: 'Continuous',
              active: true,
              isTemplateTrait: true,
              templateId: t.id
            });
          }
        });
      });
    }


    const DND35_DEITY_DEFINITIONS = [
      // 1. Pantheon of Good & Light
      { name: 'Pelor', title: 'The Shining One (Sun & Healing)', category: 'Pantheon of Good & Light', icon: '☀️', alignment: 'Neutral Good', weapon: 'Heavy Mace', domains: ['Good', 'Healing', 'Strength', 'Sun'], tags: ['healer', 'paladin', 'cleric'] },
      { name: 'Heironeous', title: 'The Invincible (Chivalry & Valor)', category: 'Pantheon of Good & Light', icon: '⚡', alignment: 'Lawful Good', weapon: 'Longsword', domains: ['Glory', 'Good', 'Law', 'War'], tags: ['paladin', 'knight'] },
      { name: 'Kord', title: 'The Brawler (Strength, Athletics & Courage)', category: 'Pantheon of Good & Light', icon: '🥊', alignment: 'Chaotic Good', weapon: 'Greatsword', domains: ['Chaos', 'Good', 'Luck', 'Strength'], tags: ['barbarian', 'fighter'] },
      { name: 'Corellon Larethian', title: 'First of the Seldarine (Elves, Magic & Arts)', category: 'Pantheon of Good & Light', icon: '🏹', alignment: 'Chaotic Good', weapon: 'Longsword', domains: ['Chaos', 'Good', 'Protection', 'War'], tags: ['elf', 'seldarine'] },
      { name: 'Moradin', title: 'The Soul Forger (Dwarves & Smithing)', category: 'Pantheon of Good & Light', icon: '🔨', alignment: 'Lawful Good', weapon: 'Warhammer', domains: ['Earth', 'Good', 'Law', 'Protection'], tags: ['dwarf'] },
      { name: 'Ehlonna', title: 'Of the Forests (Woodlands & Nature)', category: 'Pantheon of Good & Light', icon: '🦄', alignment: 'Neutral Good', weapon: 'Longbow', domains: ['Animal', 'Good', 'Plant', 'Sun'], tags: ['ranger', 'druid'] },
      { name: 'Yondalla', title: 'The Blessed One (Halflings, Fertility & Protection)', category: 'Pantheon of Good & Light', icon: '🌾', alignment: 'Lawful Good', weapon: 'Short Sword', domains: ['Community', 'Good', 'Law', 'Protection'], tags: ['halfling'] },
      { name: 'Bahamut', title: 'The Platinum Dragon (Good Dragons & Justice)', category: 'Pantheon of Good & Light', icon: '🐲', alignment: 'Lawful Good', weapon: 'Heavy Pick', domains: ['Air', 'Cold', 'Dragon', 'Good', 'Luck', 'Protection'], tags: ['dragon', 'paladin'] },

      // 2. Nature, Lore & Balance
      { name: 'Boccob', title: 'The Uncaring (Magic & Arcane Knowledge)', category: 'Nature, Lore & Balance', icon: '📖', alignment: 'True Neutral', weapon: 'Quarterstaff', domains: ['Knowledge', 'Magic', 'Trickery'], tags: ['wizard', 'arcane'] },
      { name: 'Fharlanghn', title: 'Dweller on the Horizon (Roads, Travel & Distance)', category: 'Nature, Lore & Balance', icon: '🥾', alignment: 'True Neutral', weapon: 'Quarterstaff', domains: ['Celerity', 'Luck', 'Protection', 'Travel'], tags: ['bard'] },
      { name: 'Obad-Hai', title: 'The Shalm (Wild Nature & Seasons)', category: 'Nature, Lore & Balance', icon: '🍂', alignment: 'True Neutral', weapon: 'Quarterstaff', domains: ['Air', 'Animal', 'Earth', 'Fire', 'Plant', 'Water'], tags: ['druid', 'element'] },
      { name: 'St. Cuthbert', title: 'Of the Cudgel (Retribution, Discipline & Common Sense)', category: 'Nature, Lore & Balance', icon: '🪓', alignment: 'Lawful Neutral', weapon: 'Heavy Mace', domains: ['Destruction', 'Law', 'Protection', 'Strength'], tags: ['cleric'] },
      { name: 'Wee Jas', title: 'The Witch Goddess (Death, Magic & Law)', category: 'Nature, Lore & Balance', icon: '🕯️', alignment: 'Lawful Neutral', weapon: 'Dagger', domains: ['Death', 'Domination', 'Law', 'Magic'], tags: ['necromancy', 'witch'] },
      { name: 'Olidammara', title: 'The Laughing Rogue (Music, Revelry & Rogues)', category: 'Nature, Lore & Balance', icon: '🎭', alignment: 'Chaotic Neutral', weapon: 'Rapier', domains: ['Chaos', 'Luck', 'Trickery'], tags: ['rogue', 'bard'] },
      { name: 'Garl Glittergold', title: 'The Joker (Gnomes, Humor & Gemcutting)', category: 'Nature, Lore & Balance', icon: '💎', alignment: 'Chaotic Good', weapon: 'Battleaxe', domains: ['Chaos', 'Good', 'Protection', 'Trickery'], tags: ['gnome'] },

      // 3. Darkness, War & Destruction
      { name: 'Hextor', title: 'Champion of Evil (Tyranny, War & Discord)', category: 'Darkness, War & Destruction', icon: '⛓️', alignment: 'Lawful Evil', weapon: 'Heavy Flail', domains: ['Destruction', 'Domination', 'Evil', 'Law', 'War'], tags: [] },
      { name: 'Nerull', title: 'The Reaper (Darkness, Murder & the Underworld)', category: 'Darkness, War & Destruction', icon: '💀', alignment: 'Neutral Evil', weapon: 'Scythe', domains: ['Death', 'Evil', 'Trickery'], tags: ['reaper'] },
      { name: 'Vecna', title: 'The Maimed Lord (Destructive Secrets & Undeath)', category: 'Darkness, War & Destruction', icon: '👁️‍🗨️', alignment: 'Neutral Evil', weapon: 'Dagger', domains: ['Evil', 'Knowledge', 'Madness'], tags: ['lich', 'hand of vecna', 'eye of vecna'] },
      { name: 'Erythnul', title: 'The Many (Slaughter, Panic & Savagery)', category: 'Darkness, War & Destruction', icon: '🩸', alignment: 'Chaotic Evil', weapon: 'Morningstar', domains: ['Chaos', 'Evil', 'War'], tags: [] },
      { name: 'Gruumsh', title: 'One-Eye (Orcs, Conquest & Survival)', category: 'Darkness, War & Destruction', icon: '👁️', alignment: 'Chaotic Evil', weapon: 'Spear', domains: ['Chaos', 'Evil', 'Strength', 'War'], tags: ['orc'] },
      { name: 'Tiamat', title: 'The Chromatic Dragon (Evil Dragons & Greed)', category: 'Darkness, War & Destruction', icon: '🐉', alignment: 'Lawful Evil', weapon: 'Heavy Pick', domains: ['Destruction', 'Dragon', 'Evil', 'Law', 'Trickery'], tags: ['dragon'] },

      // 4. Non-Theistic & Philosophy
      { name: 'None / Philosophical Faith', title: 'Animism, Cosmic Forces, or Agnostic', category: 'Non-Theistic & Philosophy', icon: '🌀', alignment: 'Any', weapon: '-', domains: ['Universal'], tags: ['none'] }
    ];

    function getAllDeitiesForSpotlight() {
      const list = [...DND35_DEITY_DEFINITIONS];

      // 1. Character-scoped custom DB / customEntries / Master DB
      try {
        const customSources = [];
        if (typeof character !== 'undefined' && character?.customEntries && typeof character.customEntries === 'object' && !Array.isArray(character.customEntries)) {
          customSources.push(...Object.values(character.customEntries));
        }
        if (typeof character !== 'undefined' && Array.isArray(character.customDb)) customSources.push(...character.customDb);
        if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) customSources.push(...masterDb);
        if (typeof window !== 'undefined' && Array.isArray(window.customMasterDb)) customSources.push(...window.customMasterDb);

        customSources.forEach(cd => {
          const isDeityRec = cd && cd.name && (String(cd.type || '').toLowerCase() === 'deity' || String(cd.blueprint || '').toLowerCase() === 'deity');
          if (isDeityRec && !list.some(d => d.name.toLowerCase() === cd.name.toLowerCase())) {
            const domNames = Array.isArray(cd.domains)
              ? cd.domains.map(d => (typeof d === 'string' ? d : d?.name)).filter(Boolean)
              : (Array.isArray(cd.grants?.domains) ? cd.grants.domains.map(d => (typeof d === 'string' ? d : d?.name)).filter(Boolean) : []);
            const favWep = cd.favoredWeapon || cd.grants?.favoredWeapon || cd.weapon || '-';
            list.push({
              name: cd.name,
              title: cd.title || `${cd.name} (Custom / AI)`,
              category: cd.category || 'Custom / AI-Added Deities',
              icon: cd.icon || '🔮',
              rank: cd.rank || 'Lesser Deity',
              alignment: cd.alignment || cd.grants?.alignment || 'Any',
              weapon: favWep,
              favoredWeapon: favWep,
              domains: domNames,
              portfolio: cd.portfolio || cd.grants?.portfolio || '',
              description: cd.description || cd.desc || cd.text || '',
              tags: Array.isArray(cd.tags) ? cd.tags : ['custom', 'masterdb', 'deity', cd.name.toLowerCase()]
            });
          }
        });
      } catch (e) {
        console.warn('Master DB deities read error:', e);
      }

      // 2. Custom deities from localStorage
      try {
        const saved = localStorage.getItem('dnd35_custom_deities');
        if (saved) {
          const customDeities = JSON.parse(saved);
          const myRs = _activeCharRuleset();
          const reg = window.RulesetRegistry;
          if (Array.isArray(customDeities)) {
            customDeities.forEach(cd => {
              const cdRs = reg && typeof reg.resolveEntityRuleset === 'function' ? reg.resolveEntityRuleset(cd, { allowLegacyDefault: true }) : String(cd?.ruleset || 'dnd35').trim().toLowerCase();
              if (cdRs !== myRs) return;
              if (cd && cd.name && !list.some(d => d.name.toLowerCase() === cd.name.toLowerCase())) {
                list.push({
                  name: cd.name,
                  title: cd.title || `${cd.name} (Custom / AI)`,
                  category: cd.category || 'Custom / AI-Added Deities',
                  icon: cd.icon || '🔮',
                  rank: cd.rank || 'Lesser Deity',
                  alignment: cd.alignment || 'Any',
                  weapon: cd.favoredWeapon || cd.weapon || '-',
                  favoredWeapon: cd.favoredWeapon || cd.weapon || '-',
                  domains: Array.isArray(cd.domains) ? cd.domains : [],
                  portfolio: cd.portfolio || '',
                  description: cd.description || cd.desc || '',
                  tags: ['custom', 'ai', cd.name.toLowerCase()]
                });
              }
            });
          }
        }
      } catch (e) {
        console.warn('Custom deities read error:', e);
      }

      // 3. Catalog lookup
      const catalog = (window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function')
        ? window.SrdCompendium.getAllLoaded()
        : [];

      catalog.forEach(item => {
        if (item && item.type === 'Deity' && !list.some(d => d.name.toLowerCase() === item.name.toLowerCase())) {
          list.push({
            name: item.name,
            title: item.title || item.name,
            category: item.category || 'Custom / AI-Added Deities',
            icon: item.icon || '🔮',
            rank: item.rank || 'Lesser Deity',
            alignment: item.alignment || 'Any',
            weapon: item.favoredWeapon || item.weapon || '-',
            favoredWeapon: item.favoredWeapon || item.weapon || '-',
            domains: Array.isArray(item.domains) ? item.domains : [],
            portfolio: item.portfolio || '',
            description: item.description || item.desc || '',
            tags: Array.isArray(item.tags) ? item.tags : ['deity', item.name.toLowerCase()]
          });
        }
      });

      return list;
    }

    // D&D 3.5e RAW Alignment & Deity Compatibility Engine (PHB p. 30 & 32)
    function parseAlignmentAxes(alignStr) {
      if (!alignStr) return null;
      const raw = String(alignStr).trim();
      if (!raw || raw === '-' || raw.toLowerCase() === 'any' || raw.toLowerCase() === 'none') {
        return { lc: 0, ge: 0, isAny: true, label: 'Any' };
      }
      const low = raw.toLowerCase();
      // Short codes
      const codeMap = {
        'lg': { lc: -1, ge: 1, label: 'Lawful Good' },
        'ng': { lc: 0, ge: 1, label: 'Neutral Good' },
        'cg': { lc: 1, ge: 1, label: 'Chaotic Good' },
        'ln': { lc: -1, ge: 0, label: 'Lawful Neutral' },
        'n':  { lc: 0, ge: 0, label: 'True Neutral' },
        'tn': { lc: 0, ge: 0, label: 'True Neutral' },
        'cn': { lc: 1, ge: 0, label: 'Chaotic Neutral' },
        'le': { lc: -1, ge: -1, label: 'Lawful Evil' },
        'ne': { lc: 0, ge: -1, label: 'Neutral Evil' },
        'ce': { lc: 1, ge: -1, label: 'Chaotic Evil' }
      };
      if (codeMap[low]) return { ...codeMap[low], isAny: false };

      let lc = 0;
      if (low.includes('lawful')) lc = -1;
      else if (low.includes('chaotic')) lc = 1;

      let ge = 0;
      if (low.includes('good')) ge = 1;
      else if (low.includes('evil')) ge = -1;

      const labelMatrix = {
        '-1,1': 'Lawful Good', '0,1': 'Neutral Good', '1,1': 'Chaotic Good',
        '-1,0': 'Lawful Neutral', '0,0': 'True Neutral', '1,0': 'Chaotic Neutral',
        '-1,-1': 'Lawful Evil', '0,-1': 'Neutral Evil', '1,-1': 'Chaotic Evil'
      };
      return {
        lc,
        ge,
        isAny: false,
        label: labelMatrix[`${lc},${ge}`] || raw
      };
    }

    function getCharacterDeityMeta(char = character, overrideDeityName = null) {
      const rawName = (overrideDeityName !== null ? overrideDeityName : (char?.deity || '')).trim();
      if (!rawName || rawName === '-' || rawName.toLowerCase().includes('none') || rawName.toLowerCase().includes('philosophical')) {
        return {
          found: false,
          isPhilosophical: true,
          name: rawName || 'None / Philosophical Faith',
          alignment: 'Any',
          weapon: '-',
          domains: [],
          icon: '🌀',
          title: 'Animism, Cosmic Forces, or Philosophical Faith'
        };
      }
      const all = getAllDeitiesForSpotlight();
      const match = all.find(d => d.name.toLowerCase() === rawName.toLowerCase());
      if (match) {
        const isPhil = match.name.toLowerCase().includes('none') || match.alignment === 'Any';
        return {
          found: true,
          isPhilosophical: isPhil,
          name: match.name,
          alignment: match.alignment || 'Any',
          weapon: match.weapon || '-',
          domains: Array.isArray(match.domains) ? match.domains : [],
          icon: match.icon || '☀️',
          title: match.title || match.name
        };
      }
      return {
        found: false,
        isPhilosophical: false,
        name: rawName,
        alignment: 'Any',
        weapon: '-',
        domains: [],
        icon: '✨',
        title: rawName
      };
    }

    function checkClericDeityAlignmentCompatibility(charAlignStr, deityObj) {
      if (!deityObj || deityObj.isPhilosophical || !deityObj.alignment || deityObj.alignment === 'Any') {
        return { compatible: true, stepDistance: 0, reason: 'Philosophical Faith / Any Alignment allowed' };
      }
      const c = parseAlignmentAxes(charAlignStr);
      const d = parseAlignmentAxes(deityObj.alignment);
      if (!c || c.isAny || !d || d.isAny) {
        return { compatible: true, stepDistance: 0, reason: 'Alignment unrestricted' };
      }
      const stepDistance = Math.abs(c.lc - d.lc) + Math.abs(c.ge - d.ge);

      // PHB p. 32 Special Rule: St. Cuthbert (LN) only accepts LN or LG clerics
      if (String(deityObj.name || '').toLowerCase().includes('cuthbert')) {
        const ok = (c.lc === -1 && c.ge === 0) || (c.lc === -1 && c.ge === 1);
        return {
          compatible: ok,
          stepDistance,
          reason: ok
            ? `Compatible with St. Cuthbert (Lawful Neutral or Lawful Good)`
            : `PHB p. 32: A Cleric of St. Cuthbert (LN) may only be Lawful Neutral or Lawful Good (current: ${c.label}).`
        };
      }

      // PHB p. 32 Special Rule: A cleric may not be True Neutral unless his deity is True Neutral
      if (c.lc === 0 && c.ge === 0 && !(d.lc === 0 && d.ge === 0)) {
        return {
          compatible: false,
          stepDistance,
          reason: `PHB p. 32: A Cleric cannot be True Neutral unless their deity (${deityObj.name}: ${d.label}) is also True Neutral.`
        };
      }

      if (stepDistance <= 1) {
        return {
          compatible: true,
          stepDistance,
          reason: stepDistance === 0
            ? `Exact alignment match with ${deityObj.name} (${d.label})`
            : `Within 1 step of ${deityObj.name} (${d.label})`
        };
      }
      return {
        compatible: false,
        stepDistance,
        reason: `PHB p. 32 One-Step Rule: Cleric alignment (${c.label}) is ${stepDistance} steps from ${deityObj.name} (${d.label}). Max 1 step allowed.`
      };
    }

    window.parseAlignmentAxes = parseAlignmentAxes;
    window.getCharacterDeityMeta = getCharacterDeityMeta;
    window.checkClericDeityAlignmentCompatibility = checkClericDeityAlignmentCompatibility;


    function selectDeityItem(deityName) {
      if (!character) return;
      character.deity = deityName || '';
      if (typeof syncDivineIdentity === 'function') syncDivineIdentity();
      saveStateToStorage(true);
      renderAll();
    }


    function getAllDomainsWithCustom() {
      let domains = [];
      if (window.SrdCompendium && typeof window.SrdCompendium.getAllDomains === 'function') {
        const comp = window.SrdCompendium.getAllDomains();
        if (Array.isArray(comp) && comp.length) {
          domains.push(...comp);
        }
      }
      if (typeof character !== 'undefined' && Array.isArray(character.customDb)) {
        domains.push(...character.customDb.filter(e => e && (e.type === 'Domain' || e.category === 'Cleric Domain')));
      }
      if (typeof character !== 'undefined' && character && character.customEntries && typeof character.customEntries === 'object') {
        domains.push(...Object.values(character.customEntries).filter(e => e && (e.blueprint === 'domain' || e.type === 'Domain' || e.category === 'Cleric Domain')));
      }
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        domains.push(...masterDb.filter(e => e && (e.type === 'Domain' || e.category === 'Cleric Domain')));
      }
      try {
        const stored = localStorage.getItem('dnd35_custom_domains');
        if (stored) {
          const parsed = JSON.parse(stored);
          const myRs = _activeCharRuleset();
          const reg = window.RulesetRegistry;
          if (Array.isArray(parsed)) {
            domains.push(...parsed.filter(d => {
              const dRs = reg && typeof reg.resolveEntityRuleset === 'function' ? reg.resolveEntityRuleset(d, { allowLegacyDefault: true }) : String(d?.ruleset || 'dnd35').trim().toLowerCase();
              return dRs === myRs;
            }));
          }
        }
      } catch (e) { reportError('char_hud:getAllDomainsWithCustom', e); }

      if (!domains.length) {
        domains = [
          'Air', 'Animal', 'Chaos', 'Celerity', 'Cold', 'Community', 'Creation', 'Death',
          'Destruction', 'Domination', 'Dragon', 'Earth', 'Evil', 'Fate', 'Fire', 'Force',
          'Glory', 'Good', 'Healing', 'Inquisition', 'Knowledge', 'Law', 'Liberation', 'Luck',
          'Madness', 'Magic', 'Mind', 'Nobility', 'Pact', 'Plant', 'Protection', 'Purification',
          'Repose', 'Strength', 'Sun', 'Time', 'Travel', 'Trickery', 'Tyranny', 'War', 'Water', 'Wrath'
        ].map(n => ({ name: n }));
      }

      // Deduplicate by name (later custom/Master DB entries override earlier static entries)
      const map = new Map();
      domains.forEach(d => {
        const name = typeof d === 'string' ? d : (d.name || d.id || '');
        if (name) {
          map.set(name.toLowerCase(), typeof d === 'string' ? { name: d } : d);
        }
      });
      return Array.from(map.values()).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    }


    function getActiveLevelAbilityIncreaseCount(statKey) {
      if (!character || !statKey) return 0;
      const target = String(statKey).toLowerCase().trim();
      const prog = Array.isArray(character.levelProgression) ? character.levelProgression : [];
      let count = 0;
      prog.forEach(r => {
        if (!r || r.active === false) return;
        let inc = typeof getLevelStatIncrease === 'function' ? getLevelStatIncrease(r) : null;
        if (inc) {
          const mInc = String(inc).toLowerCase().trim().match(/^(str|dex|con|int|wis|cha)/);
          inc = mInc ? mInc[1] : null;
        }
        if (!inc && r.statIncreased) {
          const s = String(r.statIncreased).toLowerCase().trim();
          const m = s.match(/^(str|dex|con|int|wis|cha)/);
          if (m) inc = m[1];
        }
        if (!inc && Array.isArray(r.feats)) {
          for (const f of r.feats) {
            const fs = String(f || '').toLowerCase();
            if (fs.includes('+1 stat') || fs.includes('stat:')) {
              const m = fs.match(/\b(str|dex|con|int|wis|cha)/);
              if (m) { inc = m[1]; break; }
            }
          }
        }
        if (inc && inc.toLowerCase() === target) count += 1;
      });
      return count;
    }

    function getCharacterRolledBaseAbility(statKey) {
      return Math.max(1, getCharacterBaseAbility(statKey) - getActiveLevelAbilityIncreaseCount(statKey));
    }

    function getCharacterBaseAbility(statKey) {
      if (!character) return 10;
      
      // If character already has an established baseAbilities for this stat and it's not the accidental all-10s wipe
      if (character.baseAbilities && typeof character.baseAbilities[statKey] === 'number') {
        const isAll10s = Object.values(character.baseAbilities).every(v => v === 10);
        const hasDistinctAbilities = character.abilities && Object.values(character.abilities).some(v => v !== 10);
        
        // If not accidentally wiped, return the character's base ability
        if (!isAll10s || !hasDistinctAbilities) {
          return character.baseAbilities[statKey];
        }
      }

      // Fallback: derive base from character.abilities minus net equipment bonuses
      let netBonus = 0;
      if (typeof RuleEngine !== 'undefined' && RuleEngine.resolveBonusStacking && character.abilitySources?.[statKey]) {
        netBonus = RuleEngine.resolveBonusStacking(character.abilitySources[statKey]);
      } else {
        if (statKey === 'str' && character.bodySlots?.belt?.active && (character.bodySlots.belt.name || '').includes('+2')) netBonus = 2;
        if (statKey === 'dex' && character.bodySlots?.gloves?.active && (character.bodySlots.gloves.name || '').includes('+2')) netBonus = 2;
      }

      const total = Number(character.abilities?.[statKey]) || 10;
      return Math.max(1, total - netBonus);
    }


    const STAT_KEYS = [
      { key: 'str', label: 'STR', name: 'Strength' },
      { key: 'dex', label: 'DEX', name: 'Dexterity' },
      { key: 'con', label: 'CON', name: 'Constitution' },
      { key: 'int', label: 'INT', name: 'Intelligence' },
      { key: 'wis', label: 'WIS', name: 'Wisdom' },
      { key: 'cha', label: 'CHA', name: 'Charisma' }
    ];

    // --- 2. POINT BUY (D&D 3.5e DMG p. 169) ---
    const POINT_BUY_COST_TABLE = {
      8: 0,
      9: 1,
      10: 2,
      11: 3,
      12: 4,
      13: 5,
      14: 6,
      15: 8,
      16: 10,
      17: 13,
      18: 16
    };

    function getPointBuyCost(score) {
      if (score <= 8) return 0;
      if (score >= 18) return 16;
      return POINT_BUY_COST_TABLE[score] ?? 0;
    }


    function syncDivineIdentity() {
      if (!character) return;
      if (typeof syncClericDomainsToCharacterSpecialAbilities === 'function') {
        syncClericDomainsToCharacterSpecialAbilities();
      }
      if (typeof resolveClericEnergyPolicy === 'function' && character.spellcasting) {
        const policy = resolveClericEnergyPolicy(character);
        if (policy.forcedMode) {
          character.spellcasting.clericSpontaneousMode = policy.forcedMode;
        }
      }
    }

    function _defaultBodySlotsForRuleset(rsId) {
      if (String(rsId || '').toLowerCase() === 'pf1') {
        return { head: null, headband: null, eyes: null, neck: null, shoulders: null, body: null, chest: null, armor: null, bracers: null, gloves: null, ring1: null, ring2: null, belt: null, boots: null, mainHand: null, offHand: null };
      }
      return { head: null, eyes: null, neck: null, shoulders: null, armor: null, torso: null, belt: null, bracers: null, gloves: null, ring1: null, ring2: null, boots: null, mainHand: null, offHand: null };
    }

    function applyRaceToCharacter(newRace) {
      if (!character || !newRace) return false;
      const trimmed = String(newRace).trim();
      if (!trimmed || trimmed.toLowerCase().includes('other')) return false;
      const oldRace = character.race;
      character.race = trimmed;

      const raceObj = typeof resolveRaceEntry === 'function' ? resolveRaceEntry(trimmed, true) : null;
      if (raceObj) {
        const hasFloatingChoice = Array.isArray(raceObj.choices) && raceObj.choices.some(c => c && c.key === 'ability');
        if (!hasFloatingChoice && character.racialAbilityChoice) {
          character.racialAbilityChoice = '';
        }
        if (!character.size || (oldRace && oldRace.toLowerCase() !== trimmed.toLowerCase())) {
          if (raceObj.size) character.size = raceObj.size;
        }
        if (!character.baseSpeed || (oldRace && oldRace.toLowerCase() !== trimmed.toLowerCase())) {
          if (raceObj.baseSpeed) character.baseSpeed = raceObj.baseSpeed;
        }
        if (!Array.isArray(character.specialAbilities)) character.specialAbilities = [];
        if (oldRace && oldRace.toLowerCase() !== trimmed.toLowerCase()) {
          character.specialAbilities = character.specialAbilities.filter(a => {
            const src = typeof a === 'object' && a.source ? a.source.toLowerCase() : '';
            return !src.includes('race') || src.includes(trimmed.toLowerCase());
          });
        }
        if (Array.isArray(raceObj.traits)) {
          raceObj.traits.forEach(t => {
            const traitFullName = `${t.name} (${raceObj.name})`;
            const alreadyExists = character.specialAbilities.some(a => {
              const aName = (typeof a === 'string' ? a : (a.name || '')).toLowerCase();
              return aName === traitFullName.toLowerCase() || aName === t.name.toLowerCase();
            });
            if (!alreadyExists) {
              character.specialAbilities.push({
                name: traitFullName,
                source: `${raceObj.name} Race`,
                benefit: t.desc || '',
                action: 'Passive',
                duration: 'Continuous',
                active: true
              });
            }
          });
        }
      }
      return true;
    }


    // ==========================================
    // HP ADJUSTMENT & DICE EVALUATION HELPER
    // 1d6+5, 2d4, 1d8-1 gibi zar ifadelerini ve standart sayıları işler
    // ==========================================
    function evaluateHpAmount(expr) {
      if (expr === null || expr === undefined) return { total: 0, text: '0', isDice: false, rollDesc: '0' };
      const str = String(expr).trim();
      if (!str) return { total: 0, text: '0', isDice: false, rollDesc: '0' };

      // Zar ifadesi içeriyorsa (örn: 1d6+5, 2d4, 1d8-1)
      if (/[dD]/.test(str)) {
        if (typeof parseAndRollDiceFormula === 'function') {
          const rolled = parseAndRollDiceFormula(str);
          if (rolled && typeof rolled.grandTotal === 'number') {
            const groupStrs = (rolled.diceGroups || []).map(g => `${g.notation}: [${g.rolls.join('+')}]`);
            const modStrs = (rolled.modifiers || []).map(m => (m >= 0 ? `+${m}` : `${m}`));
            const breakdown = [...groupStrs, ...modStrs].join(' ');
            const rollDesc = `${str} (${breakdown} = ${rolled.grandTotal})`;
            return {
              total: Math.max(0, rolled.grandTotal),
              text: str,
              isDice: true,
              rollDesc: rollDesc,
              details: rolled
            };
          }
        }
      }

      // Standart sayısal veya basit aritmetik ifade
      const parsedNum = parseInt(str);
      const total = isNaN(parsedNum) ? 0 : Math.max(0, parsedNum);
      return {
        total: total,
        text: String(total),
        isDice: false,
        rollDesc: String(total)
      };
    }

    function applyHpModalAdjustment(mode = 'damage', explicitAmount = null, source = '') {
      if (!character || !character.hp) return null;
      const input = typeof document !== 'undefined' ? document.getElementById('hp-adjust-input') : null;
      const rawExpr = explicitAmount !== null && explicitAmount !== undefined ? explicitAmount : (input?.value || '0');
      const evaluated = evaluateHpAmount(rawExpr);
      if (mode !== 'clearTemp' && evaluated.total <= 0) return evaluated;

      const prevTemp = Math.max(0, Number(character.hp.temp) || 0);
      if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
        window.CharStore._syncExternalCharacterRef(character);
      }
      window.CharStore.dispatch({
        type: 'hud/adjustHp',
        payload: {
          mode: mode,
          amount: evaluated.total,
          additive: false,
          source: source || (mode === 'damage' ? 'Damage' : (mode === 'heal' ? 'Healing' : 'HP Adjustment'))
        },
        meta: { label: `${mode === 'damage' ? 'Take Damage' : (mode === 'heal' ? 'Heal HP' : 'Adjust HP')} (${evaluated.total})` }
      });
      const nextTemp = Math.max(0, Number(character.hp.temp) || 0);
      evaluated.absorbedTemp = mode === 'damage' ? Math.max(0, prevTemp - nextTemp) : 0;

      // Surgical <1ms HUD patch: HP changes never alter weapons, skills, spells, or inventory — do NOT re-dirty all tabs!
      if (!(window.Sheet && window.Sheet.regions && window.Sheet.regions.owns('hud'))) {
        try { renderHUD({ skipRecompute: true }); } catch (e) { console.error('renderHUD error:', e); }
      }
      if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
        window.Sheet.bus.emit(['hp'], { source: 'hpAdjust' });
      }
      return evaluated;
    }

    function applyDamage() {
      if (!character || !character.hp) return;
      const evaluated = applyHpModalAdjustment('damage', null, 'Damage');
      if (!evaluated || evaluated.total <= 0) return;
      const tempAbsorbedNote = evaluated.absorbedTemp > 0 ? ` (${evaluated.absorbedTemp} absorbed by Temp HP)` : '';
      const prefix = evaluated.isDice ? `${evaluated.rollDesc} • ` : '';
      showDiceTopToast({
        icon: '💥',
        title: evaluated.isDice ? 'Damage Roll' : 'Damage Taken',
        breakdown: `${prefix}Remaining HP: ${character.hp.current}/${character.hp.max}${character.hp.temp > 0 ? ` (+${character.hp.temp} Temp)` : ''}${tempAbsorbedNote}`,
        total: `-${evaluated.total} HP`
      });
    }

    function applyHeal() {
      if (!character || !character.hp) return;
      const evaluated = applyHpModalAdjustment('heal', null, 'Healing');
      if (!evaluated || evaluated.total <= 0) return;
      const prefix = evaluated.isDice ? `${evaluated.rollDesc} • ` : '';
      showDiceTopToast({
        icon: '💖',
        title: evaluated.isDice ? 'Healing Roll' : 'HP Restored',
        breakdown: `${prefix}Current HP: ${character.hp.current}/${character.hp.max}${character.hp.temp > 0 ? ` (+${character.hp.temp} Temp)` : ''}`,
        total: `+${evaluated.total} HP`
      });
    }

    function clearTempHp() {
      if (!character || !character.hp) return;
      const curTemp = Number(character.hp.temp) || 0;
      if (curTemp <= 0) return;
      applyHpModalAdjustment('clearTemp', 0, 'Clear Temp HP');
      showDiceTopToast({
        icon: '🛡️',
        title: 'Temp HP Cleared',
        breakdown: `Temporary HP (+${curTemp}) removed • Current HP: ${character.hp.current}/${character.hp.max}`,
        total: '0 Temp'
      });
    }

    function applySpellHealToSelf(amount, sourceName = 'Spell Healing') {
      if (!character || !character.hp) return;
      const rawHeal = Math.max(0, Number(amount) || 0);
      if (rawHeal <= 0) return;
      // Race / item `healing.receivedMultiplier` (Warforged: half effect from healing spells and cures)
      const healMult = (typeof RuleEngine !== 'undefined' && RuleEngine.getHealingReceivedMultiplier)
        ? RuleEngine.getHealingReceivedMultiplier(character) : 1;
      const healVal = healMult === 1 ? rawHeal : Math.max(0, Math.floor(rawHeal * healMult));
      if (healVal <= 0) return;
      const prevHp = Number(character.hp.current) || 0;
      const maxHp = Number(character.hp.max) || 1;
      applyHpModalAdjustment('heal', healVal, sourceName);
      const actualGain = character.hp.current - prevHp;
      showDiceTopToast({
        icon: '💚',
        title: `${sourceName} Applied`,
        breakdown: `Hit Points: ${prevHp} ➔ ${character.hp.current} / ${maxHp} (+${actualGain} HP)`,
        total: `+${healVal} HP`
      });
    }

    function applySpellTempHpToSelf(amount, sourceName = 'Temp HP') {
      if (!character || !character.hp) return;
      const tempVal = Math.max(0, Number(amount) || 0);
      if (tempVal <= 0) return;
      let extraBuffNote = '';
      if (typeof window.applySpellBuffToCharacter === 'function' && typeof RuleEngine !== 'undefined' && RuleEngine.resolveSpellBuffSpec) {
        const bSpec = RuleEngine.resolveSpellBuffSpec({ name: sourceName }, character);
        if (bSpec && bSpec.isBuffSpell && Array.isArray(bSpec.effects) && bSpec.effects.length > 0) {
          window.applySpellBuffToCharacter({ name: sourceName }, bSpec.casterLevel, { skipTempHp: true, silentToast: true });
          extraBuffNote = ` • Buff Active (${bSpec.summaryText})`;
        }
      }
      applyHpModalAdjustment('temp', tempVal, sourceName);
      showDiceTopToast({
        icon: '🛡️',
        title: `${sourceName} (Temp HP)`,
        breakdown: `Temporary HP: +${character.hp.temp} Temp HP${extraBuffNote} • Base HP: ${character.hp.current}/${character.hp.max}`,
        total: `+${tempVal} Temp`
      });
    }

    function applySpellSelfDamage(amount, sourceName = 'Blood Sacrifice', showToast = true, toastOptions = { stack: true }) {
      if (!character || !character.hp) return;
      const dmgVal = Math.max(0, Number(amount) || 0);
      if (dmgVal <= 0) return;
      applyHpModalAdjustment('damage', dmgVal, sourceName);
      if (showToast) {
        showDiceTopToast({
        icon: '🩸',
        title: `${sourceName} (-${amount} HP)`,
        breakdown: `Self-Damage Applied • Remaining HP: ${character.hp.current}/${character.hp.max}`,
        total: `-${amount} HP`
        }, { stack: true, ...(toastOptions || {}) });
      }
    }

    // ==========================================
    // PERIODIC HP EFFECTS (DoT / HoT - Tur Başı Can Etkileri)
    // DB'ye kaydedilmeden karakter oturum state'inde çalışır
    // 1d6+5 gibi zar formüllerini destekler
    // ==========================================
    const PERIODIC_HP_PRESETS = {
      damage: [
        { name: 'Poison', amount: '1d4', rounds: 3, infinite: false, icon: '🧪' },
        { name: 'Fire / Burn', amount: '1d6', rounds: 2, infinite: false, icon: '🔥' },
        { name: 'Bleed', amount: '1', rounds: 5, infinite: false, icon: '🩸' },
        { name: 'Acid', amount: '1d6+2', rounds: 3, infinite: false, icon: '⚡' },
        { name: 'Hex / Necrotic Damage', amount: '1d6+5', rounds: 3, infinite: false, icon: '💀' }
      ],
      heal: [
        { name: 'Fast Healing 1', amount: '1', rounds: null, infinite: true, icon: '💖' },
        { name: 'Fast Healing 2', amount: '2', rounds: null, infinite: true, icon: '💖' },
        { name: 'Regeneration 1', amount: '1', rounds: null, infinite: true, icon: '✨' },
        { name: 'Lesser Vigor', amount: '1', rounds: 11, infinite: false, icon: '🌿' },
        { name: 'Healing Spirit', amount: '1d8+1', rounds: 5, infinite: false, icon: '🌿' }
      ]
    };

    function openPeriodicHpModal(defaultMode = null) {
      if (window.CalmModals && typeof window.CalmModals.openPeriodicHpModal === 'function') {
        window.CalmModals.openPeriodicHpModal(defaultMode);
      }
    }

    function getActivePeriodicHpViewList() {
      const curRound = Number(character?.tactical?.round || character?.encounterRound) || 1;
      const fromTimers = (Array.isArray(character?.combatTimers) ? character.combatTimers : [])
        .filter(t => t && t.hpEffect && (t.hpEffect === 'damage' || t.hpEffect === 'heal'))
        .map(t => ({
          id: t.id,
          name: t.name,
          type: t.hpEffect,
          amount: t.formula || '1',
          roundsLeft: (t.endRound !== null && t.endRound !== undefined) ? Math.max(0, Number(t.endRound) - curRound) : null
        }));
      const legacy = Array.isArray(character?.periodicHpEffects) ? character.periodicHpEffects : [];
      const seen = new Set(fromTimers.map(x => x.id));
      legacy.forEach(e => { if (e && !seen.has(e.id)) fromTimers.push(e); });
      return fromTimers;
    }

    function removePeriodicHpEffect(effId) {
      if (!character) return;
      if (typeof CharStore !== 'undefined' && CharStore.dispatch && Array.isArray(character.combatTimers) && character.combatTimers.some(t => t && t.id === effId)) {
        CharStore.dispatch({ type: 'combat/removeTimer', payload: { id: effId }, meta: { label: 'Remove Periodic HP' } });
      }
      if (Array.isArray(character.periodicHpEffects)) {
        character.periodicHpEffects = character.periodicHpEffects.filter(e => e.id !== effId);
      }
      saveStateToStorage(true);
      renderAll();
    }

    async function clearAllPeriodicHpEffects() {
      const active = getActivePeriodicHpViewList();
      if (!character || active.length === 0) return;
      if ((await DnDUI.confirm('Are you sure you want to clear all active periodic HP effects (DoT / HoT)?', { tone: 'danger' }))) {
        if (typeof CharStore !== 'undefined' && CharStore.dispatch) {
          CharStore.dispatch({ type: 'combat/clearPeriodicHpTimers', meta: { label: 'Clear All Periodic HP Effects' } });
        } else {
          character.periodicHpEffects = [];
        }
        saveStateToStorage(true);
        renderAll();
      }
    }


    // ====================================================
    // COMBAT OFFENSE MODE: MELEE vs RANGED (PHYSICAL)
    // ====================================================
    window._combatOffenseMode = 'melee';

    function switchCombatOffenseMode(mode) {
      window._combatOffenseMode = mode;
      const meleePanel = document.getElementById('combat-mode-melee-panel');
      const btnMelee = document.getElementById('btn-mode-melee');
      const btnRanged = document.getElementById('btn-mode-ranged');
      const cardTitle = document.getElementById('combat-card-title');
      const profileBtn = document.getElementById('combat-profile-save-btn');

      const inactiveClass = 'h-8 px-2 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 cursor-pointer';

      if (btnMelee) btnMelee.className = inactiveClass;
      if (btnRanged) btnRanged.className = inactiveClass;

      if (mode === 'ranged') {
        if (meleePanel) meleePanel.classList.remove('hidden');
        const meleeModsBlock = document.getElementById('combat-modifiers-melee-block');
        const rangedModsBlock = document.getElementById('combat-modifiers-ranged-block');
        if (meleeModsBlock) meleeModsBlock.classList.add('hidden');
        if (rangedModsBlock) rangedModsBlock.classList.remove('hidden');

        if (btnRanged) {
          btnRanged.className = 'h-8 px-2 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow cursor-pointer';
        }
        if (cardTitle) {
          cardTitle.innerHTML = '<span>🏹</span> <span class="truncate">ATTACK ROTATION</span>';
          cardTitle.className = 'text-xs font-black uppercase text-amber-400 tracking-wider flex items-center gap-1.5 truncate min-w-0';
        }
        const wsTitle = document.getElementById('weapon-sets-header-title');
        const wsIcon = document.getElementById('weapon-sets-header-icon');
        if (wsTitle) wsTitle.textContent = 'RANGED WEAPON SETS';
        if (wsIcon) wsIcon.textContent = '🏹';

        // Contextual Weapon Sets Persistence
        if (character && character.tactical) {
          if (character.tactical.weaponSets && (!character.tactical.mode || character.tactical.mode === 'melee')) {
            character.tactical.meleeWeaponSets = JSON.parse(JSON.stringify(character.tactical.weaponSets));
          }
          character.tactical.mode = 'ranged';
          if (character.tactical.rangedWeaponSets) {
            character.tactical.weaponSets = JSON.parse(JSON.stringify(character.tactical.rangedWeaponSets));
          } else {
            character.tactical.weaponSets = null;
          }
        }

        if (profileBtn) profileBtn.classList.remove('hidden');
        if (!(window.Sheet && window.Sheet.regions && window.Sheet.regions.owns('combat'))) {
          ensureWeaponSetsData();
          applyWeaponSetsConfiguration({ skipEnsure: true, patchOptions: { defense: false, offense: false, ranged: true } });
          if (typeof populateRangedWeaponAndAmmoUI === 'function') populateRangedWeaponAndAmmoUI();
          if (typeof renderCombatPins === 'function') renderCombatPins('offense_ranged');
          if (typeof recalculateOffense === 'function') recalculateOffense();
        }
      } else {
        // default: melee (Yakın)
        if (meleePanel) meleePanel.classList.remove('hidden');
        const meleeModsBlock = document.getElementById('combat-modifiers-melee-block');
        const rangedModsBlock = document.getElementById('combat-modifiers-ranged-block');
        if (meleeModsBlock) meleeModsBlock.classList.remove('hidden');
        if (rangedModsBlock) rangedModsBlock.classList.add('hidden');

        if (btnMelee) {
          btnMelee.className = 'h-8 px-2 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition bg-gradient-to-r from-red-600 to-rose-600 text-white shadow cursor-pointer';
        }
        if (cardTitle) {
          cardTitle.innerHTML = '<span>⚔️</span> <span class="truncate">ATTACK ROTATION</span>';
          cardTitle.className = 'text-xs font-black uppercase text-rose-400 tracking-wider flex items-center gap-1.5 truncate min-w-0';
        }
        const wsTitle = document.getElementById('weapon-sets-header-title');
        const wsIcon = document.getElementById('weapon-sets-header-icon');
        if (wsTitle) wsTitle.textContent = 'QUICK WEAPON SETS (MELEE)';
        if (wsIcon) wsIcon.textContent = '⚔️';

        // Contextual Weapon Sets Persistence
        if (character && character.tactical) {
          if (character.tactical.weaponSets && character.tactical.mode === 'ranged') {
            character.tactical.rangedWeaponSets = JSON.parse(JSON.stringify(character.tactical.weaponSets));
          }
          character.tactical.mode = 'melee';
          if (character.tactical.meleeWeaponSets) {
            character.tactical.weaponSets = JSON.parse(JSON.stringify(character.tactical.meleeWeaponSets));
          } else {
            character.tactical.weaponSets = null;
          }
        }

        if (profileBtn) profileBtn.classList.remove('hidden');
        ensureWeaponSetsData();
        applyWeaponSetsConfiguration({ skipEnsure: true, patchOptions: { defense: false, offense: true, ranged: false } });
      }
      if (window.Sheet && window.Sheet.bus) window.Sheet.bus.emit(['combat']);
    }

    // ====================================================
    // 📐 COCKPIT PANELS COLLAPSE & MODULAR SYSTEM
    // ====================================================
    function toggleCockpitPanel(panelKey) {
      if (!character) return;
      if (!character.cockpitCollapsed) character.cockpitCollapsed = {};
      character.cockpitCollapsed[panelKey] = !character.cockpitCollapsed[panelKey];
      if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
        window.Sheet.bus.emit(['combat']);
      }
      saveStateToStorage(false);
    }

    // ====================================================
    // DELEGATED HUD ACTIONS (`hud:*`) — Strict `(el, data, event)`
    // ====================================================
    if (window.Actions && typeof window.Actions.register === 'function') {
      window.Actions.register('hud:open-profile-edit', (el, data, event) => {
        openProfileEditModal((data && (data.profileTab || data.section)) || undefined);
      });
      window.Actions.register('hud:open-level-up-modal', (el, data, event) => {
        if (typeof window.openLevelUpModal === 'function') window.openLevelUpModal();
      });
      window.Actions.register('hud:open-quest-notebook', (el, data, event) => {
        if (window.HubNotes && typeof window.HubNotes.openCharacterNotebookModal === 'function') {
          window.HubNotes.openCharacterNotebookModal('editor');
        } else if (window.HubNotes && typeof window.HubNotes.openFullNotesModal === 'function') {
          window.HubNotes.openFullNotesModal(null, 'editor');
        }
      });
      window.Actions.register('hud:open-settings-modal', (el, data, event) => {
        if (typeof openSettingsModal === 'function') openSettingsModal();
      });
      window.Actions.register('hud:sync-pill-click', (el, data, event) => {
        if (window.SupabaseAuth && typeof window.SupabaseAuth.handlePillClick === 'function') {
          window.SupabaseAuth.handlePillClick();
        }
      });
      window.Actions.register('hud:open-periodic-hp', (el, data, event) => {
        if (typeof openPeriodicHpModal === 'function') openPeriodicHpModal();
      });
      window.Actions.register('hud:roll-initiative', (el, data, event) => {
        if (typeof window.rollInitiative3D === 'function') window.rollInitiative3D();
      });
      window.Actions.register('hud:short-rest', (el, data, event) => {
        if (typeof performRest === 'function') performRest();
      });
      window.Actions.register('hud:long-rest', (el, data, event) => {
        if (typeof performLongRest === 'function') performLongRest();
      });
      window.Actions.register('hud:end-day', (el, data, event) => {
        if (typeof performLongRest === 'function') performLongRest({ expire24h: true });
      });
    }

    if (typeof window !== 'undefined' && window.CalmModals && typeof window.CalmModals.registerBridge === 'function') {
      window.CalmModals.registerBridge('hud', {
        getBaseAbility: (statKey) => getCharacterBaseAbility(statKey),
        getRolledBaseAbility: (statKey) => getCharacterRolledBaseAbility(statKey),
        getLevelAbilityIncrease: (statKey) => getActiveLevelAbilityIncreaseCount(statKey),
        getPointBuyCost: (score) => (typeof getPointBuyCost === 'function' ? getPointBuyCost(Number(score) || 10) : 0),
        updateIdentityField: (field, value) => {
          if (!character || !field) return;
          if (field === 'age' || field === 'baseSpeed') {
            const n = parseInt(value, 10);
            if (!isNaN(n)) character[field] = n;
          } else {
            character[field] = value;
          }
          if (field === 'alignment' || field === 'deity') {
            syncDivineIdentity();
          }
          saveStateToStorage(true);
          renderAll();
        },
        setRolledBaseAbility: (statKey, targetRolledVal) => {
          if (!character || !statKey) return;
          const k = String(statKey).toLowerCase();
          const rawStr = String(targetRolledVal ?? '').trim();
          const parsed = Number(rawStr);
          if (!rawStr || !Number.isFinite(parsed)) {
            renderAll({ skipRecompute: true });
            return;
          }
          const lvInc = getActiveLevelAbilityIncreaseCount(k);
          const rolled = Math.max(1, Math.min(45, Math.round(parsed)));
          const nextStored = Math.max(1, Math.min(45, rolled + lvInc));
          const curStored = getCharacterBaseAbility(k);
          if (nextStored === curStored) {
            renderAll({ skipRecompute: true });
            return;
          }
          const nextBase = {};
          ['str', 'dex', 'con', 'int', 'wis', 'cha'].forEach(sk => {
            nextBase[sk] = (sk === k) ? nextStored : getCharacterBaseAbility(sk);
          });
          let usedStore = false;
          if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
            window.CharStore.dispatch({
              type: 'progression/setAbilityScores',
              payload: { baseAbilities: nextBase },
              meta: { label: `Set Base ${k.toUpperCase()} (${rolled})` }
            });
            usedStore = true;
          } else {
            if (!character.baseAbilities) character.baseAbilities = {};
            character.baseAbilities[k] = nextStored;
          }
          if (!usedStore) saveStateToStorage(true);
          renderAll({ skipRecompute: usedStore });
        },
        adjustBaseAbility: (statKey, delta) => {
          if (!character || !statKey) return;
          const k = String(statKey).toLowerCase();
          const curRolled = getCharacterRolledBaseAbility(k);
          const lvInc = getActiveLevelAbilityIncreaseCount(k);
          const nextRolled = Math.max(1, Math.min(45 - lvInc, curRolled + (Number(delta) || 0)));
          const next = Math.max(1, Math.min(45, nextRolled + lvInc));
          if (next === getCharacterBaseAbility(k)) return;
          const nextBase = {};
          ['str', 'dex', 'con', 'int', 'wis', 'cha'].forEach(sk => {
            nextBase[sk] = (sk === k) ? next : getCharacterBaseAbility(sk);
          });
          let usedStore = false;
          if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
            window.CharStore.dispatch({
              type: 'progression/setAbilityScores',
              payload: { baseAbilities: nextBase },
              meta: { label: `Adjust Base ${k.toUpperCase()} (${nextRolled})` }
            });
            usedStore = true;
          } else {
            if (!character.baseAbilities) character.baseAbilities = {};
            character.baseAbilities[k] = next;
          }
          if (!usedStore) saveStateToStorage(true);
          renderAll({ skipRecompute: usedStore });
        },
        applySetting: (key, value) => {
          if (!character) return;
          if (!character.settings) character.settings = {};
          character.settings[key] = value;
          saveStateToStorage(true);
          renderAll();
        },
        openProfileEditModal: (section) => openProfileEditModal(section || 'identity'),
        getAllRaces: () => (typeof getAllRacesForSpotlight === 'function' ? getAllRacesForSpotlight() : []),
        resolveRace: (nameOrId) => (typeof resolveRaceEntry === 'function' ? resolveRaceEntry(nameOrId, true) : null),
        getAllTemplates: () => (typeof getAllTemplatesForSpotlight === 'function' ? getAllTemplatesForSpotlight() : []),
        resolveTemplate: (nameOrId) => (typeof resolveTemplateEntry === 'function' ? resolveTemplateEntry(nameOrId) : null),
        getAllDeities: () => (typeof getAllDeitiesForSpotlight === 'function' ? getAllDeitiesForSpotlight() : []),
        applyRace: (raceName) => {
          if (!applyRaceToCharacter(raceName)) return false;
          saveStateToStorage(true);
          renderAll();
          return true;
        },
        setRaceAbilityChoice: (ab) => {
          if (!character) return false;
          const clean = ['str', 'dex', 'con', 'int', 'wis', 'cha'].includes(String(ab || '').toLowerCase().trim())
            ? String(ab).toLowerCase().trim()
            : '';
          if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
            CharStore.dispatch({
              type: 'hud/setRaceAbilityChoice',
              payload: { ability: clean },
              meta: { label: 'Racial +2 Ability', cloudSync: true }
            });
          } else {
            character.racialAbilityChoice = clean;
          }
          saveStateToStorage(true);
          renderAll();
          return true;
        },
        toggleTemplate: (templateId) => {
          if (!character || !templateId) return false;
          if (!Array.isArray(character.templates)) character.templates = [];
          const tmpl = typeof resolveTemplateEntry === 'function' ? resolveTemplateEntry(templateId) : null;
          const matchKeys = new Set([String(templateId).toLowerCase().trim()]);
          if (tmpl?.id) matchKeys.add(String(tmpl.id).toLowerCase().trim());
          if (tmpl?.name) matchKeys.add(String(tmpl.name).toLowerCase().trim());
          let removed = false;
          const next = character.templates.filter(item => {
            if (!item) return false;
            const rawId = typeof item === 'object' ? (item.id || '') : item;
            const rawName = typeof item === 'object' ? (item.name || '') : '';
            const hit = (rawId && matchKeys.has(String(rawId).toLowerCase().trim())) ||
                        (rawName && matchKeys.has(String(rawName).toLowerCase().trim()));
            if (hit) {
              removed = true;
              return false;
            }
            return true;
          });
          if (!removed) {
            next.push(tmpl?.id || templateId);
          }
          character.templates = next;
          if (typeof syncCharacterTemplateAbilities === 'function') syncCharacterTemplateAbilities();
          saveStateToStorage(true);
          renderAll();
          return true;
        },
        setAllBaseAbilities: (nextBase, opts = {}) => {
          if (!character || !nextBase) return false;
          const preserveLv = Boolean(opts && opts.preserveLevelIncreases);
          const clean = {};
          ['str', 'dex', 'con', 'int', 'wis', 'cha'].forEach(sk => {
            const v = Number(nextBase[sk]);
            const lvInc = preserveLv ? getActiveLevelAbilityIncreaseCount(sk) : 0;
            clean[sk] = Number.isFinite(v) ? Math.max(1, Math.min(45, Math.round(v) + lvInc)) : getCharacterBaseAbility(sk);
          });
          let usedStore = false;
          if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
            window.CharStore.dispatch({
              type: 'progression/setAbilityScores',
              payload: { baseAbilities: clean },
              meta: { label: 'Apply Base Ability Scores' }
            });
            usedStore = true;
          } else {
            character.baseAbilities = clean;
          }
          if (!usedStore) saveStateToStorage(true);
          renderAll({ skipRecompute: usedStore });
          return true;
        },
        getPortraitState: () => ({
          portrait: character?.portrait || '',
          fit: character?.portraitFit || 'cover',
          position: character?.portraitPosition || '50% 20%',
          scale: Math.max(1, Math.min(3, Number(character?.portraitScale) || 1))
        }),
        uploadPortraitFile: async (file) => {
          if (!file) return;
          await handlePortraitFileUpload({ target: { files: [file] } });
        },
        setPortraitUrl: (url) => {
          if (!character) return false;
          const clean = String(url || '').trim();
          if (!clean) {
            delete character.portrait;
            delete character.portraitPosition;
            delete character.portraitFit;
            delete character.portraitScale;
          } else {
            const isSafeHttp = /^https?:\/\//i.test(clean);
            const isSafeDataImg = /^data:image\/(png|jpeg|jpg|gif|webp|avif|svg\+xml);base64,[a-z0-9+/=\s]+$/i.test(clean);
            const isSafeRelImg = /^(?!\/\/)[a-zA-Z0-9_./-]+\.(png|jpe?g|gif|webp|svg)(\?.*)?$/i.test(clean);
            if (!isSafeHttp && !isSafeDataImg && !isSafeRelImg) {
              if (typeof showToast === 'function') {
                showToast('Portrait URL must be http(s), data:image, or a local image path.', 'error', { wrap: true });
              }
              return false;
            }
            character.portrait = clean;
            initPortraitSettings();
          }
          renderCharacterProfile();
          saveStateToStorage(true);
          return true;
        },
        setPortraitFit: (fit) => { setPortraitFitPreset(fit); },
        setPortraitPosition: (x, y) => { setPortraitPositionPercent(x, y); },
        setPortraitScale: (scale) => { setPortraitScale(scale); },
        setPortraitTransform: (x, y, scale) => { setPortraitTransform(x, y, scale); },
        removePortrait: async () => { await removeCharacterPortrait(); },
        getTableRulesState: () => ({
          hpMethod: character?.settings?.hpMethod || 'avg',
          featMode: (character?.settings?.featMode && String(character.settings.featMode).startsWith('Every 2 Levels'))
            ? 'Every 2 Levels (1, 3, 5, 7, 9, 11, 13, 15, 17, 19)'
            : (character?.settings?.featMode || 'Standard 3.5e (1, 3, 6, 9, 12, 15, 18)'),
          babSaveSystem: character?.settings?.babSaveSystem || 'standard',
          mergeSkills: character?.settings?.mergeSkills !== false,
          strictMulticlassSkillCost: Boolean(character?.settings?.strictMulticlassSkillCost),
          clMode: character?.settings?.clMode === 'Character Level (DM Boon)'
            ? 'Character Level (Homebrew)'
            : (character?.settings?.clMode || 'Class Level'),
          casterType: character?.settings?.casterType || 'spontaneous',
          ignoreAsf: character?.settings?.ignoreAsf !== false,
          noCritConfirm: character?.houseRules?.noCritConfirm ?? true,
          maneuverCrit: character?.houseRules?.maneuverCrit ?? false,
          critCapMin: Number(character?.houseRules?.critCapMin ?? 15),
          keenImpCritStacking: character?.houseRules?.keenImpCritStacking || 'stack_diminishing',
          precisionDamageRule: character?.houseRules?.precisionDamageRule || 'once_per_turn',
          longRestHealing: character?.houseRules?.longRestHealing || (() => {
            try {
              const g = JSON.parse(localStorage.getItem('dnd35_global_settings') || 'null');
              return g?.houseRules?.longRestHealing === 'raw' ? 'raw' : 'full';
            } catch (_) { return 'full'; }
          })()
        }),
        applyTableRule: (namespace, key, value) => {
          if (!character || !key) return false;
          if (namespace === 'houseRules') {
            if (!character.houseRules) character.houseRules = {};
            if (key === 'critCapMin') {
              onHouseRuleCritCapChange(value);
            } else if (key === 'keenImpCritStacking') {
              onHouseRuleKeenStackingChange(value);
            } else if (key === 'precisionDamageRule') {
              onHouseRulePrecisionChange(value);
            } else if (key === 'longRestHealing') {
              onHouseRuleLongRestHealingChange(value);
            } else {
              character.houseRules[key] = Boolean(value);
              saveStateToStorage(true);
              if (typeof recalculateOffense === 'function') recalculateOffense();
            }
            renderAll();
            return true;
          }
          if (!character.settings) character.settings = {};
          if (key === 'mergeSkills') {
            setHouseRuleSkillConsolidation(Boolean(value));
            renderAll();
            return true;
          }
          if (key === 'strictMulticlassSkillCost') {
            const on = Boolean(value);
            character.settings.strictMulticlassSkillCost = on;
            const doc = window.CharStore?.getDoc?.();
            if (doc && doc !== character) {
              if (!doc.settings) doc.settings = {};
              doc.settings.strictMulticlassSkillCost = on;
            }
            saveStateToStorage(true);
            if (typeof renderSkills === 'function') renderSkills();
            renderAll();
            if (window.Sheet?.build?.scheduleRender) window.Sheet.build.scheduleRender();
            return true;
          }
          if (key === 'clMode' && typeof applyClModeSetting === 'function') {
            applyClModeSetting(value);
            renderAll();
            return true;
          }
          if (key === 'casterType' && typeof applyCasterTypeSetting === 'function') {
            applyCasterTypeSetting(value);
            renderAll();
            return true;
          }
          if (key === 'ignoreAsf' && typeof applyIgnoreAsfSetting === 'function') {
            applyIgnoreAsfSetting(Boolean(value));
            renderAll();
            return true;
          }
          if (key === 'babSaveSystem' && typeof applyBabSaveSystemSetting === 'function') {
            applyBabSaveSystemSetting(value);
            return true;
          }
          if (key === 'featMode' && typeof applyFeatModeSetting === 'function') {
            applyFeatModeSetting(value);
            renderAll();
            return true;
          }
          if (key === 'disabledBooks') {
            const next = Array.isArray(value)
              ? Array.from(new Set(value.map(v => String(v || '').trim()).filter(Boolean)))
              : [];
            character.settings.disabledBooks = next;
            const doc = window.CharStore?.getDoc?.();
            if (doc && doc !== character) {
              if (!doc.settings) doc.settings = {};
              doc.settings.disabledBooks = next.slice();
            }
            syncCharacterDisabledBooks(character);
            saveStateToStorage(true);
            return true;
          }
          let val = value;
          if (key === 'featMode' && String(val).startsWith('Every 2 Levels')) {
            val = 'Every 2 Levels (1, 3, 5, 7, 9, 11, 13, 15, 17, 19)';
          }
          character.settings[key] = val;
          if (key === 'casterType' && typeof updateCasterTypeUIState === 'function') {
            updateCasterTypeUIState();
          }
          saveStateToStorage(true);
          renderAll();
          return true;
        },
        getSettingsState: () => ({
          apiKey: (localStorage.getItem('gemini_api_key') || '').trim(),
          tavilyApiKey: (localStorage.getItem('tavily_api_key') || '').trim(),
          apiState: _geminiVerifiedState || 'idle',
          apiModel: _geminiVerifiedModel || '',
          campaignName: (character?.campaignName || window._activeCampaignName || ''),
          errorLog: (typeof readStoredErrorLog === 'function'
            ? readStoredErrorLog().slice(-30).reverse()
            : (typeof reportError === 'function' && Array.isArray(reportError._log)
              ? reportError._log.slice(-30).reverse()
              : (Array.isArray(window.RuleMaster?.errorLog) ? window.RuleMaster.errorLog.slice(0, 30) : []))),
          sourcesCatalog: Array.isArray(window.RuleMaster?.sourcesCatalog) ? window.RuleMaster.sourcesCatalog : [],
          splatbooks: (() => {
            let rsIdHud = null;
            if (character) {
              const rawCharRs = (character.ruleset !== undefined && character.ruleset !== null && String(character.ruleset).trim() !== '')
                ? character.ruleset
                : character.rulesetId;
              if (rawCharRs !== undefined && rawCharRs !== null && String(rawCharRs).trim() !== '') {
                const normCharRs = (window.RulesetRegistry && typeof window.RulesetRegistry.normalizeRuleset === 'function')
                  ? window.RulesetRegistry.normalizeRuleset(rawCharRs, { allowLegacyDefault: false })
                  : null;
                rsIdHud = normCharRs || String(rawCharRs).trim().toLowerCase();
              } else if (window.RuleEngine && typeof window.RuleEngine.getActiveRuleset === 'function') {
                rsIdHud = window.RuleEngine.getActiveRuleset(character, { allowNull: true })?.id || null;
              }
            }
            if (window.RuleMaster && typeof window.RuleMaster.getSourcebooksForRuleset === 'function') {
              return window.RuleMaster.getSourcebooksForRuleset(rsIdHud);
            }
            return Array.isArray(window.RuleMaster?.splatbooks) ? window.RuleMaster.splatbooks : [];
          })(),
          bookCounts: (window.SrdCompendium && typeof window.SrdCompendium.getBookCounts === 'function')
            ? window.SrdCompendium.getBookCounts()
            : {},
          disabledBooks: Array.isArray(character?.settings?.disabledBooks) ? character.settings.disabledBooks.slice() : [],
          aiProvider: (window.RuleMaster && typeof window.RuleMaster.getAiProvider === 'function') ? window.RuleMaster.getAiProvider() : 'gemini',
          aiProviderCfg: (window.RuleMaster && typeof window.RuleMaster.getProviderConfig === 'function')
            ? window.RuleMaster.getProviderConfig()
            : { id: 'gemini', label: 'Google Gemini', model: '', endpoint: '', apiKey: '' },
          aiProviderPresets: (window.RuleMaster && window.RuleMaster.AI_PROVIDER_PRESETS) ? window.RuleMaster.AI_PROVIDER_PRESETS : {}
        }),
        setAiProvider: (providerId) => {
          if (window.RuleMaster && typeof window.RuleMaster.setAiProvider === 'function') {
            return window.RuleMaster.setAiProvider(providerId);
          }
          return 'gemini';
        },
        saveExternalProviderConfig: ({ provider, apiKey, model, endpoint } = {}) => {
          if (!window.RuleMaster) return false;
          const p = window.RuleMaster.setAiProvider(provider || 'groq');
          window.RuleMaster.setProviderConfig(p, {
            apiKey: String(apiKey || '').trim(),
            model: String(model || '').trim(),
            endpoint: String(endpoint || '').trim()
          });
          window.RuleMaster.updateApiKeyUi();
          const label = window.RuleMaster.AI_PROVIDER_PRESETS?.[p]?.label || p;
          showToast(`${label} AI settings saved locally.`, 'success', { wrap: true });
          return true;
        },
        clearExternalProviderConfig: async (provider) => {
          if (!window.RuleMaster) return false;
          const p = String(provider || window.RuleMaster.getAiProvider() || '').trim();
          const label = window.RuleMaster.AI_PROVIDER_PRESETS?.[p]?.label || p;
          if (await DnDUI.confirm(`Are you sure you want to remove the saved API key for ${label}?`, { tone: 'danger' })) {
            window.RuleMaster.setProviderConfig(p, { apiKey: '' });
            window.RuleMaster.updateApiKeyUi();
            showToast(`${label} API key cleared.`, 'success', { wrap: true });
            return true;
          }
          return false;
        },
        saveApiKey: async (rawKey) => {
          const val = String(rawKey || '').trim();
          if (!val) {
            showToast('Please enter a valid Gemini API key.', 'error', { wrap: true });
            return { ok: false, state: 'empty', model: '' };
          }
          localStorage.setItem('gemini_api_key', val);
          if (window.RuleMaster) {
            RuleMaster._cachedTaskModels = {};
            RuleMaster._discoveredApiModels = null;
            RuleMaster._cachedModels = null;
            RuleMaster.updateApiKeyUi();
          }
          const ok = await verifySettingsGeminiApiKey(true);
          if (ok) {
            showToast('Your Google Gemini API Key has been saved and verified (🟢 Active)!', 'success', { wrap: true });
          } else {
            showToast('Key saved, but Google Gemini server could not verify it. Please check your key.', 'warning', { wrap: true });
          }
          return { ok, state: _geminiVerifiedState, model: _geminiVerifiedModel };
        },
        verifyApiKey: async () => {
          await verifySettingsGeminiApiKey(true);
          return { state: _geminiVerifiedState, model: _geminiVerifiedModel };
        },
        clearApiKey: async () => { await clearSettingsApiKey(); },
        diagnoseApiKey: () => diagnoseSettingsApiKey(),
        saveTavilyKey: (rawKey) => {
          const val = String(rawKey || '').trim();
          if (!val) {
            showToast('Please enter a valid Tavily API key.', 'error', { wrap: true });
            return { ok: false };
          }
          localStorage.setItem('tavily_api_key', val);
          if (window.RuleMaster && typeof RuleMaster.updateApiKeyUi === 'function') {
            RuleMaster.updateApiKeyUi();
          }
          showToast('Tavily Web Search API key saved locally (3.5e web lookup enabled).', 'success', { wrap: true });
          return { ok: true };
        },
        clearTavilyKey: async () => {
          if (await DnDUI.confirm('Are you sure you want to delete your Tavily Web Search API key?', { tone: 'danger' })) {
            localStorage.removeItem('tavily_api_key');
            if (window.RuleMaster && typeof RuleMaster.updateApiKeyUi === 'function') {
              RuleMaster.updateApiKeyUi();
            }
            showToast('Tavily Web Search API key removed.', 'success', { wrap: true });
            return true;
          }
          return false;
        },
        clearErrorLog: () => {
          try { localStorage.removeItem('dnd_error_log'); } catch (err) { reportError('char_hud:clearErrorLog', err); }
          if (typeof reportError === 'function') reportError._log = [];
          if (window.RuleMaster && Array.isArray(window.RuleMaster.errorLog)) {
            window.RuleMaster.errorLog = [];
          }
          if (typeof renderErrorLog === 'function') renderErrorLog();
        },
        getPeriodicPresets: () => PERIODIC_HP_PRESETS,
        getActivePeriodicEffects: () => getActivePeriodicHpViewList(),
        savePeriodicEffect: (payload) => {
          if (!character || !payload) return false;
          const mode = payload.mode === 'heal' ? 'heal' : 'damage';
          const name = String(payload.name || '').trim() || (mode === 'damage' ? 'Damage (DoT)' : 'Healing (HoT)');
          const rawAmount = String(payload.amount || '1').trim() || '1';
          const isInfinite = Boolean(payload.infinite);
          const rounds = isInfinite ? null : Math.max(1, parseInt(payload.rounds, 10) || 1);
          const applyNow = Boolean(payload.applyNow);
          if (!Array.isArray(character.periodicHpEffects)) character.periodicHpEffects = [];
          const eff = {
            id: 'pe_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
            name,
            type: mode,
            amount: rawAmount,
            roundsTotal: rounds,
            roundsLeft: rounds,
            createdAtRound: Number(character.encounterRound) || 1
          };
          let initialRollDesc = '';
          let usedStore = false;
          if (applyNow) {
            const evalRes = evaluateHpAmount(rawAmount);
            if (evalRes.total > 0) {
              if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
                if (!CharStore.getDoc()) CharStore._syncExternalCharacterRef(character);
                CharStore.dispatch({
                  type: 'hud/adjustHp',
                  payload: { mode: mode === 'damage' ? 'damage' : 'heal', amount: evalRes.total },
                  meta: { label: `Periodic HP Initial Tick (${name})` }
                });
                const nextDoc = CharStore.getDoc();
                if (nextDoc) character = nextDoc;
                usedStore = true;
              } else if (mode === 'damage') {
                const _hudRsDmg = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
                  ? RuleEngine.getActiveRuleset(character, { allowNull: true })
                  : null;
                const deathFloor = (_hudRsDmg && typeof _hudRsDmg.getDeathHpThreshold === 'function')
                  ? _hudRsDmg.getDeathHpThreshold(character)
                  : -10;
                character.hp.current = Math.max(deathFloor, (Number(character.hp.current) || 0) - evalRes.total);
              } else {
                const maxHp = Number(character.hp.max) || 0;
                const _hudRsHeal = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
                  ? RuleEngine.getActiveRuleset(character, { allowNull: true })
                  : null;
                const healCap = (_hudRsHeal && typeof _hudRsHeal.getEffectiveHealCap === 'function')
                  ? _hudRsHeal.getEffectiveHealCap(character, maxHp)
                  : maxHp;
                const prevHp = Number(character.hp.current) || 0;
                character.hp.current = prevHp < healCap ? Math.min(healCap, prevHp + evalRes.total) : prevHp;
              }
              initialRollDesc = evalRes.isDice ? ` [Roll: ${evalRes.rollDesc}]` : ` (${evalRes.total} HP)`;
            }
            if (eff.roundsLeft !== null) eff.roundsLeft--;
          }
          if (eff.roundsLeft === null || eff.roundsLeft > 0) {
            if (typeof CharStore !== 'undefined' && CharStore.dispatch) {
              if (!CharStore.getDoc()) CharStore._syncExternalCharacterRef(character);
              CharStore.dispatch({
                type: 'combat/addTimer',
                payload: {
                  id: eff.id,
                  name: eff.name,
                  kind: 'periodic',
                  intervalRounds: 1,
                  durationRounds: eff.roundsLeft,
                  hpEffect: eff.type === 'heal' ? 'heal' : 'damage',
                  formula: String(eff.amount || '1'),
                  source: 'Periodic HP'
                },
                meta: { label: `Add Periodic HP: ${eff.name}` }
              });
              const nextDoc = CharStore.getDoc();
              if (nextDoc) character = nextDoc;
              usedStore = true;
            } else {
              character.periodicHpEffects.push(eff);
            }
          }
          if (!usedStore) saveStateToStorage(true);
          renderAll({ skipRecompute: usedStore });
          const typeText = mode === 'damage' ? 'Damage (DoT)' : 'Healing (HoT)';
          const icon = mode === 'damage' ? '🩸' : '💖';
          const durInfo = eff.roundsTotal !== null ? `${eff.roundsTotal} Rounds` : 'Permanent';
          const rateSign = mode === 'damage' ? '-' : '+';
          if (typeof showDiceTopToast === 'function') {
            showDiceTopToast({
              icon,
              title: `${UI.escapeHtml(name)} (${typeText})`,
              breakdown: `${rateSign}${UI.escapeHtml(rawAmount)} HP/rd • ${durInfo}${applyNow ? ` • Initial tick${UI.escapeHtml(initialRollDesc)}` : ''}`,
              total: `${character.hp.current}/${character.hp.max} HP`
            });
          }
          return true;
        },
        removePeriodicEffect: (effId) => removePeriodicHpEffect(effId),
        clearAllPeriodicEffects: () => clearAllPeriodicHpEffects(),
        getCampaignState: () => ({
          id: character?.cloudCampaignId || '',
          code: character?.campaignInviteCode || '',
          name: character?.campaignName || ''
        }),
        joinCampaign: async (rawCode) => {
          const code = String(rawCode || '').trim();
          if (!code) {
            showToast('Please enter a valid invite code!', 'error', { wrap: true });
            return { ok: false, error: 'Empty invite code' };
          }
          if (window.SupabaseAuth?.isLocalMode()) {
            showToast('Please sign in with your Google account to join a cloud campaign.', 'error', { wrap: true });
            return { ok: false, error: 'Sign in required' };
          }
          const reg = window.RulesetRegistry;
          const myRs = _activeCharRuleset();
          if (reg && typeof reg.isActive === 'function' && !reg.isActive(myRs)) {
            showToast(`Ruleset ${myRs} is not active yet.`, 'error', { wrap: true });
            return { ok: false, error: `Inactive ruleset: ${myRs}` };
          }
          try {
            const result = await window.SupabaseAuth.joinCampaignWithCharacter(code, character);
            if (result && result.campaign) {
              const campRs = reg && typeof reg.resolveEntityRuleset === 'function'
                ? reg.resolveEntityRuleset(result.campaign, { allowLegacyDefault: true })
                : String(result.campaign.ruleset || 'dnd35').trim().toLowerCase();
              const compat = reg && typeof reg.assertCompatible === 'function'
                ? reg.assertCompatible(campRs, myRs, { requireActive: true })
                : { ok: campRs === myRs, message: `Ruleset mismatch (${myRs} vs ${campRs}).` };
              if (!compat.ok) {
                showToast(compat.message, 'error', { wrap: true });
                return { ok: false, error: compat.message };
              }
              character.ruleset = myRs;
              character.cloudCampaignId = result.campaign.id;
              character.campaignInviteCode = result.campaign.invite_code;
              character.campaignName = result.campaign.name;
              saveStateToStorage();
              updateCampaignNavButton();
              initCampaignRealtimeListener(result.campaign.id);
              initCampaignDbSync(result.campaign.id, 'join');
              if (typeof syncRulePackCloudContext === 'function') {
                syncRulePackCloudContext(result.campaign.id, { cloudSync: true });
              }
              if (typeof showDiceTopToast === 'function') {
                showDiceTopToast({
                  title: `Joined Campaign: ${result.campaign.name}!`,
                  formula: `Code: ${result.campaign.invite_code}`,
                  breakdown: 'Your character is now linked to the DM table.',
                  total: 'OK',
                  icon: '🎟️'
                });
              }
              return { ok: true, campaign: result.campaign };
            }
            return { ok: false, error: 'Campaign not found' };
          } catch (err) {
            reportError('char_hud:joinCampaign', err);
            showToast('Error joining campaign: ' + (err.message || err), 'error', { wrap: true });
            return { ok: false, error: err.message || String(err) };
          }
        },
        leaveCampaign: () => leaveCurrentCampaign(),
        openSettingsModal: (opts) => openSettingsModal(opts)
      });
    }

    // ====================================================
    // STICKY LIVE HUD BAR (Shown on scroll past Vitals HUD)
    // ====================================================



