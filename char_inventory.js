/**
 * Joyful-Fermi D&D 3.5e — Custom Skills, Short/Long Rest, Buffs/Debuffs, 14 Body Slots, Paper-Doll, V2 Forge & JSON I/O
 */
    // ====================================================
    // CUSTOM SKILL MODAL & TEMPLATE LOGIC
    // ====================================================
    function openCustomSkillModal() {
      if (window.CalmModals && typeof window.CalmModals.openCustomSkillModal === 'function') {
        window.CalmModals.openCustomSkillModal();
      }
    }

    function renderSkills() {
      if (!character) return;
      ensureAllSkills(character);
      if (window.Sheet && window.Sheet.build && typeof window.Sheet.build.scheduleRender === 'function') {
        window.Sheet.build.scheduleRender();
      }
    }

    // Defense Detailed RAW Breakdown (Madde 9 & 10)


    // ✨ ACTIVE BUFFS & ROUND COUNTDOWN ENGINE

    function extractV3StatRowsFromEffects(effects, evalCtx = {}) {
      if (!Array.isArray(effects) || effects.length === 0) return [];
      const rows = [];
      effects.forEach(b => {
        if (!b || typeof b !== 'object' || b.type !== 'stat') return;
        const targets = Array.isArray(b.targets) && b.targets.length > 0
          ? b.targets
          : (b.target ? [b.target] : []);
        if (targets.length === 0) return;
        const mode = String(b.mode || 'flat').toLowerCase().trim();
        const rawVal = b.val !== undefined ? b.val : b.value;
        let formulaStr = '';
        let val = 0;
        if (mode === 'percl' && !b.perCL && !b.perLvl && !b.perLevel) {
          const step = Number(rawVal ?? 1) || 1;
          const every = Math.max(1, Number(b.per ?? 1) || 1);
          const baseMin = Number(b.min ?? 0) || 0;
          const maxCap = (b.max !== undefined && b.max !== null && b.max !== '') ? Number(b.max) : null;
          const scaleExpr = every === 1 ? (step === 1 ? '@cl' : `(@cl * ${step})`) : (step === 1 ? `floor(@cl / ${every})` : `(floor(@cl / ${every}) * ${step})`);
          const uncapExpr = baseMin !== 0 ? `${baseMin} + ${scaleExpr}` : scaleExpr;
          formulaStr = (maxCap !== null && Number.isFinite(maxCap) && maxCap > 0) ? `min(${maxCap}, ${uncapExpr})` : uncapExpr;
          val = (typeof RuleEngine !== 'undefined' && RuleEngine.evaluateFormula)
            ? Math.trunc(Number(RuleEngine.evaluateFormula(formulaStr, evalCtx)) || 0)
            : baseMin;
        } else if (b.formula !== undefined && b.formula !== null && String(b.formula).trim() !== '') {
          formulaStr = String(b.formula).trim();
          val = (typeof RuleEngine !== 'undefined' && RuleEngine.evaluateFormula)
            ? (Number(RuleEngine.evaluateFormula(formulaStr, evalCtx)) || 0)
            : (Number(rawVal) || 0);
        } else {
          val = Number(rawVal) || 0;
          formulaStr = String(val);
        }
        const btype = String(b.btype || b.bonusType || (val < 0 ? 'Penalty' : 'Untyped')).toLowerCase();
        targets.forEach(t => {
          rows.push({ target: String(t), value: val, formula: formulaStr, type: btype, condition: b.condition || null });
        });
      });
      return rows;
    }

    function isPurelyNegativeV3Entry(entry) {
      if (!entry || typeof entry !== 'object') return false;
      const rf = entry.ruleFlags || {};
      if (rf.loseDexToAC || rf.effectiveDexZero || rf.halfSpeed || rf.actionRestriction || rf.negativeLevels) {
        return true;
      }
      const effects = Array.isArray(entry.effects) ? entry.effects : [];
      if (effects.length === 0) return false;
      let hasNeg = false;
      let hasPos = false;
      effects.forEach(b => {
        if (!b || typeof b !== 'object') return;
        if (b.type === 'stat') {
          const v = Number(b.value ?? b.val ?? 0);
          const f = String(b.formula || '').trim();
          if (v < 0 || f.startsWith('-')) hasNeg = true;
          else if (v > 0 || (f && !f.startsWith('-') && Number(f) > 0)) hasPos = true;
        } else if (b.type === 'roll') {
          if (String(b.dmgType || b.kind || '').toLowerCase().includes('penalty')) hasNeg = true;
        } else if (b.type === 'effect' && b.flag) {
          if (['loseDexToAC', 'effectiveDexZero', 'halfSpeed', 'singleMoveActionOnly', 'singleMoveOrStandardOnly', 'proneFromWind', 'actionRestriction', 'negativeLevels'].includes(b.flag)) {
            hasNeg = true;
          }
        }
      });
      return hasNeg && !hasPos;
    }


    function getBuffGrantedTempHp(buff) {
      if (!buff) return 0;
      if (Number(buff.grantedTempHp) > 0) return Number(buff.grantedTempHp);
      if (Number(buff.ruleFlags?.tempHp) > 0) return Number(buff.ruleFlags.tempHp);
      const effs = Array.isArray(buff.effects) ? buff.effects : [];
      const statEff = effs.find(e => e && e.type === 'stat' && Array.isArray(e.targets) && e.targets.some(t => String(t).toLowerCase() === 'hp.temp' || String(t).toLowerCase() === 'temphp'));
      if (statEff) {
        const val = Number(statEff.value ?? statEff.val) || 0;
        if (val > 0) return val;
      }
      const rollEff = effs.find(e => e && e.type === 'roll' && String(e.kind || '').toLowerCase() === 'temp hp');
      if (rollEff) {
        const val = Number(rollEff.value ?? rollEff.val ?? rollEff.bonus) || 0;
        if (val > 0) return val;
      }
      if (buff.tempHpFormula && !isNaN(Number(buff.tempHpFormula))) return Number(buff.tempHpFormula);
      return 0;
    }

    function markPlayerHpChanged() {
      if (!character || !character.hp) return;
      character.hp._lastPlayerChangeTs = Math.max(Date.now(), (Number(character.hp?._lastDmUpdateTs) || 0) + 100);
    }

    function toggleBuffActive(buffId) {
      const buff = (character.buffs || []).find(b => b.id === buffId);
      if (buff) {
        const wasActive = Boolean(buff.active);
        buff.active = !buff.active;
        const tempHp = getBuffGrantedTempHp(buff);
        if (tempHp > 0 && character.hp) {
          if (!wasActive && buff.active) {
            character.hp.temp = (Number(character.hp.temp) || 0) + tempHp;
            buff._tempHpSynced = true;
            markPlayerHpChanged();
          } else if (wasActive && !buff.active) {
            character.hp.temp = Math.max(0, (Number(character.hp.temp) || 0) - tempHp);
            buff._tempHpSynced = false;
            markPlayerHpChanged();
          }
        }
        saveStateToStorage(true);
        renderAll();
      }
    }

    function toggleBuffCombatPin(buffId) {
      if (!character || !Array.isArray(character.buffs)) return;
      const buff = character.buffs.find((b, idx) => b && (b.id === buffId || String(idx) === String(buffId) || b.name === buffId));
      if (!buff) return;
      buff.pinnedToCombat = !buff.pinnedToCombat;
      saveStateToStorage(true);
      renderAll();
      if (typeof showDiceTopToast === 'function') {
        if (buff.pinnedToCombat) {
          showDiceTopToast({
            icon: '📌',
            title: 'Pinned to Combat Cockpit!',
            breakdown: `"${buff.name}" added to Active Spell & Tactical Buffs on the Combat page.`,
            total: 'Pinned'
          });
        } else {
          showDiceTopToast({
            icon: '📌',
            title: 'Unpinned from Combat',
            breakdown: `"${buff.name}" removed from Combat Cockpit pins.`,
            total: 'Unpinned'
          });
        }
      }
    }
    window.toggleBuffCombatPin = toggleBuffCombatPin;

    function adjustBuffRounds(buffId, delta) {
      const buff = (character.buffs || []).find(b => b.id === buffId);
      if (buff && buff.rounds !== null && buff.rounds !== undefined) {
        const wasActive = Boolean(buff.active);
        buff.rounds = Math.max(0, buff.rounds + delta);
        if (buff.rounds === 0) {
          buff.active = false;
          const tempHp = getBuffGrantedTempHp(buff);
          if (wasActive && tempHp > 0 && character.hp) {
            character.hp.temp = Math.max(0, (Number(character.hp.temp) || 0) - tempHp);
            buff._tempHpSynced = false;
            markPlayerHpChanged();
          }
        }
        saveStateToStorage(true);
        renderAll();
      }
    }

    async function deleteBuff(buffId) {
      const buff = (character.buffs || []).find(b => b.id === buffId);
      const isDebuff = buff && (buff.isDebuff || buff.category === 'Debuff');
      const childCount = (buff && buff.children) ? buff.children.length : 0;
      const typeLabel = isDebuff ? 'debuff' : 'buff';
      const confirmMsg = childCount > 0
        ? `Delete "${buff.name}" (including ${childCount} sub-effects)?`
        : `Are you sure you want to delete this ${typeLabel}?`;
      if ((await DnDUI.confirm(confirmMsg, { tone: 'danger' }))) {
        if (buff && buff.active && character.hp) {
          const tempHp = getBuffGrantedTempHp(buff);
          if (tempHp > 0) {
            character.hp.temp = Math.max(0, (Number(character.hp.temp) || 0) - tempHp);
            markPlayerHpChanged();
          }
        }
        character.buffs = (character.buffs || []).filter(b => b.id !== buffId);
        saveStateToStorage(true);
        renderAll();
      }
    }

    function updateRoundDisplays() {
      const round = (character && character.encounterRound) ? character.encounterRound : 1;
      document.querySelectorAll('.round-counter-badge').forEach(el => {
        el.textContent = `Rd ${round}`;
      });
    }

    function advanceNextRound() {
      if (typeof window.advanceCombatRound === 'function') {
        window.advanceCombatRound();
        return;
      }
      if (!character) return;
      if (typeof CharStore !== 'undefined' && CharStore.dispatch) {
        CharStore.dispatch({
          type: 'combat/advanceRound',
          label: 'Next Round',
          meta: { label: 'Next Round', cloudSync: false }
        });
        if (typeof updateRoundDisplays === 'function') updateRoundDisplays();
        renderAll({ skipRecompute: true });
      }
    }

    function _resolveLongRestHealingMode() {
      const charPref = character?.houseRules?.longRestHealing;
      if (charPref === 'raw' || charPref === 'full') return charPref;
      try {
        const g = JSON.parse(localStorage.getItem('dnd35_global_settings') || 'null');
        if (g?.houseRules?.longRestHealing === 'raw') return 'raw';
      } catch (_) {}
      return 'full';
    }

    function performLongRest(opts = {}) {
      if (!character) return;
      const mode = opts.healingMode || _resolveLongRestHealingMode();
      executeLongRest(mode !== 'raw', { expire24h: Boolean(opts.expire24h) });
    }

    function executeLongRest(isFullHeal = true, opts = {}) {
      if (!character) return;
      const expire24h = Boolean(opts && opts.expire24h);
      syncInventoryStore();
      // Build spellLookup for enabled Morning Routines so the pure store reducer has full V3 spell specs
      const autoRunPref = character?.spellcasting?.autoRunMorningRoutine !== false;
      const routineSpellLookup = {};
      const routines = autoRunPref && Array.isArray(character?.spellcasting?.routines) ? character.spellcasting.routines : [];
      routines.forEach(r => {
        if (!r || r.enabled === false || r.autoCastOnLongRest === false) return;
        const found = (typeof RuleEngine !== 'undefined' && RuleEngine.getMasterDbEntry)
          ? (RuleEngine.getMasterDbEntry({ id: r.spellId, name: r.spellName }, 'Spell') || RuleEngine.getMasterDbEntry({ id: r.spellId, name: r.spellName }, 'Power'))
          : null;
        if (found) routineSpellLookup[r.id] = found;
      });
      CharStore.dispatch({
        type: 'hud/longRest',
        payload: { isFullHeal: Boolean(isFullHeal), expire24h, runMorningRoutine: autoRunPref, routineSpellLookup },
        meta: { label: expire24h ? 'End Day / New Day (24h)' : (isFullHeal ? 'Long Rest (Full Recovery)' : 'Long Rest (8h Natural Healing)') }
      });
      const out = (typeof CharStore.getLastOutcome === 'function' ? CharStore.getLastOutcome() : null) || {};
      const isCalmOwned = Boolean(typeof window !== 'undefined' && window.Sheet && window.Sheet.regions && window.Sheet.regions.owns('combat'));
      if (typeof renderActionEconomy === 'function') {
        renderActionEconomy();
      }
      if (!isCalmOwned) {
        if (typeof renderHUD === 'function') {
          try { renderHUD({ skipRecompute: true }); } catch (e) { console.warn('renderHUD immediate rest error:', e); }
        }
        try { updateRoundDisplays(); } catch (e) { console.warn('updateRoundDisplays error in rest:', e); }
        try { if (typeof renderManeuvers === 'function') renderManeuvers(); } catch (e) { console.warn('renderManeuvers error in rest:', e); }
        try { if (typeof renderSpellSlots === 'function') renderSpellSlots(); } catch (e) { console.warn('renderSpellSlots error in rest:', e); }
        try { renderAll({ skipRecompute: true }); } catch (e) { console.warn('renderAll error in rest:', e); }
      } else {
        try { renderAll({ allTabs: false, skipRecompute: true }); } catch (e) { console.warn('renderAll error in rest:', e); }
      }

      const maxHp = Number(out.maxHp ?? character.hp?.max) || (Number(character.level || 1) * 10) || 10;
      const curHp = Number(out.currentHp ?? character.hp?.current) || maxHp;
      const hpGain = Number(out.hpGain) || 0;
      const refreshedDailyItems = Number(out.refreshedDailyItems) || 0;
      const refreshedDailyFeats = Number(out.refreshedDailyFeats) || 0;
      const removedConditions = Number(out.removedConditions) || 0;
      const expired24hBuffs = Number(out.expired24hBuffs) || 0;
      const hasRingOfSustenance = Boolean(out.hasRingOfSustenance);

      const details = [];
      if (isFullHeal) {
        details.push(`Full HP (${curHp}/${maxHp})`);
      } else if (hpGain === 0 && curHp >= maxHp) {
        const naturalRate = Math.max(1, Number(character.level) || 1);
        details.push(`HP Already Full (${curHp}/${maxHp} · RAW: +${naturalRate} HP/night)`);
      } else {
        details.push(`+${hpGain} HP Natural Healing (${curHp}/${maxHp})`);
      }
      const totalReadyLong = (character.tomeOfBattle?.readiedManeuvers || []).filter(m => !m.expended).length;
      details.push(`All spells and ${totalReadyLong} maneuvers readied`);
      if (refreshedDailyItems > 0 || refreshedDailyFeats > 0) details.push(`${refreshedDailyItems + refreshedDailyFeats} Daily Item/Feat charges refreshed`);
      if (removedConditions > 0) details.push("Fatigue/Debuffs cleared");
      if (expire24h) details.push(expired24hBuffs > 0 ? `${expired24hBuffs} 24h buff${expired24hBuffs === 1 ? '' : 's'} expired` : '24h cycle reset');
      if (hasRingOfSustenance) details.push("💍 2 Hours (Ring of Sustenance)");
      const esc = (s) => (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(String(s || '')) : String(s || '');
      const e6Notes = Array.isArray(out.e6Notes) ? out.e6Notes : [];
      if (e6Notes.length > 0) details.push(e6Notes.map(esc).join(' • '));
      const mr = out.morningRoutine || { cast: [], skipped: [] };
      if (Array.isArray(mr.cast) && mr.cast.length > 0) {
        details.push(`☀️ Morning Routine: ${mr.cast.map(c => esc(c.name) + (c.durationText ? ` (${esc(c.durationText)})` : '')).join(', ')}`);
      }
      if (Array.isArray(mr.skipped) && mr.skipped.length > 0) {
        details.push(`⚠️ Skipped: ${mr.skipped.map(s => `${esc(s.name)} (${esc(s.reason)})`).join(', ')}`);
      }

      showDiceTopToast({
        icon: expire24h ? "🌅" : "☀️",
        title: `${expire24h ? 'New Day (24h)' : 'Long Rest Complete'} (${isFullHeal ? "Full Heal" : "D&D 3.5e RAW"})`,
        breakdown: details.join(" • "),
        total: `${curHp}/${maxHp} HP`
      }, { stack: false, autoDismiss: true, dismissMs: 6500 });
    }

    function performRest() {
      if (!character) return;

      const nonlethalHeal = Number(character.level) || 6;
      const currentNonlethal = Number(character.hp?.nonlethal) || 0;

      showDiceTopToast({
        icon: "☕",
        title: "Short Rest Options",
        breakdown: "Select rest duration: 5 Min (Maneuvers) or 1 Hour (Maneuvers + Nonlethal HP)",
        total: "",
        actions: [
          {
            label: "⚡ 5 Min (Maneuvers)",
            className: "px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-800 hover:bg-emerald-700 text-emerald-100 border border-emerald-500 transition shadow cursor-pointer",
            onClick: () => executeShortRest(5)
          },
          {
            label: `⏱️ 1 Hour (+${Math.min(currentNonlethal, nonlethalHeal)} Nonlethal & Conditions)`,
            className: "px-2.5 py-1 rounded-lg text-[11px] font-bold bg-teal-800 hover:bg-teal-700 text-teal-100 border border-teal-500 transition shadow cursor-pointer",
            onClick: () => executeShortRest(60)
          },
          {
            label: "Close",
            className: "px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white border border-slate-700 transition cursor-pointer",
            onClick: () => {
              const el = document.getElementById("dice-top-toast");
              if (el) el.remove();
            }
          }
        ]
      }, { autoDismiss: true, dismissMs: 30000, stack: false });
    }

    function executeShortRest(minutes = 5) {
      if (!character) return;
      syncInventoryStore();
      CharStore.dispatch({
        type: 'hud/shortRest',
        payload: { minutes: Number(minutes) || 5 },
        meta: { label: `Short Rest (${minutes} min)` }
      });
      const out = (typeof CharStore.getLastOutcome === 'function' ? CharStore.getLastOutcome() : null) || {};
      const isCalmOwned = Boolean(typeof window !== 'undefined' && window.Sheet && window.Sheet.regions && window.Sheet.regions.owns('combat'));
      if (typeof renderActionEconomy === 'function') {
        renderActionEconomy();
      }
      if (!isCalmOwned) {
        if (typeof renderHUD === 'function') {
          try { renderHUD({ skipRecompute: true }); } catch (e) { console.warn('renderHUD immediate short rest error:', e); }
        }
        try { updateRoundDisplays(); } catch (e) { console.warn('updateRoundDisplays error in short rest:', e); }
        try { if (typeof renderManeuvers === 'function') renderManeuvers(); } catch (e) { console.warn('renderManeuvers error in short rest:', e); }
        try { renderAll({ skipRecompute: true }); } catch (e) { console.warn('renderAll error in short rest:', e); }
      } else {
        try { renderAll({ allTabs: false, skipRecompute: true }); } catch (e) { console.warn('renderAll error in short rest:', e); }
      }

      const refreshedManeuvers = Number(out.refreshedManeuvers) || 0;
      const reReadiedCount = Number(out.reReadiedCount) || 0;
      const nonlethalHealed = Number(out.nonlethalHealed) || 0;
      const downgradedExhausted = Boolean(out.downgradedExhausted);
      const expiredBuffs = Number(out.expiredBuffs) || 0;
      const expiredBuffNames = Array.isArray(out.expiredBuffNames) ? out.expiredBuffNames : [];

      const summaryParts = [];
      const totalReadyShort = (character.tomeOfBattle?.readiedManeuvers || []).filter(m => !m.expended).length;
      if (refreshedManeuvers > 0 || reReadiedCount > 0) {
        summaryParts.push(`${refreshedManeuvers + reReadiedCount} maneuvers recovered / readied`);
      } else {
        summaryParts.push(`${totalReadyShort} maneuvers ready for combat`);
      }
      if (nonlethalHealed > 0) summaryParts.push(`Healed ${nonlethalHealed} Nonlethal HP`);
      if (downgradedExhausted) summaryParts.push("Exhausted downgraded to Fatigued");
      if (expiredBuffs > 0) {
        const namesLabel = expiredBuffNames.length <= 3 ? ` (${expiredBuffNames.join(", ")})` : "";
        summaryParts.push(`${expiredBuffs} buff(s) expired${namesLabel}`);
      }
      summaryParts.push("Encounter round reset");

      showDiceTopToast({
        icon: "☕",
        title: `${minutes >= 60 ? "1-Hour Short Rest" : "5-Min Quick Recovery"} Complete`,
        breakdown: summaryParts.join(" • "),
        total: "Maneuvers Ready"
      }, { stack: false, autoDismiss: true, dismissMs: 4500 });
    }

    // Global window mappings
    window.performRest = performRest;
    window.rest = performRest;
    window.performLongRest = performLongRest;
    window.longRest = performLongRest;
    window.executeShortRest = executeShortRest;
    window.executeLongRest = executeLongRest;

    let currentBuffModalMode = 'buff'; // 'buff' | 'debuff'
    let currentBuffModalTab = 'spotlight'; // 'spotlight' | 'manual'
    let currentBuffModalChildren = [];
    let _selectedSpotlightV2Entry = null;
    let _selectedSpotlightEnergy = 'Fire';
    let _buffSpotlightResults = [];
    let _buffSpotlightActiveIdx = 0;
    let _buffModalStatRows = [];
    let _buffModalV2RuleFlags = {};
    let _buffManualEdited = false;

    // Close Spotlight dropdown when clicking outside the Spotlight box
    if (typeof document !== 'undefined' && !window._buffSpotlightOutsideClickBound) {
      window._buffSpotlightOutsideClickBound = true;
      document.addEventListener('mousedown', (ev) => {
        if (!window._modalsMounted) return;
        const box = document.getElementById('buff-rule-master-box');
        const dd = document.getElementById('buff-spotlight-dropdown');
        if (dd && !dd.classList.contains('hidden') && box && !box.contains(ev.target)) {
          dd.classList.add('hidden');
        }
      });
    }

    // 3 Compact Quick-Pick Examples per mode
    const BUFF_QUICK_PICKS = [
      { label: '⚡ Haste', query: 'Haste' },
      { label: '✨ Shield of Faith', query: 'Shield of Faith' },
      { label: '🐂 Bull\'s Strength', query: "Bull's Strength" }
    ];

    const DEBUFF_QUICK_PICKS = [
      { label: '🤢 Sickened', query: 'Sickened' },
      { label: '😱 Shaken', query: 'Shaken' },
      { label: '😫 Fatigued', query: 'Fatigued' }
    ];

    const BUFF_V2_TARGET_GROUPS = [
      {
        group: 'Abilities',
        options: [
          { value: 'ability.str', label: 'STR (Strength)' },
          { value: 'ability.dex', label: 'DEX (Dexterity)' },
          { value: 'ability.con', label: 'CON (Constitution)' },
          { value: 'ability.int', label: 'INT (Intelligence)' },
          { value: 'ability.wis', label: 'WIS (Wisdom)' },
          { value: 'ability.cha', label: 'CHA (Charisma)' }
        ]
      },
      {
        group: 'Armor Class (AC)',
        options: [
          { value: 'ac.total', label: 'AC (Total)' },
          { value: 'ac.armor', label: 'Armor AC' },
          { value: 'ac.shield', label: 'Shield AC' },
          { value: 'ac.natural', label: 'Natural Armor AC' },
          { value: 'ac.deflection', label: 'Deflection AC' },
          { value: 'ac.dodge', label: 'Dodge AC' },
          { value: 'ac.touch', label: 'Touch AC' },
          { value: 'ac.flatFooted', label: 'Flat-Footed AC' }
        ]
      },
      {
        group: 'Attack & Damage',
        options: [
          { value: 'attack.all', label: 'All Attacks' },
          { value: 'attack.melee', label: 'Melee Attack' },
          { value: 'attack.ranged', label: 'Ranged Attack' },
          { value: 'damage.weapon', label: 'All Weapon Damage' },
          { value: 'damage.melee', label: 'Melee Damage' },
          { value: 'damage.ranged', label: 'Ranged Damage' }
        ]
      },
      {
        group: 'Saving Throws',
        options: [
          { value: 'save.all', label: 'All Saving Throws' },
          { value: 'save.fort', label: 'Fortitude Save' },
          { value: 'save.ref', label: 'Reflex Save' },
          { value: 'save.will', label: 'Will Save' }
        ]
      },
      {
        group: 'Movement, Init & Caster',
        options: [
          { value: 'initiative', label: 'Initiative' },
          { value: 'speed.land', label: 'Land Speed (ft)' },
          { value: 'speed.fly', label: 'Fly Speed (ft)' },
          { value: 'casterLevel', label: 'Caster Level (CL)' },
          { value: 'hp.temp', label: 'Temporary HP' }
        ]
      },
      {
        group: 'Skills',
        options: [
          { value: 'skill.all', label: 'All Skills' },
          { value: 'skill.concentration', label: 'Skill: Concentration' },
          { value: 'skill.spot', label: 'Skill: Spot' },
          { value: 'skill.listen', label: 'Skill: Listen' },
          { value: 'skill.hide', label: 'Skill: Hide' },
          { value: 'skill.move_silently', label: 'Skill: Move Silently' },
          { value: 'skill.tumble', label: 'Skill: Tumble' },
          { value: 'skill.search', label: 'Skill: Search' },
          { value: 'skill.spellcraft', label: 'Skill: Spellcraft' },
          { value: 'skill.umd', label: 'Skill: Use Magic Device' },
          { value: 'skill.intimidate', label: 'Skill: Intimidate' },
          { value: 'skill.diplomacy', label: 'Skill: Diplomacy' },
          { value: 'skill.bluff', label: 'Skill: Bluff' },
          { value: 'skill.balance', label: 'Skill: Balance' },
          { value: 'skill.jump', label: 'Skill: Jump' },
          { value: 'skill.climb', label: 'Skill: Climb' },
          { value: 'skill.swim', label: 'Skill: Swim' }
        ]
      }
    ];

    const BUFF_V2_TARGET_GROUPS_PF1 = [
      BUFF_V2_TARGET_GROUPS[0],
      BUFF_V2_TARGET_GROUPS[1],
      {
        group: 'Attack, Damage & Maneuvers',
        options: [
          ...BUFF_V2_TARGET_GROUPS[2].options,
          { value: 'cmb', label: 'CMB (Combat Maneuver Bonus)' },
          { value: 'cmd', label: 'CMD (Combat Maneuver Defense)' },
          { value: 'cmd.flatFooted', label: 'CMD (Flat-Footed)' }
        ]
      },
      BUFF_V2_TARGET_GROUPS[3],
      {
        group: 'Movement, Init & Caster',
        options: [
          ...BUFF_V2_TARGET_GROUPS[4].options,
          { value: 'concentration', label: 'Concentration Checks' }
        ]
      },
      {
        group: 'Skills',
        options: [
          { value: 'skill.all', label: 'All Skills' },
          { value: 'skill.perception', label: 'Skill: Perception' },
          { value: 'skill.stealth', label: 'Skill: Stealth' },
          { value: 'skill.acrobatics', label: 'Skill: Acrobatics' },
          { value: 'skill.spellcraft', label: 'Skill: Spellcraft' },
          { value: 'skill.use_magic_device', label: 'Skill: Use Magic Device' },
          { value: 'skill.fly', label: 'Skill: Fly' },
          { value: 'skill.intimidate', label: 'Skill: Intimidate' },
          { value: 'skill.diplomacy', label: 'Skill: Diplomacy' },
          { value: 'skill.bluff', label: 'Skill: Bluff' },
          { value: 'skill.sense_motive', label: 'Skill: Sense Motive' },
          { value: 'skill.climb', label: 'Skill: Climb' },
          { value: 'skill.swim', label: 'Skill: Swim' },
          { value: 'skill.disable_device', label: 'Skill: Disable Device' },
          { value: 'skill.escape_artist', label: 'Skill: Escape Artist' },
          { value: 'skill.linguistics', label: 'Skill: Linguistics' },
          { value: 'skill.survival', label: 'Skill: Survival' }
        ]
      }
    ];

    const BUFF_V2_BONUS_TYPES = [
      { value: 'enhancement', label: 'Enhancement' },
      { value: 'morale', label: 'Morale' },
      { value: 'luck', label: 'Luck' },
      { value: 'sacred', label: 'Sacred' },
      { value: 'profane', label: 'Profane' },
      { value: 'competence', label: 'Competence' },
      { value: 'insight', label: 'Insight' },
      { value: 'resistance', label: 'Resistance' },
      { value: 'armor', label: 'Armor' },
      { value: 'shield', label: 'Shield' },
      { value: 'deflection', label: 'Deflection' },
      { value: 'natural_enhancement', label: 'Natural Armor' },
      { value: 'dodge', label: 'Dodge (Stacks)' },
      { value: 'size', label: 'Size' },
      { value: 'racial', label: 'Racial' },
      { value: 'circumstance', label: 'Circumstance' },
      { value: 'alchemical', label: 'Alchemical' },
      { value: 'penalty', label: 'Penalty' },
      { value: 'untyped', label: 'Untyped (Stacks)' }
    ];

    const BUFF_V2_BONUS_TYPES_PF1 = [
      ...BUFF_V2_BONUS_TYPES.slice(0, -2),
      { value: 'trait', label: 'Trait' },
      ...BUFF_V2_BONUS_TYPES.slice(-2)
    ];

    const BUFF_V2_BOOLEAN_FLAGS = [
      { key: 'extraAttackFullAttack', label: '⚡ Extra Attack (Haste)', mode: 'buff' },
      { key: 'babEqualsLevel', label: '⚔️ BAB = Character Level', mode: 'buff' },
      { key: 'keen', label: '🗡️ Keen (2x Crit Range)', mode: 'buff' },
      { key: 'freedomOfMovement', label: '🕊️ Freedom of Movement', mode: 'buff' },
      { key: 'trueSeeing', label: '👁️ True Seeing', mode: 'buff' },
      { key: 'negatesConcealment', label: '🎯 Ignores Concealment', mode: 'buff' },
      { key: 'loseDexToAC', label: '⚠️ Lose DEX to AC', mode: 'debuff' },
      { key: 'effectiveDexZero', label: '🥶 Effective DEX 0 (Helpless)', mode: 'debuff' },
      { key: 'halfSpeed', label: '🥾 Half Speed', mode: 'debuff' }
    ];

    async function searchBuffSpotlightCandidates(rawQuery, isDebuffMode = false) {
      const q = String(rawQuery || '').trim().toLowerCase();
      if (window.SrdCompendium && (typeof window.SrdCompendium.initForRuleset === 'function' || typeof window.SrdCompendium.init === 'function')) {
        try {
          const rsId = (window.RulesetRegistry && typeof window.RulesetRegistry.resolveEntityRuleset === 'function'
            ? window.RulesetRegistry.resolveEntityRuleset(character, { allowLegacyDefault: true })
            : null) || 'dnd35';
          if (typeof window.SrdCompendium.initForRuleset === 'function') {
            await window.SrdCompendium.initForRuleset(rsId);
          } else {
            await window.SrdCompendium.init();
          }
          // Conditions, buffs and spells from every chunk that holds them (index-driven; matches the list below).
          await window.SrdCompendium.ensureTypesLoaded(['Condition', 'Buff', 'Spell']);
        } catch (e) { reportError('char_inventory:searchBuffSpotlightCandidates', e); }
      }

      const cl = Math.max(1, Number(character?.level) || 6);
      const results = [];
      const seenKeys = new Set();

      const addCandidate = (entry, kindLabel, scoreBoost = 0) => {
        if (!entry || !entry.name) return;
        const nLower = String(entry.name).toLowerCase().trim();
        const key = `${String(entry.type || kindLabel).toLowerCase()}:${nLower}`;
        if (seenKeys.has(key)) return;

        let score = scoreBoost;
        if (q) {
          const hay = `${nLower} ${String(entry.category || '').toLowerCase()} ${String(entry.shortDescription || entry.benefit || entry.description || '').toLowerCase()}`;
          if (nLower === q) score += 1000;
          else if (nLower.startsWith(q)) score += 650 - Math.min(80, nLower.length);
          else if (nLower.includes(q)) score += 400 - Math.min(80, nLower.indexOf(q));
          else if (hay.includes(q)) score += 150;
          else return;
        } else {
          score += 100;
        }

        seenKeys.add(key);
        results.push({ entry, kindLabel, score });
      };

      // 1. Scan Character Custom Entries, Custom DB (`masterDb`) & Splatbook Buff Spells (Strictly filtered by Buff vs Debuff mode)
      const ceBuffs = (typeof character !== 'undefined' && character && character.customEntries && typeof character.customEntries === 'object' && !Array.isArray(character.customEntries))
        ? Object.values(character.customEntries)
        : [];
      const customList = [
        ...ceBuffs,
        ...(typeof masterDb !== 'undefined' && Array.isArray(masterDb) ? masterDb : []),
        ...(typeof RuleEngine !== 'undefined' && Array.isArray(RuleEngine.SPLATBOOK_BUFF_SPELLS) ? RuleEngine.SPLATBOOK_BUFF_SPELLS : [])
      ];
      customList.forEach(item => {
        if (!item || !item.name || String(item.name).startsWith('↳')) return;
        const tLower = String(item.type || '').toLowerCase();
        const catLower = String(item.category || '').toLowerCase();
        const bpLower = String(item.blueprint || '').toLowerCase();
        const isBuffLikeBp = bpLower === 'buff' || (bpLower === 'spell' && (!item.spell?.system || String(item.spell.system).toLowerCase() === 'spell'));
        if (!['condition', 'debuff', 'buff', 'spell'].includes(tLower) && !['combat condition', 'buff', 'debuff'].includes(catLower) && !isBuffLikeBp) {
          return;
        }
        const isCondOrDebuff = tLower === 'condition' || tLower === 'debuff' || String(item.buffKind || '').toLowerCase() === 'condition' || catLower === 'combat condition' || Boolean(item.isDebuff) || isPurelyNegativeV3Entry(item);
        if (isDebuffMode) {
          if (isCondOrDebuff) {
            addCandidate(item, item.source || item.type || 'Custom Debuff', 75);
          }
        } else {
          if (!isCondOrDebuff) {
            if (tLower === 'spell' || (bpLower === 'spell' && !tLower)) {
              const spec = (typeof RuleEngine !== 'undefined' && RuleEngine.resolveSpellBuffSpec)
                ? RuleEngine.resolveSpellBuffSpec(item, character, cl)
                : null;
              if (!spec || !spec.isBuffSpell) return;
            }
            addCandidate(item, item.source || item.type || 'Custom Buff', 70);
          }
        }
      });

      if (isDebuffMode && window.SrdCompendium && typeof window.SrdCompendium.getById === 'function') {
        const DEBUFF_SPELL_IDS = ['spl-bane', 'spl-doom', 'spl-crushing-despair', 'spl-slow', 'spl-bestow-curse', 'spl-ray-of-enfeeblement', 'spl-touch-of-idiocy', 'spl-mind-fog'];
        DEBUFF_SPELL_IDS.forEach(spellId => {
          const srdSpell = window.SrdCompendium.getById(spellId);
          if (srdSpell) {
            addCandidate(
              { ...srdSpell, id: 'debuff-' + srdSpell.id, type: 'Debuff', isDebuff: true },
              `SRD Debuff Spell (${srdSpell.school || 'Spell'})`,
              88
            );
          }
        });
      }

      // 2. Scan Loaded SRD Compendium (`srd_combat_rules.json` Conditions & Buffs + `srd_spells.json` Buff Spells)
      if (window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function') {
        const allLoaded = window.SrdCompendium.getAllLoaded(['Condition', 'Buff', 'Spell']);
        allLoaded.forEach(rec => {
          if (!rec || !rec.name) return;
          const rType = String(rec.type || '').toLowerCase();
          if (rType === 'condition') {
            if (isDebuffMode) {
              addCandidate(rec, 'SRD Condition', 95);
            }
          } else if (rType === 'buff') {
            const isNegBuff = isPurelyNegativeV3Entry(rec);
            if (isDebuffMode && isNegBuff) {
              addCandidate(rec, 'SRD Debuff', 90);
            } else if (!isDebuffMode && !isNegBuff) {
              addCandidate(rec, 'SRD Combat Buff', 90);
            }
          } else if (rType === 'spell') {
            if (!isDebuffMode) {
              const spec = (typeof RuleEngine !== 'undefined' && RuleEngine.resolveSpellBuffSpec)
                ? RuleEngine.resolveSpellBuffSpec(rec, character, cl)
                : null;
              if (spec && spec.isBuffSpell) {
                addCandidate(rec, `SRD Buff Spell (${rec.school || 'Buff'})`, 85);
              }
            }
          }
        });
      }

      results.sort((a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name));
      const maxLimit = q ? 30 : 80;
      return results.slice(0, maxLimit).map(r => Object.assign({}, r.entry, { _spotlightKind: r.kindLabel }));
    }

    function openAddBuffModal(opts = null) {
      if (window.CalmModals && typeof window.CalmModals.openAddBuffModal === 'function') {
        window.CalmModals.openAddBuffModal(opts);
      }
    }
    window.openAddBuffModal = openAddBuffModal;
    window.openBuffModal = openAddBuffModal;

    let _srdInitTriggeredForInventory = false;
    function _isCalmInventoryOwned() {
      return Boolean(typeof window !== 'undefined' && window.Sheet && window.Sheet.regions && window.Sheet.regions.owns('inventory'));
    }

    function _notifyCalmGearRender(onlySlots) {
      if (typeof window !== 'undefined' && window.Sheet && window.Sheet.gear && typeof window.Sheet.gear.scheduleRender === 'function') {
        window.Sheet.gear.scheduleRender(Array.isArray(onlySlots) && onlySlots.length > 0 ? { dirty: onlySlots } : undefined);
      }
    }

    // 🎒 INVENTORY, 14 BODY SLOTS & GEAR POOL (Madde 6 & 8)
    function renderInventory() {
      if (!character) return;
      if (!character.bodySlots) character.bodySlots = {};
      if (!character.gearPool) character.gearPool = [];
      _notifyCalmGearRender();
    }

    let _currentEquipSlotKey = null;

    // ====================================================
    // 👑 BODY SLOT QUICK EQUIP MODAL
    // ====================================================
    function openSlotEquipModal(slotKey) {
      if (window.CalmModals && typeof window.CalmModals.openSlotEquipModal === 'function') {
        window.CalmModals.openSlotEquipModal(slotKey);
      }
    }

    // ====================================================
    // 🐾 COMPANION GEAR & BODY SLOTS (Madde D)
    // ====================================================
    const COMPANION_SLOT_DEFS = [
      { key: 'armor', name: 'Armor / Barding', icon: '🛡️', allowed: ['Armor', 'Barding'], hint: 'Light, Medium, or Heavy armor fitted as barding' },
      { key: 'neck', name: 'Neck / Collar', icon: '📿', allowed: ['Neck', 'Wondrous'], hint: 'Amulet of Mighty Fists, Collar of Healing, Periapt' },
      { key: 'feet', name: 'Feet / Horseshoes', icon: '🐾', allowed: ['Feet', 'Boots', 'Horseshoes'], hint: 'Horseshoes of Speed, Horseshoes of a Zephyr, Boots' },
      { key: 'saddle', name: 'Saddle / Tack', icon: '🏇', allowed: ['Gear', 'Tool'], hint: 'Military Saddle, Exotic Saddle, Battle Bridle, Pack Saddle' },
      { key: 'slotless', name: 'Slotless / Pack', icon: '🎒', allowed: ['Slotless', 'Gear', 'Wondrous'], hint: 'Saddlebags, Ioun Stones, Wonder items' }
    ];

    function getActiveInventoryCompanion() {
      if (!character) return null;
      if (window.CharStore && typeof window.CharStore.getActiveCompanion === 'function') {
        return window.CharStore.getActiveCompanion(character);
      }
      const list = Array.isArray(character.companions) ? character.companions.filter(c => c && c.baseMonsterId) : [];
      if (list.length === 0) return null;
      return list.find(c => String(c.id) === String(character.activeCompanionId)) || list[0];
    }

    function getDerivedCompanionListForInventory() {
      const sheetList = window.CharStore?.getSheet?.()?.companions?.list;
      if (Array.isArray(sheetList) && sheetList.length > 0) return sheetList;
      if (window.RuleEngine && typeof window.RuleEngine.deriveCompanions === 'function') {
        return window.RuleEngine.deriveCompanions(character).list || [];
      }
      return [];
    }

    function renderCompanionGearView() {
      _notifyCalmGearRender();
    }

    function openCompanionEquipModal(slotKey) {
      if (window.CalmModals && typeof window.CalmModals.openSlotEquipModal === 'function') {
        window.CalmModals.openSlotEquipModal(slotKey, { companion: true });
      }
    }

    const LEGACY_SLOT_ALIAS_MAP_35E = Object.freeze({
      face: 'eyes',
      throat: 'neck',
      cloak: 'shoulders',
      body: 'armor',
      chest: 'torso',
      arms: 'bracers',
      wrists: 'bracers',
      hands: 'gloves',
      waist: 'belt',
      feet: 'boots'
    });

    const LEGACY_SLOT_ALIAS_MAP_PF1 = Object.freeze({
      face: 'eyes',
      throat: 'neck',
      cloak: 'shoulders',
      torso: 'chest',
      arms: 'bracers',
      wrists: 'bracers',
      hands: 'gloves',
      waist: 'belt',
      feet: 'boots'
    });

    function resolveCanonicalBodySlotKey(slotKey, doc = null) {
      if (!slotKey) return slotKey;
      const key = String(slotKey).trim();
      const targetDoc = doc || (typeof window !== 'undefined' && window.CharStore && typeof window.CharStore.getDoc === 'function' ? window.CharStore.getDoc() : null) || (typeof character !== 'undefined' ? character : null);
      const rs = (targetDoc && typeof window !== 'undefined' && window.RuleEngine && typeof window.RuleEngine.getActiveRuleset === 'function')
        ? window.RuleEngine.getActiveRuleset(targetDoc, { allowNull: true })
        : null;
      const has14Slots = Boolean((rs && Array.isArray(rs.bodySlots) && rs.bodySlots.length === 14) || String(targetDoc?.ruleset || '').toLowerCase() === 'pf1');
      const map = has14Slots ? LEGACY_SLOT_ALIAS_MAP_PF1 : LEGACY_SLOT_ALIAS_MAP_35E;
      return map[key] || key;
    }

    function syncInventoryStore() {
      if (typeof window !== 'undefined' && window.CharStore && typeof character !== 'undefined' && character && window.CharStore.getDoc() !== character) {
        window.CharStore._syncExternalCharacterRef(character);
      }
    }

    function equipItemToCompanion(itemId, slotKey) {
      const activeComp = getActiveInventoryCompanion();
      if (!character || !activeComp) return;
      syncInventoryStore();
      window.CharStore.dispatch({
        type: 'inventory/equipCompanionItem',
        payload: { compId: activeComp.id, poolItemId: itemId, slotKey },
        meta: { label: `Equip Companion Item (${slotKey})` }
      });
      const out = window.CharStore.getLastOutcome();
      if (!out || out.status === 'not_found') {
        showToast('Item not found in Gear Pool.', 'error', { wrap: true });
        return;
      }
      renderAll({ skipRecompute: true });
      showDiceTopToast({
        icon: '🐾',
        title: 'Companion Item Equipped',
        breakdown: `${out.itemName} equipped in ${slotKey}.`,
        total: 'Equipped'
      });
    }

    function unequipCompanionSlot(slotKey) {
      const activeComp = getActiveInventoryCompanion();
      if (!character || !activeComp || !activeComp.gear) return;
      syncInventoryStore();
      window.CharStore.dispatch({
        type: 'inventory/unequipCompanionSlot',
        payload: { compId: activeComp.id, slotKey },
        meta: { label: `Unequip Companion Slot (${slotKey})` }
      });
      const out = window.CharStore.getLastOutcome();
      if (!out || out.status === 'empty_slot') return;
      renderAll({ skipRecompute: true });
      showDiceTopToast({
        icon: '🐾',
        title: 'Companion Item Unequipped',
        breakdown: `${out.itemName} returned to Gear Pool.`,
        total: 'Unequipped'
      });
    }

    // Attach to global window
    window.equipItemToCompanion = equipItemToCompanion;
    window.unequipCompanionSlot = unequipCompanionSlot;


    function toggleSlotActive(slotKey) {
      syncInventoryStore();
      const activeDoc = (typeof window !== 'undefined' && window.CharStore && typeof window.CharStore.getDoc === 'function' && window.CharStore.getDoc()) || character;
      const canonKey = resolveCanonicalBodySlotKey(slotKey, activeDoc);
      if (activeDoc?.bodySlots?.[canonKey]) {
        if (canonKey === 'offHand' && !activeDoc.bodySlots.offHand.active) {
          const mh = activeDoc.bodySlots.mainHand;
          const isDouble = mh && RuleEngine.isDoubleWeapon && RuleEngine.isDoubleWeapon(mh);
          if (mh && mh.name && mh.name !== '-' && RuleEngine.isTwoHandedWeapon(mh) && !isDouble && !RuleEngine.hasOversizedWeaponFeat(activeDoc)) {
            if (typeof showDiceTopToast === 'function') {
              showDiceTopToast({
                title: 'Two-Handed Weapon Restriction',
                breakdown: `Main-hand "${mh.name}" is a two-handed weapon. Off-hand cannot be activated.`,
                icon: '⚠️'
              });
            } else if (typeof showToast === 'function') {
              showToast(`Main-hand "${mh.name}" is Two-Handed! Off-hand cannot be activated without Monkey Grip.`, 'warning', { wrap: true });
            }
            return;
          }
        }
        window.CharStore.dispatch({
          type: 'inventory/toggleSlotActive',
          payload: { slotKey: canonKey },
          meta: { label: `Toggle Body Slot (${canonKey})` }
        });
        const regions = window.Sheet && window.Sheet.regions;
        const calmOwnsInv = Boolean(regions && typeof regions.owns === 'function' && regions.owns('inventory'));
        const calmOwnsCombat = Boolean(regions && typeof regions.owns === 'function' && regions.owns('combat'));
        if (calmOwnsInv) {
          if (!calmOwnsCombat) {
            try { renderWeaponSetsUI(); } catch (e) { reportError('char_inventory:toggleSlotActive:sets', e); }
            try { recalculateOffense(); } catch (e) { reportError('char_inventory:toggleSlotActive:offense', e); }
          }
          if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
            window.Sheet.bus.emit(['inventory', 'abilities', 'defense', 'saves', 'combat', 'effects'], { source: 'inventory:toggleSlotActive', slotKey: canonKey });
          }
        } else {
          try { renderWeaponSetsUI(); } catch (e) { reportError('char_inventory:toggleSlotActive:sets', e); }
          try { recalculateOffense(); } catch (e) { reportError('char_inventory:toggleSlotActive:offense', e); }
          renderAll({ skipRecompute: true });
        }
      }
    }

    function unequipSlot(slotKey, silent = false) {
      syncInventoryStore();
      const activeDoc = (typeof window !== 'undefined' && window.CharStore && typeof window.CharStore.getDoc === 'function' && window.CharStore.getDoc()) || character;
      const canonKey = resolveCanonicalBodySlotKey(slotKey, activeDoc);
      const slot = activeDoc?.bodySlots?.[canonKey];
      if (!slot || slot.name === '-') return;
      const slotName = slot.name;
      window.CharStore.dispatch({
        type: 'inventory/unequipSlot',
        payload: { slotKey: canonKey },
        meta: { label: `Unequip ${slotName}` }
      });
      try { if (typeof syncAutomatedCombatPins === 'function') syncAutomatedCombatPins(character); } catch (e) { reportError('char_inventory:unequipSlot', e); }
      try { if (typeof ensureActiveModifiersPool === 'function') ensureActiveModifiersPool(); } catch (e) { reportError('char_inventory:unequipSlot', e); }
      try { renderWeaponSetsUI(); } catch (e) { reportError('char_inventory:unequipSlot', e); }
      try { recalculateOffense(); } catch (e) { reportError('char_inventory:unequipSlot', e); }
      renderAll({ skipRecompute: true });
      if (!silent && typeof showDiceTopToast === 'function') {
        const slotDef = BODY_SLOT_DEFS.find(d => d.key === canonKey);
        showDiceTopToast({
          title: 'Item Unequipped',
          breakdown: `"${slotName}" (${slotDef?.trName || canonKey}) unequipped and returned to backpack.`,
          icon: '📦'
        });
      }
    }

    // Hydrate missing V2 weapon/armor/shield stats on pool or slot items from SRD Compendium & ItemAssembler
    function _stripRedundantChassisKeenEffects(effects, enhancements) {
      if (!Array.isArray(effects) || effects.length === 0) return Array.isArray(effects) ? effects : [];
      const hasEnhKeen = Array.isArray(enhancements) && enhancements.some(e => {
        const s = String((e && typeof e === 'object') ? (e.id || e.name || '') : (e || '')).trim();
        return /^(?:enh-)?keen$/i.test(s);
      });
      if (!hasEnhKeen) return effects;
      return effects.filter(b => {
        if (!b || b.type !== 'effect') return true;
        const ek = String(b.effectKind || '').toLowerCase();
        if (ek === 'ruleswitch' && String(b.flag || '').toLowerCase() === 'keen') return false;
        if (ek === 'rule' && /^doubles weapon critical threat range$/i.test(String(b.text || b.label || '').trim())) return false;
        return true;
      });
    }

    function hydrateGearItemStats(item) {
      if (!item || typeof item !== 'object' || !item.name || item.name === '-') return item;
      const cat = (item.category && item.category !== 'Other')
        ? item.category
        : (typeof mapEntryToGearCategory === 'function' ? mapEntryToGearCategory(item) : (item.type || 'Other'));

      const isWeapon = cat === 'Weapon' || item.type === 'Weapon';
      const isArmorOrShield = cat === 'Armor' || cat === 'Shield' || item.type === 'Armor' || item.type === 'Shield';

      const isCrafterOwned = Boolean(item._crafterOverride || item.customEntryId || /^crafted_/i.test(String(item.id || '')));
      if (isCrafterOwned && item.customEntryId) {
        const activeDoc = (window.CharStore && typeof window.CharStore.getDoc === 'function' && window.CharStore.getDoc()) || (typeof character !== 'undefined' ? character : null);
        const ce = activeDoc && activeDoc.customEntries && typeof activeDoc.customEntries === 'object' && !Array.isArray(activeDoc.customEntries)
          ? activeDoc.customEntries[item.customEntryId]
          : null;
        if (ce && typeof ce === 'object') {
          const authEnhs = ce.enhancements !== undefined ? ce.enhancements : item.enhancements;
          if (ce.weapon && typeof ce.weapon === 'object') {
            item.weapon = JSON.parse(JSON.stringify(ce.weapon));
            if (ce.weapon.damageDice !== undefined) item.dice = ce.weapon.damageDice;
            if (ce.weapon.dmgType !== undefined) item.dmgType = ce.weapon.dmgType;
            if (ce.weapon.baseCritRange !== undefined) item.critMin = ce.weapon.baseCritRange;
            if (ce.weapon.effectiveCritRange !== undefined) item.critRange = ce.weapon.effectiveCritRange;
            if (ce.weapon.critMultiplier !== undefined) item.critMult = ce.weapon.critMultiplier;
            if (ce.weapon.handedness !== undefined) item.handedness = ce.weapon.handedness;
          }
          if (ce.armor && typeof ce.armor === 'object') {
            item.armor = JSON.parse(JSON.stringify(ce.armor));
          }
          if (Array.isArray(ce.effects)) {
            item.effects = _stripRedundantChassisKeenEffects(JSON.parse(JSON.stringify(ce.effects)), authEnhs);
          }
          if (Array.isArray(ce.powers)) item.powers = JSON.parse(JSON.stringify(ce.powers));
          if (Array.isArray(ce.modes)) item.modes = JSON.parse(JSON.stringify(ce.modes));
          if (Array.isArray(ce.choices)) item.choices = JSON.parse(JSON.stringify(ce.choices));
          if (Array.isArray(ce.enhancements)) item.enhancements = ce.enhancements.slice();
          if (ce.enhancementBonus !== undefined) item.enhancementBonus = Number(ce.enhancementBonus) || 0;
          if (ce.material !== undefined) item.material = ce.material;
          if (Array.isArray(ce.tacticalBadges)) item.tacticalBadges = JSON.parse(JSON.stringify(ce.tacticalBadges));
          if (ce.text !== undefined) item.text = ce.text;
          if (ce.gpValue !== undefined) {
            item.gpValue = ce.gpValue;
            item.cost = Number(ce.gpValue) || item.cost;
            item.priceGp = Number(ce.gpValue) || item.priceGp;
          }
          if (ce.ruleFlags && typeof ce.ruleFlags === 'object') {
            item.ruleFlags = Object.assign({}, item.ruleFlags || {}, JSON.parse(JSON.stringify(ce.ruleFlags)));
          }
          item._statsHydrated = true;
          return item;
        }
      }
      const isStubWeaponFallback = !isCrafterOwned && isWeapon && !item._statsHydrated && (
        ((item.weapon?.damageDice || item.dice) === '1d8' && (!item.critMin || item.critMin === 20) && (!item.critMult || item.critMult === 2) && (!Array.isArray(item.enhancements) || item.enhancements.length === 0)) ||
        !(item.weapon?.handedness || item.handedness)
      );
      const hasWeaponRoll = Array.isArray(item.effects) && item.effects.some(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage') && e.dice);
      const missingWeaponStats = isWeapon && (
        (!item.weapon?.damageDice && !item.dice && !hasWeaponRoll) ||
        (!item.weapon?.effectiveCritRange && !item.weapon?.baseCritRange && !item.critMin && !item.critRange && !item.weaponMeta?.critMin) ||
        isStubWeaponFallback
      );
      const hasEffectAc = Array.isArray(item.effects) && item.effects.some(e => e && e.type === 'stat' && Array.isArray(e.targets) && e.targets.some(t => t === 'ac.armor' || t === 'ac.shield' || t === 'ac'));
      const missingArmorStats = isArmorOrShield && (
        (item.armor?.armorBonus === undefined || item.armor?.armorBonus === null) &&
        (item.acBonus === undefined || item.acBonus === null) &&
        !hasEffectAc
      );
      const missingArmorMeta = (cat === 'Armor' || item.type === 'Armor') && item.armor?.maxDex === undefined && item.maxDex === undefined && !item.armorMeta;

      if (isArmorOrShield) {
        if (item.ruleFlags && item.ruleFlags.bypassDR) {
          delete item.ruleFlags.bypassDR;
        }
        if (Array.isArray(item.tacticalBadges)) {
          item.tacticalBadges = item.tacticalBadges.filter(tb => {
            if (!tb) return false;
            const lbl = typeof tb === 'string' ? tb : (tb.label || tb.name || '');
            return !((typeof tb === 'object' && tb.id === 'bypass-dr') || /^(?:dr\s*bypass|bypass\s*dr)\b/i.test(lbl.trim()));
          });
        }
      }

      if (!missingWeaponStats && !missingArmorStats && !missingArmorMeta && item._statsHydrated) {
        return item;
      }

      let ref = null;
      let fromAssembler = false;
      const srdReady = Boolean(window.SrdCompendium && typeof window.SrdCompendium.isReady === 'function' && window.SrdCompendium.isReady());

      const hasValidStats = (cand) => {
        if (!cand || typeof cand !== 'object') return false;
        if (isWeapon) {
          return Boolean(cand.weapon?.damageDice || cand.dice || cand.damage) ||
            (Array.isArray(cand.effects) && cand.effects.some(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage') && e.dice));
        }
        if (isArmorOrShield) {
          return (cand.armor?.armorBonus !== undefined && cand.armor?.armorBonus !== null) ||
            (cand.acBonus !== undefined && cand.acBonus !== null) ||
            (Array.isArray(cand.effects) && cand.effects.some(e => e && e.type === 'stat' && Array.isArray(e.targets) && e.targets.some(t => t === 'ac.armor' || t === 'ac.shield' || t === 'ac')));
        }
        return true;
      };

      // 1. Try ItemAssembler first for composite/forged items (e.g. "Adamantine Breastplate", "+5 Speed Dire Flail")
      if (window.ItemAssembler && srdReady) {
        try {
          if (item.baseItemId && !String(item.baseItemId).startsWith('mi-') && typeof window.ItemAssembler.assemble === 'function' &&
              (item.enhancementBonus > 0 || item.material || (Array.isArray(item.enhancements) && item.enhancements.length > 0))) {
            const assembled = window.ItemAssembler.assemble({
              baseItemId: item.baseItemId,
              material: item.material,
              enhancementBonus: item.enhancementBonus,
              enhancements: item.enhancements
            });
            if (hasValidStats(assembled)) {
              ref = assembled;
              fromAssembler = true;
            }
          }
          if (!ref && typeof window.ItemAssembler.parseNaturalLanguageItem === 'function') {
            const parsedAssembled = window.ItemAssembler.parseNaturalLanguageItem(item.name);
            if (hasValidStats(parsedAssembled)) {
              ref = parsedAssembled;
              fromAssembler = true;
            }
          }
        } catch (e) { reportError('char_inventory:hasValidStats', e); }
      }

      // 2. Try SrdCompendium direct ID or Name lookup
      if (!ref && window.SrdCompendium) {
        if (item.baseItemId || item.id) {
          const byIdCand = window.SrdCompendium.getById(item.baseItemId || item.id);
          if (hasValidStats(byIdCand)) ref = byIdCand;
        }
        if (!ref && typeof window.SrdCompendium.getByName === 'function') {
          const byNameCand = window.SrdCompendium.getByName(item.masterDbName || item.name);
          if (hasValidStats(byNameCand)) ref = byNameCand;
        }
      }

      // 3. Try Master DB
      if (!ref && typeof findMasterItem === 'function') {
        const masterCand = findMasterItem(item.masterDbName || item.name);
        if (hasValidStats(masterCand)) ref = masterCand;
      }

      if (ref) {
        const allowOverwrite = !isCrafterOwned && (fromAssembler || isStubWeaponFallback);
        item.schemaVersion = 3;
        if ((!item.baseItemId || String(item.baseItemId).startsWith('mi-')) && (ref.baseItemId || ref.id)) {
          item.baseItemId = ref.baseItemId || ref.id;
        }
        if ((allowOverwrite || !item.weapon) && ref.weapon && typeof ref.weapon === 'object') {
          item.weapon = JSON.parse(JSON.stringify(ref.weapon));
        }
        if ((allowOverwrite || !item.armor) && ref.armor && typeof ref.armor === 'object') {
          item.armor = JSON.parse(JSON.stringify(ref.armor));
        }
        if ((allowOverwrite || !Array.isArray(item.effects) || item.effects.length === 0) && Array.isArray(ref.effects) && ref.effects.length > 0) {
          item.effects = JSON.parse(JSON.stringify(ref.effects));
        }
        if ((allowOverwrite || !item.ruleFlags || Object.keys(item.ruleFlags).length === 0) && ref.ruleFlags) {
          item.ruleFlags = JSON.parse(JSON.stringify(ref.ruleFlags));
        }
        if ((allowOverwrite || !Array.isArray(item.tacticalBadges) || item.tacticalBadges.length === 0) && Array.isArray(ref.tacticalBadges) && ref.tacticalBadges.length > 0) {
          item.tacticalBadges = JSON.parse(JSON.stringify(ref.tacticalBadges));
        }
        const refRollEff = Array.isArray(ref.effects) ? ref.effects.find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage') && e.dice) : null;
        if ((allowOverwrite || !item.dice) && (ref.weapon?.damageDice || ref.dice || ref.damage || refRollEff?.dice)) {
          item.dice = ref.weapon?.damageDice || ref.dice || ref.damage || refRollEff.dice;
        }
        if ((allowOverwrite || !item.dmgType) && (ref.weapon?.dmgType || ref.dmgType || refRollEff?.dmgType)) {
          item.dmgType = ref.weapon?.dmgType || ref.dmgType || refRollEff.dmgType;
        }
        const refCritMin = ref.weapon?.effectiveCritRange || ref.weapon?.baseCritRange || ref.critRange || ref.critMin || ref.weaponMeta?.critMin;
        if ((allowOverwrite || (!item.critMin && !item.critRange)) && refCritMin) {
          item.critMin = refCritMin;
          item.critRange = refCritMin;
        }
        const refCritMult = ref.weapon?.critMultiplier || ref.critMult || ref.weaponMeta?.critMult;
        if ((allowOverwrite || !item.critMult) && refCritMult) {
          item.critMult = refCritMult;
        }
        const refHanded = ref.weapon?.handedness || ref.handedness || ref.weaponMeta?.handedness;
        if ((allowOverwrite || !item.handedness) && refHanded) {
          item.handedness = refHanded;
        }
        const refAcEff = Array.isArray(ref.effects) ? ref.effects.find(e => e && e.type === 'stat' && Array.isArray(e.targets) && e.targets.some(t => t === 'ac.armor' || t === 'ac.shield' || t === 'ac')) : null;
        const refAcVal = ref.armor?.armorBonus !== undefined
          ? (Number(ref.armor.armorBonus) + (Number(ref.armor.enhancementBonus ?? ref.enhancementBonus) || 0))
          : (ref.acBonus !== undefined ? ref.acBonus : (refAcEff ? Number(refAcEff.value ?? refAcEff.val) : undefined));
        if ((allowOverwrite || item.acBonus === undefined) && refAcVal !== undefined) {
          item.acBonus = refAcVal;
        }
        const refMaxDex = ref.armor?.maxDex !== undefined ? ref.armor.maxDex : (ref.maxDex !== undefined ? ref.maxDex : ref.armorMeta?.maxDex);
        if ((allowOverwrite || item.maxDex === undefined) && refMaxDex !== undefined) {
          item.maxDex = refMaxDex;
        }
        const refAcp = ref.armor?.armorCheckPenalty !== undefined ? ref.armor.armorCheckPenalty : (ref.checkPenalty !== undefined ? ref.checkPenalty : ref.armorMeta?.acp);
        if ((allowOverwrite || item.checkPenalty === undefined) && refAcp !== undefined) {
          item.checkPenalty = refAcp;
        }
        const refAsf = ref.armor?.arcaneSpellFailure !== undefined ? ref.armor.arcaneSpellFailure : (ref.spellFailure !== undefined ? ref.spellFailure : ref.armorMeta?.asf);
        if ((allowOverwrite || item.spellFailure === undefined) && refAsf !== undefined) {
          item.spellFailure = refAsf;
        }
        if ((allowOverwrite || !item.enhancementBonus) && ref.enhancementBonus) {
          item.enhancementBonus = ref.enhancementBonus;
        }
        if (allowOverwrite && isWeapon) {
          if (item.handedness && String(item.handedness).toLowerCase().includes('light')) {
            item.isLight = true;
          }
        }
        if (!item.material && ref.material) {
          item.material = ref.material;
        }
        if (!item.proficiency && (ref.proficiency || ref.weaponMeta?.proficiency)) {
          item.proficiency = ref.proficiency || ref.weaponMeta?.proficiency;
        }
        if (!item.weaponMeta && ref.weaponMeta) {
          item.weaponMeta = JSON.parse(JSON.stringify(ref.weaponMeta));
        }
        if (!item.armorMeta && ref.armorMeta) {
          item.armorMeta = JSON.parse(JSON.stringify(ref.armorMeta));
        }
        if (!item.armorCategory && (ref.armorCategory || ref.armorMeta?.category)) {
          item.armorCategory = ref.armorCategory || ref.armorMeta?.category;
        }
      }

      if (isArmorOrShield) {
        if (item.ruleFlags && item.ruleFlags.bypassDR) {
          delete item.ruleFlags.bypassDR;
        }
        if (Array.isArray(item.tacticalBadges)) {
          item.tacticalBadges = item.tacticalBadges.filter(tb => {
            if (!tb) return false;
            const lbl = typeof tb === 'string' ? tb : (tb.label || tb.name || '');
            return !((typeof tb === 'object' && tb.id === 'bypass-dr') || /^(?:dr\s*bypass|bypass\s*dr)\b/i.test(lbl.trim()));
          });
        }
      } else if (isWeapon && item.ruleFlags && Array.isArray(item.ruleFlags.bypassDR) && item.ruleFlags.bypassDR.length > 0 && Array.isArray(item.tacticalBadges)) {
        item.tacticalBadges = item.tacticalBadges.filter(tb => {
          if (!tb) return false;
          const lbl = typeof tb === 'string' ? tb : (tb.label || tb.name || '');
          return !((typeof tb === 'object' && tb.id === 'bypass-dr') || /^(?:dr\s*bypass|bypass\s*dr)\b/i.test(lbl.trim()));
        });
      }

      if (srdReady) {
        item._statsHydrated = true;
      }
      return item;
    }

    function getEquipmentProficiencyWarning(item) {
      if (!item || typeof item !== 'object' || !item.name || item.name === '-' || typeof RuleEngine === 'undefined' || typeof character === 'undefined' || !character) {
        return null;
      }
      hydrateGearItemStats(item);
      const cat = (item.category && item.category !== 'Other')
        ? item.category
        : (typeof mapEntryToGearCategory === 'function' ? mapEntryToGearCategory(item) : (item.type || 'Other'));
      const isWeapon = cat === 'Weapon' || item.type === 'Weapon';
      const isArmor = cat === 'Armor' || item.type === 'Armor';
      const isShield = cat === 'Shield' || item.type === 'Shield';

      if (isWeapon && typeof RuleEngine.isProficientWithWeapon === 'function') {
        if (!RuleEngine.isProficientWithWeapon(character, item)) {
          const isExotic = RuleEngine.isExoticWeapon && RuleEngine.isExoticWeapon(item);
          const isMartial = !isExotic && RuleEngine.isMartialWeapon && RuleEngine.isMartialWeapon(item);
          const profType = isExotic ? 'Exotic' : (isMartial ? 'Martial' : 'Simple');
          return {
            isNonProficient: true,
            category: 'Weapon',
            profType,
            shortLabel: 'Non-Proficient (-4 Atk)',
            minimalLabel: 'Non-Prof. (-4 Atk)',
            tooltip: `Non-Proficient (${profType} Weapon): -4 penalty on attack rolls per ${(typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRulesetDisplayName === 'function') ? RuleEngine.getRulesetDisplayName(character) : 'D&D 3.5e'} RAW.`
          };
        }
      } else if (isArmor && typeof RuleEngine.isProficientWithArmor === 'function') {
        if (!RuleEngine.isProficientWithArmor(character, item)) {
          const armorCat = item.effectiveArmorCategory || item.armorCategory || item.armorMeta?.category || 'Armor';
          return {
            isNonProficient: true,
            category: 'Armor',
            profType: armorCat,
            shortLabel: 'Non-Proficient (ACP to Atk)',
            minimalLabel: 'Non-Prof. (ACP)',
            tooltip: `Non-Proficient (${armorCat} Armor): Armor Check Penalty applies to attack rolls and all STR/DEX checks per ${(typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRulesetDisplayName === 'function') ? RuleEngine.getRulesetDisplayName(character) : 'D&D 3.5e'} RAW.`
          };
        }
      } else if (isShield && typeof RuleEngine.isProficientWithShield === 'function') {
        if (!RuleEngine.isProficientWithShield(character, item)) {
          const isTower = RuleEngine.isTowerShield && RuleEngine.isTowerShield(item);
          const shieldType = isTower ? 'Tower Shield' : 'Shield';
          return {
            isNonProficient: true,
            category: 'Shield',
            profType: shieldType,
            shortLabel: 'Non-Proficient (ACP to Atk)',
            minimalLabel: 'Non-Prof. (ACP)',
            tooltip: `Non-Proficient (${shieldType}): Armor Check Penalty applies to attack rolls and all STR/DEX checks per ${(typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRulesetDisplayName === 'function') ? RuleEngine.getRulesetDisplayName(character) : 'D&D 3.5e'} RAW.`
          };
        }
      }
      return null;
    }

    // One-line, generated summary for inventory rows (full rulebook text stays in item.text for the inspect view).
    function getItemShortDescription(item) {
      if (!item) return '';
      if (item.shortDescription && String(item.shortDescription).trim()) return String(item.shortDescription).trim();
      const parts = [];
      const name = String(item.name || '').trim();
      const cat = String(item.category || '');
      const dice = item.dice || (item.weapon && item.weapon.damageDice) || '';
      const critMin = Number(item.critMin || (item.weapon && item.weapon.effectiveCritRange)) || 20;
      const critMult = Number(item.critMult || (item.weapon && item.weapon.critMultiplier)) || 2;
      const critTxt = (critMin < 20 ? critMin + '-20/' : '') + 'x' + critMult;
      if (cat === 'Shield' || cat === 'Armor') {
        if (name) parts.push(name);
        const ac = Number(item.acBonus ?? (item.armor && item.armor.armorBonus));
        if (Number.isFinite(ac)) parts.push((cat === 'Shield' ? 'Shield +' : 'Armor +') + ac + ' AC');
        if (cat === 'Shield' && dice && item.canShieldBash !== false) parts.push('Bash ' + dice);
      } else if (cat === 'Weapon' && dice) {
        if (name) parts.push(name);
        parts.push(dice + ' ' + critTxt);
      } else {
        const raw = String(item.desc || item.effect || item.benefit || '').replace(/s+/g, ' ').trim();
        if (!raw) return '';
        return raw.length > 110 ? raw.slice(0, 107).replace(/s+S*$/, '') + '...' : raw;
      }
      return parts.join(' · ');
    }

    function renderGearItemStatsBadgesHtml(rawItem, options = {}) {
      if (!rawItem || typeof rawItem !== 'object' || !rawItem.name || rawItem.name === '-') return '';
      const item = Object.assign({}, rawItem);
      hydrateGearItemStats(item);

      const compact = Boolean(options.compact);
      const minimal = Boolean(options.minimal);
      const sizeCls = compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]';
      const cat = (item.category && item.category !== 'Other')
        ? item.category
        : (typeof mapEntryToGearCategory === 'function' ? mapEntryToGearCategory(item) : (item.type || 'Other'));
      const isWeapon = cat === 'Weapon' || item.type === 'Weapon';
      const isArmor = cat === 'Armor' || item.type === 'Armor';
      const isShield = cat === 'Shield' || item.type === 'Shield';

      const coreParts = [];
      const propParts = [];

      const profWarn = getEquipmentProficiencyWarning(item);
      if (profWarn) {
        const warnText = minimal ? profWarn.minimalLabel : profWarn.shortLabel;
        coreParts.push(`<span class="inline-flex items-center gap-1 rounded-md border font-mono font-bold ${sizeCls} bg-rose-950/90 text-rose-300 border-rose-500/80 shadow-sm" title="${UI.escapeAttr(profWarn.tooltip)}"><span>⚠️ ${warnText}</span></span>`);
      }

      if (isWeapon) {
        // 1. Damage Badges from V3 weapon chassis & effects[] roll blocks
        const baseDice = item.weapon?.damageDice || item.dice || item.damage || '';
        const baseEnh = Number(item.weapon?.enhancementBonus ?? item.enhancementBonus) || 0;
        const baseDmgType = item.weapon?.dmgType || item.dmgType || 'Physical';
        const rollEffects = (Array.isArray(item.effects) ? item.effects : []).filter(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'));
        const badgeParts = [];
        if (baseDice) {
          badgeParts.push({ dice: baseDice, bonus: baseEnh, type: baseDmgType, multiplyOnCrit: true });
        }
        rollEffects.forEach(re => {
          if (!re.dice && !re.formula && !re.bonus) return;
          if (badgeParts.length > 0 && re.source === 'Base Weapon') return;
          badgeParts.push({
            dice: re.dice || re.formula || '',
            bonus: Number(re.bonus) || 0,
            type: re.dmgType || 'Energy',
            multiplyOnCrit: Boolean(re.multiplyOnCrit),
            onCritOnly: Boolean(re.onCritOnly),
            source: re.source || ''
          });
        });
        if (badgeParts.length > 0 && window.DnDUI && typeof window.DnDUI.renderDamagePartsBadges === 'function') {
          const dmgHtml = window.DnDUI.renderDamagePartsBadges(badgeParts, { compact });
          if (dmgHtml) coreParts.push(dmgHtml);
        }

        // 2. Attack Bonus Badge (+X Atk) from V3 effects[] or enhancementBonus
        const statRows = extractV3StatRowsFromEffects(item.effects || [], {});
        const atkRow = statRows.find(m => ['attack.weapon', 'attack', 'attack.all', 'atk.all'].includes(m.target.toLowerCase()));
        const atkVal = atkRow ? (Number(atkRow.value) || 0) : baseEnh;
        if (atkVal !== 0) {
          const atkCls = atkVal > 0
            ? 'bg-emerald-950/80 text-emerald-300 border-emerald-600/60'
            : 'bg-rose-950/80 text-rose-300 border-rose-600/60';
          coreParts.push(`<span class="inline-flex items-center gap-1 rounded-md border font-mono font-bold ${sizeCls} ${atkCls}" title="Weapon Attack Bonus"><span>⚔️ ${atkVal > 0 ? '+' + atkVal : atkVal} Atk</span></span>`);
        }

        // 3. Critical Threat Range & Multiplier Badge
        const cMin = Number(item.weapon?.effectiveCritRange || item.weapon?.baseCritRange || item.critRange || item.critMin || item.weaponMeta?.critMin) || 20;
        const cMult = Number(item.weapon?.critMultiplier || item.critMult || item.weaponMeta?.critMult) || 2;
        const critStr = cMin < 20 ? `${cMin}-20/×${cMult}` : `×${cMult}`;
        coreParts.push(`<span class="inline-flex items-center gap-1 rounded-md border font-mono font-bold ${sizeCls} bg-amber-950/75 text-amber-300 border-amber-600/50" title="Critical Threat Range &amp; Multiplier"><span>🎯 ${critStr}</span></span>`);

        // 4. Handedness / Double Weapon / Range Badge
        if (!minimal) {
          const isDouble = Boolean(item.ruleFlags?.doubleWeapon || (typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon && RuleEngine.isDoubleWeapon(item)));
          const rawHand = String(item.weapon?.handedness || item.handedness || item.weaponMeta?.handedness || item.grip || '');
          let gripLabel = '';
          if (isDouble) gripLabel = 'Double Weapon';
          else if (/^(?:2h|two|2-hand)/i.test(rawHand)) gripLabel = '2-Hand';
          else if (/light/i.test(rawHand)) gripLabel = 'Light';
          else if (/^(?:1h|one|1-hand)/i.test(rawHand)) gripLabel = '1-Hand';
          else if (/ranged/i.test(rawHand)) gripLabel = 'Ranged';
          if (gripLabel) {
            coreParts.push(`<span class="inline-flex items-center gap-1 rounded-md border font-semibold ${sizeCls} bg-slate-800/90 text-slate-300 border-slate-700">${gripLabel}</span>`);
          }
        }

        // 5. Remaining non-attack effects & tactical badges (Row 2: Special Properties)
        if (!minimal) {
          const hasDrBypassBadge = Array.isArray(item.tacticalBadges) && item.tacticalBadges.some(tb => {
            const lbl = typeof tb === 'string' ? tb : (tb?.label || tb?.name || '');
            return /dr\s*bypass/i.test(lbl);
          });
          const otherEffects = (item.effects || []).filter(e => {
            if (!e) return false;
            if (e.type === 'roll' && (!e.kind || e.kind === 'Damage')) return false;
            if (e.type === 'stat') {
              const tgts = Array.isArray(e.targets) ? e.targets : (e.target ? [e.target] : []);
              if (tgts.every(t => t === 'attack.weapon' || t === 'attack' || t === 'damage.weapon')) return false;
              if (hasDrBypassBadge && tgts.every(t => t === 'dr.bypass')) return false;
            }
            return true;
          });
          if (otherEffects.length > 0 && window.DnDUI && typeof window.DnDUI.renderModifiersBadges === 'function') {
            const modHtml = window.DnDUI.renderModifiersBadges({ schemaVersion: 3, effects: otherEffects }, { compact });
            if (modHtml) propParts.push(modHtml);
          }
          if (window.DnDUI && typeof window.DnDUI.renderTacticalBadges === 'function') {
            const tacHtml = window.DnDUI.renderTacticalBadges(item, { compact });
            if (tacHtml) propParts.push(tacHtml);
          }
        }
      } else if (isArmor || isShield) {
        // 1. Armor / Shield AC Bonus Badge
        const statRows = extractV3StatRowsFromEffects(item.effects || [], {});
        const acRow = statRows.find(m => ['ac.armor', 'ac.shield', 'ac'].includes(m.target.toLowerCase()));
        const enhVal = Number(item.armor?.enhancementBonus ?? item.enhancementBonus) || 0;
        const acVal = item.armor?.armorBonus !== undefined
          ? (Number(item.armor.armorBonus) + enhVal)
          : (acRow ? (Number(acRow.value) || 0) : (Number(item.acBonus) || 0));
        if (acVal > 0) {
          const acLabel = isShield ? `+${acVal} Shield AC` : `+${acVal} Armor AC`;
          const acTitle = `${isShield ? 'Shield' : 'Armor'} Bonus to AC${enhVal > 0 ? ` (includes +${enhVal} Enhancement)` : ''}`;
          coreParts.push(`<span class="inline-flex items-center gap-1 rounded-md border font-mono font-bold ${sizeCls} bg-sky-950/85 text-sky-200 border-sky-500/70 shadow-sm" title="${acTitle}"><span>🛡️ ${acLabel}</span></span>`);
        }

        // 2. Max DEX Bonus Badge
        const maxDex = item.armor?.maxDex !== undefined ? item.armor.maxDex : (item.maxDex !== undefined ? item.maxDex : item.armorMeta?.maxDex);
        if (maxDex !== null && maxDex !== undefined && maxDex !== '' && !isNaN(Number(maxDex))) {
          coreParts.push(`<span class="inline-flex items-center gap-1 rounded-md border font-mono font-semibold ${sizeCls} bg-slate-800/90 text-emerald-300 border-slate-600/70" title="Maximum DEX Bonus to AC"><span>Max DEX +${Number(maxDex)}</span></span>`);
        }

        // 3. Armor Check Penalty (ACP) Badge
        const acp = item.armor?.armorCheckPenalty !== undefined ? item.armor.armorCheckPenalty : (item.checkPenalty !== undefined ? item.checkPenalty : item.armorMeta?.acp);
        if (acp !== null && acp !== undefined && acp !== '' && !isNaN(Number(acp)) && Number(acp) !== 0) {
          coreParts.push(`<span class="inline-flex items-center gap-1 rounded-md border font-mono font-semibold ${sizeCls} bg-rose-950/60 text-rose-300 border-rose-700/50" title="Armor Check Penalty"><span>ACP ${Number(acp)}</span></span>`);
        }

        // 4. Arcane Spell Failure (ASF) Badge
        if (!minimal) {
          const asf = item.armor?.arcaneSpellFailure !== undefined ? item.armor.arcaneSpellFailure : (item.spellFailure !== undefined ? item.spellFailure : item.armorMeta?.asf);
          if (asf !== null && asf !== undefined && Number(asf) > 0) {
            coreParts.push(`<span class="inline-flex items-center gap-1 rounded-md border font-mono font-semibold ${sizeCls} bg-indigo-950/60 text-indigo-300 border-indigo-700/50" title="Arcane Spell Failure Chance"><span>ASF ${Number(asf)}%</span></span>`);
          }
        }

        // 5. Other Effects & Tactical Badges (Row 2: DR 2/-, Mithral, Fortification, etc.)
        const hasDrBadge = Array.isArray(item.tacticalBadges) && item.tacticalBadges.some(tb => {
          const lbl = typeof tb === 'string' ? tb : (tb?.label || tb?.name || '');
          return /^dr\b/i.test(lbl);
        });
        const otherEffects = (item.effects || []).filter(e => {
          if (!e) return false;
          if (e.type === 'stat') {
            const tgts = Array.isArray(e.targets) ? e.targets : (e.target ? [e.target] : []);
            if (tgts.every(t => t === 'ac.armor' || t === 'ac.shield')) return false;
            if (hasDrBadge && tgts.every(t => t === 'dr')) return false;
          }
          if (hasDrBadge && e.type === 'defense' && (e.kind === 'dr' || e.defType === 'dr')) return false;
          return true;
        });
        if (otherEffects.length > 0 && window.DnDUI && typeof window.DnDUI.renderModifiersBadges === 'function') {
          const modHtml = window.DnDUI.renderModifiersBadges({ schemaVersion: 3, effects: otherEffects }, { compact });
          if (modHtml) propParts.push(modHtml);
        }
        if (window.DnDUI && typeof window.DnDUI.renderTacticalBadges === 'function') {
          const tacHtml = window.DnDUI.renderTacticalBadges(item, { compact });
          if (tacHtml) propParts.push(tacHtml);
        }
      } else {
        // Wondrous / Rings / Cloaks / Belts / Consumables (Pure V3 entry passed directly)
        if (Array.isArray(item.effects) && item.effects.length > 0 && window.DnDUI) {
          if (typeof window.DnDUI.renderDamagePartsBadges === 'function') {
            const dmgHtml = window.DnDUI.renderDamagePartsBadges(item, { compact });
            if (dmgHtml) coreParts.push(dmgHtml);
          }
          if (typeof window.DnDUI.renderModifiersBadges === 'function') {
            const modHtml = window.DnDUI.renderModifiersBadges(item, { compact });
            if (modHtml) coreParts.push(modHtml);
          }
        }
        if (window.DnDUI && typeof window.DnDUI.renderTacticalBadges === 'function') {
          const tacHtml = window.DnDUI.renderTacticalBadges(item, { compact });
          if (tacHtml) propParts.push(tacHtml);
        }
      }

      if (coreParts.length === 0 && propParts.length === 0) return '';
      const marginCls = options.noMargin ? '' : ' mb-1';
      if (coreParts.length > 0 && propParts.length > 0) {
        return `<div class="flex flex-col gap-1${marginCls}"><div class="flex flex-wrap items-center gap-1">${coreParts.join('')}</div><div class="flex flex-wrap items-center gap-1">${propParts.join('')}</div></div>`;
      }
      const singleRow = coreParts.length > 0 ? coreParts : propParts;
      return `<div class="flex flex-wrap items-center gap-1${marginCls}">${singleRow.join('')}</div>`;
    }

    // Render Gear Pool Table (Madde 6 & 8)
    function renderGearPoolTable() {
      _notifyCalmGearRender();
    }

    function togglePoolBelt(itemId) {
      syncInventoryStore();
      window.CharStore.dispatch({
        type: 'inventory/togglePoolBelt',
        payload: { itemId },
        meta: { label: 'Toggle Belt Quick-Access' }
      });
      if (typeof syncAutomatedCombatPins === 'function') syncAutomatedCombatPins(character);
      renderAll({ skipRecompute: true });
    }

    function adjustPoolQty(itemId, delta) {
      syncInventoryStore();
      window.CharStore.dispatch({
        type: 'inventory/adjustPoolQty',
        payload: { itemId, delta },
        meta: { label: `Adjust Item Qty (${delta > 0 ? '+' : ''}${delta})` }
      });
      renderAll({ skipRecompute: true });
    }

    async function deletePoolItem(itemId) {
      if ((await DnDUI.confirm('Are you sure you want to delete this item from your inventory pool?', { tone: 'danger' }))) {
        syncInventoryStore();
        window.CharStore.dispatch({
          type: 'inventory/deletePoolItem',
          payload: { itemId },
          meta: { label: 'Delete Inventory Item' }
        });
        renderAll({ skipRecompute: true });
      }
    }

    // Equip item from pool into the correct body slot (Madde 8)
    function equipPoolItem(itemId, targetSlotKeyOverride = null) {
      const item = (character.gearPool || []).find(p => p && String(p.id) === String(itemId));
      if (!item) return;

      if (isConsumableOrSlotless(item)) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            title: 'Slotless Item',
            breakdown: `"${item.name}" does not occupy a body slot (used from backpack/belt).`,
            icon: '🎒'
          });
        } else if (typeof showToast === 'function') {
          showToast(`"${item.name}" is consumable/slotless and carried in backpack or belt.`, 'warning', { wrap: true });
        }
        return;
      }

      const hasOversized = RuleEngine.hasOversizedWeaponFeat(character);
      let targetSlotKey = targetSlotKeyOverride || null;
      let twoHandWarningMsg = null;

      if (item.category === 'Weapon') {
        const isOffHead = typeof RuleEngine !== 'undefined' && RuleEngine.isOffHandWeaponHead && RuleEngine.isOffHandWeaponHead(item);
        const isDouble = typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon && RuleEngine.isDoubleWeapon(item);
        const isTwoHand = RuleEngine.isTwoHandedWeapon(item);
        const mh = character.bodySlots?.mainHand;
        const oh = character.bodySlots?.offHand;

        if (isOffHead) {
          // Off-Hand Head of a Double Weapon ALWAYS equips to Off-Hand
          targetSlotKey = targetSlotKeyOverride || 'offHand';
          const mhIsDouble = mh && mh.name && mh.name !== '-' && RuleEngine.isDoubleWeapon && RuleEngine.isDoubleWeapon(mh);
          const mhIsTwoHand = mh && mh.name && mh.name !== '-' && RuleEngine.isTwoHandedWeapon(mh) && !mhIsDouble;
          if (mhIsTwoHand && !hasOversized) {
            const prevMhName = mh.name;
            twoHandWarningMsg = `Unequipped two-handed "${prevMhName}" to equip "${item.name}" in off-hand.`;
          }
          // If Main Hand is empty and the parent Double Weapon is in the pool unequipped, auto-equip parent in Main Hand
          const curMh = character.bodySlots?.mainHand;
          if (!curMh || !curMh.name || curMh.name === '-') {
            const baseParentName = String(item.parent || item.name || '')
              .replace(/^↳\s*/, '')
              .replace(/\s*\(.*?\)\s*$/, '')
              .trim()
              .toLowerCase();
            const parentPoolItem = (character.gearPool || []).find(p =>
              p && !p.isEquipped && p.id !== item.id &&
              !(RuleEngine.isOffHandWeaponHead && RuleEngine.isOffHandWeaponHead(p)) &&
              String(p.name || '').trim().toLowerCase() === baseParentName
            );
            if (parentPoolItem) {
              equipPoolItem(parentPoolItem.id, 'mainHand');
            }
          }
        } else if (isTwoHand) {
          // A Two-Handed / Double weapon occupies Main Hand
          targetSlotKey = 'mainHand';

          // Keep off-hand if equipping a Double Weapon and off-hand holds an Off-Hand Head
          const ohIsOffHead = oh && oh.name && oh.name !== '-' && RuleEngine.isOffHandWeaponHead && RuleEngine.isOffHandWeaponHead(oh);
          if (oh && oh.name && oh.name !== '-' && !hasOversized && !(isDouble && ohIsOffHead)) {
            const prevOhName = oh.name;
            twoHandWarningMsg = `Unequipped off-hand "${prevOhName}" because "${item.name}" is a two-handed weapon.`;
          }
        } else if (!targetSlotKey) {
          // One-handed or light weapon (e.g. Rapier, Dagger)
          if (!mh || !mh.name || mh.name === '-') {
            targetSlotKey = 'mainHand';
          } else {
            // Check if Main Hand is already wielding a non-double two-handed weapon
            const mhIsDouble = RuleEngine.isDoubleWeapon && RuleEngine.isDoubleWeapon(mh);
            const mhIsTwoHand = RuleEngine.isTwoHandedWeapon(mh) && !mhIsDouble;
            if (mhIsTwoHand && !hasOversized) {
              const prevMhName = mh.name;
              targetSlotKey = 'mainHand';
              twoHandWarningMsg = `Unequipped two-handed "${prevMhName}" and equipped "${item.name}" in main hand.`;
            } else {
              targetSlotKey = 'offHand'; // Dual wield with 1-hand or light weapon
            }
          }
        } else if (targetSlotKey === 'offHand') {
          const mhIsDouble = mh && mh.name && mh.name !== '-' && RuleEngine.isDoubleWeapon && RuleEngine.isDoubleWeapon(mh);
          const mhIsTwoHand = mh && mh.name && mh.name !== '-' && RuleEngine.isTwoHandedWeapon(mh) && !mhIsDouble;
          if (mhIsTwoHand && !hasOversized) {
            const prevMhName = mh.name;
            twoHandWarningMsg = `Unequipped two-handed "${prevMhName}" to equip "${item.name}" in off-hand.`;
          }
        }
      } else if (item.category === 'Shield') {
        const mh = character.bodySlots?.mainHand;
        const mhIsTwoHand = mh && mh.name && mh.name !== '-' && RuleEngine.isTwoHandedWeapon(mh);

        if (mhIsTwoHand && !hasOversized) {
          const prevMhName = mh.name;
          twoHandWarningMsg = `Unequipped two-handed "${prevMhName}" and equipped shield "${item.name}".`;
        }
        targetSlotKey = targetSlotKeyOverride || 'offHand';
      } else if (item.category === 'Ring' || (item.slot || '').toLowerCase().includes('ring')) {
        if (!targetSlotKey) {
          const r1 = character.bodySlots?.ring1;
          if (!r1 || !r1.name || r1.name === '-') {
            targetSlotKey = 'ring1';
          } else {
            targetSlotKey = 'ring2';
          }
        }
      } else if (!targetSlotKey) {
        targetSlotKey = getValidSlotForItem(item);
      }

      if (!targetSlotKey) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            title: 'Invalid Body Slot',
            breakdown: `Could not determine a valid body slot for "${item.name}".`,
            icon: '⚠️'
          });
        } else if (typeof showToast === 'function') {
          showToast(`Could not determine a valid ${(typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRulesetDisplayName === 'function') ? RuleEngine.getRulesetDisplayName(character) : 'D&D 3.5e'} body slot for "${item.name}".`, 'warning', { wrap: true });
        }
        return;
      }

      if (targetSlotKeyOverride) {
        const validSlot = getValidSlotForItem(item);
        const isCompatible = targetSlotKeyOverride === validSlot ||
          (validSlot === 'ring1' && targetSlotKeyOverride === 'ring2') ||
          (validSlot === 'mainHand' && (targetSlotKeyOverride === 'offHand' || targetSlotKeyOverride === 'mainHand')) ||
          (targetSlotKeyOverride === 'offHand' && (item.category === 'Shield' || item.category === 'Weapon'));
        if (!isCompatible) {
          const def = BODY_SLOT_DEFS.find(d => d.key === targetSlotKeyOverride);
          if (typeof showDiceTopToast === 'function') {
            showDiceTopToast({
              title: 'Incompatible Slot',
              breakdown: `"${item.name}" cannot be equipped in ${def?.trName || targetSlotKeyOverride}.`,
              icon: '⚠️'
            });
          } else if (typeof showToast === 'function') {
            showToast(`"${item.name}" cannot be equipped in ${def?.trName || targetSlotKeyOverride}. Valid slot: ${validSlot || 'None'}.`, 'warning', { wrap: true });
          }
          return;
        }
      }

      syncInventoryStore();
      window.CharStore.dispatch({
        type: 'inventory/equipPoolItem',
        payload: { itemId, forceSlotKey: targetSlotKey },
        meta: { label: `Equip ${item.name || 'Item'}` }
      });
      const out = window.CharStore.getLastOutcome ? window.CharStore.getLastOutcome() : null;
      if (out && out.twoHandWarningMsg && !twoHandWarningMsg) {
        twoHandWarningMsg = out.twoHandWarningMsg;
      }
      try { if (typeof syncAutomatedCombatPins === 'function') syncAutomatedCombatPins(character); } catch (e) { reportError('char_inventory:equipPoolItem', e); }
      try { if (typeof ensureActiveModifiersPool === 'function') ensureActiveModifiersPool(); } catch (e) { reportError('char_inventory:equipPoolItem', e); }
      try { renderWeaponSetsUI(); } catch (e) { reportError('char_inventory:equipPoolItem', e); }
      try { recalculateOffense(); } catch (e) { reportError('char_inventory:equipPoolItem', e); }
      renderAll({ skipRecompute: true });
      const slotDef = BODY_SLOT_DEFS.find(d => d.key === targetSlotKey);
      const slotLabel = slotDef?.trName || targetSlotKey;
      let toastIcon = '⚔️';
      let toastTitle = 'Weapon Equipped';
      if (item.category === 'Shield') {
        toastIcon = '🛡️';
        toastTitle = 'Shield Equipped';
      } else if (item.category === 'Armor') {
        toastIcon = '🛡️';
        toastTitle = 'Armor Equipped';
      } else if (item.category !== 'Weapon') {
        toastIcon = '✨';
        toastTitle = 'Item Equipped';
      }
      const breakdownText = twoHandWarningMsg
        ? twoHandWarningMsg
        : `Equipped "${item.name}" (${slotLabel}). Defense and stats updated.`;
      if (typeof showDiceTopToast === 'function') {
        showDiceTopToast({
          title: toastTitle,
          breakdown: breakdownText,
          icon: toastIcon
        });
      }
    }

    // Helper: Map Master DB / Rule Master entry to 14 official Body Slots & Gear Categories (Madde 8)
    function mapEntryToGearCategory(entry) {
      if (!entry) return 'Other';
      if (entry._gearCatCache) return entry._gearCatCache;

      const type = (entry.type || entry.item?.subtype || entry.subCategory || entry.category || '').toLowerCase();
      const slot = (entry.slot || entry.item?.slot || '').toLowerCase();
      const name = (entry.name || '').toLowerCase();

      let result = '';
      // 1. Fast direct type/slot/keyword checks first (O(1))
      if (type.includes('crystal') || (entry.category && entry.category.toLowerCase().includes('crystal')) || slot.includes('crystal')) {
        result = 'Crystal';
      } else if (type.includes('weapon') || slot.includes('main hand') || slot.includes('two hand') || slot.includes('off hand')) {
        result = 'Weapon';
      } else if (type.includes('shield') || slot.includes('shield') || name.includes('shield') || name.includes('buckler')) {
        result = 'Shield';
      } else if (type.includes('armor') || slot === 'armor' || slot === 'body') {
        result = 'Armor';
      } else if (type.includes('potion') || type.includes('scroll') || type.includes('wand') || type.includes('consumable') || type === 'ammo' || name.startsWith('scroll of') || name.startsWith('potion of') || name.startsWith('wand of') || name.startsWith('elixir of') || name.startsWith('oil of')) {
        result = 'Consumable';
      } else if (slot.includes('head') || slot.includes('helm') || type.includes('head')) {
        result = 'Head';
      } else if (slot.includes('eyes') || slot.includes('face') || slot.includes('goggles')) {
        result = 'Eyes';
      } else if (slot.includes('neck') || slot.includes('throat') || slot.includes('amulet') || slot.includes('periapt')) {
        result = 'Neck';
      } else if (slot.includes('shoulder') || slot.includes('cloak') || slot.includes('cape')) {
        result = 'Shoulders';
      } else if (slot.includes('headband')) {
        result = 'Headband';
      } else if (slot === 'body') {
        result = 'Body';
      } else if (slot.includes('chest')) {
        result = 'Chest';
      } else if (slot.includes('torso') || slot.includes('vest') || slot.includes('shirt')) {
        result = 'Torso';
      } else if (slot.includes('belt') || slot.includes('waist')) {
        result = 'Belt';
      } else if (slot.includes('arm') || slot.includes('bracer')) {
        result = 'Bracers';
      } else if (slot.includes('hand') || slot.includes('glove') || slot.includes('gauntlet')) {
        result = 'Gloves';
      } else if (slot.includes('ring') || type.includes('ring') || name.startsWith('ring of')) {
        result = 'Ring';
      } else if (slot.includes('feet') || slot.includes('boot')) {
        result = 'Boots';
      } else if (type.includes('tool') || (entry.category && entry.category.toLowerCase().includes('tool'))) {
        result = 'Tool';
      } else if (type.includes('rod') || (entry.category && entry.category.toLowerCase().includes('rod'))) {
        result = 'Rod';
      } else if (type.includes('staff') || (entry.category && entry.category.toLowerCase().includes('staff'))) {
        result = 'Staff';
      } else if (type.includes('wondrous') || (entry.category && entry.category.toLowerCase().includes('wondrous'))) {
        result = 'Wondrous';
      } else if (/\b(?:dagger|sword|blade|axe|bow|crossbow|mace|spear|hammer|rapier|scimitar|flail|halberd|glaive|lance|morningstar|scythe|trident|quarterstaff|sling|dart|javelin|shuriken|kama|nunchaku|siangham|kukri|falchion|whip|club|greatclub)\b/i.test(name)) {
        result = 'Weapon';
      } else if (/\b(?:plate|mail|leather|padded|hide|hauberk|cuirass)\b/i.test(name)) {
        result = 'Armor';
      }

      // 2. Fallback to SrdCompendium only when direct fields are ambiguous
      if (!result && window.SrdCompendium && typeof window.SrdCompendium.getByName === 'function') {
        const baseMatch = window.SrdCompendium.getByName(entry.name);
        if (baseMatch && baseMatch.type) {
          const bType = baseMatch.type.toLowerCase();
          if (bType === 'weapon') result = 'Weapon';
          else if (bType === 'armor') result = 'Armor';
          else if (bType === 'shield') result = 'Shield';
        }
      }

      entry._gearCatCache = result || 'Other';
      return entry._gearCatCache;
    }

    function getGearCategoryIcon(cat) {
      switch (cat) {
        case 'Armor': return '🥋';
        case 'Shield': return '🛡️';
        case 'Weapon': return '⚔️';
        case 'Consumable': return '🧪';
        case 'Crystal': return '💎';
        case 'Ring': return '💍';
        case 'Head': return '👑';
        case 'Eyes': return '👓';
        case 'Neck': return '📿';
        case 'Shoulders': return '🧥';
        case 'Torso': return '🦺';
        case 'Belt': return '🎗️';
        case 'Bracers': return '🦾';
        case 'Gloves': return '🧤';
        case 'Boots': return '👢';
        case 'Rod': return '🪄';
        case 'Staff': return '🦯';
        case 'Tool': return '🔧';
        case 'Wondrous': return '✨';
        default: return '📦';
      }
    }

    // Temporary storage for search matches in modal
    window._poolCurrentMatches = [];
    window._poolCurrentAiEntries = [];
    let _poolSearchDebounceTimer = null;
    let _currentPoolCategoryFilter = 'all';
    let _cachedUnifiedEquipmentCatalog = null;
    let _cachedUnifiedCatalogKey = '';

    // Fast O(1) Set of all owned item names in character inventory
    function getOwnedItemNamesSet() {
      const set = new Set();
      if (typeof character === 'undefined' || !character) return set;
      (character.gearPool || []).forEach(g => {
        if (g && g.name) set.add(String(g.name).toLowerCase().trim());
      });
      Object.values(character.bodySlots || {}).forEach(s => {
        if (s && s.name) set.add(String(s.name).toLowerCase().trim());
      });
      (character.weapons || []).forEach(w => {
        if (w && w.name) set.add(String(w.name).toLowerCase().trim());
      });
      (character.consumables || []).forEach(c => {
        if (c && c.name) set.add(String(c.name).toLowerCase().trim());
      });
      return set;
    }

    // Check if an item is already in character inventory
    function isItemInInventory(name, ownedSet = null) {
      if (!name || typeof character === 'undefined' || !character) return false;
      const clean = String(name).toLowerCase().trim();
      if (ownedSet) return ownedSet.has(clean);
      return getOwnedItemNamesSet().has(clean);
    }

    // Filter which Master DB / Library items are equipment/items (D&D 3.5e RAW)
    function isEquipmentOrGear(item) {
      if (!item || !item.name) return false;
      if (typeof item._isGearCache === 'boolean') return item._isGearCache;
      const type = String(item.type || '').toLowerCase().trim();
      const cat = String(item.category || '').toLowerCase().trim();
      const bp = String(item.blueprint || '').toLowerCase().trim();
      const id = String(item.id || '').toLowerCase().trim();
      const modKind = String(item.itemModifier?.kind || '').toLowerCase().trim();

      // STRICT EXCLUSIONS: Feats, Spells, Maneuvers, Races, Classes, Invocations, Special Abilities, Enhancements, and Special Materials are NEVER standalone equipment!
      if (['feat', 'spell', 'class', 'race', 'monster', 'domain', 'deity', 'buff'].includes(bp) || (bp === 'item_mod' && modKind !== 'crystal')) {
        item._isGearCache = false;
        return false;
      }
      const nonGearTypes = [
        'feat', 'special ability', 'spell', 'maneuver', 'stance', 
        'warlock invocation', 'invocation', 'race', 'class', 'prestige class',
        'domain', 'skill', 'trait', 'flaw', 'template', 'psionic power', 'monster',
        'enhancement', 'weapon enhancement', 'armor enhancement', 'shield enhancement', 'misc enhancement',
        'material', 'special material'
      ];
      if (nonGearTypes.includes(type) || nonGearTypes.includes(cat)) {
        item._isGearCache = false;
        return false;
      }
      if (type.includes('feat') || type.includes('spell') || type.includes('maneuver') || type.includes('ability') ||
          type.includes('enhancement') || cat.includes('enhancement') || type === 'material' || cat === 'special material') {
        item._isGearCache = false;
        return false;
      }
      // Exclude non-standalone SRD table multiplier rules / services (Barding templates, Stabling)
      if (id === 'gear-barding-medium-creature' || id === 'gear-barding-large-creature' || id === 'gear-stabling') {
        item._isGearCache = false;
        return false;
      }

      // Valid equipment types, categories, or V3 item blueprints
      let isGear = false;
      if (['weapon', 'armor', 'wondrous'].includes(bp) || (bp === 'item_mod' && modKind === 'crystal') || (item.item && typeof item.item === 'object')) {
        isGear = true;
      } else if (type.includes('weapon') || type.includes('armor') || type.includes('shield') || 
          type.includes('potion') || type.includes('ring') || type.includes('wondrous') || 
          type.includes('item') || type.includes('gear') || type.includes('consumable') ||
          type.includes('scroll') || type.includes('wand') || type.includes('rod') ||
          type.includes('staff') || type.includes('tool') || type.includes('crystal') ||
          cat.includes('crystal') || type === 'ammo' ||
          type.includes('equipment') || type.includes('accessory') || type === 'goods') {
        isGear = true;
      } else if (item.slot && item.slot !== 'None' && item.slot !== '-' && item.slot.toLowerCase() !== 'none') {
        isGear = true;
      } else if (Number(item.weight) > 0 || Number(item.cost) > 0 || Number(item.weightLb) > 0 || Number(item.priceGp) > 0) {
        isGear = true;
      } else if (type === 'other' || cat === 'other') {
        isGear = !!(item.slot && item.slot !== 'None' && item.slot !== '-') || (Number(item.weight) > 0 || Number(item.cost) > 0);
      }
      item._isGearCache = isGear;
      return isGear;
    }

    function cleanPoolItemDescription(raw) {
      if (!raw || typeof raw !== 'string') return '';
      return raw
        .replace(/<\/(?:p|div|tr|li|h[1-6])>/gi, ' • ')
        .replace(/<br\s*\/?>/gi, ' • ')
        .replace(/<\/(?:th|td)>/gi, ' ')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/\s+/g, ' ')
        .trim();
    }

    // Inventory row description: a short mechanical summary derived from the item's V3 data
    // (RuleEngine.summarizeItemMechanics), with the full description in an accessible hover/focus tooltip.
    const ITEM_DESC_FALLBACK_MAX = 110;
    function getItemDescSummary(item) {
      const fullDesc = cleanPoolItemDescription(String((item && (item.desc || item.description || item.benefit)) || ''));
      const parts = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.summarizeItemMechanics === 'function')
        ? RuleEngine.summarizeItemMechanics(item)
        : [];
      let summary = parts.join(' · ');
      if (!summary) {
        const comp = window.SrdCompendium;
        const base = item && item.baseItemId && comp && typeof comp.getById === 'function' ? comp.getById(item.baseItemId) : null;
        const shortDesc = cleanPoolItemDescription(String((item && item.shortDescription) || (base && base.shortDescription) || ''));
        summary = shortDesc || fullDesc;
      }
      if (summary.length > ITEM_DESC_FALLBACK_MAX) summary = summary.slice(0, ITEM_DESC_FALLBACK_MAX - 1).trimEnd() + '…';
      return { summary, fullDesc };
    }

    // Tooltip attributes for compact (already truncated) description lines.
    function itemDescTipAttrs(item) {
      const { summary, fullDesc } = getItemDescSummary(item);
      return (fullDesc && fullDesc !== summary) ? ` tabindex="0" data-desc-tip="${UI.escapeAttr(fullDesc)}"` : '';
    }

    // One shared, viewport-fixed tooltip so table rows inside overflow containers never clip it.
    (function initItemDescTooltip() {
      if (typeof document === 'undefined' || document.getElementById('item-desc-tooltip')) return;
      let tipEl = null;
      let activeTrigger = null;
      function ensureTip() {
        if (tipEl) return tipEl;
        tipEl = document.createElement('div');
        tipEl.id = 'item-desc-tooltip';
        tipEl.className = 'ui-desc-tooltip';
        tipEl.setAttribute('role', 'tooltip');
        tipEl.hidden = true;
        document.body.appendChild(tipEl);
        return tipEl;
      }
      function hide() {
        if (activeTrigger) activeTrigger.removeAttribute('aria-describedby');
        activeTrigger = null;
        if (tipEl) tipEl.hidden = true;
      }
      function show(trigger) {
        const text = trigger.getAttribute('data-desc-tip');
        if (!text) return;
        const tip = ensureTip();
        tip.textContent = text;
        tip.hidden = false;
        activeTrigger = trigger;
        trigger.setAttribute('aria-describedby', tip.id);
        const r = trigger.getBoundingClientRect();
        const margin = 8;
        const w = tip.offsetWidth;
        const h = tip.offsetHeight;
        const left = Math.max(margin, Math.min(r.left, window.innerWidth - w - margin));
        const below = r.bottom + 4;
        const top = (below + h + margin > window.innerHeight && r.top - h - 4 >= margin) ? (r.top - h - 4) : below;
        tip.style.left = `${Math.round(left)}px`;
        tip.style.top = `${Math.round(Math.max(margin, top))}px`;
      }
      const triggerOf = (target) => (target && typeof target.closest === 'function') ? target.closest('[data-desc-tip]') : null;
      document.addEventListener('mouseover', (ev) => {
        const t = triggerOf(ev.target);
        if (t && t !== activeTrigger) show(t);
        else if (!t && activeTrigger) hide();
      });
      document.addEventListener('focusin', (ev) => {
        const t = triggerOf(ev.target);
        if (t) show(t);
      });
      document.addEventListener('focusout', (ev) => {
        if (triggerOf(ev.target) === activeTrigger) hide();
      });
      document.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape' && activeTrigger) hide();
      });
      window.addEventListener('scroll', () => { if (activeTrigger) hide(); }, true);
    })();

    // Record types the gear picker lists; every chunk holding them (srd_equipment.json, srd_equipment_splat.json,
    // mic_compendium.json, ...) is found through the index.
    const GEAR_PICKER_TYPES = ['Weapon', 'Armor', 'Shield', 'Item', 'MagicItem', 'AugmentationCrystal', 'Tool', 'Consumable', 'Ammo', 'Gear'];

    // Refresh open Add Item modal when lazy gear chunks or user rule packs arrive.
    function refreshPoolPickerIfOpen() {
      if (window.CalmModals && typeof window.CalmModals.refreshAddItemModal === 'function') {
        window.CalmModals.refreshAddItemModal();
      }
    }

    function getUnifiedEquipmentCatalog() {
      const mLen = Array.isArray(masterDb) ? masterDb.length : 0;
      const ceObj = (typeof character !== 'undefined' && character && character.customEntries && typeof character.customEntries === 'object' && !Array.isArray(character.customEntries))
        ? character.customEntries
        : null;
      const ceList = ceObj ? Object.values(ceObj) : [];
      const srdReady = Boolean(typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.isReady === 'function' && window.SrdCompendium.isReady());
      if (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.ensureTypesLoaded === 'function') {
        window.SrdCompendium.ensureTypesLoaded(GEAR_PICKER_TYPES).then((arrived) => {
          if (arrived.length) refreshPoolPickerIfOpen();
        }).catch(() => {});
      }
      // Track loaded record count (incl. upack:*), monotonic revision, and catalog version so async pack mounts invalidate immediately.
      const loadedN = (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getLoadedEntryCount === 'function') ? window.SrdCompendium.getLoadedEntryCount() : 0;
      const loadedRev = (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getLoadedRev === 'function') ? window.SrdCompendium.getLoadedRev() : 0;
      const srdVer = (typeof window !== 'undefined' && window._srdCatalogVersion) || 0;
      const cacheKey = `${mLen}:${ceList.length}:${(typeof window !== 'undefined' && window._customSpellCatalogVer) || 0}:${srdReady ? 1 : 0}:${loadedN}:${loadedRev}:${srdVer}`;

      if (_cachedUnifiedEquipmentCatalog && _cachedUnifiedCatalogKey === cacheKey) {
        return _cachedUnifiedEquipmentCatalog;
      }

      const seenNames = new Set();
      const combined = [];
      const pushUniqueGear = (entry) => {
        if (!entry || !entry.name) return;
        if (String(entry.name).trim().startsWith('↳')) return;
        if (typeof RuleEngine !== 'undefined' && RuleEngine.isOffHandWeaponHead && RuleEngine.isOffHandWeaponHead(entry)) return;
        const key = String(entry.name).toLowerCase().trim();
        if (!key || seenNames.has(key)) return;
        if (!isEquipmentOrGear(entry)) return;
        seenNames.add(key);
        mapEntryToGearCategory(entry); // pre-warm category cache once
        combined.push(entry);
      };

      if (ceList.length > 0) {
        ceList.forEach(pushUniqueGear);
      }
      if (Array.isArray(masterDb)) {
        masterDb.forEach(pushUniqueGear);
      }
      if (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function') {
        const srdGear = window.SrdCompendium.getAllLoaded(GEAR_PICKER_TYPES);
        if (Array.isArray(srdGear)) srdGear.forEach(pushUniqueGear);
      }

      combined.sort((a, b) => String(a?.name || '').localeCompare(String(b?.name || '')));

      _cachedUnifiedEquipmentCatalog = combined;
      _cachedUnifiedCatalogKey = cacheKey;
      return combined;
    }

    // Get all SRD + Master DB items not yet in inventory
    function getMasterDbItemsNotInInventory() {
      const ownedSet = getOwnedItemNamesSet();
      return getUnifiedEquipmentCatalog().filter(item => !ownedSet.has(String(item.name).toLowerCase().trim()));
    }

    function openAddPoolItemModal() {
      if (window.CalmModals && typeof window.CalmModals.openAddItemModal === 'function') {
        window.CalmModals.openAddItemModal();
      }
    }

    function closeAddPoolItemModal() {
      if (window.CalmModals && typeof window.CalmModals.close === 'function') {
        window.CalmModals.close('calm-modal-add-item');
      }
      if (window.DnDUI && typeof window.DnDUI.closeCompendiumDrawer === 'function') {
        window.DnDUI.closeCompendiumDrawer();
      }
    }

    const WONDROUS_CAT_SET = new Set(['Ring', 'Head', 'Headband', 'Eyes', 'Neck', 'Shoulders', 'Body', 'Chest', 'Torso', 'Belt', 'Bracers', 'Gloves', 'Boots', 'Tool', 'Rod', 'Staff', 'Wondrous', 'Other']);

    function itemMatchesPoolCategory(item, catKey) {
      if (!catKey || catKey === 'all') return true;
      const c = mapEntryToGearCategory(item);
      if (catKey === 'weapon') return c === 'Weapon';
      if (catKey === 'armor') return c === 'Armor' || c === 'Shield';
      if (catKey === 'potion') return c === 'Consumable';
      if (catKey === 'crystal') return c === 'Crystal';
      if (catKey === 'wondrous') return WONDROUS_CAT_SET.has(c);
      return true;
    }

    const _SLOT_KEY_TO_ITEM_SLOT = {
      head: 'Head', eyes: 'Eyes', neck: 'Neck', throat: 'Neck',
      shoulders: 'Shoulders / Cloak', cloak: 'Shoulders / Cloak',
      torso: 'Torso', belt: 'Waist / Belt', waist: 'Waist / Belt',
      bracers: 'Arms / Bracers', arms: 'Arms / Bracers',
      gloves: 'Hands / Gloves', hands: 'Hands / Gloves',
      ring1: 'Ring', ring2: 'Ring', boots: 'Feet / Boots', feet: 'Feet / Boots'
    };

    function _mapSlotKeyToWondrousSlot(slotKey) {
      if (!slotKey) return '';
      const canon = resolveCanonicalBodySlotKey(slotKey);
      return _SLOT_KEY_TO_ITEM_SLOT[canon] || _SLOT_KEY_TO_ITEM_SLOT[String(slotKey).trim()] || '';
    }

    async function searchAiForPoolItem(query, opts = {}) {
      const rawInput = String(query || '').trim();
      const prefM = rawInput.match(/^(armor|shield|weapon|item|ring|wondrous|equipment|potion|crystal)\s*:\s*/i);
      const prefKey = (prefM && prefM[1].toLowerCase()) || (opts && opts.prefixKey ? String(opts.prefixKey).toLowerCase() : null);
      const q = rawInput
        .replace(/^(?:armor|shield|weapon|item|ring|wondrous|equipment|potion|crystal)\s*:\s*/i, '')
        .trim();
      if (!q) {
        showToast('Please enter an item name to search.', 'error', { wrap: true });
        return;
      }

      const prefToCat = prefKey
        ? ((prefKey === 'armor' || prefKey === 'shield') ? 'armor'
          : (prefKey === 'weapon' ? 'weapon'
          : (prefKey === 'potion' ? 'potion'
          : (prefKey === 'crystal' ? 'crystal'
          : ((prefKey === 'ring' || prefKey === 'wondrous' || prefKey === 'item') ? 'wondrous' : 'all')))))
        : null;
      const catKey = prefToCat || String((opts && opts.category) || _currentPoolCategoryFilter || 'all').toLowerCase().trim();
      const categoryHint = catKey === 'weapon'
        ? 'Weapon'
        : (catKey === 'armor'
          ? ((prefKey === 'shield' || /\b(?:shield|buckler)\b/i.test(q)) ? 'Shield' : 'Armor')
          : (catKey === 'crystal'
            ? 'Augment Crystal'
            : (catKey === 'potion'
              ? 'Potion'
              : (catKey === 'wondrous' ? 'Magic Item' : 'Equipment'))));
      const localQ = (catKey === 'potion' && !/^(?:potion|oil|elixir|scroll|wand)\s+of\s+/i.test(q) && !/[:\n]/.test(q))
        ? ('Potion of ' + q)
        : q;
      const hintedSlot = _mapSlotKeyToWondrousSlot(opts && opts.slotKey);

      const calmAiOpen = Boolean(window.CalmModals && typeof window.CalmModals.isOpen === 'function' && window.CalmModals.isOpen('calm-modal-add-item'));
      if (!calmAiOpen) return;

      if (typeof SrdCompendium !== 'undefined' && typeof SrdCompendium.ensureTypesLoaded === 'function') {
        try { await SrdCompendium.ensureTypesLoaded(['Spell', 'Weapon', 'Armor', 'Equipment']); } catch (e) { reportError('char_inventory:ensureTypesLoaded', e); }
      }

      const filterEquipmentHits = (list) => {
        return (Array.isArray(list) ? list : []).filter(it => {
          if (!it || typeof it !== 'object') return false;
          const bpLow = String(it.blueprint || '').toLowerCase();
          if (['spell', 'feat', 'class', 'race', 'monster', 'domain', 'deity', 'buff'].includes(bpLow)) return false;
          if (catKey !== 'all' && !itemMatchesPoolCategory(it, catKey)) return false;
          return true;
        });
      };

      const stageAndRenderAiPoolEntries = (entries) => {
        const stamped = (Array.isArray(entries) ? entries : []).map(e => {
          if (!e || typeof e !== 'object') return e;
          const copy = Object.assign({}, e, { _fromAi: true });
          if (hintedSlot && String(copy.blueprint || 'wondrous').toLowerCase() === 'wondrous') {
            const curSlot = String((copy.item && copy.item.slot) || copy.slot || '').trim().toLowerCase();
            if (!curSlot || curSlot === 'none' || curSlot === 'slotless') {
              copy.slot = hintedSlot;
              if (copy.item && typeof copy.item === 'object') {
                copy.item = Object.assign({}, copy.item, { slot: hintedSlot });
              }
            }
          }
          return copy;
        });
        window._poolCurrentAiEntries = stamped;
        if (window.CalmModals && typeof window.CalmModals.setAddItemAiState === 'function') {
          window.CalmModals.setAddItemAiState('results', stamped);
        }
      };

      // Try 0-Token deterministic Rule Master resolution first (e.g. "Scroll of Fireball", "+2 Keen Mithral Scimitar")
      if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.resolveLocalZeroTokenQuery === 'function') {
        let localCrafted = filterEquipmentHits(RuleMaster.resolveLocalZeroTokenQuery(localQ, categoryHint));
        if (!localCrafted.length && localQ !== q) {
          localCrafted = filterEquipmentHits(RuleMaster.resolveLocalZeroTokenQuery(q, categoryHint));
        }
        if (localCrafted.length > 0) {
          stageAndRenderAiPoolEntries(RuleMaster.convertRowsToEntries(localCrafted));
          return;
        }
      }

      const apiKey = typeof RuleMaster !== 'undefined'
        ? (typeof RuleMaster.getProviderApiKey === 'function' ? RuleMaster.getProviderApiKey() : RuleMaster.getApiKey())
        : (localStorage.getItem('gemini_api_key') || '');
      const tavilyKey = typeof RuleMaster !== 'undefined' && typeof RuleMaster.getTavilyApiKey === 'function' ? RuleMaster.getTavilyApiKey() : '';
      if (!apiKey && !tavilyKey) {
        if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.resolveLocalZeroTokenQueryAsync === 'function') {
          let lazyHits = filterEquipmentHits(await RuleMaster.resolveLocalZeroTokenQueryAsync(localQ, categoryHint));
          if (!lazyHits.length && localQ !== q) {
            lazyHits = filterEquipmentHits(await RuleMaster.resolveLocalZeroTokenQueryAsync(q, categoryHint));
          }
          if (lazyHits.length > 0) {
            stageAndRenderAiPoolEntries(RuleMaster.convertRowsToEntries(lazyHits));
            return;
          }
        }
        showToast('🔮 Please configure an AI provider (Settings ⚙️) or Tavily API key to search with Rule Master.', 'error', { wrap: true });
        if (typeof openSettingsModal === 'function') openSettingsModal();
        return;
      }

      if (window.CalmModals && typeof window.CalmModals.setAddItemAiState === 'function') {
        window.CalmModals.setAddItemAiState('loading');
      }

      try {
        let rows = null;
        if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.fetchSingleAiRuleRows === 'function') {
          rows = await RuleMaster.fetchSingleAiRuleRows(q, categoryHint, apiKey, null);
        } else {
          throw new Error('RuleMaster search engine is not ready.');
        }

        if (!rows || !rows.length) {
          throw new Error(`No official rule entry found for "${q}".`);
        }

        stageAndRenderAiPoolEntries(RuleMaster.convertRowsToEntries(rows));
      } catch (err) {
        if (window.CalmModals && typeof window.CalmModals.setAddItemAiState === 'function') {
          window.CalmModals.setAddItemAiState('error', err.message || 'No response from API.');
        }
      }
    }

    function addMasterDbItemDirectlyToPool(idx, btnEl = null) {
      const item = window._poolCurrentMatches?.[idx];
      if (!item) return;

      // Persist synthesized non-baseItem custom entries (e.g. DMG Scroll/Wand/Potion) to char.customDb ONLY when added to Inventory
      if (item._isSynthesizedLego && !item.baseItemId && Array.isArray(masterDb)) {
        const inSrd = typeof SrdCompendium !== 'undefined' && SrdCompendium._ready && Boolean(SrdCompendium.getById(item.id) || SrdCompendium.getByName(item.name));
        const inMaster = masterDb.some(m => m && (m.name || '').toLowerCase().trim() === (item.name || '').toLowerCase().trim());
        if (!inSrd && !inMaster) {
          const cleanDbCopy = JSON.parse(JSON.stringify(item));
          delete cleanDbCopy._isSynthesizedLego;
          delete cleanDbCopy._cleanDescCache;
          delete cleanDbCopy._badgesHtmlCache;
          delete cleanDbCopy._parseWarnings;
          cleanDbCopy.schemaVersion = 3;
          masterDb.push(cleanDbCopy);
          if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.renderTable === 'function') {
            RuleMaster.renderTable();
          }
        }
      }

      if (!character.gearPool) character.gearPool = [];
      const cat = mapEntryToGearCategory(item);
      const rawSlot = (item.slot && item.slot !== 'None') ? item.slot : (item.item?.slot && item.item.slot !== 'None' ? item.item.slot : '');
      const isBeltItem = rawSlot.toLowerCase().includes('belt') || cat === 'Consumable';
      const itemWeight = Number(item.weightLb ?? item.weight) || 0;
      const itemCost = Number(item.priceGp ?? item.item?.price ?? item.gpValue ?? item.cost) || 0;
      const itemCl = item.casterLevel ?? item.item?.casterLevel;
      const rawItemText = typeof item.text === 'string' ? item.text : (item.text?.summary || '');
      const itemDesc = cleanPoolItemDescription(item.benefit || item.description || item.shortDescription || rawItemText || '');

      const newId = Date.now();
      const rollEff = Array.isArray(item.effects) ? item.effects.find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage') && e.dice) : null;
      const acEff = Array.isArray(item.effects) ? item.effects.find(e => e && e.type === 'stat' && Array.isArray(e.targets) && e.targets.some(t => t === 'ac.armor' || t === 'ac.shield')) : null;
      const baseDice = item.weapon?.damageDice || (rollEff && rollEff.dice) || item.dice;
      const baseDmgType = item.weapon?.dmgType || (rollEff && rollEff.dmgType) || item.dmgType;
      const baseCritMin = Number(item.weapon?.effectiveCritRange || item.weapon?.baseCritRange || item.critRange || item.critMin || item.weaponMeta?.critMin) || undefined;
      const baseCritMult = Number(item.weapon?.critMultiplier || item.critMult || item.weaponMeta?.critMult) || undefined;
      const baseHanded = item.weapon?.handedness || item.handedness || item.weaponMeta?.handedness;
      const baseAcBonus = item.armor?.armorBonus !== undefined
        ? (Number(item.armor.armorBonus) + (Number(item.armor.enhancementBonus ?? item.enhancementBonus) || 0))
        : (item.acBonus !== undefined ? item.acBonus : (acEff ? Number(acEff.value ?? acEff.val) : undefined));
      character.gearPool.push({
        schemaVersion: 3,
        id: newId,
        baseItemId: item.baseItemId || item.id || null,
        name: item.name,
        masterDbName: item.name,
        category: cat,
        slot: rawSlot || cat,
        qty: 1,
        weight: itemWeight,
        cost: itemCost,
        desc: itemDesc,
        material: item.material || null,
        enhancementBonus: Number(item.enhancementBonus) || 0,
        enhancements: Array.isArray(item.enhancements) ? item.enhancements : [],
        effects: Array.isArray(item.effects) ? JSON.parse(JSON.stringify(item.effects)) : [],
        ...(Array.isArray(item.powers) && item.powers.length > 0 ? { powers: JSON.parse(JSON.stringify(item.powers)) } : {}),
        ...(itemCl ? { casterLevel: itemCl } : {}),
        ...(item.item && typeof item.item === 'object' ? { item: JSON.parse(JSON.stringify(item.item)) } : {}),
        ...(Array.isArray(item.choices) && item.choices.length > 0 ? {
          choices: JSON.parse(JSON.stringify(item.choices)),
          choice: item.chosenOption || item.choice || item.choices[0]?.options?.[0] || '',
          chosenOption: item.chosenOption || item.choice || item.choices[0]?.options?.[0] || ''
        } : {}),
        ...(item.weapon ? { weapon: JSON.parse(JSON.stringify(item.weapon)) } : {}),
        ...(item.armor ? { armor: JSON.parse(JSON.stringify(item.armor)) } : {}),
        modes: Array.isArray(item.modes) ? JSON.parse(JSON.stringify(item.modes)) : [],
        weaponMeta: item.weaponMeta ? JSON.parse(JSON.stringify(item.weaponMeta)) : null,
        armorMeta: item.armorMeta ? JSON.parse(JSON.stringify(item.armorMeta)) : null,
        ruleFlags: item.ruleFlags ? JSON.parse(JSON.stringify(item.ruleFlags)) : {},
        tacticalBadges: Array.isArray(item.tacticalBadges) ? JSON.parse(JSON.stringify(item.tacticalBadges)) : [],
        dice: baseDice,
        dmgType: baseDmgType,
        critMin: baseCritMin,
        critRange: baseCritMin,
        critMult: baseCritMult,
        handedness: baseHanded,
        acBonus: baseAcBonus,
        maxDex: item.armor?.maxDex !== undefined ? item.armor.maxDex : (item.maxDex !== undefined ? item.maxDex : item.armorMeta?.maxDex),
        checkPenalty: item.armor?.armorCheckPenalty !== undefined ? item.armor.armorCheckPenalty : (item.checkPenalty !== undefined ? item.checkPenalty : item.armorMeta?.acp),
        spellFailure: item.armor?.arcaneSpellFailure !== undefined ? item.armor.arcaneSpellFailure : (item.spellFailure !== undefined ? item.spellFailure : item.armorMeta?.asf),
        isBelt: isBeltItem,
        isEquipped: false
      });

      // If weapon, sync with weapons array (Pure V3 weapon chassis, effects[] & modes[])
      if (cat === 'Weapon') {
        if (!character.weapons) character.weapons = [];
        const hasWep = character.weapons.some(w => (w.name || '').toLowerCase() === item.name.toLowerCase());
        if (!hasWep) {
          const extraRolls = Array.isArray(item.effects)
            ? item.effects.filter(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage') && e.dice && e.source !== 'Base Weapon')
            : [];
          const wCritMin = baseCritMin || 20;
          const wCritMult = baseCritMult || 2;
          character.weapons.push({
            schemaVersion: 3,
            id: item.id || ('wep_' + String(item.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '_')),
            baseItemId: item.baseItemId || item.id || null,
            name: item.name,
            grip: (typeof RuleEngine !== 'undefined' && RuleEngine.isTwoHandedWeapon && RuleEngine.isTwoHandedWeapon(item)) ? '2-Hand' : '1-Hand',
            handedness: baseHanded,
            dice: baseDice || '1d8',
            weapon: item.weapon ? JSON.parse(JSON.stringify(item.weapon)) : {
              category: item.category || 'Martial',
              handedness: baseHanded || '1h',
              damageDice: baseDice || '1d8',
              dmgType: baseDmgType || 'Slashing',
              baseCritRange: wCritMin,
              effectiveCritRange: wCritMin,
              critMultiplier: wCritMult,
              enhancementBonus: Number(item.enhancementBonus) || 0
            },
            effects: Array.isArray(item.effects) ? JSON.parse(JSON.stringify(item.effects)) : [],
            modes: Array.isArray(item.modes) ? JSON.parse(JSON.stringify(item.modes)) : [],
            weaponMeta: item.weaponMeta ? JSON.parse(JSON.stringify(item.weaponMeta)) : null,
            ruleFlags: item.ruleFlags ? JSON.parse(JSON.stringify(item.ruleFlags)) : {},
            tacticalBadges: Array.isArray(item.tacticalBadges) ? JSON.parse(JSON.stringify(item.tacticalBadges)) : [],
            critMin: wCritMin,
            rawCritMin: wCritMin,
            critMult: wCritMult,
            enhancementBonus: Number(item.enhancementBonus) || 0,
            dmgType: baseDmgType || 'Slashing',
            isLight: Boolean(item.isLight || (baseHanded && String(baseHanded).toLowerCase().includes('light')) || (typeof RuleEngine !== 'undefined' && RuleEngine.isLightWeapon && RuleEngine.isLightWeapon(item))),
            bonusType: 'enhancement',
            tags: item.tags || [],
            keen: Boolean(item.ruleFlags && item.ruleFlags.keen)
          });
        }
      }

      // If consumable, sync with consumables array
      if (cat === 'Consumable') {
        if (!character.consumables) character.consumables = [];
        const hasCons = character.consumables.some(c => (c.name || '').toLowerCase() === item.name.toLowerCase());
        if (!hasCons) {
          character.consumables.push({
            name: item.name,
            qty: 1,
            effect: itemDesc || 'Potion effect'
          });
        }
      }

      // Attach embedded V3 modes[] from item
      let attachedChildCount = 0;
      const itemModes = Array.isArray(item.modes) ? item.modes : [];
      if (itemModes.length > 0) {
        itemModes.forEach(mode => {
          // Skip weapon grip modes (primary-head, offhand-head, 2h-single) so they aren't added as separate items or tactical riders
          if (mode.handedness || mode.id === 'primary-head' || mode.id === 'offhand-head' || mode.id === '2h-single' || mode.ruleFlags?.doubleWeapon || mode.ruleFlags?.doubleWeaponOffHand) {
            return;
          }
          const modeClean = (mode.name || mode.label || '').replace(/^↳\s*/, '').trim();
          if (!modeClean) return;
          const modeRoll = Array.isArray(mode.effects) ? mode.effects.find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage')) : null;
          const modeDice = (modeRoll && modeRoll.dice) || mode.dice || '';
          const modeDmgType = (modeRoll && modeRoll.dmgType) || 'Energy';
          if (mode.action?.toLowerCase().includes('action') || (mode.duration && mode.duration !== 'Continuous')) {
            if (!character.specialAbilities) character.specialAbilities = [];
            if (!character.specialAbilities.some(a => (a.name || '').toLowerCase() === modeClean.toLowerCase())) {
              character.specialAbilities.push({
                name: modeClean,
                source: item.name,
                action: mode.action || 'Standard Action',
                duration: mode.duration || 'Special',
                benefit: mode.benefit || mode.description || '',
                dice: modeDice,
                active: false
              });
              attachedChildCount++;
            }
          }
          if (modeDice) {
            if (!Array.isArray(character.tacticalRiders)) character.tacticalRiders = [];
            if (!character.tacticalRiders.some(m => (m.name || '').toLowerCase() === modeClean.toLowerCase())) {
              character.tacticalRiders.push({
                schemaVersion: 3,
                id: mode.id || ('rider_' + modeClean.toLowerCase().replace(/[^a-z0-9]+/g, '_')),
                name: modeClean,
                source: item.name,
                active: true,
                effects: [{ type: 'roll', kind: 'Damage', dice: modeDice, dmgType: modeDmgType }],
                notes: mode.benefit || mode.description || ''
              });
              attachedChildCount++;
            }
          }
        });
      }

      saveStateToStorage(true);
      syncInventoryStore();
      if (window.CharStore && typeof window.CharStore.recompute === 'function') window.CharStore.recompute();
      renderInventory();
      renderConsumables();
      if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
        window.Sheet.bus.emit(['inventory', 'combat', 'effects'], { source: 'inventory:addPool' });
      }
      if (window.Sheet && window.Sheet.gear && typeof window.Sheet.gear.scheduleRender === 'function') {
        window.Sheet.gear.scheduleRender();
      }

      if (btnEl) {
        btnEl.innerHTML = attachedChildCount > 0 ? `<span>✅</span> <span>Added (+${attachedChildCount} Powers)</span>` : '<span>✅</span> <span>Added</span>';
        btnEl.classList.remove('bg-emerald-700', 'hover:bg-emerald-600');
        btnEl.classList.add('bg-slate-700', 'text-emerald-300', 'cursor-default');
        btnEl.disabled = true;

        setTimeout(() => {
          const searchInp = document.getElementById('pool-modal-search');
          if (!searchInp || !searchInp.value.trim()) {
            if (typeof renderUnaddedMasterDbItems === 'function') {
              renderUnaddedMasterDbItems(_currentPoolCategoryFilter || 'all');
            }
          }
        }, 500);
      } else {
        closeAddPoolItemModal();
        if (attachedChildCount > 0) {
          showToast(`"${item.name}" and ${attachedChildCount} linked sub-abilities added to your Inventory!`, 'success', { wrap: true });
        } else {
          showToast(`"${item.name}" added to your Inventory!`, 'success', { wrap: true });
        }
      }
    }

    function addAiItemToPoolAndDb(idx, btnEl = null) {
      const item = window._poolCurrentAiEntries?.[idx];
      if (!item) return;

      // Normalize AI entry to Canonical V3 and store in masterDb
      const v3Item = (typeof RuleMaster !== 'undefined' && typeof RuleMaster.normalizeEntry === 'function')
        ? RuleMaster.normalizeEntry(item)
        : Object.assign({ schemaVersion: 3, effects: [] }, item);
      if (v3Item && typeof v3Item === 'object') v3Item.schemaVersion = 3;

      let dbAdded = 0;
      const inSrd = typeof SrdCompendium !== 'undefined' && SrdCompendium._ready && Boolean(SrdCompendium.getById(v3Item.id) || SrdCompendium.getByName(v3Item.name));
      const exists = masterDb.some(m => (m.name || '').toLowerCase().trim() === (v3Item.name || '').toLowerCase().trim());
      if (!exists && !inSrd) {
        masterDb.push(v3Item);
        dbAdded++;
      }

      if (dbAdded > 0) {
        saveStateToStorage();
        if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.renderTable === 'function') {
          RuleMaster.renderTable();
        }
      }

      if (!character.gearPool) character.gearPool = [];
      const cat = mapEntryToGearCategory(v3Item);
      const isBeltItem = (v3Item.slot || '').toLowerCase().includes('belt') || cat === 'Consumable';

      const newId = Date.now();
      const aiRollEff = Array.isArray(v3Item.effects) ? v3Item.effects.find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage') && e.dice) : null;
      character.gearPool.push({
        schemaVersion: 3,
        id: newId,
        baseItemId: v3Item.baseItemId || v3Item.id || null,
        name: v3Item.name,
        masterDbName: v3Item.name,
        category: cat,
        slot: v3Item.slot && v3Item.slot !== 'None' ? v3Item.slot : cat,
        qty: 1,
        weight: Number(v3Item.weightLb ?? v3Item.weight) || 0,
        cost: Number(v3Item.priceGp ?? (v3Item.item && v3Item.item.price) ?? v3Item.cost) || 0,
        desc: v3Item.benefit || (typeof v3Item.text === 'string' ? v3Item.text : '') || v3Item.description || '',
        ...(v3Item.casterLevel || (v3Item.item && v3Item.item.casterLevel) ? { casterLevel: v3Item.casterLevel || v3Item.item.casterLevel } : {}),
        effects: Array.isArray(v3Item.effects) ? JSON.parse(JSON.stringify(v3Item.effects)) : [],
        ...(Array.isArray(v3Item.powers) && v3Item.powers.length > 0 ? { powers: JSON.parse(JSON.stringify(v3Item.powers)) } : {}),
        ...(v3Item.weapon ? { weapon: JSON.parse(JSON.stringify(v3Item.weapon)) } : {}),
        ...(v3Item.armor ? { armor: JSON.parse(JSON.stringify(v3Item.armor)) } : {}),
        modes: Array.isArray(v3Item.modes) ? JSON.parse(JSON.stringify(v3Item.modes)) : [],
        isBelt: isBeltItem,
        isEquipped: false
      });

      if (cat === 'Weapon') {
        if (!character.weapons) character.weapons = [];
        const hasWep = character.weapons.some(w => (w.name || '').toLowerCase() === v3Item.name.toLowerCase());
        if (!hasWep) {
          const wDice = v3Item.weapon?.damageDice || (aiRollEff && aiRollEff.dice) || v3Item.dice || '1d8';
          const wType = v3Item.weapon?.dmgType || (aiRollEff && aiRollEff.dmgType) || v3Item.dmgType || 'Slashing';
          const wCritMin = v3Item.weapon?.effectiveCritRange || v3Item.weapon?.baseCritRange || v3Item.weaponMeta?.critMin || v3Item.critMin || 20;
          const wCritMult = v3Item.weapon?.critMultiplier || v3Item.weaponMeta?.critMult || v3Item.critMult || 2;
          character.weapons.push({
            schemaVersion: 3,
            id: v3Item.id || ('wep_' + String(v3Item.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '_')),
            baseItemId: v3Item.baseItemId || v3Item.id || null,
            name: v3Item.name,
            grip: v3Item.slot === 'Main Hand' ? '1-Hand' : '2-Hand',
            dice: wDice,
            weapon: v3Item.weapon ? JSON.parse(JSON.stringify(v3Item.weapon)) : {
              category: v3Item.category || 'Martial',
              handedness: v3Item.slot === 'Main Hand' ? '1h' : '2h',
              damageDice: wDice,
              dmgType: wType,
              baseCritRange: wCritMin,
              effectiveCritRange: wCritMin,
              critMultiplier: wCritMult,
              enhancementBonus: Number(v3Item.enhancementBonus) || 0
            },
            effects: Array.isArray(v3Item.effects) ? JSON.parse(JSON.stringify(v3Item.effects)) : [],
            modes: Array.isArray(v3Item.modes) ? JSON.parse(JSON.stringify(v3Item.modes)) : [],
            critMin: wCritMin,
            critMult: wCritMult,
            enhancementBonus: Number(v3Item.enhancementBonus) || 0,
            dmgType: wType,
            bonusType: 'enhancement',
            tags: v3Item.tags || []
          });
        }
      }

      if (cat === 'Consumable') {
        if (!character.consumables) character.consumables = [];
        const hasCons = character.consumables.some(c => (c.name || '').toLowerCase() === v3Item.name.toLowerCase());
        if (!hasCons) {
          character.consumables.push({
            name: v3Item.name,
            qty: 1,
            effect: v3Item.benefit || 'Potion effect'
          });
        }
      }

      // Also attach V3 embedded modes[] to character
      let attachedChildCount = 0;
      const aiModes = Array.isArray(v3Item.modes) ? v3Item.modes : [];
      if (aiModes.length > 0) {
        aiModes.forEach(mode => {
          const modeClean = (mode.name || mode.label || '').replace(/^↳\s*/, '').trim();
          const modeRoll = Array.isArray(mode.effects) ? mode.effects.find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage')) : null;
          const modeDice = (modeRoll && modeRoll.dice) || mode.dice || '';
          const modeDmgType = (modeRoll && modeRoll.dmgType) || 'Energy';
          if (mode.action?.toLowerCase().includes('action') || (mode.duration && mode.duration !== 'Continuous')) {
            if (!character.specialAbilities) character.specialAbilities = [];
            if (!character.specialAbilities.some(a => (a.name || '').toLowerCase() === modeClean.toLowerCase())) {
              character.specialAbilities.push({
                name: modeClean,
                source: v3Item.name,
                action: mode.action || 'Standard Action',
                duration: mode.duration || 'Special',
                benefit: mode.benefit || mode.description || '',
                dice: modeDice,
                active: false
              });
              attachedChildCount++;
            }
          }
          if (modeDice) {
            if (!Array.isArray(character.tacticalRiders)) character.tacticalRiders = [];
            if (!character.tacticalRiders.some(m => (m.name || '').toLowerCase() === modeClean.toLowerCase())) {
              character.tacticalRiders.push({
                schemaVersion: 3,
                id: mode.id || ('rider_' + modeClean.toLowerCase().replace(/[^a-z0-9]+/g, '_')),
                name: modeClean,
                source: v3Item.name,
                active: true,
                effects: [{ type: 'roll', kind: 'Damage', dice: modeDice, dmgType: modeDmgType }],
                notes: mode.benefit || mode.description || ''
              });
              attachedChildCount++;
            }
          }
        });
      }

      saveStateToStorage(true);
      syncInventoryStore();
      if (window.CharStore && typeof window.CharStore.recompute === 'function') window.CharStore.recompute();
      renderInventory();
      renderConsumables();
      if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
        window.Sheet.bus.emit(['inventory', 'combat', 'effects'], { source: 'inventory:addPool' });
      }
      if (window.Sheet && window.Sheet.gear && typeof window.Sheet.gear.scheduleRender === 'function') {
        window.Sheet.gear.scheduleRender();
      }

      if (btnEl) {
        btnEl.innerHTML = attachedChildCount > 0 ? `<span>✅</span> <span>Added (+${attachedChildCount} Powers)</span>` : '<span>✅</span> <span>Added</span>';
        btnEl.classList.remove('bg-emerald-600', 'hover:bg-emerald-500');
        btnEl.classList.add('bg-slate-700', 'text-emerald-300', 'cursor-default');
        btnEl.disabled = true;
      } else {
        closeAddPoolItemModal();
        if (attachedChildCount > 0) {
          showToast(`"${item.name}" and ${attachedChildCount} sub-powers saved to Master DB and added to your Inventory!`, 'success', { wrap: true });
        } else {
          showToast(`"${item.name}" saved to Master DB and added to your Inventory!`, 'success', { wrap: true });
        }
      }
    }

    // ====================================================
    // ⚒️ V2 LEGO FORGE, SRD COMPENDIUM & EMBEDDED MODES INTEGRATION
    // ====================================================
    function addV2ItemToCharacterGearPool(v2Item) {
      if (!v2Item || !character) return;
      syncInventoryStore();
      window.CharStore.dispatch({ type: 'inventory/addPoolItem', payload: { item: v2Item } });
      renderAll({ skipRecompute: true });
      if (typeof showDiceTopToast === 'function') {
        showDiceTopToast({
          icon: '⚒️',
          title: 'Item Added to Inventory',
          breakdown: `"${v2Item.name}" added to your Inventory.`,
          total: `${Number(v2Item.priceGp ?? v2Item.cost ?? 0).toLocaleString('tr-TR')} gp`
        });
      }
    }

    // Rule Crafter editing (rename, effects, powers): weapon/armor/shield chassis and permanent magic items
    // (slotted or slotless wondrous items, rings, rods, staffs). Consumables, tools and crystals stay read-only.
    const FORGE_EDITABLE_GEAR_CATEGORIES = ['Weapon', 'Armor', 'Shield', 'Head', 'Headband', 'Eyes', 'Neck', 'Shoulders', 'Body', 'Chest', 'Torso', 'Belt', 'Bracers', 'Gloves', 'Ring', 'Boots', 'Rod', 'Staff', 'Wondrous'];
    function isForgeEditableItem(item) {
      if (!item || !item.name || item.name === '-') return false;
      const directCat = String(item.category || item.type || '').trim();
      if (['Weapon', 'Armor', 'Shield'].includes(directCat)) return true;
      const mapped = typeof mapEntryToGearCategory === 'function' ? mapEntryToGearCategory(item) : 'Other';
      return FORGE_EDITABLE_GEAR_CATEGORIES.includes(mapped);
    }
    window.isForgeEditableItem = isForgeEditableItem;

    function applyForgedItemUpdate(originalItem, targetSlotKey, forgedV2Item) {
      if (!forgedV2Item || !character) return;
      syncInventoryStore();
      const oldName = String(originalItem?.name || '').trim();
      const newName = String(forgedV2Item.name || oldName || 'Forged Item').trim();
      const newCost = Number(forgedV2Item.priceGp ?? forgedV2Item.cost) || 0;
      window.CharStore.dispatch({
        type: 'inventory/reforgeItem',
        payload: {
          targetContext: { originalItem, targetSlotKey },
          itemData: forgedV2Item
        }
      });
      renderAll({ skipRecompute: true });
      if (typeof showDiceTopToast === 'function') {
        showDiceTopToast({
          icon: '⚒️',
          title: 'Item Crafted',
          breakdown: oldName && oldName !== newName
            ? `"${oldName}" reforged into "${newName}".`
            : `"${newName}" properties updated in Rule Crafter.`,
          total: `${newCost.toLocaleString('en-US')} gp`
        });
      }
    }

    function buildItemRuleCrafterDraft(sourceItem) {
      const bridge = window.CharStore && window.CharStore.StudioBridge;
      const doc = (window.CharStore && typeof window.CharStore.getDoc === 'function' && window.CharStore.getDoc()) || character;
      if (!sourceItem || typeof sourceItem !== 'object') {
        return {
          schemaVersion: 3,
          blueprint: 'weapon',
          id: 'crafted_item_' + Date.now(),
          name: 'Custom Weapon',
          source: 'Homebrew',
          effects: []
        };
      }
      const existingCustom = sourceItem.customEntryId && doc && doc.customEntries && doc.customEntries[sourceItem.customEntryId]
        ? doc.customEntries[sourceItem.customEntryId]
        : null;
      const comp = window.SrdCompendium;
      let srdBase = null;
      if (comp && typeof comp.getById === 'function') {
        const lookupId = sourceItem.baseItemId || sourceItem.id || '';
        if (lookupId) srdBase = comp.getById(lookupId);
        if (!srdBase && sourceItem.name && typeof comp.getByName === 'function') {
          const strippedName = String(sourceItem.name)
            .replace(/^\+\d+\s+/, '')
            .replace(/\b(Masterwork|Mithral|Adamantine|Cold Iron|Alchemical Silver|Darkwood|Dragonhide|Keen|Flaming|Frost|Shock|Holy|Unholy|Ghost Touch|Speed|Vorpal)\b\s*/gi, '')
            .trim();
          srdBase = comp.getByName(sourceItem.name) || (strippedName ? comp.getByName(strippedName) : null);
        }
      }
      const catRaw = String(sourceItem.category || sourceItem.type || (srdBase && (srdBase.category || srdBase.type)) || 'Weapon');
      const kind = /armor|shield/i.test(catRaw) || /armor|shield/i.test(String((srdBase && srdBase.type) || ''))
        ? 'armor'
        : (/weapon/i.test(catRaw) || /weapon/i.test(String((srdBase && srdBase.type) || '')) ? 'weapon' : 'item');

      const seedSource = existingCustom || srdBase || sourceItem;
      let draft = (bridge && typeof bridge.toV3CrafterDraft === 'function')
        ? bridge.toV3CrafterDraft(seedSource, kind)
        : JSON.parse(JSON.stringify(seedSource));

      draft.schemaVersion = 3;
      const instanceId = sourceItem.customEntryId || ('crafted_item_' + Date.now() + '_' + Math.floor(Math.random() * 1000));
      draft.id = instanceId;
      draft.baseEntryId = sourceItem.baseItemId || (srdBase && srdBase.id) || draft.baseEntryId || null;
      draft.origin = {
        mode: 'variant',
        srdId: (srdBase && srdBase.id) || sourceItem.baseItemId || '',
        srdName: (srdBase && srdBase.name) || sourceItem.name || ''
      };
      if (sourceItem.name) draft.name = sourceItem.name;
      if (sourceItem.baseItemId || (srdBase && srdBase.id)) {
        draft.baseItemId = sourceItem.baseItemId || srdBase.id;
      }
      if (sourceItem.material) draft.material = sourceItem.material;
      else if (sourceItem.masterwork && !draft.material && !sourceItem.enhancementBonus) draft.material = 'masterwork';
      if (sourceItem.enhancementBonus !== undefined) draft.enhancementBonus = Number(sourceItem.enhancementBonus) || 0;
      if (Array.isArray(sourceItem.enhancements) && sourceItem.enhancements.length > 0) {
        draft.enhancements = sourceItem.enhancements.slice();
      }
      if (sourceItem.augmentCrystal) draft.augmentCrystal = JSON.parse(JSON.stringify(sourceItem.augmentCrystal));
      else if (sourceItem.crystal && sourceItem.crystal.id) draft.augmentCrystal = { id: sourceItem.crystal.id, tier: sourceItem.crystal.tier || 'least' };
      if (Array.isArray(sourceItem.effects) && sourceItem.effects.length > 0 && !existingCustom) {
        draft.effects = _stripRedundantChassisKeenEffects(JSON.parse(JSON.stringify(sourceItem.effects)), draft.enhancements);
      } else if (Array.isArray(draft.effects) && draft.effects.length > 0) {
        draft.effects = _stripRedundantChassisKeenEffects(draft.effects, draft.enhancements);
      }
      if (sourceItem.canShieldBash === false && !existingCustom) {
        draft.canShieldBash = false;
      } else if (!existingCustom && (sourceItem.weapon || sourceItem.dice || sourceItem.critMin || sourceItem.critMult) && kind === 'armor') {
        const sw = sourceItem.weapon || {};
        // Bash chassis defaults come from the engine's single shield-bash builder (size table, light/heavy, spikes).
        const bash = (window.RuleEngine && typeof window.RuleEngine.buildShieldBashWeapon === 'function')
          ? window.RuleEngine.buildShieldBashWeapon(sourceItem, null) || {}
          : {};
        draft.weapon = Object.assign({}, draft.weapon || {}, {
          category: 'Shield',
          handedness: sw.handedness || sourceItem.handedness || bash.handedness || 'One-Handed',
          damageDice: sw.damageDice || sourceItem.dice || bash.dice || '1d4',
          dmgType: sw.dmgType || sourceItem.dmgType || 'Bludgeoning',
          baseCritRange: Number(sw.baseCritRange || sw.effectiveCritRange || sourceItem.critMin) || 20,
          effectiveCritRange: Number(sw.effectiveCritRange || sourceItem.critMin) || 20,
          critMultiplier: Number(sw.critMultiplier || sourceItem.critMult) || 2,
          rangeIncrement: sw.rangeIncrement != null ? sw.rangeIncrement : (sourceItem.rangeIncrement ?? null)
        });
      }
      if (!draft.text && (sourceItem.text || sourceItem.desc)) draft.text = sourceItem.text || sourceItem.desc;
      return { draft, kind };
    }

    function convertV3CraftedEntryToInventoryItem(v3Entry, originalItem, saveScope) {
      if (!v3Entry || typeof v3Entry !== 'object') return null;
      const comp = window.SrdCompendium;
      const assembler = window.ItemAssembler;
      const engine = window.RuleEngine;
      const doc = (window.CharStore && typeof window.CharStore.getDoc === 'function' && window.CharStore.getDoc()) || character;
      const instanceId = (originalItem && originalItem.customEntryId) || ('crafted_item_' + Date.now() + '_' + Math.floor(Math.random() * 1000));
      const v3Saved = JSON.parse(JSON.stringify(v3Entry));
      v3Saved.schemaVersion = 3;
      v3Saved.id = instanceId;
      v3Saved._crafterOverride = true;

      let assembled = null;
      // Wondrous items carry a baseItemId too, but are not weapon/armor chassis for ItemAssembler.
      const isChassisItem = v3Entry.blueprint === 'weapon' || v3Entry.blueprint === 'armor'
        || (v3Entry.blueprint !== 'wondrous' && Boolean(v3Entry.baseItemId || v3Entry.weapon || v3Entry.armor));
      if (isChassisItem && assembler && typeof assembler.assemble === 'function' && comp) {
        let baseLookup = v3Entry.baseItemId || (originalItem && originalItem.baseItemId) || '';
        const normStub = String(baseLookup).replace(/^shield_/, '').replace(/_/g, '-');
        let baseRef = baseLookup ? (
          comp.getById(baseLookup) ||
          (v3Entry.blueprint === 'armor'
            ? (comp.getById('arm-' + String(baseLookup).replace(/_/g, '-')) || comp.getById('shd-' + normStub) || comp.getById('shd-' + normStub + '-shield'))
            : comp.getById('wpn-' + String(baseLookup).replace(/_/g, '-')))
        ) : null;
        if (!baseRef && v3Entry.origin && v3Entry.origin.srdId) baseRef = comp.getById(v3Entry.origin.srdId);
        if (!baseRef && v3Entry.origin && v3Entry.origin.srdName && typeof comp.getByName === 'function') baseRef = comp.getByName(v3Entry.origin.srdName);
        if (baseRef) {
          const rawMat = String(v3Entry.material || 'standard').trim();
          const isMwOnly = rawMat === 'masterwork';
          const matId = (!rawMat || rawMat === 'standard' || isMwOnly)
            ? null
            : (rawMat.startsWith('mat-') ? rawMat : ('mat-' + rawMat.replace(/_/g, '-')));
          const enhIds = Array.isArray(v3Entry.enhancements)
            ? v3Entry.enhancements.map(eid => {
                const s = String(eid || '').trim();
                if (!s) return null;
                if (s.startsWith('enh-')) return s;
                const clean = s.replace(/_[wa]$/, '').replace(/_/g, '-');
                return 'enh-' + clean;
              }).filter(Boolean)
            : [];
          let crystalId = null;
          if (v3Entry.augmentCrystal && v3Entry.augmentCrystal.id) {
            const cid = String(v3Entry.augmentCrystal.id);
            const ctier = String(v3Entry.augmentCrystal.tier || 'least').toLowerCase();
            if (cid.startsWith('crys-')) {
              const hasTierSuffix = /-(least|lesser|greater)$/i.test(cid);
              const tiered = hasTierSuffix ? cid : `${cid}-${ctier}`;
              crystalId = (!hasTierSuffix && window.SrdCompendium?.getById?.(tiered)) ? tiered : cid;
            } else {
              crystalId = `crys-${cid.replace(/_/g, '-')}-${ctier}`;
            }
          }
          try {
            assembled = assembler.assemble({
              baseItem: baseRef,
              baseItemId: baseRef.id,
              material: matId,
              masterwork: isMwOnly || (Number(v3Entry.enhancementBonus) || 0) > 0,
              enhancementBonus: Number(v3Entry.enhancementBonus) || 0,
              enhancements: enhIds,
              crystal: crystalId
            });
          } catch (e) {
            assembled = null;
          }
        }
      }

      const customEffects = _stripRedundantChassisKeenEffects(
        Array.isArray(v3Entry.effects) ? JSON.parse(JSON.stringify(v3Entry.effects)) : [],
        v3Entry.enhancements
      );
      const evalExtra = (engine && typeof engine.evaluateV3Entry === 'function')
        ? engine.evaluateV3Entry({
            schemaVersion: 3,
            id: instanceId,
            name: v3Entry.name,
            blueprint: v3Entry.blueprint,
            effects: customEffects
          }, { character: doc })
        : { ruleFlags: {}, tacticalBadges: [] };

      const out = assembled ? Object.assign({}, assembled) : {
        schemaVersion: 3,
        id: (originalItem && originalItem.id) || instanceId,
        name: v3Entry.name,
        category: v3Entry.blueprint === 'weapon' ? 'Weapon' : (v3Entry.blueprint === 'armor' ? ((v3Entry.armor && v3Entry.armor.armorType === 'Shield') ? 'Shield' : 'Armor') : ((v3Entry.item && /Potion|Scroll|Wand/i.test(v3Entry.item.subtype || '')) ? 'Consumable' : 'Wondrous Item')),
        slot: (v3Entry.item && v3Entry.item.slot) || (v3Entry.blueprint === 'weapon' ? 'mainHand' : (v3Entry.blueprint === 'armor' ? ((v3Entry.armor && v3Entry.armor.armorType === 'Shield') ? 'offHand' : 'armor') : 'Slotless')),
        weight: (originalItem && Number(originalItem.weight)) || 0,
        cost: Number(v3Entry.gpValue ?? (v3Entry.item && v3Entry.item.price) ?? (originalItem && originalItem.cost)) || 0,
        priceGp: Number(v3Entry.gpValue ?? (v3Entry.item && v3Entry.item.price) ?? (originalItem && originalItem.cost)) || 0,
        material: v3Entry.material && v3Entry.material !== 'standard' ? v3Entry.material : null,
        enhancementBonus: Number(v3Entry.enhancementBonus) || 0,
        enhancements: Array.isArray(v3Entry.enhancements) ? v3Entry.enhancements.slice() : [],
        effects: [],
        ruleFlags: {},
        tacticalBadges: Array.isArray(v3Entry.tacticalBadges) ? v3Entry.tacticalBadges.slice() : []
      };

      out.schemaVersion = 3;
      out.customEntryId = instanceId;
      out._crafterOverride = true;
      out._statsHydrated = true;
      out.name = v3Entry.name || out.name;
      // An assembled weapon chassis reports its proficiency group ("Martial") as category; inventory rows use "Weapon".
      if (v3Entry.blueprint === 'weapon' || (v3Entry.weapon && !v3Entry.armor && v3Entry.blueprint !== 'armor')) out.category = 'Weapon';
      else if (!isChassisItem && originalItem && originalItem.category && originalItem.category !== 'Other') {
        // Non-chassis magic items keep their inventory category/slot (e.g. "Wondrous" / "Slotless", "Neck").
        out.category = originalItem.category;
        if (originalItem.slot && !(v3Entry.item && v3Entry.item.slot)) out.slot = originalItem.slot;
      }
      out.powers = Array.isArray(v3Entry.powers) ? JSON.parse(JSON.stringify(v3Entry.powers)) : [];
      if (Array.isArray(v3Entry.modes) && v3Entry.modes.length > 0) {
        out.modes = JSON.parse(JSON.stringify(v3Entry.modes));
      }
      const explicitGp = v3Entry.gpValue !== undefined ? (Number(v3Entry.gpValue) || 0) : ((v3Entry.item && v3Entry.item.price !== undefined) ? (Number(v3Entry.item.price) || 0) : null);
      if (explicitGp !== null && (explicitGp > 0 || !assembled)) {
        out.cost = explicitGp;
        out.priceGp = explicitGp;
        out.gpValue = explicitGp;
      } else if (out.cost > 0) {
        out.priceGp = out.cost;
        out.gpValue = out.cost;
      }
      if (v3Entry.text) {
        // Full rulebook text lives in `text` (inspect view only); inventory rows use the generated shortDescription.
        out.text = v3Entry.text;
      }
      if (v3Entry.canShieldBash === false) {
        out.canShieldBash = false;
        delete out.weapon;
        delete out.dice;
        delete out.critMin;
        delete out.critRange;
        delete out.critMult;
      } else if (v3Entry.weapon && typeof v3Entry.weapon === 'object') {
        const w = v3Entry.weapon;
        const rollDmg = customEffects.find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage') && e.dice);
        const isKeenW = Boolean(
          w.keen
          || (out.ruleFlags && out.ruleFlags.keen)
          || (evalExtra.ruleFlags && evalExtra.ruleFlags.keen)
          || (Array.isArray(v3Entry.enhancements) && v3Entry.enhancements.some(e => /keen/i.test(String((e && typeof e === 'object') ? (e.id || e.name || '') : (e || '')))))
          || customEffects.some(e => e && e.type === 'effect' && e.effectKind === 'ruleSwitch' && String(e.flag || '').toLowerCase() === 'keen')
        );
        const baseCrit = Number(w.baseCritRange || out.weapon?.baseCritRange || out.critMin) || 20;
        let effCrit = Number(w.effectiveCritRange || w.baseCritRange) || out.critMin || baseCrit;
        if (isKeenW) {
          const doubledMin = Math.max(2, 21 - (21 - Math.min(20, Math.max(2, baseCrit))) * 2);
          effCrit = Math.min(effCrit, doubledMin);
        }
        out.handedness = w.handedness || out.handedness;
        out.critMin = effCrit;
        out.critRange = out.critMin;
        out.critMult = Number(w.critMultiplier) || out.critMult || 2;
        out.dice = w.damageDice || (rollDmg && rollDmg.dice) || out.dice || out.weapon?.damageDice;
        out.dmgType = w.dmgType || w.damageType || (rollDmg && rollDmg.dmgType) || out.dmgType || out.weapon?.dmgType;
        out.weapon = Object.assign({}, out.weapon || {}, {
          category: w.category || out.weapon?.category || 'Martial',
          handedness: out.handedness || 'One-Handed',
          damageDice: out.dice || '1d8',
          dmgType: out.dmgType || 'Slashing',
          baseCritRange: baseCrit,
          effectiveCritRange: out.critMin,
          keen: isKeenW || Boolean(out.weapon?.keen),
          critMultiplier: out.critMult,
          rangeIncrement: w.rangeIncrement != null ? w.rangeIncrement : (out.weapon?.rangeIncrement ?? null),
          enhancementBonus: Number(v3Entry.enhancementBonus) || 0
        });
        out.weaponMeta = Object.assign({}, out.weaponMeta || {}, {
          category: out.weapon.category,
          handedness: out.weapon.handedness,
          critMin: out.critMin,
          critMult: out.critMult,
          rangeIncrement: out.weapon.rangeIncrement
        });
      }
      if (v3Entry.armor && typeof v3Entry.armor === 'object') {
        const a = v3Entry.armor;
        const enh = Number(v3Entry.enhancementBonus) || 0;
        const baseArmorBonus = Number(a.armorBonus) || 0;
        const totalAc = baseArmorBonus + enh;
        const isShield = a.armorType === 'Shield' || out.category === 'Shield';
        out.category = isShield ? 'Shield' : 'Armor';
        out.acBonus = totalAc;
        out.maxDex = a.maxDex;
        out.checkPenalty = Number(a.armorCheckPenalty) || 0;
        out.spellFailure = Number(a.arcaneSpellFailure) || 0;
        out.armor = Object.assign({}, out.armor || {}, {
          armorType: a.armorType || (isShield ? 'Shield' : 'Light'),
          armorBonus: baseArmorBonus,
          enhancementBonus: enh,
          maxDex: a.maxDex,
          armorCheckPenalty: out.checkPenalty,
          arcaneSpellFailure: out.spellFailure
        });
        out.armorMeta = Object.assign({}, out.armorMeta || {}, {
          armorType: out.armor.armorType,
          acBonus: totalAc,
          maxDex: a.maxDex,
          acp: out.checkPenalty,
          asf: out.spellFailure
        });
      }

      out.effects = customEffects;
      if (evalExtra.ruleFlags && typeof evalExtra.ruleFlags === 'object') {
        out.ruleFlags = Object.assign({}, out.ruleFlags || {}, evalExtra.ruleFlags);
      }
      if (Array.isArray(evalExtra.tacticalBadges) && evalExtra.tacticalBadges.length > 0) {
        out.tacticalBadges = Array.from(new Set((out.tacticalBadges || []).concat(evalExtra.tacticalBadges)));
      }

      if (doc) {
        if (!doc.customEntries || typeof doc.customEntries !== 'object' || Array.isArray(doc.customEntries)) {
          doc.customEntries = {};
        }
        doc.customEntries[instanceId] = v3Saved;
      }
      if (saveScope === 'campaign' && window.CharStore && window.CharStore.StudioBridge && typeof window.CharStore.StudioBridge.saveFromCrafter === 'function') {
        window.CharStore.StudioBridge.saveFromCrafter(v3Saved, { saveScope: 'campaign', originalId: instanceId });
      }
      out.shortDescription = getItemShortDescription(Object.assign({}, out, { shortDescription: '' }));
      return out;
    }

    function openForgeForPoolItem(itemId) {
      const item = (character.gearPool || []).find(p => p && String(p.id) === String(itemId));
      if (!item) return;
      if (window.CalmModals && typeof window.CalmModals.close === 'function') {
        window.CalmModals.close(window.CalmModals.IDS?.SLOT_EQUIP || 'calm-modal-slot-equip');
      }
      if (window.DnDUI && typeof window.DnDUI.openRuleCrafter === 'function') {
        const { draft, kind } = buildItemRuleCrafterDraft(item);
        window.DnDUI.openRuleCrafter({
          entry: draft,
          kind,
          originalId: draft.id,
          allowCharacterScope: true,
          context: { allowCharacterScope: true, kind, blueprint: (draft && draft.blueprint) || (kind === 'item' ? 'wondrous' : kind), originalName: item.name || '' },
          onSave: (msg) => {
            const craftedItem = convertV3CraftedEntryToInventoryItem(msg.entry, item, msg.saveScope);
            if (craftedItem) applyForgedItemUpdate(item, null, craftedItem);
          }
        });
      }
    }
    window.openForgeForPoolItem = openForgeForPoolItem;

    function openForgeForSlotItem(slotKey) {
      const slotData = character.bodySlots?.[slotKey];
      if (!slotData || !slotData.name || slotData.name === '-') return;
      const cleanSlotName = String(slotData.name || '').toLowerCase().trim();
      const hasPoolLink = slotData.poolItemId !== undefined && slotData.poolItemId !== null && slotData.poolItemId !== '';
      const poolMatch = (hasPoolLink && (character.gearPool || []).find(p => p && String(p.id) === String(slotData.poolItemId)))
        || (character.gearPool || []).find(p => p && String(p.name || '').toLowerCase().trim() === cleanSlotName);
      const sourceItem = poolMatch || slotData;
      if (window.CalmModals && typeof window.CalmModals.close === 'function') {
        window.CalmModals.close(window.CalmModals.IDS?.SLOT_EQUIP || 'calm-modal-slot-equip');
      }
      if (window.DnDUI && typeof window.DnDUI.openRuleCrafter === 'function') {
        const { draft, kind } = buildItemRuleCrafterDraft(sourceItem);
        window.DnDUI.openRuleCrafter({
          entry: draft,
          kind,
          originalId: draft.id,
          allowCharacterScope: true,
          context: { allowCharacterScope: true, kind, blueprint: (draft && draft.blueprint) || (kind === 'item' ? 'wondrous' : kind), slotKey, originalName: sourceItem.name || '' },
          onSave: (msg) => {
            const craftedItem = convertV3CraftedEntryToInventoryItem(msg.entry, sourceItem, msg.saveScope);
            if (craftedItem) applyForgedItemUpdate(sourceItem, slotKey, craftedItem);
          }
        });
      }
    }
    window.openForgeForSlotItem = openForgeForSlotItem;

    function openForgeForSpotlightItem(idx, isAi = false) {
      const item = isAi ? window._poolCurrentAiEntries?.[idx] : window._poolCurrentMatches?.[idx];
      if (!item) return;
      if (window.DnDUI && typeof window.DnDUI.openRuleCrafter === 'function') {
        const { draft, kind } = buildItemRuleCrafterDraft(item);
        window.DnDUI.openRuleCrafter({
          entry: draft,
          kind,
          originalId: draft.id,
          allowCharacterScope: true,
          context: { allowCharacterScope: true, kind, blueprint: (draft && draft.blueprint) || (kind === 'item' ? 'wondrous' : kind), originalName: item.name || '' },
          onSave: (msg) => {
            const craftedItem = convertV3CraftedEntryToInventoryItem(msg.entry, null, msg.saveScope);
            if (craftedItem) {
              closeAddPoolItemModal();
              addV2ItemToCharacterGearPool(craftedItem);
            }
          }
        });
      }
    }
    window.openForgeForSpotlightItem = openForgeForSpotlightItem;

    function openCharacterCompendiumDrawer(defaultCategory = 'all_gear') {
      if (window.CalmModals && window.CalmModals.isCalmActive()) {
        const catMap = { Armor: 'armor', Weapon: 'weapon', Consumable: 'potion', Crystal: 'crystal', Item: 'wondrous', all_gear: 'all' };
        window.CalmModals.openAddItemModal({ category: catMap[defaultCategory] || 'all' });
        return;
      }
      if (window.DnDUI && typeof window.DnDUI.openCompendiumDrawer === 'function') {
        window.DnDUI.openCompendiumDrawer({
          defaultTab: 'custom',
          category: defaultCategory,
          onSelect: (entry) => addV2ItemToCharacterGearPool(entry)
        });
      }
    }

    function selectActiveWeaponMode(modeId) {
      if (!character || !Array.isArray(character.weapons)) return;
      const wep = character.weapons.find(w => w.name === character.activeWeapon) || character.weapons[0];
      if (!wep) return;
      const nextModeId = (wep.activeModeId === modeId) ? null : modeId;
      const dbWep = typeof findMasterItem === 'function'
        ? findMasterItem(wep.name)
        : (window.SrdCompendium && typeof window.SrdCompendium.getByName === 'function' ? window.SrdCompendium.getByName(wep.name) : null);
      const modesList = (Array.isArray(wep.modes) && wep.modes.length > 0) ? wep.modes : (Array.isArray(dbWep?.modes) ? dbWep.modes : []);
      const chosenMode = nextModeId ? modesList.find(m => (m.id || m.name) === nextModeId) : null;
      const chosenRoll = chosenMode && Array.isArray(chosenMode.effects)
        ? chosenMode.effects.find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'))
        : null;
      const modeDice = (chosenRoll && chosenRoll.dice) || chosenMode?.dice || '';
      const rider = (chosenMode && modeDice) ? {
        id: chosenMode.id || '',
        name: `${wep.name}: ${chosenMode.name || chosenMode.label}`,
        dice: modeDice,
        dmgType: (chosenRoll && chosenRoll.dmgType) || 'Energy'
      } : null;
      const nextModeGrip = (chosenMode && (String(chosenMode.handedness || '').toLowerCase() === '2h' || chosenMode.grip === '2-Hand')) || /(?:^|[-_])2h$|two[- ]?hand/i.test(String(nextModeId || ''))
        ? '2-Hand'
        : ((chosenMode && (String(chosenMode.handedness || '').toLowerCase() === '1h' || chosenMode.grip === '1-Hand')) || /(?:^|[-_])1h$|one[- ]?hand/i.test(String(nextModeId || ''))
          ? '1-Hand'
          : (!nextModeId && /(?:^|[-_])2h$|two[- ]?hand/i.test(String(wep.activeModeId || '')) ? '1-Hand' : undefined));
      // Store reducer: weapon.activeModeId, doc.activeModes[weaponId|name] and the damage rider (see combat/selectWeaponMode)
      CharStore.dispatch({
        type: 'combat/selectWeaponMode',
        payload: { weaponId: wep.id || '', weaponName: wep.name, modeId, rider, ...(nextModeGrip ? { grip: nextModeGrip } : {}) },
        label: `Weapon Mode: ${wep.name}`,
        meta: { label: `Weapon Mode: ${wep.name}`, cloudSync: false }
      });
      if (typeof window !== 'undefined' && window.Sheet && window.Sheet.regions && window.Sheet.regions.owns('combat')) {
        if (window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
          window.Sheet.bus.emit(['combat', 'defense'], { source: 'combat:weapon-mode' });
        }
        if (typeof patchCockpitDOM === 'function') patchCockpitDOM();
      } else {
        recalculateOffense();
      }
    }

    // ====================================================
    // 🧪 HIZLI TÜKETİM, ASALAR VE SİHİRLİ EŞYA SİSTEMİ
    // (İyileşme, Saldırı/Hasar Asaları ve Günlük Şarj Takibi)
    // ====================================================

    // Kontrol: Silah mı ve büyüsel saldırı/iyileştirme özelliği yok mu?
    function isWeaponWithoutMagicOrHealing(item, slotKey = '') {
      if (!item) return false;
      const name = (item.name || '').toLowerCase().trim();
      const desc = (item.desc || item.effect || '').toLowerCase().trim();
      const cat = item.category || (typeof mapEntryToGearCategory === 'function' ? mapEntryToGearCategory(item) : '');
      const catLower = String(cat || '').toLowerCase().trim();
      const typeLower = String(item.type || '').toLowerCase().trim();
      const effSlotKey = slotKey || item.slotKey || '';
      const combined = name + ' ' + desc;

      // Exclude non-gear rule entries (feats, special abilities, boons, spells, maneuvers, etc.)
      if (['feat', 'special ability', 'dm grant', 'homebrew', 'boon', 'class feature', 'racial trait', 'spell', 'maneuver', 'stance'].includes(catLower)) {
        return true;
      }

      // Asalar, iksirler, parşömenler asla silah sayılmaz
      if (/wand|scroll|potion/i.test(name)) return false;

      // Exclude physical Armor and Shield items unless they explicitly have dailyCharges, charges > 0, or an active mode
      const isArmorOrShield = (
        catLower === 'armor' ||
        catLower === 'shield' ||
        typeLower === 'armor' ||
        typeLower === 'shield' ||
        effSlotKey === 'armor' ||
        (effSlotKey === 'offHand' && /shield|buckler/i.test(name + ' ' + catLower))
      );
      if (isArmorOrShield) {
        const hasExplicitChargesOrActiveMode = (
          Number(item.dailyCharges?.max || item.dailyCharges) > 0 ||
          Number(item.charges) > 0 ||
          (Array.isArray(item.modes) && item.modes.some(m => m && m.actionType && m.actionType !== 'passive'))
        );
        return !hasExplicitChargesOrActiveMode;
      }

      // 1. Silah kategorisi veya tanınan silah ismi kontrolü
      const isWeaponCat = (cat === 'Weapon' || catLower === 'weapon' || typeLower === 'weapon');
      const isWeaponSlot = (effSlotKey === 'mainHand' || effSlotKey === 'offHand');
      const knownWeapons = [
        'dagger', 'rapier', 'longsword', 'shortsword', 'greatsword', 'scimitar',
        'falchion', 'handaxe', 'battleaxe', 'greataxe', 'halberd', 'spear', 'longspear',
        'mace', 'heavy mace', 'light mace', 'morningstar', 'warhammer', 'club', 'quarterstaff',
        'flail', 'heavy flail', 'shortbow', 'longbow', 'composite shortbow', 'composite longbow',
        'light crossbow', 'heavy crossbow', 'hand crossbow', 'sling', 'dart', 'javelin',
        'shuriken', 'kama', 'nunchaku', 'siangham', 'sai', 'kukri', 'spiked chain', 'bastard sword',
        'dwarven waraxe', 'gnome hooked hammer', 'orc double axe', 'dire flail', 'two-bladed sword'
      ];
      const isKnownWeapon = knownWeapons.some(w => name === w || name.startsWith(w + ' ') || name.startsWith(w + '+'));

      if (!isWeaponCat && !isWeaponSlot && !isKnownWeapon) {
        return false;
      }

      // 2. Büyüsel saldırı veya iyileştirme özelliği var mı?
      // A) Günlük şarj kontrolü (örn: 3/day, 1/gün vb.)
      const charges = ensureItemDailyCharges(item);
      if (charges && typeof charges.max === 'number' && charges.max > 0) {
        return false; // Günlük büyü/özelliği var, tutulsun
      }

      // B) İyileştirme özelliği
      const hasHealing = /cure|heal|healing/i.test(combined);

      // C) Büyüsel saldırı veya hasar etkisi (örn: Fireball, Magic Missile, Lightning, 1d6 ateş hasarı vb.)
      const hasSpellAttack = /(?:fireball|magic missile|lightning|scorching|cone of cold|ice storm|flame strike|vampiric touch|shocking grasp|inflict)/i.test(combined) ||
                             /(?:spell attack|spell-like|sla\b|(?:\d+)\s*\/\s*day)/i.test(combined) ||
                             /damage.*(?:fire|cold|acid|electric|force)/i.test(desc);

      if (hasHealing || hasSpellAttack) {
        return false; // Büyüsel saldırı veya iyileştirme özelliği var, tutulsun
      }

      // Normal silah (büyüsel saldırı veya iyileştirme özelliği yok) -> Hızlı Tüketimden çıkarılsın!
      return true;
    }

    // Günlük Şarj Takip Edici (Örn: Witchlight Reservoir 5 charges/day, Boots of Speed 10 rounds/day, Ring of Sending 3/day)
    function ensureItemDailyCharges(item) {
      if (!item) return null;
      if (item.dailyCharges && typeof item.dailyCharges.max === 'number') {
        if (item.dailyCharges.current === undefined) item.dailyCharges.current = item.dailyCharges.max;
        if (!item.dailyCharges.unit) item.dailyCharges.unit = 'charges';
        return item.dailyCharges;
      }
      const lowerName = (item.name || '').toLowerCase();
      if (lowerName.includes('healing belt')) {
        item.dailyCharges = { current: 3, max: 3, unit: 'charges', recharge: 'long_rest' };
        return item.dailyCharges;
      }
      if (lowerName.includes('witchlight reservoir')) {
        item.dailyCharges = { current: 5, max: 5, unit: 'charges', recharge: 'long_rest' };
        return item.dailyCharges;
      }
      if (lowerName.includes('boots of speed')) {
        item.dailyCharges = { current: 10, max: 10, unit: 'rounds', recharge: 'long_rest' };
        return item.dailyCharges;
      }
      if (lowerName.includes('belt of battle')) {
        item.dailyCharges = { current: 3, max: 3, unit: 'charges', recharge: 'long_rest' };
        return item.dailyCharges;
      }
      const combined = `${item.name || ''} ${item.desc || ''} ${item.effect || ''} ${item.benefit || ''}`;
      const match = combined.match(/(\d+)\s*(?:charges?|rounds?|uses?|times?)?\s*(?:\/|\s*per\s*|\s*x\s*|\s*a\s*)\s*day/i);
      if (match) {
        const maxVal = parseInt(match[1]) || 1;
        let unit = 'charges';
        const matchedStr = match[0].toLowerCase();
        if (matchedStr.includes('round')) unit = 'rounds';
        else if (matchedStr.includes('use')) unit = 'uses';
        item.dailyCharges = { current: maxVal, max: maxVal, unit: unit, recharge: 'long_rest' };
        return item.dailyCharges;
      }
      return null;
    }

    function spendSlotCharge(slotKey, amount = 1) {
      const item = character.bodySlots?.[slotKey];
      if (!item) return;
      syncInventoryStore();
      window.CharStore.dispatch({ type: 'inventory/adjustSlotCharge', payload: { slotKey, delta: -Math.abs(Number(amount) || 1) } });
      const out = window.CharStore.getLastOutcome ? window.CharStore.getLastOutcome() : null;
      if (out && out.status === 'charges_exhausted') {
        showDiceTopToast({
          icon: '⏳',
          title: item.name || 'Charged Item',
          breakdown: 'All daily charges expended! Resets on a Long Rest (☀️).',
          total: '0 Charges'
        });
        return;
      }
      renderAll({ skipRecompute: true });
      const dcNow = character.bodySlots?.[slotKey]?.dailyCharges || out?.dailyCharges;
      if (dcNow) {
        showDiceTopToast({
          icon: '⚡',
          title: item.name || 'Charge Expended',
          breakdown: `Expended ${amount} charge(s). Remaining: ${dcNow.current}/${dcNow.max} ${dcNow.unit || 'charges'}.`,
          total: `${dcNow.current}/${dcNow.max}`
        });
      }
    }

    function restoreSlotCharge(slotKey, amount = 1) {
      const item = character.bodySlots?.[slotKey];
      if (!item) return;
      syncInventoryStore();
      window.CharStore.dispatch({ type: 'inventory/adjustSlotCharge', payload: { slotKey, delta: Math.abs(Number(amount) || 1) } });
      renderAll({ skipRecompute: true });
    }

    function isItemBuffActive(item) {
      if (!item || !Array.isArray(character.buffs)) return false;
      const cleanName = (item.name || '').toLowerCase();
      return character.buffs.some(b => b.active && (
        (b.source && b.source.toLowerCase().includes(cleanName)) ||
        (cleanName.includes('boots of speed') && (b.name || '').toLowerCase().includes('haste')) ||
        ((b.name || '').toLowerCase().includes(cleanName))
      ));
    }

    // Boots of Speed (DMG p.248) grant the haste spell: its V3 effect (effects[] + ruleFlags) comes from the SRD record.
    function getSrdHasteEffect() {
      const haste = (typeof SrdCompendium !== 'undefined' && SrdCompendium.getById) ? SrdCompendium.getById('spl-haste') : null;
      return {
        schemaVersion: 3,
        effects: JSON.parse(JSON.stringify(haste?.effects || [])),
        ruleFlags: JSON.parse(JSON.stringify(haste?.ruleFlags || {}))
      };
    }

    function castDailyRoundItem(encodedName, slotKey) {
      const name = decodeURIComponent(encodedName);
      let item = null;
      if (slotKey && character.bodySlots?.[slotKey]) {
        item = character.bodySlots[slotKey];
      }
      if (!item && character.bodySlots) {
        for (const [sk, sItem] of Object.entries(character.bodySlots)) {
          if (sItem && sItem.name === name) {
            item = sItem;
            break;
          }
        }
      }
      if (!item && Array.isArray(character.gearPool)) {
        item = character.gearPool.find(g => g && g.name === name);
      }
      if (!item) return;

      const dc = ensureItemDailyCharges(item);
      if (!dc || dc.current <= 0) {
        showDiceTopToast({
          icon: '⏳',
          title: item.name,
          breakdown: `All daily charges (${dc?.max || 0} ${dc?.unit || 'rounds'}) expended! Resets on a Long Rest (☀️).`,
          total: '0 Rounds'
        });
        return;
      }

      const cleanName = item.name.toLowerCase();
      const isBootsOfSpeed = cleanName.includes('boots of speed');
      const buffSpec = isBootsOfSpeed
        ? {
            id: 'buff_boots_haste',
            name: 'Haste (Boots of Speed)',
            active: true,
            rounds: 1,
            ...getSrdHasteEffect(),
            durationText: '1 Round',
            source: 'Boots of Speed'
          }
        : {
            id: 'buff_' + item.name.replace(/\s+/g, '_').toLowerCase(),
            name: item.name,
            active: true,
            rounds: 1,
            durationText: '1 Round',
            source: item.name
          };

      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'inventory/activateDailyChargeItem',
          payload: {
            itemName: item.name,
            slotKey: slotKey || null,
            cost: 1,
            defaultMax: dc.max || 1,
            defaultUnit: dc.unit || 'rounds',
            buff: buffSpec,
            matchBuffByName: isBootsOfSpeed ? 'haste' : null,
            extendRounds: true
          },
          meta: { label: `Activate ${item.name} (1 Rd)` }
        });
        const out = typeof CharStore.getLastOutcome === 'function' ? CharStore.getLastOutcome() : null;
        const remCur = out?.current ?? Math.max(0, (dc.current || 1) - 1);
        const remMax = out?.max ?? dc.max;
        if (isBootsOfSpeed) {
          showDiceTopToast({
            icon: '🏃',
            title: 'Boots of Speed: Activated!',
            breakdown: `Haste activated (+1 Attack, +1 Dodge AC, +30 ft Speed, +1 extra attack on Full Attack). Remaining: ${remCur}/${remMax} Rounds.`,
            total: 'Cast (1 Rd)'
          });
        } else {
          showDiceTopToast({
            icon: '⚡',
            title: `${item.name}: Activated!`,
            breakdown: `Applied to active buffs for 1 round. Remaining: ${remCur}/${remMax} ${dc.unit || 'rounds'}.`,
            total: 'Cast (1 Rd)'
          });
        }
        renderAll({ skipRecompute: true });
      }
    }

    function dischargeDailyRoundItem(encodedName, slotKey) {
      const name = decodeURIComponent(encodedName);
      let item = null;
      if (slotKey && character.bodySlots?.[slotKey]) {
        item = character.bodySlots[slotKey];
      }
      if (!item && character.bodySlots) {
        for (const [sk, sItem] of Object.entries(character.bodySlots)) {
          if (sItem && sItem.name === name) {
            item = sItem;
            break;
          }
        }
      }
      if (!item && Array.isArray(character.gearPool)) {
        item = character.gearPool.find(g => g && g.name === name);
      }
      const cleanName = (item?.name || name).toLowerCase();

      let dischargedCount = 0;
      if (Array.isArray(character.buffs)) {
        character.buffs.forEach(b => {
          const bName = (b.name || '').toLowerCase();
          const bSource = (b.source || '').toLowerCase();
          if (b.active && (
            bSource.includes(cleanName) ||
            bName.includes(cleanName) ||
            (cleanName.includes('boots of speed') && bName.includes('haste'))
          )) {
            b.active = false;
            b.rounds = 0;
            dischargedCount++;
          }
        });
      }

      const dc = item ? ensureItemDailyCharges(item) : null;
      const remStr = dc ? ` (Remaining: ${dc.current}/${dc.max} ${dc.unit || 'rounds'})` : '';

      if (dischargedCount > 0) {
        showDiceTopToast({
          icon: '🛑',
          title: `${item?.name || name}: Ended!`,
          breakdown: `Active spell/item effect ended${remStr}.`,
          total: 'Ended'
        });
      } else {
        showDiceTopToast({
          icon: 'ℹ️',
          title: `${item?.name || name}`,
          breakdown: `No active effect currently running.${remStr}`,
          total: 'Inactive'
        });
      }

      saveStateToStorage(true);
      renderAll();
    }

    function getItemDailyOptions(item) {
      if (!item) return [];
      if (Array.isArray(item.chargeOptions) && item.chargeOptions.length > 0) {
        return item.chargeOptions;
      }
      const itemName = (item.name || '').toLowerCase().trim();
      if (Array.isArray(window.masterDb)) {
        const children = window.masterDb.filter(m => (m.parent || '').toLowerCase().trim() === itemName);
        if (children.length > 0) {
          return children.map(ch => ({
            label: ch.name.replace(/^\u21B3\s*/, ''),
            cost: Number(ch.chargeCost) || 1,
            dice: ch.dice || ch.formula || null,
            effectType: ch.effectType || 'custom',
            type: ch.effectType || 'custom',
            buffName: ch.buffName,
            bonusAtk: ch.bonusAtk,
            bonusDmg: ch.bonusDmg,
            speedBonus: ch.speedBonus
          }));
        }
      }

      if (itemName.includes('healing belt')) {
        return [
          { label: '1 Charge: Heal 2d8 HP', cost: 1, dice: '2d8', effectType: 'heal' },
          { label: '2 Charges: Heal 3d8 HP', cost: 2, dice: '3d8', effectType: 'heal' },
          { label: '3 Charges: Heal 4d8 HP', cost: 3, dice: '4d8', effectType: 'heal' }
        ];
      }
      if (itemName.includes('witchlight reservoir')) {
        return [
          { label: '1 Charge: +2 Melee Damage (1 Rd)', cost: 1, type: 'buff', buffName: 'Witchlight (+2 Damage)', bonusDmg: 2 },
          { label: '2 Charges: +4 Melee Damage (1 Rd)', cost: 2, type: 'buff', buffName: 'Witchlight (+4 Damage)', bonusDmg: 4 },
          { label: '2 Charges: +20 ft Speed (1 Rd)', cost: 2, type: 'buff', buffName: 'Witchlight (+20 ft Speed)', speedBonus: 20 }
        ];
      }
      if (itemName.includes('boots of speed')) {
        return [
          { label: 'Activate (Spend 1 Round)', action: 'cast', cost: 1, type: 'haste' },
          { label: 'End Effect (Dismiss)', action: 'discharge', cost: 0, type: 'discharge' }
        ];
      }
      if (itemName.includes('belt of battle')) {
        return [
          { label: '1 Charge: Extra Move Action', cost: 1, type: 'info', note: 'Granted an extra Move Action!' },
          { label: '2 Charges: Extra Standard Action', cost: 2, type: 'info', note: 'Granted an extra Standard Action!' },
          { label: '3 Charges: Extra Full-Round Action', cost: 3, type: 'info', note: 'Granted an extra Full-Round Action!' }
        ];
      }

      const isRoundUnit = item.dailyCharges && (item.dailyCharges.unit === 'rounds' || item.dailyCharges.unit === 'turn');
      if (isRoundUnit) {
        return [
          { label: 'Activate (Spend 1 Round)', action: 'cast', cost: 1, type: 'cast' },
          { label: 'End Effect (Dismiss)', action: 'discharge', cost: 0, type: 'discharge' }
        ];
      }

      return [
        { label: `Spend 1 ${item.dailyCharges?.unit || 'Charge'}`, cost: 1 }
      ];
    }

    function consumeCockpitDailyItem(encodedName, slotKey) {
      const name = decodeURIComponent(encodedName);
      let item = null;
      let isSlot = false;
      if (slotKey && character.bodySlots?.[slotKey]) {
        item = character.bodySlots[slotKey];
        isSlot = true;
      }
      if (!item && character.bodySlots) {
        for (const [sk, sItem] of Object.entries(character.bodySlots)) {
          if (sItem && sItem.name === name) {
            item = sItem;
            isSlot = true;
            slotKey = sk;
            break;
          }
        }
      }
      if (!item && Array.isArray(character.gearPool)) {
        item = character.gearPool.find(g => g && g.name === name);
      }
      if (!item && Array.isArray(character.consumables)) {
        item = character.consumables.find(c => c && c.name === name);
      }
      if (!item) return;

      const dc = ensureItemDailyCharges(item);
      if (!dc || dc.current <= 0) {
        showDiceTopToast({
          icon: '⏳',
          title: item.name,
          breakdown: `All daily charges (${dc?.max || 0} ${dc?.unit || 'charges'}) expended! Resets on a Long Rest (☀️).`,
          total: '0 Charges'
        });
        return;
      }

      const options = getItemDailyOptions(item);

      if (options.length === 1) {
        executeItemOption(item, options[0]);
        return;
      }

      const currentCharges = dc.current;
      const unitName = dc.unit || 'Charges';
      const actions = options.map((opt) => {
        const cost = Number(opt.cost) || 1;
        const canAfford = currentCharges >= cost;
        let btnClass = 'px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition shadow cursor-pointer inline-flex items-center gap-1.5 ';
        if (!canAfford) {
          btnClass += 'bg-slate-800 text-slate-500 border border-slate-700 opacity-60 cursor-not-allowed';
        } else if (opt.effectType === 'heal' || (opt.dice && opt.dice.includes('d8'))) {
          btnClass += 'bg-emerald-900/90 hover:bg-emerald-700 text-emerald-100 border border-emerald-500/80 active:scale-95';
        } else if (opt.type === 'haste') {
          btnClass += 'bg-cyan-900/90 hover:bg-cyan-700 text-cyan-100 border border-cyan-500/80 active:scale-95';
        } else {
          btnClass += 'bg-amber-950/90 hover:bg-amber-800 text-amber-200 hover:text-white border border-amber-500/80 active:scale-95';
        }

        let diceIcon = '';
        if (opt.dice) {
          diceIcon = getFormulaDiceIconSvg(opt.dice, 'w-3.5 h-3.5 text-amber-300 shrink-0');
        } else if (opt.effectType === 'heal') {
          diceIcon = '💚';
        } else if (opt.type === 'haste') {
          diceIcon = '🏃';
        } else {
          diceIcon = '⚡';
        }

        return {
          label: `${diceIcon}<span>${UI.escapeHtml(opt.label)}</span>`,
          className: btnClass,
          onClick: () => {
            if (!canAfford) {
              showDiceTopToast({ icon: '⚠️', title: 'Insufficient Charges', breakdown: `Requires ${cost} ${unitName}. Available: ${currentCharges}`, total: 'Error' });
              return;
            }
            executeItemOption(item, opt);
          }
        };
      });

      actions.push({
        label: '<span>Cancel</span>',
        className: 'px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white border border-slate-700 transition cursor-pointer',
        onClick: () => {
          const el = document.getElementById('dice-top-toast');
          if (el) el.remove();
        }
      });

      showDiceTopToast({
        icon: '⚡',
        title: `${item.name} (${currentCharges}/${dc.max} ${unitName})`,
        breakdown: 'Select the effect and charges to spend:',
        total: `${currentCharges} ${unitName}`,
        actions: actions
      }, { replaceId: 'dice-roll-active-toast', autoDismiss: false, stack: false });
    }

    function executeItemOption(item, opt) {
      if (!item || !opt) return;

      // Handle round-based Discharge
      if (opt.action === 'discharge' || opt.type === 'discharge') {
        dischargeDailyRoundItem(encodeURIComponent(item.name), item.slotKey);
        return;
      }
      // Handle round-based Cast
      if (opt.action === 'cast' || opt.type === 'cast') {
        castDailyRoundItem(encodeURIComponent(item.name), item.slotKey);
        return;
      }

      const dc = ensureItemDailyCharges(item);
      if (!dc) return;
      const cost = Number(opt.cost) || 1;
      if (dc.current < cost) {
        showDiceTopToast({ icon: '⚠️', title: 'Insufficient Charges', breakdown: `Requires ${cost} ${dc.unit || 'charges'}, available: ${dc.current}`, total: 'Error' });
        return;
      }
      let optBuffSpec = null;
      let matchBuffByName = null;
      if (opt.type === 'haste') {
        matchBuffByName = 'haste';
        optBuffSpec = {
          id: 'buff_boots_haste',
          name: 'Haste (Boots of Speed)',
          active: true,
          ...getSrdHasteEffect(),
          duration: 1,
          durationText: '1 Round',
          source: 'Boots of Speed'
        };
      } else if (opt.type === 'buff' && opt.buffName) {
        optBuffSpec = {
          schemaVersion: 3,
          id: 'buff_' + Date.now(),
          name: opt.buffName,
          active: true,
          effects: [
            ...(Number(opt.bonusAtk) ? [{ type: 'stat', targets: ['attack.all'], mode: 'flat', value: Number(opt.bonusAtk), btype: 'Untyped' }] : []),
            ...(Number(opt.bonusDmg) ? [{ type: 'stat', targets: ['damage.weapon'], mode: 'flat', value: Number(opt.bonusDmg), btype: 'Untyped' }] : []),
            ...(Number(opt.speedBonus) ? [{ type: 'stat', targets: ['speed.land'], mode: 'flat', value: Number(opt.speedBonus), btype: 'Untyped' }] : [])
          ],
          duration: 1,
          durationText: '1 Round',
          source: item.name
        };
      }

      let remCur = Math.max(0, dc.current - cost);
      let remMax = dc.max;
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'inventory/activateDailyChargeItem',
          payload: {
            itemName: item.name,
            slotKey: item.slotKey || null,
            cost,
            defaultMax: dc.max || 1,
            defaultUnit: dc.unit || 'charges',
            buff: optBuffSpec,
            matchBuffByName,
            extendRounds: false
          },
          meta: { label: `Activate ${item.name} (${opt.label || `${cost} charge`})` }
        });
        const out = typeof CharStore.getLastOutcome === 'function' ? CharStore.getLastOutcome() : null;
        if (out && out.current !== undefined) remCur = out.current;
        if (out && out.max !== undefined) remMax = out.max;
      }

      if (typeof consumeActionEconomy === 'function') {
        consumeActionEconomy(opt.action || item.action || 'standard', `${item.name}${opt.label ? ' (' + opt.label + ')' : ''}`);
      }

      if (opt.dice) {
        if ((opt.effectType || 'heal') === 'heal' && typeof parseAndRollDiceFormula === 'function') {
          const parsedHeal = parseAndRollDiceFormula(opt.dice);
          if (parsedHeal) {
            const healAmt = Math.max(0, Number(parsedHeal.grandTotal) || 0);
            if (healAmt > 0 && typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
              CharStore.dispatch({
                type: 'hud/adjustHp',
                payload: { mode: 'heal', amount: healAmt },
                meta: { label: `${item.name} Heal (+${healAmt})`, cloudSync: false }
              });
            }
            const diceSummary = parsedHeal.diceGroups.map(g => `${g.notation}: [${g.rolls.join(', ')}]`).join(' + ');
            const breakdownStr = `${diceSummary || opt.dice} = +${healAmt} HP • Remaining: ${remCur}/${remMax} ${dc.unit || 'charges'}.`;
            if (typeof addDiceHistoryEntry === 'function') {
              addDiceHistoryEntry({
                icon: '💚',
                title: `${item.name} (${opt.label || 'Heal'})`,
                formula: opt.dice,
                breakdown: breakdownStr,
                total: `+${healAmt} HP`
              });
            } else if (typeof showDiceTopToast === 'function') {
              showDiceTopToast({
                icon: '💚',
                title: `${item.name} (${opt.label || 'Heal'})`,
                breakdown: breakdownStr,
                total: `+${healAmt} HP`
              });
            }
            if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
              window.Sheet.results.publish({
                kind: 'heal',
                title: `${item.name} (${opt.label || 'Heal'})`,
                summary: `+${healAmt} HP`,
                total: `+${healAmt} HP`,
                formula: opt.dice,
                breakdown: breakdownStr
              });
            }
          } else {
            rollSpellOrManeuverFormula(opt.dice, `${item.name} (${opt.label})`, { name: item.name, effectType: opt.effectType || 'heal' });
          }
        } else {
          rollSpellOrManeuverFormula(opt.dice, `${item.name} (${opt.label})`, { name: item.name, effectType: opt.effectType || 'heal' });
        }
      } else if (opt.type === 'haste') {
        const bd = `Haste active for 1 round (+1 Attack, +1 Dodge AC, +30 ft Speed, +1 extra attack on Full Attack). Remaining: ${remCur}/${remMax} Rounds.`;
        showDiceTopToast({
          icon: '🏃',
          title: 'Boots of Speed Active!',
          breakdown: bd,
          total: '+1 Rd Haste'
        });
        if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
          window.Sheet.results.publish({ kind: 'buff', title: 'Boots of Speed Active!', summary: '+1 Rd Haste', total: '+1 Rd', breakdown: bd });
        }
      } else if (opt.type === 'buff' && opt.buffName) {
        const bd = `Applied to active buffs for 1 round. Remaining: ${remCur}/${remMax} ${dc.unit || 'charges'}.`;
        showDiceTopToast({
          icon: '⚡',
          title: `${opt.buffName} Active!`,
          breakdown: bd,
          total: 'Active'
        });
        if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
          window.Sheet.results.publish({ kind: 'buff', title: `${opt.buffName} Active!`, summary: '1 Rd Buff', total: 'Active', breakdown: bd });
        }
      } else {
        const bd = `${opt.label || opt.note || 'Spent 1 charge'}. Remaining: ${remCur}/${remMax} ${dc.unit || 'charges'}.`;
        showDiceTopToast({
          icon: '⚡',
          title: `Used ${item.name}!`,
          breakdown: bd,
          total: `${remCur}/${remMax}`
        });
        if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
          window.Sheet.results.publish({ kind: 'item', title: `Used ${item.name}`, summary: `${remCur}/${remMax}`, total: `${remCur}/${remMax}`, breakdown: bd });
        }
      }

      renderAll({ skipRecompute: true });
    }

    function renderConsumables(containerOverride, sheetOverride) {
      if (containerOverride && typeof UI !== 'undefined' && typeof UI.renderConsumablesView === 'function') {
        const sheetView = sheetOverride || (typeof window !== 'undefined' && window.CharStore && typeof window.CharStore.getSheet === 'function' ? window.CharStore.getSheet() : null);
        const cg = sheetView?.inventory?.consumablesGrouped || { allItems: [], byGroup: {} };
        return UI.renderConsumablesView(containerOverride, cg);
      }
      _notifyCalmGearRender();
      if (typeof window !== 'undefined' && window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
        window.Sheet.play.scheduleRender({ dirty: ['items'] });
      }
      return '';
    }

    function emitConsumableUseFeedback(outcome) {
      if (!outcome || !outcome.status) return;
      const name = outcome.name || 'Magic Item';
      const remainingInfo = outcome.remainingInfo || '';

      if (outcome.status === 'healed_minor') {
        addDiceHistoryEntry({
          icon: '💖',
          title: `${name}`,
          formula: '1 HP',
          breakdown: `Cure Minor Wounds: +1 HP • HP: ${outcome.prevHp} ➔ ${outcome.newHp}/${outcome.maxHp} • ${remainingInfo}`,
          total: '+1 HP'
        });
        return;
      }

      if (outcome.status === 'healed_spell') {
        const curedText = Array.isArray(outcome.healCured) && outcome.healCured.length > 0
          ? ` • Cured Conditions: ${outcome.healCured.join(', ')}`
          : '';
        addDiceHistoryEntry({
          icon: '💖',
          title: `${name} (Heal & Cure)`,
          formula: `${outcome.healTotal} HP`,
          breakdown: `Heal: +${outcome.healTotal} HP • HP: ${outcome.prevHp} ➔ ${outcome.newHp}/${outcome.maxHp}${curedText} • ${remainingInfo}`,
          total: `+${outcome.healTotal} HP`
        });
        return;
      }

      if (outcome.status === 'healed_dice') {
        const rollVals = Array.isArray(outcome.rolls) ? outcome.rolls.map(r => (typeof r === 'object' ? r.value : r)) : [];
        const dSides = outcome.diceSides || 8;
        const flatB = Number(outcome.flatBonus) || 0;
        const bonusSuffix = flatB !== 0 ? (flatB > 0 ? `+${flatB}` : `${flatB}`) : '';
        const bonusBreakdown = flatB !== 0 ? ` + ${flatB}` : '';
        addDiceHistoryEntry({
          icon: '💖',
          title: `${name}`,
          formula: `${outcome.diceCount}d${dSides}${bonusSuffix}`,
          breakdown: `${outcome.diceCount}d${dSides} [${rollVals.join(' + ')}]${bonusBreakdown} • HP: ${outcome.prevHp} ➔ ${outcome.newHp}/${outcome.maxHp} • ${remainingInfo}`,
          total: `+${outcome.healTotal} HP`
        });
        return;
      }

      if (outcome.status === 'damage_roll') {
        const dp = outcome.damagePlan || {};
        const rolls = Array.isArray(outcome.rolls) ? outcome.rolls : [];
        const totalDamage = outcome.totalDamage || 0;
        let breakdownText = '';
        if (dp.isMagicMissile) {
          breakdownText = `${dp.missiles} Missiles: [${rolls.map(v => `${v}+1`).join(' + ')}] = ${totalDamage} Force Damage • ${remainingInfo}`;
        } else {
          breakdownText = `${dp.formula} [${rolls.join(' + ')}]${dp.flatBonus ? ` + ${dp.flatBonus}` : ''} = ${totalDamage} ${dp.typeName}${dp.saveDesc ? ` (${dp.saveDesc})` : ''} • ${remainingInfo}`;
        }
        addDiceHistoryEntry({
          icon: dp.icon || '💥',
          title: `${name} (Damage Roll)`,
          formula: dp.formula || 'Damage',
          breakdown: breakdownText,
          total: `${totalDamage} Damage`
        });
        return;
      }

      if (outcome.status === 'cured_debuffs') {
        const curedList = (outcome.curedDebuffs || []).join(', ');
        showDiceTopToast({
          icon: '✨',
          title: name,
          breakdown: `Cured: Removed "${curedList}" and all associated penalties! • ${remainingInfo}`,
          total: 'Cured'
        });
        addDiceHistoryEntry({
          icon: '✨',
          title: `${name} (Cure / Rule)`,
          formula: 'D&D 3.5e RAW',
          breakdown: `Used: ${name} • Cured Condition: ${curedList} • ${remainingInfo}`,
          total: 'Cured'
        });
        return;
      }

      if (outcome.status === 'restoration_no_effect') {
        showDiceTopToast({
          icon: 'ℹ️',
          title: name,
          breakdown: `Used, but no active Energy Drain or Negative Level condition was found on the character. • ${remainingInfo}`,
          total: 'No Effect'
        });
        return;
      }

      if (outcome.status === 'buff_activated') {
        showDiceTopToast({
          icon: '🧪',
          title: name,
          breakdown: `Activated "${outcome.activatedBuff}" (${outcome.activatedSummary || `${outcome.activatedRounds} rounds`}) • ${remainingInfo}`,
          total: 'Active'
        });
        return;
      }

      if (outcome.status === 'daily_used' && outcome.dailyCharges) {
        showDiceTopToast({
          icon: '💍',
          title: name,
          breakdown: `Magic item property activated • ${remainingInfo}`,
          total: `${outcome.dailyCharges.current}/${outcome.dailyCharges.max}`
        });
        return;
      }

      showDiceTopToast({
        icon: '📦',
        title: name,
        breakdown: `Used • ${remainingInfo}`,
        total: '✔'
      });
    }

    function consumeItem3D(sourceType, idOrIdx) {
      const activeDoc = (typeof window !== 'undefined' && window.CharStore && typeof window.CharStore.getDoc === 'function' && window.CharStore.getDoc())
        ? window.CharStore.getDoc()
        : character;

      let item = null;
      if (sourceType === 'slot') {
        item = activeDoc.bodySlots?.[idOrIdx];
      } else if (sourceType === 'pool' || sourceType === true) {
        item = (activeDoc.gearPool || []).find(p => p && String(p.id) === String(idOrIdx));
      } else {
        const numIdx = Number(idOrIdx);
        item = activeDoc.consumables?.[Number.isFinite(numIdx) ? numIdx : idOrIdx];
      }

      if (!item) {
        showDiceTopToast({
          icon: '⚠️',
          title: 'Item Not Found',
          breakdown: 'Item not found in character inventory!',
          total: 'Error'
        });
        return;
      }

      const plan = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.parseConsumablePlan === 'function')
        ? RuleEngine.parseConsumablePlan(item, item.effect || item.desc)
        : { kind: 'other', isHealing: false, isDamage: false, isCure: false, diceCount: 0, diceSides: 0, cureFlags: {} };

      const combinedText = `${item.name || ''} ${item.desc || ''} ${item.effect || ''}`;
      const dailyMatch = combinedText.match(/(\d+)\s*\/\s*day/i);
      const maxDaily = (item.dailyCharges && typeof item.dailyCharges === 'object' && Number(item.dailyCharges.max) > 0)
        ? Number(item.dailyCharges.max)
        : (typeof item.dailyCharges === 'number' && item.dailyCharges > 0
          ? item.dailyCharges
          : (dailyMatch ? parseInt(dailyMatch[1], 10) : 0));
      const isDaily = maxDaily > 0;
      const currentDaily = (item.dailyCharges && typeof item.dailyCharges === 'object' && item.dailyCharges.current !== undefined)
        ? Number(item.dailyCharges.current)
        : maxDaily;

      if (isDaily) {
        if (currentDaily <= 0) {
          showDiceTopToast({
            icon: '⏳',
            title: item.name || 'Magic Item',
            breakdown: 'All daily charges expended! Resets on a Long Rest (☀️).',
            total: `0 / ${maxDaily}`
          });
          return;
        }
      } else {
        const curQty = (item.qty !== undefined && item.qty !== null) ? Number(item.qty) : 1;
        if (curQty <= 0) {
          showDiceTopToast({
            icon: '⚠️',
            title: 'Depleted',
            breakdown: 'You have none of this item remaining!',
            total: '0 Left'
          });
          return;
        }
      }

      const name = item.name || 'Magic Item';
      const dispatchUseAction = (rollsPayload) => {
        const actionObj = {
          type: 'consumable/use',
          label: `Use ${name}`,
          meta: { label: `Use ${name}` },
          payload: {
            sourceType,
            idOrIdx,
            rolls: rollsPayload || null,
            nowTs: Date.now()
          }
        };
        let outcome = null;
        syncInventoryStore();
        window.CharStore.dispatch(actionObj);
        if (typeof window.CharStore.getLastOutcome === 'function') {
          outcome = window.CharStore.getLastOutcome();
        }
        renderAll({ skipRecompute: true });
        if (outcome) {
          emitConsumableUseFeedback(outcome);
        }
      };

      // 1. Healing Dice Pre-Roll (if standard Cure Wounds potion/wand)
      if (plan.isHealing && !plan.isCureMinor && !plan.isHealSpell && plan.diceCount > 0) {
        const diceCount = plan.diceCount || 1;
        const diceSides = plan.diceSides || 8;
        const healRoll = [];
        for (let i = 0; i < diceCount; i++) {
          const val = Math.floor(Math.random() * diceSides) + 1;
          healRoll.push({ type: 'd' + diceSides, value: val });
        }

        const rollsPayload = { healRoll, dmgRoll: null, abilityHealRoll: null };
        if (typeof window !== 'undefined' && window.Dice3D && typeof Dice3D.roll === 'function') {
          try {
            Dice3D.roll(healRoll, () => dispatchUseAction(rollsPayload));
          } catch (_) {
            dispatchUseAction(rollsPayload);
          }
        } else {
          dispatchUseAction(rollsPayload);
        }
        return;
      }

      // 2. Offensive / Damage Wand Pre-Roll
      if (plan.isDamage && plan.diceCount > 0) {
        const dmgRoll = [];
        const dice3dList = [];
        for (let i = 0; i < plan.diceCount; i++) {
          const val = Math.floor(Math.random() * plan.diceSides) + 1;
          dmgRoll.push(val);
          if (dice3dList.length < 6 && [4, 6, 8, 10, 12, 20, 100].includes(plan.diceSides)) {
            dice3dList.push({ type: 'd' + plan.diceSides, value: val });
          }
        }

        const rollsPayload = { healRoll: null, dmgRoll, abilityHealRoll: null };
        if (typeof window !== 'undefined' && window.Dice3D && typeof Dice3D.roll === 'function' && dice3dList.length > 0) {
          try {
            Dice3D.roll(dice3dList, () => dispatchUseAction(rollsPayload));
          } catch (_) {
            dispatchUseAction(rollsPayload);
          }
        } else {
          dispatchUseAction(rollsPayload);
        }
        return;
      }

      // 3. Instant / Non-Dice or Lesser Restoration Consumables
      const abilityHealRoll = (plan.isCure && plan.cureFlags && plan.cureFlags.lesserRestoration)
        ? (Math.floor(Math.random() * 4) + 1)
        : null;
      dispatchUseAction({ healRoll: null, dmgRoll: null, abilityHealRoll });
    }

    if (typeof Actions !== 'undefined' && typeof Actions.register === 'function') {
      Actions.register('consumable:use', (el, dataset) => {
        if (!dataset) return;
        consumeItem3D(dataset.sourceType || 'consumable', dataset.id);
      });
    }

    // Export & Import
    function getExportCharSlug() {
      return ((typeof character !== 'undefined' && character && character.name) ? String(character.name) : 'character')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'character';
    }

    function exportFullBundleJson() {
      const bundle = {
        version: 2,
        lastModified: new Date().toISOString(),
        character: character,
        masterDb: masterDb
      };
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${getExportCharSlug()}_full_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
    }

    function exportCharacterJson() {
      const blob = new Blob([JSON.stringify(character, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${getExportCharSlug()}_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
    }

    function exportMasterDbJson() {
      const exportList = Array.isArray(masterDb) ? masterDb : [];
      if (exportList.length === 0) {
        showToast('There are no custom entries to export in this character\'s Custom DB.', 'info', { wrap: true });
        return;
      }
      const charSlug = getExportCharSlug();
      const dateStr = new Date().toISOString().slice(0, 10);
      const suffix = `custom_db_${dateStr}`;
      const blob = new Blob([JSON.stringify(exportList, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${charSlug}_${suffix}.json`;
      a.click();
    }

    function mergeEntriesIntoCharacterCustomDb(incomingArray) {
      if (!Array.isArray(incomingArray)) return { added: 0, updated: 0 };
      if (!Array.isArray(masterDb)) {
        masterDb = [];
      }
      if (typeof character !== 'undefined' && character) {
        character.customDb = masterDb;
      }
      let added = 0;
      let updated = 0;
      incomingArray.forEach(rawEntry => {
        if (!rawEntry || typeof rawEntry !== 'object') return;
        const normalized = (window.RuleMaster && typeof RuleMaster.ensureV2 === 'function')
          ? RuleMaster.ensureV2(rawEntry)
          : rawEntry;
        if (!normalized.name) return;
        const normId = String(normalized.id || '').toLowerCase().trim();
        const normName = String(normalized.name || '').toLowerCase().trim();
        const normType = String(normalized.type || '').toLowerCase().trim();

        const existingIdx = masterDb.findIndex(existing => {
          if (!existing) return false;
          const exId = String(existing.id || '').toLowerCase().trim();
          const exName = String(existing.name || '').toLowerCase().trim();
          const exType = String(existing.type || '').toLowerCase().trim();
          if (normId && exId && normId === exId) return true;
          return normName && exName === normName && (!normType || !exType || normType === exType);
        });

        if (existingIdx !== -1) {
          masterDb[existingIdx] = normalized;
          updated++;
        } else {
          masterDb.push(normalized);
          added++;
        }
      });
      return { added, updated };
    }

    function _getActiveCharRuleset() {
      const reg = window.RulesetRegistry;
      if (reg && typeof reg.resolveEntityRuleset === 'function') {
        return reg.resolveEntityRuleset(character, { allowLegacyDefault: true }) || 'dnd35';
      }
      return String((character && (character.ruleset || character.rulesetId)) || 'dnd35').trim().toLowerCase();
    }

    function _validateRulesetImport(rawRs, targetRs) {
      const reg = window.RulesetRegistry;
      if (reg && typeof reg.assertCompatible === 'function') {
        return reg.assertCompatible(targetRs, rawRs, { requireActive: true });
      }
      const norm = (rawRs === undefined || rawRs === null || String(rawRs).trim() === '') ? 'dnd35' : String(rawRs).trim().toLowerCase();
      if (norm !== targetRs) return { ok: false, code: 'RULESET_MISMATCH', message: `Ruleset mismatch: ${norm} cannot be imported into ${targetRs}.` };
      return { ok: true, ruleset: targetRs };
    }

    function _validateEntryListRulesets(entries, targetRs, containerRs = null) {
      if (containerRs !== undefined && containerRs !== null && String(containerRs).trim() !== '') {
        const cCheck = _validateRulesetImport(containerRs, targetRs);
        if (!cCheck.ok) return cCheck;
      }
      for (let i = 0; i < entries.length; i++) {
        const ent = entries[i];
        if (!ent || typeof ent !== 'object') continue;
        const eRaw = (ent.ruleset !== undefined && ent.ruleset !== null && String(ent.ruleset).trim() !== '') ? ent.ruleset : ent.rulesetId;
        if (eRaw !== undefined && eRaw !== null && String(eRaw).trim() !== '') {
          const eCheck = _validateRulesetImport(eRaw, targetRs);
          if (!eCheck.ok) return eCheck;
        }
      }
      return { ok: true, ruleset: targetRs };
    }

    function handleCustomDbImportFile(event) {
      const file = event?.target?.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const parsed = JSON.parse(e.target.result);
          const myRs = _getActiveCharRuleset();
          let containerRs = null;
          let entriesToMerge = [];
          if (Array.isArray(parsed)) {
            entriesToMerge = parsed;
          } else if (parsed && typeof parsed === 'object') {
            containerRs = (typeof parsed.pack === 'object' && parsed.pack !== null ? (parsed.pack.ruleset ?? parsed.pack.rulesetId) : null)
              ?? parsed.ruleset ?? parsed.rulesetId
              ?? (parsed.character ? (parsed.character.ruleset ?? parsed.character.rulesetId) : null);
            if (Array.isArray(parsed.customDb)) {
              entriesToMerge = parsed.customDb;
            } else if (Array.isArray(parsed.masterDb)) {
              entriesToMerge = parsed.masterDb;
            } else if (Array.isArray(parsed.entries)) {
              entriesToMerge = parsed.entries;
            } else if (Array.isArray(parsed.rows)) {
              entriesToMerge = parsed.rows;
            } else if (parsed.character && Array.isArray(parsed.character.customDb)) {
              entriesToMerge = parsed.character.customDb;
            } else if (parsed.name && parsed.type) {
              entriesToMerge = [parsed];
            }
            const packId = (typeof parsed.pack === 'object' && parsed.pack !== null)
              ? String(parsed.pack.id || parsed.pack.name || '')
              : String(parsed.pack || parsed.packId || '');
            if (Array.isArray(entriesToMerge)) {
              entriesToMerge = entriesToMerge.map(ent => {
                if (!ent || typeof ent !== 'object') return ent;
                const normPack = (typeof ent.pack === 'object' && ent.pack !== null)
                  ? String(ent.pack.id || ent.pack.name || '')
                  : String(ent.pack || packId || '');
                return normPack ? Object.assign({}, ent, { pack: normPack }) : ent;
              });
            }
          }

          if (entriesToMerge.length === 0) {
            showToast('No valid custom DB entries found in the selected JSON file.', 'error', { wrap: true });
            return;
          }

          const rsCheck = _validateEntryListRulesets(entriesToMerge, myRs, containerRs);
          if (!rsCheck.ok) {
            showToast(rsCheck.message, 'error', { wrap: true });
            return;
          }
          entriesToMerge = entriesToMerge.map(ent => (ent && typeof ent === 'object') ? Object.assign({}, ent, { ruleset: myRs }) : ent);

          const { added, updated } = mergeEntriesIntoCharacterCustomDb(entriesToMerge);
          saveStateToStorage(true);
          if (window.RuleMaster && typeof RuleMaster.renderTable === 'function') {
            RuleMaster.renderTable();
          }
          renderAll();
          if (typeof showToast === 'function') {
            showToast(`Custom DB Import Complete: +${added} new, ${updated} updated (${masterDb.length} total).`, 'success', { wrap: true });
          }
        } catch (err) {
          showToast('Failed to parse Custom DB JSON file: ' + err.message, 'error', { wrap: true });
        } finally {
          event.target.value = '';
        }
      };
      reader.readAsText(file);
    }

    function handleJsonFileUpload(event) {
      const file = event.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const parsed = JSON.parse(e.target.result);
          const myRs = _getActiveCharRuleset();
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && Array.isArray(parsed.entries) && !parsed.character) {
            const isLargeOrV3Pack = parsed.format === 'v3-rule-pack' || parsed.format === 'dnd35-v3-pack' || parsed.entries.length > 50;
            if (isLargeOrV3Pack && window.RulePackImporter && typeof window.RulePackImporter.importParsedPack === 'function') {
              window.RulePackImporter.importParsedPack(parsed, { fileName: file.name, expectedRuleset: myRs }).then(async (savedPack) => {
                let msg = `Custom Rule Pack "${savedPack.name}" installed locally on this device (${savedPack.entryCount} entries — Settings → Sources)!`;
                let tone = 'success';
                if (typeof window.RulePackImporter.autoUploadPackIfAllowed === 'function') {
                  const up = await window.RulePackImporter.autoUploadPackIfAllowed(savedPack.id);
                  if (up && up.uploaded) {
                    msg = `Custom Rule Pack "${savedPack.name}" installed & synced to private cloud (${savedPack.entryCount} entries)!`;
                  } else if (up && up.attempted && up.error) {
                    msg = `Custom Rule Pack "${savedPack.name}" installed locally; cloud sync failed: ${up.error}`;
                    tone = 'warning';
                  }
                }
                showToast(msg, tone, { wrap: true });
                if (typeof CharStore !== 'undefined' && typeof CharStore.recompute === 'function') {
                  try { CharStore.recompute(); } catch (_) {}
                }
                if (window.CalmModals && typeof window.CalmModals.refreshSettingsModal === 'function') {
                  window.CalmModals.refreshSettingsModal();
                }
                renderAll({ allTabs: true });
              }).catch((packErr) => {
                if (typeof reportError === 'function') reportError('char_inventory:importLargePack', packErr);
                showToast('Failed to import rule pack: ' + (packErr?.message || packErr), 'error', { wrap: true });
              });
              return;
            }
            const containerRs = (typeof parsed.pack === 'object' && parsed.pack !== null ? (parsed.pack.ruleset ?? parsed.pack.rulesetId) : null) ?? parsed.ruleset ?? parsed.rulesetId;
            const rsCheck = _validateEntryListRulesets(parsed.entries, myRs, containerRs);
            if (!rsCheck.ok) {
              showToast(rsCheck.message, 'error', { wrap: true });
              return;
            }
            const packId = (typeof parsed.pack === 'object' && parsed.pack !== null)
              ? String(parsed.pack.id || parsed.pack.name || '')
              : String(parsed.pack || parsed.packId || '');
            const entriesToMerge = parsed.entries.map(ent => {
              if (!ent || typeof ent !== 'object') return ent;
              const normPack = (typeof ent.pack === 'object' && ent.pack !== null)
                ? String(ent.pack.id || ent.pack.name || '')
                : String(ent.pack || packId || '');
              return Object.assign({}, ent, { ruleset: myRs }, normPack ? { pack: normPack } : {});
            });
            const { added, updated } = mergeEntriesIntoCharacterCustomDb(entriesToMerge);
            showToast(`DM Rule Pack merged into character! (+${added} added, ${updated} updated, ${masterDb.length} total)`, 'success', { wrap: true });
          } else if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && (parsed.character || parsed.masterDb)) {
            const importedChar = parsed.character || character;
            const reg = window.RulesetRegistry;
            const impRawRs = (importedChar.ruleset ?? importedChar.rulesetId) ?? parsed.ruleset ?? parsed.rulesetId;
            const impRs = reg && typeof reg.normalizeRuleset === 'function' ? reg.normalizeRuleset(impRawRs, { allowLegacyDefault: true }) : (impRawRs || 'dnd35');
            if (!impRs || (reg && typeof reg.isActive === 'function' && !reg.isActive(impRs))) {
              showToast(`Cannot load character: ruleset "${String(impRawRs || impRs)}" is not supported or active yet.`, 'error', { wrap: true });
              return;
            }
            if (character && (character.cloudCampaignId || character.campaignId)) {
              const campCheck = _validateRulesetImport(impRs, myRs);
              if (!campCheck.ok) {
                showToast(campCheck.message, 'error', { wrap: true });
                return;
              }
            }
            if (!Array.isArray(importedChar.customDb)) {
              importedChar.customDb = Array.isArray(parsed.masterDb) ? parsed.masterDb : [];
            }
            const bundleDbCheck = _validateEntryListRulesets(importedChar.customDb, impRs, null);
            if (!bundleDbCheck.ok) {
              showToast(bundleDbCheck.message, 'error', { wrap: true });
              return;
            }
            if (character && (character.cloudCampaignId || character.campaignId)) {
              importedChar.campaignId = character.campaignId || null;
              importedChar.cloudCampaignId = character.cloudCampaignId || null;
            } else {
              delete importedChar.campaignId;
              delete importedChar.cloudCampaignId;
            }
            importedChar.ruleset = impRs;
            if (!importedChar.id) importedChar.id = 'char_' + Date.now();
            if (typeof CharStore !== 'undefined' && typeof CharStore.replaceDoc === 'function') {
              CharStore.replaceDoc(importedChar, { label: `Import Full Bundle (${importedChar.name || 'Character'})`, persist: false });
              character = CharStore.getDoc();
            } else {
              character = importedChar;
            }
            masterDb = character.customDb;
            showToast(`Full Bundle loaded successfully! (${character?.name || '-'}, ${masterDb.length} Custom DB entries)`, 'success', { wrap: true });
          } else if (Array.isArray(parsed)) {
            const rsCheck = _validateEntryListRulesets(parsed, myRs, null);
            if (!rsCheck.ok) {
              showToast(rsCheck.message, 'error', { wrap: true });
              return;
            }
            const taggedEntries = parsed.map(ent => (ent && typeof ent === 'object') ? Object.assign({}, ent, { ruleset: myRs }) : ent);
            const { added, updated } = mergeEntriesIntoCharacterCustomDb(taggedEntries);
            showToast(`Custom DB entries merged! (+${added} added, ${updated} updated, ${masterDb.length} total)`, 'success', { wrap: true });
          } else if (parsed && typeof parsed === 'object' && (parsed.name || parsed.characterName || parsed.abilities)) {
            const reg = window.RulesetRegistry;
            const impRawRs = parsed.ruleset ?? parsed.rulesetId;
            const impRs = reg && typeof reg.normalizeRuleset === 'function' ? reg.normalizeRuleset(impRawRs, { allowLegacyDefault: true }) : (impRawRs || 'dnd35');
            if (!impRs || (reg && typeof reg.isActive === 'function' && !reg.isActive(impRs))) {
              showToast(`Cannot load character: ruleset "${String(impRawRs || impRs)}" is not supported or active yet.`, 'error', { wrap: true });
              return;
            }
            if (character && (character.cloudCampaignId || character.campaignId)) {
              const campCheck = _validateRulesetImport(impRs, myRs);
              if (!campCheck.ok) {
                showToast(campCheck.message, 'error', { wrap: true });
                return;
              }
            }
            if (!Array.isArray(parsed.customDb)) parsed.customDb = [];
            const charDbCheck = _validateEntryListRulesets(parsed.customDb, impRs, null);
            if (!charDbCheck.ok) {
              showToast(charDbCheck.message, 'error', { wrap: true });
              return;
            }
            if (character && (character.cloudCampaignId || character.campaignId)) {
              parsed.campaignId = character.campaignId || null;
              parsed.cloudCampaignId = character.cloudCampaignId || null;
            } else {
              delete parsed.campaignId;
              delete parsed.cloudCampaignId;
            }
            parsed.ruleset = impRs;
            if (!parsed.id) parsed.id = 'char_' + Date.now();
            if (typeof CharStore !== 'undefined' && typeof CharStore.replaceDoc === 'function') {
              CharStore.replaceDoc(parsed, { label: `Import Character (${parsed.name || 'Character'})`, persist: false });
              character = CharStore.getDoc();
            } else {
              character = parsed;
            }
            masterDb = character.customDb;
            showToast(`Character "${character.name || 'Imported'}" loaded successfully!`, 'success', { wrap: true });
          } else {
            showToast('Unrecognized JSON file format.', 'error', { wrap: true });
            return;
          }
          saveStateToStorage(true);
          if (window.RuleMaster && typeof RuleMaster.renderTable === 'function') {
            RuleMaster.renderTable();
          }
          renderAll({ allTabs: true });
        } catch (err) {
          showToast('Failed to parse JSON file: ' + err.message, 'error', { wrap: true });
        } finally {
          event.target.value = '';
        }
      };
      reader.readAsText(file);
    }

    // User Requested Reset Feature
    async function resetToCleanCharacter() {
      if ((await DnDUI.confirm('⚠️ Are you sure you want to reset the current character and start a fresh blank character?', { tone: 'danger' }))) {
        character = {
          schemaVersion: 3,
          name: "New Character",
          classes: "Fighter 1",
          race: "Human",
          level: 1,
          bab: 1,
          baseSpeed: 30,
          abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
          hp: { current: 10, max: 10, temp: 0, nonlethal: 0 },
          acBreakdown: { armor: 0, shield: 0, natural: 0, deflection: 0, size: 0 },
          baseSaves: { fort: 2, ref: 0, will: 0 },
          activeStance: "None",
          activeWeapon: "Longsword",
          activeGrip: "1-Hand",
          tactical: { powerAttack: 0, flanking: false, charge: false, higherGround: false },
          weapons: [{ name: "Longsword", grip: "1-Hand", dice: "1d8", critMin: 19, critMult: 2, dmgType: "Slashing" }],
          tacticalRiders: [],
          spellcasting: { slots: [], knownSpells: [] },
          tomeOfBattle: { readiedManeuvers: [], stancesKnown: [] },
          skills: [],
          consumables: [],
          bodySlots: {},
          gearPool: [],
          levelProgression: [],
          customDb: []
        };
        masterDb = character.customDb;
        saveStateToStorage();
        renderAll();
        showToast('Character reset. Your blank character is ready!', 'success', { wrap: true });
      }
    }

    async function resetAllLocalDataToFactoryDefaults() {
      const confirmed = (await DnDUI.confirm("⚠️ WARNING!\nAll local characters, saved profiles, Master DB cache, and temporary settings in your browser will be wiped and restored to factory defaults.\n\nAre you sure?", { tone: 'danger' }));
      if (!confirmed) return;

      try {
        localStorage.clear();
      } catch (e) {
        console.warn('LocalStorage clear error:', e);
      }

      if (typeof showToast === 'function') {
        showToast('All local data reset to factory defaults. Reloading...', 'success');
      }
      window.location.reload();
    }

    // =========================================================================
    // Phase R4: Delegated Inventory, Silhouette, Pool, Skills & Buffs Actions
    // All handlers strictly use the `(el, data, event)` parameter contract.
    // =========================================================================
    (function registerInventoryDelegatedActions() {
      const actionsApi = (typeof window !== 'undefined' && (window.Actions || window.UI?.Actions))
        || (typeof Actions !== 'undefined' ? Actions : null);
      if (!actionsApi || typeof actionsApi.register !== 'function') return;

      actionsApi.register('inventory:toggle-slot-active', (el, data, event) => {
        if (data && data.slotKey) toggleSlotActive(data.slotKey);
      });
      actionsApi.register('inventory:forge-slot-item', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data && data.slotKey) openForgeForSlotItem(data.slotKey);
      });
      actionsApi.register('inventory:unequip-slot', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data && data.slotKey) unequipSlot(data.slotKey);
      });
      actionsApi.register('inventory:open-slot-equip', (el, data, event) => {
        if (data && data.slotKey) openSlotEquipModal(data.slotKey);
      });
      actionsApi.register('inventory:spend-slot-charge', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data && data.slotKey) spendSlotCharge(data.slotKey, Number(data.amount) || 1);
      });
      actionsApi.register('inventory:restore-slot-charge', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data && data.slotKey) restoreSlotCharge(data.slotKey, Number(data.amount) || 1);
      });
      actionsApi.register('inventory:discharge-daily-round', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data && data.encodedName) dischargeDailyRoundItem(data.encodedName, data.slotKey);
      });
      actionsApi.register('inventory:cast-daily-round', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data && data.encodedName) castDailyRoundItem(data.encodedName, data.slotKey);
      });
      actionsApi.register('inventory:activate-double-twf', (el, data, event) => {
        if (typeof activateWeaponSet === 'function') {
          activateWeaponSet(2);
          renderAll();
        }
      });
      actionsApi.register('inventory:open-companion-modal', (el, data, event) => {
        if (typeof openCompanionModal === 'function') openCompanionModal();
      });
      actionsApi.register('inventory:select-companion', (el, data, event) => {
        if (!data || !data.compId) return;
        syncInventoryStore();
        window.CharStore.dispatch({ type: 'companion/setActive', payload: { compId: data.compId } });
        renderCompanionGearView();
        if (typeof renderCockpitCompanionCard === 'function') renderCockpitCompanionCard();
        if (typeof renderCoreFeatsAndSpecialAbilities === 'function') renderCoreFeatsAndSpecialAbilities();
      });
      actionsApi.register('inventory:toggle-wilding-clasp', (el, data, event) => {
        if (event) event.stopPropagation();
        if (!data || !data.slotKey) return;
        syncInventoryStore();
        window.CharStore.dispatch({
          type: 'inventory/toggleWildingClasp',
          payload: { slotKey: data.slotKey },
          meta: { label: 'Toggle Wilding Clasp' }
        });
        const out = window.CharStore.getLastOutcome ? window.CharStore.getLastOutcome() : null;
        if (typeof renderAll === 'function') renderAll({ skipRecompute: true });
        if (out && typeof showToast === 'function') {
          showToast(out.hasClasp ? `Wilding Clasp attached to ${out.itemName}.` : `Wilding Clasp removed from ${out.itemName}.`, 'info');
        }
      });
      actionsApi.register('inventory:open-companion-equip', (el, data, event) => {
        if (data && data.slotKey) openCompanionEquipModal(data.slotKey);
      });
      actionsApi.register('inventory:unequip-companion-slot', (el, data, event) => {
        if (data && data.slotKey) unequipCompanionSlot(data.slotKey);
      });
      actionsApi.register('inventory:adjust-pool-qty', (el, data, event) => {
        if (data && data.itemId !== undefined) {
          adjustPoolQty(data.itemId, Number(data.delta) || 0);
        }
      });
      actionsApi.register('inventory:use-pool-item', (el, data, event) => {
        if (data && data.itemId !== undefined) {
          consumeItem3D('pool', data.itemId);
        }
      });
      actionsApi.register('inventory:toggle-pool-belt', (el, data, event) => {
        if (data && data.itemId !== undefined) {
          togglePoolBelt(data.itemId);
        }
      });
      actionsApi.register('inventory:equip-pool-item', (el, data, event) => {
        if (data && data.itemId !== undefined) {
          equipPoolItem(data.itemId);
        }
      });
      actionsApi.register('inventory:delete-pool-item', (el, data, event) => {
        if (data && data.itemId !== undefined) {
          deletePoolItem(data.itemId);
        }
      });
      actionsApi.register('inventory:forge-pool-item', (el, data, event) => {
        if (data && data.itemId !== undefined) openForgeForPoolItem(data.itemId);
      });
      actionsApi.register('inventory:open-item-forge', (el, data, event) => {
        const rawQ = String((data && data.query) || '').trim();
        const prefM = rawQ.match(/^(armor|shield|weapon|item|ring|wondrous|equipment|potion|crystal)\s*:\s*/i);
        const prefKey = (prefM && prefM[1].toLowerCase()) || (data && data.prefixKey ? String(data.prefixKey).toLowerCase() : null);
        const cleanQ = rawQ.replace(/^(?:armor|shield|weapon|item|ring|wondrous|equipment|potion|crystal)\s*:\s*/i, '').trim();
        const prefToCat = prefKey
          ? ((prefKey === 'armor' || prefKey === 'shield') ? 'armor'
            : (prefKey === 'weapon' ? 'weapon'
            : (prefKey === 'potion' ? 'potion'
            : (prefKey === 'crystal' ? 'crystal'
            : ((prefKey === 'ring' || prefKey === 'wondrous' || prefKey === 'item') ? 'wondrous' : 'all')))))
          : null;
        const catKey = prefToCat || String((data && data.category) || _currentPoolCategoryFilter || 'all').toLowerCase().trim();
        const bp = catKey === 'weapon'
          ? 'weapon'
          : (catKey === 'armor' ? 'armor' : (catKey === 'crystal' ? 'item_mod' : 'wondrous'));
        const kind = bp === 'wondrous' ? 'item' : bp;
        const isRulePrompt = Boolean(cleanQ && window.RuleMaster && typeof window.RuleMaster._isHomebrewRulePrompt === 'function' && window.RuleMaster._isHomebrewRulePrompt(cleanQ));
        const seedName = isRulePrompt ? cleanQ.split(/[:\n]/)[0].trim() : cleanQ;
        const seededSlot = bp === 'wondrous' ? (_mapSlotKeyToWondrousSlot(data && data.slotKey) || 'Slotless') : '';
        if (window.DnDUI && typeof window.DnDUI.openRuleCrafter === 'function') {
          const seedDraft = {
            schemaVersion: 3,
            blueprint: bp,
            id: 'crafted_item_' + Date.now(),
            name: seedName || (bp === 'armor' ? 'Custom Armor' : (bp === 'item_mod' ? 'Custom Augment Crystal' : (bp === 'wondrous' ? 'Custom Magic Item' : 'Custom Weapon'))),
            source: 'Homebrew',
            item: bp === 'wondrous' ? { subtype: catKey === 'potion' ? 'Potion / Oil' : 'Wondrous Item', slot: seededSlot, price: 0, casterLevel: 1 } : undefined,
            itemModifier: bp === 'item_mod' ? { kind: 'crystal', appliesTo: 'weapon' } : undefined,
            effects: []
          };
          window.DnDUI.openRuleCrafter({
            entry: seedDraft,
            kind,
            originalId: seedDraft.id,
            initialPrompt: cleanQ,
            autoRunPrompt: isRulePrompt,
            allowCharacterScope: true,
            context: {
              allowCharacterScope: true,
              kind,
              blueprint: bp,
              itemFamily: catKey === 'all',
              slotKey: (data && data.slotKey) || null,
              initialPrompt: cleanQ,
              autoRunPrompt: isRulePrompt
            },
            onSave: (msg) => {
              const craftedItem = convertV3CraftedEntryToInventoryItem(msg.entry, null, msg.saveScope);
              if (craftedItem) {
                closeAddPoolItemModal();
                addV2ItemToCharacterGearPool(craftedItem);
              }
            }
          });
          return;
        }
        if (typeof openRuleCrafterModal === 'function') openRuleCrafterModal();
        else if (typeof switchTab === 'function') switchTab('tab-inventory');
      });
      actionsApi.register('inventory:toggle-skill-class', (el, data, event) => {
        if (data && data.skillKey && typeof toggleSkillClass === 'function') {
          toggleSkillClass(data.skillKey);
        }
      });
      actionsApi.register('inventory:roll-skill', (el, data, event) => {
        if (data && data.skillName && typeof rollSkill3D === 'function') {
          rollSkill3D(data.skillName, Number(data.total) || 0, data.subtitle || '');
        }
      });
      actionsApi.register('inventory:adjust-skill-rank', (el, data, event) => {
        if (data && data.skillKey && typeof adjustSkillRank === 'function') {
          adjustSkillRank(data.skillKey, Number(data.delta) || 0);
        }
      });
      actionsApi.register('inventory:toggle-buff-pin', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data && data.buffId !== undefined && typeof toggleBuffCombatPin === 'function') {
          toggleBuffCombatPin(data.buffId);
        }
      });
      actionsApi.register('inventory:toggle-buff-active', (el, data, event) => {
        if (data && data.buffId !== undefined && typeof toggleBuffActive === 'function') {
          toggleBuffActive(data.buffId);
        }
      });
      actionsApi.register('inventory:adjust-buff-rounds', (el, data, event) => {
        if (data && data.buffId !== undefined && typeof adjustBuffRounds === 'function') {
          adjustBuffRounds(data.buffId, Number(data.delta) || 0);
        }
      });
      actionsApi.register('inventory:delete-buff', (el, data, event) => {
        if (data && data.buffId !== undefined && typeof deleteBuff === 'function') {
          deleteBuff(data.buffId);
        }
      });
      actionsApi.register('inventory:open-house-rules', (el, data, event) => {
        if (typeof openHouseRulesModal === 'function') openHouseRulesModal();
      });
      actionsApi.register('inventory:set-item-choice', (el, data, event) => {
        if (!el || !data || !character) return;
        const val = String(el.value || '').trim();
        const applyItemChoice = (obj) => {
          if (!obj || typeof obj !== 'object') return;
          obj.choice = val;
          obj.chosenOption = val;
          if (Array.isArray(obj.choices) && obj.choices[0]) obj.choices[0].value = val;
          const baseClean = String(obj.masterDbName || obj.name || '').replace(/\s*\([^)]+\)\s*$/, '').trim();
          if (baseClean) obj.name = val ? `${baseClean} (${val})` : baseClean;
        };
        if (data.loc === 'slot' && character.bodySlots && character.bodySlots[data.ref]) {
          const sl = character.bodySlots[data.ref];
          applyItemChoice(sl);
          if (Array.isArray(character.gearPool) && sl.id) {
            const pMatch = character.gearPool.find(p => p && String(p.id) === String(sl.id));
            if (pMatch) applyItemChoice(pMatch);
          }
        } else if (data.loc === 'pool' && Array.isArray(character.gearPool)) {
          const pItem = character.gearPool.find(p => p && String(p.id) === String(data.ref));
          if (pItem) applyItemChoice(pItem);
        }
        if (window.CharStore && typeof window.CharStore.recompute === 'function') {
          if (typeof window.CharStore._syncExternalCharacterRef === 'function') {
            window.CharStore._syncExternalCharacterRef(character);
          }
          window.CharStore.recompute();
        }
        if (typeof saveStateToStorage === 'function') saveStateToStorage(true);
        if (typeof renderAll === 'function') renderAll({ skipRecompute: Boolean(window.CharStore && typeof window.CharStore.recompute === 'function') });
      });
      actionsApi.register('inventory:open-compendium-drawer', (el, data, event) => {
        openCharacterCompendiumDrawer();
      });
      actionsApi.register('inventory:export-master-db-json', (el, data, event) => {
        exportMasterDbJson();
      });
      actionsApi.register('inventory:export-full-bundle-json', (el, data, event) => {
        exportFullBundleJson();
      });
      actionsApi.register('inventory:export-character-json', (el, data, event) => {
        exportCharacterJson();
      });
      actionsApi.register('inventory:open-file-picker', (el, data, event) => {
        document.getElementById(data.inputId).click();
      });
      actionsApi.register('inventory:import-custom-db-file', (el, data, event) => {
        handleCustomDbImportFile(event);
      });
      actionsApi.register('inventory:import-character-json-file', (el, data, event) => {
        handleJsonFileUpload(event);
      });
      actionsApi.register('inventory:reset-to-clean-character', (el, data, event) => {
        resetToCleanCharacter();
      });

      if (window.CalmModals && typeof window.CalmModals.registerBridge === 'function') {
        window.CalmModals.registerBridge('inventory', {
          getSlotDefs: () => BODY_SLOT_DEFS,
          getCompanionSlotDefs: () => COMPANION_SLOT_DEFS,
          getActiveCompanion: () => getActiveInventoryCompanion(),
          getValidSlot: (it) => getValidSlotForItem(it),
          isConsumableOrSlotless: (it) => isConsumableOrSlotless(it),
          getUnifiedCatalog: () => getUnifiedEquipmentCatalog(),
          getUnaddedItems: () => getMasterDbItemsNotInInventory(),
          getOwnedNamesSet: () => getOwnedItemNamesSet(),
          mapGearCategory: (it) => mapEntryToGearCategory(it),
          matchesPoolCategory: (it, catKey) => itemMatchesPoolCategory(it, catKey),
          cleanDesc: (raw) => cleanPoolItemDescription(raw),
          isForgeEditable: (it) => isForgeEditableItem(it),
          getProfWarning: (it) => getEquipmentProficiencyWarning(it),
          equipPoolItem: (itemId, slotKey) => equipPoolItem(itemId, slotKey),
          unequipSlot: (slotKey) => unequipSlot(slotKey),
          equipCompanionItem: (itemId, slotKey) => equipItemToCompanion(itemId, slotKey),
          unequipCompanionSlot: (slotKey) => unequipCompanionSlot(slotKey),
          addPoolSpotlightItem: (idx) => addMasterDbItemDirectlyToPool(idx, null),
          addAiPoolItem: (idx) => addAiItemToPoolAndDb(idx, null),
          openForgeForPoolItem: (itemId) => openForgeForPoolItem(itemId),
          openForgeForSpotlightItem: (idx, isAi) => openForgeForSpotlightItem(idx, isAi),
          openForgeForSlotItem: (slotKey) => openForgeForSlotItem(slotKey),
          openNewItemCrafter: (qName, catKey, opts) => actionsApi.invoke('inventory:open-item-forge', Object.assign({ query: qName, category: catKey }, opts || {})),
          searchAiPoolItem: (query, opts) => searchAiForPoolItem(query, opts),
          getCategoryIcon: (cat) => getGearCategoryIcon(cat),
          saveCustomSkillDirect: (payload) => {
            if (!character || !payload || !String(payload.name || '').trim()) {
              if (typeof showToast === 'function') showToast('Please enter a valid skill name.', 'error', { wrap: true });
              return false;
            }
            const name = String(payload.name).trim();
            if (typeof ensureAllSkills === 'function') ensureAllSkills(character);
            const key = name.toLowerCase().replace(/[^a-z0-9]/g, '_');
            const existing = (character.skills || []).find(s => s.key === key || (s.name || '').toLowerCase() === name.toLowerCase());
            const isCoreMatch = (typeof DND35_CORE_SKILLS !== 'undefined' && Array.isArray(DND35_CORE_SKILLS) &&
              DND35_CORE_SKILLS.some(c => c.key === key || String(c.name || '').toLowerCase() === name.toLowerCase())) ||
              (existing && existing.isCustom !== true);
            if (isCoreMatch) {
              if (typeof showToast === 'function') {
                showToast(`Cannot overwrite core skill "${(existing && existing.name) || name}". Adjust it in the Skills Matrix or choose another name.`, 'error', { wrap: true });
              }
              return false;
            }
            const stat = payload.stat || 'int';
            let ranks = Math.max(0, parseInt(payload.ranks, 10) || 0);
            const isClass = Boolean(payload.isClass);
            const untrained = Boolean(payload.untrained);
            const acp = Boolean(payload.acp);
            const activeLvls = Array.isArray(character.levelProgression)
              ? character.levelProgression.filter(r => r && r.active !== false).length
              : 0;
            const rhd = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getCharacterRacialHd === 'function')
              ? RuleEngine.getCharacterRacialHd(character)
              : 0;
            const effLvl = Math.max(1, (activeLvls || Number(character.level) || 1) + rhd);
            const _invRs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
              ? RuleEngine.getActiveRuleset(character, { allowNull: true })
              : null;
            const maxRank = (_invRs && typeof _invRs.calcMaxSkillRanks === 'function')
              ? Math.floor(_invRs.calcMaxSkillRanks(effLvl, isClass))
              : effLvl;
            if (ranks > maxRank) {
              ranks = maxRank;
              if (typeof showToast === 'function') {
                showToast(`Skill rank capped at ${maxRank} (Level ${effLvl} ${isClass ? 'Class' : 'Cross-Class'} max).`, 'warning', { wrap: true });
              }
            }
            if (ranks > 0) {
              const isMerged = character.settings?.mergeSkills !== false;
              const totalPts = typeof calculateTotalSkillPoints === 'function' ? calculateTotalSkillPoints(character) : 0;
              const spentPts = typeof calculateSpentSkillPoints === 'function' ? calculateSpentSkillPoints(character, isMerged) : 0;
              const prevCost = existing ? (Number(existing.ranks) || 0) * (existing.isClass ? 1 : 2) : 0;
              const nextCost = ranks * (isClass ? 1 : 2);
              if ((spentPts - prevCost + nextCost) > totalPts) {
                const avail = Math.max(0, totalPts - (spentPts - prevCost));
                if (typeof showToast === 'function') {
                  showToast(`Insufficient skill points! This rank requires ${nextCost} points, but only ${avail} remain. Starting rank set to 0.`, 'error', { wrap: true });
                }
                ranks = 0;
              }
            }
            if (existing) {
              Object.assign(existing, { name, stat, isClass, untrained, acp, ranks });
            } else {
              character.skills.push({ key, name, stat, ranks, misc: 0, acp, untrained, isClass, isCustom: true });
            }
            saveStateToStorage(true);
            renderAll();
            return true;
          },
          exportFullBackup: () => exportFullBundleJson(),
          exportCharacter: () => exportCharacterJson(),
          exportMasterDb: () => exportMasterDbJson(),
          importBackupFile: (file) => handleJsonFileUpload({ target: { files: [file] } }),
          getBuffV2Meta: () => {
            const isPf1Meta = Boolean(typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function' && RuleEngine.getActiveRuleset(character, { allowNull: true })?.id === 'pf1');
            return {
              targetGroups: isPf1Meta ? BUFF_V2_TARGET_GROUPS_PF1 : BUFF_V2_TARGET_GROUPS,
              bonusTypes: isPf1Meta ? BUFF_V2_BONUS_TYPES_PF1 : BUFF_V2_BONUS_TYPES,
              booleanFlags: BUFF_V2_BOOLEAN_FLAGS,
              buffQuickPicks: BUFF_QUICK_PICKS,
              debuffQuickPicks: DEBUFF_QUICK_PICKS
            };
          },
          getBuffPresets: (isDebuff) => {
            if (isDebuff) {
              const debuffs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getDefaultDebuffs === 'function') ? RuleEngine.getDefaultDebuffs(character) : [];
              return [
                { key: 'energy_drain_4', label: '🩸 Energy Drain (-4 Lvl)', entry: debuffs.find(d => d.id === 'debuff_energy_drain_4') || null },
                { key: 'sickened', label: '🤢 Sickened', query: 'Sickened' },
                { key: 'shaken', label: '😱 Shaken', query: 'Shaken' },
                { key: 'fatigued', label: '😫 Fatigued', query: 'Fatigued' }
              ];
            }
            return [
              { key: 'haste', label: '⚡ Haste', query: 'Haste' },
              { key: 'mage_armor', label: '🛡️ Mage Armor', query: 'Mage Armor' },
              { key: 'shield_of_faith', label: '✨ Shield of Faith', query: 'Shield of Faith' },
              { key: 'bulls_str', label: "🐂 Bull's Strength", query: "Bull's Strength" }
            ];
          },
          searchBuffCandidates: async (query, isDebuff) => searchBuffSpotlightCandidates(query, Boolean(isDebuff)),
          resolveBuffPreview: (entry, clVal, chosenEnergy) => {
            if (!entry) return null;
            const cl = Math.max(1, Number(clVal) || Number(character?.level) || 6);
            const evalCtx = { cl, level: Number(character?.level) || 6, bab: Number(character?.bab) || 0 };
            const rType = String(entry.type || '').toLowerCase();
            const isCond = rType === 'condition' || entry.category === 'Combat Condition';
            const spec = (typeof RuleEngine !== 'undefined' && RuleEngine.resolveSpellBuffSpec)
              ? RuleEngine.resolveSpellBuffSpec({ ...entry, chosenEnergy: chosenEnergy || entry.chosenEnergy || 'Fire' }, character, cl)
              : null;
            const rawEffects = (spec && Array.isArray(spec.effects) && spec.effects.length > 0)
              ? spec.effects
              : (Array.isArray(entry.effects) ? entry.effects : []);
            const statRows = extractV3StatRowsFromEffects(rawEffects, evalCtx).map(m => ({
              target: m.target || 'ability.str',
              value: (typeof RuleEngine !== 'undefined' && RuleEngine.evaluateFormula)
                ? (Number(RuleEngine.evaluateFormula(m.formula !== undefined && m.formula !== null && m.formula !== '' ? m.formula : m.value, evalCtx)) || Number(m.value) || 0)
                : (Number(m.value) || 0),
              formula: m.formula !== undefined && m.formula !== null && m.formula !== '' ? String(m.formula) : String(m.value || 0),
              type: String(m.type || 'enhancement').toLowerCase(),
              condition: m.condition || null
            }));
            const rollRows = [];
            const defenseRows = [];
            rawEffects.forEach(ef => {
              if (!ef || typeof ef !== 'object') return;
              const et = String(ef.type || '').toLowerCase();
              if (et === 'roll') {
                const rawKind = String(ef.kind || 'Damage').trim();
                const normKind = /temp/i.test(rawKind) ? 'Temp HP' : (/heal/i.test(rawKind) ? 'Healing' : 'Damage');
                const diceStr = ef.dice
                  ? String(ef.dice).trim()
                  : `${ef.count || 1}${String(ef.die || 'd6').startsWith('d') ? (ef.die || 'd6') : ('d' + ef.die)}${Number(ef.flat) ? ((Number(ef.flat) >= 0 ? '+' : '') + Number(ef.flat)) : ''}`;
                rollRows.push({ kind: normKind, dice: diceStr, dmgType: String(ef.dmgType || '').trim() });
              } else if (et === 'defense') {
                const dm = String(ef.mode || 'Immunity').trim();
                defenseRows.push({
                  mode: dm,
                  value: ef.formula !== undefined && ef.formula !== '' ? String(ef.formula) : (ef.value !== undefined && ef.value !== null ? String(ef.value) : ''),
                  what: String(ef.what || ef.bypass || '').trim()
                });
              } else if (et === 'effect' && String(ef.effectKind || '').toLowerCase() === 'sense') {
                const rng = ef.value ?? ef.range ?? 60;
                defenseRows.push({
                  mode: 'Sense / Movement',
                  value: String(rng),
                  what: String(ef.sense || ef.target || 'Darkvision').trim()
                });
              }
            });
            const ruleFlags = { ...(entry.ruleFlags || {}), ...(spec?.ruleFlags || {}) };
            if (rollRows.length === 0 && (spec?.tempHpFormula || entry.tempHpFormula || ruleFlags.tempHpFormula || ruleFlags.tempHp)) {
              const tExpr = String(spec?.tempHpFormula || entry.tempHpFormula || ruleFlags.tempHpFormula || ruleFlags.tempHp).trim();
              if (tExpr) rollRows.push({ kind: 'Temp HP', dice: tExpr, dmgType: '' });
            }
            if (defenseRows.length === 0) {
              if (ruleFlags.dr) {
                const drParts = String(ruleFlags.dr).split('/');
                defenseRows.push({ mode: 'DR', value: drParts[0].trim(), what: (drParts[1] || '-').trim() });
              } else if (ruleFlags.drAdamantine) {
                defenseRows.push({ mode: 'DR', value: String(ruleFlags.drAdamantine), what: 'Adamantine' });
              }
              if (ruleFlags.srFormula || ruleFlags.sr) {
                defenseRows.push({ mode: 'Spell Resistance', value: String(ruleFlags.srFormula || ruleFlags.sr), what: '' });
              }
              if (ruleFlags.energyResistance) {
                const erM = String(ruleFlags.energyResistance).trim().match(/^([a-z]+)\s+(\d+)$/i);
                if (erM) defenseRows.push({ mode: ['Energy', 'Resistance'].join(' '), value: erM[2], what: erM[1] });
              }
              if (ruleFlags.concealment) {
                defenseRows.push({ mode: 'Concealment %', value: String(ruleFlags.concealment), what: '' });
              }
            }
            const labels = statRows.map(m => (typeof RuleEngine !== 'undefined' && RuleEngine.formatBuffModifierLabel)
              ? RuleEngine.formatBuffModifierLabel(m, evalCtx)
              : `${m.value >= 0 ? '+' : ''}${m.value} ${m.target}`).filter(Boolean);
            const durText = spec?.durationText || entry.durationText || entry.duration || (isCond ? 'Condition' : '1 min/level');
            let rounds = entry.rounds !== undefined && entry.rounds !== null ? entry.rounds : null;
            if (rounds === null) {
              const rdMatch = String(durText).match(/^(\d+)\s*(?:rd|round)/i);
              if (rdMatch) rounds = parseInt(rdMatch[1], 10);
              else if (/^(\d+)\s*min$/i.test(durText)) {
                const mMatch = String(durText).match(/^(\d+)\s*min$/i);
                if (mMatch && parseInt(mMatch[1], 10) <= 15) rounds = parseInt(mMatch[1], 10) * 10;
              }
            }
            const cleanDesc = String(entry.shortDescription || entry.benefit || spec?.summaryText || entry.description || entry.notes || '')
              .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            const entryCh0 = (Array.isArray(entry.choices) && entry.choices.length > 0 && Array.isArray(entry.choices[0].options) && entry.choices[0].options.length > 0)
              ? entry.choices[0]
              : null;
            const choices = entryCh0 ? entryCh0.options : (ruleFlags.energyChoice ? ['Fire', 'Cold', 'Acid', 'Electricity', 'Sonic'] : []);
            const weapons = (spec && spec.targetMode === 'weapon')
              ? ((typeof RuleEngine !== 'undefined' && typeof RuleEngine.getBuffableWeapons === 'function')
                ? RuleEngine.getBuffableWeapons(character, spec?.sizeModifier?.targetFilter || null)
                : (character?.weapons || []).filter(w => w && w.name && w.name !== '-'))
              : [];
            return {
              isCond,
              spec,
              statRows,
              rollRows,
              defenseRows,
              ruleFlags,
              labels,
              durText,
              rounds,
              cleanDesc,
              choices,
              targetMode: spec?.targetMode || null,
              weapons,
              children: Array.isArray(entry.children) ? JSON.parse(JSON.stringify(entry.children)) : [],
              primaryBonusType: entry.bonusType || (isCond ? 'Penalty' : 'Enhancement'),
              sourceVal: isCond ? 'Condition' : (rType === 'spell' ? 'Spell' : (entry.source && entry.source !== 'SRD 3.5e' ? entry.source : 'Spell'))
            };
          },
          queryAiBuffDirect: async (rawQuery, isDebuff) => {
            const q = String(rawQuery || '').trim();
            if (!q) return { ok: false, error: 'Please enter a spell, buff, or condition name.' };
            const qLower = q.toLowerCase();
            if (qLower.includes('drain') || qLower.includes('negative level') || qLower.includes('lvl drain')) {
              const debuffs = (typeof RuleEngine !== 'undefined' && RuleEngine.getDefaultDebuffs) ? RuleEngine.getDefaultDebuffs(character) : [];
              const edMatch = debuffs.find(d => d.id === 'debuff_energy_drain_4');
              if (edMatch) return { ok: true, entry: edMatch, source: 'RAW', isDebuff: true };
            }
            const localCandidates = await searchBuffSpotlightCandidates(q, Boolean(isDebuff));
            const exactLocal = localCandidates.find(c => (c.name || '').toLowerCase().trim() === qLower) || localCandidates[0];
            if (exactLocal && (exactLocal.name || '').toLowerCase().includes(qLower)) {
              return { ok: true, entry: exactLocal, source: 'Compendium', isDebuff: Boolean(isDebuff) };
            }
            const apiKey = (typeof RuleMaster !== 'undefined' && typeof RuleMaster.getProviderApiKey === 'function')
              ? RuleMaster.getProviderApiKey()
              : ((typeof RuleMaster !== 'undefined' && typeof RuleMaster.getApiKey === 'function')
                ? RuleMaster.getApiKey()
                : (localStorage.getItem('gemini_api_key') || ''));
            const tavilyKey = (typeof RuleMaster !== 'undefined' && typeof RuleMaster.getTavilyApiKey === 'function') ? RuleMaster.getTavilyApiKey() : '';
            if (!apiKey && !tavilyKey) {
              return { ok: false, error: `"${q}" not found in local SRD Compendium. Configure an AI provider or Tavily API key in Settings to query Rule Master.` };
            }
            if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.fetchSingleAiRuleObjects === 'function') {
              const isHomebrewBuff = typeof RuleMaster._isHomebrewRulePrompt === 'function' && RuleMaster._isHomebrewRulePrompt(q);
              const categoryHint = isDebuff
                ? 'Condition'
                : (/^\s*spell\s*:/i.test(q) ? 'Spell' : ((/^\s*buff\s*:/i.test(q) || isHomebrewBuff) ? 'Buff' : 'Spell'));
              const entries = await RuleMaster.fetchSingleAiRuleObjects(q, categoryHint, apiKey, null);
              if (entries && entries.length > 0) {
                const v2Entry = (typeof RuleMaster.ensureV2 === 'function') ? RuleMaster.ensureV2(entries[0]) : entries[0];
                v2Entry._spotlightKind = 'Rule Master';
                return { ok: true, entry: v2Entry, source: 'Rule Master', isDebuff: Boolean(isDebuff) };
              }
            }
            return { ok: false, error: `"${q}" not found in compendium or Rule Master. Use Manual Builder to define it.` };
          },
          saveBuffDirect: (payload) => {
            if (!character || !payload) return false;
            const isDebuff = Boolean(payload.isDebuff);
            const cl = Math.max(1, Number(payload.cl) || Number(character?.level) || 6);
            const evalCtx = { cl, level: Number(character?.level) || 6, bab: Number(character?.bab) || 0 };
            const entry = payload.spotlightEntry || null;
            const name = String(payload.name || entry?.name || '').trim();
            if (!name) {
              showToast(isDebuff ? 'Please select a Condition/Debuff or enter a Name.' : 'Please select a Buff or enter a Name.', 'error', { wrap: true });
              return false;
            }
            const rounds = (payload.rounds !== '' && payload.rounds !== null && payload.rounds !== undefined) ? parseInt(payload.rounds, 10) : null;
            const durationText = String(payload.durationText || '').trim();
            const notes = String(payload.notes || '').trim();
            const source = String(payload.source || '').trim() || (isDebuff ? 'Condition' : 'Spell');
            const bonusType = String(payload.bonusType || '').trim() || (isDebuff ? 'Penalty' : 'Enhancement');
            const useSpotlightDirect = Boolean(entry && payload.tab === 'spotlight' && !payload.manualEdited);

            if (useSpotlightDirect && !isDebuff) {
              const spec = (typeof RuleEngine !== 'undefined' && RuleEngine.resolveSpellBuffSpec)
                ? RuleEngine.resolveSpellBuffSpec({ ...entry, chosenEnergy: payload.chosenEnergy || 'Fire' }, character, cl)
                : null;
              if (spec && spec.isBuffSpell && typeof window.applySpellBuffToCharacter === 'function') {
                const hasV3Choices = Array.isArray(entry.choices) && entry.choices.length > 0;
                const chosenEnergy = (spec.ruleFlags?.energyChoice || hasV3Choices)
                  ? (payload.chosenEnergy || (hasV3Choices ? (entry.choices[0]?.options?.[0] || '') : 'Fire'))
                  : null;
                const created = window.applySpellBuffToCharacter(entry, cl, {
                  chosenEnergy,
                  targetWeapon: payload.targetWeapon || null,
                  silentToast: true
                });
                if (created) {
                  if (rounds !== null && !Number.isNaN(rounds)) created.rounds = rounds;
                  if (durationText) {
                    created.durationText = durationText;
                    created.duration = durationText;
                  }
                  if (notes) created.notes = notes;
                  saveStateToStorage(true);
                  renderAll();
                  if (typeof showDiceTopToast === 'function') {
                    showDiceTopToast({
                      icon: '✨',
                      title: `${created.name} Activated`,
                      breakdown: `${created.summary || notes || 'Active Buff'} • CL ${cl} • ${created.durationText || created.duration || 'Active'}`,
                      total: 'Buff Active'
                    });
                  }
                  return true;
                }
              }
            }

            // Collect canonical V3 statRows, rollRows, defenseRows, and ruleSwitch/attack blocks
            const rawRows = Array.isArray(payload.statRows) ? payload.statRows.map(r => ({ ...r })) : [];

            const v3StatRows = rawRows
              .filter(m => m && m.target && (m.formula !== '' || m.value))
              .map(m => {
                const fStr = m.formula !== undefined && m.formula !== null && m.formula !== '' ? String(m.formula).trim() : String(m.value || 0);
                const evaluatedVal = (typeof RuleEngine !== 'undefined' && RuleEngine.evaluateFormula)
                  ? (Number(RuleEngine.evaluateFormula(fStr, evalCtx)) || Number(fStr) || 0)
                  : (Number(fStr) || 0);
                return {
                  target: m.target,
                  value: evaluatedVal,
                  formula: fStr,
                  type: String(m.type || (evaluatedVal < 0 ? 'penalty' : 'enhancement')).toLowerCase(),
                  condition: m.condition || null
                };
              });

            const rf = Object.assign({}, payload.ruleFlags || {});
            const fd = payload.flagDetails || {};
            let grantedTempHp = 0;
            const rollRowsClean = (Array.isArray(payload.rollRows) ? payload.rollRows : [])
              .filter(r => r && String(r.dice || '').trim() !== '')
              .map(r => ({
                kind: String(r.kind || 'Damage').trim(),
                dice: String(r.dice || '').trim(),
                dmgType: String(r.dmgType || '').trim()
              }));
            const defenseRowsClean = (Array.isArray(payload.defenseRows) ? payload.defenseRows : [])
              .filter(d => d && d.mode && (String(d.value || '').trim() !== '' || String(d.what || '').trim() !== ''))
              .map(d => ({
                mode: String(d.mode || 'Immunity').trim(),
                value: String(d.value ?? '').trim(),
                what: String(d.what || '').trim()
              }));

            const tempRollRow = rollRowsClean.find(r => r.kind === 'Temp HP');
            if (tempRollRow && tempRollRow.dice) {
              const rolled = (typeof RuleEngine !== 'undefined' && RuleEngine.rollOrEvaluateTempHp)
                ? RuleEngine.rollOrEvaluateTempHp(tempRollRow.dice, evalCtx)
                : { total: parseInt(tempRollRow.dice, 10) || 0 };
              const evalTempHp = rolled.total || 0;
              if (evalTempHp > 0) {
                grantedTempHp = evalTempHp;
                rf.tempHp = evalTempHp;
                if (!/@|d\d+/i.test(tempRollRow.dice) && !v3StatRows.some(m => m.target === 'hp.temp')) {
                  v3StatRows.push({ target: 'hp.temp', value: evalTempHp, formula: tempRollRow.dice, type: 'untyped', condition: null });
                }
              }
            } else {
              const modTemp = v3StatRows.find(m => m.target === 'hp.temp');
              if (modTemp) {
                const rolled = (typeof RuleEngine !== 'undefined' && RuleEngine.rollOrEvaluateTempHp)
                  ? RuleEngine.rollOrEvaluateTempHp(modTemp.formula || modTemp.value, evalCtx)
                  : { total: Number(modTemp.value) || 0 };
                if (rolled.total > 0) {
                  modTemp.value = rolled.total;
                  grantedTempHp = rolled.total;
                  rf.tempHp = rolled.total;
                }
              }
            }
            const negLvlRaw = parseInt(fd.negativeLevels || '', 10);
            if (!Number.isNaN(negLvlRaw) && negLvlRaw > 0) rf.negativeLevels = negLvlRaw;
            if (fd.actionRestriction) rf.actionRestriction = String(fd.actionRestriction).trim();

            let hasAcStat = false;
            let hasAbilityStat = false;
            const summaryParts = [];
            const normBtype = (t) => (typeof RuleEngine !== 'undefined' && typeof RuleEngine.normalizeV3BonusType === 'function')
              ? RuleEngine.normalizeV3BonusType(t)
              : String(t || 'Untyped').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
            const v3Effects = v3StatRows.map(m => {
              const t = String(m.target || '').toLowerCase();
              if (t.startsWith('ac')) hasAcStat = true;
              else if (t.startsWith('ability.')) hasAbilityStat = true;
              const lbl = (typeof RuleEngine !== 'undefined' && RuleEngine.formatBuffModifierLabel)
                ? RuleEngine.formatBuffModifierLabel(m, evalCtx)
                : `${m.value >= 0 ? '+' : ''}${m.value} ${m.target}`;
              if (lbl) summaryParts.push(lbl);
              const isFxVal = Boolean(m.formula && isNaN(Number(m.formula)));
              const effBlock = { type: 'stat', targets: [m.target], mode: isFxVal ? 'formula' : 'flat', value: m.value, btype: normBtype(m.type) };
              if (isFxVal || (m.formula && m.formula !== String(m.value))) effBlock.formula = m.formula;
              if (m.condition) effBlock.condition = m.condition;
              return effBlock;
            });
            rollRowsClean.forEach(r => {
              const diceMatch = r.dice.match(/^(\d+)\s*d(\d+)(?:\s*([+-]\s*\d+))?$/i);
              const rollBlock = { type: 'roll', kind: r.kind, scaling: 'flat' };
              if (diceMatch) {
                rollBlock.count = Number(diceMatch[1]) || 1;
                rollBlock.die = `d${diceMatch[2]}`;
                rollBlock.flat = diceMatch[3] ? (parseInt(diceMatch[3].replace(/\s+/g, ''), 10) || 0) : 0;
              } else {
                rollBlock.dice = r.dice;
              }
              if (r.dmgType && r.kind === 'Damage') rollBlock.dmgType = r.dmgType;
              v3Effects.push(rollBlock);
              summaryParts.push(`${r.dice}${r.kind === 'Temp HP' ? ' Temp HP' : (r.kind === 'Healing' ? ' Healing' : (r.dmgType ? ' ' + r.dmgType : ' Dmg'))}`);
            });
            defenseRowsClean.forEach(d => {
              const dmLow = String(d.mode || '').toLowerCase().trim();
              if (dmLow.startsWith('sense')) {
                const rngVal = Number(d.value) || 60;
                const senseName = d.what || 'Darkvision';
                v3Effects.push({ type: 'effect', effectKind: 'sense', sense: senseName, value: rngVal });
                summaryParts.push(`${senseName} ${rngVal} ft.`);
                return;
              }
              const defBlock = { type: 'defense', mode: d.mode };
              const hasFx = /@|floor|ceil|min|max/i.test(d.value);
              if (dmLow === 'immunity') {
                defBlock.what = d.what || d.value || 'Fear';
                summaryParts.push(`Immune: ${defBlock.what}`);
              } else if (dmLow === 'dr') {
                defBlock.value = hasFx ? d.value : (Number(d.value) || 5);
                defBlock.what = d.what || 'magic';
                summaryParts.push(`DR ${defBlock.value}/${defBlock.what}`);
              } else if (dmLow.startsWith('energy')) {
                defBlock.what = d.what || 'Fire';
                defBlock.value = hasFx ? d.value : (Number(d.value) || 10);
                summaryParts.push(`Resist ${defBlock.what} ${defBlock.value}`);
              } else if (dmLow.startsWith('spell')) {
                defBlock.srMode = /@level|@hd/i.test(d.value) ? 'level' : 'flat';
                defBlock.value = hasFx ? d.value : (Number(d.value) || 15);
                summaryParts.push(`SR ${defBlock.value}`);
              } else if (dmLow.startsWith('concealment')) {
                defBlock.value = Number(d.value) || 20;
                summaryParts.push(`${defBlock.value}% Concealment`);
              } else {
                if (d.value !== '') defBlock.value = hasFx ? d.value : (Number(d.value) || d.value);
                if (d.what) defBlock.what = d.what;
                summaryParts.push(`${d.mode}: ${d.what || d.value}`);
              }
              v3Effects.push(defBlock);
            });
            if (rf.extraAttackFullAttack) {
              v3Effects.push({ type: 'attack', attackMode: 'extra', extraKind: 'extraFull', count: 1 });
              summaryParts.push('Extra Attack');
            }
            Object.keys(rf).forEach(fk => {
              if (!rf[fk] || fk === 'extraAttackFullAttack' || fk === 'tempHp' || fk === 'negativeLevels' || fk === 'actionRestriction') return;
              if (BUFF_V2_BOOLEAN_FLAGS.some(f => f.key === fk)) {
                v3Effects.push({ type: 'effect', effectKind: 'ruleSwitch', flag: fk });
              }
            });
            if (useSpotlightDirect && Array.isArray(entry?.effects)) {
              entry.effects.forEach(ef => {
                if (ef && ef.type !== 'stat' && ef.type !== 'roll' && ef.type !== 'defense') {
                  v3Effects.push(JSON.parse(JSON.stringify(ef)));
                }
              });
            }
            if (rf.freedomOfMovement) summaryParts.push('Freedom of Movement');
            if (rf.trueSeeing) summaryParts.push('True Seeing');
            if (rf.negatesConcealment) summaryParts.push('Ignores Concealment');
            if (rf.loseDexToAC) summaryParts.push('Lose DEX to AC');
            if (rf.halfSpeed) summaryParts.push('Half Speed');
            if (rf.actionRestriction) summaryParts.push(rf.actionRestriction);
            const v2Summary = summaryParts.join(', ') || notes;

            const newBuff = {
              id: (entry?.id && useSpotlightDirect) ? entry.id : ((isDebuff ? 'debuff_' : 'buff_') + Date.now()),
              schemaVersion: 3,
              name,
              source,
              bonusType,
              casterLevel: cl,
              cl,
              isDebuff,
              isCondition: source === 'Condition' || (entry?.type === 'Condition'),
              category: isDebuff ? 'Debuff' : (hasAcStat ? 'AC' : (hasAbilityStat ? 'Stat' : 'Combat')),
              active: true,
              rounds: (rounds !== null && !Number.isNaN(rounds)) ? rounds : null,
              durationText: durationText || (rounds ? `${rounds} Rounds` : 'Permanent'),
              duration: durationText || (rounds ? `${rounds} Rounds` : 'Permanent'),
              notes,
              summary: v2Summary || notes,
              effects: v3Effects,
              ruleFlags: rf,
              ...(useSpotlightDirect && Array.isArray(entry?.choices) && entry.choices.length > 0
                ? {
                    choice: payload.chosenEnergy,
                    chosenOption: payload.chosenEnergy,
                    choices: JSON.parse(JSON.stringify(entry.choices)).map((ch, idx) => idx === 0 && payload.chosenEnergy ? { ...ch, value: payload.chosenEnergy } : ch)
                  }
                : {}),
              children: Array.isArray(payload.children) && payload.children.length > 0 ? JSON.parse(JSON.stringify(payload.children)) : []
            };

            const finalizeAndActivateBuff = (newBuff, optsCfg) => {
              const { grantedTempHp: tempHpAmt = 0, sourceEntry = null, buffName, isDebuff: debuffFlag, saveToDb = true, isAlreadyCoreSrd = false, source: srcLabel, notes: noteTxt, v3Effects: effArr, rf: rfObj, manualEdited = false } = optsCfg;
              if (!Array.isArray(character.buffs)) character.buffs = [];
              const nameLow = buffName.toLowerCase();
              const prevBuff = character.buffs.find(b => b && (b.id === newBuff.id || String(b.name || '').toLowerCase().trim() === nameLow)) || null;
              if (tempHpAmt > 0) newBuff.grantedTempHp = tempHpAmt;
              if (prevBuff && prevBuff.pinnedToCombat) newBuff.pinnedToCombat = true;

              let usedStore = false;
              if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
                if (!window.CharStore.getDoc()) window.CharStore._syncExternalCharacterRef(character);
                window.CharStore.dispatch({
                  type: 'combat/addBuff',
                  payload: { buff: newBuff },
                  meta: { label: `Add ${debuffFlag ? 'Debuff' : 'Buff'}: ${buffName}` }
                });
                const nextDoc = window.CharStore.getDoc();
                if (nextDoc) character = nextDoc;
                if (tempHpAmt > 0) markPlayerHpChanged();
                usedStore = true;
              } else {
                const existingBuffIdx = character.buffs.findIndex(b => b && (b.id === newBuff.id || String(b.name || '').toLowerCase().trim() === nameLow));
                if (tempHpAmt > 0 && character.hp) {
                  const prevGrantedTemp = (prevBuff && prevBuff.active) ? getBuffGrantedTempHp(prevBuff) : 0;
                  const curTempWithoutPrev = Math.max(0, (Number(character.hp.temp) || 0) - prevGrantedTemp);
                  character.hp.temp = curTempWithoutPrev + tempHpAmt;
                  newBuff._tempHpSynced = true;
                  markPlayerHpChanged();
                }
                if (existingBuffIdx >= 0) character.buffs[existingBuffIdx] = newBuff;
                else character.buffs.push(newBuff);
              }

              let addedToDb = false;
              if (saveToDb && !isAlreadyCoreSrd && typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
                const cleanName = buffName.trim();
                const existingIdx = masterDb.findIndex(m => (m.name || '').toLowerCase().trim() === cleanName.toLowerCase());
                const v3EntryData = Object.assign({}, sourceEntry && sourceEntry.schemaVersion === 3 ? sourceEntry : {}, {
                  id: newBuff.id,
                  schemaVersion: 3,
                  name: cleanName,
                  type: debuffFlag ? (srcLabel === 'Condition' ? 'Condition' : 'Buff') : (srcLabel.toLowerCase().includes('spell') ? 'Spell' : 'Buff'),
                  category: debuffFlag ? 'Combat Condition' : 'Spell / Combat Buff',
                  slot: 'None',
                  source: srcLabel || (debuffFlag ? 'D&D 3.5e Condition' : 'D&D 3.5e Buff'),
                  benefit: noteTxt || (debuffFlag ? `${cleanName} debuff effect` : `${cleanName} buff effect`),
                  shortDescription: noteTxt || '',
                  duration: newBuff.durationText,
                  effects: JSON.parse(JSON.stringify(effArr || [])),
                  modes: Array.isArray(sourceEntry?.modes) ? JSON.parse(JSON.stringify(sourceEntry.modes)) : [],
                  ruleFlags: JSON.parse(JSON.stringify(rfObj || {})),
                  tags: debuffFlag ? ['debuff', 'condition'] : ['buff', 'temporary']
                });
                if (Array.isArray(newBuff.children) && newBuff.children.length > 0) {
                  v3EntryData.children = JSON.parse(JSON.stringify(newBuff.children));
                }
                if (existingIdx >= 0) masterDb[existingIdx] = Object.assign({}, masterDb[existingIdx], v3EntryData);
                else masterDb.push(v3EntryData);
                if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
                  window.CharStore.dispatch({
                    type: 'doc/mutate',
                    payload: (d) => { d.customDb = masterDb; },
                    meta: { skipHistory: true }
                  });
                } else {
                  character.customDb = masterDb;
                }
                addedToDb = true;
                if (window.RuleMaster && typeof RuleMaster.renderTable === 'function') RuleMaster.renderTable();
              }

              if (!usedStore) saveStateToStorage(true);
              renderAll({ skipRecompute: usedStore });
              if (typeof showDiceTopToast === 'function') {
                const dbText = addedToDb ? ' • Saved to Custom DB' : '';
                showDiceTopToast({
                  icon: debuffFlag ? '🩸' : '✨',
                  title: `${buffName} (${debuffFlag ? 'Debuff' : 'Buff'} Active)`,
                  breakdown: `${newBuff.summary || newBuff.durationText}${dbText}`,
                  total: debuffFlag ? 'Debuff On' : 'Buff On'
                });
              }
              return true;
            };

            const isEnergyDrainedBuff = newBuff.id === 'cnd-energy-drained'
              || Boolean(entry?.stackable)
              || name.toLowerCase().includes('drain')
              || name.toLowerCase().includes('negative level');
            if (!Number.isNaN(negLvlRaw) && negLvlRaw > 0) {
              newBuff.negativeLevels = negLvlRaw;
            } else if (isEnergyDrainedBuff) {
              const lvlMatch = name.match(/(\d+)/);
              newBuff.negativeLevels = lvlMatch ? parseInt(lvlMatch[1], 10) : 1;
            }
            if (isEnergyDrainedBuff && (!durationText || /10 min|100 rounds|1 min/i.test(durationText))) {
              newBuff.durationText = '24 hours (Fort save)';
              newBuff.duration = '24 hours (Fort save)';
              newBuff.rounds = 0;
            }

            if (!Array.isArray(character.buffs)) character.buffs = [];
            const nameLow = name.toLowerCase();
            const prevBuff = character.buffs.find(b => b && (b.id === newBuff.id || String(b.name || '').toLowerCase().trim() === nameLow)) || null;

            if (isEnergyDrainedBuff && prevBuff && !payload.manualEdited) {
              const prevNeg = Math.max(1, Number(prevBuff.negativeLevels) || 1);
              const addNeg = Math.max(1, Number(newBuff.negativeLevels) || 1);
              newBuff.negativeLevels = prevNeg + addNeg;
            }
            if (isEnergyDrainedBuff && newBuff.negativeLevels > 0) {
              const n = newBuff.negativeLevels;
              newBuff.summary = `${n} Negative Level${n === 1 ? '' : 's'} (-${n} atk/saves/skills, -${n * 5} max HP)`;
            }

            return finalizeAndActivateBuff(newBuff, {
              grantedTempHp,
              sourceEntry: entry,
              buffName: name,
              isDebuff,
              saveToDb: payload.saveToDb !== false,
              isAlreadyCoreSrd: useSpotlightDirect && entry?.source === 'SRD 3.5e',
              source,
              notes,
              v3Effects,
              rf,
              manualEdited: Boolean(payload.manualEdited)
            });
          },
          applyCraftedBuffEntry: (v3Entry, opts = {}) => {
            if (!character || !v3Entry || typeof v3Entry !== 'object') return false;
            const cl = Math.max(1, Number(opts.cl) || Number(character?.level) || 6);
            const evalCtx = { cl, level: Number(character?.level) || 6, bab: Number(character?.bab) || 0, character };
            const isDebuff = Boolean(opts.isDebuff ?? (/debuff|condition|curse/i.test(String(v3Entry.buffKind || v3Entry.type || ''))));
            const buffName = String(v3Entry.name || 'Custom Buff').trim();
            const evalV3 = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateV3Entry === 'function')
              ? RuleEngine.evaluateV3Entry(v3Entry, evalCtx)
              : null;
            const rf = Object.assign({}, evalV3?.ruleFlags || {}, v3Entry.ruleFlags || {});
            const tempFx = String(evalV3?.tempHpFormula || v3Entry.tempHpFormula || '').trim();
            let grantedTempHp = 0;
            if (tempFx) {
              const rolled = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.rollOrEvaluateTempHp === 'function')
                ? RuleEngine.rollOrEvaluateTempHp(tempFx, evalCtx)
                : { total: parseInt(tempFx, 10) || 0 };
              if (rolled && rolled.total > 0) {
                grantedTempHp = rolled.total;
                rf.tempHp = grantedTempHp;
              }
            }
            const effs = Array.isArray(v3Entry.effects) ? v3Entry.effects : [];
            const descParts = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.describeEffectBlock === 'function')
              ? effs.map(ef => RuleEngine.describeEffectBlock(ef, evalCtx)).filter(Boolean)
              : [];
            const life = v3Entry.lifecycle && typeof v3Entry.lifecycle === 'object' ? v3Entry.lifecycle : {};
            const durText = String(opts.durationText || life.durationText || v3Entry.duration || (isDebuff ? 'Condition' : 'Permanent')).trim();
            const parsedRds = (opts.rounds !== undefined && opts.rounds !== null && opts.rounds !== '') ? parseInt(opts.rounds, 10) : (life.duration === 'rounds' ? Number(life.durValue) || null : null);
            const srcLbl = String(v3Entry.source || (isDebuff ? 'Condition' : 'Spell')).trim();
            const noteTxt = String(v3Entry.text || v3Entry.notes || '').trim();
            const newBuff = {
              id: v3Entry.id || ((isDebuff ? 'debuff_' : 'buff_') + Date.now()),
              schemaVersion: 3,
              name: buffName,
              source: srcLbl,
              casterLevel: cl,
              cl,
              isDebuff,
              isCondition: srcLbl === 'Condition' || isDebuff,
              category: isDebuff ? 'Debuff' : 'Combat',
              active: true,
              rounds: (parsedRds !== null && !Number.isNaN(parsedRds)) ? parsedRds : null,
              durationText: durText,
              duration: durText,
              notes: noteTxt,
              summary: descParts.join(', ') || noteTxt || durText,
              effects: JSON.parse(JSON.stringify(effs)),
              ruleFlags: rf,
              ...(grantedTempHp > 0 ? { grantedTempHp } : {})
            };
            if (!Array.isArray(character.buffs)) character.buffs = [];
            const nameLow = buffName.toLowerCase();
            const prevBuff = character.buffs.find(b => b && (b.id === newBuff.id || String(b.name || '').toLowerCase().trim() === nameLow)) || null;
            if (prevBuff && prevBuff.pinnedToCombat) newBuff.pinnedToCombat = true;
            let usedStore = false;
            if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
              if (!window.CharStore.getDoc()) window.CharStore._syncExternalCharacterRef(character);
              window.CharStore.dispatch({
                type: 'combat/addBuff',
                payload: { buff: newBuff },
                meta: { label: `Add Crafted ${isDebuff ? 'Debuff' : 'Buff'}: ${buffName}` }
              });
              const nextDoc = window.CharStore.getDoc();
              if (nextDoc) character = nextDoc;
              if (grantedTempHp > 0) markPlayerHpChanged();
              usedStore = true;
            } else {
              const idx = character.buffs.findIndex(b => b && (b.id === newBuff.id || String(b.name || '').toLowerCase().trim() === nameLow));
              if (idx >= 0) character.buffs[idx] = newBuff;
              else character.buffs.push(newBuff);
              saveStateToStorage(true);
            }
            if (opts.saveScope !== 'oneshot' && typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
              const exIdx = masterDb.findIndex(m => m && (m.id === newBuff.id || String(m.name || '').toLowerCase().trim() === nameLow));
              const dbCopy = Object.assign({}, JSON.parse(JSON.stringify(v3Entry)), { id: newBuff.id, schemaVersion: 3, name: buffName, duration: durText });
              if (exIdx >= 0) masterDb[exIdx] = Object.assign({}, masterDb[exIdx], dbCopy);
              else masterDb.push(dbCopy);
              if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
                window.CharStore.dispatch({ type: 'doc/mutate', payload: (d) => { d.customDb = masterDb; }, meta: { skipHistory: true } });
              }
            }
            renderAll({ skipRecompute: usedStore });
            if (typeof showDiceTopToast === 'function') {
              showDiceTopToast({
                icon: isDebuff ? '🩸' : '✨',
                title: `${buffName} (${isDebuff ? 'Debuff' : 'Buff'} Active)`,
                breakdown: newBuff.summary || durText,
                total: isDebuff ? 'Debuff On' : 'Buff On'
              });
            }
            return true;
          }
        });
      }
    })();
