/**
 * Joyful-Fermi D&D 3.5e — Combat Cockpit, Weapons, Spell Offense Cards, 3-Column Tactical Dashboard & Dice Pool
 */
    // ====================================================
    // 🔮 SPELLCASTING COCKPIT
    // ====================================================
    function _isCalmCombatOwned() {
      return Boolean(typeof window !== 'undefined' && window.Sheet && window.Sheet.regions && window.Sheet.regions.owns('combat'));
    }

    window.currentActiveCombatSpellCategory = 'offense_spell';

    function classifySpellRole(spell) {
      if (!spell) return 'spell_support';
      const name = (spell.name || '').toLowerCase().trim();
      const desc = (spell.desc || spell.benefit || spell.description || spell.notes || '').toLowerCase();
      const school = (spell.school || '').toLowerCase();
      const attackType = (spell.attackType || '').toLowerCase();
      const target = (spell.target || '').toLowerCase();

      // 1. Weapon Buffs (strictly Melee)
      if (attackType === 'weapon_buff' || /(blade of blood|keen edge|holy sword|magic weapon|greater magic weapon|align weapon|shillelagh|flame blade)/i.test(name)) {
        return 'offense_melee';
      }

      // Clean desc of defensive phrases like 'negates magic missile' or 'immune to ...' so they don't false-trigger damage
      const cleanDesc = desc.replace(/negates\s+[^.]+/gi, '').replace(/immune\s+to\s+[^.]+/gi, '').replace(/resistance\s+to\s+[^.]+/gi, '');

      // 2. Offense Spell (Direct Damage / Damage Dice / Touch Attacks with damage)
      const hasDamageDice = !!spell.dice || !!spell.damageDice || /\b\d+d\d+\b.*?(damage|fire|cold|acid|electricity|sonic|force)/i.test(cleanDesc) || /deals?\s+\d+d\d+/i.test(cleanDesc);
      const isDirectDamageSpell = /(magic missile|scorching ray|fireball|lightning bolt|acid arrow|disintegrate|cone of cold|polar ray|flame strike|finger of death|horrid wilting|sound burst|shatter|shocking grasp|chill touch|ray of frost|searing light|produce flame|flaming sphere|ice storm|chain lightning|meteor swarm|sunbeam|sunburst|prismatic spray|implosion)/i.test(name);
      const isTouchAttackDmg = (attackType === 'ranged_touch' || attackType === 'melee_touch') && /damage/i.test(cleanDesc);
      const isHealing = /(cure|heal|vigor|restoration)/i.test(cleanDesc);

      const isDirectDamage = (hasDamageDice || isDirectDamageSpell || isTouchAttackDmg) && !isHealing;

      // 3. Control Spell (Debuffs, Battlefield Control, Crowd Control, Disabling saves, Figments)
      const isControl = /(grease|web|entangle|sleep|hold person|hold monster|slow|glitterdust|blindness|deafness|fog cloud|solid fog|stinking cloud|black tentacles|gust of wind|color spray|hypnotic pattern|confusion|fear|scare|cause fear|ray of enfeeblement|ray of exhaustion|ghoul touch|touch of fatigue|bestow curse|silence|halt undead|deep slumber|hideous laughter|tasha|daze|command|wall of fire|wall of ice|wall of iron|wall of stone|forcecage|ghost sound)/i.test(name) ||
                        /(entangle|paralyz|sleep|slow|blind|deaf|daze|stun|nausea|sickened|prone|frightened|panicked|shaken|curse|enfeebl|distraction|auditory sound|phantom sound)/i.test(cleanDesc);

      // 4. Support Spell (Buffs, Defense, Utility, Healing, Movement, Utility Cantrips)
      const isSupport = /(shield|mage armor|barkskin|protection|resist|endure elements|bull's strength|cat's grace|bear's endurance|fox's cunning|owl's wisdom|eagle's splendor|haste|fly|invisibility|blur|mirror image|displacement|stoneskin|cure|heal|vigor|restoration|remove|cleanse|detect|read magic|light|dancing lights|prestidigitation|mending|teleport|dimension door|expeditious retreat|feather fall|see invisibility|true seeing|heroism|bless|prayer|aid|divine favor|sanctuary|mage hand|open\/close|message|arcane mark)/i.test(name) ||
                        /(armor bonus|shield bonus|enhancement bonus|teleport|speed|heal|cure|hp|temp hp|aura|detect|torch|trick|telekinesis)/i.test(cleanDesc) ||
                        /(personal|ally|you\b|touched creature)/i.test(target);

      if (isDirectDamage) {
        return 'offense_spell';
      }
      if (isControl) {
        return 'spell_control';
      }
      if (isSupport) {
        return 'spell_support';
      }

      // Default fallback for non-damage spells: Utility & Support
      return 'spell_support';
    }

    function getSpellEffectiveCategory(spell) {
      if (!spell) return 'offense_spell';
      const allPins = typeof getAllCombatPins === 'function' ? getAllCombatPins() : [];
      const pinned = allPins.find(p => (p.name || '').toLowerCase().trim() === (spell.name || '').toLowerCase().trim());
      if (pinned && pinned.pinTarget && pinned.pinTarget !== 'auto') {
        return pinned.pinTarget;
      }
      return classifySpellRole(spell);
    }

    window.currentActiveCombatSpellCategory = 'offense_spell';
    window.currentSelectedCombatSpellName = null;
    window.spellReorderModeActive = false;
    window.spellModifiersExpanded = false;
    window.meleeReorderModeActive = false;
    window.rangedReorderModeActive = false;
    let _selectedCombatSpellInstanceId = '';

    function switchCombatSpellCategory(category) {
      if (!['offense_spell', 'spell_control', 'spell_support'].includes(category)) {
        category = 'offense_spell';
      }
      window.currentActiveCombatSpellCategory = category;
      _selectedCombatSpellInstanceId = '';

      // Update Sub-Tab Buttons UI
      const tabs = [
        { id: 'btn-spell-tab-offense_spell', cat: 'offense_spell', activeClass: 'bg-gradient-to-r from-purple-700 to-indigo-600 text-white shadow' },
        { id: 'btn-spell-tab-spell_control', cat: 'spell_control', activeClass: 'bg-gradient-to-r from-amber-700 to-yellow-600 text-white shadow' },
        { id: 'btn-spell-tab-spell_support', cat: 'spell_support', activeClass: 'bg-gradient-to-r from-emerald-700 to-teal-600 text-white shadow' }
      ];

      tabs.forEach(t => {
        const btn = document.getElementById(t.id);
        if (!btn) return;
        if (t.cat === category) {
          btn.className = `h-8 px-1 sm:px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer ${t.activeClass}`;
        } else {
          btn.className = 'h-8 px-1 sm:px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer text-slate-400 hover:text-white hover:bg-slate-800';
        }
      });

      // Update Category Title Header
      const titleEl = document.getElementById('combat-spell-category-title');
      if (titleEl) {
        if (category === 'offense_spell') {
          titleEl.textContent = 'OFFENSIVE SPELLS';
          titleEl.className = 'uppercase tracking-wider text-purple-300 font-bold';
        } else if (category === 'spell_control') {
          titleEl.textContent = 'CONTROL SPELLS';
          titleEl.className = 'uppercase tracking-wider text-amber-300 font-bold';
        } else {
          titleEl.textContent = 'SUPPORT SPELLS';
          titleEl.className = 'uppercase tracking-wider text-emerald-300 font-bold';
        }
      }

      // Automatically pick first spell in this category if current selected is not in it
      const allSpells = getAllCharacterCombatSpells();
      const categorySpells = allSpells.filter(sp => getSpellEffectiveCategory(sp) === category);
      const curSelected = window.currentSelectedCombatSpellName;
      const curSource = window.currentSelectedCombatSpellSource;
      const isCurInCategory = categorySpells.some(sp => sp.name === curSelected && (!curSource || sp._spellSource === curSource));
      if (!isCurInCategory && categorySpells.length > 0) {
        window.currentSelectedCombatSpellName = categorySpells[0].name;
        window.currentSelectedCombatSpellSource = categorySpells[0]._spellSource;
        _selectedCombatSpellInstanceId = categorySpells[0].instanceId || '';
      }

      populateCombatSpells();
      if (typeof renderSpellSlotsStrip === 'function') renderSpellSlotsStrip();
      renderCombatCategorySpells();
      if (typeof renderSpellTacticalModifiers === 'function') renderSpellTacticalModifiers();
      recalculateCombatSpell();
    }

    // --- 1. DAILY SPELL SLOTS TRACKER & MULTI-SOURCE ENGINE (TIER 1 - MIN 2 ROWS, 6 CELLS & SPONTANEOUS, PREPARED, DIVINE) ---
    window.currentActiveCombatSpellSlotsSourceFilter = 'all';
    window.currentSpellSlotsModalSource = 'spontaneous';

    function getAvailableSpellSlotSources(onlyActive = false) {
      const sc = (typeof character !== 'undefined' && character && character.spellcasting) ? character.spellcasting : {};
      const tob = (typeof character !== 'undefined' && character && character.tomeOfBattle) ? character.tomeOfBattle : {};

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

      const derivedSlotsView = window.CharStore?.getSheet?.()?.spells?.slotsByLevelView || null;
      // 1. Spontaneous (Sorcerer/Bard/Assassin)
      const spontSlots = (Array.isArray(derivedSlotsView?.spontaneousArray) && derivedSlotsView.spontaneousArray.length > 0)
        ? derivedSlotsView.spontaneousArray
        : toSlotsArray(sc.slots);
      // 2. Prepared (Wizard/Wu Jen)
      const prepSlots = (Array.isArray(derivedSlotsView?.preparedArray) && derivedSlotsView.preparedArray.length > 0)
        ? derivedSlotsView.preparedArray
        : toSlotsArray(sc.preparedSlots);
      // 3. Divine (Cleric/Druid/Paladin/Ranger)
      const divSlots = (Array.isArray(derivedSlotsView?.divineArray) && derivedSlotsView.divineArray.length > 0)
        ? derivedSlotsView.divineArray
        : toSlotsArray(sc.divineSlots);
      // 4. Martial (Martial Maneuvers - Warblade/Swordsage/Crusader)
      const martialReadied = Array.isArray(tob.readiedManeuvers) ? tob.readiedManeuvers : [];

      const all = [
        {
          key: 'spontaneous',
          label: 'Spontaneous Spell Slots',
          shortLabel: 'Spont.',
          subText: 'Sorcerer / Spontaneous',
          icon: '⚡',
          themeColor: 'purple',
          borderClass: 'border-purple-800/80 bg-slate-900/90 hover:border-purple-500 text-purple-200',
          depletedClass: 'border-rose-900/60 bg-rose-950/40 hover:border-rose-700 text-rose-300',
          textClass: 'text-purple-300',
          tagClass: 'bg-purple-950/70 border-purple-700/60 text-purple-300',
          slots: spontSlots
        },
        {
          key: 'prepared',
          label: 'Prepared Spell Slots',
          shortLabel: 'Prep.',
          subText: 'Wizard / Prepared',
          icon: '📖',
          themeColor: 'sky',
          borderClass: 'border-sky-800/80 bg-slate-900/90 hover:border-sky-500 text-sky-200',
          depletedClass: 'border-rose-900/60 bg-rose-950/40 hover:border-rose-700 text-rose-300',
          textClass: 'text-sky-300',
          tagClass: 'bg-sky-950/70 border-sky-700/60 text-sky-300',
          slots: prepSlots
        },
        {
          key: 'divine',
          label: 'Divine Spell Slots',
          shortLabel: 'Divine',
          subText: 'Cleric / Divine',
          icon: '🔮',
          themeColor: 'amber',
          borderClass: 'border-amber-800/80 bg-slate-900/90 hover:border-amber-500 text-amber-200',
          depletedClass: 'border-rose-900/60 bg-rose-950/40 hover:border-rose-700 text-rose-300',
          textClass: 'text-amber-300',
          tagClass: 'bg-amber-950/70 border-amber-700/60 text-amber-300',
          slots: divSlots
        },
        {
          key: 'martial',
          label: 'Martial Maneuvers',
          shortLabel: 'Maneuver',
          subText: 'Tome of Battle / Martial',
          icon: '⚔️',
          themeColor: 'rose',
          borderClass: 'border-rose-800/80 bg-slate-900/90 hover:border-rose-500 text-rose-200',
          depletedClass: 'border-rose-900/60 bg-rose-950/40 hover:border-rose-700 text-rose-300',
          textClass: 'text-rose-300',
          tagClass: 'bg-rose-950/70 border-rose-700/60 text-rose-300',
          slots: martialReadied
        }
      ];

      if (onlyActive) {
        const activeOnly = all.filter(s => s.key !== 'martial' && Array.isArray(s.slots) && s.slots.some(sl => (Number(sl.daily) || 0) > 0));
        return activeOnly.length > 0 ? activeOnly : [all[0]];
      }

      return all;
    }

    function getSpellSlotsArrayBySource(sourceKey) {
      if (!character) return [];
      if (!character.spellcasting || typeof character.spellcasting !== 'object') character.spellcasting = {};
      if (sourceKey === 'prepared') {
        if (!Array.isArray(character.spellcasting.preparedSlots)) character.spellcasting.preparedSlots = [];
        return character.spellcasting.preparedSlots;
      }
      if (sourceKey === 'divine') {
        if (!Array.isArray(character.spellcasting.divineSlots)) character.spellcasting.divineSlots = [];
        return character.spellcasting.divineSlots;
      }
      if (!Array.isArray(character.spellcasting.slots)) character.spellcasting.slots = [];
      return character.spellcasting.slots;
    }

    function getDerivedSpellSlotsBySource(sourceKey) {
      const sc = (typeof character !== 'undefined' && character && character.spellcasting) ? character.spellcasting : {};
      const derivedView = window.CharStore?.getSheet?.()?.spells?.slotsByLevelView || null;
      if (sourceKey === 'prepared') {
        if (Array.isArray(derivedView?.preparedArray) && derivedView.preparedArray.length > 0) return derivedView.preparedArray;
        return Array.isArray(sc.preparedSlots) ? sc.preparedSlots : [];
      }
      if (sourceKey === 'divine') {
        if (Array.isArray(derivedView?.divineArray) && derivedView.divineArray.length > 0) return derivedView.divineArray;
        return Array.isArray(sc.divineSlots) ? sc.divineSlots : [];
      }
      if (Array.isArray(derivedView?.spontaneousArray) && derivedView.spontaneousArray.length > 0) return derivedView.spontaneousArray;
      return Array.isArray(sc.slots) ? sc.slots : (Array.isArray(character?.spellSlots) ? character.spellSlots : []);
    }

    function getAllCharacterCombatSpells() {
      const sc = (typeof character !== 'undefined' && character && character.spellcasting) ? character.spellcasting : {};
      const spont = Array.isArray(sc.knownSpells) ? sc.knownSpells : [];
      const prep = Array.isArray(sc.preparedSpells) ? sc.preparedSpells : [];
      const div = Array.isArray(sc.divineSpells) ? sc.divineSpells : [];
      const list = [];
      const seen = new Set();
      const add = (sp, srcKey) => {
        if (!sp) return;
        const name = typeof sp === 'string' ? sp : sp.name;
        if (!name) return;
        const baseLvl = typeof sp === 'object' && sp.level !== undefined ? Number(sp.level) : 0;
        const effSlotLvl = (typeof sp === 'object') ? getCombatSpellEffectiveSlotLevel(sp) : baseLvl;
        const metaSig = (typeof sp === 'object' && Array.isArray(sp.metamagic) && sp.metamagic.length > 0)
          ? sp.metamagic.map(m => `${m?.featId || m?.id || m?.name || ''}:${m?.heightenTo ?? ''}`).join(',')
          : '';
        const key = `${name.toLowerCase().trim()}__${effSlotLvl}__${srcKey}${metaSig ? `__${metaSig}` : ''}`;
        if (seen.has(key)) return;

        // Check: Does this source (Spontaneous, Prepared, Divine) have an active daily spell slot for the effective slot level?
        // If the level is locked (daily <= 0) or no remaining daily spell slots exist (remaining <= 0), hide it on the combat page
        const slotsArr = getDerivedSpellSlotsBySource(srcKey);

        const slot = slotsArr.find(s => Number(s.level) === effSlotLvl);
        const daily = slot ? (Number(slot.daily) || 0) : 0;
        if (daily <= 0) return; // Level locked / no slot at this level for this discipline

        const used = slot ? (Number(slot.used) || 0) : 0;
        const remaining = Math.max(0, daily - used);
        if (remaining <= 0) return; // No remaining daily spell slots

        seen.add(key);
        const rawObj = typeof sp === 'object' ? { ...sp } : { name: sp, level: baseLvl };
        const obj = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveEffectiveSpellRecord === 'function')
          ? RuleEngine.resolveEffectiveSpellRecord(rawObj, character)
          : rawObj;
        obj._spellSource = srcKey;
        list.push(obj);
      };
      spont.forEach(s => add(s, 'spontaneous'));
      if (spont.length === 0 && Array.isArray(character?.spells)) {
        character.spells.forEach(s => add(s, 'spontaneous'));
      }
      prep.forEach(s => add(s, 'prepared'));
      div.forEach(s => add(s, 'divine'));
      return list;
    }

    // Save DC from RuleEngine.deriveSpellsView (single source): the casting discipline's key ability,
    // ruleFlags.spellDcBonus and V3 `spell.dc` feats (Spell Focus). RAW: metamagic does not raise the
    // Save DC; only Heighten Spell does, via the modifier's dcBonus.
    function getCombatSpellSaveDc(spell, armedDcDelta = 0) {
      const lvl = Number(spell?.level) || 0;
      const src = spell?._spellSource || getSpellSlotSource(spell);
      const view = typeof getSpellsView === 'function' ? getSpellsView() : null;
      const listKey = src === 'prepared' ? 'preparedSpells' : (src === 'divine' ? 'divineSpells' : 'knownSpells');
      const nameKey = String(spell?.name || '').toLowerCase().trim();
      const spellArr = view?.spellsByLevelView?.[listKey] || [];
      const enriched = (spell?.instanceId
        ? spellArr.find(s => s && s.instanceId && String(s.instanceId) === String(spell.instanceId))
        : null)
        || spellArr.find(s => s
          && Number(s.level) === lvl
          && String(s.name || '').toLowerCase().trim() === nameKey);
      const extra = Number(armedDcDelta) || 0;
      if (enriched && Number.isFinite(Number(enriched.saveDc))) return Number(enriched.saveDc) + extra;
      const prepDelta = (Array.isArray(spell?.metamagic) && spell.metamagic.length > 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function')
        ? (Number(RuleEngine.resolveMetamagic(spell, character)?.saveDcDelta) || 0)
        : 0;
      const base = Number(view?.casterStatsView?.[src]?.baseSaveDc);
      return (Number.isFinite(base) ? base : 10) + lvl + prepDelta + extra;
    }

    function getCombatSpellLevelHeaderDcText(lvl, lvlSpells = [], sources = []) {
      const dcs = [];
      if (Array.isArray(lvlSpells) && lvlSpells.length > 0) {
        lvlSpells.forEach(sp => {
          const val = getCombatSpellSaveDc(sp, 0);
          if (Number.isFinite(val) && !dcs.includes(val)) dcs.push(val);
        });
        if (dcs.length > 0) {
          dcs.sort((a, b) => a - b);
          return `DC ${dcs.join('/')}`;
        }
      }
      const levelNum = Number(lvl) || 0;
      const view = typeof getSpellsView === 'function' ? getSpellsView() : null;
      const discOrder = [];
      if (Array.isArray(sources)) {
        sources.forEach(src => {
          const sk = src?.key;
          if ((sk === 'spontaneous' || sk === 'prepared' || sk === 'divine') && !discOrder.includes(sk)) {
            discOrder.push(sk);
          }
        });
      }
      if (discOrder.length === 0) discOrder.push('spontaneous');
      discOrder.forEach(sk => {
        const base = Number(view?.casterStatsView?.[sk]?.baseSaveDc);
        const val = Number.isFinite(base)
          ? (base + levelNum)
          : (typeof getSpellDc === 'function' ? getSpellDc(levelNum, sk) : (10 + levelNum));
        if (!dcs.includes(val)) dcs.push(val);
      });
      return `DC ${dcs.join('/')}`;
    }

    function getSpellSlotSource(spell) {
      if (!spell) return 'spontaneous';
      if (spell._spellSource) return spell._spellSource;
      const nameClean = (spell.name || '').toLowerCase().trim();
      const sourceClean = (spell.source || '').toLowerCase();
      const tags = (spell.tags || []).map(t => String(t).toLowerCase());

      const isDivine = (character?.spellcasting?.divineSpells || []).some(s => (s.name || '').toLowerCase().trim() === nameClean)
        || tags.includes('divine') || sourceClean.includes('cleric') || sourceClean.includes('druid') || sourceClean.includes('divine');

      const isPrepared = (character?.spellcasting?.preparedSpells || []).some(s => (s.name || '').toLowerCase().trim() === nameClean)
        || tags.includes('prepared') || tags.includes('wizard') || sourceClean.includes('wizard');

      if (isDivine && (character?.spellcasting?.divineSlots || []).some(s => (Number(s.daily) || 0) > 0)) {
        return 'divine';
      }
      if (isPrepared && (character?.spellcasting?.preparedSlots || []).some(s => (Number(s.daily) || 0) > 0)) {
        return 'prepared';
      }
      return 'spontaneous';
    }

    function getCombatSpellEffectiveSlotLevel(sp) {
      if (!sp) return 0;
      if (Array.isArray(sp.metamagic) && sp.metamagic.length > 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function') {
        const mm = RuleEngine.resolveMetamagic(sp, character);
        if (mm && Number.isFinite(Number(mm.effectiveSlotLevel))) return Number(mm.effectiveSlotLevel);
      }
      return Number(sp.level) || 0;
    }

    function renderSpellSlotsStrip() {}

    function setCombatSpellLevelFilter(lvl) {
      if (lvl === 'all' || window.currentActiveCombatSpellLevelFilter === lvl) {
        window.currentActiveCombatSpellLevelFilter = 'all';
      } else {
        window.currentActiveCombatSpellLevelFilter = Number(lvl);
      }
      renderSpellSlotsStrip();
      renderCombatCategorySpells();
    }

    // Modal: Spell Slots Manager
    function openSpellSlotsModal(focusLvl, sourceKey) {
      if (sourceKey) window.currentSpellSlotsModalSource = sourceKey;
      if (window.CalmModals && typeof window.CalmModals.openSpellSlotsModal === 'function') {
        window.CalmModals.openSpellSlotsModal(focusLvl, sourceKey || '');
      }
    }

    function closeSpellSlotsModal() {
      if (window.CalmModals && typeof window.CalmModals.close === 'function') {
        window.CalmModals.close('calm-modal-spell-slots');
      }
    }

    function switchModalSlotSource(sourceKey) {
      window.currentSpellSlotsModalSource = sourceKey;
      renderSpellSlotsModalRows();
    }

    function renderSpellSlotsModalRows() {
      if (window.CalmModals && typeof window.CalmModals.refreshSpellSlotsModal === 'function') {
        window.CalmModals.refreshSpellSlotsModal();
      }
    }

    function modifySpellSlotDaily(lvl, delta, sourceKey) {
      if (!character) return;
      const key = sourceKey || window.currentCompactSlotsSource || window.currentSpellSlotsModalSource || 'spontaneous';
      const numLvl = Number(lvl) || 0;
      const d = Number(delta) || 0;

      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/adjustSlot',
          payload: { discipline: key, level: numLvl, deltaDmBonus: d },
          meta: { label: `DM Bonus Slot L${numLvl} (${d >= 0 ? '+' : ''}${d})` }
        });
      }
      const out = (typeof CharStore !== 'undefined' && typeof CharStore.getLastOutcome === 'function') ? CharStore.getLastOutcome() : null;
      const slotAfter = getDerivedSpellSlotsBySource(key).find(item => Number(item.level) === numLvl)
        || getSpellSlotsArrayBySource(key).find(item => Number(item.level) === numLvl);
      const nextDaily = Number(out?.daily ?? slotAfter?.daily ?? 0) || 0;

      saveStateToStorage(false);
      renderSpellSlotsStrip();
      renderSpellSlotsModalRows();
      renderCombatCategorySpells();
      recalculateCombatSpell();
      if (typeof renderSpellSlots === 'function') renderSpellSlots();
      if (key === 'prepared' && typeof renderPreparedSpells === 'function') renderPreparedSpells();
      if (key === 'divine' && typeof renderDivineSpells === 'function') renderDivineSpells();
      if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
        window.Sheet.bus.emit(['spells'], { source: 'slotDaily' });
      }
      if (typeof renderAll === 'function') renderAll({ skipRecompute: true });

      showDiceTopToast({
        icon: '✨',
        title: nextDaily > 0 ? 'Daily Slot Updated' : 'DM Slot Removed',
        breakdown: nextDaily > 0
          ? `Level ${numLvl} slot capacity adjusted by ${d > 0 ? '+' + d : d} (DM Bonus).`
          : `Level ${numLvl} DM slot removed and locked.`,
        total: nextDaily > 0 ? `${nextDaily} Slots` : 'Locked'
      });
    }

    function revokeSpellSlotLevel(lvl, sourceKey) {
      if (!character) return;
      const key = sourceKey || window.currentCompactSlotsSource || window.currentSpellSlotsModalSource || 'spontaneous';
      const numLvl = Number(lvl) || 0;
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/adjustSlot',
          payload: { discipline: key, level: numLvl, revokeDmBonus: true },
          meta: { label: `Remove DM Bonus Slot L${numLvl}` }
        });
      }
      saveStateToStorage(false);
      renderSpellSlotsStrip();
      renderSpellSlotsModalRows();
      renderCombatCategorySpells();
      recalculateCombatSpell();
      if (typeof renderSpellSlots === 'function') renderSpellSlots();
      if (key === 'prepared' && typeof renderPreparedSpells === 'function') renderPreparedSpells();
      if (key === 'divine' && typeof renderDivineSpells === 'function') renderDivineSpells();
      if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
        window.Sheet.bus.emit(['spells'], { source: 'slotRevoke' });
      }
      if (typeof renderAll === 'function') renderAll({ skipRecompute: true });
      showDiceTopToast({
        icon: '🗑️',
        title: 'DM Slot Removed',
        breakdown: `Level ${numLvl} ${key === 'prepared' ? 'prepared' : (key === 'divine' ? 'divine' : 'spontaneous')} DM bonus slots cleared.`,
        total: 'Updated'
      });
    }

    function modifySpellsKnownQuota(lvl, delta) {
      if (!character) return;
      const numLvl = Number(lvl) || 0;
      const d = Number(delta) || 0;
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/adjustSlot',
          payload: { discipline: 'spontaneous', level: numLvl, deltaKnownBonus: d },
          meta: { label: `Spells Known Quota L${numLvl} (${d >= 0 ? '+' : ''}${d})` }
        });
      }
      const slotAfter = getDerivedSpellSlotsBySource('spontaneous').find(item => Number(item.level) === numLvl)
        || getSpellSlotsArrayBySource('spontaneous').find(item => Number(item.level) === numLvl);
      const nextQuota = Number(slotAfter?.known ?? (typeof getSpellsKnownQuota === 'function' ? getSpellsKnownQuota(numLvl) : 0)) || 0;

      saveStateToStorage(false);
      renderSpellSlotsModalRows();
      if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
        window.Sheet.bus.emit(['spells'], { source: 'knownQuota' });
      }
      if (typeof renderAll === 'function') renderAll({ skipRecompute: true });
      showDiceTopToast({
        icon: '✨',
        title: 'Spells Known Quota',
        breakdown: `Level ${numLvl} spells known quota adjusted by ${d > 0 ? '+' + d : d} (DM Bonus).`,
        total: `${nextQuota} Quota`
      });
    }

    function modifyMartialReadiedQuota(delta) {
      if (!character) return;
      if (!character.tomeOfBattle) character.tomeOfBattle = {};
      const curBonus = Number(character.tomeOfBattle.dmReadiedBonus) || 0;
      character.tomeOfBattle.dmReadiedBonus = curBonus + delta;
      saveStateToStorage(false);
      renderManeuvers();
      renderSpellSlotsModalRows();
      if (typeof showDiceTopToast === 'function') {
        const info = getInitiatorInfo();
        showDiceTopToast({
          icon: '⚔️',
          title: 'Readied Maneuver Quota',
          breakdown: `Readied maneuver capacity adjusted by ${delta > 0 ? '+' + delta : delta} (DM Bonus).`,
          total: `${info.maxReadied} Readied Deck`
        });
      }
    }

    function modifyMartialKnownQuota(type, delta) {
      if (!character) return;
      if (!character.tomeOfBattle) character.tomeOfBattle = {};
      if (type === 'stance') {
        const curBonus = Number(character.tomeOfBattle.dmStanceBonus) || 0;
        character.tomeOfBattle.dmStanceBonus = curBonus + delta;
      } else {
        const curBonus = Number(character.tomeOfBattle.dmKnownBonus) || 0;
        character.tomeOfBattle.dmKnownBonus = curBonus + delta;
      }
      saveStateToStorage(false);
      renderManeuvers();
      renderSpellSlotsModalRows();
      if (typeof showDiceTopToast === 'function') {
        const info = getInitiatorInfo();
        showDiceTopToast({
          icon: '🥋',
          title: type === 'stance' ? 'Stances Known Quota' : 'Maneuvers Known Quota',
          breakdown: `${type === 'stance' ? 'Stances' : 'Maneuvers'} known quota adjusted by ${delta > 0 ? '+' + delta : delta} (DM Bonus).`,
          total: type === 'stance' ? `${info.maxKnownStances} Stances` : `${info.maxKnownManeuvers} Maneuvers`
        });
      }
    }

    function toggleManeuverReadiedInModal(escapedName) {
      toggleManeuverReadied(escapedName);
      renderSpellSlotsModalRows();
    }

    function modifySpellSlotUsed(lvl, delta, sourceKey) {
      if (!character) return;
      const key = sourceKey || window.currentSpellSlotsModalSource || 'spontaneous';
      const numLvl = Number(lvl) || 0;
      const curSlot = getDerivedSpellSlotsBySource(key).find(item => Number(item.level) === numLvl)
        || getSpellSlotsArrayBySource(key).find(item => Number(item.level) === numLvl);
      if (!curSlot) return;

      const used = Number(curSlot.used) || 0;
      const d = Number(delta) || 0;

      // If user clicks +1 (delta = -1) when all slots are full, increase daily capacity by +1 (DM Slot Bonusu)
      if (d < 0 && used <= 0) {
        modifySpellSlotDaily(numLvl, 1, key);
        return;
      }

      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/adjustSlot',
          payload: { discipline: key, level: numLvl, deltaUsed: d },
          meta: { label: `${d > 0 ? 'Spend' : 'Restore'} L${numLvl} Slot` }
        });
      }

      saveStateToStorage(false);
      renderSpellSlotsStrip();
      renderSpellSlotsModalRows();
      renderCombatCategorySpells();
      recalculateCombatSpell();
      if (typeof renderSpellSlots === 'function') renderSpellSlots();
      if (key === 'prepared' && typeof renderPreparedSpells === 'function') renderPreparedSpells();
      if (key === 'divine' && typeof renderDivineSpells === 'function') renderDivineSpells();
      if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
        window.Sheet.bus.emit(['spells'], { source: 'slotUsed' });
      }
      if (typeof renderAll === 'function') renderAll({ skipRecompute: true });
    }

    function unprepareSpellForLevel(lvl) {
      if (!character?.spellcasting?.preparedSpells) return;
      const list = character.spellcasting.preparedSpells;
      for (let i = list.length - 1; i >= 0; i--) {
        if (Number(list[i].level) === Number(lvl)) {
          deletePreparedSpell(i);
          return;
        }
      }
    }

    function unprepareDivineSpellForLevel(lvl) {
      if (!character?.spellcasting?.divineSpells) return;
      const list = character.spellcasting.divineSpells;
      for (let i = list.length - 1; i >= 0; i--) {
        if (Number(list[i].level) === Number(lvl)) {
          deleteDivineSpell(i);
          return;
        }
      }
    }

    function replenishAllSpellSlots() {
      (character?.spellcasting?.slots || []).forEach(s => s.used = 0);
      (character?.spellcasting?.preparedSlots || []).forEach(s => s.used = 0);
      (character?.spellcasting?.divineSlots || []).forEach(s => {
        s.used = 0;
        s.domainUsed = 0;
      });
      if (character?.spellcasting) {
        character.spellcasting.turnUndeadUsed = 0;
        character.spellcasting.domainPowerUses = {};
      }
      (character?.tomeOfBattle?.readiedManeuvers || []).forEach(m => m.expended = false);

      saveStateToStorage(false);
      renderSpellSlotsStrip();
      renderSpellSlotsModalRows();
      renderCombatCategorySpells();
      recalculateCombatSpell();
      if (typeof renderSpellSlots === 'function') renderSpellSlots();
      if (typeof renderPreparedSpells === 'function') renderPreparedSpells();
      if (typeof renderDivineSpells === 'function') renderDivineSpells();
      if (typeof renderManeuvers === 'function') renderManeuvers();
      closeSpellSlotsModal();

      if (typeof showDiceTopToast === 'function') {
        showDiceTopToast({
          icon: '🌙',
          title: 'All Spell Slots & Maneuvers Refreshed',
          breakdown: 'All spell slots and Tome of Battle readied maneuvers have been refreshed.',
          total: 'Yenilendi'
        });
      }
    }

    function getEffectiveSpellCasterLevel(spell = null) {
      let baseCl = 0;
      if (spell) {
        const spellNameLower = (spell.name || '').toLowerCase();
        const isDivineSpell = (spell._spellSource === 'divine') || (Array.isArray(character?.spellcasting?.divineSpells) && character.spellcasting.divineSpells.some(s => (s.name || '').toLowerCase() === spellNameLower));
        const isPreparedSpell = (spell._spellSource === 'prepared') || (Array.isArray(character?.spellcasting?.preparedSpells) && character.spellcasting.preparedSpells.some(s => (s.name || '').toLowerCase() === spellNameLower));

        if (isDivineSpell && typeof getDivineCasterInfo === 'function') {
          const dCl = Number(getDivineCasterInfo().cl);
          if (dCl > 0) baseCl = dCl;
        }
        if (!baseCl && isPreparedSpell && typeof getPreparedCasterInfo === 'function') {
          const pCl = Number(getPreparedCasterInfo().cl);
          if (pCl > 0) baseCl = pCl;
        }
      }

      if (!baseCl) {
        const sCl = typeof getCasterInfo === 'function' ? (Number(getCasterInfo()?.cl) || 0) : 0;
        const pCl = typeof getPreparedCasterInfo === 'function' ? (Number(getPreparedCasterInfo()?.cl) || 0) : 0;
        const dCl = typeof getDivineCasterInfo === 'function' ? (Number(getDivineCasterInfo()?.cl) || 0) : 0;
        baseCl = Math.max(sCl, pCl, dCl);
      }

      if (!baseCl) {
        baseCl = Number(character?.spellcasting?.cl) || Number(character?.spellcasting?.caster_level) || Number(character?.casterLevel) || Number(character?.level) || 1;
      }

      if (spell && typeof RuleEngine !== 'undefined' && typeof RuleEngine.getSpellEffectiveCasterLevel === 'function') {
        return RuleEngine.getSpellEffectiveCasterLevel(spell, character, baseCl);
      }

      return baseCl;
    }

    // --- SPELL CRITICAL PARAMETERS & HOVER TOOLTIP ENGINE ---
    function getSpellCriticalParams(spell) {
      if (!spell) {
        return {
          dice: '',
          effect: 'None',
          save: 'None',
          saveDC: null,
          sr: 'No',
          school: 'Universal',
          descriptor: '',
          fullSchool: 'Universal',
          action: 'Standard',
          range: 'Close',
          duration: 'Instantaneous',
          target: '1 Target',
          components: 'V, S',
          benefit: ''
        };
      }

      const effSpell = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveEffectiveSpellRecord === 'function')
        ? (RuleEngine.resolveEffectiveSpellRecord(spell, character) || spell)
        : spell;

      const cl = getEffectiveSpellCasterLevel(effSpell);
      const scaling = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveSpellDynamicScaling === 'function')
        ? RuleEngine.resolveSpellDynamicScaling(effSpell, cl)
        : null;

      // 1. Damage / Dice expression (V3 effects roll block primary lookup + fallback)
      const v3RollPart = (Array.isArray(effSpell.effects) && effSpell.effects.find(e => e && e.type === 'roll')) || null;
      const v3RollDice = v3RollPart
        ? (v3RollPart.dice || (v3RollPart.die && v3RollPart.die !== 'flat' ? `${v3RollPart.count || 1}${String(v3RollPart.die).replace(/^\d+/, '')}` : ''))
        : '';
      let diceExpr = (scaling && scaling.diceFormula) ? scaling.diceFormula : (v3RollDice || effSpell.dice || effSpell.damageDice || '');
      if (diceExpr && (String(diceExpr).includes('@') || /\b(min|max|floor|ceil)\s*\(/i.test(String(diceExpr))) && typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateFormula === 'function') {
        const evaluated = RuleEngine.evaluateFormula(String(diceExpr), { cl, level: cl, critMult: 1, ...(effSpell.dialValues ? { dialValues: effSpell.dialValues } : {}) });
        if (evaluated && String(evaluated) !== '0') diceExpr = String(evaluated).trim();
      }
      if (!diceExpr && effSpell.benefit) {
        const text = effSpell.benefit || '';
        const m = text.match(/\b\d+d\d+(?:\s*[+-]\s*\d+)?\b/i);
        if (m) diceExpr = m[0];
      }
      let effectText = (scaling && scaling.displayText)
        ? scaling.displayText
        : (diceExpr ? `${diceExpr} ${effSpell.dmgType || ''}`.trim() : (effSpell.effect || effSpell.delivery?.target || effSpell.target || ''));

      // 2. Saving Throw & Dynamic DC
      const delivSave = effSpell.delivery?.save;
      let saveText = (delivSave && typeof delivSave === 'object' && delivSave.type)
        ? (delivSave.type === 'None' ? 'None' : `${delivSave.type}${delivSave.effect ? ' ' + delivSave.effect : ''}`.trim())
        : (effSpell.save || effSpell.savingThrow || '');
      if (!saveText) {
        if (effSpell.attackType === 'saving_throw') {
          saveText = 'Reflex / Will / Fort';
        } else if (effSpell.benefit && /save|saving throw|reflex|fortitude|will/i.test(effSpell.benefit)) {
          const sm = effSpell.benefit.match(/(reflex|fortitude|will)\s*(?:half|negates|partial)?/i);
          if (sm) saveText = sm[0];
        }
      }

      let saveDC = null;
      let formattedSave = 'None';
      const isSaveNone = !saveText || /^(none|no|harmless)$/i.test(saveText.trim());
      if (!isSaveNone) {
        saveDC = getCombatSpellSaveDc(effSpell);
        let cleanSaveLabel = saveText;
        if (/reflex/i.test(saveText)) cleanSaveLabel = /half/i.test(saveText) ? 'Reflex Half' : (/negates/i.test(saveText) ? 'Reflex Negates' : 'Reflex');
        else if (/will/i.test(saveText)) cleanSaveLabel = /half/i.test(saveText) ? 'Will Half' : (/negates/i.test(saveText) ? 'Will Negates' : 'Will');
        else if (/fortitude/i.test(saveText)) cleanSaveLabel = /half/i.test(saveText) ? 'Fort Half' : (/negates/i.test(saveText) ? 'Fort Negates' : 'Fort');

        formattedSave = `DC ${saveDC} ${cleanSaveLabel}`;
      }

      // 3. Spell Resistance (SR) — V3 delivery.spellResistance first; Personal/Self/Buff spells never default to SR Yes
      let srText = String(effSpell.delivery?.spellResistance || effSpell.spellResistance || effSpell.sr || '').trim();
      if (!srText || srText === 'false' || srText === 'true') {
        if (srText === 'false' || effSpell.sr === false) srText = 'No';
        else if (srText === 'true' || effSpell.sr === true) srText = 'Yes';
        else {
          const effRng = String(effSpell.delivery?.range || effSpell.range || '').toLowerCase();
          const effTgt = String(effSpell.delivery?.target || effSpell.target || '').toLowerCase();
          const isPersOrBuff = effRng.includes('personal') || effTgt === 'you'
            || (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveSpellBuffSpec === 'function' && Boolean(RuleEngine.resolveSpellBuffSpec(effSpell, character, cl)?.isBuffSpell));
          const noSrSpells = /(acid arrow|acid splash|orb of|glitterdust|grease|web|solid fog|fog cloud|stinking cloud|black tentacles|teleport|dimension door)/i;
          if (isPersOrBuff || noSrSpells.test(effSpell.name || '') || (effSpell.level === 0 && (effSpell.name || '').toLowerCase().includes('light'))) {
            srText = 'No';
          } else {
            srText = 'Yes';
          }
        }
      } else {
        srText = /yes/i.test(srText) ? 'Yes' : 'No';
      }

      // 4. Descriptor / Subschool
      let descriptor = '';
      const tags = (effSpell.tags || []).map(t => String(t).toLowerCase());
      const dmgType = (effSpell.dmgType || '').toLowerCase();
      const rawText = `${effSpell.name} ${effSpell.benefit || ''} ${tags.join(' ')}`.toLowerCase();
      
      if (tags.includes('force') || dmgType.includes('force') || /force\s+damage/i.test(rawText)) descriptor = '[Force]';
      else if (tags.includes('fire') || dmgType.includes('fire')) descriptor = '[Fire]';
      else if (tags.includes('cold') || dmgType.includes('cold')) descriptor = '[Cold]';
      else if (tags.includes('acid') || dmgType.includes('acid')) descriptor = '[Acid]';
      else if (tags.includes('electricity') || dmgType.includes('electricity')) descriptor = '[Electricity]';
      else if (tags.includes('sonic') || dmgType.includes('sonic')) descriptor = '[Sonic]';
      else if (tags.includes('mind-affecting') || /mind-affecting/i.test(rawText)) descriptor = '[Mind-Affecting]';
      else if (tags.includes('light') || /light/i.test(spell.name)) descriptor = '[Light]';
      else if (tags.includes('darkness') || /darkness/i.test(spell.name)) descriptor = '[Darkness]';
      else if (tags.includes('death') || /death/i.test(rawText)) descriptor = '[Death]';

      const baseSchool = effSpell.spell?.school || effSpell.school || 'Universal';
      const fullSchool = descriptor ? `${baseSchool} ${descriptor}` : baseSchool;

      // 5. Action
      const rawAction = effSpell.delivery?.action || effSpell.action || effSpell.castTime || 'Standard Action';
      let actionFormatted = '1 Standard';
      if (/swift/i.test(rawAction)) actionFormatted = '1 Swift';
      else if (/immediate/i.test(rawAction)) actionFormatted = '1 Immediate';
      else if (/full/i.test(rawAction)) actionFormatted = 'Full-Round';
      else if (/round/i.test(rawAction)) actionFormatted = '1 Round';
      else if (/min/i.test(rawAction)) actionFormatted = rawAction;

      // 6. Range (Formatted with CL feet)
      function formatSpellRangeExact(rangeStr, casterLvl) {
        if (!rangeStr) return 'Close (25 ft + 5 ft/2 lvl)';
        const rLower = rangeStr.toLowerCase();
        if (rLower.includes('personal')) return 'Personal';
        if (rLower.includes('touch')) return 'Touch';
        if (rLower.includes('close')) {
          const feet = 25 + Math.floor(casterLvl / 2) * 5;
          return `Close (${feet} ft)`;
        }
        if (rLower.includes('medium')) {
          const feet = 100 + casterLvl * 10;
          return `Medium (${feet} ft)`;
        }
        if (rLower.includes('long')) {
          const feet = 400 + casterLvl * 40;
          return `Long (${feet} ft)`;
        }
        return rangeStr;
      }
      const rangeFormatted = formatSpellRangeExact(effSpell.delivery?.range || effSpell.range, cl);

      // 7. Duration (Formatted with CL calculation)
      const rawDur = effSpell.lifecycle?.durationText || effSpell.duration || 'Instantaneous';
      let durationFormatted = 'Instantaneous';
      if (/instantaneous/i.test(rawDur)) {
        durationFormatted = 'Instantaneous';
      } else if (/round/i.test(rawDur)) {
        durationFormatted = `${cl} Rounds`;
      } else if (/min/i.test(rawDur)) {
        if (/level|lvl/i.test(rawDur)) {
          const perLvlMatch = String(rawDur).match(/(\d+)\s*min/i);
          const minsPerLvl = perLvlMatch ? Math.max(1, parseInt(perLvlMatch[1], 10)) : 1;
          durationFormatted = `${cl * minsPerLvl} Min (${minsPerLvl} min/lvl)`;
        } else {
          durationFormatted = rawDur;
        }
      } else if (/hour/i.test(rawDur)) {
        if (/level|lvl/i.test(rawDur)) {
          const perHrMatch = String(rawDur).match(/(\d+)\s*(?:hour|hr)/i);
          const hrsPerLvl = perHrMatch ? Math.max(1, parseInt(perHrMatch[1], 10)) : 1;
          durationFormatted = `${cl * hrsPerLvl} Hours (${hrsPerLvl} hr/lvl)`;
        } else {
          durationFormatted = rawDur;
        }
      } else if (/concentration/i.test(rawDur)) {
        durationFormatted = 'Concentration';
      } else {
        durationFormatted = rawDur;
      }

      // 8. Target / Area
      let targetFormatted = effSpell.delivery?.target || effSpell.delivery?.area || effSpell.target || '';
      if (!targetFormatted) {
        const sName = (spell.name || '').toLowerCase();
        if (sName === 'magic missile') targetFormatted = 'Up to 5 Creatures';
        else if (sName === 'shield' || rangeFormatted.includes('Personal')) targetFormatted = 'Personal';
        else if (rangeFormatted.includes('Touch')) targetFormatted = '1 Creature / Object';
        else if (/ray|scorching ray|searing light|disintegrate/i.test(sName)) targetFormatted = '1 Target (Ray)';
        else if (/fireball/i.test(sName)) targetFormatted = '20-ft. Radius Spread';
        else if (/lightning bolt/i.test(sName)) targetFormatted = '120-ft. Line';
        else if (/cone/i.test(sName)) targetFormatted = 'Cone-Shaped Burst';
        else if (/bless/i.test(sName)) targetFormatted = 'Allies within 50 ft.';
        else targetFormatted = '1 Creature / Target';
      }

      // 9. Components
      const rawComps = effSpell.components || effSpell.spell?.components || '';
      let componentsFormatted = Array.isArray(rawComps) ? rawComps.join(', ') : String(rawComps || '');
      if (!componentsFormatted) {
        const src = spell._spellSource || (typeof getSpellSlotSource === 'function' ? getSpellSlotSource(spell) : 'spontaneous');
        const sName = (spell.name || '').toLowerCase();
        if (src === 'divine') {
          componentsFormatted = 'V, S, DF';
        } else if (/feather fall/i.test(sName) || /blindness/i.test(sName) || /dimension door/i.test(sName)) {
          componentsFormatted = 'V';
        } else if (/mage armor/i.test(sName) || /read magic/i.test(sName)) {
          componentsFormatted = 'V, S, F';
        } else if (/fireball/i.test(sName) || /bull's strength/i.test(sName) || /lightning bolt/i.test(sName) || /reciprocal gyre/i.test(sName)) {
          componentsFormatted = 'V, S, M';
        } else {
          componentsFormatted = 'V, S';
        }
      }

      return {
        dice: diceExpr,
        effect: effectText,
        save: formattedSave,
        saveDC: saveDC,
        sr: srText,
        school: baseSchool,
        descriptor: descriptor,
        fullSchool: fullSchool,
        action: actionFormatted,
        range: rangeFormatted,
        duration: durationFormatted,
        target: targetFormatted,
        components: componentsFormatted,
        benefit: effSpell.benefit || effSpell.desc || effSpell.description || effSpell.text || ''
      };
    }

    function hideSpellHoverTooltip() {}

    // --- COMBAT TACTICAL MODIFIERS HOVER TOOLTIP ENGINE ---
    function getCombatModifierTooltipData(identifier, category) {
      if (!character) return null;
      const idClean = String(identifier || '').toLowerCase().trim();

      // 1. Check Defense modifiers
      if (idClean === 'fightingdefensively' || idClean === 'fighting def.' || idClean === 'fighting def') {
        const _cbRs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
          ? RuleEngine.getActiveRuleset(character, { allowNull: true })
          : null;
        const _cbDef = (_cbRs && typeof _cbRs.resolveDefensiveStanceBonus === 'function')
          ? _cbRs.resolveDefensiveStanceBonus(character)
          : { fightingDefensivelyDodge: 2, qualified: false, skillName: 'Tumble', threshold: 5 };
        const fdDodge = _cbDef.fightingDefensivelyDodge;
        return {
          title: 'Fighting Defensively',
          type: 'Combat Action',
          color: 'indigo',
          val1: `+${fdDodge} Dodge AC`,
          val2: '-4 Attack Penalty',
          source: `${(typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRulesetDisplayName === 'function') ? RuleEngine.getRulesetDisplayName(character) : 'D&D 3.5e'} RAW`,
          action: 'Standard / Full Atk',
          desc: `Fight cautiously while attacking. You take a -4 penalty on all attacks in a round to gain a +${fdDodge} dodge bonus to AC until your next turn${_cbDef.qualified ? ` (+${fdDodge} Dodge AC with ${_cbDef.threshold}+ ranks in ${_cbDef.skillName})` : ''}. Cannot be combined with Total Defense.`
        };
      }

      if (idClean === 'totaldefense' || idClean === 'total defense') {
        const _cbRsTd = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
          ? RuleEngine.getActiveRuleset(character, { allowNull: true })
          : null;
        const _cbDefTd = (_cbRsTd && typeof _cbRsTd.resolveDefensiveStanceBonus === 'function')
          ? _cbRsTd.resolveDefensiveStanceBonus(character)
          : { totalDefenseDodge: 4, qualified: false, skillName: 'Tumble', threshold: 5 };
        const tdDodge = _cbDefTd.totalDefenseDodge;
        return {
          title: 'Total Defense',
          type: 'Standard Action',
          color: 'indigo',
          val1: `+${tdDodge} Dodge AC`,
          val2: 'No Attacks / AoO',
          source: `${(typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRulesetDisplayName === 'function') ? RuleEngine.getRulesetDisplayName(character) : 'D&D 3.5e'} RAW`,
          action: 'Standard Action',
          desc: `Dedicate your standard action entirely to defending yourself. You gain a +${tdDodge} dodge bonus to AC for 1 round${_cbDefTd.qualified ? ` (+${tdDodge} Dodge AC with ${_cbDefTd.threshold}+ ranks in ${_cbDefTd.skillName})` : ''}. You cannot attack or make Attacks of Opportunity (AoO).`
        };
      }

      if (idClean === 'shieldblock' || idClean === 'shield block') {
        const sbInfo = RuleEngine.getShieldBlockAllyBonus(character);
        return {
          title: 'Shield Block',
          type: 'Counter (Maneuver)',
          color: 'indigo',
          val1: `Ally +${sbInfo.total} Shield AC`,
          val2: 'Devoted Spirit 2',
          source: 'Tome of Battle',
          action: 'Immediate Action',
          desc: `As an Immediate Action, grant an adjacent ally a shield bonus to AC equal to your shield's AC bonus + 4 (currently +${sbInfo.total}${sbInfo.hasShield ? '' : ', no shield equipped'}) against one attack. Your own AC does not change.`
        };
      }

      // 2. Check Melee Fixed modifiers
      if (idClean === 'flanking') {
        return {
          title: 'Flanking',
          type: 'Positional',
          color: 'sky',
          val1: '+2 Melee Attack Bonus',
          val2: 'Enables Sneak Attack',
          source: `${(typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRulesetDisplayName === 'function') ? RuleEngine.getRulesetDisplayName(character) : 'D&D 3.5e'} RAW`,
          action: 'Passive (Positional)',
          desc: 'When you and an ally threaten a defender from opposite borders or corners, you flank that opponent, gaining a +2 flanking bonus on melee attack rolls and enabling Sneak Attack damage.'
        };
      }

      if (idClean === 'charge') {
        return {
          title: 'Charge',
          type: 'Special Action',
          color: 'rose',
          val1: '+2 Attack Bonus',
          val2: '-2 AC Penalty (1 Rd)',
          source: `${(typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRulesetDisplayName === 'function') ? RuleEngine.getRulesetDisplayName(character) : 'D&D 3.5e'} RAW`,
          action: 'Full-Round Action',
          desc: 'Move at least 10 ft. in a straight line toward an opponent and make a single melee attack with a +2 bonus on the attack roll and a -2 penalty to your AC until the start of your next turn.'
        };
      }

      if (idClean === 'higherground' || idClean === 'higher gr.' || idClean === 'higher gr') {
        return {
          title: 'Higher Ground',
          type: 'Positional',
          color: 'amber',
          val1: '+1 Melee Attack Bonus',
          val2: 'Elevation Advantage',
          source: `${(typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRulesetDisplayName === 'function') ? RuleEngine.getRulesetDisplayName(character) : 'D&D 3.5e'} RAW`,
          action: 'Passive (Elevation)',
          desc: 'When attacking from a higher elevation than your target (such as a slope, stairs, or mount), you gain a +1 bonus on melee attack rolls.'
        };
      }

      // 3. Check Spell Fixed modifiers
      if (idClean === 'defensivecast' || idClean === 'defensive casting' || idClean === 'defensive cast') {
        const currentSpell = typeof getSelectedCombatSpell === 'function' ? getSelectedCombatSpell() : null;
        const currentLvl = currentSpell ? (Number(currentSpell.level) || 0) : 0;
        const _defUi = (typeof SheetRulesetUI !== 'undefined' && typeof SheetRulesetUI.getActive === 'function')
          ? SheetRulesetUI.getActive(character)
          : null;
        const _defInfo = (_defUi && typeof _defUi.resolveDefensiveCasting === 'function')
          ? _defUi.resolveDefensiveCasting(character, { spellLevel: currentLvl })
          : null;
        const _defDcVal = _defInfo ? _defInfo.dc : (15 + currentLvl);
        const _defFormulaTxt = (_defUi && _defUi.id === 'pf1') ? 'DC 15 + 2 × Spell Level' : 'DC 15 + Spell Level';
        return {
          title: 'Defensive Casting',
          type: 'Concentration',
          color: 'indigo',
          val1: `DC ${_defDcVal} Check`,
          val2: 'Prevents AoO',
          source: `${(typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRulesetDisplayName === 'function') ? RuleEngine.getRulesetDisplayName(character) : 'D&D 3.5e'} RAW`,
          action: 'Casting a Spell',
          desc: `Cast a spell on the defensive (${_defFormulaTxt} Concentration check) to avoid provoking an Attack of Opportunity. If the check fails, the spell is lost and the slot is expended.`
        };
      }

      if (idClean === 'srcheck' || idClean === 'spell resistance') {
        const currentSpell = typeof getSelectedCombatSpell === 'function' ? getSelectedCombatSpell() : null;
        const cl = typeof getEffectiveSpellCasterLevel === 'function' ? getEffectiveSpellCasterLevel(currentSpell) : (character.casterLevel || 1);
        const srBonusFromFeats = getDerivedSpellPenetrationBonus();
        const totalSrBonus = cl + srBonusFromFeats;
        return {
          title: 'Spell Resistance (SR) Check',
          type: 'Caster Level Check',
          color: 'purple',
          val1: `1d20 + ${totalSrBonus} vs SR`,
          val2: `CL ${cl} ${srBonusFromFeats > 0 ? '(+Feat: +' + srBonusFromFeats + ')' : ''}`,
          source: 'D&D 3.5e RAW',
          action: 'Upon Spell Cast',
          desc: 'To overcome a creature\'s Spell Resistance (SR), roll 1d20 + Caster Level (+ Spell Penetration bonuses). If the result equals or exceeds the target\'s SR, the spell takes effect.'
        };
      }

      if (idClean === 'turnundead') {
        const info = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getTurnUndeadAndDomainPowers === 'function')
          ? RuleEngine.getTurnUndeadAndDomainPowers(character)
          : { maxDailyTurns: 3, effectiveTurningLevel: 1, turningCheckFormula: '1d20', turningDamageFormula: '2d6', turningBonusSources: [] };
        const spontProfile = (typeof getDivineSpontaneousProfile === 'function')
          ? getDivineSpontaneousProfile(character)
          : ((typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveDivineSpontaneousProfile === 'function')
            ? RuleEngine.resolveDivineSpontaneousProfile(character)
            : null);
        const isRebuke = spontProfile
          ? spontProfile.isRebuke
          : (((typeof resolveClericEnergyPolicy === 'function' ? resolveClericEnergyPolicy(character)?.forcedMode : null) || character?.spellcasting?.clericSpontaneousMode || 'cure') === 'inflict');
        const used = Math.max(0, Number(character?.spellcasting?.turnUndeadUsed) || 0);
        const rem = Math.max(0, (info.maxDailyTurns || 0) - used);
        const bonusNote = (info.turningBonusSources || []).length > 0 ? ` (${info.turningBonusSources.join(', ')})` : '';
        return {
          title: isRebuke ? 'Rebuke / Command Undead' : 'Turn / Destroy Undead',
          type: `Supernatural (${rem}/${info.maxDailyTurns || 0} Left)`,
          color: isRebuke ? 'rose' : 'amber',
          val1: `Check: ${info.turningCheckFormula} (Max HD)`,
          val2: `Damage: ${info.turningDamageFormula} HD`,
          source: `PHB p. 159 (Cleric Lvl ${info.effectiveTurningLevel})`,
          action: 'Standard Action (60 ft. range)',
          desc: `Channel ${isRebuke ? 'Negative Energy to rebuke or command' : 'Positive Energy to turn or destroy'} undead within 60 ft. (line of effect). Turning check determines highest HD undead affected (PHB Table 8-9); Turning damage determines total HD affected${bonusNote}.`
        };
      }

      if (idClean.startsWith('elemturn_')) {
        const rawPoolId = String(modId).replace(/^elemTurn_/i, '');
        const info = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getTurnUndeadAndDomainPowers === 'function')
          ? RuleEngine.getTurnUndeadAndDomainPowers(character)
          : { elementalTurningPools: [], turningCheckFormula: '1d20', turningDamageFormula: '2d6' };
        const ep = (info.elementalTurningPools || []).find(p => p.id.toLowerCase() === rawPoolId.toLowerCase());
        if (ep) {
          const used = Math.max(0, Number(character?.spellcasting?.domainPowerUses?.[ep.id]) || 0);
          const rem = Math.max(0, ep.maxUses - used);
          return {
            title: `${ep.label} (${ep.domain} Domain)`,
            type: `Domain Turning (${rem}/${ep.maxUses} Left)`,
            color: 'teal',
            val1: `Check: ${info.turningCheckFormula}`,
            val2: `Damage: ${info.turningDamageFormula} HD`,
            source: `${ep.domain} Domain (PHB p. 185)`,
            action: 'Standard Action',
            desc: `${ep.domain} Domain Granted Power: Turn or rebuke elemental/subtype creatures as a Good or Evil Cleric turns or rebukes undead. Uses its own separate daily pool (3 + CHA modifier/day).`
          };
        }
      }

      if (idClean.startsWith('dompower_')) {
        const rawPwId = String(modId).replace(/^domPower_/i, '');
        const info = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getTurnUndeadAndDomainPowers === 'function')
          ? RuleEngine.getTurnUndeadAndDomainPowers(character)
          : { activeDomainPowers: [] };
        const pw = (info.activeDomainPowers || []).find(p => p.id.toLowerCase() === rawPwId.toLowerCase());
        if (pw) {
          const used = Math.max(0, Number(character?.spellcasting?.domainPowerUses?.[pw.id]) || 0);
          const rem = Math.max(0, pw.maxUses - used);
          return {
            title: `${pw.name} (${pw.domain} Domain)`,
            type: `Domain Power (${rem}/${pw.maxUses} Left)`,
            color: 'amber',
            val1: pw.durationText || '1/day',
            val2: pw.actionType ? `${pw.actionType.charAt(0).toUpperCase() + pw.actionType.slice(1)} Action` : 'Domain Power',
            source: `${pw.domain} Domain (PHB p. 185)`,
            action: `${pw.actionType ? pw.actionType.charAt(0).toUpperCase() + pw.actionType.slice(1) : 'Standard'} Action`,
            desc: pw.summary || 'Activate Cleric Domain granted power.'
          };
        }
      }

      if (idClean.startsWith('divinefeat_')) {
        const featKey = idClean.replace(/^divinefeat_/, '');
        const chaMod = Math.floor(((Number(character?.abilities?.cha) || 10) - 10) / 2);
        const bonusVal = Math.max(1, chaMod);
        if (featKey === 'divine_might') {
          return {
            title: 'Divine Might [Divine]',
            type: 'Costs 1 Turn/Rebuke Use',
            color: 'amber',
            val1: `+${bonusVal} Sacred Damage`,
            val2: '1 Full Round',
            source: 'Complete Warrior p. 106',
            action: 'Free Action',
            desc: `Spend 1 Turn/Rebuke Undead attempt as a free action to add your Charisma bonus (+${bonusVal}) as a sacred/profane bonus to all weapon damage rolls for 1 full round.`
          };
        }
        if (featKey === 'divine_vengeance') {
          return {
            title: 'Divine Vengeance [Divine]',
            type: 'Costs 1 Turn Undead Use',
            color: 'amber',
            val1: '+2d6 Sacred Damage vs. Undead',
            val2: '1 Full Round',
            source: 'Complete Warrior p. 106',
            action: 'Free Action',
            desc: 'Spend 1 Turn Undead attempt to add +2d6 points of sacred energy damage to all successful melee attacks against undead until the end of your next action.'
          };
        }
        if (featKey === 'divine_shield') {
          return {
            title: 'Divine Shield [Divine]',
            type: 'Costs 1 Turn/Rebuke Use',
            color: 'sky',
            val1: `+${bonusVal} Shield AC Bonus`,
            val2: `${Math.max(1, Math.floor((Number(character?.level) || 1) / 2))} Rounds`,
            source: 'Complete Warrior p. 106',
            action: 'Standard Action',
            desc: `Spend 1 Turn/Rebuke Undead attempt to channel energy into your shield, adding your Charisma bonus (+${bonusVal}) to your shield's AC bonus for a number of rounds equal to half your character level.`
          };
        }
      }

      // 4. Check Metamagic definitions
      const metaMap = {
        'meta_empower': { title: 'Empower Spell', type: 'Metamagic Feat', color: 'purple', val1: '+50% Variable Effect (x1.5)', val2: '+2 Spell Slot', action: 'Casting a Spell', desc: 'All variable, numeric effects of an empowered spell are increased by one-half (x1.5). Saving throws and opposed rolls are not affected. An empowered spell uses up a spell slot two levels higher.' },
        'meta_maximize': { title: 'Maximize Spell', type: 'Metamagic Feat', color: 'amber', val1: 'Maximum Variable Dice', val2: '+3 Spell Slot', action: 'Casting a Spell', desc: 'All variable, numeric effects of a spell modified by this feat are maximized (e.g., 5d4+5 deals 20+5 = 25). A maximized spell uses up a spell slot three levels higher.' },
        'meta_enlarge': { title: 'Enlarge Spell', type: 'Metamagic Feat', color: 'sky', val1: 'Range x2 (Doubled)', val2: '+1 Spell Slot', action: 'Casting a Spell', desc: 'Doubles the range of a Close, Medium, or Long-range spell (+100%). An enlarged spell uses up a spell slot one level higher.' },
        'meta_extend': { title: 'Extend Spell', type: 'Metamagic Feat', color: 'emerald', val1: 'Duration x2 (Doubled)', val2: '+1 Spell Slot', action: 'Casting a Spell', desc: 'An extended spell lasts twice as long as normal. Spells with a concentration, instantaneous, or permanent duration are not affected. Uses up a spell slot one level higher.' },
        'meta_quicken': { title: 'Quicken Spell', type: 'Metamagic Feat', color: 'rose', val1: 'Swift Action Cast', val2: '+4 Spell Slot', action: 'Swift Action', desc: 'Casting a quickened spell is a swift action. You can perform another action, even casting another spell, in the same round. A quickened spell uses up a spell slot four levels higher.' },
        'meta_silent': { title: 'Silent Spell', type: 'Metamagic Feat', color: 'indigo', val1: 'No Verbal Component', val2: '+1 Spell Slot', action: 'Casting a Spell', desc: 'A silent spell can be cast with no verbal components. Uses up a spell slot one level higher.' },
        'meta_still': { title: 'Still Spell', type: 'Metamagic Feat', color: 'cyan', val1: 'No Somatic Component', val2: '+1 Spell Slot', action: 'Casting a Spell', desc: 'A stilled spell can be cast with no somatic components (ignores Arcane Spell Failure from armor). Uses up a spell slot one level higher.' },
        'meta_widen': { title: 'Widen Spell', type: 'Metamagic Feat', color: 'teal', val1: 'Area x2 (Doubled)', val2: '+3 Spell Slot', action: 'Casting a Spell', desc: 'Increases the numeric area of a burst, emanation, line, or spread spell by 100%. Uses up a spell slot three levels higher.' },
        'meta_heighten': { title: 'Heighten Spell', type: 'Metamagic Feat', color: 'purple', val1: 'Increases Effective Level & DC', val2: '+1 or Higher Slot', action: 'Casting a Spell', desc: 'A heightened spell has a higher spell level than normal (up to 9th level), increasing all level-dependent effects including Saving Throw DC.' }
      };

      if (metaMap[idClean]) {
        const m = metaMap[idClean];
        return {
          title: m.title,
          type: m.type,
          color: m.color,
          val1: m.val1,
          val2: m.val2,
          source: 'Metamagic RAW',
          action: m.action,
          desc: m.desc
        };
      }

      // Check if it starts with 'meta_' by looking in spell tactical modifiers
      if (typeof getSpellTacticalModifiers === 'function') {
        const spellMods = getSpellTacticalModifiers();
        const foundSm = spellMods.find(m => m && (m.id === identifier || m.key === identifier || (m.name && m.name.toLowerCase().trim() === idClean)));
        if (foundSm) {
          return {
            title: foundSm.name,
            type: foundSm.isRod ? 'Metamagic Rod' : (foundSm.isMetamagic ? 'Metamagic' : (foundSm.sourceType || 'Caster Modifier')),
            color: foundSm.color || 'purple',
            val1: foundSm.badge || (foundSm.slotDiff ? `+${foundSm.slotDiff} Slot` : 'Active'),
            val2: foundSm.desc || 'Spell modifier',
            source: foundSm.isRod ? 'Item / Rod' : 'Spell Tactic',
            action: foundSm.action || 'Casting a Spell',
            desc: foundSm.desc || `Applies the ${foundSm.name} tactical modifier to the active spell.`
          };
        }
      }

      // 5. Check Melee dynamic modifiers (character.tacticalRiders, pins, stances, maneuvers, masterDb)
      const allActive = (character.tacticalRiders || []);
      const activeMatch = allActive.find(m => m && m.name && m.name.toLowerCase().trim() === idClean);

      // Check masterDb for description / details
      let dbMatch = null;
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        dbMatch = masterDb.find(m => m && (
          (m.name && m.name.toLowerCase().trim() === idClean) ||
          (m.masterDbName && m.masterDbName.toLowerCase().trim() === idClean)
        ));
      }

      // Check maneuvers
      const mnvMatch = (character.maneuvers || []).find(m => m && m.name && m.name.toLowerCase().trim() === idClean);
      // Check stances
      const stnMatch = (character.stances || []).find(s => s && s.name && s.name.toLowerCase().trim() === idClean);
      // Check feats
      const featMatch = (character.feats || []).find(f => f && f.name && f.name.toLowerCase().trim() === idClean);
      // Check gear/inventory (and equipped bodySlots for V3 mode chips)
      const modeSrcClean = activeMatch?.modeEntryId && activeMatch?.source ? String(activeMatch.source).toLowerCase().trim() : '';
      const modeSourceItem = modeSrcClean
        ? [...Object.values(character.bodySlots || {}), ...(character.gearPool || []), ...(character.inventory || [])].find(i => {
            if (!i || typeof i !== 'object') return false;
            const iname = String(i.name || '').toLowerCase().trim();
            return iname === modeSrcClean || (activeMatch.modeEntryId && (i.id === activeMatch.modeEntryId || i.customEntryId === activeMatch.modeEntryId));
          })
        : null;
      const itemMatch = modeSourceItem || [...(character.inventory || []), ...(character.gearPool || [])].find(i => {
        const iname = typeof i === 'string' ? i : (i.name || '');
        return iname.toLowerCase().trim() === idClean;
      });

      const title = activeMatch?.name || dbMatch?.name || mnvMatch?.name || stnMatch?.name || featMatch?.name || identifier;
      const type = dbMatch?.type || dbMatch?.category || (stnMatch ? 'Stance' : (mnvMatch ? 'Maneuver' : (featMatch ? 'Feat' : (activeMatch?.source || 'Tactic'))));
      
      const activeRoll = getRiderRollBlock(activeMatch);
      const activeDmgBonus = getRiderStatBonus(activeMatch, 'damage');
      const activeAtkBonus = getRiderStatBonus(activeMatch, 'attack');
      let val1 = (activeRoll && activeRoll.dice)
        ? `${activeRoll.dice} Damage`
        : (activeDmgBonus ? `+${activeDmgBonus} Dmg` : (activeAtkBonus ? `+${activeAtkBonus} Atk` : (dbMatch?.dice ? `${dbMatch.dice} Damage` : 'Active Effect')));
      let val2 = dbMatch?.school || dbMatch?.discipline || (mnvMatch?.discipline || (stnMatch?.discipline || (featMatch ? 'Passive / Feat' : (itemMatch ? 'Item / Consumable' : 'Tactical'))));

      let action = dbMatch?.action || mnvMatch?.action || (stnMatch ? 'Swift Action (Stance)' : 'Free Action');
      const modeItemDesc = modeSourceItem ? String(modeSourceItem.text || modeSourceItem.description || modeSourceItem.desc || '').trim() : '';
      const modeCombinedDesc = modeItemDesc
        ? (activeMatch?.notes ? `${activeMatch.notes} — ${modeItemDesc}` : modeItemDesc)
        : '';
      let desc = modeCombinedDesc || dbMatch?.description || dbMatch?.desc || dbMatch?.benefit || mnvMatch?.desc || stnMatch?.desc || featMatch?.desc || activeMatch?.notes || activeMatch?.desc || 'This tactical modifier applies directly to your combat attack or damage profile.';

      return {
        title,
        type,
        color: category === 'melee' ? 'rose' : (category === 'spell' ? 'purple' : 'amber'),
        val1,
        val2,
        source: activeMatch?.source || type,
        action,
        desc
      };
    }


    // --- 4. LEVEL-GROUPED 3x2 SPELL CARDS REPERTOIRE (TIER 4) ---
    function renderCombatCategorySpells() {
      if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
        window.Sheet.play.scheduleRender();
      }
    }

    function selectCombatSpellDirect(spellName, sourceKey, instanceId = '') {
      window.currentSelectedCombatSpellName = spellName;
      if (sourceKey) window.currentSelectedCombatSpellSource = sourceKey;
      _selectedCombatSpellInstanceId = instanceId || '';
      hideSpellHoverTooltip();
      const select = document.getElementById('combat-active-spell-select');
      if (select) select.value = spellName;
      if (!_isCalmCombatOwned()) {
        renderCombatCategorySpells();
        recalculateCombatSpell();
      } else {
        if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
          window.Sheet.bus.emit(['spells'], { source: 'combat:selectSpell' });
        }
        if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
          window.Sheet.play.scheduleRender({ dirty: ['spells'] });
        }
      }
    }

    function populateCombatSpells() {
      const select = document.getElementById('combat-active-spell-select');
      if (!select) return;

      const currentVal = window.currentSelectedCombatSpellName || select.value;
      select.innerHTML = '';

      const activeCat = window.currentActiveCombatSpellCategory || 'offense_spell';
      const allSpells = getAllCharacterCombatSpells();
      const categorySpells = allSpells.filter(sp => getSpellEffectiveCategory(sp) === activeCat);

      if (categorySpells.length === 0) {
        const opt = document.createElement('option');
        opt.value = '';
        const catLabels = { offense_spell: 'Offensive Spells', spell_control: 'Control Spells', spell_support: 'Support Spells' };
        opt.textContent = `-- No Spells in Category (${catLabels[activeCat] || activeCat}) --`;
        select.appendChild(opt);
        return;
      }

      let hasMatch = false;
      const srcLabels = { spontaneous: 'Spont.', prepared: 'Prep.', divine: 'Divine' };
      categorySpells.forEach(sp => {
        const opt = document.createElement('option');
        opt.value = sp.name;
        const srcTag = srcLabels[sp._spellSource] || 'Spell';
        opt.textContent = `[${srcTag} Lvl ${sp.level}] ${sp.name} (${sp.school || 'Spell'})`;
        if (sp.name === currentVal) {
          opt.selected = true;
          hasMatch = true;
        }
        select.appendChild(opt);
      });

      if (!hasMatch && categorySpells.length > 0) {
        select.value = categorySpells[0].name;
        window.currentSelectedCombatSpellName = categorySpells[0].name;
        window.currentSelectedCombatSpellSource = categorySpells[0]._spellSource;
        _selectedCombatSpellInstanceId = categorySpells[0].instanceId || '';
      }
    }

    function onCombatSpellChange() {
      const select = document.getElementById('combat-active-spell-select');
      if (select && select.value) {
        window.currentSelectedCombatSpellName = select.value;
        _selectedCombatSpellInstanceId = '';
      }
      renderCombatCategorySpells();
      recalculateCombatSpell();
    }

    function getSelectedCombatSpell() {
      const activeCat = window.currentActiveCombatSpellCategory || 'offense_spell';
      const allSpells = getAllCharacterCombatSpells();
      const categorySpells = allSpells.filter(sp => getSpellEffectiveCategory(sp) === activeCat);

      const selName = window.currentSelectedCombatSpellName || (document.getElementById('combat-active-spell-select')?.value);
      const selSrc = window.currentSelectedCombatSpellSource;
      const selInst = _selectedCombatSpellInstanceId;
      if (selName) {
        if (selInst) {
          const exactInst = allSpells.find(s =>
            s &&
            s.instanceId === selInst &&
            s.name === selName &&
            (!selSrc || s._spellSource === selSrc || getSpellSlotSource(s) === selSrc)
          );
          if (exactInst) return exactInst;
        }
        if (selSrc) {
          const match = allSpells.find(s => s.name === selName && (s._spellSource === selSrc || getSpellSlotSource(s) === selSrc) && !(s.isCast || s.cast))
            || allSpells.find(s => s.name === selName && (s._spellSource === selSrc || getSpellSlotSource(s) === selSrc));
          if (match) return match;
        }
        const found = allSpells.find(s => s.name === selName && !(s.isCast || s.cast)) || allSpells.find(s => s.name === selName);
        if (found) return found;
      }
      return categorySpells[0] || allSpells[0] || null;
    }

    function toggleSpellReorderMode() {
      window.spellReorderModeActive = !window.spellReorderModeActive;
      const btnText = document.getElementById('spell-reorder-btn-text');
      const btn = document.getElementById('btn-spell-reorder-toggle');
      if (btnText) btnText.textContent = window.spellReorderModeActive ? 'Done ✓' : 'Reorder';
      if (btn) {
        if (window.spellReorderModeActive) {
          btn.className = 'ui-btn-xs h-6 text-[10px] text-emerald-300 bg-emerald-950/70 hover:bg-emerald-900 font-bold flex items-center gap-1 cursor-pointer px-2 rounded-md border border-emerald-600 transition';
        } else {
          btn.className = 'ui-btn-xs h-6 text-[10px] text-amber-400 hover:text-amber-200 font-bold flex items-center gap-1 cursor-pointer bg-slate-900 hover:bg-slate-800 px-2 rounded-md border border-slate-800 transition';
        }
      }
      renderCombatCategorySpells();
    }

    function moveCategorySpellOrder(category, spellName, delta, event) {
      if (event && event.stopPropagation) event.stopPropagation();
      if (!character) return;
      if (!character.tactical) character.tactical = {};
      if (!character.tactical.spellOrder) character.tactical.spellOrder = {};

      const allSpells = getAllCharacterCombatSpells();
      let categorySpells = allSpells.filter(sp => getSpellEffectiveCategory(sp) === category);

      let orderList = Array.isArray(character.tactical.spellOrder[category])
        ? character.tactical.spellOrder[category].slice()
        : categorySpells.map(s => s.name);

      categorySpells.forEach(s => {
        if (!orderList.includes(s.name)) orderList.push(s.name);
      });

      const idx = orderList.indexOf(spellName);
      if (idx === -1) return;
      const targetIdx = idx + delta;
      if (targetIdx < 0 || targetIdx >= orderList.length) return;

      const item = orderList.splice(idx, 1)[0];
      orderList.splice(targetIdx, 0, item);

      character.tactical.spellOrder[category] = orderList;
      saveStateToStorage(false);
      renderCombatCategorySpells();
    }

    // --- 2. SPELL TACTICAL MODIFIERS ENGINE (TIER 2 - 3x3 GRID, Sprint E5 Epic A) ---
    function getActiveCombatSpellDiscipline() {
      const sel = typeof getSelectedCombatSpell === 'function' ? getSelectedCombatSpell() : null;
      if (sel) {
        return sel._spellSource || (typeof getSpellSlotSource === 'function' ? getSpellSlotSource(sel) : 'spontaneous');
      }
      const sources = typeof getAvailableSpellSlotSources === 'function' ? getAvailableSpellSlotSources(true) : [];
      if (sources.some(s => s.key === 'spontaneous' && (s.slots || []).some(sl => Number(sl.daily) > 0))) return 'spontaneous';
      if (sources.some(s => s.key === 'prepared' && (s.slots || []).some(sl => Number(sl.daily) > 0))) return 'prepared';
      if (sources.some(s => s.key === 'divine' && (s.slots || []).some(sl => Number(sl.daily) > 0))) return 'divine';
      return 'spontaneous';
    }

    function getSpellTacticalModifiers() {
      if (!character) return [];
      const modifiers = [];
      const seen = new Set();

      // 1. Canonical V3 Cast-Time Metamagic (Slot Feats for Spontaneous, Metamagic Rods & Sudden Metamagic for all)
      const activeDisc = getActiveCombatSpellDiscipline();
      const selSpell = typeof getSelectedCombatSpell === 'function' ? getSelectedCombatSpell() : null;
      const selSpellLvl = selSpell ? (Number(selSpell.level) || 0) : null;
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.listCastTimeMetamagic === 'function') {
        const castTimeList = RuleEngine.listCastTimeMetamagic(character, {
          discipline: activeDisc,
          spellLevel: selSpellLvl,
          includeIneligible: true
        });
        castTimeList.forEach(entry => {
          if (!entry) return;
          // Prepared / Divine: hide slot-based metamagic feats (applied at preparation per RAW PHB p.88)
          if ((activeDisc === 'prepared' || activeDisc === 'divine') && entry.kind === 'feat') return;
          const low = String(entry.name || entry.id || '').toLowerCase().trim();
          seen.add(low);
          modifiers.push(entry);
        });
      }

      // 2. Any Feat, Special Ability, or Buff pinned with ANY spell pin (non-metamagic custom pins)
      const spellCatKeys = ['offense_spell', 'spell_control', 'spell_support'];
      const allPins = typeof getAllCombatPins === 'function' ? getAllCombatPins() : [];

      allPins.forEach(p => {
        if (!p || !p.name) return;
        const low = p.name.toLowerCase().trim();
        if (seen.has(low)) return;

        const target = typeof resolvePinTarget === 'function' ? resolvePinTarget(p) : (p.pinTarget || '');
        if (!spellCatKeys.includes(target)) return;
        if (p.sourceType === 'Spell' || p.type === 'Spell') return;

        seen.add(low);
        const catBadge = target === 'offense_spell' ? '⚔️ Offense' : (target === 'spell_control' ? '🕸️ Control' : '✨ Support');
        const badgeText = p.badge || catBadge;
        const descText = p.desc || p.benefit || p.notes || `${p.sourceType || 'Ability'} Modifier`;

        modifiers.push({
          id: `pin_${p.name.replace(/\s+/g, '_')}`,
          key: `pin_${low}`,
          name: p.name,
          sourceType: p.sourceType || 'Feat',
          slotDiff: Number(p.slotDiff) || 0,
          desc: descText,
          badge: badgeText,
          color: target === 'offense_spell' ? 'purple' : (target === 'spell_control' ? 'amber' : 'emerald'),
          tag: `${p.name} (Active)`,
          pinTarget: target,
          eligible: true,
          rawPin: p
        });
      });

      return modifiers;
    }

    function isSpellCockpitModifierActive(mod) {
      if (!character || !mod) return false;
      if (mod.isMetamagic) {
        const armed = Array.isArray(character?.tactical?.armedMetamagic) ? character.tactical.armedMetamagic : [];
        return armed.some(a => a && a.id === mod.id);
      }
      if (!character.tactical) character.tactical = {};
      if (!character.tactical.activeSpellModifiers) character.tactical.activeSpellModifiers = {};
      const activeDict = character.tactical.activeSpellModifiers;

      if (activeDict[mod.id] !== undefined) return Boolean(activeDict[mod.id]);
      if (mod.key && activeDict[mod.key] !== undefined) return Boolean(activeDict[mod.key]);
      if (activeDict[mod.name] !== undefined) return Boolean(activeDict[mod.name]);
      if (mod.rawPin && mod.rawPin.active !== undefined) return Boolean(mod.rawPin.active);
      return false;
    }

    function getActiveSpellTacticalModifiers() {
      const all = getSpellTacticalModifiers();
      return all.filter(m => isSpellCockpitModifierActive(m));
    }

    function toggleSpellCockpitModifier(modId, event) {
      if (event && event.stopPropagation) event.stopPropagation();
      if (!character) return;
      if (!character.tactical) character.tactical = {};

      const allMods = getSpellTacticalModifiers();
      const mod = allMods.find(m => m.id === modId || m.key === modId || m.name === modId);
      if (!mod) return;

      // Canonical V3 Cast-Time Metamagic path -> CharStore.dispatch('combat/toggleArmedMetamagic')
      if (mod.isMetamagic) {
        const isCurrentlyArmed = isSpellCockpitModifierActive(mod);
        if (!isCurrentlyArmed && mod.eligible === false) {
          showDiceTopToast({
            icon: '⚠️',
            title: mod.name,
            breakdown: mod.ineligibleReason || 'Cannot be applied right now.',
            total: 'Locked'
          });
          return;
        }
        const curSpell = typeof getSelectedCombatSpell === 'function' ? getSelectedCombatSpell() : null;
        const curLvl = curSpell ? (Number(curSpell.level) || 0) : 0;
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'combat/toggleArmedMetamagic',
            payload: {
              id: mod.id,
              baseLevel: curLvl,
              discipline: getActiveCombatSpellDiscipline()
            },
            meta: { label: `Toggle Metamagic (${mod.name})` }
          });
          const out = CharStore.getLastOutcome();
          if (out && out.status === 'max_one_rod_per_spell') {
            showDiceTopToast({
              icon: '🪄',
              title: 'Max 1 Metamagic Rod Per Spell',
              breakdown: 'Only one Metamagic Rod may be applied to a spell.',
              total: 'Limit'
            });
            return;
          }
          if (out && out.status === 'duplicate_metamagic_transform') {
            showDiceTopToast({
              icon: '✨',
              title: 'Duplicate Metamagic Effect',
              breakdown: `Another modifier with the '${out.transform}' effect is already armed.`,
              total: 'Conflict'
            });
            return;
          }
          if (out && out.status === 'charges_exhausted') {
            showDiceTopToast({
              icon: '⚠️',
              title: 'No Uses Remaining',
              breakdown: `${mod.name} has no daily uses remaining until Long Rest.`,
              total: '0 Left'
            });
            return;
          }
        }
        if (!_isCalmCombatOwned()) {
          renderSpellTacticalModifiers();
          renderCombatCategorySpells();
          recalculateCombatSpell();
        } else {
          if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
            window.Sheet.bus.emit(['spells'], { source: 'combat:metamagicMod' });
          }
          if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
            window.Sheet.play.scheduleRender({ dirty: ['spells'] });
          }
        }
        return;
      }

      if (!character.tactical.activeSpellModifiers) character.tactical.activeSpellModifiers = {};
      const currentActive = isSpellCockpitModifierActive(mod);
      const nextActive = !currentActive;

      character.tactical.activeSpellModifiers[mod.id] = nextActive;
      if (mod.key) character.tactical.activeSpellModifiers[mod.key] = nextActive;
      character.tactical.activeSpellModifiers[mod.name] = nextActive;

      if (mod.rawPin) {
        mod.rawPin.active = nextActive;
      }
      const allPins = typeof getAllCombatPins === 'function' ? getAllCombatPins() : [];
      const matchingPin = allPins.find(p => p && (p.name.toLowerCase().trim() === mod.name.toLowerCase().trim() || p.id === mod.id));
      if (matchingPin) {
        matchingPin.active = nextActive;
      }

      if (Array.isArray(character.tacticalRiders)) {
        const matchingActiveMod = character.tacticalRiders.find(m => m && m.name && m.name.toLowerCase().trim() === mod.name.toLowerCase().trim());
        if (matchingActiveMod) {
          matchingActiveMod.active = nextActive;
        }
      }

      saveStateToStorage(false);
      if (!_isCalmCombatOwned()) {
        renderSpellTacticalModifiers();
        recalculateCombatSpell();
      } else {
        if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
          window.Sheet.bus.emit(['spells'], { source: 'combat:spellMod' });
        }
        if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
          window.Sheet.play.scheduleRender({ dirty: ['spells'] });
        }
      }
    }

    function adjustArmedHeightenLevel(modId, delta, event) {
      if (event && event.stopPropagation) event.stopPropagation();
      if (!character || typeof CharStore === 'undefined' || typeof CharStore.dispatch !== 'function') return;
      const armed = Array.isArray(character?.tactical?.armedMetamagic) ? character.tactical.armedMetamagic : [];
      const hit = armed.find(a => a && (a.id === modId || a.transform === 'heighten'));
      if (!hit) return;
      const maxSpellLvl = Number(typeof RuleEngine !== 'undefined' && RuleEngine.getActiveRuleset?.(character, { allowNull: true })?.metamagicRules?.maxSpellLevel) || 9;
      const curSpell = typeof getSelectedCombatSpell === 'function' ? getSelectedCombatSpell() : null;
      const baseLvl = curSpell ? (Number(curSpell.level) || 0) : 0;
      const minLvl = Math.min(maxSpellLvl, Math.max(1, baseLvl + 1));
      const curTarget = Number(hit.heightenTo) || minLvl;
      const nextTarget = Math.min(maxSpellLvl, Math.max(minLvl, curTarget + Number(delta || 0)));
      if (nextTarget === curTarget) return;
      CharStore.dispatch({
        type: 'combat/setArmedHeighten',
        payload: { id: hit.id, heightenTo: nextTarget, baseLevel: baseLvl },
        meta: { label: `Heighten Level -> L${nextTarget}` }
      });
      renderSpellTacticalModifiers();
      renderCombatCategorySpells();
      recalculateCombatSpell();
    }

    function toggleSpellModifiersGridExpanded() {
      window.spellModifiersExpanded = !window.spellModifiersExpanded;
      renderSpellTacticalModifiers();
    }

    function triggerDivineChannelingFeat(featKey) {
      if (!character || typeof RuleEngine === 'undefined' || typeof RuleEngine.getTurnUndeadAndDomainPowers !== 'function') return;
      if (!character.spellcasting) character.spellcasting = {};
      if (!Array.isArray(character.buffs)) character.buffs = [];

      const buffId = `buf_feat_${featKey}`;
      const existingBuff = character.buffs.find(b => b && b.id === buffId);
      if (existingBuff && existingBuff.active) {
        existingBuff.active = false;
        saveStateToStorage(true);
        renderAll();
        showDiceTopToast({
          icon: '✨',
          title: `${existingBuff.name} Deactivated`,
          breakdown: 'Divine channeling effect ended.',
          total: 'Off'
        });
        return;
      }

      const info = RuleEngine.getTurnUndeadAndDomainPowers(character);
      const maxTurns = info.maxDailyTurns || 0;
      const usedTurns = Math.max(0, Number(character.spellcasting.turnUndeadUsed) || 0);
      if (!info.hasTurnUndead || usedTurns >= maxTurns) {
        showDiceTopToast({
          icon: '⚠️',
          title: 'No Turn/Rebuke Uses Remaining',
          breakdown: `Requires 1 Turn/Rebuke Undead attempt (${Math.max(0, maxTurns - usedTurns)}/${maxTurns} remaining).`,
          total: '0 Left'
        });
        return;
      }

      character.spellcasting.turnUndeadUsed = usedTurns + 1;
      const chaMod = Math.max(1, Math.floor(((Number(character?.abilities?.cha) || 10) - 10) / 2));
      const halfLvl = Math.max(1, Math.floor((Number(character?.level) || 1) / 2));

      let buffObj = null;
      if (featKey === 'divine_might') {
        buffObj = {
          id: buffId,
          schemaVersion: 3,
          name: 'Divine Might',
          active: true,
          source: 'Divine Feat',
          duration: '1 Round',
          durationText: '1 Round',
          initialDuration: '1 Round',
          rounds: 1,
          initialRounds: 1,
          effects: [{ type: 'stat', targets: ['damage.melee'], mode: 'flat', value: chaMod, btype: 'Sacred' }],
          summary: `+${chaMod} Sacred bonus to weapon damage rolls for 1 full round.`,
          description: `Spend 1 Turn/Rebuke attempt as a free action to add your Charisma bonus (+${chaMod}) to weapon damage for 1 full round.`
        };
        if (typeof consumeActionEconomy === 'function') consumeActionEconomy('free', 'Divine Might');
      } else if (featKey === 'divine_vengeance') {
        buffObj = {
          id: buffId,
          schemaVersion: 3,
          name: 'Divine Vengeance',
          active: true,
          source: 'Divine Feat',
          duration: '1 Round',
          durationText: '1 Round',
          initialDuration: '1 Round',
          rounds: 1,
          initialRounds: 1,
          effects: [{ type: 'roll', kind: 'Damage', dice: '2d6', dmgType: 'Sacred (vs. Undead)', crit: false }],
          summary: '+2d6 Sacred energy damage on melee attacks against undead for 1 round.',
          description: 'Spend 1 Turn Undead attempt to add 2d6 sacred energy damage to melee attacks against undead until the end of your next action.'
        };
        if (typeof consumeActionEconomy === 'function') consumeActionEconomy('free', 'Divine Vengeance');
      } else if (featKey === 'divine_shield') {
        buffObj = {
          id: buffId,
          schemaVersion: 3,
          name: 'Divine Shield',
          active: true,
          source: 'Divine Feat',
          duration: `${halfLvl} Rounds`,
          durationText: `${halfLvl} Rounds`,
          initialDuration: `${halfLvl} Rounds`,
          rounds: halfLvl,
          initialRounds: halfLvl,
          effects: [{ type: 'stat', targets: ['ac.shield'], mode: 'flat', value: chaMod, btype: 'Sacred' }],
          summary: `+${chaMod} Sacred bonus to Shield AC for ${halfLvl} rounds.`,
          description: `Spend 1 Turn/Rebuke attempt as a standard action to add your Charisma bonus (+${chaMod}) to your shield's AC bonus for ${halfLvl} rounds.`
        };
        if (typeof consumeActionEconomy === 'function') consumeActionEconomy('standard', 'Divine Shield');
      }

      if (buffObj) {
        const idx = character.buffs.findIndex(b => b && b.id === buffId);
        if (idx !== -1) character.buffs[idx] = buffObj;
        else character.buffs.push(buffObj);

        saveStateToStorage(true);
        renderAll();
        showDiceTopToast({
          icon: '☀️',
          title: `${buffObj.name} Activated (-1 Turn Use)`,
          breakdown: `${buffObj.summary} • Turn Uses Left: ${Math.max(0, maxTurns - usedTurns - 1)}/${maxTurns}`,
          total: 'Active'
        });
      }
    }

    function renderSpellTacticalModifiers() {}

    // --- 5. SELECTED SPELL COCKPIT & RECALCULATION ENGINE (TIER 5) ---
    function recalculateCombatSpell() {
      const spell = getSelectedCombatSpell();
      if (!spell) {
        const spellBtn = document.getElementById('main-spell-cast-btn');
        if (spellBtn) {
          const btnText = document.getElementById('main-spell-btn-text');
          if (btnText) btnText.textContent = 'No Spells';
          spellBtn.disabled = true;
        }
        const titleEl = document.getElementById('combat-selected-spell-title');
        if (titleEl) titleEl.textContent = 'No Spell Selected';
        return;
      }

      const baseLvl = Number(spell.level) || 0;
      const slotSource = spell._spellSource || (typeof getSpellSlotSource === 'function' ? getSpellSlotSource(spell) : 'spontaneous');
      const isSpontSlot = slotSource === 'spontaneous';
      const rawArmed = Array.isArray(character?.tactical?.armedMetamagic) ? character.tactical.armedMetamagic : [];
      const applicableArmed = rawArmed.filter(a => a && (isSpontSlot || a.kind === 'rod' || a.kind === 'sudden'));

      const mm = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function')
        ? RuleEngine.resolveMetamagic(spell, character, {
          armedMetamagic: applicableArmed.length > 0 ? applicableArmed : undefined,
          isSpontaneous: isSpontSlot,
          discipline: slotSource
        })
        : null;

      const finalLvl = mm ? mm.effectiveSlotLevel : baseLvl;
      const prepDcDelta = (Array.isArray(spell.metamagic) && spell.metamagic.length > 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function')
        ? (Number(RuleEngine.resolveMetamagic(spell, character)?.saveDcDelta) || 0)
        : 0;
      const dcBonus = mm ? Math.max(0, (Number(mm.saveDcDelta) || 0) - prepDcDelta) : 0;
      const dmgMode = mm ? mm.damageMode : 'normal';
      const isEmpower = dmgMode === 'empower' || dmgMode === 'maximize_and_empower';
      const isMaximize = dmgMode === 'maximize' || dmgMode === 'maximize_and_empower';
      const isQuicken = Boolean(mm && mm.transforms.includes('quicken'));
      const castActionText = mm ? mm.castAction : (spell.action || 'Standard Action');
      const isMetamagicActive = Boolean(mm && mm.transforms.length > 0);

      const metaNote = document.getElementById('metamagic-action-note');
      if (metaNote) {
        if (mm && !mm.isValid) {
          metaNote.textContent = `(${mm.invalidReasons[0] || 'Invalid Metamagic'})`;
          metaNote.className = 'text-[10px] text-rose-400 font-bold';
        } else if (isQuicken) {
          metaNote.textContent = '(Quicken: Swift Action)';
          metaNote.className = 'text-[10px] text-rose-400 font-bold';
        } else if (castActionText === 'Full-Round Action') {
          metaNote.textContent = '(Spontaneous: Full-Round)';
          metaNote.className = 'text-[10px] text-amber-400 font-bold';
        } else if (isMetamagicActive) {
          metaNote.textContent = `(${castActionText} • L${finalLvl})`;
          metaNote.className = 'text-[10px] text-purple-300 font-bold';
        } else {
          metaNote.textContent = `(${castActionText})`;
          metaNote.className = 'text-[10px] text-slate-400';
        }
      }

      // Caster Level & Spell Dynamic Scaling (D&D 3.5e RAW)
      const cl = getEffectiveSpellCasterLevel(spell);
      const scaling = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveSpellDynamicScaling === 'function')
        ? RuleEngine.resolveSpellDynamicScaling(spell, cl)
        : null;

      // Update Selected Spell Title & School/Level Badges
      const titleEl = document.getElementById('combat-selected-spell-title');
      if (titleEl) titleEl.textContent = spell.name;

      const sourceIcon = document.getElementById('combat-selected-spell-source-icon');
      if (sourceIcon) {
        const effSrc = spell._spellSource || (typeof getSpellSlotSource === 'function' ? getSpellSlotSource(spell) : 'spontaneous');
        if (effSrc === 'prepared') sourceIcon.className = 'text-sky-400 text-xs';
        else if (effSrc === 'divine') sourceIcon.className = 'text-amber-400 text-xs';
        else sourceIcon.className = 'text-purple-400 text-xs';
      }

      // Attack roll & DC calculation
      const bab = Number(character?.bab) || 0;
      const dexMod = RuleEngine ? RuleEngine.getAbilityMod(character?.abilities?.dex || 10) : 0;
      const strMod = RuleEngine ? RuleEngine.getAbilityMod(character?.abilities?.str || 10) : 0;

      // Same attack pipeline as weapons: buffs, conditions, Point Blank Shot, Weapon Focus (ray), RAW stacking.
      const touchAtkOf = (kind) => ((typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateTouchAttack === 'function')
        ? RuleEngine.evaluateTouchAttack(character, { attackKind: kind, name: spell.name }).total
        : (bab + (kind === 'ranged-touch' ? dexMod : strMod)));
      const rangedTouchAtk = touchAtkOf('ranged-touch');
      const meleeTouchAtk = touchAtkOf('melee-touch');
      const saveDc = getCombatSpellSaveDc(spell, dcBonus);

      const spellMeta = (typeof RuleEngine !== 'undefined' && RuleEngine.getSpellMeta) ? RuleEngine.getSpellMeta(spell) : { hasSave: true, save: spell.save || '' };
      const dcEl = document.getElementById('combat-spell-dc-display');
      if (dcEl) {
        const isRanged = (spell.attackType || '').toLowerCase().includes('ranged') || (spell.range || '').toLowerCase().includes('ft');
        const sgnAtk = (n) => (n >= 0 ? `+${n}` : `${n}`);
        const atkText = isRanged ? `Ranged Touch ${sgnAtk(rangedTouchAtk)}` : `Melee Touch ${sgnAtk(meleeTouchAtk)}`;
        dcEl.textContent = spellMeta.hasSave ? `DC ${saveDc} • ${atkText}` : atkText;
      }

      // SR & Target / Range display
      // Helper: Format Spell Range with exact calculated feet (D&D 3.5e RAW)
      function formatSpellRangeWithFeet(rangeStr, casterLvl) {
        if (!rangeStr) return 'Close';
        const rLower = rangeStr.toLowerCase();
        if (rLower.includes('personal')) return 'Personal';
        if (rLower.includes('touch')) return 'Touch';
        if (rLower.includes('close')) {
          const feet = 25 + Math.floor(casterLvl / 2) * 5;
          return `Close (${feet} ft)`;
        }
        if (rLower.includes('medium')) {
          const feet = 100 + casterLvl * 10;
          return `Medium (${feet} ft)`;
        }
        if (rLower.includes('long')) {
          const feet = 400 + casterLvl * 40;
          return `Long (${feet} ft)`;
        }
        return rangeStr;
      }

      // SR & Target / Range display
      const params = getSpellCriticalParams(spell);
      const srTargetEl = document.getElementById('combat-spell-sr-target-display');
      if (srTargetEl) {
        const srClean = (params.sr || '').toLowerCase().includes('yes') ? 'Yes' : 'No';
        const rangeClean = formatSpellRangeWithFeet(params.range, cl);
        srTargetEl.textContent = `SR: ${srClean} • ${rangeClean}`;
      }

      // Damage / effect preview (Dynamic Spell Scaling D&D 3.5e RAW)
      const activeCat = window.currentActiveCombatSpellCategory || 'offense_spell';
      const hasDamageDice = (scaling && scaling.diceCount > 0) || !!spell.dice || (spell.benefit && /\b\d+d\d+\b/i.test(spell.benefit));
      let baseDice = scaling?.diceFormula || spell.dice || (spell.benefit && spell.benefit.match(/\b\d+d\d+(?:\s*[+-]\s*\d+)?\b/i) ? spell.benefit.match(/\b\d+d\d+(?:\s*[+-]\s*\d+)?\b/i)[0] : '');

      let previewText = '';
      if (hasDamageDice && baseDice) {
        const typeLabel = scaling?.dmgType || spell.dmgType || 'Damage';
        const projPrefix = (scaling && scaling.projectiles > 1 && scaling.projectileName) ? `${scaling.projectiles}x ` : '';
        if (isEmpower && isMaximize) {
          previewText = `${projPrefix}${baseDice} Max + 50% (${typeLabel})`;
        } else if (isEmpower) {
          previewText = `${projPrefix}${baseDice} x1.5 (+50%) (${typeLabel})`;
        } else if (isMaximize) {
          previewText = `${projPrefix}${baseDice} (Max) (${typeLabel})`;
        } else if (scaling?.displayText) {
          previewText = scaling.displayText;
        } else {
          previewText = `${projPrefix}${baseDice} ${typeLabel}`;
        }
      } else if (spellMeta.hasSave && (activeCat === 'spell_control' || spell.save)) {
        previewText = `DC ${saveDc} ${spellMeta.save || spell.save || 'Save'}`;
      } else {
        previewText = `No Damage (${spell.duration || 'Support / Benefit'})`;
      }

      const dmgPreviewEl = document.getElementById('combat-spell-damage-preview');
      if (dmgPreviewEl) dmgPreviewEl.textContent = previewText;

      // Top CL & Slot Badges and Collapsed Bar Summary
      const clBadge = document.getElementById('combat-spell-cl-slot-badge');
      const allSources = typeof getAvailableSpellSlotSources === 'function' ? getAvailableSpellSlotSources() : [];
      let totalDailySlots = 0, totalUsedSlots = 0;
      allSources.forEach(src => {
        totalDailySlots += src.slots.reduce((acc, s) => acc + (Number(s.daily) || 0), 0);
        totalUsedSlots += src.slots.reduce((acc, s) => acc + (Number(s.used) || 0), 0);
      });
      const totalRemainingSlots = Math.max(0, totalDailySlots - totalUsedSlots);
      if (clBadge) clBadge.textContent = `CL: ${cl} • Slots: ${totalRemainingSlots}/${totalDailySlots}`;
      const spellSummary = document.getElementById('combat-spell-collapsed-summary');
      if (spellSummary) spellSummary.textContent = `CL: ${cl} • Slots Left: ${totalRemainingSlots}/${totalDailySlots}`;

      const concDcHint = document.getElementById('defensive-casting-dc-hint');
      if (concDcHint) {
        const _dcUiAdapter = (typeof SheetRulesetUI !== 'undefined' && typeof SheetRulesetUI.getActive === 'function')
          ? SheetRulesetUI.getActive(character)
          : null;
        const _discCastInfo = slotSource === 'prepared'
          ? (typeof getPreparedCasterInfo === 'function' ? getPreparedCasterInfo() : null)
          : (slotSource === 'divine' ? (typeof getDivineCasterInfo === 'function' ? getDivineCasterInfo() : null) : (typeof getCasterInfo === 'function' ? getCasterInfo() : null));
        const _dcRes = (_dcUiAdapter && typeof _dcUiAdapter.resolveDefensiveCasting === 'function')
          ? _dcUiAdapter.resolveDefensiveCasting(character, {
              spellLevel: finalLvl,
              cl,
              slotSource,
              spell,
              castingAbility: _discCastInfo?.statKey ? String(_discCastInfo.statKey).toLowerCase() : undefined,
              castingAbilityMod: Number.isFinite(Number(_discCastInfo?.statMod)) ? Number(_discCastInfo.statMod) : undefined
            })
          : null;
        const _dcActiveRs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
          ? RuleEngine.getActiveRuleset(character, { allowNull: true })
          : null;
        concDcHint.textContent = _dcRes ? _dcRes.hintText : (_dcActiveRs && _dcActiveRs.id === 'dnd35' ? `DC ${15 + finalLvl} • No AoO` : '');
      }

      // Smart Adaptive Action Button (live slot & metamagic validity check)
      const castBtn = document.getElementById('main-spell-cast-btn');
      const btnIcon = document.getElementById('main-spell-btn-icon');
      const btnText = document.getElementById('main-spell-btn-text');
      const btnSub = document.getElementById('main-spell-btn-sub');
      const slotArr = typeof getSpellSlotsArrayBySource === 'function' ? getSpellSlotsArrayBySource(slotSource) : (character?.spellcasting?.slots || []);
      const targetSlotRec = (slotArr || []).find(s => Number(s.level) === finalLvl);
      const hasSlotAvailable = finalLvl === 0
        ? (!targetSlotRec || Number(targetSlotRec.daily) <= 0 || Number(targetSlotRec.used) < Number(targetSlotRec.daily))
        : Boolean(targetSlotRec && Number(targetSlotRec.daily) > 0 && Number(targetSlotRec.used) < Number(targetSlotRec.daily));
      const isCastDisabled = Boolean((mm && !mm.isValid) || (isMetamagicActive && !hasSlotAvailable));

      if (castBtn && btnText) {
        castBtn.disabled = isCastDisabled;
        if (btnIcon) btnIcon.textContent = isCastDisabled ? '⛔' : '⚡';
        btnText.textContent = isCastDisabled ? 'LOCKED' : 'CAST';
        if (btnSub) {
          if (mm && !mm.isValid) {
            btnSub.innerHTML = `<span class="block">Invalid</span><span class="block">Metamagic</span>`;
            btnSub.className = 'text-[10px] font-mono text-rose-300 font-bold leading-tight mt-0.5 text-center';
          } else if (isCastDisabled) {
            btnSub.innerHTML = `<span class="block">No L${finalLvl}</span><span class="block">Slots</span>`;
            btnSub.className = 'text-[10px] font-mono text-rose-300 font-bold leading-tight mt-0.5 text-center';
          } else if (isQuicken) {
            btnSub.innerHTML = '<span class="block">Swift</span><span class="block">Action</span>';
            btnSub.className = 'text-[10px] font-mono text-rose-300 font-bold leading-tight mt-0.5 text-center';
          } else if (castActionText === 'Full-Round Action') {
            btnSub.innerHTML = '<span class="block">Full-Round</span><span class="block">Action</span>';
            btnSub.className = 'text-[10px] font-mono text-amber-300 font-bold leading-tight mt-0.5 text-center';
          } else {
            const actStr = (castActionText || '').toLowerCase().includes('swift') ? 'Swift' : 'Standard';
            btnSub.innerHTML = `<span class="block">${actStr}</span><span class="block">Action</span>`;
            btnSub.className = 'text-[10px] font-mono text-purple-200/90 font-bold leading-tight mt-0.5 text-center';
          }
        }
      }
    }

    function getSpellAttackType(spell) {
      if (!spell) return null;
      const eff = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveEffectiveSpellRecord === 'function')
        ? (RuleEngine.resolveEffectiveSpellRecord(spell, character) || spell)
        : spell;
      const delivAtk = String(eff.delivery?.attack || '').toLowerCase().trim();
      if (delivAtk === 'none') return null;
      if (delivAtk.includes('ranged')) return 'ranged_touch';
      if (delivAtk.includes('melee') || delivAtk.includes('touch')) return 'melee_touch';

      const rawType = String(eff.attackType || '').toLowerCase().trim();
      if (rawType.includes('ranged_touch') || rawType.includes('ranged touch')) return 'ranged_touch';
      if (rawType.includes('melee_touch') || rawType.includes('melee touch')) return 'melee_touch';
      if (rawType.includes('touch')) return 'melee_touch';
      if (rawType.includes('ranged')) return 'ranged_touch';

      const textToScan = `${eff.name || ''} ${eff.benefit || ''} ${eff.desc || ''} ${eff.description || ''}`.toLowerCase();
      if (textToScan.includes('ranged touch attack') || textToScan.includes('ranged touch')) {
        return 'ranged_touch';
      }
      if (textToScan.includes('melee touch attack') || textToScan.includes('melee touch')) {
        return 'melee_touch';
      }
      return null;
    }

    function getSpellHasSpellResistance(spell) {
      if (!spell) return false;
      const eff = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveEffectiveSpellRecord === 'function')
        ? (RuleEngine.resolveEffectiveSpellRecord(spell, character) || spell)
        : spell;
      const delivSr = String(eff.delivery?.spellResistance || '').toLowerCase().trim();
      if (delivSr === 'no' || delivSr === 'false' || delivSr.includes('harmless')) return false;
      const saveStr = String(eff.delivery?.save?.effect || eff.delivery?.save?.type || eff.save || eff.savingThrow || '').toLowerCase();
      const rawSr = String(eff.delivery?.spellResistance || eff.spellResistance || eff.sr || '').toLowerCase();
      if (saveStr.includes('harmless') || rawSr.includes('harmless')) return false;
      if (typeof RuleEngine !== 'undefined' && RuleEngine.resolveSpellBuffSpec) {
        const bSpec = RuleEngine.resolveSpellBuffSpec(eff, character, 1);
        if (bSpec && bSpec.isBuffSpell) return false;
      }
      if (delivSr.includes('yes') || delivSr === 'true') return true;
      const params = typeof getSpellCriticalParams === 'function' ? getSpellCriticalParams(eff) : {};
      const srVal = (params.sr || eff.sr || '').toString().toLowerCase();
      if (srVal.includes('yes') || srVal === 'true') {
        return true;
      }
      return false;
    }

    function renderSpellCastResults(spell, castData) {
      const sourceLabels = { spontaneous: 'Spont.', prepared: 'Prep.', divine: 'Divine' };
      const hasSave = Boolean(castData.saveType && !String(castData.saveType).toLowerCase().includes('none'));

      if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
        const metaRows = [
          { label: 'Slot', value: `Level ${castData.finalLvl} ${sourceLabels[castData.slotSource] || 'Spell'}`.trim() },
          castData.isSizeModifier && castData.targetWeaponName ? { label: 'Weapon', value: `${castData.targetWeaponName}: ${castData.oldDice} -> ${castData.newDice}` } : null,
          castData.hasDamageDice ? { label: 'Effect', value: castData.calcNotice } : null,
          hasSave ? { label: 'Save DC', value: `DC ${castData.saveDc} (${castData.saveType})` } : null,
          castData.isDefensive ? { label: 'Defensive', value: `Conc ${castData.totalConc} vs DC ${castData.targetConcDc} (${castData.concPassed ? 'Passed' : 'Failed'})` } : null,
          { label: 'Range', value: castData.rangeText },
          { label: 'Target', value: castData.targetText },
          { label: 'Duration', value: castData.durationText },
          castData.componentsText ? { label: 'Components', value: castData.componentsText } : null,
          castData.hasAtk ? { label: 'Attack', value: `${castData.totalAtk >= 0 ? '+' : ''}${castData.totalAtk} (d20:${castData.d20Atk})` } : null,
          castData.hasSr ? { label: 'SR Check', value: `SR ${castData.totalSr} (d20:${castData.d20Sr}+${castData.totalSrBonus})` } : null
        ].filter(Boolean);
        const totalBadge = (castData.isSizeModifier && castData.targetWeaponName)
          ? `${castData.newDice}`
          : (castData.hasDamageDice ? `${castData.finalDmg} ${castData.dmgType}` : `L${castData.finalLvl} Cast`);
        window.Sheet.results.publish({
          kind: 'spell',
          title: `${spell.name}`,
          summary: `${totalBadge} • ${castData.durationText}`,
          total: totalBadge,
          isCrit: Boolean(castData.isAtkCrit),
          formula: castData.hasDamageDice ? (castData.calcNotice || '') : `Level ${castData.finalLvl}`,
          breakdown: metaRows.map(r => `${r.label}: ${r.value}`).join(' • '),
          metaRows
        });
      }
    }

    function confirmSpellCastOnWeapon(weaponName, weaponId = null) {
      initiateCombatSpellCast(weaponName, weaponId || null);
    }

    function showSpellWeaponTargetModal(spell, cl, eligibleWeapons) {
      if (window.CalmModals && typeof window.CalmModals.openSpellWeaponTargetModal === 'function') {
        window.CalmModals.openSpellWeaponTargetModal(spell, cl, eligibleWeapons);
      }
    }

    function initiateCombatSpellCast(targetWeaponName = null, targetWeaponId = null, castOpts = {}) {
      const rawSpell = getSelectedCombatSpell();
      if (!rawSpell) return;
      const baseResolved = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveEffectiveSpellRecord === 'function')
        ? (RuleEngine.resolveEffectiveSpellRecord(rawSpell, character) || rawSpell)
        : rawSpell;
      const spell = (castOpts && castOpts.dialValues && typeof castOpts.dialValues === 'object')
        ? { ...baseResolved, dialValues: castOpts.dialValues }
        : baseResolved;

      const cl = getEffectiveSpellCasterLevel(spell);
      if (!spell.sizeModifier && typeof RuleEngine !== 'undefined' && RuleEngine.resolveSpellBuffSpec) {
        const bSpec = RuleEngine.resolveSpellBuffSpec(spell, character, cl);
        if (bSpec && bSpec.sizeModifier) {
          spell.sizeModifier = bSpec.sizeModifier;
        }
      }

      // Check for sizeModifier targetType: weapon (e.g. Greater Mighty Wallop, Mighty Wallop)
      if (spell.sizeModifier?.targetType === 'weapon' && !targetWeaponName) {
        const eligibleWeapons = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getBuffableWeapons === 'function')
          ? RuleEngine.getBuffableWeapons(character, spell.sizeModifier.targetFilter || null)
          : (character.weapons || []).filter(w => Boolean(w && w.name));

        if (eligibleWeapons.length === 0) {
          showDiceTopToast({
            icon: '⚠️',
            title: 'No Eligible Weapon Found!',
            breakdown: `${spell.name} can only be cast on bludgeoning melee weapons. No eligible weapon found!`,
            total: 'Invalid Target'
          });
          return;
        }

        showSpellWeaponTargetModal(spell, cl, eligibleWeapons);
        return;
      }

      const baseLvl = Number(spell.level) || 0;
      const slotSource = spell._spellSource || (typeof getSpellSlotSource === 'function' ? getSpellSlotSource(spell) : 'spontaneous');
      const isSpontSlot = slotSource === 'spontaneous';
      const rawArmed = Array.isArray(character?.tactical?.armedMetamagic) ? character.tactical.armedMetamagic : [];
      const applicableArmed = rawArmed.filter(a => a && (isSpontSlot || a.kind === 'rod' || a.kind === 'sudden'));

      const mm = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function')
        ? RuleEngine.resolveMetamagic(spell, character, {
          armedMetamagic: applicableArmed.length > 0 ? applicableArmed : undefined,
          isSpontaneous: isSpontSlot,
          discipline: slotSource
        })
        : null;

      if (mm && !mm.isValid) {
        showDiceTopToast({
          icon: '⚠️',
          title: 'Cannot Apply Metamagic',
          breakdown: mm.invalidReasons.join(' • ') || 'Invalid metamagic combination.',
          total: 'Blocked'
        });
        return;
      }

      const finalLvl = mm ? mm.effectiveSlotLevel : baseLvl;
      const prepDcDelta = (Array.isArray(spell.metamagic) && spell.metamagic.length > 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function')
        ? (Number(RuleEngine.resolveMetamagic(spell, character)?.saveDcDelta) || 0)
        : 0;
      const dcBonus = mm ? Math.max(0, (Number(mm.saveDcDelta) || 0) - prepDcDelta) : 0;
      const dmgMode = mm ? mm.damageMode : 'normal';
      const isEmpower = dmgMode === 'empower' || dmgMode === 'maximize_and_empower';
      const isMaximize = dmgMode === 'maximize' || dmgMode === 'maximize_and_empower';
      const isEnlarge = Boolean(mm && mm.transforms.includes('enlarge'));
      const isExtend = Boolean(mm && mm.transforms.includes('extend'));
      const isQuicken = Boolean(mm && mm.transforms.includes('quicken'));
      const castActionText = mm ? mm.castAction : (spell.castingTime || spell.action || 'Standard Action');
      const isMetamagicActive = Boolean(mm && mm.transforms.length > 0);

      // Resolve spell index in its canonical CharStore array for atomic spells/castSpell
      let spellStoreIdx = -1;
      if (slotSource === 'prepared') {
        spellStoreIdx = (character?.spellcasting?.preparedSpells || []).findIndex(s => s && (spell.instanceId ? s.instanceId === spell.instanceId : (s.name === spell.name && Number(s.level) === baseLvl && !s.isCast && !s.cast)));
      } else if (slotSource === 'divine') {
        spellStoreIdx = (character?.spellcasting?.divineSpells || []).findIndex(s => s && (spell.instanceId ? s.instanceId === spell.instanceId : (s.name === spell.name && Number(s.level) === baseLvl && !s.isCast && !s.cast)));
      } else {
        spellStoreIdx = (character?.spellcasting?.knownSpells || []).findIndex(s => s && s.name === spell.name && Number(s.level) === baseLvl);
      }

      // General V3 Cast-Time Slot Sacrifice Prompt (dialCost: 'spellSlot') before Defensive/Slot deduction
      if (!castOpts.dialDecisionMade && typeof window !== 'undefined' && typeof window.handleBuffSpellCast === 'function' && typeof window.handleBuffSpellCast.openSlotDialPrompt === 'function') {
        const isAtWillCast = Boolean(
          spell.category === 'Warlock Invocation' ||
          /invocation|eldritch/i.test(String(spell.school || '')) ||
          /at-will|at will/i.test(String(spell.duration || ''))
        );
        if (window.handleBuffSpellCast.openSlotDialPrompt(spell, {
          cl,
          primaryDiscipline: slotSource,
          primaryLevel: finalLvl,
          primaryStoreIdx: spellStoreIdx,
          primaryInstanceId: spell.instanceId || '',
          isPrimaryDomain: Boolean(spell.isDomainSpell),
          isPrimaryAtWill: isAtWillCast,
          onProceed: (res) => initiateCombatSpellCast(targetWeaponName, targetWeaponId, { ...res, dialDecisionMade: true })
        })) {
          return;
        }
      }

      // Defensive Casting Check (delegated to active SheetRulesetUI adapter; inert when ruleset is inactive/unloaded)
      const _castActiveRs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
        ? RuleEngine.getActiveRuleset(character, { allowNull: true })
        : null;
      if (!_castActiveRs) return;
      const isDefensive = Boolean(character?.tactical?.defensiveCastingActive || document.getElementById('mod-defensive-casting')?.checked);
      const _castUiAdapter = (typeof SheetRulesetUI !== 'undefined' && typeof SheetRulesetUI.getActive === 'function')
        ? SheetRulesetUI.getActive(character)
        : null;
      const _castDiscInfo = slotSource === 'prepared'
        ? (typeof getPreparedCasterInfo === 'function' ? getPreparedCasterInfo() : null)
        : (slotSource === 'divine' ? (typeof getDivineCasterInfo === 'function' ? getDivineCasterInfo() : null) : (typeof getCasterInfo === 'function' ? getCasterInfo() : null));
      const _castDefCtx = {
        spellLevel: finalLvl,
        cl,
        slotSource,
        spell,
        castingAbility: _castDiscInfo?.statKey ? String(_castDiscInfo.statKey).toLowerCase() : undefined,
        castingAbilityMod: Number.isFinite(Number(_castDiscInfo?.statMod)) ? Number(_castDiscInfo.statMod) : undefined
      };
      const _castDefInfo = (_castUiAdapter && typeof _castUiAdapter.resolveDefensiveCasting === 'function')
        ? _castUiAdapter.resolveDefensiveCasting(character, _castDefCtx)
        : null;
      let d20Conc = 0, totalConc = 0, targetConcDc = _castDefInfo ? _castDefInfo.dc : (15 + finalLvl), concPassed = true;
      if (isDefensive) {
        let concBonus = 0;
        let concSrcLabel = 'Concentration Skill';
        if (_castDefInfo) {
          concBonus = Number(_castDefInfo.bonus) || 0;
          concSrcLabel = _castDefInfo.sourceLabel || concSrcLabel;
        } else if (_castActiveRs.id === 'dnd35') {
          const concSkill = (character.skills || []).find(s => s && s.name && s.name.toLowerCase() === 'concentration');
          const concRanks = Number(concSkill?.ranks) || 0;
          const concMisc = Number(concSkill?.misc) || 0;
          const conMod = RuleEngine ? RuleEngine.getAbilityMod(character.abilities?.con || 10) : 0;
          concBonus = concRanks + conMod + concMisc;
        }
        d20Conc = Math.floor(Math.random() * 20) + 1;
        totalConc = d20Conc + concBonus;
        concPassed = totalConc >= targetConcDc;

        if (typeof addDiceHistoryEntry === 'function') {
          addDiceHistoryEntry({
            icon: '🛡️',
            title: `Defensive Casting (${concSrcLabel})`,
            formula: `1d20 + ${concBonus} vs DC ${targetConcDc}`,
            breakdown: `d20: ${d20Conc} + ${concBonus} = ${totalConc} vs DC ${targetConcDc}`,
            total: concPassed ? 'Passed (No AoO)' : 'Failed (Spell Lost)',
            isCrit: d20Conc === 20
          });
        }

        if (!concPassed) {
          // Atomically consume slot + Rod/Sudden + clear armedMetamagic on fizzle (RAW 3.5e, 1-step Undo)
          let fizzleOk = true;
          if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
            CharStore.dispatch({
              type: 'spells/castSpell',
              payload: {
                discipline: slotSource,
                index: spellStoreIdx,
                instanceId: spell.instanceId,
                spellId: spell.id,
                spellName: spell.name,
                spellLevel: finalLvl,
                isDomain: Boolean(spell.isDomainSpell),
                useArmedMetamagic: true
              },
              meta: { label: `Fizzled Spell (${spell.name})` }
            });
            const fizzleOut = CharStore.getLastOutcome();
            fizzleOk = Boolean(fizzleOut && (fizzleOut.status === 'spell_cast' || fizzleOut.status === 'cast_at_will'));
          }
          if (fizzleOk) {
            showDiceTopToast({
              icon: '⚠️',
              title: 'Concentration Failed!',
              breakdown: `d20:${d20Conc} + ${concBonus} = ${totalConc} (Required: DC ${targetConcDc}). The spell fizzles!`,
              total: 'Fizzled'
            });
          } else {
            showDiceTopToast({
              icon: '⚠️',
              title: 'Cannot Cast Spell',
              breakdown: `No Level ${finalLvl} spell slot available to cast ${spell.name}.`,
              total: 'Blocked'
            });
          }
          const _isCalmClaimedFizzle = Boolean(typeof window !== 'undefined' && window.Sheet && window.Sheet.regions && typeof window.Sheet.regions.owns === 'function' && window.Sheet.regions.owns('combat'));
          if (!_isCalmClaimedFizzle) {
            if (typeof renderSpellSlots === 'function') renderSpellSlots();
            if (slotSource === 'prepared' && typeof renderPreparedSpells === 'function') renderPreparedSpells();
            if (slotSource === 'divine' && typeof renderDivineSpells === 'function') renderDivineSpells();
            renderSpellSlotsStrip();
            renderCombatCategorySpells();
            renderSpellTacticalModifiers();
            recalculateCombatSpell();
          }
          return;
        }
      }

      // Pre-build sizeModifier buff payload so slot deduction + buff application execute in 1 atomic Undo step
      let isSizeModifier = false;
      let targetWeaponObj = null;
      let oldDice = '';
      let newDice = '';
      let calculatedSteps = 0;
      let sizeBuffObj = null;
      if (spell.sizeModifier?.targetType === 'weapon' && targetWeaponName) {
        isSizeModifier = true;
        const allBuffable = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getBuffableWeapons === 'function')
          ? RuleEngine.getBuffableWeapons(character)
          : (character.weapons || []);
        targetWeaponObj = (targetWeaponId && allBuffable.find(w => w && w.id === targetWeaponId)) ||
          allBuffable.find(w => w && w.name === targetWeaponName);
        oldDice = targetWeaponObj?.weapon?.damageDice || targetWeaponObj?.dice || '1d8';
        if (spell.sizeModifier.scaling?.type === 'per_caster_level') {
          const clDiv = spell.sizeModifier.scaling.clDivisor || 4;
          const maxSteps = spell.sizeModifier.scaling.maxSteps || 5;
          calculatedSteps = Math.min(maxSteps, Math.floor(cl / clDiv));
        } else if (spell.sizeModifier.scaling?.type === 'flat') {
          calculatedSteps = spell.sizeModifier.scaling.steps || 1;
        }
        newDice = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.stepDamageDice === 'function')
          ? RuleEngine.stepDamageDice(oldDice, calculatedSteps)
          : oldDice;
        const resolvedWepId = targetWeaponId || (targetWeaponObj && targetWeaponObj.id) || null;
        sizeBuffObj = {
          schemaVersion: 3,
          name: spell.name,
          active: true,
          source: 'Spell',
          targetWeapon: targetWeaponName,
          ...(resolvedWepId ? { targetWeaponId: resolvedWepId } : {}),
          sizeSteps: calculatedSteps,
          baseDice: oldDice,
          effectiveDice: newDice,
          cl: cl,
          duration: `${cl} hours`,
          description: `${targetWeaponName} damage dice increased by ${calculatedSteps} size step(s) (${oldDice} ➔ ${newDice}).`
        };
      } else if (spell.sizeModifier?.targetType === 'creature') {
        isSizeModifier = true;
        calculatedSteps = spell.sizeModifier.scaling?.steps || 1;
        sizeBuffObj = {
          schemaVersion: 3,
          name: spell.name,
          active: true,
          source: 'Spell',
          targetType: 'creature',
          sizeSteps: calculatedSteps,
          effects: JSON.parse(JSON.stringify(
            (Array.isArray(spell.effects) && spell.effects.length > 0)
              ? spell.effects
              : ((typeof SrdCompendium !== 'undefined' && SrdCompendium.getById && spell.id ? SrdCompendium.getById(spell.id)?.effects : null) || [])
          )),
          cl: cl,
          duration: `${cl} min`,
          description: `Creature and its weapons increase by ${calculatedSteps} size category.`
        };
      }

      // Atomically consume slot + Metamagic Rod charge + Sudden Metamagic use + sizeModifier buff + actionEconomy + clear armedMetamagic (1-step Undo)
      const sourceLabels = { spontaneous: 'Spont.', prepared: 'Prep.', divine: 'Divine' };
      const maxLvlCfg = Number(typeof RuleEngine !== 'undefined' && RuleEngine.getActiveRuleset?.(character, { allowNull: true })?.metamagicRules?.maxSpellLevel) || 9;
      const undoBase = (typeof CharStore !== 'undefined' && typeof CharStore.getHistoryCounts === 'function') ? CharStore.getHistoryCounts().undo : null;
      const castActType = (isQuicken || castActionText === 'Swift Action')
        ? 'swift'
        : (castActionText === 'Full-Round Action' ? 'full' : (castActionText || 'standard'));
      const castActLabel = isQuicken
        ? `${spell.name} (Quickened)`
        : (castActionText === 'Full-Round Action' ? `${spell.name} (Metamagic)` : spell.name);
      let castActionOutcome = null;
      let usedStoreSpellCast = false;
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        usedStoreSpellCast = true;
        CharStore.dispatch({
          type: 'spells/castSpell',
          payload: {
            discipline: slotSource,
            index: spellStoreIdx,
            instanceId: spell.instanceId,
            spellId: spell.id,
            spellName: spell.name,
            spellLevel: finalLvl,
            isDomain: Boolean(spell.isDomainSpell),
            useArmedMetamagic: true,
            actionType: castActType,
            actionLabel: castActLabel,
            ...(castOpts.sacrificedSlot ? { sacrificedSlot: castOpts.sacrificedSlot } : {}),
            ...(castOpts.dialValues ? { dialValues: castOpts.dialValues } : {}),
            ...(sizeBuffObj ? { buffEntry: sizeBuffObj } : {})
          },
          meta: { label: `Cast Spell (${spell.name})` }
        });
        const castOut = CharStore.getLastOutcome();
        if (!castOut || (castOut.status !== 'spell_cast' && castOut.status !== 'cast_at_will')) {
          const reasonMap = {
            no_slots_remaining: `No Level ${finalLvl} ${sourceLabels[slotSource] || ''} spell slots remaining.`,
            no_sacrificed_slot_remaining: 'No remaining spell slot available to sacrifice.',
            already_cast: `${spell.name} has already been cast.`,
            rod_spell_level_exceeded: (castOut?.reasons || []).join(' • ') || 'Spell exceeds Metamagic Rod max level.',
            max_one_rod_per_spell: 'Only 1 Metamagic Rod may be used per spell.',
            duplicate_metamagic_transform: (castOut?.reasons || []).join(' • ') || 'Duplicate metamagic effect.',
            charges_exhausted: (castOut?.reasons || []).join(' • ') || 'No daily uses remaining.',
            slot_level_exceeded: `Effective slot level ${finalLvl} exceeds maximum (${maxLvlCfg}).`
          };
          showDiceTopToast({
            icon: '⚠️',
            title: 'Cannot Cast Spell',
            breakdown: reasonMap[castOut?.status] || (castOut?.reasons || []).join(' • ') || 'Spell cast blocked.',
            total: 'Blocked'
          });
          return;
        }
        castActionOutcome = castOut.actionOutcome || null;
        if (typeof CharStore.getDoc === 'function') {
          const latest = CharStore.getDoc();
          if (latest) character = latest;
        }
      }

      const _isCalmPlayClaimed = Boolean(typeof window !== 'undefined' && window.Sheet && window.Sheet.regions && typeof window.Sheet.regions.owns === 'function' && window.Sheet.regions.owns('combat'));
      if (!_isCalmPlayClaimed) {
        if (typeof renderSpellSlots === 'function') renderSpellSlots();
        if (slotSource === 'prepared' && typeof renderPreparedSpells === 'function') renderPreparedSpells();
        if (slotSource === 'divine' && typeof renderDivineSpells === 'function') renderDivineSpells();
        renderSpellSlotsStrip();
        renderCombatCategorySpells();
        renderSpellTacticalModifiers();
      }

      // Action economy was consumed atomically inside `spells/castSpell`; show overuse toast if already spent, or legacy fallback if no CharStore
      if (usedStoreSpellCast) {
        if (typeof updateActionEconomyUI === 'function' && !_isCalmPlayClaimed) updateActionEconomyUI();
        if (castActionOutcome && castActionOutcome.alreadySpent && typeof showDiceTopToast === 'function') {
          const roundNum = castActionOutcome.round || Number(character.encounterRound || character.tactical?.round) || 1;
          showDiceTopToast({
            icon: '⚠️',
            title: 'Extra Action Used',
            breakdown: `${castActionOutcome.spentLabel || 'Action'} was already spent in Round ${roundNum} • ${castActLabel}.`,
            total: 'Extra Action'
          }, { stack: true, toastId: 'action-economy-overuse-toast' });
        }
      } else if (typeof consumeActionEconomy === 'function') {
        consumeActionEconomy(castActType, castActLabel);
      }

      // 0A. Universal V3 Buff Spell Cast Flow (No fake d20 roll; opens Self/Ally/Energy/Weapon prompt or auto-applies Self buff)
      if (!targetWeaponName && typeof window.handleBuffSpellCast === 'function' && window.handleBuffSpellCast(spell, cl, `Level ${finalLvl} ${sourceLabels[slotSource] || 'Spell'} Slot`, '🔮', { undoToCount: undoBase, dialValues: castOpts.dialValues })) {
        if (typeof renderAll === 'function') {
          renderAll({ skipRecompute: true });
        } else if (!_isCalmPlayClaimed) {
          if (typeof recalculateOffense === 'function') recalculateOffense();
          recalculateCombatSpell();
          renderSpellSlotsStrip();
          renderCombatCategorySpells();
        }
        return;
      }

      // 0B. Healing & Temp HP Dice Spells (Cure Wounds, Heal, Aid, False Life, Vigor, Virtue)
      if (!targetWeaponName && typeof classifySpellOrManeuverEffect === 'function' && typeof resolveSpellEffectiveFormula === 'function' && typeof rollSpellOrManeuverFormula === 'function') {
        const effType = classifySpellOrManeuverEffect(spell);
        const effFormula = resolveSpellEffectiveFormula(spell, cl);
        if ((effType === 'heal' || effType === 'temp_hp') && effFormula) {
          rollSpellOrManeuverFormula(effFormula, `${spell.name} (Level ${finalLvl} • -1 Slot)`, spell);
          if (typeof renderAll === 'function') {
            renderAll({ skipRecompute: true });
          } else if (!_isCalmPlayClaimed) {
            if (typeof recalculateOffense === 'function') recalculateOffense();
            recalculateCombatSpell();
            renderSpellSlotsStrip();
            renderCombatCategorySpells();
          }
          return;
        }
      }

      // Dynamic Spell Scaling (D&D 3.5e RAW)
      const params = typeof getSpellCriticalParams === 'function' ? getSpellCriticalParams(spell) : {};
      const scaling = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveSpellDynamicScaling === 'function')
        ? RuleEngine.resolveSpellDynamicScaling(spell, cl)
        : null;

      // 1. Attack Roll Check (if touch/ranged touch)
      const atkType = getSpellAttackType(spell);
      const hasAtk = Boolean(atkType);
      let d20Atk = 0, atkBonus = 0, totalAtk = 0, isAtkCrit = false;
      if (hasAtk) {
        const touchEval = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateTouchAttack === 'function')
          ? RuleEngine.evaluateTouchAttack(character, { attackKind: atkType === 'ranged_touch' ? 'ranged-touch' : 'melee-touch', name: spell.name })
          : null;
        if (touchEval && Number.isFinite(Number(touchEval.total))) {
          atkBonus = Number(touchEval.total);
        } else {
          const bab = Number(character?.effectiveBab ?? character?.bab) || 0;
          const dexMod = RuleEngine ? RuleEngine.getAbilityMod(character?.abilities?.dex || 10) : 0;
          const strMod = RuleEngine ? RuleEngine.getAbilityMod(character?.abilities?.str || 10) : 0;
          atkBonus = (atkType === 'ranged_touch') ? (bab + dexMod) : (bab + strMod);
        }
        d20Atk = Math.floor(Math.random() * 20) + 1;
        totalAtk = d20Atk + atkBonus;
        isAtkCrit = (d20Atk === 20);
      }

      // 2. Spell Resistance Check (if subject to SR)
      const hasSr = getSpellHasSpellResistance(spell);
      let d20Sr = 0, totalSrBonus = 0, totalSr = 0;
      if (hasSr) {
        const srBonusFromFeats = getDerivedSpellPenetrationBonus();
        totalSrBonus = cl + srBonusFromFeats;
        d20Sr = Math.floor(Math.random() * 20) + 1;
        totalSr = d20Sr + totalSrBonus;
      }

      // 3. Save DC Check
      const saveDc = getCombatSpellSaveDc(spell, dcBonus);

      // 4. Damage Dice / Effect
      const resolveVariableDiceRollConfig = (sp) => {
        const compEntry = (typeof SrdCompendium !== 'undefined' && SrdCompendium.getById && sp.id)
          ? SrdCompendium.getById(sp.id)
          : ((typeof RuleEngine !== 'undefined' && RuleEngine.getMasterDbEntry) ? RuleEngine.getMasterDbEntry(sp, 'Spell') : null);
        const effs = (Array.isArray(sp.effects) && sp.effects.length > 0)
          ? sp.effects
          : (Array.isArray(compEntry?.effects) ? compEntry.effects : []);
        const perVarEf = effs.find(e => e && e.type === 'roll' && e.scaling === 'perVar' && e.die && String(e.die).toLowerCase() !== 'flat');
        if (!perVarEf) return null;
        const dieSides = parseInt(String(perVarEf.die).replace(/^d/i, ''), 10) || 6;
        const min = Math.max(1, Number(perVarEf.count) || 1);
        const max = Math.max(min, Number(perVarEf.max) || 25);
        const initial = Math.min(max, Math.max(min, Number(perVarEf.defaultCount) || 3));
        return {
          dieSides,
          min,
          max,
          initial,
          label: perVarEf.summary || perVarEf.varLabel || `Variable ${dieSides}-sided dice count`,
          dmgType: perVarEf.dmgType || scaling?.dmgType || sp.dmgType || 'Untyped',
          staticBonus: Number(perVarEf.flat) || 0
        };
      };

      const varDiceCfg = resolveVariableDiceRollConfig(spell);
      const hasDamageDice = Boolean(varDiceCfg) || (scaling && scaling.diceCount > 0) || !!spell.dice || (spell.benefit && /\d+d\d+/i.test(spell.benefit));
      let count = 1, sides = 6, staticBonus = 0;
      let diceStr = '';

      if (varDiceCfg) {
        count = varDiceCfg.initial;
        sides = varDiceCfg.dieSides;
        staticBonus = varDiceCfg.staticBonus || 0;
        diceStr = `${count}d${sides}`;
      } else if (scaling && scaling.diceCount > 0) {
        count = scaling.diceCount;
        sides = scaling.dieSides;
        staticBonus = scaling.staticBonus || 0;
        diceStr = scaling.diceFormula;
      } else if (hasDamageDice) {
        const rawDice = spell.dice || (spell.benefit && spell.benefit.match(/\d+d\d+(?:\s*[+-]\s*\d+)?/i) ? spell.benefit.match(/\d+d\d+(?:\s*[+-]\s*\d+)?/i)[0] : '');
        const dMatch = (rawDice || '').match(/(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?/i);
        if (dMatch) {
          count = parseInt(dMatch[1], 10) || 1;
          sides = parseInt(dMatch[2], 10) || 6;
          if (dMatch[4]) {
            staticBonus = dMatch[3] === '-' ? -parseInt(dMatch[4], 10) : parseInt(dMatch[4], 10);
          }
          diceStr = rawDice;
        }
      }

      // Helper for Range text
      function formatSpellRangeWithFeet(rangeStr, casterLvl) {
        if (!rangeStr) return 'Close';
        const rLower = rangeStr.toLowerCase();
        if (rLower.includes('personal')) return 'Personal';
        if (rLower.includes('touch')) return 'Touch';
        if (rLower.includes('close')) {
          const feet = 25 + Math.floor(casterLvl / 2) * 5;
          return `Close (${feet} ft)`;
        }
        if (rLower.includes('medium')) {
          const feet = 100 + casterLvl * 10;
          return `Medium (${feet} ft)`;
        }
        if (rLower.includes('long')) {
          const feet = 400 + casterLvl * 40;
          return `Long (${feet} ft)`;
        }
        return rangeStr;
      }

      // Legacy non-CharStore fallback for sizeModifier buff persistence (CharStore path applied atomically above)
      if (sizeBuffObj && (typeof CharStore === 'undefined' || typeof CharStore.dispatch !== 'function')) {
        if (!Array.isArray(character.buffs)) character.buffs = [];
        const existingIdx = character.buffs.findIndex(b => {
          if (!b || b.name !== spell.name) return false;
          if (sizeBuffObj.targetWeaponId && b.targetWeaponId) return b.targetWeaponId === sizeBuffObj.targetWeaponId;
          return (b.targetWeapon || '') === (sizeBuffObj.targetWeapon || '');
        });
        if (existingIdx !== -1) {
          character.buffs[existingIdx] = sizeBuffObj;
        } else {
          character.buffs.push(sizeBuffObj);
        }
        saveStateToStorage(true);
      }

      const executeRollAndPublish = (chosenVarCount = null) => {
        if (varDiceCfg && chosenVarCount !== null) {
          count = Math.min(varDiceCfg.max, Math.max(varDiceCfg.min, Math.floor(Number(chosenVarCount) || varDiceCfg.initial)));
          sides = varDiceCfg.dieSides;
          staticBonus = varDiceCfg.staticBonus || 0;
          diceStr = `${count}d${sides}${staticBonus > 0 ? `+${staticBonus}` : (staticBonus < 0 ? `${staticBonus}` : '')}`;
        }

        const diceToRoll3D = [];
        const rolls = [];
        let rawSum = 0;

        if (hasAtk) diceToRoll3D.push({ type: 'd20', value: d20Atk });
        if (hasSr) diceToRoll3D.push({ type: 'd20', value: d20Sr });
        if (isDefensive) diceToRoll3D.push({ type: 'd20', value: d20Conc });

        if (hasDamageDice) {
          const forceMaxDice = Boolean(isMaximize && !isEmpower);
          for (let i = 0; i < count; i++) {
            const r = forceMaxDice ? sides : (Math.floor(Math.random() * sides) + 1);
            rolls.push(r);
            rawSum += r;
            diceToRoll3D.push({ type: 'd' + sides, value: r });
          }
        }

        let finalDmg = rawSum + staticBonus;
        let calcNotice = '';
        const bonusStr = staticBonus > 0 ? ` + ${staticBonus}` : (staticBonus < 0 ? ` - ${Math.abs(staticBonus)}` : '');
        const projLabel = (scaling && scaling.projectiles > 1 && scaling.projectileName) ? `${scaling.projectiles} ${scaling.projectileName}` : '';

        if (hasDamageDice) {
          if (isEmpower && isMaximize) {
            const maxVal = count * sides + staticBonus;
            const empowerBonus = Math.floor((rawSum + staticBonus) * 0.5);
            finalDmg = maxVal + empowerBonus;
            calcNotice = `Max (${maxVal}) + Empowered (+${empowerBonus}) = ${finalDmg}${projLabel ? ` (${projLabel})` : ''}`;
          } else if (isEmpower) {
            const totalBase = rawSum + staticBonus;
            finalDmg = Math.floor(totalBase * 1.5);
            calcNotice = `Roll [${rolls.join('+')}]${bonusStr} = ${totalBase} × 1.5 = ${finalDmg}${projLabel ? ` (${projLabel})` : ''}`;
          } else if (isMaximize) {
            finalDmg = count * sides + staticBonus;
            calcNotice = `Max Roll = ${finalDmg}${projLabel ? ` (${projLabel})` : ''}`;
          } else {
            calcNotice = `${diceStr}: [${rolls.join('+')}]${bonusStr} = ${finalDmg}${projLabel ? ` (${projLabel})` : ''}`;
          }
        } else {
          calcNotice = spell.duration || 'Effect active';
        }

        const castData = {
          finalLvl,
          cl,
          slotSource,
          hasAtk,
          atkType,
          atkBonus,
          d20Atk,
          totalAtk,
          isAtkCrit,
          hasSr,
          totalSrBonus,
          d20Sr,
          totalSr,
          isDefensive,
          d20Conc,
          totalConc,
          targetConcDc,
          concPassed,
          saveDc,
          saveType: spell.save,
          hasDamageDice,
          damageDiceStr: diceStr,
          rolls,
          staticBonus,
          finalDmg,
          dmgType: varDiceCfg?.dmgType || scaling?.dmgType || spell.dmgType || 'Force',
          calcNotice,
          isEmpower,
          isMaximize,
          isQuicken,
          isEnlarge,
          isExtend,
          isSizeModifier,
          targetWeaponName,
          oldDice,
          newDice,
          sizeSteps: calculatedSteps,
          rangeText: formatSpellRangeWithFeet(params.range, cl),
          durationText: params.duration || spell.duration || 'Instantaneous',
          targetText: params.target || spell.target || (targetWeaponName ? `Weapon: ${targetWeaponName}` : '1 Target'),
          componentsText: params.components || spell.components || 'V, S'
        };

        const summaryList = [];
        if (isSizeModifier && targetWeaponName) {
          summaryList.push(`${targetWeaponName}: ${oldDice} ➔ ${newDice}`);
        }
        if (hasAtk) summaryList.push(`Atk: ${totalAtk >= 0 ? '+' : ''}${totalAtk}`);
        if (hasSr) summaryList.push(`SR: ${totalSr}`);
        if (hasDamageDice) summaryList.push(`${diceStr} ➔ ${finalDmg} ${castData.dmgType}`);
        else if (!isSizeModifier) summaryList.push(`DC ${saveDc}`);
        const summaryText = summaryList.join(', ');

        const onComplete = () => {
          renderSpellCastResults(spell, castData);

          if (typeof addDiceHistoryEntry === 'function') {
            addDiceHistoryEntry({
              icon: '🔮',
              title: `Casting ${spell.name}`,
              formula: summaryText,
              breakdown: [
                (castData.isSizeModifier && castData.targetWeaponName) ? `${castData.targetWeaponName}: ${castData.oldDice} ➔ ${castData.newDice} (+${castData.sizeSteps} Size)` : null,
                hasAtk ? `Atk: ${totalAtk >= 0 ? '+' : ''}${totalAtk} (d20:${d20Atk}${atkBonus >= 0 ? '+' : ''}${atkBonus}${isAtkCrit ? ' ⚡' : ''})` : null,
                hasSr ? `SR: ${totalSr} (d20:${d20Sr}+CL:${totalSrBonus})` : null,
                hasDamageDice ? calcNotice : `DC ${saveDc} ${spell.save || ''}`
              ].filter(Boolean).join(' • '),
              total: (castData.isSizeModifier && castData.targetWeaponName) ? `${castData.newDice} (+${castData.sizeSteps})` : (hasDamageDice ? `${finalDmg} Damage` : `DC ${saveDc}`),
              isCrit: isAtkCrit
            });
          }

          if (castData.isSizeModifier && castData.targetWeaponName) {
            showDiceTopToast({
              icon: '🔮',
              title: `${spell.name} Active!`,
              breakdown: `${castData.targetWeaponName}: ${castData.oldDice} ➔ ${castData.newDice} (+${castData.sizeSteps} size steps). Duration: ${castData.durationText}`,
              total: castData.newDice
            });
          } else if (!hasDamageDice && typeof window.handleBuffSpellCast === 'function' && window.handleBuffSpellCast(spell, cl, `Level ${finalLvl} ${slotSource}`, '🔮', { undoToCount: undoBase, dialValues: castOpts.dialValues })) {
            // Handled by Universal V2 Spell Buff Cast Flow (Self vs Ally / Weapon Target)
          } else {
            showDiceTopToast({
              icon: '🔮',
              title: `Cast ${spell.name}`,
              breakdown: `Level ${finalLvl} Slot • ${summaryText}`,
              total: hasDamageDice ? `${finalDmg} Damage` : (hasAtk ? `Atk: ${totalAtk >= 0 ? '+' : ''}${totalAtk}` : (hasSr ? `SR: ${totalSr}` : `DC ${saveDc}`))
            });
          }

          if (typeof renderAll === 'function') {
            renderAll();
          } else {
            if (typeof recalculateOffense === 'function') recalculateOffense();
            recalculateCombatSpell();
            renderSpellSlotsStrip();
            renderCombatCategorySpells();
          }
        };

        if (window.Dice3D && typeof Dice3D.roll === 'function' && diceToRoll3D.length > 0) {
          try {
            Dice3D.roll(diceToRoll3D.slice(0, 10), onComplete);
          } catch (e) {
            onComplete();
          }
        } else {
          onComplete();
        }
      };

      if (varDiceCfg) {
        const refundCancelledVarCast = () => {
          if (typeof undoBase === 'number' && typeof CharStore !== 'undefined' && typeof CharStore.getHistoryCounts === 'function' && typeof CharStore.undo === 'function') {
            const cur = CharStore.getHistoryCounts().undo;
            const steps = cur - undoBase;
            if (steps > 0 && steps <= 4) {
              for (let i = 0; i < steps; i++) {
                CharStore.undo({ silent: true, skipRecompute: i < steps - 1 });
              }
              if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
              if (typeof saveStateToStorage === 'function') saveStateToStorage(true);
              if (typeof renderAll === 'function') renderAll({ skipRecompute: true });
            }
          }
        };
        const presetList = [1, 2, 3, 5, 10, varDiceCfg.max].filter((v, idx, arr) => v >= varDiceCfg.min && v <= varDiceCfg.max && arr.indexOf(v) === idx);
        const safeSpName = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(spell.name) : spell.name;
        const safeVarLbl = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(varDiceCfg.label) : varDiceCfg.label;
        showDiceTopToast({
          icon: '🔮',
          title: `${safeSpName} — Set Dice Count`,
          breakdown: `${safeVarLbl} • Level ${finalLvl} Slot`,
          total: `${varDiceCfg.initial}d${varDiceCfg.dieSides}`,
          variableDice: {
            label: `d${varDiceCfg.dieSides} (${varDiceCfg.min}–${varDiceCfg.max})`,
            min: varDiceCfg.min,
            max: varDiceCfg.max,
            initial: varDiceCfg.initial,
            dieSides: varDiceCfg.dieSides,
            presets: presetList,
            onRoll: (chosenN) => executeRollAndPublish(chosenN),
            onCancel: refundCancelledVarCast
          },
          onCancel: refundCancelledVarCast
        });
        return;
      }

      executeRollAndPublish(null);
    }

    function getDerivedSpellPenetrationBonus() {
      let derived = null;
      if (typeof CharStore !== 'undefined') {
        if (typeof CharStore.getSheet === 'function') derived = CharStore.getSheet();
        else if (typeof CharStore.getState === 'function') derived = CharStore.getState()?.sheet || null;
      } else if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.deriveSheet === 'function') {
        derived = RuleEngine.deriveSheet(character);
      }
      return Number(
        derived?.spells?.casterStatsView?.spellResistancePenetrationBonus
        ?? derived?.spellcastingView?.summary?.spellResistancePenetrationBonus
      ) || 0;
    }

    function rollSpellResistanceCheck() {
      const selSpell = typeof getSelectedCombatSpell === 'function' ? getSelectedCombatSpell() : null;
      const clEval = typeof getEffectiveSpellCasterLevel === 'function'
        ? getEffectiveSpellCasterLevel(selSpell)
        : (Number(character.casterLevel) || Number(character.level) || 1);
      const cl = Math.max(1, Number(clEval) || 1);
      const srBonusFromFeats = getDerivedSpellPenetrationBonus();
      const totalBonus = cl + srBonusFromFeats;
      const d20 = Math.floor(Math.random() * 20) + 1;
      const totalCheck = d20 + totalBonus;

      const formulaStr = srBonusFromFeats > 0 ? `1d20 + ${cl} (CL) + ${srBonusFromFeats} (Feat)` : `1d20 + ${cl} (CL)`;
      const breakdownStr = srBonusFromFeats > 0 ? `d20:${d20} + CL:${cl} + Feat:${srBonusFromFeats} = ${totalCheck}` : `d20:${d20} + CL:${cl} = ${totalCheck}`;

      const onComplete = () => {
        if (typeof addDiceHistoryEntry === 'function') {
          addDiceHistoryEntry({
            icon: '🔮',
            title: 'Spell Resistance (SR) Check',
            formula: formulaStr,
            breakdown: breakdownStr,
            total: `${totalCheck}`,
            isCrit: d20 === 20
          });
        } else if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: '🔮',
            title: 'Spell Resistance (SR) Check',
            breakdown: breakdownStr,
            total: `SR Check: ${totalCheck}`
          });
        }
        if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
          window.Sheet.results.publish({
            kind: 'sr',
            title: 'Spell Resistance (SR) Check',
            summary: `SR ${totalCheck}`,
            total: String(totalCheck),
            isCrit: d20 === 20,
            formula: formulaStr,
            breakdown: breakdownStr
          });
        }
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function') {
        try {
          Dice3D.roll([{ type: 'd20', value: d20 }], onComplete);
        } catch (e) {
          onComplete();
        }
      } else {
        onComplete();
      }
    }

    function onWeaponChange() {
      const selEl = document.getElementById('active-weapon-select');
      const selectedName = selEl ? selEl.value : (character.activeWeapon || 'None');
      let outcome = null;
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        if (!CharStore.getDoc() && typeof character !== 'undefined') CharStore._syncExternalCharacterRef(character);
        CharStore.dispatch({
          type: 'combat/setWeaponSelection',
          payload: { activeWeapon: selectedName },
          label: 'Change Active Weapon',
          meta: { label: 'Change Active Weapon', cloudSync: false }
        });
        outcome = typeof CharStore.getLastOutcome === 'function' ? CharStore.getLastOutcome() : null;
        if (typeof CharStore.getDoc === 'function') {
          const latest = CharStore.getDoc();
          if (latest) character = latest;
        }
      } else {
        character.activeWeapon = selectedName;
      }

      const gripSelect = document.getElementById('active-grip-select');
      if (outcome && outcome.autoClearOffHand) {
        if (gripSelect) gripSelect.value = '2-Hand';
        syncWeaponSetToBodySlot('offHand', 'None');
        const offSelect = document.getElementById('active-offhand-select');
        if (offSelect) offSelect.value = 'None';
        if (typeof showToast === 'function') {
          showToast(`"${character.activeWeapon}" is a two-handed weapon. Off-hand slot cleared automatically.`, 'info');
        }
      } else if (outcome && outcome.grip && gripSelect) {
        gripSelect.value = outcome.grip;
      }
      renderWeaponSetsUI();
      if (typeof patchCockpitDOM === 'function') {
        patchCockpitDOM();
      } else {
        recalculateOffense();
      }
    }

    // --- WEAPON SETS SYSTEM (CARD 1 MAIN HAND, CARD 2 OFF-HAND) ---
    // Weapon data comes only from item records (character weapons, body slots, gear pool, Master DB, SRD catalog);
    // a field a record does not carry stays empty: nothing is inferred from the weapon name.
    function findWeaponEverywhere(wepName) {
      if (!wepName || wepName === 'None' || wepName === '-') return null;

      // 1. Check character.weapons
      let found = (character.weapons || []).find(w => w && w.name === wepName);
      if (!found) {
        found = (character.weapons || []).find(w => w && w.name && w.name.toLowerCase().trim() === wepName.toLowerCase().trim());
      }
      if (found) {
        if (typeof hydrateGearItemStats === 'function') hydrateGearItemStats(found);
        return ({ ...found, name: wepName });
      }

      // 2. Check bodySlots.mainHand / offHand
      if (character.bodySlots?.mainHand?.name === wepName) {
        if (typeof hydrateGearItemStats === 'function') hydrateGearItemStats(character.bodySlots.mainHand);
        return ({ ...character.bodySlots.mainHand, name: wepName });
      }
      if (character.bodySlots?.offHand?.name === wepName) {
        if (typeof hydrateGearItemStats === 'function') hydrateGearItemStats(character.bodySlots.offHand);
        return ({ ...character.bodySlots.offHand, name: wepName });
      }

      // 3. Check gearPool
      found = (character.gearPool || []).find(g => g && g.name === wepName);
      if (found) {
        if (typeof hydrateGearItemStats === 'function') hydrateGearItemStats(found);
        return ({ ...found, name: wepName });
      }

      // 4. Check masterDb if available
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        found = masterDb.find(item => item && (item.name === wepName || item.masterDbName === wepName));
        if (found) return ({ ...found, name: wepName });
      }

      // 4.5 Check SrdCompendium O(1) first, then loaded catalog fallback
      if (window.SrdCompendium && typeof window.SrdCompendium.getByName === 'function') {
        found = window.SrdCompendium.getByName(wepName, 'Weapon') || window.SrdCompendium.getByName(wepName);
        if (found) return ({ ...found, name: wepName });
      }
      if (window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function') {
        const loaded = window.SrdCompendium.getAllLoaded() || [];
        found = loaded.find(item => item && item.name && item.name.toLowerCase().trim() === wepName.toLowerCase().trim());
        if (found) return ({ ...found, name: wepName });
      }

      // 5. No record found: name only (stats stay empty)
      return { name: wepName };
    }

    // Helper to determine if a weapon is strictly a ranged-only projectile weapon (e.g. Longbow, Crossbow, Sling)
    // Melee weapons and versatile/thrown weapons (Dagger, Unarmed Strike, Spiked Chain, etc.) return false.
    function isRangedOnlyWeapon(item) {
      if (!item) return false;
      const name = typeof item === 'string' ? item : (item.name || '');
      if (!name || name === '-' || name === 'None') return false;
      const low = name.toLowerCase().trim();

      // Versatile / thrown / melee exceptions that can ALWAYS be used in melee
      if (low.includes('unarmed') || low.includes('dagger') || low.includes('spiked chain') || low.includes('rapier') || low.includes('jovar')) {
        return false;
      }

      // 1. Direct item property check
      if (typeof item === 'object') {
        if (item.combatScope === 'ranged') return true;
        if (item.combatScope === 'both' || item.combatScope === 'melee') return false;
      }

      // 2. Lookup in masterDb (if available)
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        const m = masterDb.find(entry => entry && (
          (entry.name && entry.name.toLowerCase().trim() === low) ||
          (entry.masterDbName && entry.masterDbName.toLowerCase().trim() === low)
        ));
        if (m) {
          if (m.combatScope === 'ranged') return true;
          if (m.combatScope === 'both' || m.combatScope === 'melee') return false;
        }
      }

      // 3. Keyword heuristic for projectile / purely ranged weapons
      if (
        low.includes('longbow') || 
        low.includes('shortbow') || 
        low.includes('crossbow') || 
        low.includes('composite') || 
        low.includes('sling') || 
        low.includes('bow')
      ) {
        return true;
      }

      return false;
    }

    // Helper to determine if an item is a Shield (Buckler, Light Shield, Heavy Shield, Tower Shield)
    function isShieldItem(item) {
      if (!item) return false;
      const name = typeof item === 'string' ? item : (item.name || '');
      if (!name || name === '-' || name === 'None') return false;

      // 1. Direct object properties
      if (typeof item === 'object') {
        if (item.category === 'Shield' || item.type === 'Shield' || item.slot === 'Shield' || item.slot === 'Off-Hand Shield' || item.dmgType === 'Shield' || item.isShield) {
          return true;
        }
      }

      // 2. Master DB check
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        const clean = name.toLowerCase().trim();
        const m = masterDb.find(entry => entry && ((entry.name && entry.name.toLowerCase().trim() === clean) || (entry.masterDbName && entry.masterDbName.toLowerCase().trim() === clean)));
        if (m && (m.type === 'Shield' || m.category === 'Shield' || m.slot === 'Shield' || (Array.isArray(m.tags) && m.tags.includes('shield')))) {
          return true;
        }
      }

      // 3. Fallback string check
      const low = name.toLowerCase().trim();
      return low.includes('shield') || low.includes('buckler');
    }

    // Helper to determine if a shield is a Buckler
    function isBucklerItem(item) {
      if (!item) return false;
      const name = typeof item === 'string' ? item : (item.name || '');
      if (!name) return false;

      if (typeof item === 'object') {
        if (item.shieldType === 'Buckler' || (Array.isArray(item.tags) && item.tags.some(t => String(t).toLowerCase() === 'buckler'))) {
          return true;
        }
      }

      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        const clean = name.toLowerCase().trim();
        const m = masterDb.find(entry => entry && ((entry.name && entry.name.toLowerCase().trim() === clean) || (entry.masterDbName && entry.masterDbName.toLowerCase().trim() === clean)));
        if (m && (m.shieldType === 'Buckler' || (Array.isArray(m.tags) && m.tags.some(t => String(t).toLowerCase() === 'buckler')))) {
          return true;
        }
      }

      return name.toLowerCase().includes('buckler');
    }

    // Helper to determine if an item is strictly ammunition or a spell (Arrows, Bolts, Sling Bullets, Spells)
    function isAmmunitionItem(item) {
      if (!item) return false;
      const name = typeof item === 'string' ? item : (item.name || '');
      if (!name) return false;
      const low = name.toLowerCase().trim();

      // 1. Direct object properties
      if (typeof item === 'object') {
        if (item.category === 'Ammunition' || item.type === 'Ammunition' || item.slot === 'Ammunition' || item.isAmmunition) return true;
        if (item.category === 'Spell' || item.type === 'Spell') return true;
        if (item.ammoVal) return true; // Standard ammunition items created with ammoVal
      }

      // 2. Master DB check
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        const m = masterDb.find(entry => entry && (
          (entry.name && entry.name.toLowerCase().trim() === low) ||
          (entry.masterDbName && entry.masterDbName.toLowerCase().trim() === low)
        ));
        if (m) {
          if (m.category === 'Ammunition' || m.type === 'Ammunition' || m.slot === 'Ammunition') return true;
          if (m.type === 'Spell' || m.category === 'Spell') return true;
        }
      }

      // 3. Fallback semantic check for ammunition
      if (low.endsWith(' arrow') || low.endsWith(' bolt') || low.endsWith(' bullet') || low.endsWith(' bullets') || low.endsWith(' arrows') || low.endsWith(' bolts')) {
        return true;
      }

      return false;
    }

    // Helper to determine if an item is a thrown weapon (Dagger, Dart, Shuriken, Javelin, Throwing Axe, etc.)
    function isThrownWeapon(item) {
      if (!item) return false;
      if (isAmmunitionItem(item)) return false;

      const name = typeof item === 'string' ? item : (item.name || '');
      if (!name) return false;
      const low = name.toLowerCase().trim();

      // 1. Direct object properties
      if (typeof item === 'object') {
        if (item.attackType === 'thrown' || item.ammoType === 'thrown') return true;
        if (Array.isArray(item.tags) && item.tags.some(t => String(t).toLowerCase() === 'thrown')) return true;
      }

      // 2. Master DB check
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        const m = masterDb.find(entry => entry && (
          (entry.name && entry.name.toLowerCase().trim() === low) ||
          (entry.masterDbName && entry.masterDbName.toLowerCase().trim() === low)
        ));
        if (m) {
          if (m.attackType === 'thrown' || m.ammoType === 'thrown') return true;
          if (Array.isArray(m.tags) && m.tags.some(t => String(t).toLowerCase() === 'thrown')) return true;
        }
      }

      // 3. Fallback heuristics for classic D&D 3.5e thrown weapons if tags missing
      return (
        low.includes('dagger') ||
        low.includes('dart') ||
        low.includes('shuriken') ||
        low.includes('javelin') ||
        low.includes('throwing axe') ||
        low.includes('thrown')
      );
    }

    // Helper to determine if an item is a ranged launcher or thrown weapon (Bows, Crossbows, Slings, Blowguns, Thrown Daggers, etc.)
    function isRangedOrThrownWeapon(item) {
      if (!item) return false;
      if (isAmmunitionItem(item)) return false; // Strict D&D 3.5e RAW: Ammunition is NEVER a weapon!
      if (isThrownWeapon(item)) return true;

      const name = typeof item === 'string' ? item : (item.name || '');
      if (!name || name === '-' || name === 'None') return false;
      const low = name.toLowerCase().trim();

      // Explicit property checks
      if (typeof item === 'object') {
        if (item.combatScope === 'ranged' || item.combatScope === 'both') {
          if (item.category === 'Weapon' || item.type === 'Weapon' || !item.category) return true;
        }
        if (item.category === 'Ranged' || item.weaponType === 'Ranged') return true;
      }

      // Lookup in masterDb
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        const m = masterDb.find(entry => entry && (
          (entry.name && entry.name.toLowerCase().trim() === low) ||
          (entry.masterDbName && entry.masterDbName.toLowerCase().trim() === low)
        ));
        if (m) {
          if (m.type === 'Weapon' && (m.combatScope === 'ranged' || m.category === 'Ranged' || (Array.isArray(m.tags) && m.tags.includes('ranged')))) {
            return true;
          }
        }
      }

      // Keyword heuristic for actual ranged launcher weapons (Bows, Crossbows, Slings, Blowguns)
      return (
        low.includes('bow') || 
        low.includes('crossbow') || 
        low.includes('sling') || 
        low.includes('blowgun')
      );
    }

    function ensureWeaponSetsData() {
      if (!character) return;
      if (!character.tactical) character.tactical = {};

      const isRangedMode = window._combatOffenseMode === 'ranged';

      const getValidMainWeapon = () => {
        if (isRangedMode) {
          const equippedMain = character.bodySlots?.mainHand?.name && character.bodySlots.mainHand.name !== '-' ? character.bodySlots.mainHand.name : null;
          if (equippedMain && equippedMain !== 'None' && isRangedOrThrownWeapon(equippedMain)) return equippedMain;
          if (character.tactical.selectedRangedWeapon && isRangedOrThrownWeapon(character.tactical.selectedRangedWeapon)) return character.tactical.selectedRangedWeapon;
          const firstRanged = (character.weapons || []).find(w => w && w.name && isRangedOrThrownWeapon(w));
          if (firstRanged && firstRanged.name) return firstRanged.name;
          const gearRanged = (character.gearPool || []).find(g => g && g.name && isRangedOrThrownWeapon(g));
          if (gearRanged && gearRanged.name) return gearRanged.name;
          return 'Composite Longbow';
        } else {
          const equippedMain = character.bodySlots?.mainHand?.name && character.bodySlots.mainHand.name !== '-' ? character.bodySlots.mainHand.name : null;
          if (equippedMain && equippedMain !== 'None' && !isRangedOnlyWeapon(equippedMain)) return equippedMain;
          if (character.activeWeapon && character.activeWeapon !== 'None' && !isRangedOnlyWeapon(character.activeWeapon)) return character.activeWeapon;
          const firstMelee = (character.weapons || []).find(w => w && w.name && !isRangedOnlyWeapon(w));
          if (firstMelee && firstMelee.name) return firstMelee.name;
          return 'Unarmed Strike';
        }
      };

      const getValidOffWeapon = (mainWep) => {
        if (isRangedMode) {
          const isTwoHanded = isRangedOnlyWeapon(mainWep);
          if (isTwoHanded) {
            const equippedOff = character.bodySlots?.offHand?.name;
            if (equippedOff && equippedOff.toLowerCase().includes('buckler')) return equippedOff;
            return 'None';
          }
          const otherWep = (character.weapons || []).find(w => w && w.name && isRangedOrThrownWeapon(w) && !isRangedOnlyWeapon(w))?.name;
          if (otherWep) return otherWep;
          return 'None';
        } else {
          const equippedOff = character.bodySlots?.offHand?.name && character.bodySlots.offHand.name !== '-' ? character.bodySlots.offHand.name : null;
          if (equippedOff && equippedOff !== 'None' && !isRangedOnlyWeapon(equippedOff)) return equippedOff;
          const otherWep = (character.weapons || []).find(w => w && w.name && w.name !== mainWep && !isRangedOnlyWeapon(w))?.name;
          if (otherWep) return otherWep;
          return 'None';
        }
      };

      if (!character.tactical.weaponSets) {
        const mainWep = getValidMainWeapon();
        const secondWep = getValidOffWeapon(mainWep);
        const autoGrip = (isRangedMode && isRangedOnlyWeapon(mainWep)) ? '2-Hand' : '1-Hand';

        character.tactical.weaponSets = {
          activeSets: [1],
          activeSet: 1,
          set1: {
            name: 'Main Hand',
            mainWeapon: mainWep,
            grip: autoGrip
          },
          set2: {
            name: 'Off-Hand',
            mainWeapon: secondWep,
            grip: 'Off-Hand'
          }
        };
      } else {
        if (!Array.isArray(character.tactical.weaponSets.activeSets)) {
          const prev = character.tactical.weaponSets.activeSet;
          character.tactical.weaponSets.activeSets = prev === 'both' ? [1, 2] : (prev === 2 ? [2] : [1]);
        }
        if (!character.tactical.weaponSets.set1) {
          character.tactical.weaponSets.set1 = { name: 'Main Hand', mainWeapon: getValidMainWeapon(), grip: isRangedMode ? '2-Hand' : '1-Hand' };
        }
        if (!character.tactical.weaponSets.set2) {
          character.tactical.weaponSets.set2 = { name: 'Off-Hand', mainWeapon: getValidOffWeapon(character.tactical.weaponSets.set1.mainWeapon), grip: 'Off-Hand' };
        }

        const s1Wep = character.tactical.weaponSets.set1.mainWeapon;
        if (isRangedMode) {
          if (!s1Wep || s1Wep === 'None' || !isRangedOrThrownWeapon(s1Wep)) {
            character.tactical.weaponSets.set1.mainWeapon = getValidMainWeapon();
            if (isRangedOnlyWeapon(character.tactical.weaponSets.set1.mainWeapon)) {
              character.tactical.weaponSets.set1.grip = '2-Hand';
            }
          }
        } else {
          if (isRangedOnlyWeapon(s1Wep) || !s1Wep || s1Wep === 'None') {
            character.tactical.weaponSets.set1.mainWeapon = getValidMainWeapon();
          }
        }

        if (typeof hydrateGearItemStats === 'function') {
          (character.weapons || []).forEach(w => { if (w) hydrateGearItemStats(w); });
          if (character.bodySlots?.mainHand?.name && character.bodySlots.mainHand.name !== '-') hydrateGearItemStats(character.bodySlots.mainHand);
          if (character.bodySlots?.offHand?.name && character.bodySlots.offHand.name !== '-') hydrateGearItemStats(character.bodySlots.offHand);
        }

        const currentMainWep = character.tactical.weaponSets.set1.mainWeapon;
        const mainIsDouble = typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon ? RuleEngine.isDoubleWeapon(currentMainWep) : false;
        const mainIsTwoHand = typeof RuleEngine !== 'undefined' ? RuleEngine.isTwoHandedWeapon(currentMainWep) : isRangedOnlyWeapon(currentMainWep);
        const hasOversized = typeof RuleEngine !== 'undefined' ? RuleEngine.hasOversizedWeaponFeat(character) : false;

        if (mainIsDouble) {
          // Double Weapon occupies both hands: Set 2 always mirrors Set 1's Double Weapon
          character.tactical.weaponSets.set2.mainWeapon = currentMainWep;
          character.tactical.weaponSets.set2.grip = 'Off-Hand';
          const isTwfOn = character.tactical.weaponSets.activeSets.includes(2);
          character.tactical.weaponSets.set1.grip = isTwfOn ? '1-Hand' : '2-Hand';
          character.activeOffHand = isTwfOn ? currentMainWep : 'None';
        } else if (mainIsTwoHand && !hasOversized) {
          // Rule 1, 2, 3: Two-handed weapon without oversized feat forces 2-Hand grip, empties Set 2, and limits to single weapon
          const isMainSlotInactive = character.bodySlots?.mainHand?.active === false;
          character.tactical.weaponSets.set1.grip = '2-Hand';
          character.tactical.weaponSets.set2.mainWeapon = 'None';
          character.tactical.weaponSets.set2.grip = 'Off-Hand';
          character.tactical.weaponSets.activeSets = isMainSlotInactive ? [] : [1];
          character.tactical.weaponSets.activeSet = isMainSlotInactive ? 'none' : 1;
          character.activeOffHand = 'None';
        } else {
          let s2Wep = character.tactical.weaponSets.set2.mainWeapon;
          if (!isRangedMode && (!s2Wep || s2Wep === 'None') && character.bodySlots?.offHand?.name && character.bodySlots.offHand.name !== '-' && character.bodySlots.offHand.name !== 'None') {
            character.tactical.weaponSets.set2.mainWeapon = character.bodySlots.offHand.name;
            s2Wep = character.tactical.weaponSets.set2.mainWeapon;
          }
          if (isRangedMode) {
            if (s2Wep && s2Wep !== 'None' && !isRangedOrThrownWeapon(s2Wep) && !s2Wep.toLowerCase().includes('buckler')) {
              character.tactical.weaponSets.set2.mainWeapon = 'None';
            }
          } else {
            if (s2Wep && s2Wep !== 'None' && isRangedOnlyWeapon(s2Wep)) {
              character.tactical.weaponSets.set2.mainWeapon = getValidOffWeapon(character.tactical.weaponSets.set1.mainWeapon);
            }
          }
          const resolvedS2 = character.tactical.weaponSets.set2.mainWeapon;
          const isTwfDual = character.tactical.weaponSets.activeSets.includes(1) && character.tactical.weaponSets.activeSets.includes(2) && resolvedS2 && resolvedS2 !== 'None';
          if (isTwfDual) {
            character.tactical.weaponSets.set1.grip = '1-Hand';
            character.activeWeapon = character.tactical.weaponSets.set1.mainWeapon;
            character.activeOffHand = resolvedS2;
          } else if (!character.tactical.weaponSets.activeSets.includes(2)) {
            character.activeOffHand = 'None';
          }
        }

        if (!character.tactical.weaponSets.set1.name || character.tactical.weaponSets.set1.name.includes('Buckler') || character.tactical.weaponSets.set1.name.includes('Set I')) {
          character.tactical.weaponSets.set1.name = 'Main Hand';
        }
        if (!character.tactical.weaponSets.set2.name || character.tactical.weaponSets.set2.name.includes('Set II')) {
          character.tactical.weaponSets.set2.name = 'Off-Hand';
        }
      }
    }

    // Helper function to calculate combat display stats for a weapon / shield
    // Session-only in-memory toggle state for weapon situational damage riders (e.g. "+1d6 vs. undead").
    // Resets on page reload so forgotten encounter-specific riders never leak across sessions or mutate save schema.
    const _sessionActiveRidersByWeapon = new Map();
    function getSessionActiveRiders(wepKey) {
      const k = String(wepKey || '').trim().toLowerCase();
      if (!k) return [];
      const set = _sessionActiveRidersByWeapon.get(k);
      return set ? Array.from(set) : [];
    }
    function toggleSessionSituationalRider(wepKey, riderId) {
      const k = String(wepKey || '').trim().toLowerCase();
      const r = String(riderId || '').trim();
      if (!k || !r) return;
      let set = _sessionActiveRidersByWeapon.get(k);
      if (!set) { set = new Set(); _sessionActiveRidersByWeapon.set(k, set); }
      if (set.has(r)) set.delete(r); else set.add(r);
      renderWeaponSetsUI();
      if (typeof renderAttackActionButtons === 'function') renderAttackActionButtons();
      if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
        window.Sheet.play.scheduleRender({ dirty: ['offense'] });
      }
    }
    function getRiderWeaponKey(wep, fallbackName, isOffHand) {
      const base = String((wep && (wep.id || wep.name)) || fallbackName || '').trim();
      if (!base) return '';
      const isDouble = Boolean(wep && typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon && RuleEngine.isDoubleWeapon(wep));
      return (isDouble && isOffHand) ? `${base}::off` : base;
    }
    function renderSituationalRiderPillsHtml(stats) {
      const list = stats && Array.isArray(stats.situationalDamageParts) ? stats.situationalDamageParts : [];
      if (list.length === 0) return '';
      const wKeyAttr = UI.escapeAttr(stats.riderWeaponKey || '');
      const pills = list.map(p => {
        const isOn = !!p.active;
        const critSuffix = p.onCritOnly ? ' (on crit)' : '';
        const lbl = `+${p.dice} ${p.condition || p.source || ''}${critSuffix}`.trim();
        const cls = isOn
          ? 'text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 border border-amber-400 transition cursor-pointer'
          : 'text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-slate-800/80 text-slate-300 border border-slate-600/70 hover:border-amber-400/70 hover:text-amber-200 transition cursor-pointer';
        const critNote = p.onCritOnly
          ? 'applies only on critical hit'
          : (p.multiplyOnCrit ? 'multiplies on critical hit' : 'does not multiply on critical hit');
        return `<button type="button" data-action="combat:toggle-situational-rider" data-weapon-key="${wKeyAttr}" data-rider-id="${UI.escapeAttr(p.riderId || '')}" class="${cls}" title="${UI.escapeAttr((p.source || 'Situational Rider') + ' — toggleable (' + critNote + ')')}">${isOn ? '✓ ' : '+ '}${UI.escapeHtml(lbl)}</button>`;
      }).join('');
      return `<div class="flex items-center gap-1 flex-wrap mt-1">${pills}</div>`;
    }

    function getWeaponCombatDisplayStats(wepName, grip = '1-Hand', isOffHand = false) {
      if (!character || !wepName || wepName === 'None' || wepName === '-') {
        if (isOffHand) {
          return {
            dmgStr: '-',
            critStr: '-',
            dmgType: 'Empty Hand',
            isShield: false,
            isWeapon: false
          };
        }
        return {
          dmgStr: '1d3+0 (Unarmed)',
          critStr: '20 / x2',
          dmgType: 'Bludgeoning',
          isWeapon: false
        };
      }

      const lower = wepName.toLowerCase();
      const offItem = character.bodySlots?.offHand;
      const isShieldItemMatch = isShieldItem(offItem && offItem.name === wepName ? offItem : wepName);

      if (isShieldItemMatch) {
        const isBuckler = isBucklerItem(wepName);
        const isHeavy = lower.includes('heavy');
        const shieldItem = (offItem && offItem.name === wepName)
          ? offItem
          : (findWeaponEverywhere(wepName) || { name: wepName, type: 'Shield', category: 'Shield' });
        const shieldDbEntry = RuleEngine.getMasterDbEntry(shieldItem, 'Shield');
        const chassis = RuleEngine.resolveArmorChassis(shieldItem, shieldDbEntry);
        const shieldAc = (chassis && chassis.total > 0) ? chassis.total : (isHeavy ? 2 : 1);
        if (isBuckler) {
          return {
            dmgStr: 'No Attack',
            critStr: '-',
            dmgType: 'Shield',
            shieldAcText: `+${shieldAc} Shield AC`,
            isShield: true,
            isBuckler: true
          };
        }
        // Shield bash damage from the same canonical bash weapon the attack chain uses (STR + enhancement included).
        const bashWep = RuleEngine.buildShieldBashWeapon(shieldItem, character);
        if (!bashWep) {
          return {
            dmgStr: 'No Attack',
            critStr: '-',
            dmgType: 'Shield',
            shieldAcText: `+${shieldAc} Shield AC`,
            isShield: true,
            isWeapon: false
          };
        }
        let bashDmgStr = bashWep.dice;
        let bashCritStr = `${bashWep.critMin === 20 ? '20' : `${bashWep.critMin}-20`} / x${bashWep.critMult}`;
        let bashDmgType = bashWep.dmgType;
        try {
          const bashEval = RuleEngine.evaluateWeaponAttack(character, bashWep, { grip: isOffHand ? 'Off-Hand' : grip });
          const flat = Number(bashEval.netFlatDamage) || 0;
          bashDmgStr = `${bashEval.baseDice || bashWep.dice}${flat >= 0 ? '+' : ''}${flat}`;
          bashCritStr = `${bashEval.critMin === 20 ? '20' : `${bashEval.critMin}-20`} / x${bashEval.critMult}`;
          bashDmgType = bashEval.damageType || bashWep.dmgType;
        } catch (e) {
          reportError('getWeaponCombatDisplayStats: shield bash', e);
        }
        return {
          dmgStr: bashDmgStr,
          critStr: bashCritStr,
          dmgType: bashDmgType,
          shieldAcText: `+${shieldAc} Shield AC`,
          bashEnhancement: bashWep.enhancementBonus,
          isShield: true,
          isWeapon: true
        };
      }

      let wep = findWeaponEverywhere(wepName);
      if (isOffHand && typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon && RuleEngine.isDoubleWeapon(wep || wepName) && RuleEngine.getDoubleWeaponOffHandHeadStats) {
        wep = RuleEngine.getDoubleWeaponOffHandHeadStats(wep || wepName);
      }
      if (!wep) {
        return {
          dmgStr: '1d6',
          critStr: '20 / x2',
          dmgType: 'Physical',
          isWeapon: true
        };
      }

      // Ranged combat mode calculation for cards (Unified with RuleEngine)
      if (window._combatOffenseMode === 'ranged' && !isShieldItemMatch) {
        const at = getRequiredAmmunitionType(wepName);
        const t = character.tactical || {};

        // 1. Collect all active qualified ranged modifiers
        const activeRangedMods = [];
        const qualifiedRanged = typeof getQualifiedRangedModifiersList === 'function' ? getQualifiedRangedModifiersList() : [];
        qualifiedRanged.forEach(m => {
          // Point Blank Shot is evaluated natively from V3 feat effects inside RuleEngine.evaluateWeaponAttack.
          if (m && m.active && m.id !== 'pointBlankShot') {
            activeRangedMods.push({
              name: m.name,
              bonusAtk: m.bonusAtk || 0,
              bonusDmg: m.bonusDmg || 0,
              dice: m.dice || '',
              bonusType: m.bonusType || 'untyped',
              combatScope: 'ranged'
            });
          }
        });

        // 2. Collect selected ammunition modifier
        const selArrow = t.selectedArrow || 'standard';
        let arrowAtk = 0;
        let arrowDmg = 0;
        let arrowDice = '';
        let arrowBonusType = 'enhancement';
        if (selArrow === 'masterwork') { arrowAtk = 1; }
        else if (selArrow === 'plus1') { arrowAtk = 1; arrowDmg = 1; }
        else if (selArrow === 'plus2') { arrowAtk = 2; arrowDmg = 2; }
        else if (selArrow === 'silver') { arrowDmg = -1; arrowBonusType = 'penalty'; }
        else if (selArrow === 'fire') { arrowDice = '1d6 (Fire)'; }
        else if (selArrow === 'acid') { arrowDice = '1d6 (Acid)'; }
        else if (selArrow === 'shock') { arrowDice = '1d6 (Electricity)'; }

        if (arrowAtk || arrowDmg || arrowDice) {
          activeRangedMods.push({
            name: `Ammo (${selArrow})`,
            bonusAtk: arrowAtk,
            bonusDmg: arrowDmg,
            dice: arrowDice,
            bonusType: arrowBonusType,
            combatScope: 'ranged'
          });
        }

        if (typeof RuleEngine !== 'undefined' && RuleEngine.evaluateWeaponAttack) {
          try {
            const riderWepKey = getRiderWeaponKey(wep, wepName, isOffHand);
            const evalRes = RuleEngine.evaluateWeaponAttack(character, wep, {
              grip: isOffHand ? 'Off-Hand' : 'Ranged',
              customModifiers: activeRangedMods,
              manyshot: !!t.manyshot,
              activeRiders: getSessionActiveRiders(riderWepKey)
            });

            const activeDiceMods = activeRangedMods.filter(m => m.dice);
            const activeModKeys = new Set(activeDiceMods.map(m => String(m?.name || '').toLowerCase().trim()).filter(Boolean));
            let extraDiceStr = '';
            if (activeDiceMods.length > 0) {
              extraDiceStr = ' + ' + activeDiceMods.map(m => `${m.dice} (${m.name || 'Rider'})`).join(' + ');
            }
            const rolledExtra = [
              ...(Array.isArray(evalRes.extraDamageParts) ? evalRes.extraDamageParts : []),
              ...(Array.isArray(evalRes.activeSituationalDamageParts) ? evalRes.activeSituationalDamageParts : [])
            ].filter(ep => {
              const srcLow = String(ep?.source || '').toLowerCase().trim();
              return !(srcLow && activeModKeys.has(srcLow));
            });
            if (rolledExtra.length > 0) {
              const fmtExtraPart = (ep) => {
                const bVal = Number(ep?.bonus) || 0;
                const amt = ep?.dice
                  ? `${ep.dice}${bVal > 0 ? `+${bVal}` : (bVal < 0 ? `${bVal}` : '')}`
                  : (bVal !== 0 ? `${bVal > 0 ? '+' : ''}${bVal}` : '');
                const lbl = ep?.type && !/^(slashing|piercing|bludgeoning|untyped)$/i.test(String(ep.type))
                  ? ep.type
                  : (ep?.source || ep?.type || 'Extra');
                return amt ? `${amt} (${lbl})` : '';
              };
              const extraTxt = rolledExtra.map(fmtExtraPart).filter(Boolean).join(' + ');
              if (extraTxt) extraDiceStr += ' + ' + extraTxt;
            }

            const flatDmg = evalRes.netFlatDamage;
            const flatStr = flatDmg !== 0 ? (flatDmg > 0 ? `+${flatDmg}` : `${flatDmg}`) : '';
            const dmgStr = `${evalRes.baseDice}${flatStr}${extraDiceStr}`;
            const critRange = evalRes.critMin === 20 ? '20' : `${evalRes.critMin}-20`;
            const critStr = `${critRange} / x${evalRes.critMult}`;

            let dmgType = evalRes.damageType || (at === 'bullet' ? 'Bludgeoning' : 'Piercing');

            return {
              dmgStr,
              critStr,
              dmgType,
              finesseMod: evalRes.attackStatMod,
              isFinesse: false,
              isWeapon: true,
              hasExtraMods: flatDmg !== 0 || extraDiceStr !== '' || activeRangedMods.length > 0 || rolledExtra.length > 0,
              situationalDamageParts: evalRes.situationalDamageParts || [],
              riderWeaponKey: riderWepKey,
              keen: !!wep.keen,
              enhancementBonus: Number(wep.enhancementBonus) || 0
            };
          } catch (e) {
            console.warn('Ranged evaluateWeaponAttack error:', e);
          }
        }
      }

      if (typeof RuleEngine !== 'undefined' && RuleEngine.evaluateWeaponAttack) {
        try {
          const paVal = Number(character.tactical?.powerAttack) || 0;
          const flanking = !!(character.tactical?.flanking);
          const charge = !!(character.tactical?.charge);
          const hg = character.tactical?.higherGround ?? false;
          const activeMods = (character.tacticalRiders || []).filter(m => m && m.active);
          const nonChainMods = activeMods.filter(m => {
        if (!m || !m.name) return false;
        if (m.name.includes('TWF') || m.name.includes('Two-Weapon') || m.name.includes('Flurry')) return false;
        if (m.combatScope === 'ranged' || m.scope === 'Ranged Only') return false;
        return true;
      });

          const riderWepKey = getRiderWeaponKey(wep, wepName, isOffHand);
          const _paUiAdapter = (typeof SheetRulesetUI !== 'undefined' && typeof SheetRulesetUI.getActive === 'function')
            ? SheetRulesetUI.getActive(character)
            : null;
          const _effPaVal = isOffHand
            ? (_paUiAdapter && typeof _paUiAdapter.resolveOffHandPowerAttack === 'function' ? _paUiAdapter.resolveOffHandPowerAttack(paVal) : 0)
            : paVal;
          const evalRes = RuleEngine.evaluateWeaponAttack(character, wep, {
            grip: isOffHand ? 'Off-Hand' : grip,
            powerAttack: _effPaVal,
            flanking,
            charge,
            higherGround: hg,
            activeStance: character.activeStance || 'None',
            customModifiers: nonChainMods,
            activeRiders: getSessionActiveRiders(riderWepKey)
          });

          const activeDiceMods = activeMods.map(m => ({ m, roll: getRiderRollBlock(m) })).filter(x => x.roll && x.roll.dice);
          const activeModKeys = new Set(activeDiceMods.map(x => String(x.m?.name || '').toLowerCase().trim()).filter(Boolean));
          const hasSneakMod = activeDiceMods.some(x => {
            const n = String(x.m?.name || '').toLowerCase();
            return n.includes('sneak') || n.includes('skirmish');
          });
          let extraDiceStr = '';
          if (activeDiceMods.length > 0) {
            extraDiceStr = ' + ' + activeDiceMods.map(x => `${x.roll.dice}${x.m?.name ? ` (${x.m.name})` : ''}`).join(' + ');
          }
          // Single-source engine pipeline: always-on extraDamageParts + toggled activeSituationalDamageParts (deduped against activeMods)
          const rolledExtra = [
            ...(Array.isArray(evalRes.extraDamageParts) ? evalRes.extraDamageParts : []),
            ...(Array.isArray(evalRes.activeSituationalDamageParts) ? evalRes.activeSituationalDamageParts : [])
          ].filter(ep => {
            const srcLow = String(ep?.source || '').toLowerCase().trim();
            if (srcLow && activeModKeys.has(srcLow)) return false;
            if (hasSneakMod && ep?.entryId === 'cab-sneak-attack') return false;
            return true;
          });
          if (rolledExtra.length > 0) {
            const fmtExtraPart = (ep) => {
              const bVal = Number(ep?.bonus) || 0;
              const amt = ep?.dice
                ? `${ep.dice}${bVal > 0 ? `+${bVal}` : (bVal < 0 ? `${bVal}` : '')}`
                : (bVal !== 0 ? `${bVal > 0 ? '+' : ''}${bVal}` : '');
              const lbl = ep?.type && !/^(slashing|piercing|bludgeoning|untyped)$/i.test(String(ep.type))
                ? ep.type
                : (ep?.source || ep?.type || 'Extra');
              return amt ? `${amt} (${lbl})` : '';
            };
            const extraTxt = rolledExtra.map(fmtExtraPart).filter(Boolean).join(' + ');
            if (extraTxt) extraDiceStr += ' + ' + extraTxt;
          }

          const flatDmg = evalRes.netFlatDamage;
          let basePart = `${evalRes.baseDice}${flatDmg >= 0 ? '+' : ''}${flatDmg}`;
          if (evalRes.chargeMultiplier > 1) {
            basePart += ` (Charge: x${evalRes.chargeMultiplier})`;
          }
          const dmgStr = `${basePart}${extraDiceStr}`;
          const critRange = evalRes.critMin === 20 ? '20' : `${evalRes.critMin}-20`;
          const critStr = `${critRange} / x${evalRes.critMult}`;

          let dmgType = evalRes.damageType || 'Piercing';

          const hasExtraMods = (paVal > 0 && !isOffHand) || activeDiceMods.length > 0 || rolledExtra.length > 0 || nonChainMods.some(m => getRiderStatBonus(m, 'damage') !== 0);

          return {
            dmgStr,
            critStr,
            dmgType,
            finesseMod: evalRes.attackStatMod,
            isFinesse: evalRes.attackStatName && evalRes.attackStatName.includes('Weapon Finesse'),
            isWeapon: true,
            hasExtraMods,
            situationalDamageParts: evalRes.situationalDamageParts || [],
            riderWeaponKey: riderWepKey,
            keen: !!wep.keen,
            enhancementBonus: Number(wep.enhancementBonus) || 0
          };
        } catch (e) {
          console.warn('getWeaponCombatDisplayStats error:', e);
        }
      }

      return {
        dmgStr: wep?.dice || '1d6',
        critStr: '20 / x2',
        dmgType: 'Physical',
        isWeapon: true
      };
    }

    function getCharacterSpecialAttackAbilities(char) {
      if (!char) return [];
      if (typeof CharStore !== 'undefined' && typeof CharStore.getSheet === 'function') {
        const storeDoc = typeof CharStore.getDoc === 'function' ? CharStore.getDoc() : null;
        if (!storeDoc || char === storeDoc) {
          const derived = CharStore.getSheet();
          if (derived && derived.combat && Array.isArray(derived.combat.specialAttacks)) {
            return derived.combat.specialAttacks;
          }
        }
      }
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.deriveSpecialAttacks === 'function') {
        const dbList = (typeof masterDb !== 'undefined' && Array.isArray(masterDb) && masterDb.length > 0)
          ? masterDb
          : (Array.isArray(char.customDb) ? char.customDb : []);
        return RuleEngine.deriveSpecialAttacks(char, char.legoEvaluation, dbList);
      }
      return [];
    }
    window.getCharacterSpecialAttackAbilities = getCharacterSpecialAttackAbilities;

    // Utility and healing sub-powers (the "Abilities" section of the Activated Abilities & Items card).
    function getCharacterActivatedAbilities(char) {
      if (!char) return [];
      if (typeof CharStore !== 'undefined' && typeof CharStore.getSheet === 'function') {
        const storeDoc = typeof CharStore.getDoc === 'function' ? CharStore.getDoc() : null;
        if (!storeDoc || char === storeDoc) {
          const derived = CharStore.getSheet();
          if (derived && derived.combat && Array.isArray(derived.combat.activatedAbilities)) {
            return derived.combat.activatedAbilities;
          }
        }
      }
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.deriveActivatedAbilities === 'function') {
        const dbList = (typeof masterDb !== 'undefined' && Array.isArray(masterDb) && masterDb.length > 0)
          ? masterDb
          : (Array.isArray(char.customDb) ? char.customDb : []);
        return RuleEngine.deriveActivatedAbilities(char, char.legoEvaluation, dbList);
      }
      return [];
    }

    // Attack cards plus ability cards: key lookups (roll / recharge / ready / quick search) span both lists.
    function getCharacterAllSpecialCards(char) {
      return getCharacterSpecialAttackAbilities(char).concat(getCharacterActivatedAbilities(char));
    }

    function renderSpecialAttackAbilityCardsHtml(char, list) {
      const abilities = Array.isArray(list) ? list : getCharacterSpecialAttackAbilities(char);
      if (!abilities || abilities.length === 0) return '';

      const curRound = Number(char.tactical?.round || char.encounterRound) || 1;
      const esc = (str) => String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

      return abilities.map(ab => {
        const cdEntry = char.tactical?.abilityCooldowns?.[ab.key];
        const readyRoundFromTactical = (cdEntry && typeof cdEntry === 'object') ? Number(cdEntry.readyRound || 0) : Number(cdEntry || 0);
        const remFromTactical = Math.max(0, readyRoundFromTactical - curRound);
        const remainingRounds = ab.cooldownRemaining !== undefined ? Math.max(remFromTactical, Number(ab.cooldownRemaining) || 0) : remFromTactical;
        const readyRound = readyRoundFromTactical > curRound ? readyRoundFromTactical : (remainingRounds > 0 ? curRound + remainingRounds : 0);
        const isOnCooldown = remainingRounds > 0;

        // RuleEngine.deriveSpecialAttacks resolves the V3 roll blocks into dmgFormula / dmgType (bonus included).
        const dmgFormula = String(ab.dmgFormula || ab.dice || '1d6');
        const dmgType = ab.dmgType || 'Damage';

        let dcBadgeHtml = '';
        let dcSummaryStr = '';
        if (ab.save || ab.dcFormula) {
          const dcEval = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateAbilitySaveDc === 'function')
            ? RuleEngine.evaluateAbilitySaveDc({ dcFormula: ab.dcFormula, benefit: ab.benefit, spellLevel: ab.spellLevel }, char)
            : null;
          if (dcEval) {
            dcBadgeHtml = `<span class="text-[10px] font-black px-1.5 rounded bg-amber-500/25 text-amber-200 border border-amber-500/50">🛡️ ${esc(ab.save || 'Save')} DC ${dcEval.dc}</span>`;
            dcSummaryStr = `${ab.save || 'Save'} DC ${dcEval.dc} [${dcEval.breakdown}]`;
          } else if (ab.save) {
            dcBadgeHtml = `<span class="text-[10px] font-bold px-1.5 rounded bg-amber-500/20 text-amber-200 border border-amber-500/40">🛡️ ${esc(ab.save)}</span>`;
            dcSummaryStr = ab.save;
          }
        }

        const safeKeyAttr = esc(ab.key);
        const isUtility = Boolean(ab.utility);
        const isExhausted = Boolean(ab.isExhausted);
        const usesBadgeHtml = (ab.usesMax || (ab.itemChargeRef && ab.usesLeft !== null))
          ? `<span class="text-[10px] font-black px-1.5 rounded ${isExhausted ? 'text-rose-300 border border-rose-500/60' : 'text-sky-200 border border-sky-500/50'}">${isExhausted ? 'USED UP' : (ab.itemChargeRef ? (ab.usesMax ? `${ab.usesLeft}/${ab.usesMax} CHARGES` : `${ab.usesLeft} ${ab.usesLeft === 1 ? 'CHARGE' : 'CHARGES'}`) : `${ab.usesLeft}/${ab.usesMax} ${ab.usageMode === 'charges' ? 'CHARGES' : (ab.usageMode === 'perEncounter' ? 'PER ENCOUNTER' : (ab.usageMode === 'perHour' ? 'PER HOUR' : 'PER DAY'))}`)}</span>`
          : (ab.usageText && !ab.rechargeDice ? `<span class="text-[10px] font-bold px-1.5 rounded text-sky-200 border border-sky-500/50">${esc(ab.usageText)}</span>` : '');
        const dv = ab.delivery || {};
        const sgnNum = (n) => (Number(n) >= 0 ? `+${Number(n)}` : `${Number(n)}`);
        const deliveryBadgesHtml = [
          dv.isBreath ? '<span class="text-[10px] font-bold px-1.5 rounded bg-amber-500/20 text-amber-200 border border-amber-500/40">🐉 Breath Weapon</span>' : '',
          dv.attackKind ? `<span class="text-[10px] font-bold px-1.5 rounded bg-rose-950/70 text-rose-300 border border-rose-500/50" title="${esc(dv.toHitBreakdown)}">🎯 ${esc(dv.attackLabel)} ${sgnNum(dv.toHit)} vs ${esc(dv.vsAc)}</span>` : '',
          dv.shape ? `<span class="text-[10px] font-bold px-1.5 rounded bg-sky-950/70 text-sky-300 border border-sky-500/50" title="${esc(dv.areaLabel)}">📐 ${esc([dv.areaSize, dv.shape].filter(Boolean).join(' '))}${dv.areaMode ? ` (${esc(dv.areaMode)})` : ''}</span>`
            : (dv.areaLabel && !(dv.isRay && /^rays?$/i.test(dv.areaLabel)) ? `<span class="text-[10px] font-bold px-1.5 rounded bg-sky-950/70 text-sky-300 border border-sky-500/50">📐 ${esc(dv.areaLabel)}</span>` : ''),
          dv.rangeLabel ? `<span class="text-[10px] font-bold px-1.5 rounded bg-sky-950/70 text-sky-300 border border-sky-500/50">📏 ${esc(dv.rangeLabel)}</span>` : ''
        ].filter(Boolean).join('');
        const hasDeliveryInfo = Boolean(ab.delivery);
        const isHealing = Boolean(ab.healing);
        const healFormula = String(ab.healFormula || '');
        const firstRowHtml = isUtility
          ? `<span class="text-slate-400 font-sans text-[10px] uppercase tracking-wider">Effect:</span>
              <span class="font-sans text-slate-200 text-[10px]">${esc(ab.summary || 'See ability description')}</span>`
          : isHealing
          ? `<span class="text-slate-400 font-sans text-[10px] uppercase tracking-wider">Healing:</span>
              <span class="font-bold text-emerald-300">${esc(healFormula)} HP</span>
              ${dcSummaryStr ? `<span class="text-slate-600">•</span><span class="text-amber-200/90 text-[10px]">${esc(dcSummaryStr)}</span>` : ''}`
          : `<span class="text-slate-400 font-sans text-[10px] uppercase tracking-wider">Damage:</span>
              <span class="font-bold text-amber-300">${esc(dmgFormula)} ${esc(dmgType)}</span>
              ${dcSummaryStr ? `<span class="text-slate-600">•</span><span class="text-amber-200/90 text-[10px]">${esc(dcSummaryStr)}</span>` : ''}`;

        const titleAttr = ab.sourceLabel ? (ab.name + ' (' + ab.sourceLabel + ')') : ab.name;
        return `
        <!-- SPECIAL ATTACK / BREATH WEAPON CARD -->
        <div data-action="combat:special-attack-roll" data-ability-key="${safeKeyAttr}" class="p-2.5 rounded-xl border transition-all cursor-pointer select-none flex items-center justify-between gap-2 ${isOnCooldown ? 'bg-gradient-to-r to-slate-900/90 border-purple-500/60 text-purple-200 shadow-md' : 'bg-gradient-to-r to-slate-900/90 border-emerald-500/80 text-emerald-100 shadow-md shadow-emerald-950/40 ring-1 ring-emerald-500/30 hover:border-emerald-400'}">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-xs">${isOnCooldown ? '⏳' : (isUtility ? '✨' : (isHealing ? '💚' : '🔥'))}</span>
              <span class="text-xs font-black truncate text-white" title="${esc(titleAttr)}">${esc(ab.name)}</span>
              ${ab.isMultiPowerItem && ab.sourceLabel ? `<span class="text-[10px] text-slate-400 font-medium truncate">(${esc(ab.sourceLabel)})</span>` : ''}
              ${isOnCooldown
                ? `<span class="text-[10px] font-black px-1.5 rounded text-purple-200 border border-purple-400/60">⏳ COOLDOWN: ${remainingRounds} ${remainingRounds === 1 ? 'ROUND' : 'ROUNDS'} LEFT (R${readyRound})</span>`
                : (isExhausted
                  ? `<span class="text-[10px] font-black px-1.5 rounded text-rose-300 border border-rose-500/60">DEPLETED</span>`
                  : `<span class="text-[10px] font-black px-1.5 rounded text-emerald-300 border border-emerald-500/50">READY</span>`)
              }
              ${usesBadgeHtml}
              ${dcBadgeHtml}
              ${hasDeliveryInfo ? deliveryBadgesHtml : (ab.range ? `<span class="text-[10px] font-bold px-1.5 rounded bg-sky-950/70 text-sky-300 border border-sky-500/50">📏 ${esc(ab.range)}</span>` : '')}
            </div>
            <!-- Row 1: Damage & Save Breakdown -->
            <div class="text-[10px] font-mono mt-0.5 flex items-center gap-1.5 flex-wrap">
              ${firstRowHtml}
            </div>
            <!-- Row 2: Action & Recharge -->
            <div class="text-[10px] font-mono flex items-center gap-1.5 flex-wrap">
              <span class="text-slate-500 font-sans uppercase text-[10px] tracking-wider">Action:</span>
              <span class="text-slate-300 font-semibold">${esc(ab.action || 'Standard Action')}</span>
              ${ab.recharge ? `<span class="text-slate-600">•</span><span class="text-purple-300">⏳ Recharge: ${esc(ab.recharge)}</span>` : ''}
            </div>
          </div>
          <div class="shrink-0 flex items-center gap-1.5">
            ${isOnCooldown ? `
              <button type="button" data-action="combat:special-attack-ready" data-ability-key="${safeKeyAttr}" class="text-[10px] font-bold px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-purple-200 border border-purple-500/50 transition cursor-pointer" title="Clear round cooldown and mark Ready">
                ↺ Ready
              </button>
            ` : ((ab.usesMax > 0 && ab.usesUsed > 0 && !ab.itemChargeRef) ? `
              <button type="button" data-action="combat:power-uses-reset" data-ability-key="${safeKeyAttr}" class="text-[10px] font-bold px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-200 border border-sky-500/50 transition cursor-pointer" title="Manual / GM reset of spent uses">
                ↺ Reset
              </button>
            ` : '')}
            <button type="button" data-action="combat:special-attack-roll" data-ability-key="${safeKeyAttr}" ${isExhausted ? 'disabled' : ''} class="text-[10px] font-black px-2.5 py-1.5 rounded-lg ${isExhausted ? 'bg-slate-800 text-slate-500 cursor-not-allowed opacity-60' : (isOnCooldown ? 'bg-purple-600 hover:bg-purple-500 text-white cursor-pointer' : 'bg-emerald-500 text-slate-950 cursor-pointer')} shadow transition active:scale-95 flex items-center gap-1">
              <span>${(ab.category === 'spell' || ab.attachedSpellId) ? '🔮' : (isUtility ? '✨' : (isHealing ? '💚' : '🔥'))}</span>
              <span>${isExhausted ? 'Depleted' : ((ab.category === 'spell' || ab.attachedSpellId) ? 'Cast' : (isUtility ? 'Use' : (isHealing ? `Roll ${esc(healFormula)} Healing` : `Roll ${esc(dmgFormula)}`)))}</span>
            </button>
          </div>
        </div>
        `;
      }).join('');
    }
    window.renderSpecialAttackAbilityCardsHtml = renderSpecialAttackAbilityCardsHtml;

    function buildSpecialAttackDispatchPayload(ab, waitRounds = 0) {
      return {
        abilityKey: ab.key,
        name: ab.name,
        cooldownRounds: Number(waitRounds) || 0,
        actionType: ab.actionType || ab.action || 'standard',
        resourceId: ab.resourceId || null,
        usageMode: ab.usageMode || '',
        usesMax: ab.usesMax || 0,
        itemChargeRef: ab.itemChargeRef || null,
        activateMode: (ab.isToggleableBuff && ab.modeEntryId && ab.modeId)
          ? { entryId: ab.modeEntryId, modeId: ab.modeId }
          : null
      };
    }

    function dischargeActivePowersForRoll(rollKind, subKeyOrCtx = '') {
      const activeDoc = (window.CharStore && typeof window.CharStore.getDoc === 'function' && window.CharStore.getDoc()) || character;
      const modes = activeDoc && activeDoc.activeModes && typeof activeDoc.activeModes === 'object' ? activeDoc.activeModes : null;
      if (!modes) return [];
      const keys = Object.keys(modes);
      if (!keys.some(k => k.includes('::pw:'))) return [];
      if (typeof RuleEngine === 'undefined' || typeof RuleEngine.findDischargeableModesForRoll !== 'function') return [];
      const ctxArg = (subKeyOrCtx && typeof subKeyOrCtx === 'object')
        ? Object.assign({ kind: rollKind }, subKeyOrCtx)
        : { kind: rollKind, subKey: String(subKeyOrCtx || '') };
      const matches = RuleEngine.findDischargeableModesForRoll(activeDoc, ctxArg);
      if (!matches || matches.length === 0) return [];
      const modeKeys = matches.map(m => m.modeKey);
      if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
        if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
          window.CharStore._syncExternalCharacterRef(character);
        }
        window.CharStore.dispatch({
          type: 'combat/dischargeModes',
          label: `Discharge: ${matches.map(m => m.name).join(', ')}`,
          payload: { modeKeys, kind: rollKind, subKey: ctxArg.subKey || ctxArg.powerId || ctxArg.name || '' },
          meta: { label: `Discharge: ${matches.map(m => m.name).join(', ')}`, cloudSync: false }
        });
      } else {
        modeKeys.forEach(k => { delete activeDoc.activeModes[k]; });
      }
      if (typeof patchCockpitDOM === 'function') patchCockpitDOM();
      return matches;
    }

    function resetPowerUsesManual(abilityKey) {
      if (!character || !abilityKey) return;
      if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
        window.CharStore._syncExternalCharacterRef(character);
      }
      window.CharStore.dispatch({
        type: 'combat/powerUsesReset',
        label: `Reset Uses: ${abilityKey}`,
        payload: { abilityKey },
        meta: { label: `Reset Uses: ${abilityKey}`, cloudSync: false }
      });
      renderWeaponSetsUI();
      if (typeof renderCockpitConsumables === 'function') renderCockpitConsumables();
      if (typeof showDiceTopToast === 'function') {
        showDiceTopToast({ icon: '↺', title: 'Uses Reset', breakdown: 'Ability uses restored to full.', total: 'Ready' }, { stack: true });
      }
    }

    function executeUtilityPowerUse(ab) {
      let waitRounds = 0;
      let rechargeNote = '';
      if (ab.rechargeDice && typeof parseAndRollDiceFormula === 'function') {
        const parsedRecharge = parseAndRollDiceFormula(ab.rechargeDice);
        if (parsedRecharge) {
          const curRound = Number(character.tactical?.round || character.encounterRound) || 1;
          waitRounds = Math.max(1, parsedRecharge.grandTotal);
          rechargeNote = `Recharge (${ab.rechargeDice}): ${waitRounds} rounds (Ready R${curRound + waitRounds})`;
        }
      }
      if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
        window.CharStore._syncExternalCharacterRef(character);
      }
      window.CharStore.dispatch({
        type: 'combat/specialAttackRoll',
        label: `Use Ability: ${ab.name}`,
        payload: buildSpecialAttackDispatchPayload(ab, waitRounds),
        meta: { label: `Use Ability: ${ab.name}`, cloudSync: false }
      });
      const out = typeof window.CharStore.getLastOutcome === 'function' ? window.CharStore.getLastOutcome() : null;
      if (out && (out.status === 'uses_exhausted' || out.status === 'charge_source_missing')) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({ icon: '⚠️', title: 'No Charges Left', breakdown: `${ab.name} has no charges/uses remaining.`, total: '0 left' }, { stack: true });
        }
        if (!_isCalmCombatOwned()) renderWeaponSetsUI();
        return;
      }
      if (ab.isToggleableBuff && ab.modeEntryId && ab.modeId) {
        if (typeof patchCockpitDOM === 'function') patchCockpitDOM();
      }
      if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
      if (!_isCalmCombatOwned()) renderWeaponSetsUI();
      const usesNote = ab.usesMax ? `${Math.max(0, (ab.usesLeft || 0) - 1)}/${ab.usesMax} left` : '';
      // Slotless attached-spell (SLA / Psi-like) cast flow: reuse existing touch attack & Save DC pipelines (zero slot accounting)
      let slaTouchNote = '';
      let slaDcNote = '';
      const isAttachedSpell = Boolean(ab.category === 'spell' || ab.attachedSpellId);
      if (isAttachedSpell) {
        const dv = ab.delivery || {};
        if (dv.attackKind && typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateTouchAttack === 'function') {
          const touchEval = RuleEngine.evaluateTouchAttack(character, { attackKind: dv.attackKind, name: ab.name });
          if (touchEval && Number.isFinite(Number(touchEval.total))) {
            const d20 = Math.floor(Math.random() * 20) + 1;
            const tot = d20 + Number(touchEval.total);
            const sg = Number(touchEval.total) >= 0 ? '+' : '-';
            slaTouchNote = `🎯 ${dv.attackLabel || 'Touch Attack'}: d20 [${d20}] ${sg} ${Math.abs(Number(touchEval.total))} = ${tot} vs ${dv.vsAc || 'Touch AC'}`;
          }
        }
        if (ab.save || ab.dcFormula) {
          const dcEval = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateAbilitySaveDc === 'function')
            ? RuleEngine.evaluateAbilitySaveDc({ dcFormula: ab.dcFormula, benefit: ab.benefit, spellLevel: ab.spellLevel }, character)
            : null;
          if (dcEval) slaDcNote = `🛡️ ${ab.save || 'Save'} DC ${dcEval.dc} [${dcEval.breakdown}]`;
          else if (ab.save) slaDcNote = `🛡️ ${ab.save}`;
        }
      }
      const breakdown = [slaTouchNote, slaDcNote, ab.summary, ab.action, rechargeNote, usesNote].filter(Boolean).join(' • ');
      // Healing powers also roll their heal dice (no attack roll, no save).
      let healTotal = null;
      let healNote = '';
      if (ab.healing && ab.healFormula && typeof parseAndRollDiceFormula === 'function') {
        const parsedHeal = parseAndRollDiceFormula(ab.healFormula);
        if (parsedHeal) {
          healTotal = parsedHeal.grandTotal;
          const healRolls = parsedHeal.diceGroups.map(g => `${g.notation}: [${g.rolls.join(', ')}]`).join(' • ');
          const healMod = parsedHeal.modifiers.reduce((a, b) => a + b, 0);
          healNote = `${healRolls}${healMod ? ` ${healMod >= 0 ? '+' : ''}${healMod}` : ''} Healing`;
          if (healTotal > 0 && window.CharStore && typeof window.CharStore.dispatch === 'function') {
            window.CharStore.dispatch({
              type: 'hud/adjustHp',
              payload: { mode: 'heal', amount: healTotal },
              meta: { label: `${ab.name} Heal (+${healTotal})`, cloudSync: false }
            });
          }
        }
      }
      const activeDurationNote = (ab.isToggleableBuff && !isAttachedSpell && healTotal === null)
        ? (ab.duration ? `Active (${ab.duration})` : 'Active')
        : '';
      const fullBreakdown = [healNote, activeDurationNote, breakdown].filter(Boolean).join(' • ');
      const icon = isAttachedSpell ? '🔮' : (healTotal !== null ? '💚' : '✨');
      const actionBadge = isAttachedSpell ? 'Cast' : (ab.isToggleableBuff ? 'Active' : 'Used');
      if (typeof addDiceHistoryEntry === 'function') {
        addDiceHistoryEntry(healTotal !== null
          ? { icon, title: `${ab.name} (Healing)`, formula: ab.healFormula, total: healTotal, breakdown: fullBreakdown }
          : { icon, title: `${ab.name}${isAttachedSpell ? ' (SLA)' : ''}`, formula: actionBadge, total: actionBadge, breakdown: fullBreakdown });
      } else if (typeof showDiceTopToast === 'function') {
        showDiceTopToast({ icon, title: ab.name, breakdown: fullBreakdown, total: healTotal !== null ? `${healTotal} HP` : actionBadge }, { stack: true });
      }
      if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
        window.Sheet.results.publish({
          kind: healTotal !== null ? 'heal' : 'utility',
          title: `${ab.name}${isAttachedSpell ? ' (SLA)' : ''}`,
          summary: healTotal !== null ? `+${healTotal} HP` : actionBadge,
          total: healTotal !== null ? `${healTotal} HP` : actionBadge,
          formula: healTotal !== null ? ab.healFormula : actionBadge,
          breakdown: fullBreakdown
        });
      }
    }

    function executeSpecialAttackAbilityRoll(abilityKey) {
      const activeDoc = (window.CharStore && typeof window.CharStore.getDoc === 'function' && window.CharStore.getDoc()) || character;
      if (!activeDoc) return;
      const abilities = getCharacterAllSpecialCards(activeDoc);
      const ab = (typeof abilityKey === 'number' && !isNaN(abilityKey))
        ? abilities[abilityKey]
        : abilities.find(a => a.key === abilityKey || a.name.toLowerCase() === String(abilityKey || '').toLowerCase());
      if (!ab) return;
      if (ab.isToggleableBuff && ab.isActive && ab.modeEntryId) {
        if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
          window.CharStore._syncExternalCharacterRef(character);
        }
        window.CharStore.dispatch({
          type: 'combat/setActiveMode',
          label: `End: ${ab.name}`,
          payload: { entryId: ab.modeEntryId, modeId: null },
          meta: { label: `End: ${ab.name}`, cloudSync: false }
        });
        if (!_isCalmCombatOwned()) renderWeaponSetsUI();
        if (typeof patchCockpitDOM === 'function') patchCockpitDOM();
        const endSummary = [ab.summary, ab.duration ? `Duration: ${ab.duration}` : ''].filter(Boolean).join(' • ') || 'Buff ended';
        if (typeof addDiceHistoryEntry === 'function') {
          addDiceHistoryEntry({ icon: '✨', title: `${ab.name} (Ended)`, formula: 'Ended', total: 'Ended', breakdown: endSummary });
        } else if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({ icon: '✨', title: `${ab.name} Ended`, breakdown: endSummary, total: 'Off' }, { stack: true });
        }
        if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
          window.Sheet.results.publish({
            kind: 'utility',
            title: `${ab.name} (Ended)`,
            summary: 'Ended',
            total: 'Off',
            formula: 'Ended',
            breakdown: endSummary
          });
        }
        return;
      }
      if (ab.isOnCooldown) {
        if (typeof showDiceTopToast === 'function') {
          const left = Number(ab.cooldownRemaining) || 0;
          showDiceTopToast({
            icon: '⏳',
            title: 'Recharging',
            breakdown: `${ab.name} is recharging: ${left} ${left === 1 ? 'round' : 'rounds'} left${ab.readyRound ? ` (Ready R${ab.readyRound})` : ''}. Use ↺ Ready to override.`,
            total: `${left} left`
          }, { stack: true, toastId: 'special-attack-cooldown-toast' });
        }
        return;
      }

      window._lastCombatActivationUndo = {
        abilityKey: ab.key,
        spentActions: JSON.parse(JSON.stringify(character.tactical?.spentActions || {})),
        prevCooldown: character.tactical?.abilityCooldowns?.[ab.key] ? JSON.parse(JSON.stringify(character.tactical.abilityCooldowns[ab.key])) : null,
        prevPowerUse: character.powerUses?.[ab.key] ? JSON.parse(JSON.stringify(character.powerUses[ab.key])) : null,
        itemChargeRef: ab.itemChargeRef ? JSON.parse(JSON.stringify(ab.itemChargeRef)) : null
      };

      if (ab.isExhausted) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({ icon: '⚠️', title: 'No Uses Left', breakdown: `${ab.name}: all ${ab.usesMax} use(s) are spent. Rest to recover them.`, total: '0 left' }, { stack: true, toastId: 'power-uses-exhausted-toast' });
        }
        return;
      }
      if (ab.utility || ab.healing) {
        executeUtilityPowerUse(ab);
        return;
      }

      // RuleEngine.deriveSpecialAttacks resolves the V3 roll blocks into dmgFormula / dmgType (bonus included).
      const dmgFormula = String(ab.dmgFormula || ab.dice || '1d6');
      const dmgType = ab.dmgType || 'Damage';

      if (typeof parseAndRollDiceFormula !== 'function') {
        if (typeof executeStandardCustomFormula === 'function') executeStandardCustomFormula(dmgFormula);
        return;
      }

      const parsedDmg = parseAndRollDiceFormula(dmgFormula);
      if (!parsedDmg) return;

      const dv = ab.delivery || {};
      let atkNote = '';
      let atkD20 = null;
      if (dv.attackKind && Number.isFinite(Number(dv.toHit))) {
        atkD20 = Math.floor(Math.random() * 20) + 1;
        const atkTotal = atkD20 + Number(dv.toHit);
        const sg = Number(dv.toHit) >= 0 ? '+' : '-';
        atkNote = `🎯 ${dv.attackLabel}: d20 [${atkD20}] ${sg} ${Math.abs(Number(dv.toHit))} = ${atkTotal} vs ${dv.vsAc}${atkD20 === 20 ? ' (Natural 20: threat)' : (atkD20 === 1 ? ' (Natural 1: miss)' : '')}`;
      }
      const shapeNote = dv.shape ? `📐 ${[dv.areaSize, dv.shape].filter(Boolean).join(' ')}${dv.areaMode ? ` (${dv.areaMode})` : ''}` : '';
      const dmgBreakdownParts = parsedDmg.diceGroups.map(g => `${g.notation}: [${g.rolls.join(', ')}]`);
      if (parsedDmg.modifiers.length > 0) {
        const modSum = parsedDmg.modifiers.reduce((a, b) => a + b, 0);
        if (modSum !== 0) dmgBreakdownParts.push(`${modSum >= 0 ? '+' : ''}${modSum}`);
      }

      // Evaluate live Save DC if present
      let dcNote = '';
      if (ab.save || ab.dcFormula) {
        const dcEval = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateAbilitySaveDc === 'function')
          ? RuleEngine.evaluateAbilitySaveDc({ dcFormula: ab.dcFormula, benefit: ab.benefit, spellLevel: ab.spellLevel }, character)
          : null;
        if (dcEval) {
          dcNote = `🛡️ ${ab.save || 'Save'} DC ${dcEval.dc} [${dcEval.breakdown}]`;
        } else if (ab.save) {
          dcNote = `🛡️ ${ab.save}`;
        }
      }

      // Roll Recharge Dice if present
      let rechargeNote = '';
      let parsedRecharge = null;
      let waitRounds = 0;
      if (ab.rechargeDice) {
        parsedRecharge = parseAndRollDiceFormula(ab.rechargeDice);
        if (parsedRecharge) {
          const curRound = Number(character.tactical?.round || character.encounterRound) || 1;
          waitRounds = Math.max(1, parsedRecharge.grandTotal);
          const readyRound = curRound + waitRounds;
          const rRolls = parsedRecharge.diceGroups.map(g => `[${g.rolls.join(', ')}]`).join('');
          rechargeNote = `⏳ Recharge (${ab.rechargeDice} = ${rRolls}): ${waitRounds} rounds (Ready R${readyRound})`;
        }
      }

      // Dispatch atomic 'combat/specialAttackRoll' via CharStore
      const actType = ab.actionType || ab.action || 'standard';
      if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
        window.CharStore._syncExternalCharacterRef(character);
      }
      window.CharStore.dispatch({
        type: 'combat/specialAttackRoll',
        label: `Special Attack: ${ab.name}`,
        payload: buildSpecialAttackDispatchPayload(ab, waitRounds),
        meta: { label: `Special Attack: ${ab.name}`, cloudSync: false }
      });
      const out = typeof window.CharStore.getLastOutcome === 'function' ? window.CharStore.getLastOutcome() : null;
      if (out && (out.status === 'uses_exhausted' || out.status === 'charge_source_missing' || out.status === 'on_cooldown')) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: out.status === 'on_cooldown' ? '⏳' : '⚠️',
            title: out.status === 'on_cooldown' ? 'Recharging' : 'No Charges Left',
            breakdown: out.status === 'on_cooldown'
              ? `${ab.name} is still recharging (${out.roundsLeft || 1} round(s) left).`
              : `${ab.name} has no charges/uses remaining.`,
            total: out.status === 'on_cooldown' ? `${out.roundsLeft || 1} left` : '0 left'
          }, { stack: true });
        }
        if (!_isCalmCombatOwned()) renderWeaponSetsUI();
        return;
      }
      if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
      if (out && out.actionOutcome && out.actionOutcome.alreadySpent && typeof showDiceTopToast === 'function') {
        showDiceTopToast({
          icon: '⚠️',
          title: 'Extra Action Used',
          breakdown: `${out.actionOutcome.spentLabel || 'Action'} was already spent in Round ${out.actionOutcome.round || 1} • ${ab.name}.`,
          total: 'Extra Action'
        }, { stack: true, toastId: 'action-economy-overuse-toast' });
      }
      if (!_isCalmCombatOwned()) renderWeaponSetsUI();

      const dischargedSpec = dischargeActivePowersForRoll('special', {
        id: ab.id,
        powerId: ab.powerId,
        entryId: ab.entryId,
        name: ab.name,
        hasAttack: Boolean(dv.attackKind),
        excludeModeKey: ab.modeEntryId || ''
      });
      const dischargedSpecNote = dischargedSpec.length > 0 ? `✨ Discharged: ${dischargedSpec.map(m => m.name).join(', ')}` : '';

      const dice3dList = [];
      parsedDmg.diceGroups.forEach(g => {
        if ([4, 6, 8, 10, 12, 20, 100].includes(g.sides)) {
          g.rolls.forEach(r => {
            if (dice3dList.length < 6) dice3dList.push({ type: 'd' + g.sides, value: r });
          });
        }
      });
      if (parsedRecharge) {
        parsedRecharge.diceGroups.forEach(g => {
          if ([4, 6, 8, 10, 12, 20, 100].includes(g.sides)) {
            g.rolls.forEach(r => {
              if (dice3dList.length < 6) dice3dList.push({ type: 'd' + g.sides, value: r });
            });
          }
        });
      }

      const fullBreakdown = [
        atkNote,
        `${dmgBreakdownParts.join(' • ')} ${dmgType}`,
        shapeNote,
        dcNote,
        rechargeNote,
        dischargedSpecNote
      ].filter(Boolean).join(' • ');
      if (atkD20 !== null) dice3dList.unshift({ type: 'd20', value: atkD20 });
      if (dice3dList.length > 6) dice3dList.length = 6;

      const isSpecialCrit = atkD20 === 20;
      const onDone = () => {
        if (typeof addDiceHistoryEntry === 'function') {
          addDiceHistoryEntry({
            icon: '🔥',
            title: `${ab.name} (${dmgType})`,
            formula: dmgFormula,
            breakdown: fullBreakdown,
            total: parsedDmg.grandTotal,
            isCrit: isSpecialCrit,
            critDamage: null,
            critInfo: [atkNote, dcNote, rechargeNote].filter(Boolean).join(' • ')
          });
        } else if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: '🔥',
            title: `${ab.name} — ${dmgFormula} ${dmgType}`,
            breakdown: fullBreakdown,
            total: `${parsedDmg.grandTotal} ${dmgType}`
          });
        }
        if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
          window.Sheet.results.publish({
            kind: 'special',
            title: `${ab.name} (${dmgType})`,
            summary: `${parsedDmg.grandTotal} ${dmgType}`,
            total: String(parsedDmg.grandTotal),
            isCrit: isSpecialCrit,
            formula: dmgFormula,
            breakdown: fullBreakdown
          });
        }
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function' && dice3dList.length > 0) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: '🔥',
            title: `${ab.name} (${dmgFormula} ${dmgType})`,
            breakdown: `Rolling ${dmgFormula}${ab.rechargeDice ? ' + Recharge ' + ab.rechargeDice : ''}...`,
            total: '...'
          }, { toastId: 'dice-roll-active-toast', autoDismiss: false });
        }
        try {
          Dice3D.roll(dice3dList, onDone);
        } catch (e) {
          onDone();
        }
      } else {
        onDone();
      }
    }
    window.executeSpecialAttackAbilityRoll = executeSpecialAttackAbilityRoll;

    function rollSpecialAttackCooldownOnly(abilityKey) {
      if (!character) return;
      const abilities = getCharacterAllSpecialCards(character);
      const ab = (typeof abilityKey === 'number' && !isNaN(abilityKey))
        ? abilities[abilityKey]
        : abilities.find(a => a.key === abilityKey || a.name.toLowerCase() === String(abilityKey || '').toLowerCase());
      if (!ab || !ab.rechargeDice || typeof parseAndRollDiceFormula !== 'function') return;

      const parsed = parseAndRollDiceFormula(ab.rechargeDice);
      if (!parsed) return;
      const waitRounds = Math.max(1, parsed.grandTotal);

      if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
        window.CharStore._syncExternalCharacterRef(character);
      }
      window.CharStore.dispatch({
        type: 'combat/specialAttackRecharge',
        label: `Roll Recharge: ${ab.name}`,
        payload: {
          abilityKey: ab.key,
          name: ab.name,
          cooldownRounds: waitRounds,
          resourceId: ab.resourceId || null
        },
        meta: { label: `Roll Recharge: ${ab.name}`, cloudSync: false }
      });
      renderWeaponSetsUI();

      if (typeof window.rollAbilityTacticalDice === 'function') {
        window.rollAbilityTacticalDice(ab.rechargeDice, `${ab.name} — Recharge Cooldown`, 'recharge');
      }
    }
    window.rollSpecialAttackCooldownOnly = rollSpecialAttackCooldownOnly;

    function resetSpecialAttackCooldown(abilityKey) {
      if (!character) return;
      if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
        window.CharStore._syncExternalCharacterRef(character);
      }
      window.CharStore.dispatch({
        type: 'combat/specialAttackReady',
        label: `Reset Cooldown: ${abilityKey}`,
        payload: { abilityKey },
        meta: { label: `Reset Cooldown: ${abilityKey}`, cloudSync: false }
      });
      if (!_isCalmCombatOwned()) renderWeaponSetsUI();
    }
    window.resetSpecialAttackCooldown = resetSpecialAttackCooldown;

    async function triggerReactiveLegoModeFromCockpit(entryId, modeId) {
      if (!character || typeof RuleEngine === 'undefined' || typeof RuleEngine.triggerLegoMode !== 'function') return;
      const evalModes = character.evaluatedModes || (typeof RuleEngine.evaluateLegoCharacter === 'function' ? RuleEngine.evaluateLegoCharacter(character)?.modes : []) || [];
      const mode = evalModes.find(m => m && (m.entryId === entryId || String(m.entryId || '').split(':').pop() === entryId) && m.id === modeId)
        || evalModes.find(m => m && (m.entryId === entryId || String(m.entryId || '').split(':').pop() === entryId));

      const inputValues = {};
      if (mode && Array.isArray(mode.inputs) && mode.inputs.length > 0 && typeof window !== 'undefined' && typeof window.prompt === 'function') {
        for (let i = 0; i < mode.inputs.length; i++) {
          const inp = mode.inputs[i];
          const defVal = inp.default !== undefined ? inp.default : 1;
          const raw = await DnDUI.prompt(`${inp.label || inp.id}:`, String(defVal), { inputType: 'number' });
          if (raw === null) return; // User cancelled prompt -> abort before snapshot or spending action
          const numVal = Number(raw);
          inputValues[inp.id] = Number(Number.isFinite(numVal) ? numVal : defVal);
        }
      }

      const actType = (mode && mode.actionType) ? mode.actionType : 'immediate';
      if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
        window.CharStore._syncExternalCharacterRef(character);
      }
      window.CharStore.dispatch({
        type: 'combat/triggerReactiveMode',
        label: `Reaction: ${entryId} (${modeId})`,
        payload: { entryId, modeId, inputValues, actionType: actType }
      });
      const out = typeof window.CharStore.getLastOutcome === 'function' ? window.CharStore.getLastOutcome() : null;
      const res = out && out.result ? out.result : null;
      if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
      if (!res) return;
      if (typeof renderAll === 'function') renderAll({ skipRecompute: true });
      if (typeof showDiceTopToast === 'function') {
        showDiceTopToast({
          icon: '⚡',
          title: `Reactive Mode Triggered: ${entryId}`,
          breakdown: `${res.tempHpGained > 0 ? `+${res.tempHpGained} Temp HP ` : ''}${res.healedHp > 0 ? `+${res.healedHp} HP ` : ''}${res.spawnedBuff ? `• Spawned ${res.spawnedBuff.name}` : ''}`,
          total: 'REACTION'
        });
      }
    }
    window.triggerReactiveLegoModeFromCockpit = triggerReactiveLegoModeFromCockpit;

    function renderWeaponSetsUI() {
      populateWeaponSetsEditorDropdowns();
    }

    function toggleWeaponSet(setNum) {
      ensureWeaponSetsData();
      const sets = character.tactical.weaponSets;
      if (!Array.isArray(sets.activeSets)) {
        sets.activeSets = [sets.activeSet === 2 ? 2 : 1];
      }

      const s1Main = sets.set1?.mainWeapon;
      const mainIsDouble = typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon ? RuleEngine.isDoubleWeapon(s1Main) : false;
      const mainIsTwoHand = typeof RuleEngine !== 'undefined' ? RuleEngine.isTwoHandedWeapon(s1Main) : false;
      const hasOversized = typeof RuleEngine !== 'undefined' ? RuleEngine.hasOversizedWeaponFeat(character) : false;

      // Rule 1: If main hand is two-handed (and not a double weapon) and oversized feat is missing, off-hand cannot be activated
      if (setNum === 2 && mainIsTwoHand && !mainIsDouble && !hasOversized) {
        if (typeof showToast === 'function') {
          showToast(`Your main-hand weapon "${s1Main}" is two-handed! Off-hand and TWF cannot be used without the 'Monkey Grip' feat.`, 'warning');
        }
        return;
      }

      if (setNum === 2 && !mainIsDouble) {
        const oh = character.bodySlots?.offHand;
        const ohName = oh && oh.name && oh.name !== '-' ? oh.name : '';
        if (ohName && oh.active === false) {
          if (typeof showToast === 'function') {
            showToast(`"${ohName}" is turned off in Gear. Enable it in Gear to use Two-Weapon Fighting.`, 'info');
          }
          return;
        }
        const candOffName = (sets.set2?.mainWeapon && sets.set2.mainWeapon !== 'None') ? sets.set2.mainWeapon : ohName;
        if (!candOffName || candOffName === 'None') {
          if (typeof showToast === 'function') {
            showToast('Equip an Off-Hand weapon or bashable shield in Gear to use Two-Weapon Fighting.', 'info');
          }
          return;
        }
        const offStats = getWeaponCombatDisplayStats(candOffName, 'Off-Hand', true);
        if (offStats && offStats.isShield && (!offStats.isWeapon || offStats.isBuckler)) {
          if (typeof showToast === 'function') {
            showToast(`"${candOffName}" grants Shield AC from Gear and cannot be used for Two-Weapon Fighting.`, 'info');
          }
          return;
        }
      }

      function resolveIsOffWeapon(offName, isDouble) {
        if (isDouble) return true;
        if (!offName || offName === 'None') return false;
        const offItemStats = getWeaponCombatDisplayStats(offName, 'Off-Hand', true);
        return !!(offItemStats && !offItemStats.isBuckler && offItemStats.dmgType !== 'Shield');
      }

      // Double Weapon special toggle: Card 1 is always active; clicking Card 2 toggles TWF (activeSets [1] <-> [1, 2])
      if (mainIsDouble) {
        const nextActiveSets = (setNum === 2)
          ? (sets.activeSets.includes(2) ? [1] : [1, 2])
          : [1];
        if (typeof window !== 'undefined' && window.CharStore && typeof window.CharStore.dispatch === 'function') {
          if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
            window.CharStore._syncExternalCharacterRef(character);
          }
          window.CharStore.dispatch({
            type: 'combat/switchWeaponSet',
            label: `Switch Weapon Set ${setNum}`,
            payload: { setNum, activeSets: nextActiveSets, isOffWeapon: true },
            meta: { label: `Switch Weapon Set ${setNum}`, cloudSync: false }
          });
          applyWeaponSetsConfiguration({ skipDispatch: true });
        } else {
          sets.activeSets = nextActiveSets;
          sets.activeSet = nextActiveSets.includes(2) ? 'both' : 1;
          applyWeaponSetsConfiguration();
        }
        return;
      }

      const nextActiveSets = sets.activeSets.slice();
      const idx = nextActiveSets.indexOf(setNum);
      if (idx >= 0) {
        if (nextActiveSets.length > 1) {
          // If both were active, toggle off this set
          nextActiveSets.splice(idx, 1);
        } else {
          if (typeof showToast === 'function') {
            showToast(setNum === 1 ? 'Main Hand active. Click the Off-Hand card to toggle Two-Weapon Fighting (TWF).' : 'Off-Hand active solo.', 'info');
          }
        }
      } else {
        // Toggle on: both are now active!
        nextActiveSets.push(setNum);
      }

      const nextIsDual = nextActiveSets.includes(1) && nextActiveSets.includes(2);
      const nextIsOffWeapon = nextIsDual ? resolveIsOffWeapon(sets.set2?.mainWeapon, false) : false;

      if (typeof window !== 'undefined' && window.CharStore && typeof window.CharStore.dispatch === 'function') {
        if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
          window.CharStore._syncExternalCharacterRef(character);
        }
        window.CharStore.dispatch({
          type: 'combat/switchWeaponSet',
          label: `Switch Weapon Set ${setNum}`,
          payload: { setNum, activeSets: nextActiveSets, isOffWeapon: nextIsOffWeapon },
          meta: { label: `Switch Weapon Set ${setNum}`, cloudSync: false }
        });
        applyWeaponSetsConfiguration({ skipDispatch: true });
      } else {
        sets.activeSets = nextActiveSets;
        sets.activeSet = nextIsDual ? 'both' : (nextActiveSets.includes(2) ? 2 : 1);
        applyWeaponSetsConfiguration();
      }
    }

    function activateWeaponSet(setNum) {
      toggleWeaponSet(setNum);
    }

    function applyWeaponSetsConfiguration(options = {}) {
      if (!options.skipEnsure) ensureWeaponSetsData();
      const sets = character.tactical.weaponSets;

      if (!options.skipDispatch) {
        const s1Main = sets.set1?.mainWeapon;
        const mainIsDouble = typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon ? RuleEngine.isDoubleWeapon(s1Main) : false;
        const isDual = Array.isArray(sets.activeSets) && sets.activeSets.includes(1) && sets.activeSets.includes(2);
        const offName = mainIsDouble ? s1Main : (sets.set2?.mainWeapon || 'None');
        let isOffWeapon = false;
        if (isDual) {
          if (mainIsDouble) {
            isOffWeapon = true;
          } else if (offName && offName !== 'None') {
            const offItemStats = getWeaponCombatDisplayStats(offName, 'Off-Hand', true);
            isOffWeapon = !!(offItemStats && !offItemStats.isBuckler && offItemStats.dmgType !== 'Shield');
          }
        }

        if (typeof window !== 'undefined' && window.CharStore && typeof window.CharStore.dispatch === 'function') {
          if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
            window.CharStore._syncExternalCharacterRef(character);
          }
          window.CharStore.dispatch({
            type: 'combat/switchWeaponSet',
            label: 'Apply Weapon Sets',
            payload: {
              setNum: Number(character.activeWeaponSet) || 1,
              activeSets: Array.isArray(sets.activeSets) ? sets.activeSets.slice() : [1],
              isOffWeapon
            },
            meta: { label: 'Apply Weapon Sets', cloudSync: false }
          });
        } else {
          saveStateToStorage(false);
        }
      }

      const activeSets = character.tactical?.weaponSets;
      const is1 = Array.isArray(activeSets?.activeSets) && activeSets.activeSets.includes(1);
      const is2 = Array.isArray(activeSets?.activeSets) && activeSets.activeSets.includes(2);
      const desiredGrip = (is1 && is2)
        ? '1-Hand'
        : (is1 ? (activeSets?.set1?.grip || '1-Hand') : (activeSets?.set2?.grip || '1-Hand'));

      const gripSelect = document.getElementById('active-grip-select');
      if (gripSelect) gripSelect.value = desiredGrip;

      const wepSelect = document.getElementById('active-weapon-select');
      if (wepSelect) wepSelect.value = character.activeWeapon;

      const offSelect = document.getElementById('active-offhand-select');
      if (offSelect) offSelect.value = character.activeOffHand;

      if (!_isCalmCombatOwned() && typeof renderOffHandSelector === 'function') renderOffHandSelector();
      if (typeof patchCockpitDOM === 'function') {
        patchCockpitDOM(options.patchOptions || {});
      } else if (!_isCalmCombatOwned()) {
        renderWeaponSetsUI();
        recalculateOffense();
        if (typeof renderOffenseModifiersGrid === 'function') renderOffenseModifiersGrid();
        renderHUD({ skipRecompute: true });
      }
      if (_isCalmCombatOwned() && window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
        window.Sheet.bus.emit(['combat'], { source: 'combat:weaponSets' });
      }
    }

    function toggleWeaponSetsEditor(forceState) {
      const editor = document.getElementById('weapon-sets-editor');
      if (!editor) return;
      if (typeof forceState === 'boolean') {
        if (forceState) editor.classList.remove('hidden');
        else editor.classList.add('hidden');
      } else {
        editor.classList.toggle('hidden');
      }
      if (!editor.classList.contains('hidden')) {
        populateWeaponSetsEditorDropdowns();
        positionWeaponSetsEditor();
        bindWeaponSetsEditorDismiss();
      }
    }

    // Floating popover next to the Edit Sets button: below it when there is room, otherwise above; clamped to the viewport.
    function _getVisibleWeaponSetsTrigger() {
      const calmTrig = document.getElementById('calm-btn-edit-sets');
      if (calmTrig && calmTrig.offsetParent !== null) return calmTrig;
      return document.getElementById('btn-toggle-weapon-sets-edit');
    }

    function positionWeaponSetsEditor() {
      const editor = document.getElementById('weapon-sets-editor');
      const trigger = _getVisibleWeaponSetsTrigger();
      if (!editor || editor.classList.contains('hidden')) return;
      const gap = 6;
      const margin = 8;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const triggerVisible = Boolean(trigger && trigger.offsetParent !== null);
      const rect = triggerVisible ? trigger.getBoundingClientRect() : null;
      editor.style.maxHeight = '';
      const width = editor.offsetWidth;
      const natural = editor.scrollHeight;
      if (!rect) {
        const maxH = Math.max(160, vh - margin * 2);
        editor.style.maxHeight = `${maxH}px`;
        editor.style.top = `${Math.max(margin, Math.round(vh * 0.18))}px`;
        editor.style.left = `${Math.max(margin, Math.round((vw - width) / 2))}px`;
        return;
      }
      const below = vh - rect.bottom - gap - margin;
      const above = rect.top - gap - margin;
      const placeBelow = below >= Math.min(natural, 320) || below >= above;
      const maxH = Math.max(160, placeBelow ? below : above);
      editor.style.maxHeight = `${maxH}px`;
      const height = Math.min(natural, maxH);
      editor.style.top = `${placeBelow ? rect.bottom + gap : Math.max(margin, rect.top - gap - height)}px`;
      editor.style.left = `${Math.min(Math.max(margin, rect.right - width), Math.max(margin, vw - width - margin))}px`;
    }

    let weaponSetsEditorDismissBound = false;
    function bindWeaponSetsEditorDismiss() {
      if (weaponSetsEditorDismissBound) return;
      weaponSetsEditorDismissBound = true;
      const isOpen = () => {
        const ed = document.getElementById('weapon-sets-editor');
        return Boolean(ed && !ed.classList.contains('hidden'));
      };
      document.addEventListener('pointerdown', (ev) => {
        if (!isOpen()) return;
        const ed = document.getElementById('weapon-sets-editor');
        const trigger = document.getElementById('btn-toggle-weapon-sets-edit');
        const calmTrigger = document.getElementById('calm-btn-edit-sets');
        if (ed.contains(ev.target) || (trigger && trigger.contains(ev.target)) || (calmTrigger && calmTrigger.contains(ev.target))) return;
        toggleWeaponSetsEditor(false);
      }, true);
      document.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape' && isOpen()) toggleWeaponSetsEditor(false);
      });
      window.addEventListener('resize', () => { if (isOpen()) positionWeaponSetsEditor(); });
      window.addEventListener('scroll', () => { if (isOpen()) positionWeaponSetsEditor(); }, { passive: true, capture: true });
    }

    function syncWeaponSetToBodySlot(slotKey, itemName) {
      if (!character || !slotKey) return;
      if (!character.bodySlots) character.bodySlots = {};

      const isNoneOrVirtualUnarmed = !itemName || itemName === 'None' || itemName === '-' || /^unarmed strike$/i.test(String(itemName).trim());
      if (isNoneOrVirtualUnarmed) {
        if (character.bodySlots[slotKey] && character.bodySlots[slotKey].name !== '-') {
          unequipSlot(slotKey, true);
        }
        if (/^unarmed strike$/i.test(String(itemName || '').trim())) {
          if (slotKey === 'mainHand' && character.tactical?.weaponSets?.set1) {
            character.tactical.weaponSets.set1.mainWeapon = 'Unarmed Strike';
            character.activeWeapon = 'Unarmed Strike';
          } else if (slotKey === 'offHand' && character.tactical?.weaponSets?.set2) {
            character.tactical.weaponSets.set2.mainWeapon = 'Unarmed Strike';
          }
        }
        return;
      }

      // If already equipped with exact name, ensure active
      if (character.bodySlots[slotKey]?.name === itemName) {
        character.bodySlots[slotKey].active = true;
        return;
      }

      // Unequip currently equipped item if different
      if (character.bodySlots[slotKey] && character.bodySlots[slotKey].name && character.bodySlots[slotKey].name !== '-') {
        unequipSlot(slotKey, true);
      }

      // Check if item is in gearPool
      let poolItem = (character.gearPool || []).find(p => p && p.name === itemName);
      if (poolItem) {
        poolItem.isEquipped = true;
      }

      // The slot is built from the character's own item record (gear pool, then weapons list, then Master DB entry).
      // Fields the record does not carry stay empty: nothing is inferred from the item name.
      let fromDb = (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) ? masterDb.find(m => m && (m.name === itemName || m.masterDbName === itemName)) : null;
      let fromWep = (character.weapons || []).find(w => w && w.name === itemName);
      const source = poolItem || fromWep || fromDb || {};
      const isShieldItem = source.category === 'Shield' || source.type === 'Shield';
      const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
      const v3Fields = {
        schemaVersion: 3,
        baseItemId: source.baseItemId,
        material: source.material,
        enhancementBonus: source.enhancementBonus,
        enhancements: clone(source.enhancements),
        isMasterwork: source.isMasterwork,
        dice: source.weapon?.damageDice || source.dice,
        critMin: source.weapon?.baseCritRange || source.critMin,
        critMult: source.weapon?.critMultiplier || source.critMult,
        dmgType: source.weapon?.dmgType || source.weapon?.damageType || source.dmgType,
        weapon: clone(source.weapon),
        armor: clone(source.armor),
        effects: clone(source.effects),
        weaponMeta: clone(source.weaponMeta),
        ruleFlags: clone(source.ruleFlags)
      };

      character.bodySlots[slotKey] = {
        ...v3Fields,
        name: itemName,
        masterDbName: source.masterDbName || fromDb?.name || itemName,
        category: isShieldItem ? 'Shield' : 'Weapon',
        active: true,
        weight: source.weight,
        cost: source.cost,
        desc: source.desc || '',
        bonusType: source.bonusType
      };

      if (!isShieldItem) {
        if (!character.weapons) character.weapons = [];
        let wExists = character.weapons.find(w => w && w.name === itemName);
        if (!wExists) {
          character.weapons.push({
            ...v3Fields,
            name: itemName,
            grip: slotKey === 'offHand' ? 'Off-Hand' : '1-Hand',
            isLight: source.isLight
          });
        }
      }
    }

    function populateWeaponSetsEditorDropdowns() {
      ensureWeaponSetsData();
      const sets = character.tactical.weaponSets;
      if (!sets) return;

      const isRangedMode = window._combatOffenseMode === 'ranged';
      const availableItems = [];

      if (isRangedMode) {
        // Collect ONLY ranged & thrown weapons for Ranged mode
        (character.weapons || []).forEach(w => {
          if (w && w.name && w.name !== 'None') {
            if (isRangedOrThrownWeapon(w) && !availableItems.some(i => i.name === w.name)) {
              availableItems.push({
                name: w.name,
                category: 'Weapon'
              });
            }
          }
        });

        const mh = character.bodySlots?.mainHand;
        if (mh && mh.name && mh.name !== '-' && mh.name !== 'None') {
          if (isRangedOrThrownWeapon(mh) && !availableItems.some(i => i.name === mh.name)) {
            availableItems.push({ name: mh.name, category: 'Weapon' });
          }
        }
        const oh = character.bodySlots?.offHand;
        if (oh && oh.name && oh.name !== '-' && oh.name !== 'None') {
          if (isRangedOrThrownWeapon(oh) && !availableItems.some(i => i.name === oh.name)) {
            availableItems.push({ name: oh.name, category: 'Weapon' });
          } else if (isBucklerItem(oh) && !availableItems.some(i => i.name === oh.name)) {
            availableItems.push({ name: oh.name, category: 'Shield' });
          }
        }

        (character.gearPool || []).forEach(item => {
          if (item && item.name) {
            if (isRangedOrThrownWeapon(item) && !availableItems.some(i => i.name === item.name)) {
              availableItems.push({ name: item.name, category: 'Weapon' });
            } else if (isBucklerItem(item) && !availableItems.some(i => i.name === item.name)) {
              availableItems.push({ name: item.name, category: 'Shield' });
            }
          }
        });

        (character.inventory || []).forEach(item => {
          if (item && item.name) {
            if (isRangedOrThrownWeapon(item) && !availableItems.some(i => i.name === item.name)) {
              availableItems.push({ name: item.name, category: 'Weapon' });
            } else if (isBucklerItem(item) && !availableItems.some(i => i.name === item.name)) {
              availableItems.push({ name: item.name, category: 'Shield' });
            }
          }
        });

        // Fallback: if character has no ranged weapons equipped or in inventory, provide Unarmed Strike fallback
        if (!availableItems.some(i => i.category === 'Weapon')) {
          availableItems.push({ name: 'Unarmed Strike', category: 'Weapon' });
        }
      } else {
        // 1. From character.weapons (excluding ranged-only weapons)
        (character.weapons || []).forEach(w => {
          if (w && w.name && w.name !== 'None') {
            if (!isRangedOnlyWeapon(w) && !availableItems.some(i => i.name === w.name)) {
              availableItems.push({
                name: w.name,
                category: isShieldItem(w) ? 'Shield' : 'Weapon'
              });
            }
          }
        });

        // 2. From bodySlots (mainHand and offHand, excluding ranged-only weapons)
        const mh = character.bodySlots?.mainHand;
        if (mh && mh.name && mh.name !== '-' && mh.name !== 'None') {
          if (!isRangedOnlyWeapon(mh) && !availableItems.some(i => i.name === mh.name)) {
            availableItems.push({
              name: mh.name,
              category: isShieldItem(mh) ? 'Shield' : 'Weapon'
            });
          }
        }
        const oh = character.bodySlots?.offHand;
        if (oh && oh.name && oh.name !== '-' && oh.name !== 'None') {
          if (!isRangedOnlyWeapon(oh) && !availableItems.some(i => i.name === oh.name)) {
            availableItems.push({
              name: oh.name,
              category: isShieldItem(oh) ? 'Shield' : 'Weapon'
            });
          }
        }

        // 3. From gearPool (excluding ranged-only weapons)
        (character.gearPool || []).forEach(item => {
          if (item && item.name && (isShieldItem(item) || item.category === 'Weapon' || item.type === 'Weapon')) {
            if (!isRangedOnlyWeapon(item) && !availableItems.some(i => i.name === item.name)) {
              availableItems.push({
                name: item.name,
                category: isShieldItem(item) ? 'Shield' : 'Weapon'
              });
            }
          }
        });

        // 4. From character.inventory (dynamically discover weapons/shields in backpack/inventory)
        (character.inventory || []).forEach(item => {
          if (item && item.name && (isShieldItem(item) || item.category === 'Weapon' || item.type === 'Weapon')) {
            if (!isRangedOnlyWeapon(item) && !availableItems.some(i => i.name === item.name)) {
              availableItems.push({
                name: item.name,
                category: isShieldItem(item) ? 'Shield' : 'Weapon'
              });
            }
          }
        });

        // 5. Shields are sourced strictly from inventory & bodySlots (no dummy shields)

        // 6. Always ensure Unarmed Strike is available in melee weapon selection
        if (!availableItems.some(i => (i.name || '').toLowerCase().includes('unarmed'))) {
          availableItems.unshift({
            name: 'Unarmed Strike',
            category: 'Weapon'
          });
        }
      }

      // Build unified options HTML for both Main Hand and Off-Hand
      let optionsHtml = '<option value="None">None / Empty</option>';
      const wepsList = availableItems.filter(i => i.category === 'Weapon');
      const shieldsList = availableItems.filter(i => i.category === 'Shield');

      if (wepsList.length > 0) {
        optionsHtml += '<optgroup label="⚔️ Weapons">';
        wepsList.forEach(w => {
          optionsHtml += `<option value="${UI.escapeAttr(w.name)}">${UI.escapeHtml(w.name)} (Weapon)</option>`;
        });
        optionsHtml += '</optgroup>';
      }

      if (shieldsList.length > 0) {
        optionsHtml += '<optgroup label="🛡️ Shields">';
        shieldsList.forEach(s => {
          optionsHtml += `<option value="${UI.escapeAttr(s.name)}">${UI.escapeHtml(s.name)} (Shield)</option>`;
        });
        optionsHtml += '</optgroup>';
      }

      // Populate Set 1 (Main Hand) dropdown
      const s1Main = document.getElementById('set1-main-select');
      if (s1Main) {
        s1Main.innerHTML = optionsHtml;
        if (sets.set1?.mainWeapon && Array.from(s1Main.options).some(o => o.value === sets.set1.mainWeapon)) {
          s1Main.value = sets.set1.mainWeapon;
        } else if (wepsList.length > 0) {
          s1Main.value = wepsList[0].name;
          sets.set1.mainWeapon = s1Main.value;
        }
      }
      const s1Grip = document.getElementById('set1-grip-select');
      if (s1Grip && sets.set1?.grip) {
        s1Grip.value = sets.set1.grip;
      }

      // Populate Set 2 (Off-Hand) dropdown
      const s2Main = document.getElementById('set2-main-select');
      const s2Hint = document.getElementById('set2-weapon-editor-hint');
      const mainWep = sets.set1?.mainWeapon;
      const mainIsDouble = typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon ? RuleEngine.isDoubleWeapon(mainWep) : false;
      const mainIsTwoHand = typeof RuleEngine !== 'undefined' ? RuleEngine.isTwoHandedWeapon(mainWep) : false;
      const hasOversized = typeof RuleEngine !== 'undefined' ? RuleEngine.hasOversizedWeaponFeat(character) : false;
      const isTwoHandLocked = mainIsTwoHand && !mainIsDouble && !hasOversized;

      if (s2Main) {
        if (isTwoHandLocked) {
          s2Main.innerHTML = '<option value="None" selected>None / Empty (Main Hand 2H Weapon)</option>';
          s2Main.value = 'None';
          s2Main.disabled = true;
          sets.set2.mainWeapon = 'None';
          if (s2Hint) {
            s2Hint.innerHTML = `<span class="text-amber-400 font-medium">⚠️ Your main-hand weapon "${mainWep}" is two-handed. Cannot equip an off-hand weapon or shield without Monkey Grip.</span>`;
          }
        } else {
          s2Main.disabled = false;
          s2Main.innerHTML = optionsHtml;
          if (s2Hint) {
            s2Hint.textContent = '* Equipped in your off-hand for Two-Weapon Fighting (TWF) or shield defense.';
          }
          if (sets.set2?.mainWeapon && Array.from(s2Main.options).some(o => o.value === sets.set2.mainWeapon)) {
            s2Main.value = sets.set2.mainWeapon;
          } else {
            s2Main.value = 'None';
            sets.set2.mainWeapon = 'None';
          }
        }
      }
    }

    function saveWeaponSetConfig(setNum) {
      ensureWeaponSetsData();
      const sets = character.tactical.weaponSets;
      if (!sets) return;

      const hasOversized = typeof RuleEngine !== 'undefined' ? RuleEngine.hasOversizedWeaponFeat(character) : false;

      if (setNum === 1) {
        sets.set1.name = 'Main Hand';
        const chosen = document.getElementById('set1-main-select')?.value || sets.set1.mainWeapon;
        sets.set1.mainWeapon = chosen;

        const isChosenDouble = typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon ? RuleEngine.isDoubleWeapon(chosen) : false;
        const isChosenTwoHand = typeof RuleEngine !== 'undefined' ? RuleEngine.isTwoHandedWeapon(chosen) : isRangedOnlyWeapon(chosen);

        if (isChosenTwoHand && !isChosenDouble && !hasOversized) {
          // Rule 1, 2, 3: Two-handed weapon without oversized feat
          sets.set1.grip = '2-Hand';
          const s1Grip = document.getElementById('set1-grip-select');
          if (s1Grip) s1Grip.value = '2-Hand';

          // Rule 3: Clear off-hand slot when a two-handed weapon is selected in main hand
          sets.set2.mainWeapon = 'None';
          sets.set2.grip = 'Off-Hand';
          sets.activeSets = [1];
          sets.activeSet = 1;
          character.activeOffHand = 'None';
          syncWeaponSetToBodySlot('offHand', 'None');

          if (window._combatOffenseMode === 'ranged') {
            character.tactical.selectedRangedWeapon = chosen;
          }

          if (typeof showToast === 'function') {
            showToast(`"${chosen}" is a two-handed weapon. Off-hand slot cleared and switched to single-weapon mode.`, 'info');
          }
        } else {
          if (window._combatOffenseMode === 'ranged') {
            if (isRangedOnlyWeapon(chosen)) {
              sets.set1.grip = '2-Hand';
              const s1Grip = document.getElementById('set1-grip-select');
              if (s1Grip) s1Grip.value = '2-Hand';
            } else {
              sets.set1.grip = document.getElementById('set1-grip-select')?.value || '1-Hand';
            }
            character.tactical.selectedRangedWeapon = chosen;
          } else {
            sets.set1.grip = document.getElementById('set1-grip-select')?.value || '1-Hand';
          }
        }
        syncWeaponSetToBodySlot('mainHand', chosen);
      } else {
        // setNum === 2 (Off-Hand)
        const mainWep = sets.set1?.mainWeapon;
        const mainIsDouble = typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon ? RuleEngine.isDoubleWeapon(mainWep) : false;
        const mainIsTwoHand = typeof RuleEngine !== 'undefined' ? RuleEngine.isTwoHandedWeapon(mainWep) : false;

        // Rule 1: Cannot equip another weapon in off-hand when wielding a non-double two-handed weapon
        if (mainIsTwoHand && !mainIsDouble && !hasOversized) {
          sets.set2.mainWeapon = 'None';
          sets.set2.grip = 'Off-Hand';
          syncWeaponSetToBodySlot('offHand', 'None');
          if (typeof showToast === 'function') {
            showToast(`Your main-hand weapon "${mainWep}" is two-handed! Cannot equip an off-hand weapon or shield without Monkey Grip.`, 'warning');
          }
          populateWeaponSetsEditorDropdowns();
          return;
        }

        sets.set2.name = 'Off-Hand';
        const chosen = document.getElementById('set2-main-select')?.value || sets.set2.mainWeapon;
        sets.set2.mainWeapon = chosen;
        sets.set2.grip = 'Off-Hand';
        syncWeaponSetToBodySlot('offHand', chosen);
      }

      applyWeaponSetsConfiguration();
      if (typeof populateRangedWeaponAndAmmoUI === 'function') populateRangedWeaponAndAmmoUI();
      if (window.Sheet?.gear?.scheduleRender) window.Sheet.gear.scheduleRender();
      if (typeof renderGearPoolTable === 'function') renderGearPoolTable();
    }

    // =========================================================================
    // 📚 SPOTLIGHT TYPEAHEAD & PROGRESSIVE DISCLOSURE WEAPON SYSTEM (FAZ 4)
    // =========================================================================




    // Aliases & window exports

    function hasFlurryAbility(char) {
      if (!char) return false;
      let hasMonk = false;
      if (typeof char.classes === 'string') {
        hasMonk = char.classes.toLowerCase().includes('monk');
      } else if (Array.isArray(char.classes)) {
        hasMonk = char.classes.some(c => c && (typeof c === 'string' ? c : (c.name || '')).toLowerCase().includes('monk'));
      }
      if (!hasMonk && Array.isArray(char.levelProgression)) {
        hasMonk = char.levelProgression.some(p => p && (p.className || '').toLowerCase().includes('monk') && p.active !== false);
      }
      const hasSpecial = (char.specialAbilities || []).some(a => {
        if (!a) return false;
        const name = typeof a === 'string' ? a : (a.name || '');
        return name.toLowerCase().includes('flurry');
      });
      const hasFeat = (char.feats || []).some(f => {
        if (!f) return false;
        const name = typeof f === 'string' ? f : (f.name || '');
        return name.toLowerCase().includes('flurry');
      });
      return hasMonk || hasSpecial || hasFeat;
    }

    // --- ABILITY & FEAT QUALIFICATION HELPERS ---
    function characterHasFeat(char, featName) {
      if (!char || !char.feats) return false;
      const target = featName.toLowerCase().trim();
      return char.feats.some(f => {
        if (!f) return false;
        const n = (typeof f === 'string' ? f : (f.name || '')).toLowerCase().trim();
        return n === target || n.includes(target);
      });
    }

    function characterHasSpecialAbility(char, abilityName) {
      if (!char) return false;
      const target = abilityName.toLowerCase().trim();
      const pool = [
        ...(char.specialAbilities || []),
        ...(char.classFeatures || []),
        ...(char.traits || [])
      ];
      return pool.some(a => {
        if (!a) return false;
        const n = (typeof a === 'string' ? a : (a.name || '')).toLowerCase().trim();
        return n === target || n.includes(target);
      });
    }

    function characterHasSpell(char, spellName) {
      if (!char) return false;
      const target = spellName.toLowerCase().trim();
      const pool = [
        ...(char.spells || []),
        ...(char.knownSpells || []),
        ...(char.preparedSpells || []),
        ...(char.spellcasting?.knownSpells || []),
        ...(char.spellcasting?.preparedSpells || []),
        ...(char.spellcasting?.divineSpells || []),
        ...(char.spellcasting?.spellbook || [])
      ];
      return pool.some(s => {
        if (!s) return false;
        const n = (typeof s === 'string' ? s : (s.name || '')).toLowerCase().trim();
        return n === target || n.includes(target);
      });
    }

    function characterHasManeuver(char, manName) {
      if (!char) return false;
      const target = manName.toLowerCase().trim();
      const pool = [
        ...(char.martialManeuvers || []),
        ...(char.knownManeuvers || []),
        ...(char.readiedManeuvers || []),
        ...(char.martialStances || []),
        ...(char.stances || []),
        ...(char.tomeOfBattle?.maneuversKnown || []),
        ...(char.tomeOfBattle?.readiedManeuvers || []),
        ...(char.tomeOfBattle?.stancesKnown || [])
      ];
      return pool.some(m => {
        if (!m) return false;
        const n = (typeof m === 'string' ? m : (m.name || '')).toLowerCase().trim();
        return n === target || n.includes(target);
      });
    }

    function characterHasItem(char, itemName) {
      if (!char) return false;
      const target = itemName.toLowerCase().trim();
      const pool = [
        ...(char.gearPool || []),
        ...(char.inventory || []),
        ...(char.equipment ? Object.values(char.equipment) : [])
      ];
      return pool.some(item => {
        if (!item) return false;
        const n = (typeof item === 'string' ? item : (item.name || '')).toLowerCase().trim();
        return n === target || n.includes(target);
      });
    }

    function characterHasBuff(char, buffName) {
      if (!char) return false;
      const target = buffName.toLowerCase().trim();
      const pool = [
        ...(char.activeBuffs || []),
        ...(char.buffs || [])
      ];
      return pool.some(b => {
        if (!b) return false;
        if (typeof b === 'object' && b.active !== undefined && !b.active) return false;
        const n = (typeof b === 'string' ? b : (b.name || '')).toLowerCase().trim();
        return n === target || n.includes(target);
      });
    }

    function characterHasSneakAttack(char) {
      if (!char) return false;
      if (typeof window !== 'undefined' && typeof window.pruneOrphanedLevelAbilitiesAndFeats === 'function') {
        window.pruneOrphanedLevelAbilitiesAndFeats(char);
      }
      const allDefs = (typeof getAvailableClassDefs === 'function')
        ? getAvailableClassDefs()
        : ((typeof RuleEngine !== 'undefined' && typeof RuleEngine._getClassDefsCache === 'function') ? RuleEngine._getClassDefsCache(char) : {});
      const isSneakClassName = (nameStr) => {
        const raw = String(nameStr || '').trim();
        const n = raw.toLowerCase();
        if (n.includes('adventurer')) return false;
        const def = allDefs && (allDefs[raw] || Object.values(allDefs).find(d => d && String(d.name || '').toLowerCase() === n));
        if (def && Array.isArray(def.replaces) && def.replaces.includes('cab-sneak-attack')) return false;
        return n.includes('rogue') || n.includes('ninja') || n.includes('assassin') || n.includes('scout')
          || n.includes('arcane trickster') || n.includes('blackguard') || n.includes('nightsong enfiltrator')
          || n.includes('unseen seer') || n.includes('spellwarp sniper') || n.includes('daggerspell');
      };
      const hasExplicitNonClassSneakSource = () => {
        if (characterHasFeat(char, "assassin's stance") || characterHasSpecialAbility(char, "assassin's stance")) return true;
        const isExplicitNonClass = (entry) => {
          if (!entry) return false;
          if (typeof entry === 'string') {
            const lower = entry.toLowerCase();
            return lower.includes('sneak attack') && /(boon|racial|race|stance|assassin)/i.test(lower);
          }
          const name = String(entry.name || '').toLowerCase();
          if (!name.includes('sneak attack')) return false;
          const cat = String(entry.category || entry.type || '');
          const src = String(entry.source || '');
          if (/^class\s*feature$/i.test(cat) || /rogue\s*level/i.test(src)) return false;
          const meta = [src, cat, entry.benefit, entry.desc, entry.name].filter(Boolean).join(' ');
          return /(martial\s*stance|assassin'?s\s*stance|boon|racial|race|grant|custom|item|spell|template)/i.test(meta);
        };
        return (Array.isArray(char.feats) && char.feats.some(isExplicitNonClass))
          || (Array.isArray(char.specialAbilities) && char.specialAbilities.some(isExplicitNonClass));
      };
      if (Array.isArray(char.levelProgression) && char.levelProgression.length > 0) {
        const hasActiveSneakClass = char.levelProgression.some(p => p && p.active !== false && isSneakClassName(p.className));
        if (hasActiveSneakClass) return true;
        return hasExplicitNonClassSneakSource();
      }
      if (characterHasFeat(char, 'sneak attack') || characterHasSpecialAbility(char, 'sneak attack')) return true;
      const classes = typeof char.classes === 'string' ? char.classes.toLowerCase() : '';
      if (isSneakClassName(classes)) return true;
      if (Array.isArray(char.classes)) {
        if (char.classes.some(c => isSneakClassName(typeof c === 'string' ? c : (c.name || '')))) return true;
      }
      return false;
    }

    function getRiderRollBlock(mod) {
      if (!mod || !Array.isArray(mod.effects)) return { dice: '', dmgType: 'Damage' };
      const blk = mod.effects.find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'));
      if (!blk) return { dice: '', dmgType: 'Damage' };
      const dice = blk.dice || (blk.die && blk.die !== 'flat' ? `${blk.count || 1}${String(blk.die).replace(/^\d+/, '')}` : '');
      return {
        dice: dice || '',
        dmgType: blk.dmgType || blk.damageType || 'Damage'
      };
    }

    function getRiderStatBonus(mod, targetPrefix) {
      if (!mod || !Array.isArray(mod.effects)) return 0;
      const pref = String(targetPrefix || '').toLowerCase();
      let sum = 0;
      mod.effects.forEach(e => {
        if (!e || e.type !== 'stat' || !Array.isArray(e.targets)) return;
        const matches = e.targets.some(t => {
          const tl = String(t || '').toLowerCase();
          return tl === pref || tl.startsWith(pref + '.') || (pref === 'attack' && (tl === 'atk' || tl.startsWith('atk.'))) || (pref === 'damage' && (tl === 'dmg' || tl.startsWith('dmg.')));
        });
        if (matches) {
          sum += Number(e.value ?? e.val ?? 0) || 0;
        }
      });
      return sum;
    }

    function _isWearableBodySlotItem(item) {
      if (!item || typeof item !== 'object') return false;
      const cat = String(item.category || '').trim();
      if (['Armor', 'Shield', 'Weapon', 'Ring'].includes(cat)) return true;
      const rawSlot = String(item.item?.slot || item.slot || '').trim().toLowerCase();
      if (!rawSlot || rawSlot === 'none' || rawSlot === 'slotless' || rawSlot === 'belt pack' || rawSlot === 'pouch' || rawSlot === 'backpack') return false;
      return /\b(?:waist|belt|head|headband|face|eyes|throat|neck|shoulders|body|torso|chest|arms|wrists|hands|ring|feet|armor|shield|main\s*hand|off\s*hand)\b/i.test(rawSlot);
    }

    function ensureActiveModifiersPool() {
      if (!character) return;
      if (typeof window !== 'undefined' && typeof window.pruneOrphanedLevelAbilitiesAndFeats === 'function') {
        window.pruneOrphanedLevelAbilitiesAndFeats(character);
      }
      if (!Array.isArray(character.tacticalRiders)) {
        character.tacticalRiders = [];
      }

      // Sanitize: filter out any null, string, or malformed entries
      character.tacticalRiders = character.tacticalRiders.filter(m => m && typeof m === 'object' && typeof m.name === 'string');

      // Qualified pool: ONLY V3 tactical riders the character actually qualifies for
      const qualifiedPool = [
        { id: 'rider-twf', schemaVersion: 3, name: 'Two-Weapon Fighting (TWF)', source: 'Combat', combatScope: 'melee', riderType: 'TWF', active: false, notes: 'Extra Off-Hand Attack (RAW TWF)', effects: [] }
      ];

      // Flurry (Monk)
      if (hasFlurryAbility(character)) {
        qualifiedPool.push({
          id: 'rider-flurry',
          schemaVersion: 3,
          name: 'Flurry of Blows',
          source: 'Monk',
          combatScope: 'melee',
          riderType: 'Flurry',
          active: false,
          notes: 'Full Attack: +1 Extra Attack (-2 Penalty)',
          effects: []
        });
      }

      // Stances & Strike Maneuvers live exclusively in Powers -> Maneuvers (Phase 2.4 deduplication)
      // Spells
      if (characterHasSpell(character, 'Blade of Blood')) {
        qualifiedPool.push({
          id: 'rider-blade-of-blood',
          schemaVersion: 3,
          name: 'Blade of Blood',
          source: 'Spell',
          combatScope: 'melee',
          riderType: 'Rider',
          active: false,
          notes: '+3d6 Damage',
          effects: [{ type: 'roll', kind: 'Damage', dice: '3d6', dmgType: 'Negative Energy' }]
        });
      }

      // Items
      if (characterHasItem(character, 'Witchlight')) {
        qualifiedPool.push({
          id: 'rider-witchlight-2',
          schemaVersion: 3,
          name: 'Witchlight (+2 Damage)',
          source: 'Item',
          combatScope: 'melee',
          riderType: 'Rider',
          active: false,
          notes: '+2 Melee Damage (1 Round)',
          effects: [{ type: 'stat', targets: ['damage.melee'], mode: 'flat', value: 2, btype: 'Untyped' }]
        });
        qualifiedPool.push({
          id: 'rider-witchlight-4',
          schemaVersion: 3,
          name: 'Witchlight (+4 Damage)',
          source: 'Item',
          combatScope: 'melee',
          riderType: 'Rider',
          active: false,
          notes: '+4 Melee Damage (1 Round)',
          effects: [{ type: 'stat', targets: ['damage.melee'], mode: 'flat', value: 4, btype: 'Untyped' }]
        });
      }
      if (characterHasItem(character, 'Boots of Speed')) {
        qualifiedPool.push({
          id: 'rider-boots-of-speed',
          schemaVersion: 3,
          name: 'Boots of Speed',
          source: 'Item',
          combatScope: 'both',
          riderType: 'Rider',
          active: false,
          notes: '+1 Attack, +1 AC, Extra Attack',
          effects: [{ type: 'stat', targets: ['attack.melee'], mode: 'flat', value: 1, btype: 'Untyped' }]
        });
      }
      if (characterHasBuff(character, 'Haste')) {
        qualifiedPool.push({
          id: 'rider-haste-spell',
          schemaVersion: 3,
          name: 'Haste (Spell)',
          source: 'Spell',
          combatScope: 'both',
          riderType: 'Rider',
          active: true,
          notes: '+1 Attack, +1 AC, Extra Attack (from Haste buff)',
          effects: []
        });
      }

      // Sneak Attack (pooled via RuleEngine.computeFeatureRankMap across Rogue/Assassin/etc.)
      if (characterHasSneakAttack(character)) {
        const saRanks = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.computeFeatureRankMap === 'function')
          ? Math.max(1, Number(RuleEngine.computeFeatureRankMap(character)?.['cab-sneak-attack']) || 1)
          : 1;
        qualifiedPool.push({
          id: 'rider-sneak-attack',
          schemaVersion: 3,
          name: 'Sneak Attack',
          source: 'Class Feature',
          combatScope: 'both',
          riderType: 'Rider',
          active: false,
          notes: `+${saRanks}d6 Precision Damage`,
          effects: [{ type: 'roll', kind: 'Damage', dice: `${saRanks}d6`, dmgType: 'Precision' }]
        });
      }

      // Mode chips: melee/attack modes stay in Modifiers (Melee); defense modes map to defense row;
      // non-attack sub-powers (Draconic Core, Draconic Shield, Save Magic Boost...) already live in Activated Abilities.
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActivationModes === 'function') {
        RuleEngine.getActivationModes(character).forEach(am => {
          am.modes.forEach(m => {
            if (m.isOff) return;
            const inferredScope = m.combatScope || m.uiScope || 'general';
            if (m.isSubPower && !['melee', 'ranged', 'both'].includes(inferredScope)) return;
            const lbl = m.label || '';
            const paren = lbl.indexOf('(') >= 0 ? lbl.slice(lbl.indexOf('(') + 1, lbl.lastIndexOf(')') > lbl.indexOf('(') ? lbl.lastIndexOf(')') : undefined) : '';
            qualifiedPool.push({
              id: 'rider-mode-' + am.entryId + '-' + m.id,
              schemaVersion: 3,
              name: m.name,
              source: am.name,
              combatScope: inferredScope,
              riderType: 'Mode',
              modeEntryId: am.entryId,
              modeId: m.id,
              active: am.activeIdx === m.idx,
              notes: paren || (lbl !== m.name ? lbl : ''),
              effects: []
            });
          });
        });
      }

      // CLEANUP: Strictly remove unowned modifiers, spell attacks, skills, and non-melee items lingering from prior storage/dummy data
      const isSkillItemName = (rawName) => {
        const clean = String(rawName || '').toLowerCase().trim();
        if (!clean) return false;
        if ((character.skills || []).some(sk => sk && sk.name && sk.name.toLowerCase().trim() === clean)) return true;
        if (typeof DND35_CONSOLIDATED_SKILLS !== 'undefined' && Array.isArray(DND35_CONSOLIDATED_SKILLS)) {
          if (DND35_CONSOLIDATED_SKILLS.some(c => c.name.toLowerCase().trim() === clean)) return true;
        }
        return false;
      };

      const specialAttackNamesSet = new Set(
        (typeof getCharacterAllSpecialCards === 'function' ? getCharacterAllSpecialCards(character) : [])
          .map(sa => String(sa.name || '').toLowerCase().trim())
          .filter(Boolean)
      );
      const equippedSlotNames = new Set(
        Object.values(character.bodySlots || {})
          .filter(s => s && s.name && s.name !== '-')
          .map(s => String(s.name).toLowerCase().trim())
      );
      const unequippedWearableNames = new Set(
        (character.gearPool || [])
          .filter(g => g && !g.isEquipped && g.name && _isWearableBodySlotItem(g) && !equippedSlotNames.has(String(g.name).toLowerCase().trim()))
          .map(g => String(g.name).toLowerCase().trim())
      );
      const modeSourceNames = new Set(
        qualifiedPool
          .filter(q => q && q.modeEntryId && q.source)
          .map(q => String(q.source).toLowerCase().trim())
      );

      character.tacticalRiders = character.tacticalRiders.filter(m => {
        if (!m || !m.name) return false;
        if (m.modeEntryId) return qualifiedPool.some(q => q.modeEntryId === m.modeEntryId && q.modeId === m.modeId);
        const n = m.name.toLowerCase().trim();
        // Exclude standalone special attack cards (e.g. Breath Weapon) from melee weapon modifier toggles
        if (specialAttackNamesSet.has(n) || n.includes('breath weapon')) return false;
        // Never allow Skills inside attack/damage modifier toggles
        if (m.source === 'Skill' || isSkillItemName(n)) return false;
        // Disallow spell attacks, saving throw spells, and direct ammunition from melee tactical riders
        if (n.includes('acid arrow') || n.includes('fireball') || n.includes('scorching ray') || n.includes('magic missile') || n.includes('ray of frost') || n.includes('disintegrate')) return false;
        if (n.includes('arrow') && !n.includes('enhance arrow') && !n.includes('blade of blood')) return false;
        const dbEntry = typeof findMasterItem === 'function' ? findMasterItem(m.name) : null;
        if (dbEntry) {
          if (dbEntry.type === 'Skill') return false;
          if (['ranged_touch', 'melee_touch', 'spell_auto', 'saving_throw', 'ammunition', 'weapon', 'shield'].includes(dbEntry.attackType)) {
            return false;
          }
          if (dbEntry.combatScope === 'ranged' || dbEntry.scope === 'Ranged Only') return false;
        }
        if (n.includes('twf') || n.includes('two-weapon')) return true;
        if (n.includes('flurry')) return hasFlurryAbility(character);
        if (n.includes('punishing stance') || n.includes('mountain hammer') || n.includes('steel wind')) return false;
        if (m.source === 'Stance' || m.source === 'Maneuver') return false;
        if (n.includes('blade of blood')) return characterHasSpell(character, 'Blade of Blood');
        if (n.includes('witchlight')) return characterHasItem(character, 'Witchlight');
        if (n.includes('boots of speed')) return characterHasItem(character, 'Boots of Speed');
        if (n.includes('haste')) return characterHasBuff(character, 'Haste');
        if (n.includes('sneak attack')) return characterHasSneakAttack(character);
        if (unequippedWearableNames.has(n) || modeSourceNames.has(n)) return false;
        if (typeof getPinsForDrawer === 'function') {
          const isPinnedMelee = getPinsForDrawer('offense_melee').some(p => p && p.name && p.name.toLowerCase().trim() === n && p.sourceType !== 'Skill' && p.type !== 'Skill');
          if (isPinnedMelee) return true;
        }
        if (m.combatScope === 'ranged' || m.scope === 'Ranged Only') return false;
        return qualifiedPool.some(q => q.name.toLowerCase().trim() === n);
      });

      // Also include any pinned items in offense_melee (excluding Skills & Standalone Special Attacks) into qualifiedPool
      if (typeof getPinsForDrawer === 'function') {
        const meleePins = getPinsForDrawer('offense_melee');
        meleePins.forEach(p => {
          if (!p || !p.name) return;
          if (p.sourceType === 'Skill' || p.type === 'Skill' || p.action === 'Check' || isSkillItemName(p.name)) return;
          const pNameLower = p.name.toLowerCase().trim();
          if (specialAttackNamesSet.has(pNameLower) || pNameLower.includes('breath weapon')) return;
          if (unequippedWearableNames.has(pNameLower) || modeSourceNames.has(pNameLower)) return;
          if (!qualifiedPool.some(q => q.name.toLowerCase().trim() === pNameLower)) {
            const badgeDice = /^\+?\d+d\d+/i.test(String(p.badge || '').trim()) ? String(p.badge).trim() : '';
            const dmgExpr = badgeDice || (typeof findDiceExpression === 'function' ? findDiceExpression(p.desc) : '');
            qualifiedPool.push({
              id: 'rider-pin-' + pNameLower.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
              schemaVersion: 3,
              name: p.name,
              source: p.sourceType || 'Combat',
              combatScope: 'melee',
              riderType: 'Rider',
              active: Boolean(p.active),
              notes: p.desc || '',
              effects: dmgExpr ? [{ type: 'roll', kind: 'Damage', dice: dmgExpr, dmgType: 'Damage' }] : []
            });
          }
        });
      }

      // Synchronize qualified items into character.tacticalRiders
      qualifiedPool.forEach(def => {
        if (def.modeEntryId) {
          const modeRider = character.tacticalRiders.find(m => m && m.modeEntryId === def.modeEntryId && m.modeId === def.modeId);
          if (!modeRider) character.tacticalRiders.push({ ...def, effects: [] });
          else Object.assign(modeRider, { schemaVersion: 3, id: def.id, name: def.name, source: def.source, combatScope: def.combatScope, active: def.active, notes: def.notes, effects: [] });
          return;
        }
        const existing = character.tacticalRiders.find(m => m && m.name && m.name.toLowerCase() === def.name.toLowerCase());
        if (!existing) {
          const initialActive = def.source === 'Stance'
            ? String(character.activeStance || '').toLowerCase().trim() === String(def.name || '').toLowerCase().trim()
            : Boolean(def.active);
          character.tacticalRiders.push({ ...def, active: initialActive, effects: JSON.parse(JSON.stringify(def.effects || [])) });
        } else {
          existing.schemaVersion = 3;
          if (def.id && !existing.id) existing.id = def.id;
          if (def.source === 'Stance') {
            existing.active = String(character.activeStance || '').toLowerCase().trim() === String(def.name || '').toLowerCase().trim();
          }
          if (def.riderType && !existing.riderType) existing.riderType = def.riderType;
          if (def.combatScope && !existing.combatScope) existing.combatScope = def.combatScope;
          if (def.notes && !existing.notes) existing.notes = def.notes;
          const hasInvalidRollDice = Array.isArray(existing.effects) && existing.effects.some(ef => ef && ef.type === 'roll' && ef.dice && !/^\+?\d+d\d+/i.test(String(ef.dice).trim()));
          if (!Array.isArray(existing.effects) || existing.effects.length === 0 || (String(existing.id || '').startsWith('rider-pin-') && hasInvalidRollDice)) {
            existing.effects = JSON.parse(JSON.stringify(def.effects || []));
          }
        }
      });
    }

    function renderOffenseModifiersGrid() {}


    function toggleExpandModifiersGrid() {
      window.combatModifiersGridExpanded = !window.combatModifiersGridExpanded;
      renderOffenseModifiersGrid();
    }

    // --- TACTICAL DEFENSE GRID ENGINE ---
    function renderDefenseModifiersGrid() {}

    function toggleExpandDefenseGrid() {
      window.combatDefenseGridExpanded = !window.combatDefenseGridExpanded;
      renderDefenseModifiersGrid();
    }

    // --- RANGED WEAPONS & AMMUNITION REPERTOIRE ENGINE ---
    function getRequiredAmmunitionType(weaponName) {
      if (!weaponName) return 'none';
      if (typeof isThrownWeapon === 'function' && isThrownWeapon(weaponName)) {
        return 'thrown';
      }
      const w = weaponName.toLowerCase();
      if (w.includes('longbow') || w.includes('shortbow') || w.includes('bow') || w.includes('composite')) {
        return 'arrow';
      }
      if (w.includes('crossbow')) {
        return 'bolt';
      }
      if (w.includes('sling')) {
        return 'bullet';
      }
      if (w.includes('blowgun')) {
        return 'needle';
      }
      return 'none';
    }

    function findAvailableRangedWeapons(char) {
      if (!char) return [];
      const list = [];
      const seen = new Set();

      function getRangedWeaponDefaultDice(item, low) {
        if (item && (item.weapon?.damageDice || item.dice)) return item.weapon?.damageDice || item.dice;
        const dbEntry = typeof findMasterItem === 'function' ? findMasterItem(item?.name || low) : null;
        if (dbEntry && dbEntry.weapon?.damageDice) return dbEntry.weapon.damageDice;
        if (dbEntry && dbEntry.dice) return dbEntry.dice;
        if (low.includes('heavy crossbow')) return '1d10';
        if (low.includes('shortbow')) return '1d6';
        if (low.includes('sling') || low.includes('dagger')) return '1d4';
        return '1d8';
      }

      function getRangedWeaponDefaultCrit(item, low) {
        if (item && item.crit) return item.crit;
        if (item && (item.critRange || item.critMin)) return `${item.critRange || item.critMin}-20 / x${item.critMult || 2}`;
        const dbEntry = typeof findMasterItem === 'function' ? findMasterItem(item?.name || low) : null;
        if (dbEntry && dbEntry.crit) return dbEntry.crit;
        if (dbEntry && (dbEntry.critRange || dbEntry.critMin)) return `${dbEntry.critRange || dbEntry.critMin}-20 / x${dbEntry.critMult || 2}`;
        if (low.includes('crossbow') || low.includes('dagger')) return '19-20 / x2';
        if (low.includes('sling')) return '20 / x2';
        return '20 / x3';
      }

      function getRangedWeaponDefaultRange(item, low) {
        if (item && item.rangeIncrement && item.rangeIncrement > 0) return `${item.rangeIncrement} ft`;
        if (item && item.range) return item.range;
        const dbEntry = typeof findMasterItem === 'function' ? findMasterItem(item?.name || low) : null;
        if (dbEntry && dbEntry.rangeIncrement) return `${dbEntry.rangeIncrement} ft`;
        if (dbEntry && dbEntry.range) return dbEntry.range;
        if (low.includes('heavy crossbow')) return '120 ft';
        if (low.includes('composite longbow')) return '110 ft';
        if (low.includes('longbow')) return '100 ft';
        if (low.includes('light crossbow')) return '80 ft';
        if (low.includes('shortbow')) return '60 ft';
        if (low.includes('sling')) return '50 ft';
        return '10 ft';
      }

      function checkAndAdd(item, source) {
        if (!item) return;
        const name = typeof item === 'string' ? item : (item.name || '');
        if (!name || name === '-' || name === 'None' || seen.has(name)) return;

        if (typeof isAmmunitionItem === 'function' && isAmmunitionItem(item)) return;
        const isRanged = typeof isRangedOrThrownWeapon === 'function' ? isRangedOrThrownWeapon(item) : true;

        if (isRanged) {
          const low = name.toLowerCase();
          seen.add(name);
          list.push({
            name: name,
            source: source,
            dice: getRangedWeaponDefaultDice(item, low),
            crit: getRangedWeaponDefaultCrit(item, low),
            range: getRangedWeaponDefaultRange(item, low),
            dmgType: low.includes('sling') ? 'Bludgeoning' : 'Piercing',
            ammoType: getRequiredAmmunitionType(name)
          });
        }
      }

      // 1. Check weapon sets
      const s1 = char.tactical?.weaponSets?.set1?.mainWeapon;
      const s2 = char.tactical?.weaponSets?.set2?.mainWeapon;
      checkAndAdd(s1, 'Equipped (Main Hand)');
      checkAndAdd(s2, 'Equipped (Off-Hand)');

      // 2. Check gearPool and inventory
      (char.gearPool || []).forEach(it => checkAndAdd(it, 'Inventory'));
      (char.inventory || []).forEach(it => checkAndAdd(it, 'Inventory'));
      (char.weapons || []).forEach(it => checkAndAdd(it, 'Weapon List'));

      // 3. Fallback removed per Rule #5 (only owned ranged weapons listed)
      return list;
    }

    function getActiveCombatRangedWeapon(char) {
      if (!char) return null;
      if (!char.tactical) char.tactical = {};
      const allRanged = findAvailableRangedWeapons(char);

      // 1. First priority: Check weapon sets Set 1 (Main Hand)
      const s1Wep = char.tactical?.weaponSets?.set1?.mainWeapon;
      if (s1Wep && s1Wep !== 'None' && s1Wep !== '-') {
        const foundInRanged = allRanged.find(w => w.name.toLowerCase().trim() === s1Wep.toLowerCase().trim());
        if (foundInRanged) {
          char.tactical.selectedRangedWeapon = foundInRanged.name;
          return foundInRanged;
        }
        if (isRangedOrThrownWeapon(s1Wep)) {
          const anyWep = findWeaponEverywhere(s1Wep);
          const low = s1Wep.toLowerCase();
          const constructed = {
            name: s1Wep,
            source: 'Equipped (Main Hand)',
            dice: anyWep?.dice || getRangedWeaponDefaultDice(anyWep, low),
            crit: anyWep?.critMin ? `${anyWep.critMin}-20/x${anyWep.critMult || 2}` : getRangedWeaponDefaultCrit(anyWep, low),
            range: anyWep?.range || getRangedWeaponDefaultRange(anyWep, low),
            dmgType: low.includes('sling') ? 'Bludgeoning' : 'Piercing',
            ammoType: getRequiredAmmunitionType(s1Wep)
          };
          char.tactical.selectedRangedWeapon = s1Wep;
          return constructed;
        }
      }

      let chosenName = char.tactical.selectedRangedWeapon;
      let matched = allRanged.find(w => w.name === chosenName);

      if (!matched) {
        matched = allRanged[0] || { name: 'Composite Longbow', source: 'SRD Standard', dice: '1d8', crit: '20 / x3', range: '100 ft', dmgType: 'Piercing', ammoType: 'arrow' };
        char.tactical.selectedRangedWeapon = matched.name;
      }
      return matched;
    }

    // --- AMMUNITION STOCK & INVENTORY SYNC ENGINE ---
    function ensureAmmunitionInventory() {
      if (!character) return;
      if (!Array.isArray(character.gearPool)) character.gearPool = [];
    }

    function getAmmunitionItemByName(chosenName) {
      if (!character || !chosenName) return null;
      ensureAmmunitionInventory();
      const allGear = [...(character.gearPool || []), ...(character.inventory || [])];
      const low = chosenName.toLowerCase().trim();

      // 1. Direct match
      let item = allGear.find(g => g && g.name && g.name.toLowerCase().trim() === low);
      if (item) return item;

      // 2. AmmoVal match (e.g. 'masterwork', 'plus1', etc.)
      item = allGear.find(g => g && g.ammoVal && g.ammoVal.toLowerCase() === low);
      if (item) return item;

      // 3. Substring match
      if (low.includes('masterwork')) return allGear.find(g => (g.name || '').toLowerCase().includes('masterwork'));
      if (low.includes('+2')) return allGear.find(g => (g.name || '').includes('+2'));
      if (low.includes('+1')) return allGear.find(g => (g.name || '').includes('+1'));
      if (low.includes('fire')) return allGear.find(g => (g.name || '').toLowerCase().includes('fire'));
      if (low.includes('silver')) return allGear.find(g => (g.name || '').toLowerCase().includes('silver'));
      if (low.includes('acid')) return allGear.find(g => (g.name || '').toLowerCase().includes('acid'));

      const activeWep = getActiveCombatRangedWeapon(character);
      const at = activeWep ? activeWep.ammoType : 'arrow';
      if (at === 'arrow') return allGear.find(g => (g.name || '').toLowerCase().includes('arrow'));
      if (at === 'bolt') return allGear.find(g => (g.name || '').toLowerCase().includes('bolt'));
      if (at === 'bullet') return allGear.find(g => (g.name || '').toLowerCase().includes('bullet') || (g.name || '').toLowerCase().includes('sling'));

      return allGear[0] || null;
    }

    function consumeEquippedAmmunition(count = 1) {
      if (window._combatOffenseMode !== 'ranged') return true;
      const calmSel = document.getElementById('calm-ranged-ammo-select');
      const arrowSel = document.getElementById('combat-ranged-arrow-select');
      const chosenName = (calmSel && calmSel.value) || (arrowSel && arrowSel.value) || character.tactical?.selectedArrow || 'Standard Arrow';
      const item = getAmmunitionItemByName(chosenName);

      if (!item) {
        if (typeof showToast === 'function') {
          showToast('Selected ammunition not found in inventory!', 'warning');
        }
        return false;
      }

      const currentQty = Number(item.qty !== undefined ? item.qty : (item.count !== undefined ? item.count : 0));
      if (currentQty <= 0) {
        if (typeof showToast === 'function') {
          showToast(`Selected ammunition ("${item.name}") is depleted! Select another ammunition or restock in inventory.`, 'warning');
        }
        return false;
      }

      const toConsume = Math.min(currentQty, count);
      const remaining = currentQty - toConsume;
      item.qty = remaining;
      item.count = remaining;
      const storeDoc = (typeof CharStore !== 'undefined' && typeof CharStore.getDoc === 'function') ? CharStore.getDoc() : null;
      if (storeDoc && storeDoc !== character) {
        const poolMatch = [...(storeDoc.gearPool || []), ...(storeDoc.inventory || [])].find(g => g && ((item.id !== undefined && g.id === item.id) || (g.name && item.name && g.name.toLowerCase() === item.name.toLowerCase())));
        if (poolMatch) {
          poolMatch.qty = remaining;
          poolMatch.count = remaining;
        }
      }

      saveStateToStorage(false);
      populateRangedWeaponAndAmmoUI();
      updateRangedArrowDescription();
      if (typeof renderGearPoolTable === 'function') renderGearPoolTable();
      if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
        window.Sheet.bus.emit(['combat', 'inventory'], { source: 'combat:ammo-consume' });
      }

      if (remaining === 0) {
        if (typeof showToast === 'function') {
          showToast(`"${item.name}" depleted! (0 remaining)`, 'warning');
        }
      } else {
        if (typeof showToast === 'function') {
          showToast(`🏹 Expended ${toConsume}x "${item.name}". Remaining: ${remaining}`, 'info');
        }
      }

      return true;
    }

    function populateRangedWeaponAndAmmoUI() {
      if (!character) return;
      if (!character.tactical) character.tactical = {};
      ensureAmmunitionInventory();

      const ammoSelect = document.getElementById('combat-ranged-arrow-select');
      const ammoIcon = document.getElementById('combat-ammo-icon');
      const ammoTitle = document.getElementById('combat-ammo-title');

      const activeWep = getActiveCombatRangedWeapon(character);

      // Determine Ammunition Type
      const ammoType = activeWep.ammoType || 'arrow';
      if (ammoIcon) {
        ammoIcon.textContent = ammoType === 'bullet' ? '🪨' : (ammoType === 'thrown' ? '🗡️' : '🏹');
      }
      if (ammoTitle) {
        if (ammoType === 'arrow') ammoTitle.textContent = 'Arrows & Ammunition (Bow)';
        else if (ammoType === 'bolt') ammoTitle.textContent = 'Crossbow Bolts';
        else if (ammoType === 'bullet') ammoTitle.textContent = 'Sling Bullets / Stones';
        else if (ammoType === 'thrown') ammoTitle.textContent = 'Thrown Weapons';
        else ammoTitle.textContent = 'Ammunition';
      }

      // Collect matching ammunitions directly from character.gearPool and character.inventory
      const allGear = [...(character.gearPool || []), ...(character.inventory || [])];
      const seenNames = new Set();
      const matchingAmmo = [];

      allGear.forEach(item => {
        if (!item || !item.name) return;
        const low = item.name.toLowerCase().trim();
        if (seenNames.has(low)) return;

        let matches = false;
        if (ammoType === 'thrown') {
          matches = (typeof isThrownWeapon === 'function' && isThrownWeapon(item)) || low.includes('thrown') || (item.tags && item.tags.includes('thrown'));
        } else if (ammoType === 'arrow') {
          const isBolt = low.includes('bolt') || item.weaponType === 'Crossbow';
          const isBullet = low.includes('bullet') || item.weaponType === 'Sling';
          matches = !isBolt && !isBullet && (low.includes('arrow') || item.weaponType === 'Bow');
        } else if (ammoType === 'bolt') {
          const isArrow = low.includes('arrow') || item.weaponType === 'Bow';
          const isBullet = low.includes('bullet') || item.weaponType === 'Sling';
          matches = !isArrow && !isBullet && (low.includes('bolt') || item.weaponType === 'Crossbow');
        } else if (ammoType === 'bullet') {
          const isArrow = low.includes('arrow') || item.weaponType === 'Bow';
          const isBolt = low.includes('bolt') || item.weaponType === 'Crossbow';
          matches = !isArrow && !isBolt && (low.includes('bullet') || low.includes('sling') || low.includes('stone') || item.weaponType === 'Sling');
        }

        // Exclude weapons from ammo list unless it is a thrown weapon for thrown mode
        if (item.category === 'Weapon' && ammoType !== 'thrown') {
          matches = false;
        }

        if (matches) {
          seenNames.add(low);
          matchingAmmo.push(item);
        }
      });

      if (ammoSelect) {
        let curSel = character.tactical.selectedArrow;
        if (!curSel || !matchingAmmo.some(a => a.name === curSel || a.ammoVal === curSel)) {
          curSel = matchingAmmo[0]?.name || 'Standard Arrow';
          character.tactical.selectedArrow = curSel;
        }

        ammoSelect.innerHTML = matchingAmmo.map(item => {
          const qty = Number(item.qty !== undefined ? item.qty : (item.count !== undefined ? item.count : 0));
          const isSelected = (curSel === item.name || curSel === item.ammoVal || curSel === `inv_${item.name}`);
          const isDepleted = qty <= 0;
          const icon = isDepleted ? '⚠️' : '🏹';
          return `<option value="${UI.escapeAttr(item.name)}" ${isSelected ? 'selected' : ''} ${isDepleted ? 'class="text-rose-400 font-bold"' : ''}>${icon} ${UI.escapeHtml(item.name)}</option>`;
        }).join('');
      }

      updateRangedArrowDescription();
    }

    function updateRangedArrowDescription() {
      const arrowSel = document.getElementById('combat-ranged-arrow-select');
      const qtyBadge = document.getElementById('combat-ammo-qty-badge');
      if (!arrowSel) return;
      const chosenName = arrowSel.value || character.tactical?.selectedArrow || 'Standard Arrow';
      const item = getAmmunitionItemByName(chosenName);
      const qty = item ? Number(item.qty !== undefined ? item.qty : (item.count !== undefined ? item.count : 0)) : 0;

      if (qtyBadge) {
        if (qty <= 0) {
          qtyBadge.className = 'shrink-0 font-mono font-bold text-xs px-2.5 py-1 rounded bg-rose-950/60 border border-rose-500/60 text-rose-300 whitespace-nowrap shadow-sm';
          qtyBadge.textContent = '0 Left';
          qtyBadge.title = 'Ammunition depleted!';
        } else {
          qtyBadge.className = 'shrink-0 font-mono font-bold text-xs px-2.5 py-1 rounded bg-slate-950 border border-amber-500/40 text-emerald-400 whitespace-nowrap shadow-sm';
          qtyBadge.textContent = `${qty} Left`;
          qtyBadge.title = `Remaining: ${qty}`;
        }
      }
    }

    function onRangedArrowChange() {
      const arrowSel = document.getElementById('combat-ranged-arrow-select');
      if (!arrowSel) return;
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        if (!CharStore.getDoc() && typeof character !== 'undefined') CharStore._syncExternalCharacterRef(character);
        CharStore.dispatch({
          type: 'combat/setAmmoSelection',
          payload: { selectedArrow: arrowSel.value },
          label: 'Select Ammunition',
          meta: { label: 'Select Ammunition', cloudSync: false }
        });
        if (typeof CharStore.getDoc === 'function') {
          const latest = CharStore.getDoc();
          if (latest) character = latest;
        }
      } else {
        if (!character.tactical) character.tactical = {};
        character.tactical.selectedArrow = arrowSel.value;
        saveStateToStorage(false);
      }
      if (!_isCalmCombatOwned()) {
        updateRangedArrowDescription();
        recalculateOffense();
      } else if (typeof CharStore === 'undefined') {
        if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
          window.Sheet.bus.emit(['combat'], { source: 'combat:ammo' });
        }
      }
    }

    function selectCombatAmmoPin(ammoName, explicitVal) {
      if (!character) return;
      const val = explicitVal || ammoName;
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        if (!CharStore.getDoc() && typeof character !== 'undefined') CharStore._syncExternalCharacterRef(character);
        CharStore.dispatch({
          type: 'combat/setAmmoSelection',
          payload: { selectedArrow: val },
          label: `Equip Ammo: ${ammoName}`,
          meta: { label: `Equip Ammo: ${ammoName}`, cloudSync: false }
        });
        if (typeof CharStore.getDoc === 'function') {
          const latest = CharStore.getDoc();
          if (latest) character = latest;
        }
      } else {
        if (!character.tactical) character.tactical = {};
        character.tactical.selectedArrow = val;
        saveStateToStorage(false);
      }

      const arrowSel = document.getElementById('combat-ranged-arrow-select');
      if (arrowSel) {
        if (Array.from(arrowSel.options).some(o => o.value === val)) {
          arrowSel.value = val;
        }
      }

      if (!_isCalmCombatOwned()) {
        updateRangedArrowDescription();
        recalculateOffense();
      }

      showDiceTopToast({
        icon: '🏹',
        title: 'Ammunition Equipped: ' + ammoName,
        breakdown: 'Active ammunition updated for ranged attacks.',
        total: 'Equipped'
      });
    }

    function getAmmoValFromName(name) {
      if (!name) return 'standard';
      const low = name.toLowerCase();
      if (low.includes('masterwork')) return 'masterwork';
      if (low.includes('+2')) return 'plus2';
      if (low.includes('+1')) return 'plus1';
      if (low.includes('fire')) return 'fire';
      if (low.includes('acid')) return 'acid';
      if (low.includes('shock')) return 'shock';
      if (low.includes('silver')) return 'silver';
      if (low.includes('cold iron')) return 'cold_iron';
      if (low.includes('adamantine')) return 'adamantine';
      if (low.includes('blunt')) return 'blunt';
      if (low.includes('stone')) return 'stone';
      return name;
    }

    // --- RANGED COMBAT & TACTICAL MODIFIERS ENGINE (AREA 2) ---
    function renderRangedModifiersGrid() {
      populateRangedWeaponAndAmmoUI();
    }

    function onRangedModifierToggle(modKey) {
      if (!character.tactical) character.tactical = {};
      let usedStore = false;
      if (modKey.startsWith('mode|')) {
        const [, entryId, modeId] = modKey.split('|');
        const am = RuleEngine.getActivationModes(character).find(x => x.entryId === entryId);
        const maxActive = Math.max(1, Number(am?.maxActive) || 1);
        const activeIds = Array.isArray(am?.activeModeIds) ? am.activeModeIds : (am && am.activeIdx >= 0 ? [am.modes[am.activeIdx].id] : []);
        const isAlreadyOn = activeIds.includes(modeId);
        if (!isAlreadyOn && typeof RuleEngine.getEligibleOnEnterSpells === 'function') {
          const onEnter = RuleEngine.getEligibleOnEnterSpells(character, entryId, modeId);
          if (onEnter && onEnter.found && onEnter.unlocked && Array.isArray(onEnter.spells) && onEnter.spells.length > 0) {
            openOnEnterCastModal(entryId, modeId, onEnter, maxActive);
            return;
          }
        }
        CharStore.dispatch({
          type: 'combat/setActiveMode',
          payload: { entryId, modeId: maxActive > 1 ? modeId : (isAlreadyOn ? null : modeId), maxActive },
          label: `Toggle Mode: ${modeId}`,
          meta: { label: `Toggle Mode: ${modeId}`, cloudSync: false }
        });
        const out = typeof CharStore.getLastOutcome === 'function' ? CharStore.getLastOutcome() : null;
        if (out && out.status === 'mode_limit_reached' && typeof showToast === 'function') {
          showToast(`Maximum ${out.maxActive} active modes reached for this ability.`, 'warning');
        }
        if (typeof ensureActiveModifiersPool === 'function') ensureActiveModifiersPool();
        patchCockpitDOM({ defense: true, offense: true, ranged: true });
        return;
      }
      if (modKey.startsWith('pin_')) {
        const pinName = modKey.replace('pin_', '');
        const allPins = getAllCombatPins();
        const pin = allPins.find(p => p.name === pinName);
        if (pin) {
          pin.active = !pin.active;
        }
      } else if (typeof CharStore !== 'undefined' && CharStore.dispatch) {
        CharStore.dispatch({
          type: 'combat/toggleTacticalMod',
          payload: { key: modKey },
          label: `Toggle Ranged Modifier: ${modKey}`,
          meta: { label: `Toggle Ranged Modifier: ${modKey}`, cloudSync: false }
        });
        usedStore = true;
      } else {
        character.tactical[modKey] = !character.tactical[modKey];
      }
      if (!_isCalmCombatOwned()) {
        renderRangedModifiersGrid();
        recalculateOffense();
        if (typeof renderWeaponSetsUI === 'function') {
          try { renderWeaponSetsUI(); } catch (e) { reportError('char_combat:onRangedModifierToggle', e); }
        }
      } else {
        if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
          window.Sheet.bus.emit(['combat'], { source: 'combat:rangedMod' });
        }
        if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
          window.Sheet.play.scheduleRender({ dirty: ['offense'] });
        }
      }
      if (!usedStore) saveStateToStorage(false);
    }

    function toggleExpandRangedModifiersGrid() {
      window.combatRangedModifiersGridExpanded = !window.combatRangedModifiersGridExpanded;
      renderRangedModifiersGrid();
    }

    // Surgical <1.5ms Cockpit Tactical Patch: updates ONLY AC, Attack Chain, Modifier Grids & HUD without
    // rebuilding unrelated Spell/Consumable/Companion/Pin drawers or marking other tabs dirty.
    function patchCockpitDOM(options = {}) {
      if (!character) return;
      if (window.DnDUI && typeof window.DnDUI.renderConditionWarningBanner === 'function') {
        window.DnDUI.renderConditionWarningBanner(character, 'combat-condition-warning-banner');
      }
      const dirty = ['turn'];
      if (options.offense !== false || options.ranged) dirty.push('offense');
      if (options.defense !== false) dirty.push('drawers');
      if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
        window.Sheet.play.scheduleRender({ dirty });
      }
    }
    window.patchCockpitDOM = patchCockpitDOM;

    function toggleFixedMeleeModifier(key) {
      if (!character) return;
      CharStore.dispatch({
        type: 'combat/toggleTacticalMod',
        payload: { key },
        label: `Toggle Tactical Modifier: ${key}`,
        meta: { label: `Toggle Tactical Modifier: ${key}`, cloudSync: false }
      });
      patchCockpitDOM();
    }

    function toggleDefensiveCastingModifier() {
      if (!character) return;
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        if (!CharStore.getDoc() && typeof character !== 'undefined') CharStore._syncExternalCharacterRef(character);
        CharStore.dispatch({
          type: 'combat/toggleTacticalMod',
          payload: { key: 'defensiveCastingActive' },
          label: 'Toggle Defensive Casting',
          meta: { label: 'Toggle Defensive Casting', cloudSync: false }
        });
        if (typeof CharStore.getDoc === 'function') {
          const latest = CharStore.getDoc();
          if (latest) character = latest;
        }
      } else {
        if (!character.tactical) character.tactical = {};
        character.tactical.defensiveCastingActive = !character.tactical.defensiveCastingActive;
        saveStateToStorage(false);
      }
      if (!_isCalmCombatOwned()) {
        renderSpellTacticalModifiers();
        if (typeof recalculateCombatSpell === 'function') recalculateCombatSpell();
      }
    }

    function getMeleeDynamicModifiers() {
      if (!character || !character.tacticalRiders) return [];
      return (character.tacticalRiders || []).filter(m => {
        if (!m || !m.name) return false;
        if (m.name.includes('TWF')) return false;
        if (m.combatScope === 'ranged' || m.combatScope === 'defense' || m.combatScope === 'general' || m.combatScope === 'spell' || m.combatScope === 'utility' || m.scope === 'Ranged Only') return false;
        const n = m.name.toLowerCase();
        if (n.includes('acid arrow') || n.includes('fireball') || n.includes('scorching ray') || n.includes('magic missile') || n.includes('ray of frost') || n.includes('disintegrate')) return false;
        if (n.includes('arrow') && !n.includes('enhance arrow') && !n.includes('blade of blood')) return false;
        const dbEntry = typeof findMasterItem === 'function' ? findMasterItem(m.name) : null;
        if (dbEntry) {
          if (['ranged_touch', 'melee_touch', 'spell_auto', 'saving_throw', 'ammunition', 'weapon', 'shield'].includes(dbEntry.attackType)) {
            return false;
          }
          if (dbEntry.combatScope === 'ranged' || dbEntry.scope === 'Ranged Only') return false;
        }
        return (m.combatScope === 'melee' || m.combatScope === 'both' || !m.combatScope);
      });
    }

    function getDefenseDynamicModes() {
      if (!character || !character.tacticalRiders) return [];
      return (character.tacticalRiders || []).filter(m => m && m.name && m.combatScope === 'defense');
    }

    function toggleMeleeReorderMode() {
      window.meleeReorderModeActive = !window.meleeReorderModeActive;
      const btnText = document.getElementById('melee-reorder-btn-text');
      const btn = document.getElementById('btn-melee-reorder-toggle');
      if (btnText) btnText.textContent = window.meleeReorderModeActive ? 'Done ✓' : 'Reorder';
      if (btn) {
        if (window.meleeReorderModeActive) {
          btn.className = 'ui-btn-xs h-6 text-[10px] text-emerald-300 bg-emerald-950/70 hover:bg-emerald-900 font-bold flex items-center gap-1 cursor-pointer px-2 rounded-md border border-emerald-600 transition';
        } else {
          btn.className = 'ui-btn-xs h-6 text-[10px] text-amber-400 hover:text-amber-200 font-bold flex items-center gap-1 cursor-pointer bg-slate-900 hover:bg-slate-800 px-2 rounded-md border border-slate-800 transition';
        }
      }
      renderOffenseModifiersGrid();
    }

    function moveMeleeModifierOrder(idx, delta, event) {
      if (event) {
        event.stopPropagation();
        event.preventDefault();
      }
      if (!character || !character.tacticalRiders) return;

      const dynamicMods = getMeleeDynamicModifiers();
      const currentMod = dynamicMods[idx];
      const targetMod = dynamicMods[idx + delta];
      if (!currentMod || !targetMod) return;

      const idxA = character.tacticalRiders.indexOf(currentMod);
      const idxB = character.tacticalRiders.indexOf(targetMod);
      if (idxA === -1 || idxB === -1) return;

      const temp = character.tacticalRiders[idxA];
      character.tacticalRiders[idxA] = character.tacticalRiders[idxB];
      character.tacticalRiders[idxB] = temp;

      saveStateToStorage(true);
      renderOffenseModifiersGrid();
    }

    function resolveV2CombatEntry(id, fallbackName) {
      if (id && typeof SrdCompendium !== 'undefined' && typeof SrdCompendium.getById === 'function') {
        const byId = SrdCompendium.getById(id);
        if (byId) return byId;
      }
      if (typeof findMasterItem === 'function') {
        return (id && findMasterItem(id)) || (fallbackName && findMasterItem(fallbackName)) || null;
      }
      return null;
    }

    function extractRangedV2Bonus(entry, fallbackAtk = 0, fallbackDmg = 0, fallbackType = 'untyped') {
      const effects = Array.isArray(entry?.effects) ? entry.effects : [];
      let atk = 0;
      let dmg = 0;
      let hasAtkMod = false;
      let hasDmgMod = false;
      let bonusType = '';
      const walkEffects = (list) => {
        (list || []).forEach(blk => {
          if (!blk) return;
          if (blk.type === 'when') {
            if (Array.isArray(blk.then)) walkEffects(blk.then);
            if (Array.isArray(blk.effects)) walkEffects(blk.effects);
            return;
          }
          if (blk.type !== 'stat' || !Array.isArray(blk.targets)) return;
          const val = Number(blk.value ?? 0);
          if (!Number.isFinite(val)) return;
          const btype = blk.btype || '';
          blk.targets.forEach(rawT => {
            const t = String(rawT || '').toLowerCase();
            if (t === 'attack' || t === 'attack.all' || t === 'attack.weapon' || t === 'attack.ranged' || t === 'rangedattack') {
              atk += val;
              hasAtkMod = true;
              if (!bonusType && btype) bonusType = btype;
            } else if (t === 'damage' || t === 'damage.all' || t === 'damage.weapon' || t === 'damage.ranged' || t === 'rangeddamage') {
              dmg += val;
              hasDmgMod = true;
              if (!bonusType && btype) bonusType = btype;
            }
          });
        });
      };
      walkEffects(effects);
      return {
        atk: hasAtkMod ? atk : fallbackAtk,
        dmg: hasDmgMod ? dmg : fallbackDmg,
        bonusType: bonusType || fallbackType
      };
    }

    function getQualifiedRangedModifiersList() {
      if (!character) return [];
      if (!character.tactical) character.tactical = {};
      const t = character.tactical;
      const featsList = character.feats || [];
      const hasPBS = featsList.some(f => {
        const n = (typeof f === 'string' ? f : f.name || '').toLowerCase();
        return n.includes('point blank') || (Array.isArray(f.tags) && f.tags.includes('point blank'));
      });
      const hasFar = featsList.some(f => {
        const n = (typeof f === 'string' ? f : f.name || '').toLowerCase();
        return n.includes('far shot') || (Array.isArray(f.tags) && f.tags.includes('far shot'));
      });
      const hasRapid = featsList.some(f => {
        const n = (typeof f === 'string' ? f : f.name || '').toLowerCase();
        return n.includes('rapid shot') || (Array.isArray(f.tags) && f.tags.includes('rapid shot'));
      });
      const hasMany = featsList.some(f => {
        const n = (typeof f === 'string' ? f : f.name || '').toLowerCase();
        return n.includes('manyshot') || (Array.isArray(f.tags) && f.tags.includes('manyshot'));
      });

      const specials = (character.specialAbilities || []).concat(character.classFeatures || []);
      const hasEnhanceArrow = specials.some(s => {
        const n = (typeof s === 'string' ? s : s.name || '').toLowerCase();
        return n.includes('enhance arrow') || (Array.isArray(s.tags) && s.tags.includes('enhance arrow'));
      });
      const hasSneak = characterHasSneakAttack(character);

      const knownSpells = character.spellcasting?.knownSpells || [];
      const hasTrueStrike = knownSpells.some(s => {
        const n = (typeof s === 'string' ? s : s.name || '').toLowerCase();
        return n.includes('true strike') || (Array.isArray(s.tags) && s.tags.includes('true strike'));
      });

      const inv = (character.inventory || []).concat(character.gearPool || []);
      const hasBootsHaste = inv.some(i => {
        const n = (typeof i === 'string' ? i : i.name || '').toLowerCase();
        const tags = Array.isArray(i.tags) ? i.tags.map(t => String(t).toLowerCase()) : [];
        return tags.includes('haste') || tags.includes('speed') || n.includes('boots of speed') || n.includes('haste');
      });
      const hasWitchlight = inv.some(i => {
        const n = (typeof i === 'string' ? i : i.name || '').toLowerCase();
        const tags = Array.isArray(i.tags) ? i.tags.map(t => String(t).toLowerCase()) : [];
        return tags.includes('witchlight') || n.includes('witchlight');
      });

      const qualifiedRangedList = [];

      if (hasPBS) {
        const pbsEntry = featsList.find(f => f && typeof f === 'object' && (f.id === 'feat-point-blank-shot' || f.ruleFlags?.pointBlankShot || (f.name || '').toLowerCase().includes('point blank')));
        const dbPBS = (Array.isArray(pbsEntry?.effects) && pbsEntry.effects.length > 0)
          ? pbsEntry
          : resolveV2CombatEntry('feat-point-blank-shot', 'Point Blank Shot');
        const pbsV2 = extractRangedV2Bonus(dbPBS, 1, 1, 'untyped');
        qualifiedRangedList.push({
          id: 'pointBlankShot',
          name: 'Point Blank',
          source: 'Feat',
          bonusStr: `+${pbsV2.atk} Atk / +${pbsV2.dmg} Dmg`,
          bonusAtk: pbsV2.atk,
          bonusDmg: pbsV2.dmg,
          bonusType: pbsV2.bonusType,
          combatScope: 'ranged',
          active: !!t.pointBlankShot,
          activeClass: 'border-amber-500 bg-amber-950/40 text-amber-200 shadow-sm'
        });
      }

      // Situational: Range Increment (Distance penalty)
      qualifiedRangedList.push({
        id: 'rangePenalty',
        name: 'Range Increment',
        source: 'Distance',
        bonusStr: hasFar ? '-1 Atk (Far Shot)' : '-2 Atk / Increment',
        bonusAtk: hasFar ? -1 : -2,
        bonusDmg: 0,
        bonusType: 'penalty',
        combatScope: 'ranged',
        active: !!t.rangePenalty,
        activeClass: 'border-orange-500 bg-orange-950/40 text-orange-200 shadow-sm'
      });

      if (hasRapid) {
        qualifiedRangedList.push({
          id: 'rapidShot',
          name: 'Rapid Shot',
          source: 'Feat',
          bonusStr: '-2 Atk / +1 Shot',
          bonusAtk: -2,
          bonusDmg: 0,
          bonusType: 'penalty',
          combatScope: 'ranged',
          active: !!t.rapidShot,
          activeClass: 'border-rose-500 bg-rose-950/40 text-rose-200 shadow-sm'
        });
      }

      if (hasMany) {
        qualifiedRangedList.push({
          id: 'manyshot',
          name: 'Manyshot',
          source: 'Feat',
          bonusStr: '-4 Atk / 2x Arrows',
          bonusAtk: -4,
          bonusDmg: 0,
          bonusType: 'penalty',
          combatScope: 'ranged',
          active: !!t.manyshot,
          activeClass: 'border-amber-500 bg-amber-950/40 text-amber-200 shadow-sm'
        });
      }

      if (hasEnhanceArrow) {
        const eaObj = specials.find(s => s && typeof s === 'object' && (s.id === 'cab-enhance-arrow' || s.ruleFlags?.enhanceArrow || (s.name || '').toLowerCase().includes('enhance arrow')));
        const dbEA = (Array.isArray(eaObj?.effects) && eaObj.effects.length > 0)
          ? eaObj
          : resolveV2CombatEntry('cab-enhance-arrow', 'Enhance Arrow');
        const eaV2 = extractRangedV2Bonus(dbEA, 1, 1, eaObj?.bonusType || 'enhancement');

        qualifiedRangedList.push({
          id: 'enhanceArrow',
          name: 'Enhance Arrow',
          source: 'Ability',
          bonusStr: `+${eaV2.atk} Atk / +${eaV2.dmg} Dmg`,
          bonusAtk: eaV2.atk,
          bonusDmg: eaV2.dmg,
          bonusType: eaV2.bonusType,
          combatScope: 'ranged',
          active: !!t.enhanceArrow,
          activeClass: 'border-emerald-500 bg-emerald-950/40 text-emerald-200 shadow-sm'
        });
      }

      if (hasTrueStrike) {
        qualifiedRangedList.push({
          id: 'trueStrike',
          name: 'True Strike',
          source: 'Spell',
          bonusStr: '+20 Atk',
          bonusAtk: 20,
          bonusDmg: 0,
          bonusType: 'insight',
          combatScope: 'ranged',
          active: !!t.trueStrike,
          activeClass: 'border-sky-500 bg-sky-950/40 text-sky-200 shadow-sm'
        });
      }

      if (hasSneak) {
        const dbSA = typeof findMasterItem === 'function' ? findMasterItem('Sneak Attack') : null;
        const saPart = (Array.isArray(dbSA?.effects) ? (dbSA.effects.find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'))?.dice || null) : null);
        const saDice = saPart || dbSA?.dice || '1d6';
        qualifiedRangedList.push({
          id: 'sneakAttack',
          name: 'Sneak Attack',
          source: 'Precision',
          bonusStr: `+${saDice} Damage`,
          bonusAtk: 0,
          bonusDmg: 0,
          dice: saDice,
          bonusType: 'precision',
          combatScope: 'ranged',
          active: !!t.sneakAttack,
          activeClass: 'border-amber-500 bg-amber-950/40 text-amber-200 shadow-sm'
        });
      }

      if (hasBootsHaste) {
        qualifiedRangedList.push({
          id: 'bootsHaste',
          name: 'Boots (Haste)',
          source: 'Item',
          bonusStr: '+1 Atk / Extra Shot',
          bonusAtk: 1,
          bonusDmg: 0,
          bonusType: 'untyped',
          combatScope: 'ranged',
          active: !!t.bootsHaste,
          activeClass: 'border-purple-500 bg-purple-950/40 text-purple-200 shadow-sm'
        });
      }

      if (hasWitchlight) {
        qualifiedRangedList.push({
          id: 'witchlightSpeed',
          name: 'Witchlight Speed',
          source: 'Item',
          bonusStr: '+20 ft Speed',
          bonusAtk: 0,
          bonusDmg: 0,
          bonusType: 'untyped',
          combatScope: 'ranged',
          active: !!t.witchlightSpeed,
          activeClass: 'border-indigo-500 bg-indigo-950/40 text-indigo-200 shadow-sm'
        });
      }

      // Also include any pinned items in offense_ranged (excluding ammunitions)
      if (typeof getPinsForDrawer === 'function') {
        const rangedPins = getPinsForDrawer('offense_ranged');
        rangedPins.forEach(pin => {
          if (!pin || !pin.name) return;
          const pNameLower = pin.name.toLowerCase().trim();
          if (pNameLower.includes('arrow') || pNameLower.includes('bolt') || pNameLower.includes('bullet') || pin.sourceType === 'Ammunition' || pin.attackType === 'ammunition') {
            return;
          }
          if (qualifiedRangedList.some(q => q.name.toLowerCase().trim() === pNameLower)) return;

          const dbEntry = resolveV2CombatEntry(pin.baseItemId || pin.id, pin.name);
          const dbPartDice = (Array.isArray(dbEntry?.effects) && dbEntry.effects.find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'))?.dice) || '';
          const pinV2 = extractRangedV2Bonus(dbEntry, Number(pin.bonusAtk ?? 0), Number(pin.bonusDmg ?? 0), dbEntry?.bonusType || pin.bonusType || 'untyped');
          qualifiedRangedList.push({
            id: `pin_${pin.name}`,
            pinRef: pin,
            name: pin.name,
            source: pin.sourceType || dbEntry?.type || 'Pin',
            bonusStr: pin.badge || dbEntry?.benefit || '+ Pin',
            bonusAtk: pinV2.atk,
            bonusDmg: pinV2.dmg,
            dice: dbPartDice || dbEntry?.dice || pin.dice || '',
            bonusType: pinV2.bonusType,
            combatScope: 'ranged',
            active: Boolean(pin.active),
            activeClass: 'border-sky-500 bg-sky-950/40 text-sky-200 shadow-sm'
          });
        });
      }

      // Mode chips scoped `ranged` / `both` (same switch as the melee grid: character.activeModes[entryId]).
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActivationModes === 'function') {
        RuleEngine.getActivationModes(character).forEach(am => {
          am.modes.forEach(m => {
            if (m.isOff || (m.combatScope !== 'ranged' && m.combatScope !== 'both')) return;
            const lbl = m.label || '';
            const paren = lbl.indexOf('(') >= 0 ? lbl.slice(lbl.indexOf('(') + 1, lbl.lastIndexOf(')') > lbl.indexOf('(') ? lbl.lastIndexOf(')') : undefined) : '';
            qualifiedRangedList.push({
              id: 'mode|' + am.entryId + '|' + m.id,
              name: m.name,
              source: am.name,
              bonusStr: UI.escapeHtml(String(paren || (lbl !== m.name ? lbl : '') || 'Toggle').split(';')[0].trim()),
              combatScope: m.combatScope,
              modeEntryId: am.entryId,
              modeId: m.id,
              active: am.activeIdx === m.idx
            });
          });
        });
      }

      // Apply Custom Order Sort
      if (Array.isArray(character.tactical?.rangedModifierOrder) && character.tactical.rangedModifierOrder.length > 0) {
        const orderMap = character.tactical.rangedModifierOrder;
        qualifiedRangedList.sort((a, b) => {
          const idxA = orderMap.indexOf(a.id);
          const idxB = orderMap.indexOf(b.id);
          if (idxA !== -1 && idxB !== -1) return idxA - idxB;
          if (idxA !== -1) return -1;
          if (idxB !== -1) return 1;
          return 0;
        });
      }

      return qualifiedRangedList;
    }

    function toggleRangedReorderMode() {
      window.rangedReorderModeActive = !window.rangedReorderModeActive;
      const btnText = document.getElementById('ranged-reorder-btn-text');
      const btn = document.getElementById('btn-ranged-reorder-toggle');
      if (btnText) btnText.textContent = window.rangedReorderModeActive ? 'Done ✓' : 'Reorder';
      if (btn) {
        if (window.rangedReorderModeActive) {
          btn.className = 'ui-btn-xs h-6 text-[10px] text-emerald-300 bg-emerald-950/70 hover:bg-emerald-900 font-bold flex items-center gap-1 cursor-pointer px-2 rounded-md border border-emerald-600 transition';
        } else {
          btn.className = 'ui-btn-xs h-6 text-[10px] text-amber-400 hover:text-amber-200 font-bold flex items-center gap-1 cursor-pointer bg-slate-900 hover:bg-slate-800 px-2 rounded-md border border-slate-800 transition';
        }
      }
      renderRangedModifiersGrid();
    }

    function moveRangedModifierOrder(idx, delta, event) {
      if (event) {
        event.stopPropagation();
        event.preventDefault();
      }
      if (!character) return;
      if (!character.tactical) character.tactical = {};

      const list = getQualifiedRangedModifiersList();
      const targetIdx = idx + delta;
      if (idx < 0 || idx >= list.length || targetIdx < 0 || targetIdx >= list.length) return;

      const orderList = list.map(m => m.id);
      const item = orderList.splice(idx, 1)[0];
      orderList.splice(targetIdx, 0, item);

      character.tactical.rangedModifierOrder = orderList;
      saveStateToStorage(false);
      renderRangedModifiersGrid();
    }

    function getResolvedOffHandWeapon(character) {
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveWieldableGear === 'function') {
        const wield = RuleEngine.resolveWieldableGear(character);
        if (wield && wield.offHandBlocked) return null;
      }
      const sets = character.tactical?.weaponSets;
      const isDualSets = sets && Array.isArray(sets.activeSets) && sets.activeSets.includes(2) && sets.set2?.mainWeapon && sets.set2.mainWeapon !== 'None';
      const currentOffHandName = (character.activeOffHand && character.activeOffHand !== 'None')
        ? character.activeOffHand
        : (isDualSets ? sets.set2.mainWeapon : 'None');
      if (!currentOffHandName || currentOffHandName === 'None' || currentOffHandName === '-') {
        return null;
      }

      const fromWeps = (character.weapons || []).find(w => w && w.name === currentOffHandName);
      if (fromWeps && typeof hydrateGearItemStats === 'function') hydrateGearItemStats(fromWeps);
      if (typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon && RuleEngine.isDoubleWeapon(fromWeps || currentOffHandName) && RuleEngine.getDoubleWeaponOffHandHeadStats) {
        return RuleEngine.getDoubleWeaponOffHandHeadStats(fromWeps || currentOffHandName);
      }
      if (fromWeps) {
        const enriched = { ...fromWeps, name: currentOffHandName, grip: 'Off-Hand' };
        if (RuleEngine && RuleEngine.isLightWeapon && RuleEngine.isLightWeapon(enriched)) enriched.isLight = true;
        return enriched;
      }

      const offHandItem = character.bodySlots?.offHand;
      if (offHandItem && offHandItem.name === currentOffHandName) {
        if (typeof hydrateGearItemStats === 'function') hydrateGearItemStats(offHandItem);
        const isShield = offHandItem.category === 'Shield' || (offHandItem.desc && offHandItem.desc.toLowerCase().includes('shield'));
        if (isShield) {
          // Single canonical bash weapon (dice by shield size, enhancement per item.bash.mode); null = cannot bash.
          return RuleEngine.buildShieldBashWeapon(offHandItem, character);
        }
        const enrichedOff = { ...offHandItem, name: currentOffHandName, grip: 'Off-Hand' };
        if (RuleEngine && RuleEngine.isLightWeapon && RuleEngine.isLightWeapon(enrichedOff)) enrichedOff.isLight = true;
        return enrichedOff;
      }

      const everywhere = findWeaponEverywhere(currentOffHandName);
      if (everywhere) {
        const res = { ...everywhere, grip: 'Off-Hand' };
        if (RuleEngine && RuleEngine.isLightWeapon && RuleEngine.isLightWeapon(res)) res.isLight = true;
        return res;
      }

      return null;
    }

    function computeCombatAttackChain(character) {
      if (window._combatOffenseMode === 'ranged') {
        const bab = Number(character.bab) || 0;
        const dexMod = RuleEngine ? RuleEngine.getAbilityMod(character.abilities?.dex || 10) : 3;
        const strMod = RuleEngine ? RuleEngine.getAbilityMod(character.abilities?.str || 10) : 0;
        const t = character.tactical || {};

        const activeRangedWep = getActiveCombatRangedWeapon(character);
        const at = activeRangedWep.ammoType || 'arrow';

        const hasPBS = characterHasFeat(character, 'Point Blank');
        const hasRapid = characterHasFeat(character, 'Rapid Shot');
        const hasMany = characterHasFeat(character, 'Manyshot');
        const hasPrecise = characterHasFeat(character, 'Precise Shot');
        const hasHaste = characterHasItem(character, 'Boots of Speed') || characterHasBuff(character, 'Haste');
        const hasSneak = characterHasSneakAttack(character);

        let arrowAtk = 0;
        let arrowDmgBonus = 0;
        let arrowExtraDice = '';
        let arrowType = activeRangedWep.dmgType || 'Piercing';
        const selArrow = t.selectedArrow || 'standard';

        if (selArrow === 'masterwork') {
          arrowAtk = 1;
        } else if (selArrow === 'plus1') {
          arrowAtk = 1;
          arrowDmgBonus = 1;
        } else if (selArrow === 'plus2') {
          arrowAtk = 2;
          arrowDmgBonus = 2;
        } else if (selArrow === 'silver') {
          arrowDmgBonus = -1;
        } else if (selArrow === 'stone') {
          arrowAtk = -1;
        } else if (selArrow === 'fire') {
          arrowExtraDice = '1d6';
        } else if (selArrow === 'acid') {
          arrowExtraDice = '1d6';
        } else if (selArrow === 'shock') {
          arrowExtraDice = '1d6';
        } else if (selArrow === 'blunt') {
          arrowType = 'Bludgeoning';
        }

        let netRangedMod = 0;
        if (t.targetInMelee && !hasPrecise) netRangedMod -= 4;
        if (t.coverPenalty) netRangedMod -= 4;

        let flatDmg = arrowDmgBonus;

        const qualifiedRanged = typeof getQualifiedRangedModifiersList === 'function' ? getQualifiedRangedModifiersList() : [];
        qualifiedRanged.forEach(m => {
          if (m && m.active) {
            if (m.bonusAtk) netRangedMod += Number(m.bonusAtk);
            if (m.bonusDmg) flatDmg += Number(m.bonusDmg);
            if (m.dice) arrowExtraDice = arrowExtraDice ? `${arrowExtraDice} + ${m.dice}` : m.dice;
          }
        });
        if (at === 'thrown' && strMod > 0) flatDmg += strMod;

        let rawDice = activeRangedWep.dice || '1d8';
        if (selArrow === 'stone' && at === 'bullet') rawDice = '1d3';

        let baseDice = rawDice;
        if (t.manyshot && hasMany) {
          if (rawDice === '1d8') baseDice = '2d8';
          else if (rawDice === '1d6') baseDice = '2d6';
          else if (rawDice === '1d10') baseDice = '2d10';
          else if (rawDice === '1d4') baseDice = '2d4';
        }

        const critStr = (typeof activeRangedWep?.crit === 'string')
          ? activeRangedWep.crit
          : (activeRangedWep?.critMin ? `${activeRangedWep.critMin}-20 / x${activeRangedWep.critMult || 2}` : '20 / x3');
        let critMin = activeRangedWep?.critMin || 20;
        let critMult = activeRangedWep?.critMult || 3;
        if (critStr.includes('19-20')) {
          critMin = 19;
          critMult = 2;
        } else if (critStr.includes('x2')) {
          critMin = 20;
          critMult = 2;
        }

        let engineRangedEval = null;
        if (typeof RuleEngine !== 'undefined' && RuleEngine.evaluateWeaponAttack) {
          try {
            const rangedRiderKey = getRiderWeaponKey(activeRangedWep, activeRangedWep.name, false);
            engineRangedEval = RuleEngine.evaluateWeaponAttack(character, activeRangedWep, {
              grip: 'Ranged',
              manyshot: !!(t.manyshot && hasMany),
              activeRiders: getSessionActiveRiders(rangedRiderKey)
            });
          } catch (e) {
            if (typeof reportError === 'function') reportError('char_combat.getAttackChain.rangedEval', e);
          }
        }

        const rangedEval = {
          critMin: critMin,
          critMult: critMult,
          chargeMultiplier: 1,
          baseDice: baseDice,
          netFlatDamage: flatDmg,
          chargeFlatDamage: flatDmg,
          damageType: arrowType,
          extraDice: arrowExtraDice,
          extraDamageParts: Array.isArray(engineRangedEval?.extraDamageParts) ? engineRangedEval.extraDamageParts : [],
          activeSituationalDamageParts: Array.isArray(engineRangedEval?.activeSituationalDamageParts) ? engineRangedEval.activeSituationalDamageParts : [],
          situationalDamageParts: Array.isArray(engineRangedEval?.situationalDamageParts) ? engineRangedEval.situationalDamageParts : [],
          critOnlyDamageParts: Array.isArray(engineRangedEval?.critOnlyDamageParts) ? engineRangedEval.critOnlyDamageParts : [],
          attackBonusItems: Array.isArray(engineRangedEval?.attackBonusItems) ? engineRangedEval.attackBonusItems : [],
          damageBonusItems: Array.isArray(engineRangedEval?.damageBonusItems) ? engineRangedEval.damageBonusItems : []
        };

        const effRangedBab = Number(character.effectiveBab ?? character.bab) || 0;
        const engineBaseRangedAtk = (engineRangedEval && Number.isFinite(Number(engineRangedEval.netAttackBonus)))
          ? Number(engineRangedEval.netAttackBonus)
          : (effRangedBab + dexMod);
        const firstAtk = engineBaseRangedAtk + arrowAtk + netRangedMod;
        const chain = [
          {
            id: 'ranged-1',
            label: 'Shot 1',
            hand: 'ranged',
            handLabel: 'Ranged',
            weapon: { name: activeRangedWep.name, dice: baseDice },
            bonus: firstAtk,
            evalResult: rangedEval,
            isMain: true,
            badgeColor: 'amber'
          }
        ];

        if (effRangedBab >= 6) {
          chain.push({
            id: 'ranged-2',
            label: 'Shot 2',
            hand: 'ranged',
            handLabel: 'Ranged',
            weapon: { name: activeRangedWep.name, dice: baseDice },
            bonus: firstAtk - 5,
            evalResult: rangedEval,
            isMain: true,
            badgeColor: 'amber'
          });
        }

        if (effRangedBab >= 11) {
          chain.push({
            id: 'ranged-3',
            label: 'Shot 3',
            hand: 'ranged',
            handLabel: 'Ranged',
            weapon: { name: activeRangedWep.name, dice: baseDice },
            bonus: firstAtk - 10,
            evalResult: rangedEval,
            isMain: true,
            badgeColor: 'amber'
          });
        }

        if (effRangedBab >= 16) {
          chain.push({
            id: 'ranged-4',
            label: 'Shot 4',
            hand: 'ranged',
            handLabel: 'Ranged',
            weapon: { name: activeRangedWep.name, dice: baseDice },
            bonus: firstAtk - 15,
            evalResult: rangedEval,
            isMain: true,
            badgeColor: 'amber'
          });
        }

        if (t.rapidShot && hasRapid) {
          chain.push({
            id: 'ranged-rapid',
            label: 'Rapid Shot',
            hand: 'ranged',
            handLabel: 'Extra Shot',
            weapon: { name: activeRangedWep.name, dice: baseDice },
            bonus: firstAtk,
            evalResult: rangedEval,
            isMain: false,
            badgeColor: 'cyan'
          });
        }

        const hasEngineRangedHaste = Boolean(
          character.ruleFlags?.extraAttackFullAttack ||
          (Array.isArray(rangedEval?.iteratives) && rangedEval.iteratives.length >= 2 && rangedEval.iteratives[0] === rangedEval.iteratives[1])
        );
        if ((t.bootsHaste && hasHaste) || hasEngineRangedHaste) {
          chain.push({
            id: 'ranged-haste',
            label: 'Haste Shot',
            hand: 'ranged',
            handLabel: 'Extra Shot',
            weapon: { name: activeRangedWep.name, dice: baseDice },
            bonus: firstAtk,
            evalResult: rangedEval,
            isMain: false,
            badgeColor: 'purple'
          });
        }

        return chain;
      }

      const wepName = character.activeWeapon === 'None'
        ? 'Unarmed Strike'
        : (character.activeWeapon || character.tactical?.weaponSets?.set1?.mainWeapon || 'Unarmed Strike');
      const wep = (character.weapons || []).find(w => w && w.name === wepName) || findWeaponEverywhere(wepName) || { name: 'Unarmed Strike', dice: '1d3', critMin: 20, critMult: 2, dmgType: 'Bludgeoning', isLight: true };
      if (!wep) return [];
      if (typeof hydrateGearItemStats === 'function') hydrateGearItemStats(wep);

      const isDoubleWep = RuleEngine && RuleEngine.isDoubleWeapon ? RuleEngine.isDoubleWeapon(wep) : false;
      const isTwoHand = RuleEngine.isTwoHandedWeapon(wep);
      const hasOversizedWeaponFeat = RuleEngine ? RuleEngine.hasOversizedWeaponFeat(character) : false;
      const paVal = Number(character.tactical?.powerAttack) || 0;
      const flanking = !!(character.tactical?.flanking);
      const charge = !!(character.tactical?.charge);
      const hg = character.tactical?.higherGround ?? false;

      const activeMods = (character.tacticalRiders || []).filter(m => m && m.active);
      const sets = character.tactical?.weaponSets;
      const isDualFromSets = sets && Array.isArray(sets.activeSets) && sets.activeSets.includes(1) && sets.activeSets.includes(2);
      const offHandWep = getResolvedOffHandWeapon(character);
      const hasOffHandWeapon = !!(offHandWep && offHandWep.name && offHandWep.name !== 'None' && !offHandWep.isBuckler && offHandWep.dmgType !== 'Shield');
      const wantsTWF = (isDualFromSets && hasOffHandWeapon) || (activeMods.some(m => (m.name || '').includes('TWF')) && hasOffHandWeapon);

      // D&D 3.5e RAW: Powerful Build & Monkey Grip let a creature wield a larger-size weapon, NOT turn a 2H weapon into a 1H weapon.
      const effectiveTwoHand = isTwoHand && !(isDoubleWep && wantsTWF);
      const gripSelect = document.getElementById('active-grip-select');
      const set1Grip = (sets && sets.set1 && sets.set1.grip) || wep.grip || '';
      const grip = (effectiveTwoHand ? '2-Hand' : (wantsTWF ? '1-Hand' : (set1Grip || gripSelect?.value || '1-Hand')));

      // Rule 2: If main hand is two-handed (and not a double weapon in TWF mode), TWF cannot be active
      const isTWF = !effectiveTwoHand && wantsTWF;
      const isFlurry = activeMods.some(m => (m.name || '').includes('Flurry'));

      const nonChainMods = activeMods.filter(m => {
        if (!m || !m.name) return false;
        if (m.name.includes('TWF') || m.name.includes('Flurry')) return false;
        if (m.combatScope === 'ranged' || m.scope === 'Ranged Only') return false;
        return true;
      });

      // Natural weapons (V3 `naturalWeapon` effect blocks & active Wild Shape form natural attacks).
      // When hands are melded in Wild Shape or unarmed, natural weapons ARE the full attack routine (MM Natural Weapons: no BAB iteratives).
      const wieldState = (RuleEngine && typeof RuleEngine.resolveWieldableGear === 'function')
        ? RuleEngine.resolveWieldableGear(character)
        : { activeFormActive: false, mainHandBlocked: false, offHandBlocked: false };
      const naturalWeapons = (RuleEngine && typeof RuleEngine.getNaturalWeapons === 'function') ? RuleEngine.getNaturalWeapons(character) : [];
      const isUnarmedMain = /^(unarmed strike|none|-)?$/i.test(String(wep.name || '').trim());
      const natEvalBase = { grip: '1-Hand', powerAttack: paVal, flanking, charge, higherGround: hg, activeStance: character.activeStance || 'None', customModifiers: nonChainMods };
      const hasMultiattack = naturalWeapons.length > 1 && characterHasFeat(character, 'Multiattack');
      const natSecondaryPenalty = hasMultiattack ? -2 : -5;
      const buildNaturalEntries = (list, forcedRole) => {
        const out = [];
        list.filter(nw => nw && nw.attackKind !== 'special_rake').forEach(nw => {
          for (let n = 0; n < (nw.count || 1); n++) out.push({ nw, n });
        });
        const totalCount = out.length;
        return out.map(({ nw, n }) => {
          const role = forcedRole || ((totalCount === 1 || nw.attackKind === 'primary2h') ? 'sole' : (nw.attackKind === 'secondary' ? 'secondary' : 'primary'));
          const ev = RuleEngine.evaluateWeaponAttack(character, nw, Object.assign({}, natEvalBase, { naturalRole: role, activeRiders: getSessionActiveRiders(nw.id || nw.name || '') }));
          const natPenaltyVal = role === 'secondary' ? natSecondaryPenalty : 0;
          return {
            id: 'natural-' + nw.id + '-' + n,
            label: (nw.count || 1) > 1 ? (nw.name + ' ' + (n + 1)) : nw.name,
            hand: 'natural',
            handLabel: role === 'secondary' ? 'Natural (Secondary)' : 'Natural',
            weapon: nw,
            bonus: ev.netAttackBonus + natPenaltyVal,
            evalResult: ev,
            chainPenalties: natPenaltyVal !== 0
              ? [{ label: hasMultiattack ? 'Secondary Natural (Multiattack)' : 'Secondary Natural Attack', val: natPenaltyVal }]
              : [],
            badgeColor: role === 'secondary' ? 'cyan' : 'amber',
            _naturalRole: role
          };
        });
      };

      if ((wieldState.mainHandBlocked || isUnarmedMain) && naturalWeapons.length > 0) {
        return buildNaturalEntries(naturalWeapons, null);
      }

      const mainEval = RuleEngine.evaluateWeaponAttack(character, wep, {
        grip,
        powerAttack: paVal,
        flanking,
        charge,
        higherGround: hg,
        activeStance: character.activeStance || 'None',
        customModifiers: nonChainMods,
        activeRiders: getSessionActiveRiders(getRiderWeaponKey(wep, wep.name, false))
      });

      const stripFeatPrefix = (rawStr) => String(rawStr || '')
        .replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️🥋🛡️⚡\s]+/, '')
        .replace(/^\[.*?\]\s*/, '')
        .replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️🥋🛡️⚡\s]+/, '')
        .trim();
      const rawAllFeats = [
        ...(character.feats || []).map(f => typeof f === 'string' ? f : (f?.name || '')),
        ...(character.specialAbilities || []).map(a => typeof a === 'string' ? a : (a?.name || '')),
        ...((character.levelProgression || []).filter(p => p && p.active !== false).flatMap(p => [
          ...(p.feats || []).map(f => typeof f === 'string' ? f : (f?.name || '')),
          ...(p.specialAbilities || []).map(s => typeof s === 'string' ? s : (s?.name || ''))
        ]))
      ];
      const feats = rawAllFeats.map(f => stripFeatPrefix(f).toLowerCase()).filter(Boolean);
      const hasTWF = feats.some(f => f.includes('two-weapon fighting') && !f.includes('oversized') && !f.includes('shield'));
      const hasITWF = feats.some(f => f.includes('improved two-weapon fighting'));
      const hasGTWF = feats.some(f => f.includes('greater two-weapon fighting'));
      const hasOversized = feats.some(f => f.includes('oversized two-weapon fighting'));
      const hasAgileShieldFighter = Boolean(character.ruleFlags?.agileShieldFighter) || feats.some(f => f.includes('agile shield fighter'));

      const isOffHandShieldBash = Boolean(
        offHandWep && (
          offHandWep.isShield ||
          offHandWep.category === 'Shield' ||
          offHandWep.type === 'Shield' ||
          String(offHandWep.name || '').toLowerCase().includes('shield') ||
          (typeof isShieldItem === 'function' && isShieldItem(offHandWep))
        ) && !(typeof isBucklerItem === 'function' && isBucklerItem(offHandWep.name || offHandWep))
      );

      const isOffHandLight = offHandWep ? Boolean(offHandWep.isLight || (RuleEngine && RuleEngine.isLightWeapon && RuleEngine.isLightWeapon(offHandWep)) || hasOversized) : false;

      let twfMainPenalty = 0;
      let twfOffPenalty = 0;
      if (isTWF && grip !== '2-Hand' && offHandWep) {
        if (hasAgileShieldFighter && isOffHandShieldBash) {
          // D&D 3.5e RAW (PHB II, p. 74): When making a shield bash and armed strike attack as part of a full attack action,
          // you take a -2 penalty on each attack, replacing the normal Two-Weapon Fighting penalties (even with a heavy shield or without TWF).
          twfMainPenalty = -2;
          twfOffPenalty = -2;
        } else if (hasTWF) {
          twfMainPenalty = isOffHandLight ? -2 : -4;
          twfOffPenalty = isOffHandLight ? -2 : -4;
        } else {
          twfMainPenalty = isOffHandLight ? -4 : -6;
          twfOffPenalty = isOffHandLight ? -8 : -10;
        }
      }

      const _flurryAlreadyInEval = Array.isArray(mainEval?.overlayBadges)
        && mainEval.overlayBadges.some(b => /flurry of blows/i.test(String(b)));
      let flurryPenalty = 0;
      let flurryExtraCount = 0;
      let flurryStepPenalty = 0;
      let flurryBabDelta = 0;
      if (isFlurry && !_flurryAlreadyInEval) {
        let monkLvl = 0;
        if (Array.isArray(character.levelProgression)) {
          monkLvl = character.levelProgression.filter(p => p && p.active !== false && (String(p.classId || '').toLowerCase() === 'cls-monk' || String(p.className || '').toLowerCase().includes('monk'))).length;
        } else if (Array.isArray(character.classes)) {
          const m = character.classes.find(c => c && (String(c.id || '').toLowerCase() === 'cls-monk' || (typeof c === 'string' ? c : (c.name || '')).toLowerCase().includes('monk')));
          monkLvl = m ? (Number(m.level) || 1) : 0;
        } else if (typeof character.classes === 'string') {
          const match = character.classes.match(/monk\s*(\d+)/i);
          monkLvl = match ? parseInt(match[1], 10) : (character.classes.toLowerCase().includes('monk') ? 1 : 0);
        }
        const _flurryRs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
          ? RuleEngine.getActiveRuleset(character, { allowNull: true })
          : null;
        if (_flurryRs && typeof _flurryRs.resolveFlurryProfile === 'function') {
          const fp = _flurryRs.resolveFlurryProfile(character, monkLvl);
          flurryPenalty = Number(fp.penalty) || 0;
          flurryExtraCount = Number(fp.extraAttacks) || 0;
          flurryStepPenalty = Number(fp.stepPenalty) || 0;
          flurryBabDelta = Number(fp.babDelta) || 0;
        } else if (monkLvl >= 11) {
          flurryPenalty = 0;
          flurryExtraCount = 2;
        } else if (monkLvl >= 9) {
          flurryPenalty = 0;
          flurryExtraCount = 1;
        } else if (monkLvl >= 5) {
          flurryPenalty = -1;
          flurryExtraCount = 1;
        } else {
          flurryPenalty = -2;
          flurryExtraCount = 1;
        }
      }

      const mainPenalty = twfMainPenalty + flurryPenalty;
      const offPenalty = twfOffPenalty + flurryPenalty;
      const twfLabel = (hasAgileShieldFighter && isOffHandShieldBash)
        ? 'Agile Shield Fighter (TWF)'
        : (hasTWF ? 'Two-Weapon Fighting' : 'Two-Weapon Fighting (No Feat)');
      const buildChainPens = (twfVal, iterVal, iterLabel) => {
        const list = [];
        if (twfVal !== 0) list.push({ label: twfLabel, val: twfVal });
        if (flurryPenalty !== 0) list.push({ label: 'Flurry of Blows', val: flurryPenalty });
        if (iterVal !== 0) list.push({ label: iterLabel, val: iterVal });
        return list;
      };

      let offEval = null;
      if (isTWF && grip !== '2-Hand') {
        offEval = RuleEngine.evaluateWeaponAttack(character, offHandWep, {
          grip: 'Off-Hand',
          powerAttack: paVal,
          flanking,
          charge,
          higherGround: hg,
          activeStance: character.activeStance || 'None',
          customModifiers: nonChainMods,
          activeRiders: getSessionActiveRiders(getRiderWeaponKey(offHandWep, offHandWep.name, true))
        });
      }

      const attackChain = [];
      const bab = (RuleEngine && typeof RuleEngine.resolveEffectiveBab === 'function')
        ? RuleEngine.resolveEffectiveBab(character)
        : (Number(character.effectiveBab ?? character.bab) || 0);

      // 1. Primary Main-Hand Attack (use effective flurry BAB delta for iterative thresholds when Flurry wasn't already baked into mainEval)
      const _basePrimaryBab = mainEval.iteratives && mainEval.iteratives.length > 0
        ? ((Number(character.effectiveBab ?? character.bab) || 0) + flurryBabDelta)
        : ((Number(character.effectiveBab ?? character.bab) || 0) + flurryBabDelta);
      const primaryBonus = mainEval.netAttackBonus + mainPenalty + flurryBabDelta;
      attackChain.push({
        id: 'main-1',
        label: isTWF ? 'Main 1' : 'Strike 1',
        hand: 'main',
        handLabel: 'Main Hand',
        weapon: wep,
        bonus: primaryBonus,
        evalResult: mainEval,
        chainPenalties: buildChainPens(twfMainPenalty, 0, ''),
        badgeColor: 'amber'
      });

      // 2. Flurry Extra Attacks (step by -f * flurryStepPenalty: 0 for 3.5e, 5 for PF1e Lv 8/15)
      for (let f = 0; f < flurryExtraCount; f++) {
        attackChain.push({
          id: `flurry-${f + 1}`,
          label: flurryExtraCount > 1 ? `Flurry ${f + 1}` : 'Flurry',
          hand: 'flurry',
          handLabel: 'Flurry',
          weapon: wep,
          bonus: primaryBonus - (f * flurryStepPenalty),
          evalResult: mainEval,
          chainPenalties: buildChainPens(twfMainPenalty, 0, ''),
          badgeColor: 'purple'
        });
      }

      // 2b. Haste / Extra Full-Attack Strike at highest BAB (PHB p.239)
      const hasHasteExtra = Boolean(
        character.ruleFlags?.extraAttackFullAttack ||
        (Array.isArray(mainEval?.iteratives) && mainEval.iteratives.length >= 2 && mainEval.iteratives[0] === mainEval.iteratives[1])
      );
      if (hasHasteExtra) {
        attackChain.push({
          id: 'haste-1',
          label: 'Haste',
          hand: 'haste',
          handLabel: 'Haste',
          weapon: wep,
          bonus: primaryBonus,
          evalResult: mainEval,
          chainPenalties: buildChainPens(twfMainPenalty, 0, ''),
          badgeColor: 'purple'
        });
      }

      // 3. Primary Off-Hand Attack
      if (isTWF && offEval && grip !== '2-Hand') {
        const offPrimaryBonus = offEval.netAttackBonus + offPenalty;
        attackChain.push({
          id: 'off-1',
          label: 'Off 1',
          hand: 'offhand',
          handLabel: 'Off-Hand',
          weapon: offHandWep,
          bonus: offPrimaryBonus,
          evalResult: offEval,
          chainPenalties: buildChainPens(twfOffPenalty, 0, ''),
          badgeColor: 'cyan'
        });
      }

      // 4. Secondary Iterative Attacks (BAB >= 6)
      if ((bab + flurryBabDelta) >= 6) {
        const secBonus = primaryBonus - 5;
        attackChain.push({
          id: 'main-2',
          label: isTWF ? 'Main 2' : 'Strike 2',
          hand: 'main',
          handLabel: 'Main Hand',
          weapon: wep,
          bonus: secBonus,
          evalResult: mainEval,
          chainPenalties: buildChainPens(twfMainPenalty, -5, 'Iterative Attack #2'),
          badgeColor: 'amber'
        });

        if (isTWF && offEval && hasITWF && grip !== '2-Hand') {
          const offSecBonus = offEval.netAttackBonus - 5 + offPenalty;
          attackChain.push({
            id: 'off-2',
            label: 'Off 2',
            hand: 'offhand',
            handLabel: 'Off-Hand',
            weapon: offHandWep,
            bonus: offSecBonus,
            evalResult: offEval,
            chainPenalties: buildChainPens(twfOffPenalty, -5, 'Iterative Attack #2'),
            badgeColor: 'cyan'
          });
        }
      }

      // 5. Tertiary Iterative Attacks (BAB >= 11)
      if ((bab + flurryBabDelta) >= 11) {
        const tertBonus = primaryBonus - 10;
        attackChain.push({
          id: 'main-3',
          label: isTWF ? 'Main 3' : 'Strike 3',
          hand: 'main',
          handLabel: 'Main Hand',
          weapon: wep,
          bonus: tertBonus,
          evalResult: mainEval,
          chainPenalties: buildChainPens(twfMainPenalty, -10, 'Iterative Attack #3'),
          badgeColor: 'amber'
        });

        if (isTWF && offEval && hasGTWF && grip !== '2-Hand') {
          const offTertBonus = offEval.netAttackBonus - 10 + offPenalty;
          attackChain.push({
            id: 'off-3',
            label: 'Off 3',
            hand: 'offhand',
            handLabel: 'Off-Hand',
            weapon: offHandWep,
            bonus: offTertBonus,
            evalResult: offEval,
            chainPenalties: buildChainPens(twfOffPenalty, -10, 'Iterative Attack #3'),
            badgeColor: 'cyan'
          });
        }
      }

      // 6. Quaternary Iterative Attacks (BAB >= 16)
      if ((bab + flurryBabDelta) >= 16) {
        const quatBonus = primaryBonus - 15;
        attackChain.push({
          id: 'main-4',
          label: isTWF ? 'Main 4' : 'Strike 4',
          hand: 'main',
          handLabel: 'Main Hand',
          weapon: wep,
          bonus: quatBonus,
          evalResult: mainEval,
          chainPenalties: buildChainPens(twfMainPenalty, -15, 'Iterative Attack #4'),
          badgeColor: 'amber'
        });
      }

      // Natural attacks that do not use the limbs holding the manufactured weapon join the full attack as secondary attacks.
      const freeNaturals = naturalWeapons.filter(nw => !nw.usesHands);
      if (freeNaturals.length > 0) attackChain.push(...buildNaturalEntries(freeNaturals, 'secondary'));

      return attackChain;
    }

    function recalculateOffense() {
      if (window._combatOffenseMode === 'ranged') {
        const attackChain = computeCombatAttackChain(character);
        window.currentCombatAttackChain = attackChain;
        const atkRowContainer = document.getElementById('attack-buttons-row-container');
        if (atkRowContainer) {
          const isLocked = !!character.tactical?.totalDefense;
          const totalBtns = attackChain.length + 1;
          const btnBasisClass = (totalBtns >= 4) ? 'basis-[calc(25%-5px)] flex-1 min-w-[58px]' : 'flex-1 min-w-[58px]';

          const buttonsHtml = attackChain.map((item, idx) => {
            let colorBorder = 'border-amber-500/70 hover:border-amber-400';
            let textColor = 'text-amber-400';
            let subtitleColor = 'text-amber-300/80 group-hover:text-amber-200';
            let bgClass = 'bg-amber-950/20 hover:bg-amber-950/40';

            if (item.badgeColor === 'cyan') {
              colorBorder = 'border-cyan-500/70 hover:border-cyan-400';
              textColor = 'text-cyan-400';
              subtitleColor = 'text-cyan-300/80 group-hover:text-cyan-200';
              bgClass = 'bg-cyan-950/20 hover:bg-cyan-950/40';
            } else if (item.badgeColor === 'purple') {
              colorBorder = 'border-purple-500/70 hover:border-purple-400';
              textColor = 'text-purple-400';
              subtitleColor = 'text-purple-300/80 group-hover:text-purple-200';
              bgClass = 'bg-purple-950/20 hover:bg-purple-950/40';
            }

            return `
              <button type="button" data-action="combat:attack-chain-roll" data-idx="${idx}" class="${btnBasisClass} min-h-[58px] py-1 px-1.5 ${bgClass} active:scale-95 border ${isLocked ? 'border-slate-800 opacity-50 cursor-not-allowed' : colorBorder + ' cursor-pointer'} rounded-lg flex flex-col items-center justify-center text-center font-mono transition shadow group shrink-0">
                <div class="text-[10px] uppercase tracking-wider ${subtitleColor} font-sans font-bold truncate leading-tight">${UI.escapeHtml(item.label)}</div>
                <div class="text-xs sm:text-sm md:text-base font-black ${textColor} font-mono leading-tight my-0.5">${item.bonus >= 0 ? '+' : ''}${item.bonus}</div>
                <div class="text-[10px] font-sans text-slate-400 group-hover:text-slate-300 font-bold truncate leading-tight">${item.handLabel || 'Ranged'}</div>
              </button>
            `;
          }).join('');

          const fullAttackBtnHtml = `
            <button type="button" data-action="combat:full-attack-roll" data-custom="false" class="${btnBasisClass} min-h-[58px] py-1 px-1.5 bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:from-red-500 hover:to-rose-600 active:scale-95 text-white rounded-lg shadow-md border border-red-400/50 flex flex-col items-center justify-center transition cursor-pointer text-center shrink-0 group">
              <div class="text-[10px] uppercase tracking-wider text-red-100/90 font-sans font-bold truncate flex items-center justify-center gap-0.5 leading-tight">
                <span>🏹</span>
                <span class="truncate">Full</span>
              </div>
              <div class="text-xs sm:text-sm md:text-base font-black text-white font-mono leading-tight my-0.5 truncate">Attack</div>
              <div class="text-[10px] font-sans text-red-200/90 font-bold truncate leading-tight">Full Round</div>
            </button>
          `;

          atkRowContainer.innerHTML = buttonsHtml + fullAttackBtnHtml;
        }

        // Live update weapon set cards so damage, extra dice & crit modifiers immediately reflect in ranged mode!
        if (typeof renderWeaponSetsUI === 'function') {
          try {
            renderWeaponSetsUI();
          } catch (err) {
            console.warn('recalculateOffense ranged renderWeaponSetsUI error:', err);
          }
        }

        return;
      }

      const wepName = character.activeWeapon === 'None'
        ? 'Unarmed Strike'
        : (character.activeWeapon || character.tactical?.weaponSets?.set1?.mainWeapon || 'Unarmed Strike');
      const wep = (character.weapons || []).find(w => w && w.name === wepName) || findWeaponEverywhere(wepName) || { name: 'Unarmed Strike', dice: '1d3', critMin: 20, critMult: 2, dmgType: 'Bludgeoning', isLight: true };
      if (!wep) return;
      if (typeof hydrateGearItemStats === 'function') hydrateGearItemStats(wep);

      const isDoubleWep = RuleEngine && RuleEngine.isDoubleWeapon ? RuleEngine.isDoubleWeapon(wep) : false;
      const isTwoHand = RuleEngine.isTwoHandedWeapon(wep);
      const hasOversized = RuleEngine.hasOversizedWeaponFeat(character);
      const gripSelect = document.getElementById('active-grip-select');
      const sets = character.tactical?.weaponSets;
      const isDualSets = sets && Array.isArray(sets.activeSets) && sets.activeSets.includes(1) && sets.activeSets.includes(2) && sets.set2?.mainWeapon && sets.set2.mainWeapon !== 'None';

      if (isDualSets && (!isTwoHand || isDoubleWep)) {
        if (gripSelect && gripSelect.value !== '1-Hand') gripSelect.value = '1-Hand';
      } else if (isTwoHand && !(isDoubleWep && isDualSets) && gripSelect && gripSelect.value !== '2-Hand') {
        gripSelect.value = '2-Hand';
      }

      const set1GripMain = (sets && sets.set1 && sets.set1.grip) || wep.grip || '';
      const grip = (isTwoHand && !(isDoubleWep && isDualSets))
        ? '2-Hand'
        : ((isDualSets && (!isTwoHand || isDoubleWep)) ? '1-Hand' : (set1GripMain || gripSelect?.value || '1-Hand'));

      // Render V2 Embedded Weapon Modes Strip if the active weapon has modes[]
      const modesStripEl = document.getElementById('combat-weapon-modes-strip');
      if (modesStripEl) {
        const dbWep = typeof findMasterItem === 'function' ? findMasterItem(wep.name) : null;
        const modesList = (Array.isArray(wep.modes) && wep.modes.length > 0)
          ? wep.modes
          : (Array.isArray(dbWep?.modes) ? dbWep.modes : []);
        if (modesList.length > 0 && window.DnDUI && typeof window.DnDUI.renderModesPills === 'function') {
          modesStripEl.classList.remove('hidden');
          modesStripEl.innerHTML = window.DnDUI.renderModesPills(
            { ...wep, modes: modesList },
            wep.activeModeId || modesList[0]?.id,
            "selectActiveWeaponMode('__MODE_ID__')"
          );
        } else {
          modesStripEl.classList.add('hidden');
          modesStripEl.innerHTML = '';
        }
      }

      const attackChain = computeCombatAttackChain(character);
      window.currentCombatAttackChain = attackChain;

      // PA explanation
      const paExplanation = document.getElementById('pa-explanation');
      if (paExplanation) {
        if (grip === '2-Hand') paExplanation.textContent = '(-BAB Att / +2x Dmg)';
        else if (grip === 'Off-Hand') paExplanation.textContent = '(-BAB Att / +0x Dmg)';
        else paExplanation.textContent = '(-BAB Att / +1x Dmg)';
      }

      // Dynamic Attack Buttons Row (Interactive iterative attack buttons + Full Attack button on far right)
      const atkRowContainer = document.getElementById('attack-buttons-row-container');
      if (atkRowContainer) {
        const isLocked = !!character.tactical?.totalDefense;
        const count = attackChain.length;
        const totalBtns = count + 1;
        // All buttons including Full Attack share the exact same width basis and padding!
        const btnBasisClass = (totalBtns >= 4) ? 'basis-[calc(25%-5px)] flex-1 min-w-[58px]' : 'flex-1 min-w-[58px]';

        const buttonsHtml = attackChain.map((item, idx) => {
          let colorBorder = 'border-emerald-500/50 hover:border-emerald-400';
          let textColor = 'text-emerald-400';
          let subtitleColor = 'text-slate-400 group-hover:text-emerald-300';
          let bgClass = 'bg-slate-900 hover:bg-slate-800';

          if (item.badgeColor === 'amber') {
            colorBorder = 'border-amber-500/70 hover:border-amber-400';
            textColor = 'text-amber-400';
            subtitleColor = 'text-amber-300/80 group-hover:text-amber-200';
            bgClass = 'bg-amber-950/20 hover:bg-amber-950/40';
          } else if (item.badgeColor === 'cyan') {
            colorBorder = 'border-cyan-500/70 hover:border-cyan-400';
            textColor = 'text-cyan-400';
            subtitleColor = 'text-cyan-300/80 group-hover:text-cyan-200';
            bgClass = 'bg-cyan-950/20 hover:bg-cyan-950/40';
          } else if (item.badgeColor === 'purple') {
            colorBorder = 'border-purple-500/70 hover:border-purple-400';
            textColor = 'text-purple-400';
            subtitleColor = 'text-purple-300/80 group-hover:text-purple-200';
            bgClass = 'bg-purple-950/20 hover:bg-purple-950/40';
          }

          return `
            <button type="button" data-action="combat:attack-chain-roll" data-idx="${idx}" class="${btnBasisClass} min-h-[58px] py-1 px-1.5 ${bgClass} active:scale-95 border ${isLocked ? 'border-slate-800 opacity-50 cursor-not-allowed' : colorBorder + ' cursor-pointer'} rounded-lg flex flex-col items-center justify-center text-center font-mono transition shadow group shrink-0">
              <div class="text-[10px] uppercase tracking-wider ${subtitleColor} font-sans font-bold truncate leading-tight">${UI.escapeHtml(item.label)}</div>
              <div class="text-xs sm:text-sm md:text-base font-black ${textColor} font-mono leading-tight my-0.5">${item.bonus >= 0 ? '+' : ''}${item.bonus}</div>
              <div class="text-[10px] font-sans text-slate-400 group-hover:text-slate-300 font-bold truncate leading-tight">${item.handLabel || 'Standard'}</div>
            </button>
          `;
        }).join('');

        const fullAttackBtn = `
          <button type="button" data-action="combat:full-attack-roll" data-custom="false" class="${btnBasisClass} min-h-[58px] py-1 px-1.5 bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:from-red-500 hover:to-rose-600 active:scale-95 text-white rounded-lg shadow-md border border-red-400/50 flex flex-col items-center justify-center transition cursor-pointer text-center shrink-0 group">
            <div class="text-[10px] uppercase tracking-wider text-red-100/90 font-sans font-bold truncate flex items-center justify-center gap-0.5 leading-tight">
              <span>⚔️</span>
              <span class="truncate">Full</span>
            </div>
            <div class="text-xs sm:text-sm md:text-base font-black text-white font-mono leading-tight my-0.5 truncate">Attack</div>
            <div class="text-[10px] font-sans text-red-200/90 font-bold truncate leading-tight">Full Round</div>
          </button>
        `;

        atkRowContainer.innerHTML = buttonsHtml + fullAttackBtn;
      }

      renderSavedProfiles();

      if (typeof updateActionEconomyUI === 'function') {
        updateActionEconomyUI();
      }

      // Live update weapon set cards so damage, extra dice & crit modifiers immediately reflect!
      try {
        renderWeaponSetsUI();
      } catch (err) {
        console.warn('recalculateOffense renderWeaponSetsUI error:', err);
      }
    }

    function getCombatHouseRules(char) {
      const hr = char?.houseRules || {};
      return {
        noCritConfirm: hr.noCritConfirm ?? true,
        maneuverCrit: hr.maneuverCrit ?? false
      };
    }

    function toggleModifier(idx) {
      if (!character.tacticalRiders || !character.tacticalRiders[idx]) return;
      const modLbl = `Toggle Modifier: ${character.tacticalRiders[idx].name || idx}`;
      const modeRider = character.tacticalRiders[idx];
      if (modeRider.modeEntryId) {
        const am = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActivationModes === 'function')
          ? RuleEngine.getActivationModes(character).find(x => x.entryId === modeRider.modeEntryId)
          : null;
        const maxActive = Math.max(1, Number(am?.maxActive) || 1);
        const isTurningOn = !modeRider.active;
        if (isTurningOn && typeof RuleEngine !== 'undefined' && typeof RuleEngine.getEligibleOnEnterSpells === 'function') {
          const onEnter = RuleEngine.getEligibleOnEnterSpells(character, modeRider.modeEntryId, modeRider.modeId);
          if (onEnter && onEnter.found && onEnter.unlocked && Array.isArray(onEnter.spells) && onEnter.spells.length > 0) {
            openOnEnterCastModal(modeRider.modeEntryId, modeRider.modeId, onEnter, maxActive);
            return;
          }
        }
        CharStore.dispatch({
          type: 'combat/setActiveMode',
          payload: { entryId: modeRider.modeEntryId, modeId: maxActive > 1 ? modeRider.modeId : (modeRider.active ? null : modeRider.modeId), maxActive },
          label: modLbl,
          meta: { label: modLbl, cloudSync: false }
        });
        const out = typeof CharStore.getLastOutcome === 'function' ? CharStore.getLastOutcome() : null;
        if (out && out.status === 'mode_limit_reached' && typeof showToast === 'function') {
          showToast(`Maximum ${out.maxActive} active modes reached for this ability.`, 'warning');
        }
        if (typeof ensureActiveModifiersPool === 'function') ensureActiveModifiersPool();
        patchCockpitDOM();
        return;
      }
      if (modeRider.id === 'rider-punishing-stance' || modeRider.source === 'Stance') {
        const nextStance = modeRider.active ? 'None' : modeRider.name;
        CharStore.dispatch({
          type: 'spells/selectStance',
          payload: { name: nextStance },
          label: modLbl,
          meta: { label: modLbl, cloudSync: false }
        });
        if (nextStance && nextStance !== 'None' && typeof consumeActionEconomy === 'function') {
          consumeActionEconomy('swift', `Stance: ${nextStance}`);
        }
        patchCockpitDOM();
        if (typeof renderSpellsCockpit === 'function') renderSpellsCockpit();
        if (typeof renderManeuvers === 'function') renderManeuvers();
        if (window.Sheet && window.Sheet.bus) window.Sheet.bus.emit(['combat', 'defense']);
        return;
      }
      CharStore.dispatch({
        type: 'combat/toggleTacticalMod',
        payload: { globalIdx: idx },
        label: modLbl,
        meta: { label: modLbl, cloudSync: false }
      });
      patchCockpitDOM({ defense: false });
    }

    const ON_ENTER_MODAL_ID = 'calm-onenter-cast-modal';
    let _pendingOnEnterCtx = null;

    function openOnEnterCastModal(entryId, modeId, onEnterData, maxActive = 1) {
      if (!onEnterData || !Array.isArray(onEnterData.spells)) return;
      _pendingOnEnterCtx = { entryId, modeId, onEnterData, maxActive };
      const escH = (s) => (window.UI && window.UI.escapeHtml) ? window.UI.escapeHtml(s) : String(s || '');
      const escA = (s) => (window.UI && window.UI.escapeAttr) ? window.UI.escapeAttr(s) : String(s || '');
      const rowsHtml = onEnterData.spells.map((sp, i) => {
        const isDef = Boolean(onEnterData.defaultSpellId && sp.id === onEnterData.defaultSpellId);
        const slotTxt = sp.slotCost === 0 ? 'At-Will' : `${sp.slotsRemaining} left (cost ${sp.slotCost})`;
        const buffBadge = sp.hasBuffEffects ? ' · Buff' : '';
        return `<div class="calm-m-row" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;">
          <div style="min-width:0;">
            <div style="font-weight:600;">${escH(sp.name)}${isDef ? ' ⭐' : ''}</div>
            <div style="font-size:11px;opacity:.75;">Lv ${escH(sp.level)} · ${escH(sp.school || sp.discipline)} · ${escH(slotTxt)}${escH(buffBadge)}</div>
          </div>
          <button type="button" class="calm-m-btn calm-m-btn-primary" data-action="combat:onenter-cast-pick" data-spell-idx="${escA(i)}">Enter &amp; Cast</button>
        </div>`;
      }).join('');
      const bodyHtml = `<div class="calm-modal-scroll" style="display:flex;flex-direction:column;gap:6px;">
        <label style="display:flex;align-items:center;gap:6px;font-size:12px;padding:4px 10px;">
          <input type="checkbox" id="calm-onenter-remember" />
          <span>Remember selected spell as default</span>
        </label>
        ${rowsHtml}
      </div>`;
      if (window.UI && window.UI.Calm && window.UI.Calm.Modal && typeof window.UI.Calm.Modal.open === 'function') {
        window.UI.Calm.Modal.open({
          id: ON_ENTER_MODAL_ID,
          size: 'md',
          icon: '⚡',
          title: 'Free-Action Spell on Mode Entry',
          badge: `≤ Lv ${onEnterData.spec?.maxSpellLevel ?? 2}`,
          bodyHtml,
          footerLeftHtml: '<button type="button" class="calm-m-btn" data-action="combat:onenter-cast-skip">Enter Without Spell</button>',
          footerRightHtml: `<button type="button" class="calm-m-btn" data-action="calm-modal:close" data-modal-id="${ON_ENTER_MODAL_ID}">Cancel</button>`
        });
      } else {
        CharStore.dispatch({
          type: 'combat/enterModeWithCast',
          label: `Enter Mode: ${modeId}`,
          payload: { entryId, modeId, maxActive, spell: null },
          meta: { label: `Enter Mode: ${modeId}`, cloudSync: false }
        });
        patchCockpitDOM();
      }
    }

    if (typeof window !== 'undefined' && window.Actions && typeof window.Actions.register === 'function') {
      window.Actions.register('combat:onenter-cast-pick', (el, data, event) => {
        if (!_pendingOnEnterCtx) return;
        const { entryId, modeId, onEnterData, maxActive } = _pendingOnEnterCtx;
        const sp = onEnterData.spells[Number(data?.spellIdx)];
        const rememberEl = document.getElementById('calm-onenter-remember');
        const rememberDefault = Boolean(rememberEl && rememberEl.checked);
        _pendingOnEnterCtx = null;
        if (window.UI && window.UI.Calm && window.UI.Calm.Modal && typeof window.UI.Calm.Modal.close === 'function') {
          window.UI.Calm.Modal.close(ON_ENTER_MODAL_ID);
        }
        const actPayload = {
          type: 'combat/enterModeWithCast',
          label: `Enter ${modeId} + Cast ${sp?.name || ''}`,
          payload: {
            entryId,
            modeId,
            maxActive,
            spell: sp || null,
            consumeSlot: onEnterData.spec?.consumeSlot !== false,
            rememberDefault,
            casterLevel: onEnterData.classLevel || undefined
          },
          meta: { label: `Enter ${modeId}`, cloudSync: false }
        };
        const castOutcome = (typeof CharStore.dispatchWithMeta === 'function')
          ? CharStore.dispatchWithMeta(actPayload)?.outcome
          : (CharStore.dispatch(actPayload), null);
        patchCockpitDOM();
        if (typeof showToast === 'function') {
          const st = castOutcome?.status;
          if (st === 'insufficient_slots' || st === 'no_slot_available' || st === 'spell_already_cast' || st === 'mode_limit_reached') {
            showToast(`Could not enter mode & cast: ${st.replace(/_/g, ' ')}.`, 'warning');
          } else if (sp) {
            showToast(`Entered mode and cast ${sp.name}.`, 'success');
          }
        }
      });
      window.Actions.register('combat:onenter-cast-skip', (el, data, event) => {
        if (!_pendingOnEnterCtx) return;
        const { entryId, modeId, maxActive } = _pendingOnEnterCtx;
        _pendingOnEnterCtx = null;
        if (window.UI && window.UI.Calm && window.UI.Calm.Modal && typeof window.UI.Calm.Modal.close === 'function') {
          window.UI.Calm.Modal.close(ON_ENTER_MODAL_ID);
        }
        CharStore.dispatch({
          type: 'combat/enterModeWithCast',
          label: `Enter ${modeId}`,
          payload: { entryId, modeId, maxActive, spell: null },
          meta: { label: `Enter ${modeId}`, cloudSync: false }
        });
        patchCockpitDOM();
      });
    }

    // Single Iterative Attack Roll (Handles Main Hand, Off-Hand, and Flurry individually)
    /**
     * Pre-rolls all extra dice (tactical riders + engine extra/situational/crit-only parts)
     * once per strike so 3D dice tray animation and damage breakdown match 1:1.
     */
    function preRollAttackExtras(atkEval, activeMods, planIdx, isCrit, mult, maneuverCrit, precisionRule) {
      const activeList = Array.isArray(activeMods) ? activeMods : [];
      const activeModKeys = new Set(activeList.map(m => String(m?.name || '').toLowerCase().trim()).filter(Boolean));
      const hasSneakRider = activeList.some(m => {
        const n = String(m?.name || '').toLowerCase();
        return n.includes('sneak') || n.includes('skirmish');
      });

      let extraDiceSum = 0;
      const extraDetails = [];
      const extraDice3D = [];
      const extraBreakdownItems = [];

      activeList.forEach(mod => {
        const rollBlk = getRiderRollBlock(mod);
        if (!rollBlk || !rollBlk.dice) return;
        const isPrecision = (mod.name || '').toLowerCase().includes('sneak')
          || (mod.name || '').toLowerCase().includes('skirmish')
          || (rollBlk.dmgType || '').toLowerCase().includes('precision')
          || (mod.tags && mod.tags.includes('precision'));
        if (isPrecision && precisionRule === 'once_per_turn' && planIdx > 0) return;

        const mMatch = String(rollBlk.dice).match(/(\d+)d(\d+)/i);
        if (!mMatch) return;
        let mCount = parseInt(mMatch[1], 10) || 1;
        const mSides = parseInt(mMatch[2], 10) || 6;
        if (mod.source === 'Maneuver' && maneuverCrit && isCrit) mCount *= Math.max(1, Number(mult) || 1);

        const rolls = [];
        let mSum = 0;
        for (let c = 0; c < mCount; c++) {
          const r = Math.floor(Math.random() * mSides) + 1;
          rolls.push(r);
          mSum += r;
          extraDice3D.push({ type: 'd' + mSides, value: r });
        }
        extraDiceSum += mSum;
        const lbl = `${mod.name}${isPrecision && precisionRule === 'once_per_turn' ? ' (First Hit)' : ''}`;
        extraDetails.push(`${mod.name}: +${mSum} ${rollBlk.dmgType || ''}${isPrecision && precisionRule === 'once_per_turn' ? ' (First Hit)' : ''}`.trim());
        extraBreakdownItems.push({
          label: lbl,
          formula: `${mCount}d${mSides}`,
          rolls,
          total: mSum,
          dmgType: rollBlk.dmgType || ''
        });
      });

      const engineExtraParts = [
        ...(Array.isArray(atkEval?.extraDamageParts) ? atkEval.extraDamageParts : []),
        ...(Array.isArray(atkEval?.activeSituationalDamageParts) ? atkEval.activeSituationalDamageParts : []),
        ...(isCrit && Array.isArray(atkEval?.critOnlyDamageParts) ? atkEval.critOnlyDamageParts : [])
      ];
      engineExtraParts.forEach(ep => {
        if (!ep || (!ep.dice && !Number(ep.bonus))) return;
        const srcLow = String(ep.source || '').toLowerCase().trim();
        const epIsPrecision = Boolean(ep.isPrecision || ep.entryId === 'cab-sneak-attack' || /precision|sneak|skirmish|sudden/i.test(`${ep.source || ''} ${ep.type || ''} ${ep.condition || ''}`));
        if ((srcLow && activeModKeys.has(srcLow)) || (ep.entryId === 'cab-sneak-attack' && hasSneakRider)) return;
        if (epIsPrecision && precisionRule === 'once_per_turn' && planIdx > 0) return;

        const multFactor = (isCrit && ep.multiplyOnCrit && !ep.onCritOnly) ? Math.max(1, Number(mult) || 1) : 1;
        const eMatch = ep.dice ? String(ep.dice).match(/(\d+)d(\d+)/i) : null;
        const critTag = ep.onCritOnly ? ' [Crit]' : '';
        const lbl = ep.condition ? `${ep.source || 'Rider'} (${ep.condition})${critTag}` : `${ep.source || 'Element'}${critTag}`;
        if (!eMatch) {
          const flatOnly = (Number(ep.bonus) || 0) * multFactor;
          if (!flatOnly) return;
          extraDiceSum += flatOnly;
          extraDetails.push(`${lbl}: ${flatOnly >= 0 ? '+' : ''}${flatOnly} ${ep.type || ''}`.trim());
          extraBreakdownItems.push({
            label: lbl,
            formula: `${flatOnly >= 0 ? '+' : ''}${flatOnly}`,
            rolls: [],
            flatBonus: flatOnly,
            total: flatOnly,
            dmgType: ep.type || ''
          });
          return;
        }
        const count = (parseInt(eMatch[1], 10) || 1) * multFactor;
        const sides = parseInt(eMatch[2], 10) || 6;
        const flatPart = (Number(ep.bonus) || 0) * multFactor;
        const rolls = [];
        let eSum = flatPart;
        for (let k = 0; k < count; k++) {
          const r = Math.floor(Math.random() * sides) + 1;
          rolls.push(r);
          eSum += r;
          extraDice3D.push({ type: 'd' + sides, value: r });
        }
        extraDiceSum += eSum;
        extraDetails.push(`${lbl}: +${eSum} ${ep.type || ''}`.trim());
        extraBreakdownItems.push({
          label: lbl,
          formula: `${count}d${sides}${flatPart > 0 ? `+${flatPart}` : (flatPart < 0 ? `${flatPart}` : '')}`,
          rolls,
          flatBonus: flatPart,
          total: eSum,
          dmgType: ep.type || ''
        });
      });

      return { extraDiceSum, extraDetails, extraDice3D, extraBreakdownItems };
    }

    function rollAttackChainItemByIndex(targetIdx) {
      if (character.tactical?.totalDefense) {
        showDiceTopToast({
          icon: '🛡️',
          title: 'Total Defense Active!',
          breakdown: 'You cannot attack this round while in Total Defense.',
          total: 'Attack Locked'
        });
        return;
      }

      if (window._combatOffenseMode === 'ranged') {
        const canShoot = consumeEquippedAmmunition(1);
        if (!canShoot) return;
      }

      const chain = computeCombatAttackChain(character);
      const item = chain[targetIdx] || chain[0];
      if (!item) return;
      if (item.weapon && item.weapon.isShieldBash) markShieldBashed();

      if (typeof consumeActionEconomy === 'function') {
        consumeActionEconomy('standard', item.weapon?.name || item.label || 'Single Attack');
      }

      const { noCritConfirm, maneuverCrit } = getCombatHouseRules(character);

      const evalResult = item.evalResult;
      const bonus = item.bonus;
      const d20 = Math.floor(Math.random() * 20) + 1;
      const diceToRoll3D = [{ type: 'd20', value: d20 }];

      const isThreat = (d20 >= evalResult.critMin);
      const isCrit = isThreat && noCritConfirm;
      const mult = isCrit ? evalResult.critMult : 1;
      const chargeMult = evalResult.chargeMultiplier || 1;
      const totalDiceMult = mult * chargeMult;

      let diceSides = 6;
      let diceCount = 1;
      const match = (evalResult.baseDice || item.weapon?.dice || '1d6').match(/(\d+)d(\d+)/i);
      if (match) {
        diceCount = parseInt(match[1]) || 1;
        diceSides = parseInt(match[2]) || 6;
      }

      const weaponRolls = [];
      let weaponRollSum = 0;
      for (let b = 0; b < diceCount * totalDiceMult; b++) {
        const r = Math.floor(Math.random() * diceSides) + 1;
        weaponRolls.push(r);
        weaponRollSum += r;
        diceToRoll3D.push({ type: 'd' + diceSides, value: r });
      }

      const activeMods = (character.tacticalRiders || []).filter(m => m.active);
      const precisionRule = character.houseRules?.precisionDamageRule || 'once_per_turn';
      const preRolledExtras = preRollAttackExtras(evalResult, activeMods, 0, isCrit, mult, maneuverCrit, precisionRule);
      preRolledExtras.extraDice3D.forEach(d => diceToRoll3D.push(d));

      const attackPlans = [{
        idx: targetIdx + 1,
        label: `${item.label} (${item.handLabel})`,
        hand: item.hand,
        badgeColor: item.badgeColor,
        d20,
        bonus,
        totalAtk: d20 + bonus,
        isThreat,
        isCrit,
        mult,
        chargeMult,
        baseDiceFormula: `${diceCount * totalDiceMult}d${diceSides}`,
        weaponRolls,
        weaponRollSum,
        flatDmg: (evalResult.chargeFlatDamage || evalResult.netFlatDamage) * mult,
        evalResult,
        preRolledExtras,
        breakdown: []
      }];

      const strikeManeuversUsed = [];
      let bladeOfBloodUsed = false;
      activeMods.forEach(m => {
        if (m.source === 'Maneuver') strikeManeuversUsed.push(m.name);
        if (m.name === 'Blade of Blood') bladeOfBloodUsed = true;
      });

      const onRollComplete = () => {
        renderAttackResults(attackPlans, evalResult, activeMods, maneuverCrit);
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function') {
        try {
          Dice3D.roll(diceToRoll3D.slice(0, 12), onRollComplete);
        } catch (err) {
          onRollComplete();
        }
      } else {
        onRollComplete();
      }

      // Auto-expend strike maneuvers & Blade of Blood atomically via CharStore (undoable with Ctrl+Z)
      if (strikeManeuversUsed.length > 0 || bladeOfBloodUsed) {
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'combat/expendAttackCosts',
            payload: { strikeManeuvers: strikeManeuversUsed, bladeOfBlood: bladeOfBloodUsed },
            meta: { label: strikeManeuversUsed.length > 0 ? `Expend ${strikeManeuversUsed.join(', ')}` : 'Expend Blade of Blood' }
          });
          renderAll({ skipRecompute: true });
        }
        if (strikeManeuversUsed.length > 0) {
          showDiceTopToast({
            icon: '⚡',
            title: 'Maneuver Expended!',
            breakdown: `${strikeManeuversUsed.join(', ')} executed with the strike and expended.`,
            total: 'Maneuver Expended'
          });
        }
      }
    }

    // [d20] 3D TACTICAL ROLL ATTACK (Full Attack Sequence)
    // PHB p.125: bashing loses the shield's AC bonus until your next action (the engine keeps it with Improved Shield Bash).
    function markShieldBashed() {
      if (character.tactical && character.tactical.shieldBashed) return;
      window.CharStore.dispatch({ type: 'combat/toggleTacticalMod', payload: { key: 'shieldBashed', value: true }, meta: { label: 'Shield Bash' } });
    }

    function rollFullAttackWith3D() {
      const chain = computeCombatAttackChain(character);
      if (!chain || chain.length === 0) return;
      if (chain.some(it => it && it.weapon && it.weapon.isShieldBash)) markShieldBashed();

      if (window._combatOffenseMode === 'ranged') {
        const canShoot = consumeEquippedAmmunition(chain.length);
        if (!canShoot) return;
      }

      const { noCritConfirm, maneuverCrit } = getCombatHouseRules(character);
      const activeMods = (character.tacticalRiders || []).filter(m => m.active);
      const precisionRule = character.houseRules?.precisionDamageRule || 'once_per_turn';

      const diceToRoll3D = [];
      const attackPlans = [];

      chain.forEach((item, idx) => {
        const evalResult = item.evalResult;
        const d20 = Math.floor(Math.random() * 20) + 1;
        diceToRoll3D.push({ type: 'd20', value: d20 });

        const isThreat = (d20 >= evalResult.critMin);
        const isCrit = isThreat && noCritConfirm;
        const mult = isCrit ? evalResult.critMult : 1;
        const chargeMult = evalResult.chargeMultiplier || 1;
        const totalDiceMult = mult * chargeMult;

        let diceSides = 6;
        let diceCount = 1;
        const match = (evalResult.baseDice || item.weapon?.dice || '1d6').match(/(\d+)d(\d+)/i);
        if (match) {
          diceCount = parseInt(match[1]) || 1;
          diceSides = parseInt(match[2]) || 6;
        }

        const weaponRolls = [];
        let weaponRollSum = 0;
        for (let b = 0; b < diceCount * totalDiceMult; b++) {
          const r = Math.floor(Math.random() * diceSides) + 1;
          weaponRolls.push(r);
          weaponRollSum += r;
          diceToRoll3D.push({ type: 'd' + diceSides, value: r });
        }

        const preRolledExtras = preRollAttackExtras(evalResult, activeMods, idx, isCrit, mult, maneuverCrit, precisionRule);
        preRolledExtras.extraDice3D.forEach(d => diceToRoll3D.push(d));

        attackPlans.push({
          idx: idx + 1,
          label: `${item.label} (${item.handLabel})`,
          hand: item.hand,
          badgeColor: item.badgeColor,
          d20,
          bonus: item.bonus,
          totalAtk: d20 + item.bonus,
          isThreat,
          isCrit,
          mult,
          chargeMult,
          baseDiceFormula: `${diceCount * totalDiceMult}d${diceSides}`,
          weaponRolls,
          weaponRollSum,
          flatDmg: (evalResult.chargeFlatDamage || evalResult.netFlatDamage) * mult,
          evalResult,
          preRolledExtras,
          breakdown: []
        });
      });

      const onRollComplete = () => {
        renderAttackResults(attackPlans, chain[0].evalResult, activeMods, maneuverCrit);
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function') {
        try {
          Dice3D.roll(diceToRoll3D.slice(0, 14), onRollComplete);
        } catch (err) {
          onRollComplete();
        }
      } else {
        onRollComplete();
      }
    }

    function renderAttackResults(attackPlans, evalResult, activeMods, maneuverCrit, opts = {}) {
      const activeList = Array.isArray(activeMods) ? activeMods : [];
      const activeModKeys = new Set(activeList.map(m => String(m?.name || '').toLowerCase().trim()).filter(Boolean));
      const hasSneakRider = activeList.some(m => {
        const n = String(m?.name || '').toLowerCase();
        return n.includes('sneak') || n.includes('skirmish');
      });
      const precisionRule = character.houseRules?.precisionDamageRule || 'once_per_turn';

      let grandTotalDmg = 0;
      const strikeSummaries = [];

      attackPlans.forEach((atk, planIdx) => {
        const atkEval = atk.evalResult || evalResult || null;
        const pre = atk.preRolledExtras || preRollAttackExtras(atkEval, activeList, planIdx, Boolean(atk.isCrit), Number(atk.mult) || 1, maneuverCrit, precisionRule);
        const extraDiceSum = pre.extraDiceSum;
        const extraDetails = pre.extraDetails;
        const extraBreakdownItems = pre.extraBreakdownItems || [];

        const totalAttackDmg = atk.weaponRollSum + atk.flatDmg + extraDiceSum;
        grandTotalDmg += totalAttackDmg;

        // Build structured itemized attack & damage breakdown for collapsible Latest Resolution rows
        const atkParts = [{ label: 'd20', value: atk.d20 }];
        const appliedAtk = Array.isArray(atkEval?.attackBonusItems)
          ? atkEval.attackBonusItems.filter(it => it && it.applied !== false && Number(it.val))
          : [];
        if (appliedAtk.length > 0) {
          let sumApplied = 0;
          appliedAtk.forEach(it => {
            const v = Number(it.val) || 0;
            sumApplied += v;
            atkParts.push({ label: it.source || it.type || 'Bonus', value: v });
          });
          const iterDelta = (Number(atk.bonus) || 0) - sumApplied;
          if (iterDelta !== 0) {
            atkParts.push({ label: 'Iterative / Mode', value: iterDelta });
          }
        } else if (Number(atk.bonus)) {
          atkParts.push({ label: 'Attack Bonus', value: Number(atk.bonus) || 0 });
        }

        const dmgMult = Math.max(1, Number(atk.mult) || 1);
        const dmgParts = [{
          label: `Base ${atk.baseDiceFormula || atkEval?.baseDice || 'Dice'}`,
          rolls: Array.isArray(atk.weaponRolls) ? atk.weaponRolls : [],
          value: atk.weaponRollSum,
          dmgType: atkEval?.damageType || ''
        }];
        const appliedDmg = Array.isArray(atkEval?.damageBonusItems)
          ? atkEval.damageBonusItems.filter(it => it && it.applied !== false && Number(it.val))
          : [];
        if (appliedDmg.length > 0) {
          let sumFlat = 0;
          appliedDmg.forEach(it => {
            const v = (Number(it.val) || 0) * dmgMult;
            sumFlat += v;
            dmgParts.push({ label: (it.source || it.type || 'Bonus') + (dmgMult > 1 ? ` ×${dmgMult}` : ''), value: v });
          });
          const flatDiff = (Number(atk.flatDmg) || 0) - sumFlat;
          if (flatDiff !== 0) dmgParts.push({ label: 'Tactical / Other', value: flatDiff });
        } else if (Number(atk.flatDmg)) {
          dmgParts.push({ label: 'Flat Modifiers', value: Number(atk.flatDmg) || 0 });
        }
        extraBreakdownItems.forEach(eb => {
          dmgParts.push({
            label: `${eb.label} ${eb.formula}`,
            rolls: eb.rolls || [],
            value: eb.total,
            dmgType: eb.dmgType || ''
          });
        });

        strikeSummaries.push({
          idx: atk.idx,
          label: atk.label || `Strike ${atk.idx}`,
          d20: atk.d20,
          totalAtk: atk.totalAtk,
          isCrit: Boolean(atk.isCrit),
          isThreat: Boolean(atk.isThreat),
          damage: totalAttackDmg,
          weaponDmg: atk.weaponRollSum + atk.flatDmg,
          extraDetails: extraDetails.slice(),
          attackParts: atkParts,
          dmgBreakdownParts: dmgParts
        });
      });

      const rollTitle = opts.rollTitle || (attackPlans.length === 1 ? (attackPlans[0].label || 'Attack Roll') : 'Full Attack Resolution');
      const rollFormula = attackPlans.map(a => `${a.idx}. Atk: ${a.totalAtk}`).join(' | ');
      const dischargedAtk = dischargeActivePowersForRoll('attack');
      const dischargedNote = dischargedAtk.length > 0 ? ` • ✨ Discharged: ${dischargedAtk.map(m => m.name).join(', ')}` : '';
      const rollBreakdown = strikeSummaries.map(s => `${s.idx}. Atk ${s.totalAtk >= 0 ? '+' : ''}${s.totalAtk} (d20:${s.d20}${s.isCrit ? ' CRIT' : ''}) -> ${s.damage} Dmg${s.extraDetails.length ? ` [${s.extraDetails.join(', ')}]` : ''}`).join(' • ') + dischargedNote;
      const anyCrit = attackPlans.some(a => a.isCrit);

      // Add to dice history and trigger top toast notification
      addDiceHistoryEntry({
        icon: opts.icon || '⚔️',
        title: rollTitle,
        formula: rollFormula,
        breakdown: rollBreakdown,
        total: `${grandTotalDmg} Damage`,
        isCrit: anyCrit
      });

      if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
        window.Sheet.results.publish({
          kind: opts.kind || 'attack',
          title: rollTitle,
          summary: `${grandTotalDmg} HP Damage`,
          total: `${grandTotalDmg} Dmg`,
          isCrit: anyCrit,
          formula: rollFormula,
          breakdown: rollBreakdown,
          strikes: strikeSummaries
        });
      }
    }

    // ====================================================
    // ⚔️ TACTICAL COMBAT COCKPIT ENGINE (3-COLUMN DASHBOARD)
    // ====================================================
    window.combatDrawerExpanded = { offense: false, defense: false, offense_melee: false, offense_ranged: false, offense_spell: false, spell_control: false, spell_support: false };
    window.combatPinReorderMode = { offense: false, defense: false, offense_melee: false, offense_ranged: false, offense_spell: false, spell_control: false, spell_support: false };
    window.pendingCombatPinItem = null;
    window.currentActivePinModal = null;

    // --- PIN DRAWER ROUTING & CATEGORIZATION MOTORU ---
    function resolvePinTarget(pin) {
      if (!pin) return 'offense_melee';
      if (pin.pinTarget && pin.pinTarget !== 'auto') {
        if (['offense_melee', 'offense_ranged', 'offense_spell', 'spell_control', 'spell_support', 'defense', 'combat_skills'].includes(pin.pinTarget)) {
          return pin.pinTarget;
        }
      }

      const name = (pin.name || '').toLowerCase().trim();
      const desc = (pin.desc || pin.benefit || pin.notes || '').toLowerCase();
      const fullText = name + ' ' + desc;
      const dbItem = typeof findMasterItem === 'function' ? findMasterItem(pin.name) : null;
      const attackType = pin.attackType || dbItem?.attackType || '';
      const combatScope = pin.combatScope || dbItem?.combatScope || '';
      const sourceType = pin.sourceType || pin.type || dbItem?.type || '';

      // 0. Skills always route to Combat Skills (1-click d20 roller)
      if (sourceType === 'Skill' || pin.category === 'combat_skills' || pin.action === 'Check') {
        return 'combat_skills';
      }
      if ((character?.skills || []).some(sk => sk && sk.name && sk.name.toLowerCase().trim() === name)) {
        return 'combat_skills';
      }

      // Direct category override
      if (pin.category === 'spell_control') return 'spell_control';
      if (pin.category === 'spell_support') return 'spell_support';
      if (pin.category === 'offense_spell') return 'offense_spell';

      // GENERAL ARCHITECTURAL RULE (Offense vs Defense Routing):
      // Stances, maneuvers, feats, or abilities whose primary identity is offensive damage or attack,
      // but which inflict an AC/Defense penalty (e.g., -2 AC, -4 AC, penalty to AC), are OFFENSE abilities, NOT defense abilities,
      // unless they provide a genuine positive defensive benefit (positive AC bonus, dodge, saving throws, shield, counter reaction).
      const hasOffenseIdentity = /(damage|\+\d+d\d+|\bmelee\b|strike|attack\b|weapon)/i.test(fullText) ||
                                 attackType === 'weapon_buff' ||
                                 ((sourceType === 'Stance' || sourceType === 'Maneuver') && /(damage|\+\d+d\d+|strike|slash|pierce|bludgeon)/i.test(fullText));
      const hasAcPenaltyOnly = /(-\d+\s*(?:to\s*)?ac\b|penalty to ac)/i.test(fullText) &&
                               !/(\+\d+\s*(?:to\s*)?(?:ac|dodge|armor|shield|deflect)|counter|\bblock\b|\bwall of blades\b|\broots of the mountain\b|\bpearl of black doubt\b|\biron heart focus\b)/i.test(fullText);

      // If it's an offensive ability with AC penalty (e.g., Punishing Stance), route strictly to offense_melee
      if (hasOffenseIdentity && hasAcPenaltyOnly) {
        return 'offense_melee';
      }

      // 1. Spells Classification (Offense / Control / Support / Melee Weapon Buff)
      if (sourceType === 'Spell' || dbItem?.type === 'Spell') {
        if (attackType === 'weapon_buff' || /(blade of blood|keen edge|holy sword|magic weapon|align weapon)/i.test(name)) {
          return 'offense_melee';
        }
        return typeof classifySpellRole === 'function' ? classifySpellRole(pin) : 'offense_spell';
      }

      // 2. Defense checks
      if (combatScope === 'defense' || pin.category === 'defense') return 'defense';
      if (!hasAcPenaltyOnly && /(shield|armor|ac\b|defense|dodge|deflect|resist|ward|saving throw|save\b|counter|wall of blades|shield block|roots of the mountain)/i.test(fullText)) {
        if (!/(acid arrow|scorching ray|fireball|ray of frost|disintegrate|magic missile|blade of blood)/i.test(name)) {
          return 'defense';
        }
      }

      // 3. Spell-like attack types
      if (attackType === 'ranged_touch' || attackType === 'spell_auto' || attackType === 'saving_throw') {
        return typeof classifySpellRole === 'function' ? classifySpellRole(pin) : 'offense_spell';
      }

      // 4. Ranged checks
      if (attackType === 'ammunition' || combatScope === 'ranged' || sourceType === 'Ammunition' || dbItem?.type === 'Ammunition') {
        return 'offense_ranged';
      }
      if (/(arrow|bow\b|crossbow|sling|dart|shuriken|point blank|precise shot|rapid shot|many shot|far shot|enhance arrow)/i.test(name)) {
        if (!/(acid arrow)/i.test(name)) {
          return 'offense_ranged';
        }
      }

      // 5. Melee checks (Maneuver, Stance, Melee Touch, Weapon Buff)
      if (attackType === 'melee_touch' || attackType === 'weapon_buff') {
        return 'offense_melee';
      }
      if (sourceType === 'Maneuver' || sourceType === 'Stance') {
        return 'offense_melee';
      }

      return 'offense_melee';
    }

    function getAllCombatPins() {
      if (!character) return [];
      if (!character.combatPins) character.combatPins = { offense_melee: [], offense_ranged: [], offense_spell: [], spell_control: [], spell_support: [], defense: [], combat_skills: [] };
      const all = [];
      const seenNames = new Set();
      const keys = ['offense_melee', 'offense_ranged', 'offense_spell', 'spell_control', 'spell_support', 'defense', 'combat_skills', 'offense'];
      keys.forEach(k => {
        (character.combatPins[k] || []).forEach(p => {
          if (!p || !p.name) return;
          const lower = p.name.toLowerCase().trim();
          if (!seenNames.has(lower)) {
            seenNames.add(lower);
            all.push(p);
          }
        });
      });
      return all;
    }

    function getPinsForDrawer(drawerKey) {
      const all = getAllCombatPins();
      return all.filter(p => resolvePinTarget(p) === drawerKey);
    }

    function changePinTargetDirect(pinName, newTarget) {
      if (!character) return;
      const all = getAllCombatPins();
      const cleanTarget = String(pinName).toLowerCase().trim();
      const pin = all.find(p => (p.name || '').toLowerCase().trim() === cleanTarget);
      if (!pin) return;

      pin.pinTarget = newTarget;

      const targetBuckets = { offense_melee: [], offense_ranged: [], offense_spell: [], spell_control: [], spell_support: [], defense: [], combat_skills: [] };
      all.forEach(p => {
        const t = resolvePinTarget(p);
        if (!targetBuckets[t]) targetBuckets[t] = [];
        targetBuckets[t].push(p);
      });
      character.combatPins = targetBuckets;

      saveStateToStorage(true);
      try { renderOffenseModifiersGrid(); } catch (e) { reportError('char_combat:changePinTargetDirect', e); }
      try { if (typeof renderRangedModifiersGrid === 'function') renderRangedModifiersGrid(); } catch (e) { reportError('char_combat:changePinTargetDirect', e); }
      ['offense_spell', 'spell_control', 'spell_support', 'defense'].forEach(cat => {
        try { renderCombatPins(cat); } catch (e) { reportError('char_combat:changePinTargetDirect', e); }
      });
      try { if (typeof renderSpellTacticalModifiers === 'function') renderSpellTacticalModifiers(); } catch (e) { reportError('char_combat:changePinTargetDirect', e); }
      try { if (typeof recalculateCombatSpell === 'function') recalculateCombatSpell(); } catch (e) { reportError('char_combat:changePinTargetDirect', e); }

      const labelMap = {
        auto: '🎯 Auto (Rule Engine)',
        offense_spell: '⚔️ Spell: Offense',
        spell_control: '🕸️ Spell: Control',
        spell_support: '✨ Spell: Support',
        offense_melee: '⚔️ Physical: Melee',
        offense_ranged: '🏹 Physical: Ranged',
        defense: '🛡️ Physical: Defense',
        combat_skills: '🎯 Combat Skills'
      };
      showDiceTopToast({
        icon: '📌',
        title: 'Drawer Reassigned',
        breakdown: `"${pin.name}" moved to ${labelMap[newTarget] || newTarget}.`,
        total: 'Moved'
      });
    }

    function onPinModalDrawerChange() {
      const select = document.getElementById('pin-modal-drawer-select');
      if (!select || !window.currentActivePinModal) return;
      changePinTargetDirect(window.currentActivePinModal.name, select.value);
    }

    function removeCombatPinByName(pinName) {
      if (!character || !character.combatPins) return;
      const clean = (pinName || '').toLowerCase().trim();
      ['offense_melee', 'offense_ranged', 'offense_spell', 'spell_control', 'spell_support', 'defense', 'combat_skills', 'offense'].forEach(k => {
        if (Array.isArray(character.combatPins[k])) {
          character.combatPins[k] = character.combatPins[k].filter(p => (p.name || '').toLowerCase().trim() !== clean);
        }
      });
      if (Array.isArray(character.tacticalRiders)) {
        character.tacticalRiders = character.tacticalRiders.filter(m => !m || !m.name || m.name.toLowerCase().trim() !== clean);
      }
    }

    // --- SPELL TOUCH ATTACK ROLLER (BAB + DEX/STR vs TOUCH AC + DAMAGE) ---
    function rollSpellTouchAttack(spellOrIdx) {
      let s = null;
      if (typeof spellOrIdx === 'number' || (!isNaN(spellOrIdx) && typeof spellOrIdx === 'string' && /^\d+$/.test(spellOrIdx))) {
        s = character?.spellcasting?.knownSpells?.[parseInt(spellOrIdx, 10)];
      } else if (typeof spellOrIdx === 'object' && spellOrIdx !== null) {
        s = spellOrIdx;
      } else if (typeof spellOrIdx === 'string') {
        const clean = spellOrIdx.toLowerCase().trim();
        s = (character?.spellcasting?.knownSpells || []).find(sp => (sp.name || '').toLowerCase().trim() === clean)
          || (typeof findMasterItem === 'function' ? findMasterItem(spellOrIdx) : null)
          || { name: spellOrIdx };
      }
      if (!s) return;

      const dbItem = typeof findMasterItem === 'function' ? findMasterItem(s.name) : null;
      const attackType = s.attackType || dbItem?.attackType || 'ranged_touch';
      const isRanged = attackType === 'ranged_touch';

      const bab = Number(character.bab) || 0;
      const dexMod = RuleEngine ? RuleEngine.getAbilityMod(character.abilities?.dex || 10) : 0;
      const strMod = RuleEngine ? RuleEngine.getAbilityMod(character.abilities?.str || 10) : 0;
      // Same attack pipeline as weapons: buffs, conditions, Point Blank Shot, Weapon Focus (ray), RAW stacking.
      const touchAtkEval = (RuleEngine && typeof RuleEngine.evaluateTouchAttack === 'function')
        ? RuleEngine.evaluateTouchAttack(character, { attackKind: isRanged ? 'ranged-touch' : 'melee-touch', name: s.name })
        : null;
      const touchAtkBonus = touchAtkEval ? touchAtkEval.total : (isRanged ? (bab + dexMod) : (bab + strMod));

      const d20 = Math.floor(Math.random() * 20) + 1;
      const totalAtk = d20 + touchAtkBonus;
      const isCrit = d20 === 20;

      const { cl } = typeof getCasterInfo === 'function' ? getCasterInfo() : { cl: 1 };
      const dmgExpr = typeof resolveSpellEffectiveFormula === 'function' ? resolveSpellEffectiveFormula(s, cl) : (s.dice || s.damageDice || (dbItem && dbItem.dice) || '');

      let diceSides = 6;
      let diceCount = 0;
      const rolls = [];
      let dmgSum = 0;

      if (dmgExpr) {
        const match = String(dmgExpr).match(/^(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?$/i);
        if (match) {
          diceCount = parseInt(match[1], 10) || 1;
          diceSides = parseInt(match[2], 10) || 6;
          const sign = match[3] || '+';
          const mod = match[4] ? parseInt(match[4], 10) * (sign === '-' ? -1 : 1) : 0;
          for (let i = 0; i < diceCount; i++) {
            const r = Math.floor(Math.random() * diceSides) + 1;
            rolls.push(r);
            dmgSum += r;
          }
          dmgSum += mod;
        }
      }

      const dice3dList = [{ type: 'd20', value: d20 }];
      rolls.forEach(r => {
        if (dice3dList.length < 6) dice3dList.push({ type: 'd' + diceSides, value: r });
      });

      const onDone = () => {
        const critText = isCrit ? ' 💥 CRITICAL THREAT! (20/x2)' : '';
        const typeLabel = isRanged ? 'Ranged Touch Attack' : 'Melee Touch Attack';
        const dmgText = dmgExpr ? ` • Damage: ${dmgSum} (${dmgExpr} [${rolls.join('+')}])` : '';

        showDiceTopToast({
          icon: '⚡',
          title: `${s.name} - ${typeLabel}`,
          breakdown: `Touch Attack: d20 [${d20}] ${touchAtkBonus >= 0 ? '+' : '-'} ${Math.abs(touchAtkBonus)} = ${totalAtk} (vs. Target Touch AC)${touchAtkEval && touchAtkEval.breakdown ? ` [${touchAtkEval.breakdown}]` : ''}${critText}${dmgText}`,
          total: `${totalAtk} Touch Attack`
        });

        addDiceHistoryEntry({
          icon: '⚡',
          title: `${s.name} Touch Attack`,
          formula: `d20${touchAtkBonus >= 0 ? '+' : ''}${touchAtkBonus}${dmgExpr ? ` & ${dmgExpr}` : ''}`,
          breakdown: `Atk: ${totalAtk} (d20:${d20})${dmgText}`,
          total: `${totalAtk} to Hit`
        });
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function') {
        try {
          Dice3D.roll(dice3dList, onDone);
        } catch (e) {
          onDone();
        }
      } else {
        onDone();
      }
    }

    // --- AUTOMATED COMBAT PINS SYNCHRONIZATION ---
    // Readied maneuvers, known stances, equipped items with active abilities route automatically.
    function syncAutomatedCombatPins(char) {
      if (!char) return;
      if (!char.combatPins) char.combatPins = { offense_melee: [], offense_ranged: [], offense_spell: [], spell_control: [], spell_support: [], defense: [], combat_skills: [] };
      if (!char.combatPins.offense_melee) char.combatPins.offense_melee = [];
      if (!char.combatPins.offense_ranged) char.combatPins.offense_ranged = [];
      if (!char.combatPins.offense_spell) char.combatPins.offense_spell = [];
      if (!char.combatPins.spell_control) char.combatPins.spell_control = [];
      if (!char.combatPins.spell_support) char.combatPins.spell_support = [];
      if (!char.combatPins.defense) char.combatPins.defense = [];
      if (!char.combatPins.combat_skills) char.combatPins.combat_skills = [];

      // Migrate any Skill pins that were previously routed into offense_melee or other drawers into combat_skills
      ['offense_melee', 'offense_ranged', 'offense_spell', 'spell_control', 'spell_support', 'defense'].forEach(cat => {
        if (!Array.isArray(char.combatPins[cat])) return;
        const keep = [];
        char.combatPins[cat].forEach(p => {
          if (!p || !p.name) return;
          const pNameLower = p.name.toLowerCase().trim();
          const isSkill = p.sourceType === 'Skill' || p.type === 'Skill' || p.action === 'Check' ||
            (char.skills || []).some(sk => sk && sk.name && sk.name.toLowerCase().trim() === pNameLower);
          if (isSkill) {
            p.pinTarget = 'combat_skills';
            p.sourceType = 'Skill';
            if (!char.combatPins.combat_skills.some(existing => (existing.name || '').toLowerCase().trim() === pNameLower)) {
              char.combatPins.combat_skills.push(p);
            }
          } else {
            keep.push(p);
          }
        });
        char.combatPins[cat] = keep;
      });

      // Migration: Clean up or migrate any legacy utility/offense pins
      if (Array.isArray(char.combatPins.utility) && char.combatPins.utility.length > 0) {
        char.combatPins.utility.forEach(pin => {
          if (!pin || !pin.name) return;
          const isConsumable = pin.sourceType === 'Consumable' || /potion|scroll|wand/i.test(pin.name);
          if (!isConsumable) {
            const targetCat = resolvePinTarget(pin);
            if (!char.combatPins[targetCat].some(p => (p.name || '').toLowerCase() === (pin.name || '').toLowerCase())) {
              char.combatPins[targetCat].push(pin);
            }
          }
        });
        delete char.combatPins.utility;
      }

      if (Array.isArray(char.combatPins.offense) && char.combatPins.offense.length > 0) {
        char.combatPins.offense.forEach(pin => {
          if (!pin || !pin.name) return;
          const target = resolvePinTarget(pin);
          if (!char.combatPins[target]) char.combatPins[target] = [];
          if (!char.combatPins[target].some(p => (p.name || '').toLowerCase() === (pin.name || '').toLowerCase())) {
            char.combatPins[target].push(pin);
          }
        });
        delete char.combatPins.offense;
      }

      // Helper: detect active ability or spell effect in an equipped item via Pure Canonical V3 blocks
      function inspectItemActiveAbility(item) {
        if (typeof RuleEngine === 'undefined' || typeof RuleEngine.classifyV3ItemActiveAbility !== 'function') return null;
        return RuleEngine.classifyV3ItemActiveAbility(item, char);
      }

      // 1. Gather all current target auto-items
      const currentAutoPins = [];

      // A. Readied maneuvers
      const readiedManeuvers = char.tomeOfBattle?.readiedManeuvers || [];
      readiedManeuvers.forEach(m => {
        if (!m || !m.name) return;
        const mName = (m.name || '').toLowerCase();
        const mDesc = (m.notes || m.benefit || '').toLowerCase();
        const mDisc = (m.discipline || '').toLowerCase();
        const mAction = (m.action || 'Standard').toLowerCase();
        const fullText = mName + ' ' + mDesc + ' ' + mDisc;

        let cat = 'offense_melee';
        if (mDisc.includes('setting sun') || mAction.includes('immediate') || /(counter|block|wall of blades|shield|save|ac\b|dodge|defense|mind over body|moment of perfect mind|action before thought|iron heart focus)/i.test(fullText)) {
          cat = 'defense';
        }

        const dmgExpr = (Array.isArray(m.effects) && m.effects.find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'))?.dice) || m.damageDice || (typeof findDiceExpression === 'function' ? findDiceExpression(m.notes || m.benefit) : '');
        currentAutoPins.push({
          autoKey: `maneuver_${m.name.toLowerCase()}`,
          autoType: 'readied_maneuver',
          category: cat,
          name: m.name,
          sourceType: 'Maneuver',
          action: m.action || 'Standard',
          badge: dmgExpr || m.discipline || 'Maneuver',
          desc: m.notes || m.benefit || ''
        });
      });

      // B. Known stances
      const stancesKnown = char.tomeOfBattle?.stancesKnown || [];
      stancesKnown.forEach(st => {
        if (!st || !st.name) return;
        const stName = (st.name || '').toLowerCase();
        const stDesc = (st.benefit || '').toLowerCase();
        const fullText = stName + ' ' + stDesc;

        let cat = 'offense_melee';
        const hasPositiveDef = /(\+\d+\s*(?:to\s*)?(?:ac|dodge|armor|shield|deflect)|counter|\bblock\b|roots of the mountain|bolstering|clarity|pearl of black doubt|iron heart focus)/i.test(fullText);
        const hasAcPenaltyOnly = /(-\d+\s*(?:to\s*)?ac\b|penalty to ac)/i.test(fullText) && !hasPositiveDef;

        if (!hasAcPenaltyOnly && (hasPositiveDef || /(dodge|defense|saving throw|save\b|shield)/i.test(fullText))) {
          cat = 'defense';
        }

        const dmgExpr = (Array.isArray(st.effects) && st.effects.find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'))?.dice) || st.damageDice || (typeof findDiceExpression === 'function' ? findDiceExpression(st.benefit) : '');
        currentAutoPins.push({
          autoKey: `stance_${st.name.toLowerCase()}`,
          autoType: 'known_stance',
          category: cat,
          name: st.name,
          sourceType: 'Stance',
          action: 'Swift',
          badge: dmgExpr || 'Stance',
          desc: st.benefit || ''
        });
      });

      // C. Equipped items with active abilities
      if (char.bodySlots) {
        Object.entries(char.bodySlots).forEach(([slotKey, item]) => {
          const activeData = inspectItemActiveAbility(item);
          if (activeData) {
            currentAutoPins.push({
              autoKey: `equipped_${slotKey}_${item.name.toLowerCase()}`,
              autoType: 'equipped_item',
              category: activeData.category,
              name: item.name,
              sourceType: item.category || 'Item',
              action: activeData.action,
              badge: activeData.badge,
              desc: activeData.desc
            });
          }
        });
      }

      // D. Belt items from gearPool (quick-access belt-pouch gear only; exclude wearable body-slot magic items)
      if (Array.isArray(char.gearPool)) {
        char.gearPool.filter(g => g && g.isBelt && !g.isEquipped && !_isWearableBodySlotItem(g) && g.category !== 'Consumable' && !/potion|scroll|wand/i.test(g.name || '')).forEach(item => {
          const name = (item.name || '').toLowerCase();
          const desc = (item.desc || '').toLowerCase();
          const fullText = name + ' ' + desc;

          let cat = /(shield|barkskin|armor|defense|protection|dodge|save|resist)/i.test(fullText) ? 'defense' : 'offense_melee';
          const badge = item.qty ? `${item.qty} Left` : (item.category || 'Belt');
          currentAutoPins.push({
            autoKey: `belt_${item.id || item.name.toLowerCase()}`,
            autoType: 'belt_item',
            category: cat,
            name: item.name,
            sourceType: item.category || 'Item',
            action: 'Standard',
            badge: badge,
            desc: item.desc || 'Quick-access belt item.'
          });
        });
      }

      // E. Special Abilities (Monster breath weapons, active offensive strikes, fear aura, counters)
      if (Array.isArray(char.specialAbilities)) {
        char.specialAbilities.forEach(a => {
          if (!a || !a.name) return;
          const aName = (a.name || '').toLowerCase();
          const aBenefit = (a.benefit || a.desc || '').toLowerCase();
          const fullText = aName + ' ' + aBenefit;

          // Exclude pure passive DR/SR from attack pin drawers (they are displayed in special defense card)
          const isPureDrSr = /^(damage reduction|spell resistance)\s*\d+/i.test(aName.trim()) && !/breath|attack|aura|burst/i.test(fullText);
          if (isPureDrSr) return;

          const isBreath = /breath weapon|cone of|line of/i.test(fullText);
          const isAttack = isBreath || /gaze|frightful|fear|swallow|rend|constrict|trample|pounce|rake|poison|spit|tail sweep|crush|roar|smite/i.test(fullText);
          const isDefensive = /aura|ward|counter|shield|resistance|immunity|fortification/i.test(fullText) && !isBreath && !isAttack;

          if (isAttack || isDefensive) {
            let cat = isDefensive ? 'defense' : (isBreath ? 'offense_melee' : 'offense_melee');
            if (/ranged|ray|bolt|spit/i.test(fullText) && !isBreath) cat = 'offense_ranged';

            const dmgExpr = typeof findDiceExpression === 'function' ? findDiceExpression(a.benefit || a.desc || '') : '';
            const badge = dmgExpr || (a.type ? `[${a.type}]` : 'Special');

            currentAutoPins.push({
              autoKey: `special_${a.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
              autoType: 'special_ability',
              category: cat,
              name: a.name,
              sourceType: a.type ? `Special Ability (${a.type})` : 'Special Ability',
              action: isBreath ? 'Standard' : (a.action || 'Standard'),
              badge: badge,
              desc: a.benefit || a.desc || ''
            });
          }
        });
      }

      // Seamlessly tag existing pins matching current auto-pins if they don't have autoType yet
      const allCategories = ['offense_melee', 'offense_ranged', 'offense_spell', 'spell_control', 'spell_support', 'defense', 'offense'];
      currentAutoPins.forEach(autoPin => {
        if (!autoPin || !autoPin.name) return;
        const autoNameLower = (autoPin.name || '').toLowerCase();
        allCategories.forEach(c => {
          const match = (char.combatPins[c] || []).find(p => (p && p.name ? p.name : '').toLowerCase() === autoNameLower);
          if (match && !match.autoType) {
            match.autoType = autoPin.autoType;
            match.autoKey = autoPin.autoKey;
            if (!match.badge && autoPin.badge) match.badge = autoPin.badge;
          }
        });
      });

      // 2. Reconcile with character.combatPins:
      // Remove outdated auto-pins that no longer match any current auto-item
      const validAutoKeys = new Set(currentAutoPins.map(p => p.autoKey));
      allCategories.forEach(c => {
        if (Array.isArray(char.combatPins[c])) {
          char.combatPins[c] = char.combatPins[c].filter(p => {
            if (!p) return false;
            if (!p.autoType) return true; // Keep manual pins
            return validAutoKeys.has(p.autoKey);
          });
        }
      });

      // 3. Migrate auto-pins to updated category if not manually overridden by user
      currentAutoPins.forEach(autoPin => {
        if (!autoPin || !autoPin.name) return;
        const autoNameLower = (autoPin.name || '').toLowerCase();
        allCategories.forEach(c => {
          if (c !== autoPin.category && Array.isArray(char.combatPins[c])) {
            const wrongIdx = char.combatPins[c].findIndex(p => p && p.autoType && (p.name || '').toLowerCase() === autoNameLower && (!p.pinTarget || p.pinTarget === 'auto'));
            if (wrongIdx !== -1) {
              const [moved] = char.combatPins[c].splice(wrongIdx, 1);
              moved.category = autoPin.category;
              if (!char.combatPins[autoPin.category]) char.combatPins[autoPin.category] = [];
              if (!char.combatPins[autoPin.category].some(p => (p && p.name ? p.name : '').toLowerCase() === autoNameLower)) {
                char.combatPins[autoPin.category].push(moved);
              }
            }
          }
        });
      });

      // 4. Add missing auto-pins
      currentAutoPins.forEach(autoPin => {
        if (!autoPin || !autoPin.name) return;
        const autoNameLower = (autoPin.name || '').toLowerCase();
        let exists = false;
        allCategories.forEach(c => {
          if ((char.combatPins[c] || []).some(p => (p && p.name ? p.name : '').toLowerCase() === autoNameLower)) {
            exists = true;
          }
        });

        if (!exists) {
          if (!char.combatPins[autoPin.category]) char.combatPins[autoPin.category] = [];
          char.combatPins[autoPin.category].push({
            id: 'auto_' + autoPin.autoKey + '_' + Date.now(),
            autoKey: autoPin.autoKey,
            autoType: autoPin.autoType,
            name: autoPin.name,
            sourceType: autoPin.sourceType,
            action: autoPin.action,
            badge: autoPin.badge,
            desc: autoPin.desc
          });
        }
      });
    }

    function toggleCombatBuffActive(idx) {
      if (!character || !Array.isArray(character.buffs) || !character.buffs[idx]) return;
      const buff = character.buffs[idx];
      if (buff.id && typeof toggleBuffActive === 'function') {
        toggleBuffActive(buff.id);
        return;
      }
      if (typeof CharStore !== 'undefined' && CharStore.dispatch) {
        const wasActive = buff.active !== false;
        const grantedTempHp = (wasActive && typeof getBuffGrantedTempHp === 'function')
          ? getBuffGrantedTempHp(buff)
          : 0;
        CharStore.dispatch({
          type: 'combat/toggleBuff',
          payload: { index: idx, id: buff.id || buff.name, grantedTempHp },
          label: `Toggle Buff: ${buff.name || idx}`
        });
        if (wasActive && grantedTempHp > 0 && typeof markPlayerHpChanged === 'function') {
          markPlayerHpChanged();
        }
        renderAll({ skipRecompute: true });
      }
    }
    window.toggleCombatBuffActive = toggleCombatBuffActive;

    function removeCombatBuff(idx) {
      if (!character || !Array.isArray(character.buffs) || !character.buffs[idx]) return;
      const buff = character.buffs[idx];
      if (typeof CharStore !== 'undefined' && CharStore.dispatch) {
        const wasActive = buff && buff.active !== false;
        const grantedTempHp = (wasActive && typeof getBuffGrantedTempHp === 'function')
          ? getBuffGrantedTempHp(buff)
          : 0;
        CharStore.dispatch({
          type: 'combat/removeBuff',
          payload: { index: idx, id: buff.id, name: buff.name, grantedTempHp },
          label: `Remove Buff: ${buff.name || idx}`
        });
        if (wasActive && grantedTempHp > 0 && typeof markPlayerHpChanged === 'function') {
          markPlayerHpChanged();
        }
        renderAll({ skipRecompute: true });
      }
    }
    window.removeCombatBuff = removeCombatBuff;


    function renderCombatCockpit() {
      if (!character) return;
      if (!character.tactical) {
        character.tactical = {
          powerAttack: 0, flanking: false, charge: false, higherGround: false,
          combatExpertise: 0, fightingDefensively: false, totalDefense: false,
          shieldBlockActive: false, round: 1
        };
      }
      if (!character.combatPins) {
        character.combatPins = { offense_melee: [], offense_ranged: [], offense_spell: [], spell_control: [], spell_support: [], defense: [], combat_skills: [] };
      }
      if (!character.weaponAttackProfiles) {
        character.weaponAttackProfiles = {};
      }
      try { syncAutomatedCombatPins(character); } catch (err) { console.warn('syncAutomatedCombatPins error:', err); }
      try { ensureActiveModifiersPool(); } catch (err) { console.warn('ensureActiveModifiersPool error:', err); }
      try {
        if (window.DnDUI && typeof window.DnDUI.renderConditionWarningBanner === 'function') {
          window.DnDUI.renderConditionWarningBanner(character, 'combat-condition-warning-banner');
        }
      } catch (err) { console.warn('renderConditionWarningBanner error:', err); }
      if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
        window.Sheet.play.scheduleRender();
      }
    }

    // --- OFF-HAND & TWF SELECTOR ---
    function renderOffHandSelector() {}

    function onOffHandChange() {
      const select = document.getElementById('active-offhand-select');
      if (!select) return;

      const currentMainWep = character.activeWeapon || character.tactical?.weaponSets?.set1?.mainWeapon;
      const mainIsDouble = typeof RuleEngine !== 'undefined' && RuleEngine.isDoubleWeapon ? RuleEngine.isDoubleWeapon(currentMainWep) : false;
      const mainIsTwoHand = typeof RuleEngine !== 'undefined' ? RuleEngine.isTwoHandedWeapon(currentMainWep) : false;
      const hasOversized = typeof RuleEngine !== 'undefined' ? RuleEngine.hasOversizedWeaponFeat(character) : false;

      // Rule 1: Prevent equipping another weapon in the off-hand
      if (mainIsTwoHand && !mainIsDouble && !hasOversized && select.value !== 'None') {
        select.value = 'None';
        character.activeOffHand = 'None';
        if (typeof showToast === 'function') {
          showToast(`Your main-hand weapon "${currentMainWep}" is two-handed! Cannot equip an off-hand weapon or shield without Monkey Grip.`, 'warning');
        }
        return;
      }

      if (typeof window !== 'undefined' && window.CharStore && typeof window.CharStore.dispatch === 'function') {
        if (!window.CharStore.getDoc() && typeof character !== 'undefined') {
          window.CharStore._syncExternalCharacterRef(character);
        }
        window.CharStore.dispatch({
          type: 'combat/setOffHand',
          label: 'Change Off-Hand',
          payload: { activeOffHand: select.value },
          meta: { label: 'Change Off-Hand', cloudSync: false }
        });
      } else {
        character.activeOffHand = select.value;
        saveStateToStorage(false);
      }
      renderOffHandSelector();
      if (typeof patchCockpitDOM === 'function') {
        patchCockpitDOM();
      } else {
        recalculateOffense();
      }
    }

    // --- TACTICAL DEFENSE CONTROLS ---
    function syncCalmStepperInputs(kind, val) {
      if (typeof document === 'undefined') return;
      const numVal = Number(val) || 0;
      document.querySelectorAll('#calm-play-root .calm-pa-stepper').forEach(wrap => {
        const inp = wrap.querySelector(`.calm-step-input[data-step-kind="${kind}"]`);
        if (!inp) return;
        inp.value = String(numVal);
        wrap.classList.toggle('active', numVal > 0);
        const minusBtn = wrap.querySelector('[data-delta="-1"]');
        if (minusBtn) minusBtn.disabled = numVal <= 0;
        const plusBtn = wrap.querySelector('[data-delta="1"]');
        const maxV = inp.max !== '' ? Number(inp.max) : NaN;
        if (plusBtn && Number.isFinite(maxV)) plusBtn.disabled = numVal >= maxV;
      });
    }

    function adjustCombatExpertise(delta, opts) {
      const isToggle = Boolean(opts && opts.toggle);
      CharStore.dispatch({
        type: 'combat/adjustCombatExpertise',
        payload: isToggle ? {} : { delta },
        label: isToggle ? 'Toggle Combat Expertise' : 'Adjust Combat Expertise',
        meta: { label: isToggle ? 'Toggle Combat Expertise' : 'Adjust Combat Expertise', cloudSync: false, debouncePersist: true }
      });
      const _ceOut = typeof CharStore.getLastOutcome === 'function' ? CharStore.getLastOutcome() : null;
      if (_ceOut?.featRequired && typeof showToast === 'function') showToast(`${_ceOut.featRequired} feat required (applied as table override).`, 'warning');
      syncCalmStepperInputs('combatExpertise', character.tactical?.combatExpertise);
      if (isToggle || !window.Sheet?.regions?.owns?.('combat')) {
        patchCockpitDOM();
      }
    }

    function adjustDeadlyAim(opts) {
      const isToggle = !opts || opts.toggle !== false;
      CharStore.dispatch({
        type: 'combat/adjustDeadlyAim',
        payload: isToggle ? {} : (opts || {}),
        label: 'Toggle Deadly Aim',
        meta: { label: 'Toggle Deadly Aim', cloudSync: false, debouncePersist: true }
      });
      const _daOut = typeof CharStore.getLastOutcome === 'function' ? CharStore.getLastOutcome() : null;
      if (_daOut?.featRequired && typeof showToast === 'function') showToast(`${_daOut.featRequired} feat required (applied as table override).`, 'warning');
      patchCockpitDOM();
    }

    function onToggleFightingDefensively() {
      CharStore.dispatch({
        type: 'combat/toggleTacticalMod',
        payload: { key: 'fightingDefensively' },
        label: 'Toggle Fighting Defensively',
        meta: { label: 'Toggle Fighting Defensively', cloudSync: false }
      });
      patchCockpitDOM();
    }

    function onToggleTotalDefense() {
      CharStore.dispatch({
        type: 'combat/toggleTacticalMod',
        payload: { key: 'totalDefense' },
        label: 'Toggle Total Defense',
        meta: { label: 'Toggle Total Defense', cloudSync: false }
      });
      patchCockpitDOM();
    }

    function adjustPowerAttack(delta, opts) {
      const wasTotalDefense = Boolean(character.tactical?.totalDefense);
      const isToggle = Boolean(opts && opts.toggle);
      CharStore.dispatch({
        type: 'combat/adjustPowerAttack',
        payload: isToggle ? {} : { delta },
        label: isToggle ? 'Toggle Power Attack' : 'Adjust Power Attack',
        meta: { label: isToggle ? 'Toggle Power Attack' : 'Adjust Power Attack', cloudSync: false, debouncePersist: true }
      });
      const _paOut = typeof CharStore.getLastOutcome === 'function' ? CharStore.getLastOutcome() : null;
      if (_paOut?.featRequired && typeof showToast === 'function') showToast(`${_paOut.featRequired} feat required (applied as table override).`, 'warning');
      const paVal = Number(character.tactical?.powerAttack) || 0;
      const input = document.getElementById('power-attack-val');
      if (input) input.value = paVal;
      syncCalmStepperInputs('powerAttack', paVal);
      if (isToggle || (wasTotalDefense && !character.tactical?.totalDefense)) {
        patchCockpitDOM();
      } else if (!window.Sheet?.regions?.owns?.('combat')) {
        patchCockpitDOM({ defense: false });
      }
    }

    // --- REACTIVE MANEUVERS & COUNTERS ---
    function triggerShieldBlockReaction() {
      if (!character.tactical) character.tactical = {};
      CharStore.dispatch({
        type: 'combat/toggleTacticalMod',
        payload: { key: 'shieldBlockActive' },
        label: 'Toggle Shield Block',
        meta: { label: 'Toggle Shield Block', cloudSync: false }
      });
      const nextState = Boolean(character.tactical?.shieldBlockActive);
      patchCockpitDOM();
      if (nextState) {
        if (typeof consumeActionEconomy === 'function') {
          consumeActionEconomy('immediate', 'Shield Block');
        }
        // ToB p.60: the bonus goes to an adjacent ally against one attack; the initiator's own AC is unchanged.
        const sbInfo = RuleEngine.getShieldBlockAllyBonus(character);
        const sbParts = sbInfo.hasShield
          ? `shield +${sbInfo.shieldBonus}, +4`
          : 'no shield equipped: shield +0, +4';
        const sbBreakdown = `Adjacent ally gains a +${sbInfo.total} shield bonus to AC against one attack (${sbParts}).`;
        showDiceTopToast({
          icon: '🛡️',
          title: 'Shield Block',
          breakdown: sbBreakdown,
          total: `Ally +${sbInfo.total} AC`
        });
        addDiceHistoryEntry({
          icon: '🛡️',
          title: 'Shield Block',
          formula: `Ally +${sbInfo.total} shield AC`,
          breakdown: `Immediate Action (Devoted Spirit counter). ${sbBreakdown}`,
          total: `Ally +${sbInfo.total} AC`
        });
      }
    }

    function rollAttackOfOpportunity() {
      const ruleFlags = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateRuleFlags === 'function')
        ? (RuleEngine.evaluateRuleFlags(character) || {})
        : {};
      const dexMod = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getAbilityMod === 'function')
        ? RuleEngine.getAbilityMod(character.abilities?.dex ?? 10)
        : 0;
      const maxAoO = ruleFlags.allowFlatFootedAoO ? Math.max(1, 1 + Math.max(0, dexMod)) : 1;
      const usedAoO = Number(character.tactical?.aooUsed) || 0;
      if (usedAoO >= maxAoO) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: '⚠️',
            title: 'AoO Limit Reached',
            breakdown: `0/${maxAoO} Attacks of Opportunity remaining this round. Advance round to refresh.`,
            total: `0/${maxAoO}`
          });
        }
        return;
      }

      const mainWepId = character.tactical?.weaponSets?.set1?.mainWeaponId || character.activeWeaponId || '';
      const wepName = character.activeWeapon === 'None'
        ? 'Unarmed Strike'
        : (character.activeWeapon || character.tactical?.weaponSets?.set1?.mainWeapon || 'Unarmed Strike');
      const allWeps = Array.isArray(character.weapons) ? character.weapons : [];
      const wep = (mainWepId && allWeps.find(w => w && w.id === mainWepId)) ||
        allWeps.find(w => w && w.name === wepName) ||
        findWeaponEverywhere(wepName) ||
        { name: 'Unarmed Strike', dice: '1d3', critMin: 20, critMult: 2, dmgType: 'Bludgeoning', isLight: true, category: 'Unarmed' };
      if (!wep) return;
      if (wep.isShieldBash) markShieldBashed();

      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'combat/spendAoO',
          payload: {},
          meta: { label: 'Attack of Opportunity', cloudSync: false }
        });
      }

      const tacticalOpts = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.tacticalOptionsFromDoc === 'function')
        ? RuleEngine.tacticalOptionsFromDoc(character)
        : {
          powerAttack: Number(character.tactical?.powerAttack) || 0,
          flanking: Boolean(character.tactical?.flanking)
        };
      const riderWepKey = typeof getRiderWeaponKey === 'function' ? getRiderWeaponKey(wep, wep.name, false) : wep.name;
      const aooCustomMods = (character.tacticalRiders || []).filter(m => {
        if (!m || !m.active || !m.name || m.modeEntryId) return false;
        if (m.name.includes('TWF') || m.name.includes('Flurry')) return false;
        if (m.combatScope === 'ranged' || m.scope === 'Ranged Only') return false;
        return true;
      });
      const evalResult = RuleEngine.evaluateWeaponAttack(character, wep, {
        ...tacticalOpts,
        isAoO: true,
        grip: character.tactical?.weaponSets?.set1?.grip || '1-Hand',
        activeStance: character.activeStance || 'None',
        customModifiers: aooCustomMods,
        activeRiders: typeof getSessionActiveRiders === 'function' ? getSessionActiveRiders(riderWepKey) : []
      });

      const { noCritConfirm, maneuverCrit } = typeof getCombatHouseRules === 'function'
        ? getCombatHouseRules(character)
        : { noCritConfirm: false, maneuverCrit: false };
      const activeMods = (character.tacticalRiders || []).filter(m => m && m.active);
      const precisionRule = character.houseRules?.precisionDamageRule || 'once_per_turn';
      const firstAtk = evalResult.iteratives?.[0] || 0;
      const d20 = Math.floor(Math.random() * 20) + 1;
      const isThreat = d20 >= (Number(evalResult.critMin) || 20);
      const isCrit = isThreat && noCritConfirm;
      const mult = isCrit ? (Number(evalResult.critMult) || 2) : 1;

      // Damage roll
      let diceSides = 6;
      let diceCount = 1;
      const match = String(evalResult.baseDice || wep.dice || '1d6').match(/(\d+)d(\d+)/i);
      if (match) {
        diceCount = parseInt(match[1]) || 1;
        diceSides = parseInt(match[2]) || 6;
      }
      let dmgRollSum = 0;
      const rolls = [];
      for (let i = 0; i < diceCount * mult; i++) {
        const r = Math.floor(Math.random() * diceSides) + 1;
        rolls.push(r);
        dmgRollSum += r;
      }
      const flatDmg = (Number(evalResult.netFlatDamage) || 0) * mult;
      const preRolledExtras = preRollAttackExtras(evalResult, activeMods, 0, isCrit, mult, maneuverCrit, precisionRule);
      const attackPlans = [{
        idx: 1,
        label: `AoO: ${wep.name}`,
        hand: 'main',
        badgeColor: 'amber',
        d20,
        bonus: firstAtk,
        totalAtk: d20 + firstAtk,
        isThreat,
        isCrit,
        mult,
        chargeMult: 1,
        baseDiceFormula: `${diceCount * mult}d${diceSides}`,
        weaponRolls: rolls,
        weaponRollSum: dmgRollSum,
        flatDmg,
        evalResult,
        preRolledExtras,
        breakdown: []
      }];

      const diceList = [{ type: 'd20', value: d20 }];
      rolls.forEach(r => diceList.push({ type: 'd' + diceSides, value: r }));
      preRolledExtras.extraDice3D.forEach(d => diceList.push(d));

      const finalizeAoO = () => {
        renderAttackResults(attackPlans, evalResult, activeMods, maneuverCrit, {
          title: `Attack of Opportunity (AoO): ${wep.name}`,
          rollTitle: `Attack of Opportunity: ${wep.name}`,
          kind: 'aoo',
          icon: '⚡'
        });
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function') {
        try {
          Dice3D.roll(diceList.slice(0, 12), finalizeAoO);
        } catch (e) { finalizeAoO(); }
      } else {
        finalizeAoO();
      }
    }

    function getCombatSkillInfo(skillName) {
      if (!character || !skillName) return { name: skillName || 'Skill', total: 0, formatted: '+0' };
      const target = String(skillName).toLowerCase().trim();
      const isMerged = character.settings?.mergeSkills !== false;

      // 1. Check Consolidated Skills if active or explicitly named
      if (typeof DND35_CONSOLIDATED_SKILLS !== 'undefined' && Array.isArray(DND35_CONSOLIDATED_SKILLS)) {
        const conDef = DND35_CONSOLIDATED_SKILLS.find(c =>
          c.name.toLowerCase() === target ||
          c.key.toLowerCase() === target ||
          (isMerged && c.components.some(comp => comp === target))
        );
        if (conDef && (isMerged || conDef.name.toLowerCase() === target)) {
          const compSkills = (character.skills || []).filter(s => conDef.components.includes(s.key));
          const ranks = Math.max(0, ...compSkills.map(s => Number(s.ranks) || 0));
          const misc = Math.max(0, ...compSkills.map(s => Number(s.misc) || 0));
          const statMod = RuleEngine ? RuleEngine.getAbilityMod(character.abilities?.[conDef.stat] || 10) : 0;
          const acpVal = conDef.acp ? Math.min(0, Number(character.acBreakdown?.acp) || 0) : 0;
          const evalSkillObj = (typeof RuleEngine !== 'undefined' && RuleEngine.evaluateSkillBonus)
            ? RuleEngine.evaluateSkillBonus(character, conDef.key, conDef.name, conDef.stat)
            : { total: Number(character.buffSkillBonus) || 0 };
          const total = ranks + statMod + misc + acpVal + (Number(evalSkillObj.total) || 0);
          return {
            name: skillName,
            total,
            formatted: (total >= 0 ? '+' : '') + total,
            situational: Array.isArray(evalSkillObj?.situational) ? evalSkillObj.situational : []
          };
        }
      }

      // 2. Check Standard Character Skills (exact match first, then includes)
      const skills = character.skills || [];
      let sk = skills.find(s => s && s.name && s.name.toLowerCase().trim() === target);
      if (!sk) {
        sk = skills.find(s => s && s.name && s.name.toLowerCase().includes(target));
      }
      if (!sk) {
        return { name: skillName, total: 0, formatted: '+0' };
      }

      const statMod = RuleEngine ? RuleEngine.getAbilityMod(character.abilities?.[sk.stat] || 10) : 0;
      const acpVal = sk.acp ? Math.min(0, Number(character.acBreakdown?.acp) || 0) : 0;
      const evalSkillObj = (typeof RuleEngine !== 'undefined' && RuleEngine.evaluateSkillBonus)
        ? RuleEngine.evaluateSkillBonus(character, sk.key || sk.name, sk.name, sk.stat)
        : { total: Number(character.buffSkillBonus) || 0 };
      const total = (Number(sk.ranks) || 0) + statMod + (Number(sk.misc) || 0) + acpVal + (Number(evalSkillObj.total) || 0);
      return {
        name: sk.name || skillName,
        total,
        formatted: (total >= 0 ? '+' : '') + total,
        situational: Array.isArray(evalSkillObj?.situational) ? evalSkillObj.situational : []
      };
    }


    function toggleExpandCombatSkills() {
      window.combatSkillsDrawerExpanded = !window.combatSkillsDrawerExpanded;
    }
    window.toggleExpandCombatSkills = toggleExpandCombatSkills;

    function unpinCombatSkill(skillName) {
      if (!character || !skillName) return;
      removeCombatPinByName(skillName);
      saveStateToStorage(true);
      renderAll();
      showDiceTopToast({
        icon: '📌',
        title: 'Skill Unpinned',
        breakdown: `"${skillName}" removed from 🎯 Combat Skills.`,
        total: 'Removed'
      });
    }

    function rollCombatSkill(skillName) {
      const info = getCombatSkillInfo(skillName);
      const bonus = info.total;
      const d20 = Math.floor(Math.random() * 20) + 1;
      const total = d20 + bonus;
      const signStr = bonus >= 0 ? `+ ${bonus}` : `- ${Math.abs(bonus)}`;
      const formulaSign = bonus >= 0 ? `+${bonus}` : `${bonus}`;
      const dischargedSk = dischargeActivePowersForRoll('skill', skillName);
      const dischargedNote = dischargedSk.length > 0 ? ` • ✨ Discharged: ${dischargedSk.map(m => m.name).join(', ')}` : '';

      const _sitBaseRaw = Array.isArray(info?.situational) ? info.situational : [];
      const _sitOpts = (window.UI && window.UI.Calm && typeof window.UI.Calm.groupSituationalItems === 'function')
        ? window.UI.Calm.groupSituationalItems(_sitBaseRaw, character)
        : [];

      const finalizeSkill = () => {
        const baseBreakdownStr = `d20 (${d20}) ${signStr} = ${total}${dischargedNote}`;
        const pubRes = (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function')
          ? window.Sheet.results.publish({
              kind: 'skill',
              title: `${skillName} Check`,
              summary: `${total}`,
              total: String(total),
              baseTotal: total,
              baseBreakdown: baseBreakdownStr,
              situationalOptions: _sitOpts,
              activeSitKeys: [],
              isCrit: d20 === 20,
              formula: `d20${formulaSign}`,
              breakdown: baseBreakdownStr
            })
          : null;
        addDiceHistoryEntry({
          icon: '🎯',
          title: `${skillName} Check`,
          formula: `d20${formulaSign}`,
          breakdown: baseBreakdownStr,
          baseBreakdown: baseBreakdownStr,
          total: `${total}`,
          baseTotal: total,
          situationalOptions: _sitOpts,
          activeSitKeys: [],
          sheetResultId: pubRes && pubRes.id ? pubRes.id : null,
          isCrit: d20 === 20
        });
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function') {
        try {
          Dice3D.roll([{ type: 'd20', value: d20 }], finalizeSkill);
        } catch (e) { finalizeSkill(); }
      } else {
        finalizeSkill();
      }
    }

    // --- ACTIVATED ABILITIES & ITEMS (abilities, charged items, consumables) ---
    function renderCockpitConsumables() {}

    function consumeCockpitItem(encodedName) {
      const name = decodeURIComponent(encodedName);

      // If it is a daily-charge item, automatically route to consumeCockpitDailyItem
      let dailyItem = null;
      let dailySlotKey = null;
      if (character.bodySlots) {
        for (const [sk, sItem] of Object.entries(character.bodySlots)) {
          if (sItem && sItem.name === name && ensureItemDailyCharges(sItem)) {
            dailyItem = sItem;
            dailySlotKey = sk;
            break;
          }
        }
      }
      if (!dailyItem && Array.isArray(character.gearPool)) {
        const gItem = character.gearPool.find(g => g && g.name === name);
        if (gItem && ensureItemDailyCharges(gItem)) {
          dailyItem = gItem;
        }
      }
      if (dailyItem) {
        consumeCockpitDailyItem(encodedName, dailySlotKey);
        return;
      }

      // One code path with the Inventory page: the store's 'consumable/use' reducer (via consumeItem3D)
      // applies the item's V3 plan (healing, condition cures, damage) and decrements the quantity.
      const item = (character.gearPool || []).find(g => g && g.name === name);
      if (!item || (item.qty !== undefined && item.qty !== null && Number(item.qty) <= 0)) {
        showDiceTopToast({ icon: '⚠️', title: 'Depleted', breakdown: `No ${name} remaining in inventory.`, total: '0 Left' });
        return;
      }
      if (typeof consumeActionEconomy === 'function') {
        consumeActionEconomy('standard', name);
      }
      consumeItem3D('pool', item.id);
    }

    // ====================================================
    // 🐾 COMPANION & MOUNT COMBAT (ADR-058 Faz 1b)
    // ====================================================
    function getActiveCombatCompanion() {
      if (!character) return null;
      if (window.CharStore && typeof window.CharStore.getActiveCompanion === 'function') {
        return window.CharStore.getActiveCompanion(character);
      }
      const list = Array.isArray(character.companions) ? character.companions.filter(c => c && c.baseMonsterId) : [];
      if (list.length === 0) return null;
      return list.find(c => String(c.id) === String(character.activeCompanionId)) || list[0];
    }

    function getActiveCombatCompanionStats() {
      const activeComp = getActiveCombatCompanion();
      if (!activeComp) return null;
      const sheetList = window.CharStore?.getSheet?.()?.companions?.list;
      if (Array.isArray(sheetList)) {
        const hit = sheetList.find(s => String(s.id) === String(activeComp.id));
        if (hit) return hit;
      }
      if (window.RuleEngine && typeof window.RuleEngine.calculateCompanionStats === 'function') {
        return window.RuleEngine.calculateCompanionStats(character, activeComp);
      }
      return null;
    }

    // =========================================================================
    // ADR-058 Faz 2: Wild Shape / Alternate Form Cockpit Bar & Picker Modal
    // =========================================================================
    function getCombatActiveFormView() {
      if (window.CharStore && typeof window.CharStore.getSheet === 'function') {
        const s = window.CharStore.getSheet();
        if (s && s.activeForm) return s.activeForm;
      }
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.deriveActiveFormView === 'function') {
        return RuleEngine.deriveActiveFormView(character);
      }
      return { active: false, eligible: false };
    }

    function buildWildShapeActivatedCardHtml(af) {
      if (!af || (!af.eligible && !af.active)) return '';

      if (!af.active) {
        const typesStr = Array.isArray(af.allowedTypes) ? af.allowedTypes.join('/') : 'Animal';
        return `
          <div id="cockpit-wild-shape-bar" class="px-2.5 py-1.5 rounded-xl bg-slate-900/90 border border-emerald-700/50 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="text-emerald-400 font-black text-sm">🐾</span>
              <span class="font-bold text-emerald-300">Wild Shape</span>
              <span class="text-[10px] font-mono text-slate-400">(Normal: ${af.dailyUses || 1}/day${af.elementalDailyUses > 0 ? ` • ⚡ Elemental: ${af.elementalDailyUses}/day` : ''} • ≤${af.maxHd || 5} HD • ${UI.escapeHtml(typesStr)} • ${af.durationHours || 5}h)</span>
            </div>
            <button type="button" data-action="combat:open-wild-shape-modal" class="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-[11px] shadow-sm transition cursor-pointer">Assume Form</button>
          </div>
        `;
      }

      const natBtns = (af.naturalAttacks || []).map((atk, idx) => {
        const sign = atk.attackBonus >= 0 ? '+' : '';
        const cnt = atk.count > 1 ? `${atk.count}× ` : '';
        return `
          <button type="button" data-action="combat:roll-form-attack" data-atk-idx="${idx}"
                  class="px-1.5 py-0.5 rounded bg-slate-950 hover:bg-emerald-950 border border-emerald-700/60 text-[10px] font-mono text-emerald-300 hover:text-white transition cursor-pointer inline-flex items-center gap-1">
            <span>⚔️</span>
            <span class="font-bold">${UI.escapeHtml(cnt + atk.name)}</span>
            <span class="text-amber-300">${sign}${atk.attackBonus}</span>
            <span class="text-slate-400">(${UI.escapeHtml(atk.damageFormula)})</span>
            ${atk.special ? `<span class="text-[10px] px-1 rounded bg-emerald-900/80 text-emerald-200 border border-emerald-600/50">${UI.escapeHtml(String(atk.special))}</span>` : ''}
          </button>
        `;
      }).join('');

      return `
        <div id="cockpit-wild-shape-bar" class="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-500/70 space-y-2 text-xs shadow-sm">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5 min-w-0">
              <span class="font-black text-emerald-300">🐾 ${UI.escapeHtml(af.name)}</span>
              <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-950 text-emerald-300 border border-emerald-700/60">${UI.escapeHtml(af.size || 'Medium')} • ${Number(af.hd) || 1} HD • NA +${Number(af.naturalArmor) || 0}</span>
              ${af.canCastSpells ? '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-950 text-sky-300 border border-sky-700/60">✨ Natural Spell</span>' : '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-950 text-slate-400 border border-slate-700">🔇 No Speech</span>'}
            </div>
            <div class="flex items-center gap-1.5">
              <button type="button" data-action="combat:open-wild-shape-modal" class="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 text-emerald-300 border border-emerald-700/60 text-[10px] font-bold cursor-pointer transition">Change Form</button>
              <button type="button" data-action="combat:revert-wild-shape" class="px-2 py-0.5 rounded bg-rose-950/80 hover:bg-rose-800 text-rose-200 border border-rose-600/60 text-[10px] font-bold cursor-pointer transition">Revert</button>
            </div>
          </div>
          ${natBtns ? `<div class="flex flex-wrap items-center gap-1.5">${natBtns}</div>` : ''}
        </div>
      `;
    }

    function openWildShapeModal() {
      if (window.CalmModals && typeof window.CalmModals.openWildShapeModal === 'function') {
        window.CalmModals.openWildShapeModal();
      }
    }

    function assumeWildShapeForm(monsterId, monsterName) {
      if (!monsterId) return;
      let usedStore = false;
      if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
        if (!window.CharStore.getDoc()) window.CharStore._syncExternalCharacterRef(character);
        window.CharStore.dispatch({
          type: 'form/activate',
          payload: { baseMonsterId: monsterId, kind: 'wild_shape', name: monsterName || monsterId },
          meta: { label: `Wild Shape: ${monsterName || monsterId}` }
        });
        usedStore = true;
      } else if (character) {
        character.activeForm = { active: true, kind: 'wild_shape', baseMonsterId: monsterId, name: monsterName || monsterId };
      }
      if (typeof renderAll === 'function') renderAll({ skipRecompute: usedStore });
      if (typeof showToast === 'function') showToast(`Assumed Wild Shape: ${monsterName || monsterId}.`, 'success');
    }

    function revertWildShapeForm() {
      let usedStore = false;
      if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
        if (!window.CharStore.getDoc()) window.CharStore._syncExternalCharacterRef(character);
        window.CharStore.dispatch({ type: 'form/revert', payload: {}, meta: { label: 'Revert Wild Shape' } });
        usedStore = true;
      } else if (character) {
        character.activeForm = null;
      }
      if (typeof renderAll === 'function') renderAll({ skipRecompute: usedStore });
      if (typeof showToast === 'function') showToast('Reverted to true form.', 'info');
    }

    function rollWildShapeNaturalAttack(atkIdx) {
      const af = getCombatActiveFormView();
      if (!af || !af.active || !Array.isArray(af.naturalAttacks) || !af.naturalAttacks[atkIdx]) return;
      const atk = af.naturalAttacks[atkIdx];
      const atkBonus = Number(atk.attackBonus) || 0;
      const d20 = Math.floor(Math.random() * 20) + 1;
      const totalAtk = d20 + atkBonus;
      const dmgRes = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.rollDiceFormula === 'function')
        ? RuleEngine.rollDiceFormula(atk.damageFormula || '1d4')
        : { total: Math.max(1, Number(atk.damageBonus) || 1) };
      const msg = `${af.name} — ${atk.name}: Atk ${totalAtk >= 0 ? '+' : ''}${totalAtk} (d20:${d20} ${atkBonus >= 0 ? '+' : ''}${atkBonus}) • Dmg ${dmgRes.total} (${atk.damageFormula || '1d4'} ${atk.dmgType || ''})`.trim();
      const dischargedWild = dischargeActivePowersForRoll('attack');
      const fullMsg = dischargedWild.length > 0
        ? `${msg} • ✨ Discharged: ${dischargedWild.map(m => m.name).join(', ')}`
        : msg;
      const finishWildRoll = () => {
        if (typeof addDiceHistoryEntry === 'function') {
          addDiceHistoryEntry({
            icon: '🐾',
            title: `${af.name}: ${atk.name}`,
            formula: `1d20${atkBonus >= 0 ? '+' : ''}${atkBonus} & ${atk.damageFormula || '1d4'}`,
            breakdown: fullMsg,
            total: `${dmgRes.total} Dmg`,
            isCrit: d20 === 20
          });
        } else if (typeof showToast === 'function') {
          showToast(fullMsg, 'info');
        }
        if (typeof appendToCombatLog === 'function') appendToCombatLog(fullMsg);
        if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
          window.Sheet.results.publish({
            kind: 'attack',
            title: `${af.name} — ${atk.name}`,
            summary: `Atk ${totalAtk >= 0 ? '+' : ''}${totalAtk} • ${dmgRes.total} Dmg`,
            total: `${dmgRes.total} Dmg`,
            isCrit: d20 === 20,
            formula: `1d20${atkBonus >= 0 ? '+' : ''}${atkBonus} & ${atk.damageFormula || '1d4'}`,
            breakdown: fullMsg
          });
        }
      };
      if (window.Dice3D && typeof Dice3D.roll === 'function') {
        try {
          Dice3D.roll([{ type: 'd20', value: d20 }], finishWildRoll);
        } catch (e) { finishWildRoll(); }
      } else {
        finishWildRoll();
      }
    }

    function renderCockpitCompanionCard() {
      if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
        window.Sheet.play.scheduleRender();
      }
    }

    function adjustCompanionHp(delta) {
      const activeComp = getActiveCombatCompanion();
      if (!character || !activeComp) return;
      const stats = getActiveCombatCompanionStats();
      const maxHp = stats ? stats.hp.max : 20;
      let dispatched = false;
      if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
        if (!window.CharStore.getDoc()) window.CharStore._syncExternalCharacterRef(character);
        window.CharStore.dispatch({
          type: 'companion/adjustHp',
          payload: { compId: activeComp.id, delta, maxHp },
          meta: { label: `Companion HP (${delta >= 0 ? '+' : ''}${delta})`, cloudSync: false }
        });
        dispatched = true;
      } else {
        const cur = activeComp.currentHp !== undefined ? activeComp.currentHp : maxHp;
        activeComp.currentHp = Math.max(0, Math.min(maxHp, cur + delta));
      }
      const out = window.CharStore?.getLastOutcome?.();
      const next = out?.currentHp ?? activeComp.currentHp ?? maxHp;

      if (!dispatched) saveStateToStorage(false);
      if (!_isCalmCombatOwned()) {
        renderCockpitCompanionCard();
        if (typeof renderCoreFeatsAndSpecialAbilities === 'function') {
          renderCoreFeatsAndSpecialAbilities();
        }
        if (typeof renderCompanionGearView === 'function') {
          renderCompanionGearView();
        }
      } else if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
        window.Sheet.bus.emit(['hp', 'combat'], { source: 'combat:companionHp' });
      }

      showDiceTopToast({
        icon: delta >= 0 ? '💚' : '🩸',
        title: `${activeComp.name || 'Companion'} HP`,
        breakdown: `Current HP: ${next} / ${maxHp}`,
        total: (delta >= 0 ? '+' : '') + delta
      });
    }

    function rollCompanionSingleStrikeData(atk) {
      const d20 = Math.floor(Math.random() * 20) + 1;
      const isCrit = d20 === 20;
      const isFumble = d20 === 1;
      const atkBonusNum = Number(atk?.attackBonus) || 0;
      const totalAtk = d20 + atkBonusNum;
      const dice3d = [{ type: 'd20', value: d20 }];
      let dmgRoll = 0;
      const rawRolls = [];
      const diceMatch = String(atk?.damageDice || '').match(/(\d+)d(\d+)/i);
      if (diceMatch) {
        const count = parseInt(diceMatch[1], 10);
        const sides = parseInt(diceMatch[2], 10);
        const supported = [4, 6, 8, 10, 12, 20].includes(sides);
        for (let i = 0; i < count; i++) {
          const r = Math.floor(Math.random() * sides) + 1;
          dmgRoll += r;
          rawRolls.push(r);
          if (supported && dice3d.length < 6) dice3d.push({ type: `d${sides}`, value: r });
        }
      } else {
        dmgRoll = 3;
        rawRolls.push(3);
      }
      const rawTotal = dmgRoll + (Number(atk?.damageBonus) || 0);
      const totalDmg = Math.max(1, rawTotal);
      return { atk, d20, isCrit, isFumble, totalAtk, dmgRoll, rawRolls, rawTotal, totalDmg, dice3d };
    }

    function _toCompanionStrikeSummary(r, idx) {
      const dmgVal = Number(r.totalDmg) || 0;
      const atkBonus = Number(r.atk?.attackBonus) || 0;
      const dmgBonus = Number(r.atk?.damageBonus) || 0;
      const rawTot = Number(r.rawTotal ?? (Number(r.dmgRoll) || 0) + dmgBonus);
      const clampDelta = rawTot < 1 ? (1 - rawTot) : 0;
      return {
        idx: idx + 1,
        label: r.atk?.name || `Strike ${idx + 1}`,
        d20: r.d20,
        totalAtk: r.totalAtk,
        isCrit: Boolean(r.isCrit),
        isThreat: Boolean(r.isCrit),
        damage: dmgVal,
        weaponDmg: dmgVal,
        extraDetails: [],
        attackParts: [
          { label: 'd20', value: r.d20 },
          ...(atkBonus ? [{ label: 'Attack Bonus', value: atkBonus }] : [])
        ],
        dmgBreakdownParts: [
          { label: r.atk?.damageDice || 'Damage', rolls: Array.isArray(r.rawRolls) ? r.rawRolls : [], value: Number(r.dmgRoll) || dmgVal },
          ...(dmgBonus ? [{ label: 'Str / Bonus', value: dmgBonus }] : []),
          ...(clampDelta > 0 ? [{ label: 'Min 1 (RAW)', value: clampDelta }] : [])
        ]
      };
    }

    function rollCompanionAttack(attackIdx) {
      const activeComp = getActiveCombatCompanion();
      if (!character || !activeComp) return;
      const stats = getActiveCombatCompanionStats();
      if (!stats || !stats.attacks[attackIdx]) return;

      const res = rollCompanionSingleStrikeData(stats.attacks[attackIdx]);
      const { atk, d20, isCrit, totalAtk, dmgRoll, totalDmg, dice3d } = res;

      const onComplete = () => {
        const signedAtk = `${totalAtk >= 0 ? '+' : ''}${totalAtk}`;
        const dmgB = Number(atk.damageBonus) || 0;
        const signedDmgB = dmgB ? (dmgB >= 0 ? ` + ${dmgB}` : ` - ${Math.abs(dmgB)}`) : '';
        const bd = `Atk: ${signedAtk} (d20: ${d20}) • Dmg: ${totalDmg} (${atk.damageDice} [${dmgRoll}]${signedDmgB})`;
        const esc = (s) => (typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function') ? UI.escapeHtml(String(s || '')) : String(s || '');
        const escBd = `Atk: ${signedAtk} (d20: ${d20}) • Dmg: ${totalDmg} (${esc(atk.damageDice)} [${dmgRoll}]${signedDmgB})`;
        if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
          window.Sheet.results.publish({
            kind: 'attack',
            title: `${stats.customName} — ${atk.name}`,
            summary: `${totalDmg} HP Damage`,
            total: `${totalDmg} Dmg`,
            isCrit: Boolean(isCrit),
            formula: `${signedAtk} | ${atk.damageDice}`,
            breakdown: bd,
            strikes: [_toCompanionStrikeSummary(res, 0)]
          });
        }
        addDiceHistoryEntry({
          icon: '⚔️',
          title: `${stats.customName} ${atk.name}`,
          formula: `${signedAtk} | ${atk.damageDice}`,
          breakdown: escBd,
          total: `${totalDmg} Damage`,
          isCrit: Boolean(isCrit)
        });
      };

      if (window.Dice3D && typeof window.Dice3D.roll === 'function' && dice3d.length > 0) {
        window.Dice3D.roll(dice3d.slice(0, 10), onComplete);
      } else {
        onComplete();
      }
    }

    function rollCompanionFullAttack() {
      const activeComp = getActiveCombatCompanion();
      if (!character || !activeComp) return;
      const stats = getActiveCombatCompanionStats();
      if (!stats || !Array.isArray(stats.attacks) || stats.attacks.length === 0) return;

      const results = [];
      const dice3dAll = [];
      stats.attacks.forEach(atk => {
        const cnt = Math.max(1, Number(atk.count) || 1);
        for (let c = 0; c < cnt; c++) {
          const strikeObj = cnt > 1 ? { ...atk, name: `${atk.name} ${c + 1}` } : atk;
          const r = rollCompanionSingleStrikeData(strikeObj);
          results.push(r);
          r.dice3d.forEach(d => { if (dice3dAll.length < 10) dice3dAll.push(d); });
        }
      });

      const grandDmg = results.reduce((s, r) => s + r.totalDmg, 0);
      const anyCrit = results.some(r => r.isCrit);
      const onComplete = () => {
        const esc = (s) => (typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function') ? UI.escapeHtml(String(s || '')) : String(s || '');
        const rawFormula = results.map(r => `${r.atk.name}: ${r.totalAtk >= 0 ? '+' : ''}${r.totalAtk}`).join(' | ');
        const bd = results.map(r => `${r.atk.name}: ${r.totalAtk >= 0 ? '+' : ''}${r.totalAtk} (${r.totalDmg} dmg)`).join(' • ');
        const escBd = results.map(r => `${esc(r.atk.name)}: ${r.totalAtk >= 0 ? '+' : ''}${r.totalAtk} (${r.totalDmg} dmg)`).join(' • ');
        if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
          window.Sheet.results.publish({
            kind: 'attack',
            title: `${stats.customName} — Full Attack (${results.length} Strikes)`,
            summary: `${grandDmg} HP Damage`,
            total: `${grandDmg} Dmg`,
            isCrit: anyCrit,
            formula: rawFormula,
            breakdown: bd,
            strikes: results.map((r, i) => _toCompanionStrikeSummary(r, i))
          });
        }
        addDiceHistoryEntry({
          icon: '🐾',
          title: `${stats.customName} Full Attack`,
          formula: rawFormula,
          breakdown: escBd,
          total: `${grandDmg} Damage`,
          isCrit: anyCrit
        });
      };

      if (window.Dice3D && typeof window.Dice3D.roll === 'function' && dice3dAll.length > 0) {
        window.Dice3D.roll(dice3dAll, onComplete);
      } else {
        onComplete();
      }
    }

    function rollCompanionTactical(actionType) {
      const activeComp = getActiveCombatCompanion();
      if (!character || !activeComp) return;
      const stats = getActiveCombatCompanionStats();
      if (!stats) return;

      const d20 = Math.floor(Math.random() * 20) + 1;
      if (actionType === 'trip') {
        const bonus = stats.abilityMods.str;
        const total = d20 + bonus;
        showDiceTopToast({
          icon: '💥',
          title: `${stats.customName} Trip Check`,
          breakdown: `d20: ${d20} + Str mod ${bonus >= 0 ? '+' : ''}${bonus}`,
          total: total
        });
      } else if (actionType === 'touch_spell') {
        showDiceTopToast({
          icon: '⚡',
          title: `${stats.customName} Touch Delivery`,
          breakdown: `Familiar delivers master's touch spell via natural touch attack`,
          total: 'Delivered'
        });
      }
    }

    // ====================================================
    // ⏱️ SPRINT E6: TIMERS, MORNING ROUTINES, SPELL MATRIX & CONTINGENCIES
    // ====================================================
    function rollDiceFormulaSimple(formulaStr) {
      const raw = String(formulaStr || '').trim();
      if (!raw) return { total: 0, dice3d: [], rollDesc: '' };
      if (/^-?\d+$/.test(raw)) {
        const n = parseInt(raw, 10) || 0;
        return { total: n, dice3d: [], rollDesc: String(n) };
      }
      const m = raw.match(/(\d*)d(\d+)(?:\s*([+-])\s*(\d+))?/i);
      if (!m) {
        const n = Number(raw) || 0;
        return { total: n, dice3d: [], rollDesc: String(n) };
      }
      const count = Math.max(1, Math.min(30, parseInt(m[1] || '1', 10) || 1));
      const sides = Math.max(2, parseInt(m[2], 10) || 6);
      const sign = m[3] === '-' ? -1 : 1;
      const bonus = m[4] ? sign * (parseInt(m[4], 10) || 0) : 0;
      const rolls = [];
      const dice3d = [];
      const supported3d = [4, 6, 8, 10, 12, 20, 100].includes(sides);
      let sum = 0;
      for (let i = 0; i < count; i++) {
        const r = Math.floor(Math.random() * sides) + 1;
        rolls.push(r);
        sum += r;
        if (supported3d && dice3d.length < 10) dice3d.push({ type: `d${sides}`, value: r });
      }
      const total = Math.max(0, sum + bonus);
      const bonusStr = bonus > 0 ? `+${bonus}` : (bonus < 0 ? `${bonus}` : '');
      return { total, dice3d, rollDesc: `${count}d${sides}${bonusStr} [${rolls.join(',')}] = ${total}` };
    }

    function rollDiceFormulaWith3D(formulaStr, onDone) {
      const res = rollDiceFormulaSimple(formulaStr);
      if (window.Dice3D && typeof window.Dice3D.roll === 'function' && res.dice3d.length > 0) {
        window.Dice3D.roll(res.dice3d, () => onDone(res));
      } else {
        onDone(res);
      }
    }

    function buildE6QuickToolbarHtml() {
      return `
        <div class="pt-1.5 mt-1 border-t border-slate-800/80 flex flex-wrap items-center gap-1">
          <button type="button" data-action="e6:open-timer-modal" class="px-2 py-0.5 rounded bg-slate-800/90 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-[10px] font-bold transition cursor-pointer" title="Add Periodic, Delayed, or Sustained Spell Timer">+ ⏱️ Timer</button>
        </div>
      `;
    }

    function buildE6TimersAndRoutinesHtml(timers, routines) {
      const curRound = Number(character?.tactical?.round || character?.encounterRound) || 1;
      let html = '';

      if (timers.length > 0) {
        html += `<div class="text-[10px] font-black uppercase tracking-wider text-cyan-400 pt-1">⏱️ Active Timers</div>`;
        html += timers.map(t => {
          const kind = t.kind || 'periodic';
          const remRounds = (t.endRound !== null && t.endRound !== undefined) ? Math.max(0, Number(t.endRound) - curRound) : null;
          const kindBadge = kind === 'delayed'
            ? `<span class="px-1 rounded bg-rose-950 text-rose-300 border border-rose-700/60 text-[10px] font-mono">💥 ${remRounds !== null ? remRounds + ' rd' : 'Delayed'}</span>`
            : (kind === 'sustained'
              ? `<span class="px-1 rounded bg-sky-950 text-sky-300 border border-sky-700/60 text-[10px] font-mono">⚡ ${remRounds !== null ? remRounds + ' rd' : 'Active'}</span>`
              : `<span class="px-1 rounded bg-cyan-950 text-cyan-300 border border-cyan-700/60 text-[10px] font-mono">⏱️ /${t.intervalRounds || 1}rd${remRounds !== null ? ' · ' + remRounds + ' left' : ''}</span>`);
          const metaParts = [];
          if (t.formula) metaParts.push(`${t.hpEffect === 'heal' ? '+' : (t.hpEffect === 'damage' ? '-' : '')}${t.formula}${t.damageType ? ' ' + t.damageType : ''}`);
          if (t.dc) metaParts.push(`DC ${t.dc}${t.saveType ? ' ' + t.saveType : ''}`);
          if (t.note) metaParts.push(t.note);
          const triggerLabel = kind === 'delayed' ? '💥 Detonate' : '⚡ Trigger';
          return `
            <div class="bg-slate-900/90 border border-cyan-800/60 rounded-lg p-2 flex items-center justify-between gap-2 shadow-sm">
              <div class="min-w-0 flex-1">
                <div class="text-xs font-bold text-cyan-100 flex items-center gap-1.5 flex-wrap">
                  <span class="truncate">${UI.escapeHtml(t.name)}</span>
                  ${kindBadge}
                </div>
                ${metaParts.length > 0 ? `<div class="text-[10px] text-slate-400 truncate mt-0.5">${UI.escapeHtml(metaParts.join(' • '))}</div>` : ''}
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" data-action="e6:trigger-timer" data-timer-id="${UI.escapeAttr(t.id)}" class="py-1 px-2 bg-cyan-700 hover:bg-cyan-600 text-white font-bold text-[10px] rounded transition cursor-pointer">${triggerLabel}</button>
                <button type="button" data-action="e6:remove-timer" data-timer-id="${UI.escapeAttr(t.id)}" class="py-1 px-1.5 bg-slate-800 hover:bg-rose-800 text-slate-400 hover:text-white font-bold text-[10px] rounded transition cursor-pointer" title="Remove Timer">✕</button>
              </div>
            </div>
          `;
        }).join('');
      }

      if (routines.length > 0) {
        html += `
          <div class="flex items-center justify-between pt-1">
            <span class="text-[10px] font-black uppercase tracking-wider text-amber-400">☀️ Morning Routine (After Long Rest)</span>
            <button type="button" data-action="e6:run-morning-routine" class="px-2 py-0.5 rounded bg-amber-700 hover:bg-amber-600 text-white font-bold text-[10px] transition cursor-pointer" title="Cast all enabled Morning Routine buffs now">☀️ Run Now</button>
          </div>
        `;
        html += routines.map(r => {
          const enabled = r.enabled !== false;
          const tags = [];
          tags.push(r.discipline === 'noslot' ? 'No Slot' : `Lvl ${r.effectiveSlotLevel ?? r.slotLevel ?? 1} ${r.discipline || 'spontaneous'}`);
          if (Array.isArray(r.metamagic) && r.metamagic.length > 0) tags.push(r.metamagic.join(', '));
          if (r.targetWeapon) tags.push(`⚔️ ${r.targetWeapon}`);
          if (r.chosenEnergy) tags.push(`🛡️ ${r.chosenEnergy}`);
          return `
            <div class="bg-slate-900/80 border ${enabled ? 'border-amber-800/50' : 'border-slate-800 opacity-60'} rounded-lg px-2 py-1.5 flex items-center justify-between gap-2">
              <div class="min-w-0 flex-1">
                <div class="text-xs font-bold text-amber-100 truncate">${UI.escapeHtml(r.spellName || r.name)}</div>
                <div class="text-[10px] text-slate-400 truncate">${UI.escapeHtml(tags.join(' • '))}${r.autoCastOnLongRest !== false ? ' • Auto on Long Rest' : ''}</div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" data-action="e6:toggle-routine" data-routine-id="${UI.escapeAttr(r.id)}" class="py-0.5 px-2 rounded text-[10px] font-bold border transition cursor-pointer ${enabled ? 'bg-emerald-950 text-emerald-300 border-emerald-700/60' : 'bg-slate-800 text-slate-400 border-slate-700'}">${enabled ? 'ON' : 'OFF'}</button>
                <button type="button" data-action="e6:remove-routine" data-routine-id="${UI.escapeAttr(r.id)}" class="py-0.5 px-1.5 bg-slate-800 hover:bg-rose-800 text-slate-400 hover:text-white font-bold text-[10px] rounded transition cursor-pointer" title="Remove Routine">✕</button>
              </div>
            </div>
          `;
        }).join('');
      }
      return html;
    }

    function buildE6SpellMatrixHtml(mat) {
      const _matRs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
        ? RuleEngine.getActiveRuleset(character, { allowNull: true })
        : null;
      const durText = (_matRs && typeof _matRs.formatRoundsDuration === 'function')
        ? _matRs.formatRoundsDuration(mat.remainingRounds)
        : `${mat.remainingRounds || 0} rounds`;
      const activeStored = (Array.isArray(mat.storedSpells) ? mat.storedSpells : []).filter(s => s && !s.released);
      const seqIds = Array.isArray(mat.sequenceIds) ? mat.sequenceIds : [];
      const hasSeq = mat.allowSequence && seqIds.length === 2 && seqIds.every(id => activeStored.some(s => s.id === id));

      let html = `
        <div class="flex items-center justify-between pt-1">
          <span class="text-[10px] font-black uppercase tracking-wider text-indigo-400">🔷 ${UI.escapeHtml(mat.name || 'Spell Matrix')} (${activeStored.length}/${mat.maxStored})</span>
          <div class="flex items-center gap-1">
            ${mat.lockedDamage > 0 ? `<span class="px-1.5 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-700/60 text-[10px] font-mono" title="Unhealable backlash damage while matrix persists">🔒 -${mat.lockedDamage} Max HP</span>` : ''}
            <span class="px-1.5 py-0.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-700/60 text-[10px] font-mono">${UI.escapeHtml(durText)}</span>
            ${activeStored.length < mat.maxStored ? `<button type="button" data-action="e6:open-load-matrix-modal" class="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[10px] transition cursor-pointer">+ Load</button>` : ''}
            <button type="button" data-action="e6:dismiss-matrix" class="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-rose-800 text-slate-300 hover:text-white font-bold text-[10px] transition cursor-pointer" title="Dismiss Matrix & unlock HP">🛑</button>
          </div>
        </div>
      `;

      if (activeStored.length === 0) {
        html += `<div class="bg-slate-900/70 border border-indigo-900/40 rounded-lg p-2 text-[10px] text-slate-400 italic">Matrix open — load up to ${mat.maxStored} Quicken-eligible spell(s) of ≤3rd level.</div>`;
      } else {
        html += activeStored.map(sp => {
          const inSeq = seqIds.includes(sp.id);
          return `
            <div class="bg-slate-900/90 border ${inSeq ? 'border-indigo-500/80' : 'border-indigo-900/50'} rounded-lg p-2 flex items-center justify-between gap-2">
              <div class="min-w-0 flex-1">
                <div class="text-xs font-bold text-indigo-200 flex items-center gap-1.5 truncate">
                  ${mat.allowSequence ? `<button type="button" data-action="e6:toggle-matrix-seq" data-entry-id="${UI.escapeAttr(sp.id)}" class="px-1 rounded text-[10px] border cursor-pointer ${inSeq ? 'bg-indigo-600 text-white border-indigo-400' : 'bg-slate-800 text-slate-400 border-slate-700'}" title="Link into 2-spell Swift Sequence">🔗</button>` : ''}
                  <span class="truncate">${UI.escapeHtml(sp.spellName)}</span>
                  <span class="text-[10px] font-mono text-indigo-300">Lvl ${sp.level} · CL ${sp.casterLevel}${sp.dc ? ' · DC ' + sp.dc : ''}</span>
                </div>
              </div>
              <button type="button" data-action="e6:release-matrix-spell" data-entry-id="${UI.escapeAttr(sp.id)}" class="shrink-0 py-1 px-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[10px] rounded transition cursor-pointer">⚡ Release (Swift)</button>
            </div>
          `;
        }).join('');
      }

      if (hasSeq) {
        html += `
          <div class="flex items-center justify-end gap-1.5 pt-0.5">
            <button type="button" data-action="e6:release-matrix-seq" class="py-1 px-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-extrabold text-[10px] rounded shadow transition cursor-pointer">⚡ Release 2-Spell Sequence (Swift)</button>
          </div>
        `;
      }

      if (mat.allowAutoTrigger && activeStored.length > 0) {
        html += `
          <div class="bg-indigo-950/40 border border-indigo-700/60 rounded-lg px-2 py-1 flex items-center justify-between gap-2 text-[10px]">
            <span class="text-indigo-200 truncate">🎯 Auto-Trigger: <strong>${UI.escapeHtml(mat.autoTriggerText || 'Not set')}</strong></span>
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" data-action="e6:edit-matrix-trigger" class="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold cursor-pointer">Edit</button>
              ${mat.autoTriggerText ? `<button type="button" data-action="e6:fire-matrix-trigger" class="px-1.5 py-0.5 rounded bg-purple-700 hover:bg-purple-600 text-white font-bold cursor-pointer">⚡ Fire</button>` : ''}
            </div>
          </div>
        `;
      }
      return html;
    }

    function buildE6ContingenciesHtml(contingencies) {
      const classHd = Array.isArray(character?.levelProgression)
        ? character.levelProgression.filter(r => r && r.active !== false).length
        : (Number(character?.level) || 1);
      const totalHd = Math.max(1, classHd + Math.max(0, Math.floor(Number(character?.racialHitDice || character?.racialHd || 0))));
      const craftedCount = contingencies.filter(c => c.kind === 'crafted').length;

      let html = `<div class="text-[10px] font-black uppercase tracking-wider text-purple-400 pt-1">🔮 Contingencies${craftedCount > 0 ? ` (Crafted ${craftedCount}/${totalHd} HD)` : ''}</div>`;
      html += contingencies.map(c => {
        const badge = c.kind === 'crafted'
          ? `<span class="px-1 rounded bg-amber-950 text-amber-300 border border-amber-700/60 text-[10px] font-mono">Crafted</span>`
          : (c.kind === 'psionic'
            ? `<span class="px-1 rounded bg-cyan-950 text-cyan-300 border border-cyan-700/60 text-[10px] font-mono">Psionic · ${c.daysRemaining || 1}d</span>`
            : `<span class="px-1 rounded bg-purple-950 text-purple-300 border border-purple-700/60 text-[10px] font-mono">Spell · ${c.daysRemaining || 1}d</span>`);
        return `
          <div class="bg-slate-900/90 border border-purple-900/50 rounded-lg p-2 flex items-center justify-between gap-2 shadow-sm">
            <div class="min-w-0 flex-1">
              <div class="text-xs font-bold text-purple-100 flex items-center gap-1.5 flex-wrap">
                <span class="truncate">${UI.escapeHtml(c.spellName)}</span>
                ${badge}
                <span class="text-[10px] font-mono text-slate-400">CL ${c.casterLevel || 1}${c.dc ? ' · DC ' + c.dc : ''}</span>
              </div>
              <div class="text-[10px] text-slate-300 italic truncate mt-0.5">If: "${UI.escapeHtml(c.triggerText)}"</div>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" data-action="e6:trigger-contingency" data-ctg-id="${UI.escapeAttr(c.id)}" class="py-1 px-2 bg-purple-700 hover:bg-purple-600 text-white font-bold text-[10px] rounded transition cursor-pointer" title="Trigger Contingency (No Action Required)">⚡ Trigger</button>
              <button type="button" data-action="e6:remove-contingency" data-ctg-id="${UI.escapeAttr(c.id)}" class="py-1 px-1.5 bg-slate-800 hover:bg-rose-800 text-slate-400 hover:text-white font-bold text-[10px] rounded transition cursor-pointer" title="Dismiss Contingency">✕</button>
            </div>
          </div>
        `;
      }).join('');
      return html;
    }

    function executeMatrixOrContingencySpellEffect(entry, sourceLabel) {
      if (!entry || !character) return;
      const effCl = Math.max(1, Number(entry.casterLevel || character.level) || 1);
      const dbSpell = (typeof RuleEngine !== 'undefined' && RuleEngine.getMasterDbEntry)
        ? (RuleEngine.getMasterDbEntry({ id: entry.spellId, name: entry.spellName }, 'Spell')
          || RuleEngine.getMasterDbEntry({ id: entry.spellId, name: entry.spellName }, 'Power'))
        : null;
      const spellStub = Object.assign({}, dbSpell || {}, {
        id: entry.spellId || (dbSpell && dbSpell.id) || `e6_${Date.now()}`,
        name: entry.spellName,
        level: entry.level ?? entry.spellLevel ?? (dbSpell && dbSpell.level) ?? 1,
        casterLevel: effCl,
        metamagic: Array.isArray(entry.metamagic) ? entry.metamagic : [],
        ...(entry.chosenEnergy ? { chosenEnergy: entry.chosenEnergy, choice: entry.chosenEnergy } : {})
      });
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveSpellBuffSpec === 'function') {
        const spec = RuleEngine.resolveSpellBuffSpec(spellStub, character, effCl);
        if (spec && spec.isBuffSpell) {
          if (entry.chosenEnergy || entry.targetWeapon) {
            if (typeof window.applySpellBuffToCharacter === 'function') {
              window.applySpellBuffToCharacter(spellStub, effCl, {
                chosenEnergy: entry.chosenEnergy || undefined,
                targetWeapon: entry.targetWeapon || undefined,
                slotLabel: sourceLabel,
                icon: '⚡'
              });
              return;
            }
          } else if (typeof window.handleBuffSpellCast === 'function') {
            if (window.handleBuffSpellCast(spellStub, effCl, sourceLabel, '⚡')) return;
          }
        }
      }
      showDiceTopToast({
        icon: '⚡',
        title: `${UI.escapeHtml(entry.spellName)} Released!`,
        breakdown: `${UI.escapeHtml(sourceLabel)} • CL ${effCl}${entry.dc ? ` • Save DC ${entry.dc}` : ''} (No additional slot spent)`,
        total: 'Cast'
      });
    }

    function getCharacterSpellOptionsForE6() {
      const seen = new Set();
      const out = [];
      const addFrom = (arr, disc) => {
        if (!Array.isArray(arr)) return;
        arr.forEach(sp => {
          if (!sp || !sp.name) return;
          const key = `${disc}:${String(sp.id || sp.name || '').toLowerCase()}`;
          if (seen.has(key)) return;
          seen.add(key);
          out.push({
            id: sp.id || null,
            name: sp.name,
            level: Number(sp.level) || 0,
            effectiveSlotLevel: Number(sp.effectiveSlotLevel ?? sp.slotLevel ?? sp.level) || 0,
            discipline: disc,
            castingTime: sp.castingTime || sp.delivery?.castingTime || '1 standard action',
            metamagic: Array.isArray(sp.metamagic) ? sp.metamagic : []
          });
        });
      };
      addFrom(character?.spellcasting?.preparedSpells, 'prepared');
      addFrom(character?.spellcasting?.divineSpells, 'divine');
      addFrom(character?.spellcasting?.spellsKnown, 'spontaneous');
      addFrom(character?.spellcasting?.knownSpells, 'spontaneous');
      addFrom(character?.spellcasting?.spellbook, 'prepared');
      return out.sort((a, b) => (a.level - b.level) || a.name.localeCompare(b.name));
    }

    function openAddCombatTimerModal() {
      if (window.CalmModals && typeof window.CalmModals.openE6TimerModal === 'function') {
        window.CalmModals.openE6TimerModal();
      }
    }

    function openAddMorningRoutineModal(preset = {}) {
      if (window.CalmModals && typeof window.CalmModals.openE6RoutineModal === 'function') {
        window.CalmModals.openE6RoutineModal(preset);
      }
    }

    function getSavedSpellPreset(spellId) {
      const key = String(spellId || '').toLowerCase().trim();
      if (!key) return null;
      const map = character?.spellcasting?.spellPresets;
      return (map && typeof map === 'object' && map[key] && typeof map[key] === 'object') ? map[key] : null;
    }

    function openSpellMatrixModal(preset = {}) {
      if (window.CalmModals && typeof window.CalmModals.openE6MatrixModal === 'function') {
        window.CalmModals.openE6MatrixModal(preset);
      }
    }

    function openLoadMatrixSpellModal() {
      if (window.CalmModals && typeof window.CalmModals.openE6LoadMatrixModal === 'function') {
        window.CalmModals.openE6LoadMatrixModal();
      }
    }

    function openAddContingencyModal(preset = {}) {
      if (window.CalmModals && typeof window.CalmModals.openE6ContingencyModal === 'function') {
        window.CalmModals.openE6ContingencyModal(preset);
      }
    }

    document.addEventListener('e6:open-modal', (ev) => {
      const d = ev && ev.detail;
      if (!d || !d.kind) return;
      if (d.kind === 'routine') openAddMorningRoutineModal(d.preset || {});
      else if (d.kind === 'matrix') openSpellMatrixModal(d.preset || {});
      else if (d.kind === 'contingency') openAddContingencyModal(d.preset || {});
    });

    // --- ROUND ADVANCEMENT & REST ---
    function advanceCombatRound() {
      let notes = [];
      let nextRound = 1;
      if (typeof CharStore !== 'undefined' && CharStore.dispatch) {
        // Pre-roll any due periodic timers with dice formulas for 1-step atomic Undo
        const curRound = Number(character?.tactical?.round || character?.encounterRound) || 1;
        const upcomingRound = curRound + 1;
        const timers = Array.isArray(character?.combatTimers) ? character.combatTimers : [];
        const tickRolls = {};
        timers.forEach(t => {
          if (t && t.kind === 'periodic' && upcomingRound >= (Number(t.nextTickRound) || upcomingRound) && t.formula) {
            tickRolls[t.id] = rollDiceFormulaSimple(t.formula);
          }
        });
        CharStore.dispatch({
          type: 'combat/advanceRound',
          payload: { tickRolls },
          label: 'Next Round',
          meta: { label: 'Next Round', cloudSync: true }
        });
        const outcome = CharStore.getLastOutcome ? CharStore.getLastOutcome() : null;
        if (outcome && Array.isArray(outcome.notes)) {
          notes = outcome.notes;
        }
        nextRound = Number(outcome?.round || character?.tactical?.round || 1);
        if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
        if (typeof updateRoundDisplays === 'function') updateRoundDisplays();
        renderAll({ skipRecompute: true });
        if (typeof window !== 'undefined' && window.DnDUI && typeof window.DnDUI.notifySheetRoundChange === 'function') {
          window.DnDUI.notifySheetRoundChange('player_advance');
        }
      } else {
        if (!character.tactical) character.tactical = {};
        character.tactical.round = (character.tactical.round || 1) + 1;
        character.encounterRound = character.tactical.round;
        nextRound = character.tactical.round;
        if (typeof resetActionEconomy === 'function') resetActionEconomy();
        saveStateToStorage(false);
        renderAll();
      }
      showDiceTopToast({
        icon: '⏱️',
        title: `Round ${nextRound} Started!`,
        breakdown: notes.length > 0 ? notes.map(n => UI.escapeHtml(String(n || ''))).join(' • ') : 'All 1-round reactions refreshed.',
        total: `Round ${nextRound}`
      });
    }

    // --- ACTIVE PROFILE PREVIEW PILLS ---
    // --- SAVED COMBAT PROFILES ENGINE ---
    function renderSavedProfiles() {}

    function openSaveProfileModal() {
      if (window.CalmModals && typeof window.CalmModals.openSaveProfileModal === 'function') {
        window.CalmModals.openSaveProfileModal();
      }
    }

    function applySavedProfile(profId) {
      const prof = (character.tactical?.savedProfiles || []).find(p => p.id === profId);
      if (!prof) return;

      const profMode = prof.mode || 'melee';
      const isRanged = profMode === 'ranged';

      // If user is currently in the other mode, switch to the profile's mode first
      if (window._combatOffenseMode !== profMode) {
        switchCombatOffenseMode(profMode);
      }

      if (!isRanged) {
        CharStore.dispatch({
          type: 'combat/adjustPowerAttack',
          payload: { value: Number(prof.powerAttack) || 0 },
          label: 'Apply Saved Profile PA',
          meta: { label: 'Apply Saved Profile PA', cloudSync: false }
        });
        const paInput = document.getElementById('power-attack-val');
        if (paInput) paInput.value = Number(character.tactical?.powerAttack) || 0;

        if (!character.tactical) character.tactical = {};
        if (prof.flanking !== undefined) {
          CharStore.dispatch({
            type: 'combat/toggleTacticalMod',
            payload: { key: 'flanking', value: Boolean(prof.flanking) },
            meta: { label: 'Profile: Flanking', cloudSync: false }
          });
        }
        if (prof.charge !== undefined) {
          CharStore.dispatch({
            type: 'combat/toggleTacticalMod',
            payload: { key: 'charge', value: Boolean(prof.charge) },
            meta: { label: 'Profile: Charge', cloudSync: false }
          });
        }
        if (prof.higherGround !== undefined) {
          CharStore.dispatch({
            type: 'combat/toggleTacticalMod',
            payload: { key: 'higherGround', value: Boolean(prof.higherGround) },
            meta: { label: 'Profile: Higher Ground', cloudSync: false }
          });
        }

        (character.tacticalRiders || []).forEach(m => {
          m.active = (prof.tacticalRiders || []).includes(m.name);
        });

        if (!_isCalmCombatOwned()) {
          recalculateOffense();
          renderOffenseModifiersGrid();
        }
      } else {
        if (!character.tactical) character.tactical = {};
        const rm = prof.rangedMods || {};
        const pbsVal = Boolean(rm.pointBlankShot ?? rm.pointBlank);
        CharStore.dispatch({
          type: 'combat/toggleTacticalMod',
          payload: { key: 'pointBlankShot', value: pbsVal },
          meta: { label: 'Profile: Point Blank Shot', cloudSync: false }
        });
        CharStore.dispatch({
          type: 'combat/toggleTacticalMod',
          payload: { key: 'rapidShot', value: Boolean(rm.rapidShot) },
          meta: { label: 'Profile: Rapid Shot', cloudSync: false }
        });
        CharStore.dispatch({
          type: 'combat/toggleTacticalMod',
          payload: { key: 'manyshot', value: Boolean(rm.manyshot) },
          meta: { label: 'Profile: Manyshot', cloudSync: false }
        });
        character.tactical.pointBlank = pbsVal;
        character.tactical.preciseShot = !!rm.preciseShot;
        character.tactical.farShot = !!rm.farShot;

        (character.tacticalRiders || []).forEach(m => {
          m.active = (prof.tacticalRiders || []).includes(m.name);
        });

        if (!_isCalmCombatOwned()) {
          if (typeof renderRangedModifiersGrid === 'function') renderRangedModifiersGrid();
          recalculateOffense();
        }
      }

      if (!_isCalmCombatOwned()) {
        renderSavedProfiles();
      } else {
        if (window.Sheet && window.Sheet.bus && typeof window.Sheet.bus.emit === 'function') {
          window.Sheet.bus.emit(['combat'], { source: 'combat:applyProfile' });
        }
        if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
          window.Sheet.play.scheduleRender({ dirty: ['offense'] });
        }
      }

      showDiceTopToast({
        icon: isRanged ? '🏹' : '⚔️',
        title: 'Profile Loaded: ' + prof.name,
        breakdown: `${isRanged ? 'Ranged' : 'Melee'} attack and damage modifiers applied.`,
        total: 'Ready'
      });
    }

    function deleteSavedProfile(profId, event) {
      if (event) {
        event.stopPropagation();
        event.preventDefault();
      }
      if (!character.tactical?.savedProfiles) return;
      character.tactical.savedProfiles = character.tactical.savedProfiles.filter(p => p.id !== profId);
      saveStateToStorage(true);
      if (!_isCalmCombatOwned()) renderSavedProfiles();
      if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
        window.Sheet.play.scheduleRender({ dirty: ['offense'] });
      }
      showDiceTopToast({
        icon: '🗑️',
        title: 'Profile Deleted',
        breakdown: 'Saved attack profile removed.',
        total: 'Deleted'
      });
    }

    function buildProfileSummary(pa, fl, ch, hg, activeMods) {
      const parts = [];
      if (pa > 0) parts.push(`PA -${pa}`);
      if (fl) parts.push('Flank');
      if (ch) parts.push('Charge');
      if (hg) parts.push('Higher');
      activeMods.forEach(m => parts.push(getRiderRollBlock(m).dice || m.name));
      return parts.join(', ') || 'Base';
    }

    // --- ATTACK DECISION TOAST & STRIKE AUTO-EXPEND ---
    function dismissAttackDecisionToast() {}

    function executeFullAttackRoll(isCustom) {
      dismissAttackDecisionToast();

      if (typeof consumeActionEconomy === 'function') {
        consumeActionEconomy('full', 'Full Attack');
      }

      if (isCustom) {
        (character.tacticalRiders || []).forEach((mod, idx) => {
          const cbox = document.getElementById(`decision-mod-check-${idx}`);
          if (cbox) mod.active = cbox.checked;
        });
        saveStateToStorage(false);
      }

      // Record which strike maneuvers and single-cast spells were active before roll
      const strikeManeuversUsed = [];
      let bladeOfBloodUsed = false;

      (character.tacticalRiders || []).forEach(m => {
        if (m.active && m.source === 'Maneuver') {
          strikeManeuversUsed.push(m.name);
        }
        if (m.active && m.name === 'Blade of Blood') {
          bladeOfBloodUsed = true;
        }
      });

      // Execute 3D roll
      rollFullAttackWith3D();

      // Auto-expend strike maneuvers & Blade of Blood atomically via CharStore (undoable with Ctrl+Z)
      if (strikeManeuversUsed.length > 0 || bladeOfBloodUsed) {
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'combat/expendAttackCosts',
            payload: { strikeManeuvers: strikeManeuversUsed, bladeOfBlood: bladeOfBloodUsed },
            meta: { label: strikeManeuversUsed.length > 0 ? `Expend ${strikeManeuversUsed.join(', ')}` : 'Expend Blade of Blood' }
          });
          renderAll({ skipRecompute: true });
        }
        if (strikeManeuversUsed.length > 0) {
          showDiceTopToast({
            icon: '⚡',
            title: 'Maneuver Expended!',
            breakdown: `${strikeManeuversUsed.join(', ')} executed and expended. Can be recovered via Swift Action.`,
            total: 'Maneuver Expended'
          });
        }
      }
    }

    // --- PIN DRAWERS (5 SLOTS EXPANDABLE) & GESTURES ---
    function renderCombatPins() {}

    // --- MOBILE GESTURES: ~500ms LONG PRESS FOR DETAIL, ~1200ms DEEP PRESS FOR REORDER ---
    function attachPinMobileGestures(el, category, idx) {
      let touchTimerShort = null;
      let touchTimerLong = null;
      let startX = 0, startY = 0;
      let progressRing = null;

      el.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        const touch = e.touches[0];
        startX = touch.clientX;
        startY = touch.clientY;

        // Visual progress indicator ring
        progressRing = document.createElement('div');
        progressRing.className = 'absolute right-2 top-2 pointer-events-none w-4 h-4 rounded-full border-2 border-amber-400 border-t-transparent animate-spin';
        el.appendChild(progressRing);

        // Timer 1: 500ms for Detail Modal
        touchTimerShort = setTimeout(() => {
          if (progressRing && progressRing.parentNode) progressRing.parentNode.removeChild(progressRing);
          openPinDetailsModalById(category, idx);
        }, 500);

        // Timer 2: 1200ms for Reorder Mode
        touchTimerLong = setTimeout(() => {
          clearTimeout(touchTimerShort);
          if (progressRing && progressRing.parentNode) progressRing.parentNode.removeChild(progressRing);
          togglePinReorderMode(category);
          showDiceTopToast({
            icon: '📌',
            title: 'Reorder Mode Active',
            breakdown: 'Use the ▲ / ▼ buttons to reorder pinned items.',
            total: 'Reordering'
          });
        }, 1200);
      }, { passive: true });

      const clearAll = () => {
        if (touchTimerShort) clearTimeout(touchTimerShort);
        if (touchTimerLong) clearTimeout(touchTimerLong);
        if (progressRing && progressRing.parentNode) progressRing.parentNode.removeChild(progressRing);
      };

      el.addEventListener('touchmove', (e) => {
        const touch = e.touches[0];
        if (Math.abs(touch.clientX - startX) > 10 || Math.abs(touch.clientY - startY) > 10) {
          clearAll();
        }
      }, { passive: true });

      el.addEventListener('touchend', clearAll, { passive: true });
      el.addEventListener('touchcancel', clearAll, { passive: true });
    }

    function togglePinReorderMode(category) {
      window.combatPinReorderMode[category] = !window.combatPinReorderMode[category];
      renderCombatPins(category);
    }

    function movePinItem(category, idx, direction) {
      const pins = getPinsForDrawer(category);
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= pins.length) return;
      const temp = pins[idx];
      pins[idx] = pins[targetIdx];
      pins[targetIdx] = temp;
      if (!character.combatPins) character.combatPins = {};
      character.combatPins[category] = pins;
      saveStateToStorage(true);
      renderCombatPins(category);
    }

    function onPinCardClick(event, category, idx) {
      openPinDetailsModalById(category, idx);
    }

    function executePinAction(category, idx) {
      const pins = getPinsForDrawer(category);
      const pin = pins[idx] || character.combatPins?.[category]?.[idx];
      if (!pin) return;

      if (pin.sourceType === 'Maneuver' || pin.sourceType === 'Stance') {
        const mod = (character.tacticalRiders || []).find(m => m.name.toLowerCase() === pin.name.toLowerCase());
        if (mod) {
          mod.active = !mod.active;
          const rollBlk = getRiderRollBlock(mod);
          showDiceTopToast({
            icon: '⚡',
            title: `${pin.name} ${mod.active ? 'Added to' : 'Removed from'} Rotation`,
            breakdown: `Damage: ${rollBlk.dice || '-'} (${rollBlk.dmgType || ''})`,
            total: mod.active ? 'Active' : 'Passive'
          });
        } else {
          const formula = pin.badge || (typeof findDiceExpression === 'function' ? findDiceExpression(pin.desc) : '');
          if (formula && typeof rollSpellOrManeuverFormula === 'function') {
            rollSpellOrManeuverFormula(formula, `${pin.name} Damage`);
          } else {
            showDiceTopToast({
              icon: '⚡',
              title: `${pin.name} Readied`,
              breakdown: pin.desc || '',
              total: 'Ready'
            });
          }
        }
        saveStateToStorage(false);
        renderAll();
      } else if (pin.sourceType === 'Spell') {
        const cl = typeof getEffectiveSpellCasterLevel === 'function' ? getEffectiveSpellCasterLevel(pin) : (Number(character?.level) || 1);
        if (typeof window.handleBuffSpellCast === 'function' && window.handleBuffSpellCast(pin, cl, 'Pinned Spell Cast', '🔮')) {
          return;
        }
        const formula = pin.badge || (typeof findDiceExpression === 'function' ? findDiceExpression(pin.desc) : '');
        if (formula && typeof rollSpellOrManeuverFormula === 'function') {
          rollSpellOrManeuverFormula(formula, `${pin.name} Effect`, pin);
        } else {
          showDiceTopToast({
            icon: '🔮',
            title: `${pin.name} Readied`,
            breakdown: pin.desc || 'Spell readied.',
            total: 'Spell'
          });
        }
      } else if (pin.sourceType === 'Consumable' || pin.autoType === 'belt_item') {
        consumeCockpitItem(encodeURIComponent(pin.name));
      } else if (pin.sourceType === 'Skill') {
        rollCombatSkill(pin.name);
      } else {
        toggleCombatPinActive(category, idx);
      }
    }

    // --- TOGGLE PIN ACTIVE STATE (FOR FEATS & SPECIAL ABILITIES & BUFFS) ---
    function toggleCombatPinActive(category, idx) {
      const pins = getPinsForDrawer(category);
      const pin = pins[idx] || character.combatPins?.[category]?.[idx];
      if (!pin) return;

      pin.active = !pin.active;
      if (!character.tactical) character.tactical = {};
      if (!character.tactical.activeSpellModifiers) character.tactical.activeSpellModifiers = {};
      character.tactical.activeSpellModifiers[pin.name] = pin.active;
      character.tactical.activeSpellModifiers[`pin_${pin.name.replace(/\s+/g, '_')}`] = pin.active;
      character.tactical.activeSpellModifiers[`pin_${pin.name.toLowerCase().trim()}`] = pin.active;

      syncPinWithActiveModifiers(pin);
      saveStateToStorage(false);
      renderAll();

      showDiceTopToast({
        icon: '⚡',
        title: `${pin.name} ${pin.active ? 'Activated' : 'Deactivated'}`,
        breakdown: pin.active ? (pin.desc || 'Bonus included in combat rotation.') : 'Modifier deactivated.',
        total: pin.active ? 'Active' : 'Passive'
      });
    }

    function syncPinWithActiveModifiers(pin) {
      if (!character.tacticalRiders) character.tacticalRiders = [];
      const cleanName = String(pin.name).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim();
      const lower = cleanName.toLowerCase();

      const pinNameLower = (pin.name || '').toLowerCase();
      let mod = (character.tacticalRiders || []).find(m => m && m.name && (m.name.toLowerCase() === lower || m.name.toLowerCase() === pinNameLower));

      if (pin.active) {
        if (!mod) {
          let bAtk = 0;
          let bDmg = 0;
          let bType = 'Enhancement';
          let dice = '';

          // Enhance Arrow (+1, +2, +3, +4, +5)
          const enhanceMatch = lower.match(/enhance arrow\s*\+(\d+)/i) || (lower.includes('enhance arrow') ? [null, '1'] : null);
          if (enhanceMatch) {
            const val = parseInt(enhanceMatch[1]) || 1;
            bAtk = val;
            bDmg = val;
            bType = 'Enhancement';
          } else if (lower.includes('point blank shot')) {
            bAtk = 1;
            bDmg = 1;
            bType = 'Untyped';
          } else {
            // General parser for +N bonus in name or description
            const plusMatch = (pin.name + ' ' + (pin.desc || '')).match(/\+(\d+)\s*(attack|damage|enhancement|bonus)/i);
            if (plusMatch) {
              const val = parseInt(plusMatch[1]) || 1;
              bAtk = val;
              bDmg = val;
            }
            const diceMatch = (pin.name + ' ' + (pin.desc || '')).match(/(\d+d\d+)/i);
            if (diceMatch) {
              dice = diceMatch[1];
            }
          }

          const riderEffects = [];
          if (bAtk !== 0) {
            riderEffects.push({ type: 'stat', targets: ['attack.all'], mode: 'flat', value: bAtk, btype: bType });
          }
          if (bDmg !== 0) {
            riderEffects.push({ type: 'stat', targets: ['damage.all'], mode: 'flat', value: bDmg, btype: bType });
          }
          if (dice) {
            riderEffects.push({ type: 'roll', kind: 'Damage', dice: dice, dmgType: 'Damage' });
          }

          mod = {
            id: `rider-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
            schemaVersion: 3,
            name: cleanName,
            source: pin.sourceType || 'Feat',
            combatScope: 'both',
            riderType: 'Rider',
            active: true,
            notes: pin.desc || '',
            effects: riderEffects
          };
          character.tacticalRiders.push(mod);
        } else {
          mod.active = true;
        }
      } else {
        if (mod) {
          mod.active = false;
        }
      }
    }

    function toggleFeatPinActiveState(featName) {
      if (!character || !character.combatPins || !featName) return;
      const cleanTarget = String(featName).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim().toLowerCase();

      let foundPin = null;
      let foundCategory = null;
      ['offense_melee', 'offense_ranged', 'offense_spell', 'spell_control', 'spell_support', 'defense', 'offense'].forEach(cat => {
        const list = character.combatPins[cat] || [];
        const p = list.find(item => {
          const pName = (item.name || '').toLowerCase().trim();
          const pClean = pName.replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨\s]+(\[.*?\])?\s*/, '').trim();
          return pName === cleanTarget || pClean === cleanTarget;
        });
        if (p) {
          foundPin = p;
          foundCategory = cat;
        }
      });

      if (foundPin) {
        toggleCombatPinActive(foundCategory, character.combatPins[foundCategory].indexOf(foundPin));
      }
    }

    // --- PIN DETAILS MODAL ---
    let _currentPinModalUnpinAction = null;
    function openPinDetailsModalById() {}

    function openPinCategoryPicker() {}

    function getPinToastIconSvg(category) {
      const cat = (category || '').toLowerCase();
      if (cat === 'offense_melee') {
        return `<svg class="w-6 h-6 text-rose-400 fill-current drop-shadow-[0_0_8px_rgba(244,63,94,0.7)]" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (cat === 'offense_ranged') {
        return `<svg class="w-6 h-6 text-amber-400 fill-current drop-shadow-[0_0_8px_rgba(245,158,11,0.7)]" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (cat === 'offense_spell') {
        return `<svg class="w-6 h-6 text-purple-400 fill-current drop-shadow-[0_0_8px_rgba(168,85,247,0.7)]" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (cat === 'spell_control') {
        return `<svg class="w-6 h-6 text-amber-400 fill-current drop-shadow-[0_0_8px_rgba(245,158,11,0.7)]" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (cat === 'spell_support') {
        return `<svg class="w-6 h-6 text-emerald-400 fill-current drop-shadow-[0_0_8px_rgba(16,185,129,0.7)]" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (cat === 'defense') {
        return `<svg class="w-6 h-6 text-indigo-400 fill-current drop-shadow-[0_0_8px_rgba(99,102,241,0.7)]" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      }
      return `<svg class="w-6 h-6 text-amber-400 fill-current drop-shadow-[0_0_8px_rgba(245,158,11,0.7)]" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
    }

    function formatActionShort(action) {
      if (!action) return 'Std';
      const a = String(action).trim();
      if (/^standard/i.test(a)) return 'Std';
      if (/^swift/i.test(a)) return 'Swift';
      if (/^immediate/i.test(a)) return 'Immed';
      if (/^full/i.test(a)) return 'Full';
      if (/^move/i.test(a)) return 'Move';
      if (/^free/i.test(a)) return 'Free';
      return a.replace(/Action/i, '').trim() || a;
    }

    function getUniversalPinButtonHtml(item, options = {}) {
      if (!character) return '';
      if (!character.combatPins) character.combatPins = { offense_melee: [], offense_ranged: [], offense_spell: [], spell_control: [], spell_support: [], defense: [] };
      const itemName = item.name || '';
      const cleanName = itemName.trim().toLowerCase();

      let category = null;
      const allPins = getAllCombatPins();
      const match = allPins.find(p => (p.name || '').trim().toLowerCase() === cleanName);
      if (match) {
        category = resolvePinTarget(match);
      }

      const isPinned = category !== null;

      let colorClasses = '';
      let tooltip = '';
      let iconSvg = '';

      if (category === 'offense_melee') {
        colorClasses = 'bg-rose-950/80 text-rose-300 border-rose-500/80 shadow-[0_0_8px_rgba(244,63,94,0.45)] hover:bg-rose-900 hover:border-rose-400 ring-1 ring-rose-500/40';
        tooltip = `📌 Combat Cockpit: Pinned to MELEE Drawer (${itemName}) - Click to unpin`;
        iconSvg = `<svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (category === 'offense_ranged') {
        colorClasses = 'bg-amber-950/80 text-amber-300 border-amber-500/80 shadow-[0_0_8px_rgba(245,158,11,0.45)] hover:bg-amber-900 hover:border-amber-400 ring-1 ring-amber-500/40';
        tooltip = `📌 Combat Cockpit: Pinned to RANGED Drawer (${itemName}) - Click to unpin`;
        iconSvg = `<svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (category === 'offense_spell') {
        colorClasses = 'bg-purple-950/80 text-purple-300 border-purple-500/80 shadow-[0_0_8px_rgba(168,85,247,0.45)] hover:bg-purple-900 hover:border-purple-400 ring-1 ring-purple-500/40';
        tooltip = `📌 Combat Cockpit: Pinned to SPELL OFFENSE Drawer (${itemName}) - Click to unpin`;
        iconSvg = `<svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (category === 'spell_control') {
        colorClasses = 'bg-amber-950/80 text-amber-300 border-amber-500/80 shadow-[0_0_8px_rgba(245,158,11,0.45)] hover:bg-amber-900 hover:border-amber-400 ring-1 ring-amber-500/40';
        tooltip = `📌 Combat Cockpit: Pinned to SPELL CONTROL Drawer (${itemName}) - Click to unpin`;
        iconSvg = `<svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (category === 'spell_support') {
        colorClasses = 'bg-emerald-950/80 text-emerald-300 border-emerald-500/80 shadow-[0_0_8px_rgba(16,185,129,0.45)] hover:bg-emerald-900 hover:border-emerald-400 ring-1 ring-emerald-500/40';
        tooltip = `📌 Combat Cockpit: Pinned to SPELL SUPPORT Drawer (${itemName}) - Click to unpin`;
        iconSvg = `<svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (category === 'defense') {
        colorClasses = 'bg-indigo-950/80 text-indigo-300 border-indigo-500/80 shadow-[0_0_8px_rgba(99,102,241,0.45)] hover:bg-indigo-900 hover:border-indigo-400 ring-1 ring-indigo-500/40';
        tooltip = `📌 Combat Cockpit: Pinned to DEFENSE Drawer (${itemName}) - Click to unpin`;
        iconSvg = `<svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else if (category === 'combat_skills') {
        colorClasses = 'bg-sky-950/80 text-sky-300 border-sky-500/80 shadow-[0_0_8px_rgba(14,165,233,0.45)] hover:bg-sky-900 hover:border-sky-400 ring-1 ring-sky-500/40';
        tooltip = `📌 Combat Cockpit: Pinned to COMBAT SKILLS (${itemName}) - Click to unpin`;
        iconSvg = `<svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24"><path d="M16 3a1 1 0 0 1 .117 1.993L16 5v4.586l1.707 1.707a1 1 0 0 1 .286.602L18 12a1 1 0 0 1-.883.993L17 13h-4v7a1 1 0 0 1-1.993.117L11 20v-7H7a1 1 0 0 1-.993-.883L6 12a1 1 0 0 1 .206-.602L7.914 9.68l.086-.094V5a1 1 0 0 1-.117-1.993L8 3h8z"/></svg>`;
      } else {
        colorClasses = 'bg-slate-900/50 text-slate-500 hover:text-slate-200 border-slate-700/60 hover:border-slate-500 opacity-35 hover:opacity-100 hover:bg-slate-800';
        tooltip = `📌 Pin to Combat Cockpit (${itemName})`;
        iconSvg = `<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="17" x2="12" y2="22"></line><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"></path></svg>`;
      }

      const extraClass = options.extraClass || 'w-6 h-6';
      const attrPinName = String(itemName || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      const attrPinType = String(item.type || item.sourceType || 'Item').replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      const attrPinAction = String(item.action || 'Standard').replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      const attrPinDesc = String(item.desc || item.benefit || item.notes || '').replace(/\r?\n/g, ' ').replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      const attrPinBadge = String(item.badge || item.damageDice || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;');

      return `
        <button type="button" data-action="combat:toggle-universal-pin" data-pin-name="${attrPinName}" data-pin-type="${attrPinType}" data-pin-action="${attrPinAction}" data-pin-desc="${attrPinDesc}" data-pin-badge="${attrPinBadge}" class="${extraClass} inline-flex items-center justify-center rounded-lg border transition-all cursor-pointer shrink-0 ${colorClasses}" title="${UI.escapeAttr(tooltip)}">
          ${iconSvg}
        </button>
      `;
    }

    function toggleUniversalPin(item) {
      if (!character) return;
      if (!character.combatPins) character.combatPins = { offense_melee: [], offense_ranged: [], offense_spell: [], spell_control: [], spell_support: [], defense: [], combat_skills: [] };
      const allPins = getAllCombatPins();
      const match = allPins.find(p => (p.name || '').trim().toLowerCase() === (item.name || '').trim().toLowerCase());

      if (match) {
        removeCombatPinByName(item.name);
        saveStateToStorage(true);
        renderAll();
        showDiceTopToast({
          icon: '📌',
          title: 'Unpinned',
          breakdown: `"${item.name}" removed from cockpit.`,
          total: 'Removed'
        });
      } else if (item.type === 'Skill' || item.sourceType === 'Skill' || item.action === 'Check') {
        if (!Array.isArray(character.combatPins.combat_skills)) character.combatPins.combat_skills = [];
        character.combatPins.combat_skills.push({
          id: 'pin_' + Date.now(),
          name: item.name,
          pinTarget: 'combat_skills',
          sourceType: 'Skill',
          action: 'Check',
          badge: item.badge || '',
          desc: item.desc || `${item.name} skill check`
        });
        saveStateToStorage(true);
        renderAll();
        showDiceTopToast({
          icon: '🎯',
          title: 'Pinned to Combat Skills!',
          breakdown: `"${item.name}" added to 🎯 Combat Skills for 1-click d20 rolls.`,
          total: 'Added'
        });
      } else {
        openPinCategoryPicker(item);
      }
    }

    // ====================================================
    // [d20] DICE HUB: FREE DICE, FORMULA & ROLL HISTORY ENGINE
    // ====================================================
    window.activeDicePool = { 4: 0, 6: 0, 8: 0, 10: 0, 12: 0, 20: 0, 100: 0 };
    window.diceRollHistory = [];

    function loadDiceHistory() {
      try {
        const saved = localStorage.getItem('dnd_dice_history');
        if (saved) {
          window.diceRollHistory = JSON.parse(saved);
        }
      } catch (e) {
        window.diceRollHistory = [];
      }
    }

    // Toast Color Palette Generator Based on Dice Color
    function getDiceColorPalette() {
      let diceColor = '#851316';
      try {
        if (typeof localStorage !== 'undefined') {
          diceColor = localStorage.getItem('dnd_dice_color') || '#851316';
        }
      } catch (e) { reportError('char_combat:getDiceColorPalette', e); }

      let r = 133, g = 19, b = 22; // default Ruby Red
      if (diceColor.startsWith('#') && diceColor.length >= 7) {
        r = parseInt(diceColor.slice(1, 3), 16) || 0;
        g = parseInt(diceColor.slice(3, 5), 16) || 0;
        b = parseInt(diceColor.slice(5, 7), 16) || 0;
      }

      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      let textR, textG, textB;
      if (r < 40 && g < 40 && b < 40) {
        // Obsidian Black / Very dark: silvery light gray text
        textR = 226; textG = 232; textB = 240;
      } else if (lum > 0.65) {
        // Light color (ivory white, amber yellow, etc.): keep bright
        textR = Math.max(220, r);
        textG = Math.max(220, g);
        textB = Math.max(220, b);
      } else {
        // Dark / mid tones: lighten by 60% for vivid readability on dark backgrounds
        textR = Math.min(255, Math.round(r + (255 - r) * 0.60));
        textG = Math.min(255, Math.round(g + (255 - g) * 0.60));
        textB = Math.min(255, Math.round(b + (255 - b) * 0.60));
      }

      const accent = `rgb(${textR}, ${textG}, ${textB})`;
      const border = `rgba(${Math.max(50, r)}, ${Math.max(50, g)}, ${Math.max(50, b)}, 0.85)`;
      const glow = `0 10px 28px -5px rgba(0, 0, 0, 0.85), 0 0 24px rgba(${r}, ${g}, ${b}, 0.5)`;
      const iconBg = `linear-gradient(135deg, rgba(${r}, ${g}, ${b}, 0.35), rgba(${r}, ${g}, ${b}, 0.12))`;
      const iconBorder = `rgba(${Math.max(80, r)}, ${Math.max(80, g)}, ${Math.max(80, b)}, 0.65)`;
      const textShadow = `0 0 10px rgba(${r}, ${g}, ${b}, 0.65)`;

      return {
        hex: diceColor,
        r, g, b,
        lum,
        accent,
        border,
        glow,
        iconBg,
        iconBorder,
        textShadow
      };
    }

    /**
     * Plain-text notification (`info` | `success` | `warning` | `error`) rendered through the
     * shared top toast. The message is escaped and wraps instead of truncating.
     */
    function showToast(message, type = 'info', options = {}) {
      const kinds = {
        info: { title: 'Notice', icon: 'ℹ️' },
        success: { title: 'Done', icon: '✅' },
        warning: { title: 'Warning', icon: '⚠️' },
        error: { title: 'Error', icon: '❌' }
      };
      const kind = kinds[type] || kinds.info;
      const holder = document.createElement('div');
      holder.textContent = String(message == null ? '' : message);
      const urgent = type === 'warning' || type === 'error';
      return showDiceTopToast({
        title: options.title || kind.title,
        breakdown: holder.innerHTML,
        icon: kind.icon,
        wrap: true
      }, { stack: true, dismissMs: options.dismissMs || (urgent ? 6000 : 4000) });
    }

    function showDiceTopToast(entry, options = {}) {
      if (!entry) return null;
      if (typeof entry === 'string') {
        entry = { title: 'Notification', breakdown: entry, total: '' };
      }

      let container = document.getElementById('dice-top-toast-container');
      if (!container) {
        container = document.createElement('div');
        container.id = 'dice-top-toast-container';
        container.setAttribute('role', 'status');
        container.setAttribute('aria-live', 'polite');
        container.className = 'fixed top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 pointer-events-none transition-all duration-300 sm:max-w-md w-max';
        container.style.zIndex = '10000';
        container.style.maxWidth = '94vw';
        document.body.appendChild(container);
      } else {
        container.classList.add('gap-2');
        container.style.zIndex = '10000';
      }

      const shouldStack = options.stack === true || entry.stack === true;
      const replaceId = options.replaceId || entry.replaceId;

      let replaceTarget = replaceId ? document.getElementById(replaceId) : null;
      if (replaceTarget && replaceTarget.parentNode !== container) {
        replaceTarget = null;
      }

      if (!shouldStack && !replaceTarget) {
        const items = container.querySelectorAll('.dice-toast-item');
        items.forEach(it => {
          if (it.id === 'action-economy-overuse-toast' && (Date.now() - (it._createdAt || 0) < 2500)) return;
          if (it._dismissTimer) clearTimeout(it._dismissTimer);
          it.remove();
        });
      } else if (shouldStack) {
        const items = container.querySelectorAll('.dice-toast-item');
        if (items.length >= 4) {
          const oldest = items[0];
          if (oldest._dismissTimer) clearTimeout(oldest._dismissTimer);
          oldest.remove();
        }
      }

      const palette = getDiceColorPalette();

      const hasActions = Array.isArray(entry.actions) && entry.actions.length > 0;
      const hasVarDice = Boolean(entry.variableDice && typeof entry.variableDice.onRoll === 'function');
      const isInteractiveToast = hasActions || hasVarDice;

      const toast = document.createElement('div');
      const toastId = options.toastId || entry.toastId || (replaceId || 'dice-top-toast');
      toast.id = toastId;
      toast._createdAt = Date.now();
      toast.className = `dice-toast-item pointer-events-auto transform -translate-y-8 opacity-0 transition-all duration-150 ease-out bg-slate-900/95 rounded-2xl px-4 py-3 sm:px-5 sm:py-3.5 flex items-center gap-3 sm:gap-4 text-white sm:max-w-md w-full select-none ${isInteractiveToast ? 'cursor-default' : 'cursor-pointer'} shadow-xl`;
      toast.style.maxWidth = '94vw';
      toast.style.border = `2px solid ${palette.border}`;
      toast.style.boxShadow = palette.glow;
      if (!isInteractiveToast) {
        toast.title = 'Click to dismiss';
      }

      const isCrit = !!entry.isCrit;
      let defaultToastIcon = '\u26A1';
      if (!isCrit) {
        const str = ((entry.formula || '') + ' ' + (entry.title || '') + ' ' + (entry.breakdown || '')).toLowerCase();
        let dieType = '20';
        if (str.includes('d4')) dieType = '4';
        else if (str.includes('d6')) dieType = '6';
        else if (str.includes('d8')) dieType = '8';
        else if (str.includes('d100')) dieType = '100';
        else if (str.includes('d10')) dieType = '10';
        else if (str.includes('d12')) dieType = '12';
        else if (str.includes('d20')) dieType = '20';

        defaultToastIcon = getDiceIconSvg(dieType, 'w-6 h-6');
      }

      // Auto-detect pin category if not explicitly provided
      if (!entry.pinCategory && (entry.icon === '📌' || String(entry.icon || '').includes('M16 3a1 1 0 0 1'))) {
        const text = ((entry.title || '') + ' ' + (entry.breakdown || '')).toLowerCase();
        if (text.includes('offense')) entry.pinCategory = 'offense';
        else if (text.includes('defense')) entry.pinCategory = 'defense';
      }

      let icon = entry.icon;
      if (entry.pinCategory || entry.icon === '📌') {
        icon = getPinToastIconSvg(entry.pinCategory);
      } else if (!icon) {
        icon = defaultToastIcon;
      }

      let iconBoxStyle = `background: ${palette.iconBg}; border: 1px solid ${palette.iconBorder};`;
      let titleColor = palette.accent;
      if (entry.pinCategory === 'offense') {
        iconBoxStyle = 'background: rgba(76, 5, 25, 0.85); border: 1px solid rgba(244, 63, 94, 0.8); box-shadow: 0 0 12px rgba(244, 63, 94, 0.4);';
        titleColor = '#fb7185';
      } else if (entry.pinCategory === 'defense') {
        iconBoxStyle = 'background: rgba(30, 27, 75, 0.85); border: 1px solid rgba(99, 102, 241, 0.8); box-shadow: 0 0 12px rgba(99, 102, 241, 0.4);';
        titleColor = '#818cf8';
      }

      const title = entry.title || 'Dice Roll';
      const breakdown = entry.breakdown || entry.formula || '';
      const totalRaw = entry.total !== undefined ? String(entry.total).trim() : '';

      let formattedTotal = '';
      if (totalRaw !== '') {
        if (totalRaw.startsWith('=') || totalRaw.startsWith('+') || totalRaw.startsWith('-') || isNaN(Number(totalRaw))) {
          formattedTotal = totalRaw;
        } else {
          formattedTotal = `= ${totalRaw}`;
        }
      }

      const sitOpts = Array.isArray(entry.situationalOptions) ? entry.situationalOptions : [];
      const hasSitOpts = sitOpts.length > 0 && !isInteractiveToast;
      const escToastText = (s) => (typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function')
        ? UI.escapeHtml(String(s || ''))
        : String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const escToastAttr = (s) => (typeof UI !== 'undefined' && typeof UI.escapeAttr === 'function')
        ? UI.escapeAttr(String(s || ''))
        : escToastText(s).replace(/"/g, '&quot;');

      toast.innerHTML = `
        <div class="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0 shadow-inner" style="${iconBoxStyle}">
          ${icon}
        </div>
        <div class="flex flex-col min-w-0 flex-1 pr-1">
          <div class="text-sm font-black truncate flex items-center gap-1.5" style="color: ${titleColor};">
            <span class="truncate">${escToastText(title)}</span>
            ${isCrit ? '<span class="text-[10px] bg-red-600 text-white px-1.5 py-0.5 rounded font-black shrink-0 animate-pulse">CRITICAL!</span>' : ''}
          </div>
          <div data-toast-breakdown class="text-xs text-slate-300 font-mono ${entry.wrap ? '' : 'truncate'}"${entry.wrap ? ' style="white-space: normal; overflow-wrap: anywhere;"' : ''} title="${breakdown.replace(/"/g, '&quot;')}">
            ${breakdown}
          </div>
          ${hasSitOpts ? `<div class="calm-toast-sit-bar" data-toast-sit-bar>${sitOpts.map(opt => {
            const activeSet = new Set(Array.isArray(entry.activeSitKeys) ? entry.activeSitKeys : []);
            const isOn = activeSet.has(opt.key);
            const signTxt = (Number(opt.net) >= 0 ? '+' : '') + opt.net;
            return `<button type="button" class="calm-sit-pill${isOn ? ' active' : ''}" data-sit-key="${escToastAttr(opt.key)}" title="Toggle situational bonus into roll total">✦ ${escToastText(signTxt)} ${escToastText(opt.displayCond)}</button>`;
          }).join('')}</div>` : ''}
          ${hasVarDice ? '<div id="dice-toast-var-bar" class="flex flex-wrap items-center gap-1.5 mt-2 pt-1.5 border-t border-slate-700/80"></div>' : ''}
          ${hasActions ? '<div id="dice-toast-actions-bar" class="flex flex-wrap items-center gap-1.5 mt-2 pt-1.5 border-t border-slate-700/80"></div>' : ''}
        </div>
        ${formattedTotal ? `
        <div class="shrink-0 flex items-center pl-3 border-l border-slate-700/80">
          <div data-toast-total class="text-xl sm:text-2xl font-extrabold font-mono" style="color: ${palette.accent}; text-shadow: ${palette.textShadow};">
            ${formattedTotal}
          </div>
        </div>
        ` : ''}
      `;

      let cleanupOutsideClick = null;
      const dismissToastAnimated = (fast = false) => {
        if (toast._dismissTimer) clearTimeout(toast._dismissTimer);
        if (typeof cleanupOutsideClick === 'function') {
          cleanupOutsideClick();
          cleanupOutsideClick = null;
        }
        toast.classList.remove('translate-y-0', 'opacity-100');
        toast.classList.add('-translate-y-6', 'opacity-0');
        setTimeout(() => {
          if (toast.parentNode) toast.remove();
        }, fast ? 180 : 300);
      };

      if (hasVarDice) {
        const varBar = toast.querySelector('#dice-toast-var-bar');
        const cfg = entry.variableDice;
        if (varBar && cfg) {
          const minV = Math.max(1, Number(cfg.min) || 1);
          const maxV = Math.max(minV, Number(cfg.max) || 25);
          const dieSides = Math.max(2, Number(cfg.dieSides) || 6);
          let curVal = Math.min(maxV, Math.max(minV, Math.floor(Number(cfg.initial) || minV)));

          const btnDec = document.createElement('button');
          btnDec.type = 'button';
          btnDec.className = 'px-2 py-1 rounded text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 cursor-pointer';
          btnDec.textContent = '−';

          const numInp = document.createElement('input');
          numInp.type = 'number';
          numInp.min = String(minV);
          numInp.max = String(maxV);
          numInp.value = String(curVal);
          numInp.className = 'px-2 py-1 rounded text-xs font-bold font-mono text-center bg-slate-950 text-white border border-slate-600';
          numInp.style.width = '54px';

          const btnInc = document.createElement('button');
          btnInc.type = 'button';
          btnInc.className = 'px-2 py-1 rounded text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 cursor-pointer';
          btnInc.textContent = '+';

          const rollBtn = document.createElement('button');
          rollBtn.type = 'button';
          rollBtn.className = 'px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-800 hover:bg-emerald-700 text-white border border-emerald-500 transition shadow cursor-pointer';

          const cancelBtn = document.createElement('button');
          cancelBtn.type = 'button';
          cancelBtn.className = 'px-2 py-1 rounded-lg text-xs font-bold bg-rose-950/90 hover:bg-rose-900 text-rose-200 border border-rose-700/70 transition cursor-pointer';
          cancelBtn.textContent = '✕ Cancel';

          const totalEl = toast.querySelector('[data-toast-total]');
          const syncVarUi = (nextVal) => {
            curVal = Math.min(maxV, Math.max(minV, Math.floor(Number(nextVal) || minV)));
            numInp.value = String(curVal);
            rollBtn.textContent = `⚡ Roll ${curVal}d${dieSides}`;
            if (totalEl) totalEl.textContent = `${curVal}d${dieSides}`;
          };

          btnDec.addEventListener('click', (ev) => { ev.stopPropagation(); syncVarUi(curVal - 1); });
          btnInc.addEventListener('click', (ev) => { ev.stopPropagation(); syncVarUi(curVal + 1); });
          numInp.addEventListener('input', (ev) => { ev.stopPropagation(); syncVarUi(numInp.value); });
          numInp.addEventListener('click', (ev) => ev.stopPropagation());

          varBar.appendChild(btnDec);
          varBar.appendChild(numInp);
          varBar.appendChild(btnInc);

          const presets = Array.isArray(cfg.presets) ? cfg.presets : [];
          presets.forEach((pVal) => {
            const pBtn = document.createElement('button');
            pBtn.type = 'button';
            pBtn.className = 'px-2 py-1 rounded text-xs font-mono font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 cursor-pointer';
            pBtn.textContent = String(pVal);
            pBtn.addEventListener('click', (ev) => { ev.stopPropagation(); syncVarUi(pVal); });
            varBar.appendChild(pBtn);
          });

          rollBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            dismissToastAnimated(true);
            try { cfg.onRoll(curVal); } catch (err) { reportError('char_combat:variableDiceRoll', err); }
          });
          cancelBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            dismissToastAnimated(true);
            const cancelCb = cfg.onCancel || entry.onCancel;
            if (typeof cancelCb === 'function') {
              try { cancelCb(); } catch (err) { reportError('char_combat:variableDiceCancel', err); }
            }
          });

          varBar.appendChild(rollBtn);
          varBar.appendChild(cancelBtn);
          syncVarUi(curVal);
        }
      }

      if (hasActions) {
        const actionsBar = toast.querySelector('#dice-toast-actions-bar');
        if (actionsBar) {
          entry.actions.forEach(act => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = (act.className || 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-800 hover:bg-emerald-700 text-white border border-emerald-500 transition shadow cursor-pointer') + ' touch-manipulation active:scale-95';
            btn.innerHTML = act.label || 'Apply';
            btn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              dismissToastAnimated(true);
              const fn = act && act['onClick'];
              if (typeof fn === 'function') {
                try {
                  fn();
                } catch (err) {
                  console.error('Error executing toast action:', err);
                }
              }
            });
            actionsBar.appendChild(btn);
          });
        }
      }

      // Click to dismiss immediately (only for informational toasts without interactive controls)
      if (!isInteractiveToast) {
        toast.addEventListener('click', () => {
          dismissToastAnimated(false);
        });
      }

      if (replaceTarget) {
        if (replaceTarget._dismissTimer) clearTimeout(replaceTarget._dismissTimer);
        container.replaceChild(toast, replaceTarget);
      } else {
        container.appendChild(toast);
      }

      // Trigger slide down (single rAF after forced reflow for instant visual feedback)
      void toast.offsetHeight;
      requestAnimationFrame(() => {
        toast.classList.remove('-translate-y-8', 'opacity-0');
        toast.classList.add('translate-y-0', 'opacity-100');
      });

      const scheduleAutoDismiss = (customMs) => {
        if (options.autoDismiss === false) return;
        if (toast._dismissTimer) clearTimeout(toast._dismissTimer);
        const dismissMs = customMs || options.dismissMs || (isInteractiveToast ? 30000 : (hasSitOpts ? 8000 : 3500));
        toast._dismissTimer = setTimeout(() => {
          if (isInteractiveToast && typeof entry.onCancel === 'function') {
            try { entry.onCancel(); } catch (err) { reportError('char_combat:showDiceTopToast', err); }
          }
          dismissToastAnimated(false);
        }, dismissMs);
      };

      if (hasSitOpts) {
        toast.dataset.historyId = String(entry.id || '');
        toast.dataset.sheetResultId = String(entry.sheetResultId || '');
        const sitBar = toast.querySelector('[data-toast-sit-bar]');
        if (sitBar) {
          sitBar.addEventListener('click', (ev) => {
            const pill = ev.target && ev.target.closest ? ev.target.closest('.calm-sit-pill[data-sit-key]') : null;
            if (!pill) return;
            ev.stopPropagation();
            const key = pill.getAttribute('data-sit-key');
            if (!key) return;
            if (typeof toggleResultSituationalCondition === 'function') {
              toggleResultSituationalCondition(key, entry.sheetResultId, entry.id);
            }
            scheduleAutoDismiss(7000);
          });
        }
      }

      // Auto dismiss (30s for interactive decision toasts, 8s when conditional pills present, 3.5s standard)
      scheduleAutoDismiss();

      // Dismiss and treat as unspent when clicking outside interactive decision toasts
      if (isInteractiveToast) {
        const onOutsideClick = (e) => {
          if (!toast.parentNode) {
            document.removeEventListener('click', onOutsideClick);
            return;
          }
          if (e.target && e.target.closest && e.target.closest('#' + toast.id)) return;
          document.removeEventListener('click', onOutsideClick);
          cleanupOutsideClick = null;
          if (toast._dismissTimer) clearTimeout(toast._dismissTimer);
          if (typeof entry.onCancel === 'function') {
            try { entry.onCancel(); } catch (err) { reportError('char_combat:onOutsideClick', err); }
          }
          toast.classList.remove('translate-y-0', 'opacity-100');
          toast.classList.add('-translate-y-6', 'opacity-0');
          setTimeout(() => {
            if (toast.parentNode) toast.remove();
          }, 300);
        };
        cleanupOutsideClick = () => {
          document.removeEventListener('click', onOutsideClick);
        };
        setTimeout(() => {
          document.addEventListener('click', onOutsideClick);
        }, 80);
      }

      return toast;
    }
    window.showDiceTopToast = showDiceTopToast;

    function addDiceHistoryEntry(entry) {
      if (!Array.isArray(window.diceRollHistory)) {
        loadDiceHistory();
      }
      let detectedHistoryIcon = '⚡';
      if (!entry.isCrit) {
        const str = ((entry.formula || '') + ' ' + (entry.title || '') + ' ' + (entry.breakdown || '')).toLowerCase();
        let dieType = '20';
        if (str.includes('d4')) dieType = '4';
        else if (str.includes('d6')) dieType = '6';
        else if (str.includes('d8')) dieType = '8';
        else if (str.includes('d100')) dieType = '100';
        else if (str.includes('d10')) dieType = '10';
        else if (str.includes('d12')) dieType = '12';
        else if (str.includes('d20')) dieType = '20';

        let colorCls = 'text-amber-400';
        if (dieType === '4') colorCls = 'text-emerald-400';
        else if (dieType === '6') colorCls = 'text-sky-400';
        else if (dieType === '8') colorCls = 'text-indigo-400';
        else if (dieType === '10') colorCls = 'text-purple-400';
        else if (dieType === '12') colorCls = 'text-rose-400';
        else if (dieType === '100') colorCls = 'text-teal-400';
        detectedHistoryIcon = getDiceIconSvg(dieType, `w-4 h-4 ${colorCls}`);
      }

      const record = {
        id: 'roll_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
        timestamp: entry.timestamp || new Date().toLocaleTimeString('tr-TR'),
        title: entry.title || 'Dice Roll',
        formula: entry.formula || '',
        breakdown: entry.breakdown || '',
        baseBreakdown: entry.baseBreakdown || entry.breakdown || '',
        total: entry.total !== undefined ? entry.total : 0,
        baseTotal: entry.baseTotal !== undefined ? entry.baseTotal : entry.total,
        situationalOptions: Array.isArray(entry.situationalOptions) ? entry.situationalOptions : [],
        activeSitKeys: Array.isArray(entry.activeSitKeys) ? entry.activeSitKeys.slice() : [],
        sheetResultId: entry.sheetResultId || null,
        isCrit: !!entry.isCrit,
        critDamage: entry.critDamage || null,
        critInfo: entry.critInfo || '',
        icon: entry.icon || detectedHistoryIcon
      };
      window.diceRollHistory.unshift(record);
      if (window.diceRollHistory.length > 100) {
        window.diceRollHistory = window.diceRollHistory.slice(0, 100);
      }
      _scheduleDiceHistoryPersist();

      updateLastResultCard(record);
      _prependDiceHistoryRow(record);
      showDiceTopToast(record);
      return record;
    }

    let _diceHistorySaveTimer = null;
    let _diceHistoryFlushBound = false;
    function _flushDiceHistoryPersist() {
      if (_diceHistorySaveTimer) {
        clearTimeout(_diceHistorySaveTimer);
        _diceHistorySaveTimer = null;
      } else {
        return;
      }
      try {
        localStorage.setItem('dnd_dice_history', JSON.stringify(window.diceRollHistory || []));
      } catch (e) { reportError('char_combat:addDiceHistoryEntry', e); }
    }
    function _scheduleDiceHistoryPersist() {
      if (_diceHistorySaveTimer) clearTimeout(_diceHistorySaveTimer);
      _diceHistorySaveTimer = setTimeout(_flushDiceHistoryPersist, 300);
    }
    if (typeof window !== 'undefined' && !_diceHistoryFlushBound) {
      _diceHistoryFlushBound = true;
      window.addEventListener('beforeunload', _flushDiceHistoryPersist);
      window.addEventListener('pagehide', _flushDiceHistoryPersist);
    }

    async function clearDiceHistory() {
      if (!(await DnDUI.confirm('Are you sure you want to clear the entire roll history?', { tone: 'danger' }))) return;
      window.diceRollHistory = [];
      try {
        localStorage.removeItem('dnd_dice_history');
      } catch (e) { reportError('char_combat:clearDiceHistory', e); }
      renderDiceHistory();
    }

    function updateLastResultCard(record) {
      const labelEl = document.getElementById('dice-last-label');
      const breakdownEl = document.getElementById('dice-last-breakdown');
      const totalEl = document.getElementById('dice-last-total');
      const critBadge = document.getElementById('dice-last-crit-badge');
      const iconEl = document.getElementById('dice-last-icon');

      if (labelEl) labelEl.textContent = `${record.title} [${record.timestamp}]`;
      if (breakdownEl) breakdownEl.textContent = `${record.formula ? record.formula + ': ' : ''}${record.breakdown} ${record.critInfo || ''}`;
      if (totalEl) totalEl.textContent = record.total;

      if (iconEl) {
        const str = ((record.formula || '') + ' ' + (record.title || '') + ' ' + (record.breakdown || '')).toLowerCase();
        let dieType = '20';
        if (str.includes('d4')) dieType = '4';
        else if (str.includes('d6')) dieType = '6';
        else if (str.includes('d8')) dieType = '8';
        else if (str.includes('d100')) dieType = '100';
        else if (str.includes('d10')) dieType = '10';
        else if (str.includes('d12')) dieType = '12';
        else if (str.includes('d20')) dieType = '20';

        if (dieType === '100') {
          iconEl.style.color = '';
          iconEl.innerHTML = getDiceIconSvg('100', 'w-7 h-7 inline-block text-teal-300');
        } else if (dieType === '20') {
          iconEl.style.color = '';
          iconEl.innerHTML = getDiceIconSvg(20, 'w-7 h-7 inline-block text-amber-300');
        } else {
          let colorCls = 'text-amber-300';
          if (dieType === '4') colorCls = 'text-emerald-300';
          else if (dieType === '6') colorCls = 'text-sky-300';
          else if (dieType === '8') colorCls = 'text-indigo-300';
          else if (dieType === '10') colorCls = 'text-purple-300';
          else if (dieType === '12') colorCls = 'text-rose-300';
          iconEl.style.color = '';
          iconEl.innerHTML = getDiceIconSvg(dieType, `w-7 h-7 inline-block ${colorCls}`);
        }
      }

      if (critBadge) {
        if (record.isCrit) {
          critBadge.classList.remove('hidden');
          critBadge.textContent = record.critDamage ? `⚡ CRITICAL! (${record.critDamage} Damage)` : '⚡ CRITICAL THREAT!';
        } else {
          critBadge.classList.add('hidden');
        }
      }
    }

    function _buildDiceHistoryRowHtml(item) {
      const critClass = item.isCrit ? 'border-rose-500/70 bg-rose-950/20' : 'border-slate-800 bg-slate-900/60 hover:bg-slate-900';
      const critBadge = item.isCrit
        ? `<span class="badge bg-rose-600 text-white font-black text-[10px] animate-pulse">⚡ CRITICAL ${item.critDamage ? '(' + item.critDamage + ' Dmg)' : ''}</span>`
        : '';

      return `
        <div data-dice-history-row="1" class="p-2.5 sm:p-3 rounded-xl border ${critClass} flex flex-wrap items-center justify-between gap-2.5 transition">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-xs font-bold text-white">${UI.escapeHtml(item.title)}</span>
              <span class="text-[10px] text-slate-400 font-mono">${item.timestamp}</span>
              ${critBadge}
            </div>
            <div class="text-[11px] text-slate-300 font-mono mt-0.5 break-words">
              ${item.formula ? `<span class="text-amber-400 font-bold">${UI.escapeHtml(item.formula)}</span> ➔ ` : ''}${item.breakdown}
            </div>
          </div>
          <div class="flex items-center gap-2.5 shrink-0">
            <div class="text-right">
              <div class="text-lg md:text-xl font-black ${item.isCrit ? 'text-rose-400' : 'text-amber-400'} font-mono leading-none">
                ${item.total}
              </div>
            </div>
            ${item.formula ? `
              <button type="button" data-action="combat:reroll-formula" data-formula="${escapeFormulaHtml(item.formula)}"
                      title="Reroll this formula"
                      class="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 hover:border-slate-500 text-xs transition active:scale-95 cursor-pointer">
                🔄
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }

    function _prependDiceHistoryRow(record) {
      const listEl = document.getElementById('dice-history-list');
      const countEl = document.getElementById('dice-history-count');
      if (!listEl) return;
      const list = window.diceRollHistory || [];
      if (countEl) countEl.textContent = `${list.length} Rolls`;
      if (!listEl.querySelector('[data-dice-history-row="1"]')) {
        renderDiceHistory();
        return;
      }
      listEl.insertAdjacentHTML('afterbegin', _buildDiceHistoryRowHtml(record));
      while (listEl.children.length > 100) {
        listEl.lastElementChild.remove();
      }
    }

    function renderDiceHistory() {
      const listEl = document.getElementById('dice-history-list');
      const countEl = document.getElementById('dice-history-count');
      if (!listEl) return;

      if (!Array.isArray(window.diceRollHistory) || window.diceRollHistory.length === 0) {
        loadDiceHistory();
      }

      const list = window.diceRollHistory || [];
      if (countEl) countEl.textContent = `${list.length} Rolls`;

      if (list.length === 0) {
        listEl.innerHTML = `
          <div class="text-center py-8 text-slate-500 text-xs font-medium">
            No dice rolls recorded yet. Use the roller above to roll custom dice.
          </div>
        `;
        return;
      }

      listEl.innerHTML = list.map(_buildDiceHistoryRowHtml).join('');
    }

    let _sheetDicePoolSyncedValue = '';

    function _clearSheetDicePoolCountsOnly() {
      if (!window.activeDicePool || typeof window.activeDicePool !== 'object') {
        window.activeDicePool = { 4: 0, 6: 0, 8: 0, 10: 0, 12: 0, 20: 0, 100: 0 };
      } else {
        [4, 6, 8, 10, 12, 20, 100].forEach(s => { window.activeDicePool[s] = 0; });
      }
      [4, 6, 8, 10, 12, 20, 100].forEach(s => {
        const countBadge = document.getElementById('die-count-' + s);
        if (countBadge) countBadge.textContent = '';
      });
      const modEl = document.getElementById('dice-pool-mod');
      if (modEl) modEl.value = 0;
      const summaryEl = document.getElementById('dice-pool-summary');
      if (summaryEl) summaryEl.textContent = 'No dice selected';
      _sheetDicePoolSyncedValue = '';
    }

    function syncSheetDieTileRollableCursor() {
      const isInstant = Boolean(document.getElementById('dice-instant-mode')?.checked);
      document.querySelectorAll('#tab-dice .calm-die-tile').forEach(btn => {
        btn.classList.toggle('calm-rollable', isInstant);
      });
    }

    function setSheetFormulaDrawerOpen(isOpen, persist = true) {
      const body = document.getElementById('calm-formula-drawer-body');
      const toggle = document.getElementById('calm-formula-drawer-toggle');
      const icon = document.getElementById('calm-formula-drawer-icon');
      if (!body) return;
      body.classList.toggle('hidden', !isOpen);
      if (toggle) toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      if (icon) icon.style.transform = isOpen ? 'rotate(180deg)' : 'rotate(0deg)';
      if (persist) {
        try { localStorage.setItem('sheet_dice_formula_open', isOpen ? '1' : '0'); } catch (_) {}
      }
    }

    function adjustDicePoolMod(delta, event) {
      const modEl = document.getElementById('dice-pool-mod');
      if (!modEl) return;
      const step = (event && event.shiftKey) ? 5 : 1;
      const current = parseInt(modEl.value, 10) || 0;
      modEl.value = current + (delta * step);
      updateDicePoolDisplay();
    }

    function handleDieClick(sides) {
      const instant = document.getElementById('dice-instant-mode')?.checked;
      if (instant) {
        rollSingleDie(sides);
        return;
      }
      window.activeDicePool[sides] = (window.activeDicePool[sides] || 0) + 1;
      updateDicePoolDisplay();
    }

    function updateDicePoolDisplay() {
      const summaryEl = document.getElementById('dice-pool-summary');
      const inputEl = document.getElementById('dice-custom-formula-input');
      const mod = parseInt(document.getElementById('dice-pool-mod')?.value, 10) || 0;

      const activeParts = [];
      [4, 6, 8, 10, 12, 20, 100].forEach(s => {
        const count = window.activeDicePool[s] || 0;
        const countBadge = document.getElementById('die-count-' + s);
        if (countBadge) {
          countBadge.textContent = count > 0 ? `×${count}` : '';
        }
        if (count > 0) {
          activeParts.push(`${count}d${s}`);
        }
      });

      const formula = activeParts.length > 0
        ? activeParts.join(' + ') + (mod !== 0 ? ` ${mod >= 0 ? '+' : '-'} ${Math.abs(mod)}` : '')
        : '';

      if (summaryEl) {
        summaryEl.textContent = formula || 'No dice selected';
      }
      if (inputEl) {
        if (activeParts.length > 0) {
          inputEl.value = formula;
          _sheetDicePoolSyncedValue = formula;
        } else if (inputEl.value.trim() === _sheetDicePoolSyncedValue) {
          inputEl.value = '';
          _sheetDicePoolSyncedValue = '';
        }
      }
    }

    function resetDicePool() {
      _clearSheetDicePoolCountsOnly();
      const customInp = document.getElementById('dice-custom-formula-input');
      if (customInp) customInp.value = '';
      updateDicePoolDisplay();
    }

    // ====================================================
    // 🎨 DICE COLOR & BUTTON COORDINATION SYSTEM
    // ====================================================
    function closeDiceMaterialMenu() {
      const menu = document.getElementById('calm-dice-material-menu');
      const btn = document.getElementById('calm-dice-material-btn');
      if (menu) menu.setAttribute('hidden', '');
      if (btn) btn.setAttribute('aria-expanded', 'false');
    }

    let _diceMenuDismissBound = false;
    function bindDiceMaterialDismiss() {
      if (_diceMenuDismissBound || typeof document === 'undefined') return;
      _diceMenuDismissBound = true;
      document.addEventListener('click', (ev) => {
        const menu = document.getElementById('calm-dice-material-menu');
        if (!menu || menu.hasAttribute('hidden')) return;
        if (ev && ev.target && ev.target.closest && ev.target.closest('.calm-dice-mat-wrap')) return;
        closeDiceMaterialMenu();
      });
      document.addEventListener('keydown', (ev) => {
        if (ev && ev.key === 'Escape') {
          closeDiceMaterialMenu();
          if (_diceHexPanelOpen) {
            _diceHexPanelOpen = false;
            syncDiceCustomPopoverUI();
          }
        }
      });
    }

    function toggleDiceColorPopover(event) {
      if (event) event.stopPropagation();
      const popover = document.getElementById('dice-color-popover');
      if (popover) {
        const isHiddenNow = popover.classList.toggle('hidden');
        if (isHiddenNow) {
          closeDiceMaterialMenu();
          _diceHexPanelOpen = false;
        } else {
          bindDiceMaterialDismiss();
          syncDiceCustomPopoverUI();
          requestAnimationFrame(() => {
            if (popover && typeof popover.scrollIntoView === 'function') {
              popover.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
          });
        }
      }
    }

    function selectDiceColor(color, colorName) {
      if (!color) return;
      color = color.trim();
      if (!color.startsWith('#')) color = '#' + color;

      try {
        localStorage.setItem('dnd_dice_color', color);
      } catch (e) { reportError('char_combat:selectDiceColor', e); }

      if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.style.setProperty('--calm-dice-color', color);
      }

      if (window.Dice3D && typeof window.Dice3D.setDiceColor === 'function') {
        window.Dice3D.setDiceColor(color);
      }

      updateDiceColorUI(color);

      const popover = document.getElementById('dice-color-popover');
      if (popover) {
        popover.classList.add('hidden');
      }

      showDiceTopToast({
        icon: '🎨',
        title: 'Dice Theme Updated',
        breakdown: colorName ? `${colorName} (${color})` : `Selected Color: ${color}`,
        total: 'Synced'
      });
    }

    function updateDiceColorUI(hexColor) {
      if (!hexColor) return;
      hexColor = String(hexColor).trim();
      if (!hexColor.startsWith('#')) hexColor = '#' + hexColor;
      const fullHex = /^#[0-9a-f]{3}$/i.test(hexColor)
        ? `#${hexColor[1]}${hexColor[1]}${hexColor[2]}${hexColor[2]}${hexColor[3]}${hexColor[3]}`
        : hexColor;

      let r = 133, g = 19, b = 22; // Default Ruby Resin #851316
      if (fullHex.length >= 7) {
        r = parseInt(fullHex.slice(1, 3), 16) || 0;
        g = parseInt(fullHex.slice(3, 5), 16) || 0;
        b = parseInt(fullHex.slice(5, 7), 16) || 0;
      }
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const isLight = lum > 0.62;

      if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.style.setProperty('--calm-dice-color', fullHex);
        document.documentElement.style.setProperty('--calm-dice-ink', isLight ? '#0f172a' : '#ffffff');
      }

      // 1. Dice color preview dot
      const dot = document.getElementById('dice-color-preview-dot');
      if (dot) dot.style.backgroundColor = fullHex;

      // 2. Custom color picker input
      const customInput = document.getElementById('dice-custom-color-input');
      if (customInput) customInput.value = fullHex;

      // 3. Coordinate Roll Dice button with dice color
      const rollBtn = document.getElementById('dice-roll-pool-btn');
      if (rollBtn) {
        const cfg = (window.Dice3D && typeof window.Dice3D.getConfig === 'function')
          ? window.Dice3D.getConfig()
          : null;

        const lighter = `rgb(${Math.min(255, Math.round(r * 1.35 + 25))}, ${Math.min(255, Math.round(g * 1.35 + 25))}, ${Math.min(255, Math.round(b * 1.35 + 25))})`;
        const darker = `rgb(${Math.max(0, Math.round(r * 0.7 - 20))}, ${Math.max(0, Math.round(g * 0.7 - 20))}, ${Math.max(0, Math.round(b * 0.7 - 20))})`;

        rollBtn.style.background = `linear-gradient(135deg, ${lighter}, ${fullHex} 50%, ${darker})`;
        rollBtn.style.borderColor = (cfg && cfg.edgeColor) ? cfg.edgeColor : lighter;
        rollBtn.style.boxShadow = `0 4px 18px rgba(${r}, ${g}, ${b}, 0.45)`;

        if (isLight) {
          rollBtn.style.color = '#0f172a';
          rollBtn.style.textShadow = 'none';
        } else {
          rollBtn.style.color = '#ffffff';
          rollBtn.style.textShadow = '0 1px 2px rgba(0,0,0,0.6)';
        }
      }

      // Keep d20 die icon and button fixed yellow/amber like other d20 icons
      const d20Btn = document.getElementById('die-btn-20');
      const d20Icon = document.getElementById('die-icon-20');
      const d20Label = document.getElementById('die-label-20');
      const d20Count = document.getElementById('die-count-20');
      if (d20Btn) { d20Btn.style.borderColor = ''; d20Btn.style.boxShadow = ''; }
      if (d20Icon) { d20Icon.style.color = ''; d20Icon.style.filter = ''; }
      if (d20Label) { d20Label.style.color = ''; }
      if (d20Count) { d20Count.style.color = ''; }
    }

    let _activeDiceColorRole = 'body';
    let _diceHexPanelOpen = false;
    let _diceHexTab = 'standard';
    const DICE_MATERIAL_SHORT_LABELS = {
      metal: 'Forged Metal · Ultra Heavy',
      obsidian: 'Polished Obsidian · Heavy',
      crystal: 'Arcane Crystal · Medium-Heavy',
      bone: 'Ancient Ivory Bone · Medium',
      resin: 'Liquid Resin · Light',
      wood: 'Carved Hardwood · Ultra Light'
    };

    function _diceHslToHex(h, s, l) {
      const sn = s / 100;
      const ln = l / 100;
      const a = sn * Math.min(ln, 1 - ln);
      const f = (n) => {
        const k = (n + h / 30) % 12;
        const c = ln - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
        return Math.round(255 * c).toString(16).padStart(2, '0');
      };
      return `#${f(0)}${f(8)}${f(4)}`;
    }

    function _diceHexPts(cx, cy, r) {
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 180) * (60 * i - 30);
        pts.push(`${(cx + r * Math.cos(ang)).toFixed(2)},${(cy + r * Math.sin(ang)).toFixed(2)}`);
      }
      return pts.join(' ');
    }

    function _renderDiceHexHoneycomb(activeColor) {
      const host = document.getElementById('calm-dice-hex-standard');
      if (!host) return;
      const s = 8.4;
      const dx = Math.sqrt(3) * s;
      const dy = 1.5 * s;
      const cx0 = 112;
      const cy0 = 98;
      const maxR = 6;
      const cells = [];

      for (let r = -maxR; r <= maxR; r++) {
        const q1 = Math.max(-maxR, -r - maxR);
        const q2 = Math.min(maxR, -r + maxR);
        for (let q = q1; q <= q2; q++) {
          const dist = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
          const x = cx0 + dx * (q + r / 2);
          const y = cy0 + dy * r;
          let hex = '#ffffff';
          if (dist > 0) {
            const px = x - cx0;
            const py = y - cy0;
            const hue = ((Math.atan2(py, px) * 180) / Math.PI + 300) % 360;
            const lightMap = [100, 88, 78, 67, 55, 42, 29];
            const satMap = [0, 90, 93, 95, 96, 92, 86];
            hex = _diceHslToHex(hue, satMap[dist] || 90, lightMap[dist] || 50);
          }
          cells.push({ x, y, r: s * 0.98, hex });
        }
      }

      // Bottom White, 13-step Grayscale Honeycomb, and Black Hex (matching Office Standard palette)
      cells.push({ x: 30, y: 218, r: 15.5, hex: '#ffffff' });
      const topGrays = ['#ededed', '#d4d4d4', '#bababa', '#9e9e9e', '#828282', '#666666'];
      const botGrays = ['#e0e0e0', '#c7c7c7', '#adadad', '#919191', '#757575', '#525252', '#262626'];
      const gStart = 66;
      const gStep = dx * 0.98;
      topGrays.forEach((hex, idx) => {
        cells.push({ x: gStart + gStep * (idx + 0.5), y: 211, r: s * 0.96, hex });
      });
      botGrays.forEach((hex, idx) => {
        cells.push({ x: gStart + gStep * idx, y: 211 + dy * 0.96, r: s * 0.96, hex });
      });
      cells.push({ x: 194, y: 218, r: 15.5, hex: '#000000' });

      const actNorm = String(activeColor || '').toLowerCase().trim();
      let selectedCell = null;
      const polyHtml = cells.map(c => {
        const pts = _diceHexPts(c.x, c.y, c.r);
        if (!selectedCell && c.hex.toLowerCase() === actNorm) selectedCell = c;
        return `<polygon class="calm-hex-cell" points="${pts}" fill="${c.hex}" data-action="combat:pick-dice-palette-color" data-color="${c.hex}" data-color-name="${c.hex.toUpperCase()}"><title>${c.hex.toUpperCase()}</title></polygon>`;
      }).join('');
      const selOverlay = selectedCell
        ? `<polygon class="calm-hex-ring" points="${_diceHexPts(selectedCell.x, selectedCell.y, selectedCell.r)}" /><polygon class="calm-hex-ring-inner" points="${_diceHexPts(selectedCell.x, selectedCell.y, Math.max(2, selectedCell.r - 1.2))}" />`
        : '';
      host.innerHTML = `<svg class="calm-hex-svg" viewBox="0 0 224 242" role="img" aria-label="Hexagonal color palette">${polyHtml}${selOverlay}</svg>`;
    }

    function _applyRoleColorValue(color) {
      const clean = String(color || '').trim();
      if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(clean)) return false;
      const role = _activeDiceColorRole || 'body';
      if (role === 'body') {
        try { if (typeof localStorage !== 'undefined') localStorage.setItem('dnd_dice_color', clean); } catch (err) {
          if (typeof reportError === 'function') reportError('char_combat:pickDicePaletteColor', err);
        }
        document.documentElement.style.setProperty('--calm-dice-color', clean);
        if (window.Dice3D && typeof window.Dice3D.setDiceColor === 'function') window.Dice3D.setDiceColor(clean);
        updateDiceColorUI(clean);
      } else if (role === 'edge' && window.Dice3D && typeof window.Dice3D.setEdgeColor === 'function') {
        window.Dice3D.setEdgeColor(clean);
        const cfg = typeof window.Dice3D.getConfig === 'function' ? window.Dice3D.getConfig() : null;
        updateDiceColorUI((cfg && cfg.bodyColor) || '#851316');
      } else if (role === 'text' && window.Dice3D && typeof window.Dice3D.setTextColor === 'function') {
        window.Dice3D.setTextColor(clean);
        const cfg = typeof window.Dice3D.getConfig === 'function' ? window.Dice3D.getConfig() : null;
        updateDiceColorUI((cfg && cfg.bodyColor) || '#851316');
      } else if (role === 'swirl' && window.Dice3D && typeof window.Dice3D.setSwirlColor === 'function') {
        window.Dice3D.setSwirlColor(clean);
      }
      syncDiceCustomPopoverUI();
      return true;
    }

    function syncDiceCustomPopoverUI() {
      const cfg = (window.Dice3D && typeof window.Dice3D.getConfig === 'function')
        ? window.Dice3D.getConfig()
        : { material: 'obsidian', bodyColor: '#851316', swirlColor: '#072a36', edgeColor: '#f5a623', textColor: '#f5a623' };

      const matKey = cfg.material || 'obsidian';
      const matSel = document.getElementById('dice-material-select');
      if (matSel) matSel.value = matKey;
      const matLbl = document.getElementById('calm-dice-material-label');
      if (matLbl) matLbl.textContent = DICE_MATERIAL_SHORT_LABELS[matKey] || matKey;
      document.querySelectorAll('#calm-dice-material-menu .calm-dice-mat-opt').forEach(btn => {
        btn.classList.toggle('is-active', btn.getAttribute('data-material') === matKey);
      });

      const bodyIn = document.getElementById('dice-custom-color-input');
      if (bodyIn && cfg.bodyColor) bodyIn.value = cfg.bodyColor;
      const edgeIn = document.getElementById('dice-edge-color-input');
      if (edgeIn && cfg.edgeColor) edgeIn.value = cfg.edgeColor;
      const textIn = document.getElementById('dice-text-color-input');
      if (textIn && cfg.textColor) textIn.value = cfg.textColor;
      const swirlIn = document.getElementById('dice-swirl-color-input');
      if (swirlIn && cfg.swirlColor) swirlIn.value = cfg.swirlColor;

      const dotMap = { body: cfg.bodyColor, edge: cfg.edgeColor, text: cfg.textColor, swirl: cfg.swirlColor };
      Object.entries(dotMap).forEach(([role, col]) => {
        const dot = document.getElementById(`dice-role-dot-${role}`);
        if (dot && col) dot.style.backgroundColor = col;
      });
      if (_activeDiceColorRole === 'swirl' && matKey !== 'resin') _activeDiceColorRole = 'body';
      document.querySelectorAll('#dice-color-popover .calm-dice-role-btn').forEach(btn => {
        const isAct = btn.getAttribute('data-role') === _activeDiceColorRole;
        btn.classList.toggle('is-active', isAct);
        btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
      });
      const swirlWrap = document.getElementById('dice-swirl-color-wrap');
      if (swirlWrap) {
        swirlWrap.classList.toggle('hidden', matKey !== 'resin');
      }

      const activeCol = String(dotMap[_activeDiceColorRole] || '#851316');
      const hexPanel = document.getElementById('calm-dice-hex-panel');
      if (hexPanel) {
        if (_diceHexPanelOpen) hexPanel.removeAttribute('hidden');
        else hexPanel.setAttribute('hidden', '');
      }
      document.querySelectorAll('#calm-dice-hex-panel .calm-dice-hex-tab').forEach(tBtn => {
        const isAct = tBtn.getAttribute('data-tab') === _diceHexTab;
        tBtn.classList.toggle('is-active', isAct);
        tBtn.setAttribute('aria-selected', isAct ? 'true' : 'false');
      });
      const stdPane = document.getElementById('calm-dice-hex-standard');
      const cusPane = document.getElementById('calm-dice-hex-custom');
      if (stdPane) {
        if (_diceHexTab === 'standard') stdPane.removeAttribute('hidden');
        else stdPane.setAttribute('hidden', '');
      }
      if (cusPane) {
        if (_diceHexTab === 'custom') cusPane.removeAttribute('hidden');
        else cusPane.setAttribute('hidden', '');
      }
      if (_diceHexPanelOpen && _diceHexTab === 'standard') {
        _renderDiceHexHoneycomb(activeCol);
      }
      const natCol = document.getElementById('calm-dice-native-color');
      const hexTxt = document.getElementById('calm-dice-hex-input');
      const custPrev = document.getElementById('calm-dice-custom-preview');
      if (natCol && /^#[0-9a-f]{6}$/i.test(activeCol)) natCol.value = activeCol;
      if (hexTxt) hexTxt.value = activeCol.toUpperCase();
      if (custPrev) custPrev.style.backgroundColor = activeCol;
    }

    function selectDiceMaterial(materialId) {
      if (!materialId || !window.Dice3D || typeof window.Dice3D.setMaterial !== 'function') return;
      window.Dice3D.setMaterial(materialId);
      const matDef = window.DICE_V2_MATERIALS && window.DICE_V2_MATERIALS[materialId];
      if (matDef) {
        if (typeof window.Dice3D.setBodyColor === 'function') window.Dice3D.setBodyColor(matDef.defaultBody);
        else {
          try { if (typeof localStorage !== 'undefined') localStorage.setItem('dnd_dice_color', matDef.defaultBody); } catch (e) { reportError('char_combat:selectDiceMaterial', e); }
        }
        if (matDef.defaultSwirl && typeof window.Dice3D.setSwirlColor === 'function') window.Dice3D.setSwirlColor(matDef.defaultSwirl);
        if (typeof window.Dice3D.setEdgeColor === 'function') window.Dice3D.setEdgeColor(matDef.defaultEdge);
        if (typeof window.Dice3D.setTextColor === 'function') window.Dice3D.setTextColor(matDef.defaultText || matDef.defaultEdge);
        updateDiceColorUI(matDef.defaultBody);
      }
      syncDiceCustomPopoverUI();
      showDiceTopToast({
        icon: '✨',
        title: 'Dice Material Updated',
        breakdown: matDef ? `${matDef.name} (${matDef.massLabel})` : materialId,
        total: 'Synced'
      });
    }

    function initDiceColor() {
      let savedColor = '#851316';
      try {
        if (typeof localStorage !== 'undefined') {
          savedColor = localStorage.getItem('dnd_dice_color') || (window.Dice3D && typeof window.Dice3D.getDiceColor === 'function' ? window.Dice3D.getDiceColor() : '#851316');
        }
      } catch (e) { reportError('char_combat:initDiceColor', e); }
      if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.style.setProperty('--calm-dice-color', savedColor);
      }
      if (window.Dice3D && typeof window.Dice3D.setDiceColor === 'function') {
        window.Dice3D.setDiceColor(savedColor);
      }
      updateDiceColorUI(savedColor);
      syncDiceCustomPopoverUI();
      syncSheetDieTileRollableCursor();
      try {
        setSheetFormulaDrawerOpen(localStorage.getItem('sheet_dice_formula_open') === '1', false);
      } catch (_) {}
      const poolModEl = document.getElementById('dice-pool-mod');
      if (poolModEl && !poolModEl.dataset.wheelWired) {
        poolModEl.dataset.wheelWired = '1';
        poolModEl.addEventListener('wheel', (ev) => {
          ev.preventDefault();
          adjustDicePoolMod(ev.deltaY < 0 ? 1 : -1, ev);
        }, { passive: false });
      }
    }

    // Close menu when clicking outside popover
    document.addEventListener('click', function(e) {
      const popover = document.getElementById('dice-color-popover');
      const btn = document.getElementById('dice-color-btn');
      if (popover && !popover.classList.contains('hidden')) {
        if (!popover.contains(e.target) && (!btn || !btn.contains(e.target))) {
          popover.classList.add('hidden');
        }
      }
    });

    function rollSingleDie(sides) {
      const r = Math.floor(Math.random() * sides) + 1;
      const isCrit = (sides === 20 && r === 20) || (sides === 100 && r === 100);

      const onDone = () => {
        addDiceHistoryEntry({
          title: `Custom 1d${sides}`,
          formula: `1d${sides}`,
          breakdown: `d${sides}: [${r}]`,
          total: r,
          isCrit: isCrit,
          critInfo: (sides === 20 && r === 20) ? '• Natural 20!' : ((sides === 100 && r === 100) ? '• Perfect 100!' : '')
        });
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function' && [4, 6, 8, 10, 12, 20, 100].includes(sides)) {
        showDiceTopToast({
          icon: getDiceIconSvg(String(sides), 'w-6 h-6 text-amber-400') || '⚡',
          title: `Custom 1d${sides}`,
          breakdown: `Rolling dice... [1d${sides}]`,
          total: '...'
        }, { toastId: 'dice-roll-active-toast', autoDismiss: false });
        try {
          Dice3D.roll([{ type: 'd' + sides, value: r }], onDone);
        } catch (e) {
          onDone();
        }
      } else {
        onDone();
      }
    }

    function rollDicePool() {
      const customInp = document.getElementById('dice-custom-formula-input');
      const rawCustom = customInp ? customInp.value.trim() : '';
      const activePoolTotal = [4, 6, 8, 10, 12, 20, 100].reduce((acc, s) => acc + (window.activeDicePool[s] || 0), 0);
      if (rawCustom && (activePoolTotal === 0 || rawCustom !== _sheetDicePoolSyncedValue)) {
        rollCustomFormula();
        return;
      }

      const mod = parseInt(document.getElementById('dice-pool-mod')?.value) || 0;
      const parts = [];
      const dice3dList = [];
      const rollBreakdown = [];
      let sumOfDice = 0;
      let totalDiceCount = 0;
      let hasD20Crit = false;

      [4, 6, 8, 10, 12, 20, 100].forEach(s => {
        const count = window.activeDicePool[s] || 0;
        if (count > 0) {
          parts.push(`${count}d${s}`);
          const rolls = [];
          for (let i = 0; i < count; i++) {
            const r = Math.floor(Math.random() * s) + 1;
            rolls.push(r);
            sumOfDice += r;
            totalDiceCount++;
            if (s === 20 && r === 20) hasD20Crit = true;
            if ([4, 6, 8, 10, 12, 20, 100].includes(s) && dice3dList.length < 6) {
              dice3dList.push({ type: 'd' + s, value: r });
            }
          }
          rollBreakdown.push(`${count}d${s} [${rolls.join(', ')}]`);
        }
      });

      // If pool was empty, roll 1d20
      if (parts.length === 0) {
        rollSingleDie(20);
        return;
      }

      let formulaStr = parts.join(' + ');
      if (mod !== 0) formulaStr += ` ${mod >= 0 ? '+' : '-'} ${Math.abs(mod)}`;
      const grandTotal = sumOfDice + mod;

      let breakdownStr = rollBreakdown.join(' + ');
      if (mod !== 0) breakdownStr += ` ${mod >= 0 ? '+' : '-'} ${Math.abs(mod)}`;

      const onDone = () => {
        addDiceHistoryEntry({
          title: `Dice Pool (${parts.join('+')})`,
          formula: formulaStr,
          breakdown: breakdownStr,
          total: grandTotal,
          isCrit: hasD20Crit,
          critInfo: hasD20Crit ? '• Natural 20!' : ''
        });
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function' && dice3dList.length > 0) {
        showDiceTopToast({
          icon: getFormulaDiceIconSvg(formulaStr, 'w-6 h-6 text-amber-400') || '⚡',
          title: `Dice Pool (${parts.join('+')})`,
          breakdown: `Rolling dice... [${formulaStr}]`,
          total: '...'
        }, { toastId: 'dice-roll-active-toast', autoDismiss: false });

        try {
          Dice3D.roll(dice3dList, onDone);
        } catch (e) {
          onDone();
        }
      } else {
        onDone();
      }
    }

    // ====================================================
    // 📝 CUSTOM FORMULA, TARGETED ROLL & TEMPLATE MANAGEMENT
    // ====================================================
    const DEFAULT_FORMULA_TEMPLATES = [
      { name: 'Target:21 B:+4 (1d6+3 19-20x2)', formula: 'Target:21 Bonus:4 Dice:1d6+3 19-20x2' },
      { name: 'Fireball (8d6)', formula: '8d6' },
      { name: 'D20 Check (+8)', formula: '1d20+8' },
      { name: 'Percentile (1d100)', formula: '1d100' }
    ];

    function escapeFormulaHtml(str) {
      if (!str) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function loadFormulaTemplates() {
      try {
        const saved = localStorage.getItem('dnd_custom_dice_templates');
        if (saved !== null) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            // Clean up legacy excess target presets and migrate legacy default labels
            let changed = false;
            const cleaned = parsed
              .filter(t => !/:(?:18 B:\+6|15 B:\+8|24 B:\+11)/i.test(t.name || ''))
              .map(t => {
                if (/:21 B:\+4 \(1d6\+3 19-20x2\)/i.test(t.name || '') && t.name !== 'Target:21 B:+4 (1d6+3 19-20x2)') {
                  changed = true;
                  return { ...t, name: 'Target:21 B:+4 (1d6+3 19-20x2)', formula: 'Target:21 Bonus:4 Dice:1d6+3 19-20x2' };
                }
                if (t.name === 'D20 Testi (+8)') {
                  changed = true;
                  return { ...t, name: 'D20 Check (+8)' };
                }
                return t;
              });
            if (cleaned.length !== parsed.length || changed) {
              localStorage.setItem('dnd_custom_dice_templates', JSON.stringify(cleaned));
            }
            return cleaned;
          }
        }
      } catch (e) { reportError('char_combat:loadFormulaTemplates', e); }
      const initial = [...DEFAULT_FORMULA_TEMPLATES];
      try {
        localStorage.setItem('dnd_custom_dice_templates', JSON.stringify(initial));
      } catch (e) { reportError('char_combat:loadFormulaTemplates', e); }
      return initial;
    }

    function saveFormulaTemplates(templates) {
      try {
        localStorage.setItem('dnd_custom_dice_templates', JSON.stringify(templates));
      } catch (e) { reportError('char_combat:saveFormulaTemplates', e); }
      renderCustomTemplates();
    }

    function resetFormulaTemplates() {
      saveFormulaTemplates([...DEFAULT_FORMULA_TEMPLATES]);
    }

    function renderCustomTemplates() {
      const container = document.getElementById('dice-custom-templates-container');
      if (!container) return;

      const templates = loadFormulaTemplates();
      if (templates.length === 0) {
        container.innerHTML = `
          <div class="text-xs text-slate-500 py-1 flex items-center gap-2">
            <span>No saved templates.</span>
            <button type="button" data-action="combat:reset-formula-templates" class="text-indigo-400 hover:text-indigo-200 underline cursor-pointer text-xs font-medium">Restore Defaults</button>
          </div>
        `;
        return;
      }

      container.innerHTML = templates.map((t, idx) => {
        const lowerFormula = (t.formula || '').toLowerCase();
        const isTarget = lowerFormula.includes('target') || lowerFormula.includes('hedef');
        const badgeColor = isTarget
          ? 'border-emerald-500/50 text-emerald-300 hover:bg-emerald-950/60'
          : 'border-indigo-500/50 text-indigo-300 hover:bg-indigo-950/60';

        return `
          <div class="inline-flex items-center rounded bg-slate-900 border ${badgeColor} text-xs font-mono transition group shadow-sm">
            <button type="button" data-action="combat:apply-formula-template" data-formula="${escapeFormulaHtml(t.formula)}" class="px-2 py-1 text-left truncate hover:underline cursor-pointer" title="${escapeFormulaHtml(t.formula)}">
              ${escapeFormulaHtml(t.name || t.formula)}
            </button>
            <button type="button" data-action="combat:delete-formula-template" data-tpl-idx="${idx}" class="pr-1.5 pl-0.5 text-slate-500 hover:text-rose-400 opacity-60 group-hover:opacity-100 transition cursor-pointer text-xs font-bold" title="Delete Template">
              &times;
            </button>
          </div>
        `;
      }).join('');
    }

    function applyFormulaTemplate(str) {
      const input = document.getElementById('dice-custom-formula-input');
      if (input) {
        input.value = str;
        input.focus();
      }
    }

    async function saveCurrentFormulaTemplate() {
      const input = document.getElementById('dice-custom-formula-input');
      const formula = (input?.value || '').trim();
      if (!formula) {
        showToast('Please enter a dice expression in the formula field first.\ne.g., Target:21 Bonus:4 Dice:1d6+3 19-20x2', 'error', { wrap: true });
        return;
      }

      const defaultName = formula.length > 28 ? formula.slice(0, 25) + '...' : formula;
      const name = await DnDUI.prompt('Enter a name for this dice template:', defaultName);
      if (!name || !name.trim()) return;

      const templates = loadFormulaTemplates();
      templates.push({
        name: name.trim(),
        formula: formula,
        isCustom: true
      });
      saveFormulaTemplates(templates);
    }

    function deleteFormulaTemplate(index) {
      const templates = loadFormulaTemplates();
      if (index >= 0 && index < templates.length) {
        templates.splice(index, 1);
        saveFormulaTemplates(templates);
      }
    }

    // Executes Target:, Bonus:, Dice: expressions according to D&D 3.5e attack, threat, confirmation, and damage rules
    function executeTargetAttackRoll(rawInput, hedefMatch) {
      const hedef = parseInt(hedefMatch[1]);

      const bonusMatch = rawInput.match(/(?:bonus|atk|mod)\s*[:=]\s*([+-]?\s*\d+)/i);
      const bonusVal = bonusMatch ? parseInt(bonusMatch[1].replace(/\s+/g, '')) : 0;

      const zarMatch = rawInput.match(/(?:dice|dmg)\s*[:=]\s*([^;,\n]+)/i);
      let rawDamageStr = '';
      if (zarMatch) {
        rawDamageStr = zarMatch[1]
          .replace(/(?:hedef|target|dc|ac)\s*[:=]\s*\d+/ig, '')
          .replace(/(?:bonus|atk|mod)\s*[:=]\s*[+-]?\s*\d+/ig, '')
          .trim();
      } else {
        rawDamageStr = rawInput
          .replace(/(?:hedef|target|dc|ac)\s*[:=]\s*\d+/ig, '')
          .replace(/(?:bonus|atk|mod)\s*[:=]\s*[+-]?\s*\d+/ig, '')
          .trim();
      }
      if (!rawDamageStr) rawDamageStr = '1d6';

      // Critical threat range and multiplier (e.g. 19-20x2, 18-20x2, 20x3)
      let threatMin = 20, threatMax = 20, critMult = 2;
      let damageDiceStr = rawDamageStr;

      const critRangeMatch = damageDiceStr.match(/(\d+)\s*-\s*(\d+)\s*(?:[xX*\/]\s*(\d+))?/);
      if (critRangeMatch) {
        threatMin = parseInt(critRangeMatch[1]);
        threatMax = parseInt(critRangeMatch[2]);
        if (critRangeMatch[3]) critMult = parseInt(critRangeMatch[3]);
        damageDiceStr = damageDiceStr.replace(critRangeMatch[0], '').trim();
      } else {
        const critMultMatch = damageDiceStr.match(/(?:[xX*\/]\s*(\d+))/);
        if (critMultMatch) {
          critMult = parseInt(critMultMatch[1]);
          damageDiceStr = damageDiceStr.replace(critMultMatch[0], '').trim();
        }
      }
      if (!damageDiceStr) damageDiceStr = '1d6';

      // 1. Primary d20 Attack Roll
      const d20 = Math.floor(Math.random() * 20) + 1;
      const attackTotal = d20 + bonusVal;
      const isNat1 = (d20 === 1);
      const isNat20 = (d20 === 20);

      let isHit = false;
      if (isNat1) {
        isHit = false; // Natural 1 always misses
      } else if (isNat20) {
        isHit = true; // Natural 20 always hits
      } else {
        isHit = (attackTotal >= hedef);
      }

      // 2. Critical Threat & Confirmation Roll
      const isThreat = isHit && (d20 >= threatMin && d20 <= threatMax);
      let isCritConfirmed = false;
      let confirmD20 = null;
      let confirmTotal = null;
      let confirmDetails = '';

      if (isThreat) {
        const noConfirmRule = getCombatHouseRules(character).noCritConfirm;
        if (noConfirmRule) {
          isCritConfirmed = true;
          confirmDetails = ' (Auto-Crit)';
        } else {
          // Standard D&D 3.5e confirmation roll
          confirmD20 = Math.floor(Math.random() * 20) + 1;
          confirmTotal = confirmD20 + bonusVal;
          if (confirmD20 === 20 || confirmTotal >= hedef) {
            isCritConfirmed = true;
            confirmDetails = ` • Confirm: d20 [${confirmD20}] ${bonusVal >= 0 ? '+' : ''}${bonusVal} = ${confirmTotal} >= ${hedef} (CONFIRMED!)`;
          } else {
            isCritConfirmed = false;
            confirmDetails = ` • Confirm: d20 [${confirmD20}] ${bonusVal >= 0 ? '+' : ''}${bonusVal} = ${confirmTotal} < ${hedef} (Unconfirmed, Normal Hit)`;
          }
        }
      }

      // 3. Damage Roll Calculation
      const dmgRegex = /([+-]?\s*\d*d\d+|[+-]?\s*\d+)/gi;
      const dmgMatches = damageDiceStr.match(dmgRegex) || ['1d6'];
      let baseDmgTotal = 0;
      const dmgBreakdownList = [];
      const dmg3dDice = [];

      dmgMatches.forEach(token => {
        const cleanToken = token.replace(/\s+/g, '');
        const sign = cleanToken.startsWith('-') ? -1 : 1;
        const unsigned = cleanToken.replace(/^[+-]/, '');
        if (unsigned.includes('d') || unsigned.includes('D')) {
          const parts = unsigned.toLowerCase().split('d');
          const count = parts[0] === '' ? 1 : Math.min(50, Math.max(1, parseInt(parts[0]) || 1));
          const sides = Math.max(1, parseInt(parts[1]) || 6);
          const rolls = [];
          let gSum = 0;
          for (let i = 0; i < count; i++) {
            const r = Math.floor(Math.random() * sides) + 1;
            rolls.push(r);
            gSum += r;
            if (isHit && [4, 6, 8, 10, 12, 20].includes(sides) && dmg3dDice.length < 5) {
              dmg3dDice.push({ type: 'd' + sides, value: r });
            }
          }
          baseDmgTotal += gSum * sign;
          dmgBreakdownList.push(`${sign < 0 ? '-' : ''}${count}d${sides} [${rolls.join(', ')}]`);
        } else {
          const val = parseInt(unsigned) || 0;
          baseDmgTotal += val * sign;
          dmgBreakdownList.push(`${val * sign >= 0 ? '+' : ''}${val * sign}`);
        }
      });

      const baseDmgBreakdown = dmgBreakdownList.join(' ');
      let finalDamage = 0;
      if (!isHit) {
        finalDamage = 0;
      } else if (isHit && !isCritConfirmed) {
        finalDamage = Math.max(0, baseDmgTotal);
      } else if (isHit && isCritConfirmed) {
        // Multiply total damage by critical multiplier
        finalDamage = Math.max(0, baseDmgTotal) * critMult;
      }

      // 4. 3D Dice to roll on tray
      const dice3dList = [{ type: 'd20', value: d20 }];
      if (confirmD20 !== null) {
        dice3dList.push({ type: 'd20', value: confirmD20 });
      }
      if (isHit && dmg3dDice.length > 0) {
        dice3dList.push(...dmg3dDice);
      }

      const bonusStr = (bonusVal >= 0 ? '+' : '') + bonusVal;
      const dischargedTgt = dischargeActivePowersForRoll('attack');
      const dischargedNote = dischargedTgt.length > 0 ? ` • ✨ Discharged: ${dischargedTgt.map(m => m.name).join(', ')}` : '';

      const onDone = () => {
        if (!isHit) {
          addDiceHistoryEntry({
            icon: getD20IconSvg('w-5 h-5 text-amber-400'),
            title: `Targeted Attack: Miss (vs AC ${hedef})`,
            formula: `d20${bonusStr} vs Target ${hedef} (${rawDamageStr})`,
            breakdown: `Attack: d20 [${d20}] ${bonusStr} = ${attackTotal} vs AC ${hedef} ❌ MISS${isNat1 ? ' (Natural 1!)' : ''}${dischargedNote}`,
            total: 0,
            isCrit: false,
            critInfo: '• Miss (0 Damage)'
          });
        } else if (isHit && !isCritConfirmed) {
          addDiceHistoryEntry({
            icon: getD20IconSvg('w-5 h-5 text-amber-400'),
            title: `Targeted Attack: Hit (${finalDamage} Damage)`,
            formula: `d20${bonusStr} vs Target ${hedef} (${rawDamageStr})`,
            breakdown: `Attack: d20 [${d20}] ${bonusStr} = ${attackTotal} vs AC ${hedef} (Hit)${confirmDetails} • Damage: ${baseDmgBreakdown} = ${finalDamage} Damage${dischargedNote}`,
            total: finalDamage,
            isCrit: false,
            critInfo: '• Hit'
          });
        } else {
          // Confirmed critical hit
          addDiceHistoryEntry({
            title: `⚡ CRITICAL HIT! (${finalDamage} Damage)`,
            formula: `d20${bonusStr} vs Target ${hedef} (${rawDamageStr})`,
            breakdown: `Attack: d20 [${d20}] ${bonusStr} = ${attackTotal} vs AC ${hedef} (Threat: ${threatMin}-${threatMax})${confirmDetails} • Damage: (${baseDmgBreakdown}) x ${critMult} = ${finalDamage} Damage!${dischargedNote}`,
            total: finalDamage,
            isCrit: true,
            critDamage: finalDamage,
            critInfo: `• ⚡ Critical (${threatMin}-${threatMax}x${critMult}): ${finalDamage} Damage!`
          });
        }
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function' && dice3dList.length > 0) {
        showDiceTopToast({
          icon: getFormulaDiceIconSvg(damageDiceStr, 'w-6 h-6 text-amber-400') || '⚡',
          title: 'Targeted Attack Roll',
          breakdown: `Rolling dice... [${rawInput}]`,
          total: '...'
        }, { toastId: 'dice-roll-active-toast', autoDismiss: false });

        try {
          Dice3D.roll(dice3dList, onDone);
        } catch (e) {
          onDone();
        }
      } else {
        onDone();
      }
    }

    // Standard custom formula parser (e.g. 12d46+45 18-20x2, 8d6, 3d6+5)
    function parseAndRollDiceFormula(inputStr) {
      const raw = (inputStr || '').trim();
      if (!raw) return null;

      let critThreatStart = 20;
      let critThreatEnd = 20;
      let critMultiplier = 2;
      let hasCritNotation = false;

      let cleanStr = raw;
      const critRangeMatch = cleanStr.match(/(\d+)\s*-\s*(\d+)\s*(?:[xX*\/]\s*(\d+))?/);
      if (critRangeMatch) {
        hasCritNotation = true;
        critThreatStart = parseInt(critRangeMatch[1]);
        critThreatEnd = parseInt(critRangeMatch[2]);
        if (critRangeMatch[3]) critMultiplier = parseInt(critRangeMatch[3]);
        cleanStr = cleanStr.replace(critRangeMatch[0], '');
      } else {
        const critMultMatch = cleanStr.match(/(?:[xX*\/]\s*(\d+))/);
        if (critMultMatch) {
          hasCritNotation = true;
          critMultiplier = parseInt(critMultMatch[1]);
          cleanStr = cleanStr.replace(critMultMatch[0], '');
        }
      }

      cleanStr = cleanStr.trim();
      if (!cleanStr) {
        cleanStr = '1d20';
      }

      const regex = /([+-]?\s*\d*d\d+|[+-]?\s*\d+)/gi;
      const matches = cleanStr.match(regex);
      if (!matches || matches.length === 0) return null;

      let grandTotal = 0;
      const diceGroups = [];
      const modifiers = [];
      let primaryCheckVal = null;

      matches.forEach(token => {
        const cleanToken = token.replace(/\s+/g, '');
        const sign = cleanToken.startsWith('-') ? -1 : 1;
        const unsigned = cleanToken.replace(/^[+-]/, '');

        if (unsigned.includes('d') || unsigned.includes('D')) {
          const parts = unsigned.toLowerCase().split('d');
          const count = parts[0] === '' ? 1 : Math.min(100, Math.max(1, parseInt(parts[0]) || 1));
          const sides = Math.max(1, parseInt(parts[1]) || 6);

          const rolls = [];
          let groupSum = 0;
          for (let i = 0; i < count; i++) {
            const r = Math.floor(Math.random() * sides) + 1;
            rolls.push(r);
            groupSum += r;
            if (sides === 20 && primaryCheckVal === null) {
              primaryCheckVal = r;
            }
          }
          if (primaryCheckVal === null && rolls.length > 0) {
            primaryCheckVal = rolls[0];
          }

          const signedSum = groupSum * sign;
          grandTotal += signedSum;
          diceGroups.push({
            notation: `${sign < 0 ? '-' : ''}${count}d${sides}`,
            count,
            sides,
            rolls,
            sum: groupSum,
            sign
          });
        } else {
          const val = parseInt(unsigned) || 0;
          grandTotal += val * sign;
          modifiers.push(val * sign);
        }
      });

      let isCrit = false;
      if (hasCritNotation && primaryCheckVal !== null) {
        if (primaryCheckVal >= critThreatStart && primaryCheckVal <= critThreatEnd) {
          isCrit = true;
        }
      }

      return {
        rawInput: raw,
        cleanStr,
        diceGroups,
        modifiers,
        grandTotal,
        hasCritNotation,
        critThreatStart,
        critThreatEnd,
        critMultiplier,
        isCrit,
        critDamage: isCrit ? grandTotal * critMultiplier : null,
        timestamp: new Date().toLocaleTimeString('en-US')
      };
    }

    function executeStandardCustomFormula(val) {
      const parsed = parseAndRollDiceFormula(val);
      if (!parsed) {
        if (typeof showToast === 'function') {
          showToast('Could not parse dice formula. Examples: Target:21 Bonus:4 Dice:1d6+3 19-20x2, 12d6+45 18-20x2, or 3d6+5.', 'error', { wrap: true });
        }
        return;
      }

      const breakdownParts = parsed.diceGroups.map(g => `${g.notation}: [${g.rolls.join(', ')}]`);
      if (parsed.modifiers.length > 0) {
        const modSum = parsed.modifiers.reduce((a, b) => a + b, 0);
        if (modSum !== 0) {
          breakdownParts.push(`${modSum >= 0 ? '+' : ''}${modSum}`);
        }
      }

      const dice3dList = [];
      parsed.diceGroups.forEach(g => {
        if ([4, 6, 8, 10, 12, 20, 100].includes(g.sides)) {
          g.rolls.forEach(r => {
            if (dice3dList.length < 6) {
              dice3dList.push({ type: 'd' + g.sides, value: r });
            }
          });
        }
      });

      const onDone = () => {
        let critInfo = '';
        if (parsed.hasCritNotation) {
          if (parsed.isCrit) {
            critInfo = `• ⚡ Critical (${parsed.critThreatStart}-${parsed.critThreatEnd}x${parsed.critMultiplier}): ${parsed.critDamage} Damage!`;
          } else {
            critInfo = `• No Crit Threat (${parsed.critThreatStart}-${parsed.critThreatEnd})`;
          }
        }

        addDiceHistoryEntry({
          title: `Custom Formula (${val})`,
          formula: val,
          breakdown: breakdownParts.join(' • '),
          total: parsed.grandTotal,
          isCrit: parsed.isCrit,
          critDamage: parsed.critDamage,
          critInfo: critInfo
        });
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function' && dice3dList.length > 0) {
        showDiceTopToast({
          icon: getFormulaDiceIconSvg(val, 'w-6 h-6 text-amber-400') || '⚡',
          title: `Custom Formula (${val})`,
          breakdown: `Rolling dice... [${val}]`,
          total: '...'
        }, { toastId: 'dice-roll-active-toast', autoDismiss: false });

        try {
          Dice3D.roll(dice3dList, onDone);
        } catch (e) {
          onDone();
        }
      } else {
        onDone();
      }
    }

    function rollCustomFormula() {
      const input = document.getElementById('dice-custom-formula-input');
      const val = (input?.value || '').trim();
      if (!val) {
        showToast('Please enter a dice formula (e.g., Target:21 Bonus:4 Dice:1d6+3 19-20x2 or 3d6+5)', 'error', { wrap: true });
        return;
      }

      // Targeted attack check (Target: ... Bonus: ... Dice: ...)
      const hedefMatch = val.match(/(?:hedef|target|dc|ac)\s*[:=]\s*(\d+)/i);
      if (hedefMatch) {
        executeTargetAttackRoll(val, hedefMatch);
        return;
      }

      executeStandardCustomFormula(val);
    }

    // 3D Skill, Save & Initiative Roll
    function getCharacterInitiative() {
      const dexMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod)
        ? RuleEngine.getAbilityMod(character?.abilities?.dex || 10)
        : Math.floor(((character?.abilities?.dex || 10) - 10) / 2);
      let featBonus = 0;
      const feats = character?.feats || [];
      const hasImprovedInit = feats.some(f => {
        const name = (typeof f === 'string' ? f : f?.name || '').toLowerCase();
        return name.includes('improved initiative');
      });
      if (hasImprovedInit) featBonus += 4;
      const miscBonus = Number(character?.initiativeMisc) || 0;
      const buffBonus = Number(character?.buffInitiativeBonus) || 0;
      const total = dexMod + featBonus + miscBonus + buffBonus;
      return { total, dexMod, featBonus, miscBonus, buffBonus, hasImprovedInit };
    }

    function rollInitiative3D() {
      const sp = character?.tactical?.spentActions;
      const needsActionReset = Boolean(sp && (sp.standard || sp.move || sp.swift || sp.immediate || sp.swiftLockedNextTurn));
      const sheet = (typeof window !== 'undefined' && window.CharStore && typeof window.CharStore.getSheet === 'function')
        ? window.CharStore.getSheet()
        : null;
      const init = (sheet && sheet.combat && typeof sheet.combat.initiativeTotal === 'number')
        ? { total: sheet.combat.initiativeTotal }
        : getCharacterInitiative();
      const mod = init.total;
      const d20 = Math.floor(Math.random() * 20) + 1;
      const total = d20 + mod;
      const formulaStr = `1d20 ${mod >= 0 ? '+' : '-'}${Math.abs(mod)}`;
      const dischargedInit = dischargeActivePowersForRoll('initiative');
      const dischargedNote = dischargedInit.length > 0 ? ` • ✨ Discharged: ${dischargedInit.map(m => m.name).join(', ')}` : '';

      const showResult = () => {
        addDiceHistoryEntry({
          title: '⚡ Initiative Check',
          formula: formulaStr,
          breakdown: `1d20 [${d20}] ${mod >= 0 ? '+' : '-'} ${Math.abs(mod)}${dischargedNote}`,
          total: total,
          isCrit: d20 === 20
        });
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function') {
        showDiceTopToast({
          icon: getD20IconSvg('w-6 h-6 text-amber-400'),
          title: '⚡ Initiative Check',
          breakdown: `Rolling dice... [${formulaStr}]`,
          total: '...'
        }, { toastId: 'dice-roll-active-toast', autoDismiss: false });
        try {
          Dice3D.roll([{ type: 'd20', value: d20 }], showResult);
        } catch (err) {
          showResult();
        }
      } else {
        showResult();
      }
      if (needsActionReset && typeof resetActionEconomy === 'function') {
        setTimeout(() => { try { resetActionEconomy(); } catch (_) {} }, 0);
      }
    }

    // Explicit window exports for companion combat
    window.renderCockpitCompanionCard = renderCockpitCompanionCard;
    window.adjustCompanionHp = adjustCompanionHp;
    window.rollCompanionAttack = rollCompanionAttack;
    window.rollCompanionTactical = rollCompanionTactical;

    function _getSituationalRollOptionsForSave(saveSubKey) {
      const sheet = (typeof window !== 'undefined' && window.CharStore && typeof window.CharStore.getSheet === 'function')
        ? window.CharStore.getSheet()
        : null;
      const dSaves = sheet && sheet.saves ? sheet.saves : null;
      const raw = (dSaves && dSaves[saveSubKey] && Array.isArray(dSaves[saveSubKey].situational))
        ? dSaves[saveSubKey].situational
        : (Array.isArray(dSaves?.conditionalBonuses)
            ? dSaves.conditionalBonuses.filter(x => {
                const tgt = String((x && (x.target || x.save)) || 'all').toLowerCase().trim();
                return !tgt || tgt === 'all' || tgt === 'all saves' || tgt === 'saves' || tgt === 'all_saves' || tgt === saveSubKey || tgt.startsWith(saveSubKey);
              })
            : []);
      return (window.UI && window.UI.Calm && typeof window.UI.Calm.groupSituationalItems === 'function')
        ? window.UI.Calm.groupSituationalItems(raw, character)
        : [];
    }

    function _getSituationalRollOptionsForSkill(skillName) {
      const info = (typeof getCombatSkillInfo === 'function') ? getCombatSkillInfo(skillName) : null;
      let raw = Array.isArray(info?.situational) ? info.situational : [];
      if (raw.length === 0 && window.CharStore && typeof window.CharStore.getSheet === 'function') {
        const skView = window.CharStore.getSheet()?.skills;
        const list = Array.isArray(skView?.items) ? skView.items : (Array.isArray(skView) ? skView : []);
        const low = String(skillName || '').toLowerCase().trim();
        const hit = list.find(s => s && (String(s.name || '').toLowerCase().trim() === low || String(s.key || '').toLowerCase().trim() === low));
        if (hit && Array.isArray(hit.situational)) raw = hit.situational;
      }
      return (window.UI && window.UI.Calm && typeof window.UI.Calm.groupSituationalItems === 'function')
        ? window.UI.Calm.groupSituationalItems(raw, character)
        : [];
    }

    function toggleResultSituationalCondition(sitKey, sheetResultId = null, historyId = null) {
      if (!sitKey) return null;
      const resApi = window.Sheet && window.Sheet.results ? window.Sheet.results : null;
      const lastRes = resApi && typeof resApi.getLast === 'function' ? resApi.getLast() : null;
      const hist = Array.isArray(window.diceRollHistory) ? window.diceRollHistory : [];
      const hRec = (historyId && hist.find(r => r && r.id === historyId))
        || (sheetResultId && hist.find(r => r && r.sheetResultId === sheetResultId))
        || (hist[0] && Array.isArray(hist[0].situationalOptions) && hist[0].situationalOptions.some(o => o.key === sitKey) ? hist[0] : null);
      const refObj = (sheetResultId && lastRes && lastRes.id === sheetResultId ? lastRes : null) || lastRes || hRec;
      const sitOpts = Array.isArray(refObj?.situationalOptions) ? refObj.situationalOptions : (Array.isArray(hRec?.situationalOptions) ? hRec.situationalOptions : []);
      if (sitOpts.length === 0) return null;

      const curKeys = new Set(Array.isArray(refObj?.activeSitKeys) ? refObj.activeSitKeys : (Array.isArray(hRec?.activeSitKeys) ? hRec.activeSitKeys : []));
      if (curKeys.has(sitKey)) curKeys.delete(sitKey);
      else curKeys.add(sitKey);
      const nextKeys = Array.from(curKeys);

      const activeOpts = sitOpts.filter(o => curKeys.has(o.key));
      const allEntries = activeOpts.flatMap(o => Array.isArray(o.entries) ? o.entries : [{ val: o.net, type: 'Untyped', source: o.displayCond }]);
      const sitDelta = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveBonusStacking === 'function' && allEntries.length > 0)
        ? RuleEngine.resolveBonusStacking(allEntries, character)
        : activeOpts.reduce((acc, o) => acc + (Number(o.net) || 0), 0);

      const baseTotal = Number(refObj?.baseTotal ?? hRec?.baseTotal ?? refObj?.total ?? 0);
      const nextTotal = baseTotal + sitDelta;
      const baseBd = String(refObj?.baseBreakdown || hRec?.baseBreakdown || refObj?.breakdown || '');
      const sitTags = activeOpts.map(o => `✦ ${(Number(o.net) >= 0 ? '+' : '') + o.net} ${o.displayCond}`).join(' · ');
      const nextBreakdown = sitTags ? `${baseBd} · ${sitTags}` : baseBd;

      const targetResId = sheetResultId || (hRec && hRec.sheetResultId) || (lastRes && lastRes.id);
      if (resApi && typeof resApi.updateLatest === 'function' && targetResId) {
        resApi.updateLatest(targetResId, {
          activeSitKeys: nextKeys,
          total: String(nextTotal),
          summary: String(nextTotal),
          breakdown: nextBreakdown
        });
      }
      if (hRec) {
        hRec.activeSitKeys = nextKeys.slice();
        hRec.total = String(nextTotal);
        hRec.breakdown = nextBreakdown;
        _scheduleDiceHistoryPersist();
        updateLastResultCard(hRec);
      }

      const openToast = document.getElementById('dice-top-toast');
      if (openToast) {
        const totEl = openToast.querySelector('[data-toast-total]');
        const bdEl = openToast.querySelector('[data-toast-breakdown]');
        if (totEl) totEl.textContent = `= ${nextTotal}`;
        if (bdEl) {
          bdEl.textContent = nextBreakdown;
          bdEl.title = nextBreakdown;
        }
        openToast.querySelectorAll('.calm-sit-pill[data-sit-key]').forEach(btn => {
          btn.classList.toggle('active', curKeys.has(btn.getAttribute('data-sit-key')));
        });
      }
      return { total: nextTotal, activeSitKeys: nextKeys };
    }

    function rollSave3D(saveName) {
      const sheet = (typeof window !== 'undefined' && window.CharStore && typeof window.CharStore.getSheet === 'function')
        ? window.CharStore.getSheet()
        : null;
      const saves = (sheet && sheet.saves && sheet.saves.fort !== undefined)
        ? sheet.saves
        : ((character && character.evaluatedSaves && character.evaluatedSaves.fort !== undefined)
            ? character.evaluatedSaves
            : RuleEngine.evaluateSaves(character));
      const normSave = String(saveName || '').trim().toLowerCase();
      const saveSubKey = normSave.startsWith('fort') ? 'fort' : (normSave.startsWith('ref') ? 'ref' : 'will');
      const saveLabel = saveSubKey === 'fort' ? 'Fortitude' : (saveSubKey === 'ref' ? 'Reflex' : 'Will');
      const mod = saveSubKey === 'fort' ? saves.fort : (saveSubKey === 'ref' ? saves.ref : saves.will);
      const d20 = Math.floor(Math.random() * 20) + 1;
      const total = d20 + mod;
      const formulaStr = `1d20 ${mod >= 0 ? '+' : '-'}${Math.abs(mod)}`;
      const hasSteadfast = Boolean(saves.hasSteadfastDetermination || character?.ruleFlags?.conToWillSave || character?.ruleFlags?.noAutoFailFortSaveOnNat1);
      const steadfastFortNat1Note = (saveSubKey === 'fort' && d20 === 1 && hasSteadfast)
        ? ' • Steadfast Determination: Nat 1 is NOT an auto-fail!'
        : '';
      const steadfastWillNote = (saveSubKey === 'will' && hasSteadfast)
        ? ' (CON via Steadfast Determination)'
        : '';

      const dischargedSaves = dischargeActivePowersForRoll('save', saveSubKey);
      const dischargedNote = dischargedSaves.length > 0 ? ` • ✨ Discharged: ${dischargedSaves.map(m => m.name).join(', ')}` : '';
      const sitOpts = _getSituationalRollOptionsForSave(saveSubKey);
      const showResult = () => {
        const baseBreakdownStr = `1d20 [${d20}] ${mod >= 0 ? '+' : '-'} ${Math.abs(mod)}${steadfastWillNote}${steadfastFortNat1Note}${dischargedNote}`;
        const pubRes = (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function')
          ? window.Sheet.results.publish({
              kind: 'save',
              title: `${saveLabel} Save`,
              summary: `${total}`,
              total: String(total),
              baseTotal: total,
              baseBreakdown: baseBreakdownStr,
              situationalOptions: sitOpts,
              activeSitKeys: [],
              isCrit: d20 === 20,
              formula: formulaStr,
              breakdown: baseBreakdownStr
            })
          : null;
        addDiceHistoryEntry({
          title: `⚡ ${saveLabel} Saving Throw`,
          formula: formulaStr,
          breakdown: baseBreakdownStr,
          baseBreakdown: baseBreakdownStr,
          total: total,
          baseTotal: total,
          situationalOptions: sitOpts,
          activeSitKeys: [],
          sheetResultId: pubRes && pubRes.id ? pubRes.id : null,
          isCrit: d20 === 20
        });
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function') {
        showDiceTopToast({
          icon: getD20IconSvg('w-6 h-6 text-amber-400'),
          title: `⚡ ${saveLabel} Saving Throw`,
          breakdown: `Rolling dice... [${formulaStr}]`,
          total: '...'
        }, { toastId: 'dice-roll-active-toast', autoDismiss: false });
        try {
          Dice3D.roll([{ type: 'd20', value: d20 }], showResult);
        } catch (err) {
          showResult();
        }
      } else {
        showResult();
      }
    }

    function rollSkill3D(skillName, totalMod, subtitle = '') {
      const d20 = Math.floor(Math.random() * 20) + 1;
      const total = d20 + totalMod;
      const formulaStr = `1d20 ${totalMod >= 0 ? '+' : '-'}${Math.abs(totalMod)}`;
      const titleLbl = /combat|maneuver|initiative|check/i.test(String(subtitle || ''))
        ? `${skillName} Check`
        : `${skillName} Skill Check`;
      const breakdownStr = `1d20 [${d20}] ${totalMod >= 0 ? '+' : '-'} ${Math.abs(totalMod)}${subtitle ? ` (${subtitle})` : ''}`;
      const dischargedSkill = dischargeActivePowersForRoll('skill', skillName);
      const dischargedNote = dischargedSkill.length > 0 ? ` • ✨ Discharged: ${dischargedSkill.map(m => m.name).join(', ')}` : '';
      const fullBreakdownStr = `${breakdownStr}${dischargedNote}`;
      const sitOpts = _getSituationalRollOptionsForSkill(skillName);

      const showResult = () => {
        const pubRes = (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function')
          ? window.Sheet.results.publish({
              kind: 'skill',
              title: titleLbl,
              summary: `${total}`,
              total: String(total),
              baseTotal: total,
              baseBreakdown: fullBreakdownStr,
              situationalOptions: sitOpts,
              activeSitKeys: [],
              isCrit: d20 === 20,
              formula: formulaStr,
              breakdown: fullBreakdownStr
            })
          : null;
        addDiceHistoryEntry({
          icon: getD20IconSvg('w-5 h-5 text-amber-400'),
          title: titleLbl,
          formula: formulaStr,
          breakdown: fullBreakdownStr,
          baseBreakdown: fullBreakdownStr,
          total: total,
          baseTotal: total,
          situationalOptions: sitOpts,
          activeSitKeys: [],
          sheetResultId: pubRes && pubRes.id ? pubRes.id : null,
          isCrit: d20 === 20
        });
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function') {
        showDiceTopToast({
          icon: getD20IconSvg('w-6 h-6 text-amber-400'),
          title: titleLbl,
          breakdown: `Rolling dice... [${formulaStr}]`,
          total: '...'
        }, { toastId: 'dice-roll-active-toast', autoDismiss: false });
        try {
          Dice3D.roll([{ type: 'd20', value: d20 }], showResult);
        } catch (err) {
          showResult();
        }
      } else {
        showResult();
      }
    }


    // Legacy Spotlight Terminal retired; unified into Calm Rule Master Quickbar/Panel (ai_assistant.js).

    // --- PHASE R3 DELEGATED COMBAT ACTIONS & HOVER TOOLTIPS ---
    if (typeof Actions !== 'undefined' && typeof Actions.register === 'function') {
      Actions.register('combat:special-attack-roll', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.abilityKey) {
          executeSpecialAttackAbilityRoll(data.abilityKey);
        } else {
          const idx = Number(data.idx);
          if (!isNaN(idx)) executeSpecialAttackAbilityRoll(idx);
        }
      });
      Actions.register('combat:special-attack-ready', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.abilityKey) resetSpecialAttackCooldown(data.abilityKey);
      });
      Actions.register('combat:power-uses-reset', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.abilityKey) resetPowerUsesManual(data.abilityKey);
      });
      Actions.register('combat:special-attack-recharge', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.abilityKey) {
          rollSpecialAttackCooldownOnly(data.abilityKey);
        } else {
          const idx = Number(data.idx);
          if (!isNaN(idx)) rollSpecialAttackCooldownOnly(idx);
        }
      });
      Actions.register('combat:weapon-set-activate', (el, data, _event) => {
        const setNum = Number(data.setNum);
        if (setNum === 1 || setNum === 2) activateWeaponSet(setNum);
      });
      Actions.register('combat:toggle-situational-rider', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.weaponKey && data.riderId) toggleSessionSituationalRider(data.weaponKey, data.riderId);
      });
      Actions.register('combat:melee-fixed-toggle', (el, data, _event) => {
        if (data.modKey) toggleFixedMeleeModifier(data.modKey);
      });
      Actions.register('combat:melee-mod-toggle', (el, data, _event) => {
        const idx = Number(data.idx);
        if (!isNaN(idx) && idx >= 0) toggleModifier(idx);
      });
      Actions.register('combat:melee-mod-move', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        const idx = Number(data.idx);
        const delta = Number(data.delta);
        if (!isNaN(idx) && !isNaN(delta)) moveMeleeModifierOrder(idx, delta, event);
      });
      Actions.register('combat:defense-mod-toggle', (el, data, _event) => {
        const modId = data.modId;
        if (modId === 'fightingDefensively') onToggleFightingDefensively();
        else if (modId === 'totalDefense') onToggleTotalDefense();
        else if (modId === 'shieldBlock') triggerShieldBlockReaction();
      });
      Actions.register('combat:ranged-mod-toggle', (el, data, _event) => {
        if (data.modKey) onRangedModifierToggle(data.modKey);
      });
      Actions.register('combat:ranged-mod-move', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        const idx = Number(data.idx);
        const delta = Number(data.delta);
        if (!isNaN(idx) && !isNaN(delta)) moveRangedModifierOrder(idx, delta, event);
      });
      Actions.register('combat:attack-chain-roll', (el, data, _event) => {
        const idx = Number(data.idx);
        if (!isNaN(idx)) rollAttackChainItemByIndex(idx);
      });
      Actions.register('combat:full-attack-roll', (el, data, _event) => {
        const isCustom = data.custom === 'true';
        executeFullAttackRoll(isCustom);
      });
      Actions.register('combat:defense-pill-click', (el, data, _event) => {
        if (data.pillType === 'reaction_mode') {
          triggerReactiveLegoModeFromCockpit(data.entryId || '', data.modeId || '');
        }
      });
      Actions.register('combat:buff-toggle', (el, data, _event) => {
        const idx = Number(data.buffIdx);
        if (!isNaN(idx)) toggleCombatBuffActive(idx);
      });
      Actions.register('combat:buff-pin', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.buffId && typeof toggleBuffCombatPin === 'function') {
          toggleBuffCombatPin(data.buffId);
        }
      });
      Actions.register('combat:buff-remove', (el, data, _event) => {
        const idx = Number(data.buffIdx);
        if (!isNaN(idx)) {
          const targetB = Array.isArray(character?.buffs) ? character.buffs[idx] : null;
          if (targetB && targetB._outgoingOfferId && typeof sendCampaignBuffRevoke === 'function') {
            sendCampaignBuffRevoke(targetB._outgoingOfferId, targetB.name);
          }
          removeCombatBuff(idx);
        }
      });
      Actions.register('combat:skill-roll', (el, data, _event) => {
        if (data.skillName) rollCombatSkill(data.skillName);
      });
      Actions.register('combat:skill-unpin', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.skillName) unpinCombatSkill(data.skillName);
      });
      Actions.register('combat:pin-touch-roll', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.pinName) rollSpellTouchAttack(data.pinName);
      });
      Actions.register('combat:pin-ammo-select', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.pinName) selectCombatAmmoPin(data.pinName, data.ammoVal || 'standard');
      });
      Actions.register('combat:pin-execute', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        const idx = Number(data.idx);
        if (data.category && !isNaN(idx)) executePinAction(data.category, idx);
      });
      Actions.register('combat:pin-toggle', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        const idx = Number(data.idx);
        if (data.category && !isNaN(idx)) toggleCombatPinActive(data.category, idx);
      });
      Actions.register('combat:pin-drawer-change', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.pinName && el && typeof el.value === 'string') {
          changePinTargetDirect(data.pinName, el.value);
        }
      });
      Actions.register('combat:pin-move', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        const idx = Number(data.idx);
        const delta = Number(data.delta);
        if (data.category && !isNaN(idx) && !isNaN(delta)) movePinItem(data.category, idx, delta);
      });
      Actions.register('combat:pin-card-click', (el, data, event) => {
        if (event && event.target && typeof event.target.closest === 'function') {
          if (event.target.closest('select, button, input')) return;
        }
        const idx = Number(data.idx);
        if (data.category && !isNaN(idx)) onPinCardClick(event, data.category, idx);
      });
      Actions.register('combat:pin-reorder-toggle', (el, data, _event) => {
        if (data.category) togglePinReorderMode(data.category);
      });
      Actions.register('combat:noop-stop', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
      });
      Actions.register('combat:set-spell-level-filter', (el, data, event) => {
        const lvl = data.level === 'all' ? 'all' : Number(data.level);
        setCombatSpellLevelFilter(lvl);
      });
      Actions.register('combat:switch-modal-slot-source', (el, data, event) => {
        if (data.sourceKey) switchModalSlotSource(data.sourceKey);
      });
      Actions.register('combat:modify-martial-readied-quota', (el, data, event) => {
        modifyMartialReadiedQuota(Number(data.delta) || 0);
      });
      Actions.register('combat:modify-martial-known-quota', (el, data, event) => {
        if (data.type) modifyMartialKnownQuota(data.type, Number(data.delta) || 0);
      });
      Actions.register('combat:recover-all-maneuvers-modal', (el, data, event) => {
        recoverAllManeuvers();
        renderSpellSlotsModalRows();
      });
      Actions.register('combat:toggle-maneuver-readied-modal', (el, data, event) => {
        if (data.name !== undefined) toggleManeuverReadiedInModal(data.name);
      });
      Actions.register('combat:modify-spells-known-quota', (el, data, event) => {
        modifySpellsKnownQuota(Number(data.level) || 0, Number(data.delta) || 0);
      });
      Actions.register('combat:unprepare-spell-level', (el, data, event) => {
        unprepareSpellForLevel(Number(data.level) || 0);
      });
      Actions.register('combat:open-prepared-picker-level', (el, data, event) => {
        openPreparedSpellPickerForLevel(Number(data.level) || 0);
      });
      Actions.register('combat:unprepare-divine-level', (el, data, event) => {
        unprepareDivineSpellForLevel(Number(data.level) || 0);
      });
      Actions.register('combat:open-divine-picker-level', (el, data, event) => {
        openDivineSpellPickerForLevel(Number(data.level) || 0);
      });
      Actions.register('combat:modify-spell-slot-used', (el, data, event) => {
        modifySpellSlotUsed(Number(data.level) || 0, Number(data.delta) || 0, data.sourceKey || 'spontaneous');
      });
      Actions.register('combat:revoke-spell-slot-level', (el, data, event) => {
        revokeSpellSlotLevel(Number(data.level) || 0, data.sourceKey || 'spontaneous');
      });
      Actions.register('combat:modify-spell-slot-daily', (el, data, event) => {
        modifySpellSlotDaily(Number(data.level) || 0, Number(data.delta) || 0, data.sourceKey || 'spontaneous');
      });
      Actions.register('combat:move-category-spell', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.cat && data.spellName) {
          moveCategorySpellOrder(data.cat, data.spellName, Number(data.delta) || 0, event);
        }
      });
      Actions.register('combat:cast-cleric-spontaneous', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.spellName !== undefined) {
          castClericSpontaneousConversion(data.spellName, Number(data.level) || 0, data.instanceId || '');
        }
      });
      Actions.register('combat:select-spell-direct', (el, data, event) => {
        if (data.spellName !== undefined) {
          selectCombatSpellDirect(data.spellName, data.sourceKey || 'spontaneous');
          // M2: Auto-clamp armed Heighten target level when switching to a higher-level spell
          const selSp = typeof getSelectedCombatSpell === 'function' ? getSelectedCombatSpell() : null;
          const armedH = Array.isArray(character?.tactical?.armedMetamagic)
            ? character.tactical.armedMetamagic.find(a => a && a.transform === 'heighten')
            : null;
          if (selSp && armedH && typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
            const maxSpellLvl = Number(typeof RuleEngine !== 'undefined' && RuleEngine.getActiveRuleset?.(character, { allowNull: true })?.metamagicRules?.maxSpellLevel) || 9;
            const spLvl = Number(selSp.level) || 0;
            if (spLvl < maxSpellLvl && Number(armedH.heightenTo) <= spLvl) {
              CharStore.dispatch({
                type: 'combat/setArmedHeighten',
                payload: { id: armedH.id, heightenTo: spLvl + 1, baseLevel: spLvl },
                meta: { label: `Auto-clamp Heighten -> L${spLvl + 1}` }
              });
            }
          }
          if (typeof renderSpellTacticalModifiers === 'function') renderSpellTacticalModifiers();
          if (typeof recalculateCombatSpell === 'function') recalculateCombatSpell();
        }
      });
      Actions.register('combat:toggle-defensive-casting', (el, data, event) => {
        toggleDefensiveCastingModifier();
      });
      Actions.register('combat:roll-sr-check', (el, data, event) => {
        rollSpellResistanceCheck();
      });
      Actions.register('combat:roll-turn-undead', (el, data, event) => {
        if (typeof rollTurnUndeadCheck === 'function') {
          rollTurnUndeadCheck(data.poolId || 'undead', false);
        }
      });
      Actions.register('combat:activate-domain-power', (el, data, event) => {
        if (data.powerId && typeof activateClericDomainPower === 'function') {
          activateClericDomainPower(data.powerId);
        }
      });
      Actions.register('combat:trigger-divine-feat', (el, data, event) => {
        if (data.featKey) triggerDivineChannelingFeat(data.featKey);
      });
      Actions.register('combat:toggle-spell-cockpit-mod', (el, data, event) => {
        if (data.modId) toggleSpellCockpitModifier(data.modId, event);
      });
      Actions.register('combat:adjust-armed-heighten', (el, data, event) => {
        if (data.modId) adjustArmedHeightenLevel(data.modId, Number(data.delta || 0), event);
      });
      Actions.register('combat:confirm-spell-on-weapon', (el, data, event) => {
        if (data.weaponName !== undefined) confirmSpellCastOnWeapon(data.weaponName, data.weaponId || null);
      });
      Actions.register('combat:cast-daily-round-item', (el, data, event) => {
        if (data.encodedName) castDailyRoundItem(data.encodedName, data.slotKey || '');
      });
      Actions.register('combat:discharge-daily-round-item', (el, data, event) => {
        if (data.encodedName) dischargeDailyRoundItem(data.encodedName, data.slotKey || '');
      });
      Actions.register('combat:spend-slot-charge', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.slotKey && typeof spendSlotCharge === 'function') {
          spendSlotCharge(data.slotKey, Number(data.amount) || 1);
        }
      });
      Actions.register('combat:restore-slot-charge', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        if (data.slotKey && typeof restoreSlotCharge === 'function') {
          restoreSlotCharge(data.slotKey, Number(data.amount) || 1);
        }
      });
      Actions.register('combat:consume-cockpit-daily-item', (el, data, event) => {
        if (data.encodedName) consumeCockpitDailyItem(data.encodedName, data.slotKey || '');
      });
      Actions.register('combat:consume-cockpit-item', (el, data, event) => {
        if (data.encodedName) consumeCockpitItem(data.encodedName);
      });
      Actions.register('combat:open-companion-modal', (el, data, event) => {
        if (typeof openCompanionModal === 'function') openCompanionModal();
      });
      Actions.register('combat:select-companion', (el, data, event) => {
        if (!data || !data.compId) return;
        if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
          if (!window.CharStore.getDoc()) window.CharStore._syncExternalCharacterRef(character);
          window.CharStore.dispatch({ type: 'companion/setActive', payload: { compId: data.compId } });
        } else if (character) {
          character.activeCompanionId = data.compId;
        }
        renderCockpitCompanionCard();
        if (typeof renderCoreFeatsAndSpecialAbilities === 'function') renderCoreFeatsAndSpecialAbilities();
        if (typeof renderCompanionGearView === 'function') renderCompanionGearView();
      });
      Actions.register('combat:adjust-companion-hp', (el, data, event) => {
        if (data.delta !== undefined) adjustCompanionHp(Number(data.delta) || 0);
      });
      Actions.register('combat:roll-companion-attack', (el, data, event) => {
        if (data.atkIdx !== undefined) rollCompanionAttack(Number(data.atkIdx));
      });
      Actions.register('combat:roll-companion-full-attack', (el, data, event) => {
        rollCompanionFullAttack();
      });
      Actions.register('combat:roll-companion-tactical', (el, data, event) => {
        if (data.tactical) rollCompanionTactical(data.tactical);
      });
      Actions.register('combat:roll-companion-check', (el, data, event) => {
        const comp = typeof getActiveCombatCompanion === 'function' ? getActiveCombatCompanion() : null;
        const compName = comp?.name || 'Companion';
        const label = String((data && data.label) || 'Check');
        const kind = String((data && data.kind) || 'check');
        const bonus = Number(data && data.bonus) || 0;
        const d20 = Math.floor(Math.random() * 20) + 1;
        const total = d20 + bonus;
        const icon = kind === 'init' ? '⚡' : (kind === 'save' ? '🛡️' : '🐾');
        const formula = `1d20${bonus >= 0 ? '+' + bonus : bonus}`;
        const bd = `d20: ${d20} ${bonus >= 0 ? '+ ' + bonus : '- ' + Math.abs(bonus)}`;
        const emitCheckResult = () => {
          if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
            window.Sheet.results.publish({
              kind: kind === 'save' ? 'save' : (kind === 'skill' ? 'skill' : 'check'),
              title: `${compName} — ${label}`,
              summary: `Total ${total}`,
              total: String(total),
              isCrit: d20 === 20,
              formula,
              breakdown: bd
            });
          }
          addDiceHistoryEntry({
            icon,
            title: `${compName} ${label}`,
            formula,
            breakdown: bd,
            total,
            isCrit: d20 === 20
          });
        };
        if (window.Dice3D && typeof window.Dice3D.roll === 'function') {
          window.Dice3D.roll([{ type: 'd20', value: d20 }], emitCheckResult);
        } else {
          emitCheckResult();
        }
      });
      Actions.register('combat:open-wild-shape-modal', (el, data, event) => {
        openWildShapeModal();
      });
      Actions.register('combat:assume-wild-shape', (el, data, event) => {
        if (data && data.monsterId) assumeWildShapeForm(data.monsterId, data.monsterName || data.monsterId);
      });
      Actions.register('combat:revert-wild-shape', (el, data, event) => {
        revertWildShapeForm();
      });
      Actions.register('combat:roll-form-attack', (el, data, event) => {
        if (data && data.atkIdx !== undefined) rollWildShapeNaturalAttack(Number(data.atkIdx));
      });
      Actions.register('combat:apply-saved-profile', (el, data, event) => {
        if (data.profileId) applySavedProfile(data.profileId);
      });
      Actions.register('combat:delete-saved-profile', (el, data, event) => {
        if (data.profileId) deleteSavedProfile(data.profileId, event);
      });
      Actions.register('combat:unpin-modal-confirm', (el, data, event) => {
        if (typeof _currentPinModalUnpinAction === 'function') {
          _currentPinModalUnpinAction();
        }
      });
      Actions.register('combat:toggle-universal-pin', (el, data, event) => {
        if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        toggleUniversalPin({
          name: data.pinName || '',
          type: data.pinType || 'Item',
          action: data.pinAction || 'Standard',
          desc: data.pinDesc || '',
          badge: data.pinBadge || ''
        });
      });
      Actions.register('combat:reroll-formula', (el, data, event) => {
        if (data.formula) {
          applyFormulaTemplate(data.formula);
          rollCustomFormula();
        }
      });
      Actions.register('combat:reset-formula-templates', (el, data, event) => {
        resetFormulaTemplates();
      });
      Actions.register('combat:apply-formula-template', (el, data, event) => {
        if (data.formula !== undefined) applyFormulaTemplate(data.formula);
      });
      Actions.register('combat:delete-formula-template', (el, data, event) => {
        if (data.tplIdx !== undefined) deleteFormulaTemplate(Number(data.tplIdx));
      });
      Actions.register('combat:switch-offense-mode', (el, data, event) => {
        if (data.mode && typeof switchCombatOffenseMode === 'function') {
          switchCombatOffenseMode(data.mode);
        }
      });
      Actions.register('combat:switch-spell-cat', (el, data, event) => {
        if (data.cat && typeof switchCombatSpellCategory === 'function') {
          switchCombatSpellCategory(data.cat);
        }
      });
      Actions.register('combat:toggle-spell-reorder', (el, data, event) => {
        if (typeof toggleSpellReorderMode === 'function') toggleSpellReorderMode();
      });
      Actions.register('combat:open-save-profile-modal', (el, data, event) => {
        if (typeof openSaveProfileModal === 'function') openSaveProfileModal();
      });
      Actions.register('combat:toggle-instant-roll', (el, data, event) => syncSheetDieTileRollableCursor());
      Actions.register('combat:adjust-dice-mod', (el, data, event) => adjustDicePoolMod(Number(data?.delta) || 0, event));
      Actions.register('combat:formula-input', (el, data, event) => {
        const v = ((el && el.value) || '').trim();
        if (v !== _sheetDicePoolSyncedValue) _clearSheetDicePoolCountsOnly();
      });
      Actions.register('combat:toggle-formula-drawer', (el, data, event) => {
        const body = document.getElementById('calm-formula-drawer-body');
        if (body) setSheetFormulaDrawerOpen(body.classList.contains('hidden'), true);
      });
      Actions.register('combat:die-click', (el, data, event) => {
        if (data.sides && typeof handleDieClick === 'function') {
          handleDieClick(Number(data.sides));
        }
      });
      Actions.register('combat:reset-dice-pool', (el, data, event) => {
        if (typeof resetDicePool === 'function') resetDicePool();
      });
      Actions.register('combat:roll-dice-pool', (el, data, event) => {
        if (typeof rollDicePool === 'function') rollDicePool();
      });
      Actions.register('combat:update-dice-pool', (el, data, event) => {
        if (typeof updateDicePoolDisplay === 'function') updateDicePoolDisplay();
      });
      Actions.register('combat:roll-custom-formula', (el, data, event) => {
        if (typeof rollCustomFormula === 'function') rollCustomFormula();
      });
      Actions.register('combat:save-formula-template', (el, data, event) => {
        if (typeof saveCurrentFormulaTemplate === 'function') saveCurrentFormulaTemplate();
      });
      Actions.register('combat:toggle-formula-help', (el, data, event) => {
        const box = document.getElementById('dice-formula-help-box');
        if (box) box.classList.toggle('hidden');
      });
      Actions.register('combat:clear-dice-history', (el, data, event) => {
        if (typeof clearDiceHistory === 'function') clearDiceHistory();
      });
      Actions.register('combat:toggle-dice-color-popover', (el, data, event) => {
        if (typeof toggleDiceColorPopover === 'function') toggleDiceColorPopover(event);
      });
      Actions.register('combat:select-dice-color', (el, data, event) => {
        const color = (data && data.color) || (el && el.value) || '#851316';
        const name = (data && data.colorName) || 'Custom Color';
        if (typeof selectDiceColor === 'function') selectDiceColor(color, name);
      });
      Actions.register('combat:select-dice-material', (el, data, event) => {
        if (el && el.value && typeof selectDiceMaterial === 'function') selectDiceMaterial(el.value);
      });
      Actions.register('combat:select-dice-edge-color', (el, data, event) => {
        if (el && el.value && window.Dice3D && typeof window.Dice3D.setEdgeColor === 'function') {
          window.Dice3D.setEdgeColor(el.value);
          syncDiceCustomPopoverUI();
          const cfg = typeof window.Dice3D.getConfig === 'function' ? window.Dice3D.getConfig() : null;
          updateDiceColorUI((cfg && cfg.bodyColor) || '#851316');
        }
      });
      Actions.register('combat:select-dice-text-color', (el, data, event) => {
        if (el && el.value && window.Dice3D && typeof window.Dice3D.setTextColor === 'function') {
          window.Dice3D.setTextColor(el.value);
          syncDiceCustomPopoverUI();
          const cfg = typeof window.Dice3D.getConfig === 'function' ? window.Dice3D.getConfig() : null;
          updateDiceColorUI((cfg && cfg.bodyColor) || '#851316');
        }
      });
      Actions.register('combat:select-dice-swirl-color', (el, data, event) => {
        if (el && el.value && window.Dice3D && typeof window.Dice3D.setSwirlColor === 'function') {
          window.Dice3D.setSwirlColor(el.value);
          syncDiceCustomPopoverUI();
        }
      });
      Actions.register('combat:toggle-dice-material-menu', (el, data, event) => {
        bindDiceMaterialDismiss();
        const menu = document.getElementById('calm-dice-material-menu');
        const btn = document.getElementById('calm-dice-material-btn');
        if (!menu) return;
        const willShow = menu.hasAttribute('hidden');
        if (willShow) menu.removeAttribute('hidden');
        else menu.setAttribute('hidden', '');
        if (btn) btn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
      });
      Actions.register('combat:pick-dice-material', (el, data, event) => {
        const mat = data && data.material;
        if (mat && typeof selectDiceMaterial === 'function') selectDiceMaterial(mat);
        closeDiceMaterialMenu();
      });
      Actions.register('combat:dice-color-role', (el, data, event) => {
        const role = data && data.role;
        if (role && ['body', 'edge', 'text', 'swirl'].includes(role)) {
          if (_diceHexPanelOpen && _activeDiceColorRole === role) {
            _diceHexPanelOpen = false;
          } else {
            _activeDiceColorRole = role;
            _diceHexPanelOpen = true;
          }
          syncDiceCustomPopoverUI();
        }
      });
      Actions.register('combat:dice-picker-tab', (el, data, event) => {
        const tab = data && data.tab;
        if (tab === 'standard' || tab === 'custom') {
          _diceHexTab = tab;
          syncDiceCustomPopoverUI();
        }
      });
      Actions.register('combat:close-dice-hex-panel', (el, data, event) => {
        _diceHexPanelOpen = false;
        syncDiceCustomPopoverUI();
      });
      Actions.register('combat:dice-custom-color-input', (el, data, event) => {
        if (el && el.value) _applyRoleColorValue(el.value);
      });
      Actions.register('combat:apply-dice-custom-hex', (el, data, event) => {
        const inp = document.getElementById('calm-dice-hex-input');
        let val = inp ? String(inp.value || '').trim() : '';
        if (val && !val.startsWith('#')) val = `#${val}`;
        if (!_applyRoleColorValue(val) && typeof showToast === 'function') {
          showToast('Enter a valid hex color (e.g. #851316).', 'error');
        }
      });
      Actions.register('combat:pick-dice-palette-color', (el, data, event) => {
        const color = (data && data.color) || (el && el.getAttribute && el.getAttribute('data-color')) || '#851316';
        _applyRoleColorValue(color);
      });
      Actions.register('combat:custom-formula-keydown', (el, data, event) => {
        if (event && event.key === 'Enter' && !event.shiftKey) {
          event.preventDefault();
          const v = ((el && el.value) || '').trim();
          if (v && v === _sheetDicePoolSyncedValue) rollDicePool();
          else rollCustomFormula();
        }
      });
      Actions.register('combat:next-round', (el, data, event) => {
        if (typeof advanceCombatRound === 'function') advanceCombatRound();
        else if (typeof window.advanceNextRound === 'function') window.advanceNextRound();
      });
      // Sprint E6 Actions (Timers, Morning Routines, Spell Matrix, Contingencies)
      Actions.register('e6:open-timer-modal', () => openAddCombatTimerModal());
      Actions.register('e6:open-routine-modal', () => openAddMorningRoutineModal());
      Actions.register('e6:open-matrix-modal', () => openSpellMatrixModal());
      Actions.register('e6:open-load-matrix-modal', () => openLoadMatrixSpellModal());
      Actions.register('e6:open-contingency-modal', () => openAddContingencyModal());
      Actions.register('e6:remove-timer', (el, data) => {
        if (!data || !data.timerId) return;
        CharStore.dispatch({ type: 'combat/removeTimer', payload: { id: data.timerId }, meta: { label: 'Remove Timer' } });
        renderAll({ skipRecompute: true });
      });
      Actions.register('e6:trigger-timer', (el, data) => {
        if (!data || !data.timerId) return;
        const timer = (character?.combatTimers || []).find(t => t && t.id === data.timerId);
        if (!timer) return;
        const finalize = (rollRes) => {
          CharStore.dispatch({
            type: 'combat/triggerTimer',
            payload: { id: timer.id, removeOnTrigger: timer.kind === 'delayed' },
            meta: { label: `Trigger Timer: ${timer.name}` }
          });
          renderAll({ skipRecompute: true });
          const rollPart = rollRes && rollRes.rollDesc ? `Roll: ${rollRes.rollDesc}` : (timer.formula || 'Effect triggered');
          showDiceTopToast({
            icon: timer.kind === 'delayed' ? '💥' : '⚡',
            title: `${UI.escapeHtml(timer.name)}${timer.kind === 'delayed' ? ' Detonated!' : ' Triggered!'}`,
            breakdown: `${UI.escapeHtml(rollPart)}${timer.damageType ? ' ' + UI.escapeHtml(timer.damageType) : ''}${timer.dc ? ` • Save DC ${timer.dc}` : ''}`,
            total: rollRes && rollRes.total ? String(rollRes.total) : 'Triggered'
          });
        };
        if (timer.formula && /\d*d\d+/i.test(timer.formula)) {
          rollDiceFormulaWith3D(timer.formula, finalize);
        } else {
          finalize(rollDiceFormulaSimple(timer.formula));
        }
      });
      Actions.register('e6:toggle-routine', (el, data) => {
        if (!data || !data.routineId) return;
        const r = (character?.spellcasting?.routines || []).find(x => x && x.id === data.routineId);
        if (!r) return;
        CharStore.dispatch({
          type: 'spells/updateRoutine',
          payload: { id: r.id, enabled: r.enabled === false },
          meta: { label: `Toggle Routine: ${r.spellName}` }
        });
        renderAll({ skipRecompute: true });
        if (window.Sheet && window.Sheet.prep && typeof window.Sheet.prep.refreshRoutinesPopover === 'function') {
          window.Sheet.prep.refreshRoutinesPopover();
        }
      });
      Actions.register('e6:remove-routine', (el, data) => {
        if (!data || !data.routineId) return;
        CharStore.dispatch({ type: 'spells/removeRoutine', payload: { id: data.routineId }, meta: { label: 'Remove Routine' } });
        renderAll({ skipRecompute: true });
        if (window.Sheet && window.Sheet.prep && typeof window.Sheet.prep.refreshRoutinesPopover === 'function') {
          window.Sheet.prep.refreshRoutinesPopover();
        }
      });
      Actions.register('e6:run-morning-routine', () => {
        const spellLookup = {};
        (character?.spellcasting?.routines || []).forEach(r => {
          if (!r || r.enabled === false) return;
          const found = (typeof RuleEngine !== 'undefined' && RuleEngine.getMasterDbEntry)
            ? (RuleEngine.getMasterDbEntry({ id: r.spellId, name: r.spellName }, 'Spell') || RuleEngine.getMasterDbEntry({ id: r.spellId, name: r.spellName }, 'Power'))
            : null;
          if (found) spellLookup[r.id] = found;
        });
        CharStore.dispatch({ type: 'spells/runMorningRoutine', payload: { spellLookup }, meta: { label: 'Run Morning Routine' } });
        const out = CharStore.getLastOutcome ? CharStore.getLastOutcome() : {};
        renderAll({ skipRecompute: true });
        const parts = [];
        if (Array.isArray(out.cast) && out.cast.length > 0) parts.push(`Cast: ${out.cast.map(c => UI.escapeHtml(c.name)).join(', ')}`);
        if (Array.isArray(out.skipped) && out.skipped.length > 0) parts.push(`Skipped: ${out.skipped.map(s => `${UI.escapeHtml(s.name)} (${UI.escapeHtml(s.reason)})`).join(', ')}`);
        showDiceTopToast({
          icon: '☀️',
          title: 'Morning Routine Complete',
          breakdown: parts.join(' • ') || 'No enabled routines.',
          total: `${(out.cast || []).length} Cast`
        });
      });
      Actions.register('e6:toggle-matrix-seq', (el, data) => {
        const mat = character?.spellcasting?.matrix;
        if (!mat || !data || !data.entryId) return;
        const cur = Array.isArray(mat.sequenceIds) ? mat.sequenceIds.slice() : [];
        const idx = cur.indexOf(data.entryId);
        if (idx >= 0) cur.splice(idx, 1);
        else if (cur.length < 2) cur.push(data.entryId);
        else { cur.shift(); cur.push(data.entryId); }
        CharStore.dispatch({ type: 'spells/setMatrixSequence', payload: { ids: cur }, meta: { label: 'Update Matrix Sequence' } });
        renderAll({ skipRecompute: true });
      });
      Actions.register('e6:release-matrix-spell', (el, data) => {
        if (!data || !data.entryId) return;
        CharStore.dispatch({ type: 'spells/releaseMatrix', payload: { entryId: data.entryId }, meta: { label: 'Release Matrix Spell' } });
        const out = CharStore.getLastOutcome ? CharStore.getLastOutcome() : null;
        if (!out || out.status !== 'matrix_released') {
          showDiceTopToast({ icon: '⚠️', title: 'Matrix Release Blocked', breakdown: (out && out.detail) || 'Swift action unavailable.', total: 'Blocked' });
          return;
        }
        renderAll({ skipRecompute: true });
        (out.released || []).forEach(sp => executeMatrixOrContingencySpellEffect(sp, 'Spell Matrix (Swift Action)'));
      });
      Actions.register('e6:release-matrix-seq', () => {
        CharStore.dispatch({ type: 'spells/releaseMatrix', payload: { releaseSequence: true }, meta: { label: 'Release Matrix Sequence' } });
        const out = CharStore.getLastOutcome ? CharStore.getLastOutcome() : null;
        if (!out || out.status !== 'matrix_released') {
          showDiceTopToast({ icon: '⚠️', title: 'Sequence Release Blocked', breakdown: (out && out.detail) || 'Swift action unavailable.', total: 'Blocked' });
          return;
        }
        renderAll({ skipRecompute: true });
        (out.released || []).forEach(sp => executeMatrixOrContingencySpellEffect(sp, 'Spell Matrix Sequence (Swift)'));
      });
      Actions.register('e6:edit-matrix-trigger', () => {
        const mat = character?.spellcasting?.matrix;
        if (!mat || !mat.allowAutoTrigger || typeof DnDUI === 'undefined' || typeof DnDUI.prompt !== 'function') return;
        DnDUI.prompt(
          'Specify trigger condition (must affect you, as Contingency):',
          mat.autoTriggerText || '',
          { title: 'Greater Spell Matrix Auto-Trigger' }
        ).then(val => {
          if (val === null || val === undefined) return;
          CharStore.dispatch({ type: 'spells/setMatrixTrigger', payload: { triggerText: val }, meta: { label: 'Set Matrix Auto-Trigger' } });
          renderAll({ skipRecompute: true });
        });
      });
      Actions.register('e6:fire-matrix-trigger', () => {
        const mat = character?.spellcasting?.matrix;
        if (!mat || !mat.allowAutoTrigger) return;
        const useSeq = Array.isArray(mat.sequenceIds) && mat.sequenceIds.length === 2;
        const firstActive = (mat.storedSpells || []).find(s => s && !s.released);
        if (!useSeq && !firstActive) return;
        CharStore.dispatch({
          type: 'spells/releaseMatrix',
          payload: useSeq ? { releaseSequence: true, isAutoTrigger: true } : { entryId: firstActive.id, isAutoTrigger: true },
          meta: { label: 'Fire Greater Matrix Trigger' }
        });
        const out = CharStore.getLastOutcome ? CharStore.getLastOutcome() : null;
        if (out && out.status === 'matrix_released') {
          renderAll({ skipRecompute: true });
          (out.released || []).forEach(sp => executeMatrixOrContingencySpellEffect(sp, 'Greater Spell Matrix (Auto-Trigger)'));
        }
      });
      Actions.register('e6:dismiss-matrix', () => {
        CharStore.dispatch({ type: 'spells/dismissMatrix', meta: { label: 'Dismiss Spell Matrix' } });
        renderAll({ skipRecompute: true });
        showDiceTopToast({ icon: '🔷', title: 'Spell Matrix Dismissed', breakdown: 'Matrix ended — backlash HP lock released.', total: 'Dismissed' });
      });
      Actions.register('e6:trigger-contingency', (el, data) => {
        if (!data || !data.ctgId) return;
        CharStore.dispatch({ type: 'spells/triggerContingency', payload: { id: data.ctgId }, meta: { label: 'Trigger Contingency' } });
        const out = CharStore.getLastOutcome ? CharStore.getLastOutcome() : null;
        if (out && out.status === 'contingency_triggered' && out.entry) {
          renderAll({ skipRecompute: true });
          executeMatrixOrContingencySpellEffect(out.entry, `Contingency Triggered (No Action — "${out.entry.triggerText || ''}")`);
        }
      });
      Actions.register('e6:remove-contingency', (el, data) => {
        if (!data || !data.ctgId) return;
        CharStore.dispatch({ type: 'spells/removeContingency', payload: { id: data.ctgId }, meta: { label: 'Remove Contingency' } });
        renderAll({ skipRecompute: true });
      });
      Actions.register('combat:toggle-action', (el, data, event) => {
        if (data && data.actionKey && typeof window.toggleActionEconomy === 'function') {
          window.toggleActionEconomy(data.actionKey);
        }
      });
      Actions.register('combat:toggle-panel', (el, data, event) => {
        if (data && data.panel && typeof toggleCockpitPanel === 'function') {
          toggleCockpitPanel(data.panel);
        }
      });
      Actions.register('combat:toggle-weapon-sets-editor', (el, data, event) => {
        if (typeof toggleWeaponSetsEditor === 'function') {
          const openArg = data && data.open === 'false' ? false : (data && data.open === 'true' ? true : undefined);
          toggleWeaponSetsEditor(openArg);
        }
      });
      Actions.register('combat:save-weapon-set', (el, data, event) => {
        if (data && data.setNum !== undefined && typeof saveWeaponSetConfig === 'function') {
          saveWeaponSetConfig(Number(data.setNum));
        }
      });
      Actions.register('combat:weapon-change', (el, data, event) => {
        if (typeof onWeaponChange === 'function') onWeaponChange();
      });
      Actions.register('combat:recalc-offense', (el, data, event) => {
        if (el && el.id === 'power-attack-val' && typeof CharStore !== 'undefined' && CharStore.dispatch) {
          CharStore.dispatch({
            type: 'combat/adjustPowerAttack',
            payload: { value: parseInt(el.value, 10) || 0 },
            label: 'Set Power Attack',
            meta: { label: 'Set Power Attack', cloudSync: false }
          });
          el.value = Number(character.tactical?.powerAttack) || 0;
        }
        if (typeof recalculateOffense === 'function') recalculateOffense();
      });
      Actions.register('combat:offhand-change', (el, data, event) => {
        if (typeof onOffHandChange === 'function') onOffHandChange();
      });
      Actions.register('combat:toggle-melee-reorder', (el, data, event) => {
        if (typeof toggleMeleeReorderMode === 'function') toggleMeleeReorderMode();
      });
      Actions.register('combat:power-attack', (el, data, event) => {
        if (data && data.toggle === 'true' && typeof adjustPowerAttack === 'function') {
          adjustPowerAttack(undefined, { toggle: true });
        } else if (data && data.delta !== undefined && typeof adjustPowerAttack === 'function') {
          adjustPowerAttack(Number(data.delta));
        }
      });
      Actions.register('combat:deadly-aim', (el, data, event) => {
        if (typeof adjustDeadlyAim === 'function') {
          adjustDeadlyAim({ toggle: true });
        }
      });
      Actions.register('combat:toggle-expand-melee-mods', (el, data, event) => {
        if (typeof toggleExpandModifiersGrid === 'function') toggleExpandModifiersGrid();
      });
      Actions.register('combat:toggle-ranged-reorder', (el, data, event) => {
        if (typeof toggleRangedReorderMode === 'function') toggleRangedReorderMode();
      });
      Actions.register('combat:ranged-arrow-change', (el, data, event) => {
        if (typeof onRangedArrowChange === 'function') onRangedArrowChange();
      });
      Actions.register('combat:toggle-expand-ranged-mods', (el, data, event) => {
        if (typeof toggleExpandRangedModifiersGrid === 'function') toggleExpandRangedModifiersGrid();
      });
      Actions.register('combat:initiate-spell-cast', (el, data, event) => {
        if (typeof initiateCombatSpellCast === 'function') initiateCombatSpellCast();
      });
      Actions.register('combat:toggle-spell-mods-expand', (el, data, event) => {
        if (typeof toggleSpellModifiersGridExpanded === 'function') toggleSpellModifiersGridExpanded();
      });
      Actions.register('combat:spell-select-change', (el, data, event) => {
        if (typeof onCombatSpellChange === 'function') onCombatSpellChange();
      });
      Actions.register('combat:open-add-buff', (el, data, event) => {
        if (typeof window.openAddBuffModal === 'function') window.openAddBuffModal();
      });
      Actions.register('combat:shield-block-reaction', (el, data, event) => {
        if (typeof triggerShieldBlockReaction === 'function') triggerShieldBlockReaction();
      });
      Actions.register('combat:roll-aoo', (el, data, event) => {
        if (typeof rollAttackOfOpportunity === 'function') rollAttackOfOpportunity();
      });
      Actions.register('combat:roll-skill', (el, data, event) => {
        if (data && data.skillName && typeof rollCombatSkill === 'function') {
          rollCombatSkill(data.skillName);
        }
      });
      Actions.register('combat:toggle-expand-combat-skills', (el, data, event) => {
        if (typeof toggleExpandCombatSkills === 'function') toggleExpandCombatSkills();
      });
      Actions.register('combat:combat-expertise', (el, data, event) => {
        if (data && data.toggle === 'true' && typeof adjustCombatExpertise === 'function') {
          adjustCombatExpertise(undefined, { toggle: true });
        } else if (data && data.delta !== undefined && typeof adjustCombatExpertise === 'function') {
          adjustCombatExpertise(Number(data.delta));
        }
      });
      Actions.register('combat:toggle-expand-defense-grid', (el, data, event) => {
        if (typeof toggleExpandDefenseGrid === 'function') toggleExpandDefenseGrid();
      });
    }

    if (window.CalmModals && typeof window.CalmModals.registerBridge === 'function') {
      window.CalmModals.registerBridge('combat', {
        getActiveFormView: () => getCombatActiveFormView(),
        assumeWildShape: (monsterId, monsterName) => assumeWildShapeForm(monsterId, monsterName),
        getAvailableSpellSlotSources: (onlyActive) => getAvailableSpellSlotSources(onlyActive),
        getSpellsKnownQuota: (lvl) => getSpellsKnownQuota(lvl),
        getInitiatorInfo: () => getInitiatorInfo(),
        getCurrentModalSlotSource: () => window.currentSpellSlotsModalSource || 'spontaneous',
        switchModalSlotSource: (k) => switchModalSlotSource(k),
        getProfilePreview: () => {
          const currentMode = window._combatOffenseMode || 'melee';
          const isRanged = currentMode === 'ranged';
          const activeMods = (character?.tacticalRiders || []).filter(m => m && m.active);
          if (!isRanged) {
            const pa = Number(character?.tactical?.powerAttack) || 0;
            const fl = !!(character?.tactical?.flanking);
            const ch = !!(character?.tactical?.charge);
            const hg = character?.tactical?.higherGround ?? false;
            const summary = buildProfileSummary(pa, fl, ch, hg, activeMods);
            const wepObj = (character?.weapons || []).find(w => w && w.name === character.activeWeapon);
            const grip = wepObj?.grip || '1-Hand';
            return {
              mode: 'melee',
              isRanged: false,
              weapon: character?.activeWeapon || 'Unarmed Strike',
              grip,
              summary
            };
          }
          const t = character?.tactical || {};
          const rangedParts = [];
          if (t.pointBlank || t.pointBlankShot) rangedParts.push('Point Blank (+1/+1)');
          if (t.rapidShot) rangedParts.push('Rapid Shot (+1 Shot/-2 Atk)');
          if (t.manyshot) rangedParts.push('Manyshot');
          if (t.preciseShot) rangedParts.push('Precise Shot');
          if (t.farShot) rangedParts.push('Far Shot');
          activeMods.forEach(m => rangedParts.push(getRiderRollBlock(m).dice || m.name));
          return {
            mode: 'ranged',
            isRanged: true,
            weapon: character?.activeWeapon || 'Ranged Weapon',
            grip: 'Ranged',
            summary: rangedParts.join(', ') || 'Base Shot'
          };
        },
        saveCurrentProfile: (rawName) => {
          if (!character) return false;
          const currentMode = window._combatOffenseMode || 'melee';
          const isRanged = currentMode === 'ranged';
          const name = String(rawName || '').trim() || `${isRanged ? 'Ranged' : 'Melee'} Profile ` + ((character.tactical?.savedProfiles?.length || 0) + 1);
          if (!character.tactical) character.tactical = {};
          if (!Array.isArray(character.tactical.savedProfiles)) character.tactical.savedProfiles = [];
          const newProf = {
            id: 'prof_' + Date.now(),
            name,
            mode: currentMode,
            weapon: character.activeWeapon || (isRanged ? 'Ranged Weapon' : 'Unarmed Strike')
          };
          const activeMods = (character.tacticalRiders || []).filter(m => m && m.active);
          if (!isRanged) {
            const pa = Number(character.tactical?.powerAttack) || 0;
            const fl = !!(character.tactical?.flanking);
            const ch = !!(character.tactical?.charge);
            const hg = character.tactical?.higherGround ?? false;
            newProf.powerAttack = pa;
            newProf.flanking = fl;
            newProf.charge = ch;
            newProf.higherGround = hg;
            newProf.tacticalRiders = activeMods.map(m => m.name);
            newProf.summary = buildProfileSummary(pa, fl, ch, hg, activeMods);
          } else {
            const t = character.tactical || {};
            const pbsActive = Boolean(t.pointBlankShot ?? t.pointBlank);
            newProf.rangedMods = {
              pointBlankShot: pbsActive,
              pointBlank: pbsActive,
              rapidShot: !!t.rapidShot,
              manyshot: !!t.manyshot,
              preciseShot: !!t.preciseShot,
              farShot: !!t.farShot
            };
            newProf.tacticalRiders = activeMods.map(m => m.name);
            const rangedParts = [];
            if (pbsActive) rangedParts.push('Point Blank (+1/+1)');
            if (t.rapidShot) rangedParts.push('Rapid Shot');
            if (t.manyshot) rangedParts.push('Manyshot');
            if (t.preciseShot) rangedParts.push('Precise Shot');
            if (t.farShot) rangedParts.push('Far Shot');
            activeMods.forEach(m => rangedParts.push(getRiderRollBlock(m).dice || m.name));
            newProf.summary = rangedParts.join(', ') || 'Base Shot';
          }
          let usedStore = false;
          if (window.CharStore && typeof window.CharStore.dispatch === 'function') {
            if (!window.CharStore.getDoc()) window.CharStore._syncExternalCharacterRef(character);
            window.CharStore.dispatch({
              type: 'doc/mutate',
              payload: (d) => {
                if (!d.tactical) d.tactical = {};
                if (!Array.isArray(d.tactical.savedProfiles)) d.tactical.savedProfiles = [];
                d.tactical.savedProfiles.push(newProf);
              },
              meta: { label: `Save Combat Profile (${name})` }
            });
            const nextDoc = window.CharStore.getDoc();
            if (nextDoc) character = nextDoc;
            usedStore = true;
          } else {
            character.tactical.savedProfiles.push(newProf);
          }
          if (!usedStore) saveStateToStorage(true);
          if (window.Sheet && window.Sheet.play && typeof window.Sheet.play.scheduleRender === 'function') {
            window.Sheet.play.scheduleRender({ dirty: ['offense'] });
          }
          showDiceTopToast({
            icon: '💾',
            title: 'Profile Saved',
            breakdown: `"${name}" (${isRanged ? 'Ranged' : 'Melee'}) profile saved successfully.`,
            total: 'Saved'
          });
          return true;
        },
        confirmSpellOnWeapon: (weaponName, weaponId) => {
          initiateCombatSpellCast(weaponName, weaponId || null);
        },
        getDefenseDynamicModes,
        toggleResultSituationalCondition,
        getE6Helpers: () => ({
          getCharacterSpellOptionsForE6,
          getSavedSpellPreset,
          rollDiceFormulaWith3D,
          renderAll,
          showToast,
          showDiceTopToast
        })
      });
    }



