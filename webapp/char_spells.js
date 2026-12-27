/**
 * Joyful-Fermi D&D 3.5e — 9-Discipline Spellcasting, Tome of Battle, 5 Subsystems & Rule Crafter Hooks
 */
    // ====================================================
    // 9-DISCIPLINE TREE ARCHITECTURE & SPELLS COCKPIT
    // 1. Spontaneous | 2. Prepared | 3. Divine | 4. Martial
    // 5. Psionics | 6. Incarnum | 7. Pact Magic | 8. Shadow Magic | 9. Truenaming
    // ====================================================
    window._currentMagicDiscipline = window._currentMagicDiscipline || 'spontaneous';
    window._currentSpellsSubtab = window._currentSpellsSubtab || 'spells';
    window._spellCurrentFilterLevel = window._spellCurrentFilterLevel || 'all';
    window._currentSpellPickerType = window._currentSpellPickerType || 'Spell';

    let _disciplineDrawerOpen = false;
    let _subsysPickerState = null;

    const MAGIC_DISCIPLINES_META = [
      { key: 'spontaneous', icon: '🔮', label: 'Spontaneous', activeClass: 'disc-tab-spontaneous disc-tab-active', idleClass: 'disc-tab-spontaneous', badgeActive: 'bg-purple-950 text-purple-200 border-purple-700', badgeIdle: 'bg-slate-900 text-slate-400 border-slate-700' },
      { key: 'prepared', icon: '📖', label: 'Prepared', activeClass: 'disc-tab-prepared disc-tab-active', idleClass: 'disc-tab-prepared', badgeActive: 'bg-sky-950 text-sky-200 border-sky-700', badgeIdle: 'bg-slate-900 text-slate-400 border-slate-700' },
      { key: 'divine', icon: '✨', label: 'Divine Prayer', activeClass: 'disc-tab-divine disc-tab-active', idleClass: 'disc-tab-divine', badgeActive: 'bg-amber-950 text-amber-200 border-amber-700', badgeIdle: 'bg-slate-900 text-slate-400 border-slate-700' },
      { key: 'martial', icon: '⚔️', label: 'Martial Maneuvers', activeClass: 'disc-tab-martial disc-tab-active', idleClass: 'disc-tab-martial', badgeActive: 'bg-rose-950 text-rose-200 border-rose-700', badgeIdle: 'bg-slate-900 text-slate-400 border-slate-700' },
      { key: 'psionics', icon: '🧠', label: 'Psionics', activeClass: 'disc-tab-psionics disc-tab-active', idleClass: 'disc-tab-psionics', badgeActive: 'bg-cyan-950 text-cyan-200 border-cyan-700', badgeIdle: 'bg-slate-900 text-slate-400 border-slate-700' },
      { key: 'incarnum', icon: '💠', label: 'Soulmelds', activeClass: 'disc-tab-incarnum disc-tab-active', idleClass: 'disc-tab-incarnum', badgeActive: 'bg-emerald-950 text-emerald-200 border-emerald-700', badgeIdle: 'bg-slate-900 text-slate-400 border-slate-700' },
      { key: 'pact', icon: '🕯️', label: 'Pact Magic', activeClass: 'disc-tab-pact disc-tab-active', idleClass: 'disc-tab-pact', badgeActive: 'bg-purple-950 text-purple-200 border-purple-700', badgeIdle: 'bg-slate-900 text-slate-400 border-slate-700' },
      { key: 'shadow', icon: '🌑', label: 'Shadow Mysteries', activeClass: 'disc-tab-shadow disc-tab-active', idleClass: 'disc-tab-shadow', badgeActive: 'bg-indigo-950 text-indigo-200 border-indigo-700', badgeIdle: 'bg-slate-900 text-slate-400 border-slate-700' },
      { key: 'truenaming', icon: '📜', label: 'Truenaming', activeClass: 'disc-tab-truenaming disc-tab-active', idleClass: 'disc-tab-truenaming', badgeActive: 'bg-teal-950 text-teal-200 border-teal-700', badgeIdle: 'bg-slate-900 text-slate-400 border-slate-700' }
    ];

    const SUBSYSTEM_CLASS_MAP = {
      psionics: ['psion', 'psychic warrior', 'wilder', 'soulknife', 'lurk', 'ardent', 'divine mind', 'erudite', 'cerebremancer', 'elocater', 'metamind', 'psion uncarnate', 'psionic fist', 'pyrokineticist', 'slayer', 'thrallherd', 'war mind', 'anarchic initiate', 'ebon saint', 'flayerspawn psychic', 'illumine soul', 'soulbow', 'storm disciple', 'zerth cenobite'],
      incarnum: ['incarnate', 'soulborn', 'totemist', 'ironsoul forgemaster', 'necrocarnate', 'sapphire hierarch', 'soulcaster', 'totem rager', 'umbral disciple', 'witchborn binder', 'spinemeld warrior', 'incandescent champion', 'indigo trickster'],
      pact: ['binder', 'anima mage', 'knight of the sacred seal', 'tenebrous apostate', 'scion of dantrag', 'witch slayer'],
      shadow: ['shadowcaster', 'noctumancer', 'shadowblade', 'child of night', 'master of shadow'],
      truenaming: ['truenamer', 'bereft', 'brimstone speaker', 'fiendbinder', 'acolyte of the ego', 'disciple of the word']
    };

    const SUBSYSTEM_FEAT_MAP = {
      psionics: ['wild talent', 'hidden talent', 'psionic talent'],
      incarnum: ['shape soulmeld', 'open least chakra', 'open lesser chakra', 'open greater chakra', 'bonus essentia'],
      pact: ['bind vestige', 'improved bind vestige', 'practiced binder'],
      shadow: ['shadow cast', 'nocturnal caster', 'favored mystery'],
      truenaming: ['minor utterance of the evolving mind', 'utterance of the evolving mind', 'truespeak training']
    };

    function getCharacterSheetSnapshot() {
      const store = syncSpellsStore();
      if (store && typeof store.getSheet === 'function') {
        const sheet = store.getSheet();
        if (sheet) return sheet;
      }
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.deriveSheet === 'function' && typeof character !== 'undefined' && character) {
        return RuleEngine.deriveSheet(character, { masterDb: (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) ? masterDb : [] });
      }
      return null;
    }

    function collectCharacterClassAndFeatNames(char = character) {
      const classNames = [];
      const featNames = [];
      if (!char) return { classNames, featNames };
      const pushClass = (val) => {
        const s = String(val || '').toLowerCase().trim();
        if (s) classNames.push(s);
      };
      const pushFeat = (f) => {
        const s = String(typeof f === 'string' ? f : (f?.name || '')).toLowerCase().trim();
        if (s) featNames.push(s);
      };
      if (Array.isArray(char.levelProgression)) {
        char.levelProgression.filter(p => p && p.active !== false).forEach(p => {
          pushClass(p.className || p.class || p.name);
          if (Array.isArray(p.feats)) p.feats.forEach(pushFeat);
        });
      }
      if (Array.isArray(char.classes)) {
        char.classes.forEach(c => pushClass(typeof c === 'string' ? c : (c?.name || c?.className || c?.class)));
      } else if (typeof char.classes === 'string' && char.classes.trim()) {
        char.classes.split(/[\/,]/).forEach(pushClass);
      }
      if (typeof char.class === 'string' && char.class.trim()) pushClass(char.class);
      if (Array.isArray(char.classProgression)) {
        char.classProgression.forEach(cp => pushClass(cp?.className || cp?.name || cp?.class));
      }
      if (Array.isArray(char.feats)) char.feats.forEach(pushFeat);
      return { classNames, featNames };
    }

    function computeLocalTotalLevel(char = character) {
      if (!char) return 0;
      if (Array.isArray(char.levelProgression) && char.levelProgression.length > 0) {
        const activeRows = char.levelProgression.filter(p => p && p.active !== false && String(p.className || p.class || p.name || '').trim() !== '');
        if (activeRows.length > 0) return activeRows.length;
      }
      if (Array.isArray(char.classes) && char.classes.length > 0) {
        const sum = char.classes.reduce((acc, c) => acc + (typeof c === 'object' ? (Number(c?.level) || 1) : 1), 0);
        if (sum > 0) return sum;
      }
      if (typeof char.classes === 'string' && char.classes.trim() && !/no class/i.test(char.classes)) {
        const nums = [...char.classes.matchAll(/(\d+)/g)].map(m => Number(m[1]) || 0);
        if (nums.length > 0) return nums.reduce((a, b) => a + b, 0);
        return 1;
      }
      return Math.max(0, Number(char.level) || 0);
    }

    function syncSpellsStore() {
      const store = typeof window !== 'undefined' ? window.CharStore : null;
      if (store && typeof store.getDoc === 'function') {
        if (typeof character !== 'undefined' && character && store.getDoc() !== character && typeof store._syncExternalCharacterRef === 'function') {
          store._syncExternalCharacterRef(character);
        }
        return store;
      }
      return null;
    }

    function getSpellsView() {
      const store = syncSpellsStore();
      if (store && typeof store.getSheet === 'function') {
        const sheet = store.getSheet();
        if (sheet && sheet.spells && sheet.spells.casterStatsView) {
          return sheet.spells;
        }
      }
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.deriveSpellsView === 'function' && typeof character !== 'undefined' && character) {
        return RuleEngine.deriveSpellsView(character, (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) ? masterDb : []);
      }
      return null;
    }

    function countCharacterMartialFeats(char = character) {
      let martialStudyCount = 0;
      let martialStanceCount = 0;
      if (!char) return { martialStudyCount, martialStanceCount };
      const allFeatStrings = [];
      if (Array.isArray(char.feats)) {
        char.feats.forEach(f => allFeatStrings.push(typeof f === 'string' ? f : (f?.name || '')));
      }
      if (Array.isArray(char.levelProgression)) {
        char.levelProgression.filter(p => p && p.active !== false).forEach(p => {
          (p.feats || []).forEach(f => allFeatStrings.push(typeof f === 'string' ? f : (f?.name || '')));
        });
      }
      const seenStudy = new Set();
      const seenStance = new Set();
      allFeatStrings.forEach((raw, idx) => {
        const low = String(raw || '').toLowerCase();
        if (low.includes('martial study')) seenStudy.add(raw + ':' + idx);
        if (low.includes('martial stance')) seenStance.add(raw + ':' + idx);
      });
      // Deduplicate between top-level char.feats and levelProgression
      const progFeats = [];
      if (Array.isArray(char.levelProgression)) {
        char.levelProgression.filter(p => p && p.active !== false).forEach(p => {
          (p.feats || []).forEach(f => progFeats.push(String(typeof f === 'string' ? f : (f?.name || '')).toLowerCase()));
        });
      }
      if (progFeats.length > 0) {
        martialStudyCount = progFeats.filter(f => f.includes('martial study')).length;
        martialStanceCount = progFeats.filter(f => f.includes('martial stance')).length;
      } else {
        const topFeats = (char.feats || []).map(f => String(typeof f === 'string' ? f : (f?.name || '')).toLowerCase());
        martialStudyCount = topFeats.filter(f => f.includes('martial study')).length;
        martialStanceCount = topFeats.filter(f => f.includes('martial stance')).length;
      }
      return { martialStudyCount, martialStanceCount };
    }

    function checkCharacterMagicClasses() {
      const classNames = [];
      if (Array.isArray(character?.classes)) {
        character.classes.forEach(c => {
          if (c && c.name) classNames.push(String(c.name).toLowerCase().trim());
        });
      }
      if (typeof character?.classes === 'string' && character.classes) {
        classNames.push(character.classes.toLowerCase().trim());
      }
      if (typeof character?.class === 'string' && character.class) {
        classNames.push(character.class.toLowerCase().trim());
      }
      if (Array.isArray(character?.classProgression)) {
        character.classProgression.forEach(cp => {
          if (cp && cp.className) classNames.push(String(cp.className).toLowerCase().trim());
        });
      }
      if (Array.isArray(character?.levelProgression)) {
        character.levelProgression.forEach(lp => {
          if (lp && lp.className) classNames.push(String(lp.className).toLowerCase().trim());
        });
      }
      if (classNames.length === 0 && character?.spellcasting?.primaryClass) {
        classNames.push(String(character.spellcasting.primaryClass).toLowerCase().trim());
      }
      if (character?.isNpc && character?.spellcasting && (character.spellcasting.cl > 0 || (character.spellcasting.slots && character.spellcasting.slots.length > 0) || (character.spellcasting.knownSpells && character.spellcasting.knownSpells.length > 0) || (character.spells && character.spells.length > 0))) {
        const prim = (character.spellcasting.primaryClass || 'sorcerer').toLowerCase();
        classNames.push(prim);
      }
      
      const hasSpontaneousSlots = (character?.isNpc && Array.isArray(character?.spellcasting?.slots) && character.spellcasting.slots.some(s => (Number(s.daily) || 0) > 0))
        || (Array.isArray(character?.spellcasting?.slots) && character.spellcasting.slots.some(s => (Number(s.dmBonus) || 0) > 0))
        || (Array.isArray(character?.spellcasting?.knownSpells) && character.spellcasting.knownSpells.length > 0);
      const hasPreparedSlots = (Array.isArray(character?.spellcasting?.preparedSlots) && character.spellcasting.preparedSlots.some(s => (Number(s.dmBonus) || 0) > 0))
        || (Array.isArray(character?.spellcasting?.preparedSpells) && character.spellcasting.preparedSpells.length > 0);
      const hasDivineSlots = (Array.isArray(character?.spellcasting?.divineSlots) && character.spellcasting.divineSlots.some(s => (Number(s.dmBonus) || 0) > 0))
        || (Array.isArray(character?.spellcasting?.divineSpells) && character.spellcasting.divineSpells.length > 0);
      const { martialStudyCount, martialStanceCount } = countCharacterMartialFeats(character);
      const hasMartialDmBonus = ((Number(character?.tomeOfBattle?.dmReadiedBonus) || 0) > 0)
        || ((Number(character?.tomeOfBattle?.dmKnownBonus) || 0) > 0)
        || ((Number(character?.tomeOfBattle?.dmStanceBonus) || 0) > 0);
      const hasMartialSlots = martialStudyCount > 0 || martialStanceCount > 0 || hasMartialDmBonus
        || (character?.isNpc && Array.isArray(character?.tomeOfBattle?.maneuversKnown) && character.tomeOfBattle.maneuversKnown.length > 0);

      const isSpontBoon = isDisciplineHomebrew('spontaneous', character);
      const isPrepBoon = isDisciplineHomebrew('prepared', character);
      const isDivBoon = isDisciplineHomebrew('divine', character);
      const isMartialBoon = isDisciplineHomebrew('martial', character);

      const hasSpontaneous = classNames.some(c => classifyClassToMagicDiscipline(c) === 'spontaneous') || hasSpontaneousSlots || isSpontBoon;
      const hasPrepared = classNames.some(c => classifyClassToMagicDiscipline(c) === 'prepared') || hasPreparedSlots || isPrepBoon;
      const hasDivine = classNames.some(c => classifyClassToMagicDiscipline(c) === 'divine') || hasDivineSlots || isDivBoon;
      const hasMartial = classNames.some(c => classifyClassToMagicDiscipline(c) === 'martial') || hasMartialSlots || isMartialBoon;

      return { hasSpontaneous, hasPrepared, hasDivine, hasMartial };
    }

    // House-rule DM Boons stored explicitly in `char.settings` (excludes V3 Race/Template/Feat chassis grants)
    function getSettingsBoonDisciplines(char = character) {
      if (!char || !char.settings) return [];
      const valid = ['spontaneous', 'prepared', 'divine', 'martial', 'warlock'];
      if (Array.isArray(char.settings.boonDisciplines)) {
        const list = char.settings.boonDisciplines
          .map(d => String(d || '').toLowerCase().trim())
          .filter(d => valid.includes(d));
        if ((char.settings.warlockBoon === true || String(char.settings.clMode || '').includes('Warlock Boon')) && !list.includes('warlock')) {
          list.push('warlock');
        }
        return Array.from(new Set(list));
      }
      const clMode = char.settings.clMode || 'Class Level';
      const isWarlockBoon = clMode.includes('Warlock Boon') || char.settings.warlockBoon === true;
      const isHomebrewActive = (clMode === 'Character Level (Homebrew)') || isWarlockBoon;
      if (!isHomebrewActive) return [];

      const out = [];
      if (isWarlockBoon) out.push('warlock');
      const rawCasterType = String(char.settings.casterType || '').toLowerCase().trim();
      if (char.settings.casterTypeExplicit === true && valid.includes(rawCasterType)) {
        if (!out.includes(rawCasterType)) out.push(rawCasterType);
      } else if (clMode === 'Character Level (Homebrew)') {
        const discLvls = getMagicDisciplineClassLevels(char);
        const order = ['spontaneous', 'prepared', 'divine', 'martial'];
        let bestDisc = null;
        let maxLvl = 0;
        order.forEach(d => {
          if ((discLvls[d] || 0) > maxLvl) {
            maxLvl = discLvls[d];
            bestDisc = d;
          }
        });
        const fallback = valid.includes(rawCasterType) ? rawCasterType : (bestDisc || 'spontaneous');
        if (!out.includes(fallback)) out.push(fallback);
      }
      return Array.from(new Set(out));
    }

    function getCharacterBoonDisciplines(char = character) {
      if (!char) return [];
      const entryBoons = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getEntryCasterBoonDisciplines === 'function')
        ? RuleEngine.getEntryCasterBoonDisciplines(char)
        : [];
      return Array.from(new Set(getSettingsBoonDisciplines(char).concat(entryBoons)));
    }

    function isDisciplineHomebrew(disc, char = character) {
      const target = String(disc || '').toLowerCase().trim();
      if (!target) return false;
      const boons = getCharacterBoonDisciplines(char);
      if (target === 'spontaneous') {
        return boons.includes('spontaneous') || boons.includes('warlock');
      }
      if (target === 'warlock') {
        return boons.includes('warlock') || Boolean(char?.settings?.warlockBoon);
      }
      return boons.includes(target);
    }

    window.getCharacterBoonDisciplines = getCharacterBoonDisciplines;
    window.isDisciplineHomebrew = isDisciplineHomebrew;

    function classifyClassToMagicDiscipline(className) {
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.classifyClassToMagicDiscipline === 'function') {
        return RuleEngine.classifyClassToMagicDiscipline(className, character);
      }
      const c = String(className || '').toLowerCase().trim();
      if (!c) return null;
      if (c.includes('dragonfire adept') || c.includes('warlock')) return 'spontaneous';
      if (['wizard', 'artificer', 'archivist', 'wu jen', "sha'ir", 'archmage', 'loremaster', 'incantatrix', 'red wizard', 'pale master', 'eldritch knight', 'arcane trickster', 'abjurant champion'].some(k => c.includes(k))) return 'prepared';
      if (['cleric', 'creric', 'druid', 'paladin', 'ranger', 'blackguard', 'spirit shaman', 'shugenja', 'healer', 'adept', 'priest', 'hierophant', 'contemplative', 'radiant servant', 'hospitaler', 'warpriest', 'divine oracle', 'church inquisitor'].some(k => c.includes(k))) return 'divine';
      if (['sorcerer', 'bard', 'assassin', 'hexblade', 'favored soul', 'warmage', 'duskblade', 'beguiler', 'dread necromancer', 'spellthief'].some(k => c.includes(k))) return 'spontaneous';
      if (['warblade', 'swordsage', 'crusader', 'bloodclaw master', 'deepstone sentinel', 'eternal blade', 'jade phoenix mage', 'master of nine', 'ruby knight vindicator', 'shadow sun ninja'].some(k => c.includes(k))) return 'martial';
      return null;
    }

    function getMagicDisciplineClassLevels(char = character) {
      const levels = { spontaneous: 0, prepared: 0, divine: 0, martial: 0 };
      if (!char) return levels;

      const totalLevels = () => (levels.spontaneous + levels.prepared + levels.divine + levels.martial);

      // 1. Active rows in levelProgression
      const allProg = Array.isArray(char.levelProgression) ? char.levelProgression.filter(Boolean) : [];
      const activeProg = allProg.filter(p => p.active !== false);
      activeProg.forEach(p => {
        const disc = classifyClassToMagicDiscipline(p.className || p.class || p.name);
        if (disc) levels[disc] += 1;
      });

      // 2. If active rows yielded 0 caster/martial levels, also check all rows in levelProgression / progression (e.g. planned levels)
      if (totalLevels() === 0 && allProg.length > 0) {
        allProg.forEach(p => {
          const disc = classifyClassToMagicDiscipline(p.className || p.class || p.name);
          if (disc) levels[disc] += 1;
        });
      }
      if (totalLevels() === 0 && Array.isArray(char.progression) && char.progression.length > 0) {
        char.progression.forEach(p => {
          const disc = classifyClassToMagicDiscipline(p?.className || p?.class || p?.name);
          if (disc) levels[disc] += 1;
        });
      }

      // 3. Fallback to classProgression, classes array/string, or primaryClass / class
      if (totalLevels() === 0 && Array.isArray(char.classProgression) && char.classProgression.length > 0) {
        char.classProgression.forEach(cp => {
          const disc = classifyClassToMagicDiscipline(cp?.className || cp?.name || cp?.class);
          if (disc) levels[disc] += (Number(cp?.level) || 1);
        });
      }
      if (totalLevels() === 0 && Array.isArray(char.classes) && char.classes.length > 0) {
        char.classes.forEach(c => {
          const name = typeof c === 'string' ? c : (c?.name || c?.className || c?.class || '');
          const lvl = (c && typeof c === 'object') ? (Number(c.level) || 1) : (Number(char.level) || 1);
          const disc = classifyClassToMagicDiscipline(name);
          if (disc) levels[disc] += lvl;
        });
      } else if (totalLevels() === 0 && typeof char.classes === 'string' && char.classes.trim()) {
        const parts = char.classes.split(/[\/,]/).map(s => s.trim()).filter(Boolean);
        parts.forEach(part => {
          const numMatch = part.match(/(\d+)/);
          const lvl = numMatch ? (parseInt(numMatch[1], 10) || 1) : (parts.length === 1 ? (Number(char.level) || 1) : 1);
          const disc = classifyClassToMagicDiscipline(part);
          if (disc) levels[disc] += lvl;
        });
      }
      if (totalLevels() === 0) {
        const fallbackDisc = classifyClassToMagicDiscipline(char.spellcasting?.primaryClass || char.class);
        if (fallbackDisc) levels[fallbackDisc] += (Number(char.spellcasting?.cl || char.level) || 1);
      }
      return levels;
    }

    function computeSubsystemContext(char = character) {
      const sheet = getCharacterSheetSnapshot();
      const totalLevel = (sheet && sheet.subsystems && typeof sheet.subsystems.totalLevel === 'number')
        ? sheet.subsystems.totalLevel
        : computeLocalTotalLevel(char);
      const owned = new Set(Array.isArray(sheet?.subsystems?.activeDisciplines) ? sheet.subsystems.activeDisciplines : []);
      const coreStatus = checkCharacterMagicClasses();
      if (coreStatus.hasSpontaneous) owned.add('spontaneous');
      if (coreStatus.hasPrepared) owned.add('prepared');
      if (coreStatus.hasDivine) owned.add('divine');
      if (coreStatus.hasMartial) owned.add('martial');

      const { classNames, featNames } = collectCharacterClassAndFeatNames(char);
      const boons = Array.isArray(char?.homebrewBoons) ? char.homebrewBoons.map(b => String(b?.discipline || b?.system || b?.name || '').toLowerCase()) : [];
      const raceLower = String(char?.race || '').toLowerCase();

      ['psionics', 'incarnum', 'pact', 'shadow', 'truenaming'].forEach(key => {
        const clsHits = SUBSYSTEM_CLASS_MAP[key] || [];
        const featHits = SUBSYSTEM_FEAT_MAP[key] || [];
        if (classNames.some(c => clsHits.some(k => c.includes(k)))) owned.add(key);
        if (featNames.some(f => featHits.some(k => f.includes(k)))) owned.add(key);
        if (boons.some(b => b.includes(key))) owned.add(key);
      });
      if (raceLower.includes('azurin') || raceLower.includes('duskling') || raceLower.includes('rilkan') || raceLower.includes('skarn')) {
        owned.add('incarnum');
      }
      if (raceLower.includes('synad') || raceLower.includes('elans') || raceLower === 'elan' || raceLower.includes('maenad') || raceLower.includes('xeph') || raceLower.includes('dromite') || raceLower.includes('kalashtar')) {
        owned.add('psionics');
      }
      if ((Array.isArray(char?.psionics?.powers) && char.psionics.powers.length > 0) || (Array.isArray(char?.powers) && char.powers.length > 0) || (Number(char?.psionics?.maxPP) || 0) > 0) owned.add('psionics');
      if ((Array.isArray(char?.incarnum?.soulmelds) && char.incarnum.soulmelds.length > 0) || (Array.isArray(char?.soulmelds) && char.soulmelds.length > 0)) owned.add('incarnum');
      if ((Array.isArray(char?.pactMagic?.vestiges) && char.pactMagic.vestiges.length > 0) || (Array.isArray(char?.vestiges) && char.vestiges.length > 0)) owned.add('pact');
      if ((Array.isArray(char?.shadowMagic?.mysteries) && char.shadowMagic.mysteries.length > 0) || (Array.isArray(char?.mysteries) && char.mysteries.length > 0)) owned.add('shadow');
      if ((Array.isArray(char?.truenaming?.utterances) && char.truenaming.utterances.length > 0) || (Array.isArray(char?.utterances) && char.utterances.length > 0)) owned.add('truenaming');

      const activeDisciplines = MAGIC_DISCIPLINES_META.map(m => m.key).filter(k => owned.has(k));
      return { totalLevel, activeDisciplines, sheet };
    }

    function resolvePreferredMagicDiscipline(char = character) {
      if (!char) return 'spontaneous';

      // Compute highest Caster / Martial Class Level first
      const levels = getMagicDisciplineClassLevels(char);
      const order = ['spontaneous', 'prepared', 'divine', 'martial'];
      let bestDisc = null;
      let maxLvl = 0;
      order.forEach(disc => {
        if ((levels[disc] || 0) > maxLvl) {
          maxLvl = levels[disc];
          bestDisc = disc;
        }
      });

      // 1. Homebrew Disciplines (Non-destructive: never overwrites user's casterType / boonDisciplines when a class is added)
      const boons = getCharacterBoonDisciplines(char);
      if (boons.length > 0) {
        const primaryBoon = boons[0] === 'warlock' ? 'spontaneous' : boons[0];
        if (!bestDisc || maxLvl === 0 || char.settings?.casterTypeExplicit === true) {
          if (['spontaneous', 'prepared', 'divine', 'martial'].includes(primaryBoon)) {
            return primaryBoon;
          }
        }
      }

      // 2. Highest Caster / Martial Class Level
      if (bestDisc && maxLvl > 0) return bestDisc;

      // 3. Check actual populated spells/maneuvers before generic slot fallbacks
      if ((Array.isArray(char.spellcasting?.divineSpells) && char.spellcasting.divineSpells.length > 0)
        || (Array.isArray(char.spellcasting?.divineSlots) && char.spellcasting.divineSlots.some(s => (Number(s.daily) || 0) > 0))) {
        return 'divine';
      }
      if ((Array.isArray(char.spellcasting?.preparedSpells) && char.spellcasting.preparedSpells.length > 0)
        || (Array.isArray(char.spellcasting?.preparedSlots) && char.spellcasting.preparedSlots.some(s => (Number(s.daily) || 0) > 0))) {
        return 'prepared';
      }
      if ((Array.isArray(char.tomeOfBattle?.readiedManeuvers) && char.tomeOfBattle.readiedManeuvers.length > 0)
        || (Array.isArray(char.tomeOfBattle?.maneuversKnown) && char.tomeOfBattle.maneuversKnown.length > 0)) {
        return 'martial';
      }

      // 4. Owned subsystem disciplines (Psionics / Incarnum / Pact / Shadow / Truenaming)
      const { activeDisciplines } = computeSubsystemContext(char);
      if (activeDisciplines.length > 0) {
        return activeDisciplines[0];
      }

      // 5. Fallback to any unlocked slots / flags
      const classesStatus = checkCharacterMagicClasses();
      if (classesStatus.hasDivine && !classesStatus.hasSpontaneous && !classesStatus.hasPrepared) return 'divine';
      if (classesStatus.hasPrepared && !classesStatus.hasSpontaneous) return 'prepared';
      if (classesStatus.hasMartial && !classesStatus.hasSpontaneous) return 'martial';
      if (classesStatus.hasSpontaneous) return 'spontaneous';
      if (classesStatus.hasPrepared) return 'prepared';
      if (classesStatus.hasDivine) return 'divine';
      if (classesStatus.hasMartial) return 'martial';
      return 'spontaneous';
    }


    function renderPreparedSpells() {
      const classesStatus = checkCharacterMagicClasses();
      if (typeof renderPreparedDisciplineView === 'function') renderPreparedDisciplineView(classesStatus.hasPrepared);
    }

    function renderDivineSpells() {
      const classesStatus = checkCharacterMagicClasses();
      if (typeof renderDivineDisciplineView === 'function') renderDivineDisciplineView(classesStatus.hasDivine);
    }

    function getDisciplineBadgeInfo(discKey, sheet, activeDisciplines) {
      const isOwned = activeDisciplines.includes(discKey);
      const sv = sheet?.spells || getSpellsView();
      if (discKey === 'spontaneous') {
        const slots = Array.isArray(sv?.slotsByLevelView?.spontaneousArray) ? sv.slotsByLevelView.spontaneousArray : (character?.spellcasting?.slots || []);
        const daily = slots.reduce((sum, s) => sum + (Number(s.daily) || 0), 0);
        const used = slots.reduce((sum, s) => sum + (Number(s.used) || 0), 0);
        const rem = Math.max(0, daily - used);
        return (isOwned || daily > 0) ? { text: `${rem} / ${daily}`, isOwned: true } : { text: 'No Class', isOwned: false };
      }
      if (discKey === 'prepared') {
        const slots = Array.isArray(sv?.slotsByLevelView?.preparedArray) ? sv.slotsByLevelView.preparedArray : (character?.spellcasting?.preparedSlots || []);
        const daily = slots.reduce((sum, s) => sum + (Number(s.daily) || 0), 0);
        const used = slots.reduce((sum, s) => sum + (Number(s.used) || 0), 0);
        const rem = Math.max(0, daily - used);
        return (isOwned || daily > 0) ? { text: `${rem} / ${daily}`, isOwned: true } : { text: 'No Class', isOwned: false };
      }
      if (discKey === 'divine') {
        const slots = Array.isArray(sv?.slotsByLevelView?.divineArray) ? sv.slotsByLevelView.divineArray : (character?.spellcasting?.divineSlots || []);
        const daily = slots.reduce((sum, s) => sum + (Number(s.daily) || 0), 0);
        const used = slots.reduce((sum, s) => sum + (Number(s.used) || 0), 0);
        const rem = Math.max(0, daily - used);
        return (isOwned || daily > 0) ? { text: `${rem} / ${daily}`, isOwned: true } : { text: 'No Class', isOwned: false };
      }
      if (discKey === 'martial') {
        const initInfo = getInitiatorInfo();
        const readied = character?.tomeOfBattle?.readiedManeuvers || [];
        const readyCount = readied.filter(m => !m.expended).length;
        const totalReadied = initInfo.maxReadied || 0;
        return (isOwned && initInfo.il > 0) ? { text: `${readyCount} / ${totalReadied}`, isOwned: true } : { text: 'No Class', isOwned: false };
      }
      const sub = getSubsystemSnapshot(discKey, character, sheet);
      if (discKey === 'psionics') {
        return (isOwned || sub.powers.length > 0 || sub.maxPP > 0)
          ? { text: `${sub.currentPP} / ${sub.maxPP} PP`, isOwned: true }
          : { text: 'No Class', isOwned: false };
      }
      if (discKey === 'incarnum') {
        return (isOwned || sub.soulmelds.length > 0 || sub.essentiaPool > 0)
          ? { text: `${sub.availableEssentia}/${sub.essentiaPool} Ess`, isOwned: true }
          : { text: 'No Class', isOwned: false };
      }
      if (discKey === 'pact') {
        return (isOwned || sub.vestiges.length > 0 || sub.effectiveBinderLevel > 0)
          ? { text: `${sub.vestiges.length}/${sub.maxVestiges || 1} Vest`, isOwned: true }
          : { text: 'No Class', isOwned: false };
      }
      if (discKey === 'shadow') {
        return (isOwned || sub.mysteries.length > 0 || sub.casterLevel > 0)
          ? { text: `${sub.mysteries.length} Myst`, isOwned: true }
          : { text: 'No Class', isOwned: false };
      }
      if (discKey === 'truenaming') {
        return (isOwned || sub.utterances.length > 0 || sub.truenamerLevel > 0)
          ? { text: `${sub.truespeakBonus >= 0 ? '+' : ''}${sub.truespeakBonus} TS`, isOwned: true }
          : { text: 'No Class', isOwned: false };
      }
      return { text: 'No Class', isOwned: false };
    }


    function _isCalmSpellsOwned() {
      return Boolean(typeof window !== 'undefined' && window.Sheet && window.Sheet.regions && window.Sheet.regions.owns('spells'));
    }

    function _notifyCalmPrepRender() {
      if (typeof window !== 'undefined' && window.Sheet && window.Sheet.prep && typeof window.Sheet.prep.scheduleRender === 'function') {
        window.Sheet.prep.scheduleRender();
      }
    }

    function setActiveMagicDiscipline(discipline, opts = {}) {
      const validKeys = MAGIC_DISCIPLINES_META.map(m => m.key);
      const next = validKeys.includes(discipline) ? discipline : 'spontaneous';
      window._currentMagicDiscipline = next;
      if (opts.manual) {
        window._userManualMagicDiscipline = next;
        if (character) character._preferredMagicDiscipline = next;
      }
      if (['spontaneous', 'prepared', 'divine'].includes(next)) {
        window.currentCompactSlotsSource = next;
      }
      return next;
    }



    function calculateWizardSlots(wizardLvl, intScore, existingSlots = []) {
      const prevSlots = Array.isArray(existingSlots) ? existingSlots : [];
      if (Number(wizardLvl) <= 0) return prevSlots.filter(s => (Number(s.daily) || 0) > 0);
      const lvl = Math.min(20, Math.max(1, Number(wizardLvl) || 1));
      const intMod = Math.floor(((Number(intScore) || 10) - 10) / 2);
      const wizDailyTable = [
        [],
        [3, 1],
        [4, 2],
        [4, 2, 1],
        [4, 3, 2],
        [4, 3, 2, 1],
        [4, 3, 3, 2],
        [4, 4, 3, 2, 1],
        [4, 4, 3, 3, 2],
        [4, 4, 4, 3, 2, 1],
        [4, 4, 4, 3, 3, 2],
        [4, 4, 4, 4, 3, 2, 1],
        [4, 4, 4, 4, 3, 3, 2],
        [4, 4, 4, 4, 4, 3, 2, 1],
        [4, 4, 4, 4, 4, 3, 3, 2],
        [4, 4, 4, 4, 4, 4, 3, 2, 1],
        [4, 4, 4, 4, 4, 4, 3, 3, 2],
        [4, 4, 4, 4, 4, 4, 4, 3, 2, 1],
        [4, 4, 4, 4, 4, 4, 4, 3, 3, 2],
        [4, 4, 4, 4, 4, 4, 4, 4, 3, 3],
        [4, 4, 4, 4, 4, 4, 4, 4, 4, 4]
      ];
      const baseDaily = wizDailyTable[lvl] || [3, 1];
      const result = baseDaily.map((base, spellLvl) => {
        const bonus = (spellLvl >= 1 && intMod >= spellLvl) ? Math.floor((intMod - spellLvl) / 4) + 1 : 0;
        const itemSlotBonus = Number(character?.bonusSpellSlotsByLevel?.[spellLvl]) || 0;
        const prev = prevSlots.find(s => Number(s.level) === spellLvl);
        const dmBonus = prev ? (Number(prev.dmBonus) || 0) : 0;
        const tempBonus = prev ? Math.max(0, Number(prev.tempBonus) || 0) : 0;
        const daily = Math.max(0, base + bonus + itemSlotBonus + dmBonus + tempBonus);
        return {
          level: spellLvl,
          daily,
          dmBonus,
          ...(tempBonus > 0 ? { tempBonus } : {}),
          used: prev ? Math.min(daily, Number(prev.used) || 0) : 0,
          known: daily
        };
      });
      // Retain custom unlocked higher-level slots
      prevSlots.forEach(prev => {
        if (prev && Number(prev.level) >= baseDaily.length) {
          result.push({
            level: Number(prev.level),
            daily: Number(prev.daily) || 0,
            dmBonus: Number(prev.dmBonus) || 0,
            used: Math.min(Number(prev.daily) || 0, Number(prev.used) || 0),
            known: Number(prev.daily) || 0
          });
        }
      });
      return result;
    }

    // ====================================================
    // ⚜️ CLERIC DOMAINS CATALOG ACCESSOR (D&D 3.5e RAW)
    // Sourced 100% dynamically from database/srd_domains.json via SrdCompendium
    // ====================================================
    function getClericDomainsCatalog() {
      const catalog = {};
      if (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getAllDomains === 'function') {
        const loaded = window.SrdCompendium.getAllDomains();
        if (Array.isArray(loaded)) {
          loaded.forEach(d => {
            if (!d || !d.name) return;
            const v3Gp = d.grants?.grantedPower;
            const v3Spells = Array.isArray(d.grants?.spellLadder)
              ? d.grants.spellLadder.map(s => ({ level: s.level, id: s.refId || s.id, name: s.spell || s.name }))
              : (d.spells || []);
            catalog[d.name] = {
              id: d.id,
              name: d.name,
              grantedPower: v3Gp?.text || d.grantedPower?.description || d.text || d.description || '',
              classSkills: v3Gp?.classSkills || d.grantedPower?.classSkills || d.classSkills || [],
              grantedFeats: v3Gp?.grantedFeats || d.grantedPower?.grantedFeats || [],
              effects: d.effects || [],
              ruleFlags: d.ruleFlags || {},
              spells: v3Spells
            };
          });
        }
      }
      return catalog;
    }

    if (typeof window !== 'undefined') {
      try {
        Object.defineProperty(window, 'DND35_CLERIC_DOMAINS', {
          get() {
            return getClericDomainsCatalog();
          },
          configurable: true,
          enumerable: true
        });
      } catch (_) {
        window.DND35_CLERIC_DOMAINS = {};
      }
    }

    function hasClericDomainCapability(char = character) {
      if (!char) return false;
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.hasDomainCapability === 'function') {
        return RuleEngine.hasDomainCapability(char, { allowLazyLoad: false });
      }
      if (Array.isArray(char.spellcasting?.domains) && char.spellcasting.domains.filter(Boolean).length > 0) {
        return true;
      }
      return false;
    }

    function getCharacterClericDomains(char = character) {
      if (!char) return [];
      if (Array.isArray(char.spellcasting?.domains) && char.spellcasting.domains.some(Boolean)) {
        return char.spellcasting.domains.filter(Boolean);
      }
      // Harvest from levelProgression specialAbilities or feats if present (pure read, no mutation)
      const harvested = [];
      (char.levelProgression || []).forEach(p => {
        if (!p || p.active === false) return;
        [...(p.specialAbilities || []), ...(p.feats || [])].forEach(str => {
          const m = String(str || '').match(/Domain:\s*([A-Za-z]+)/i);
          const hasDom = (window.SrdCompendium && typeof window.SrdCompendium.getDomain === 'function')
            ? Boolean(window.SrdCompendium.getDomain(m?.[1]))
            : Boolean(DND35_CLERIC_DOMAINS && DND35_CLERIC_DOMAINS[m?.[1]]);
          if (m && hasDom && !harvested.includes(m[1])) {
            harvested.push(m[1]);
          }
        });
      });
      if (harvested.length > 0) {
        return harvested.slice(0, 2);
      }
      return [];
    }
    window.getCharacterClericDomains = getCharacterClericDomains;
    window.hasClericDomainCapability = hasClericDomainCapability;

    // D&D 3.5e RAW Domain Eligibility Checker (Alignment Domain Rule & Deity Portfolio Rule — PHB p. 32)
    function checkClericDomainEligibility(domainName, char = character) {
      const dom = String(domainName || '').trim();
      const charAxes = (typeof parseAlignmentAxes === 'function') ? parseAlignmentAxes(char?.alignment) : null;
      const deityMeta = (typeof getCharacterDeityMeta === 'function') ? getCharacterDeityMeta(char) : null;

      // 1. Alignment Domain Rule (PHB p. 32: "A cleric can select an alignment domain only if his alignment matches that domain.")
      const alignReqMap = {
        Good:  { check: (a) => a.ge === 1,  label: 'Good (LG, NG, or CG)' },
        Evil:  { check: (a) => a.ge === -1, label: 'Evil (LE, NE, or CE)' },
        Law:   { check: (a) => a.lc === -1, label: 'Lawful (LG, LN, or LE)' },
        Chaos: { check: (a) => a.lc === 1,  label: 'Chaotic (CG, CN, or CE)' }
      };
      if (alignReqMap[dom] && charAxes && !charAxes.isAny) {
        if (!alignReqMap[dom].check(charAxes)) {
          return {
            eligible: false,
            alignmentBlocked: true,
            deityBlocked: false,
            inDeityPortfolio: Boolean(deityMeta?.domains?.some(d => d.toLowerCase() === dom.toLowerCase())),
            reason: `PHB p. 32 Alignment Domain Rule: The ${dom} domain requires a ${alignReqMap[dom].label} alignment (current: ${charAxes.label}).`
          };
        }
      }

      // 2. Deity Portfolio Rule (PHB p. 32)
      const hasSpecificDeity = Boolean(
        deityMeta &&
        deityMeta.found &&
        !deityMeta.isPhilosophical &&
        Array.isArray(deityMeta.domains) &&
        deityMeta.domains.length > 0 &&
        !deityMeta.domains.some(d => d.toLowerCase() === 'universal')
      );
      const inPortfolio = hasSpecificDeity
        ? deityMeta.domains.some(d => d.toLowerCase() === dom.toLowerCase())
        : true;

      if (hasSpecificDeity && !inPortfolio) {
        return {
          eligible: false,
          alignmentBlocked: false,
          deityBlocked: true,
          inDeityPortfolio: false,
          reason: `Not in ${deityMeta.name}'s portfolio (${deityMeta.domains.join(', ')}).`
        };
      }

      return {
        eligible: true,
        alignmentBlocked: false,
        deityBlocked: false,
        inDeityPortfolio: hasSpecificDeity ? inPortfolio : false,
        reason: hasSpecificDeity ? `Granted by ${deityMeta.name}` : 'Available Domain'
      };
    }

    // D&D 3.5e RAW Cleric Positive/Negative Energy Policy (Cure vs. Inflict — PHB p. 32–33)
    function resolveClericEnergyPolicy(char = character) {
      const charAxes = (typeof parseAlignmentAxes === 'function') ? parseAlignmentAxes(char?.alignment) : null;
      const deityMeta = (typeof getCharacterDeityMeta === 'function') ? getCharacterDeityMeta(char) : null;
      const deityAxes = (deityMeta && !deityMeta.isPhilosophical && typeof parseAlignmentAxes === 'function')
        ? parseAlignmentAxes(deityMeta.alignment)
        : null;

      if (charAxes && !charAxes.isAny) {
        if (charAxes.ge === 1) {
          return {
            forcedMode: 'cure',
            locked: true,
            reason: `Good Cleric (${charAxes.label}) must channel Positive Energy (Cure Wounds / Turn Undead) per PHB p. 32.`
          };
        }
        if (charAxes.ge === -1) {
          return {
            forcedMode: 'inflict',
            locked: true,
            reason: `Evil Cleric (${charAxes.label}) must channel Negative Energy (Inflict Wounds / Rebuke Undead) per PHB p. 32.`
          };
        }
      }

      if (deityAxes && !deityAxes.isAny) {
        if (deityAxes.ge === 1) {
          return {
            forcedMode: 'cure',
            locked: true,
            reason: `Neutral Cleric of a Good deity (${deityMeta.name}: ${deityAxes.label}) must channel Positive Energy (Cure Wounds) per PHB p. 32.`
          };
        }
        if (deityAxes.ge === -1) {
          return {
            forcedMode: 'inflict',
            locked: true,
            reason: `Neutral Cleric of an Evil deity (${deityMeta.name}: ${deityAxes.label}) must channel Negative Energy (Inflict Wounds) per PHB p. 32.`
          };
        }
      }

      return {
        forcedMode: null,
        locked: false,
        reason: 'Neutral Cleric of a Neutral deity (or Philosophical Faith) may choose between Positive (Cure) and Negative (Inflict) Energy.'
      };
    }

    window.checkClericDomainEligibility = checkClericDomainEligibility;
    window.resolveClericEnergyPolicy = resolveClericEnergyPolicy;

    function calculateDivineSlots(divineLvl, wisScore, existingSlots = []) {
      const prevSlots = Array.isArray(existingSlots) ? existingSlots : [];
      if (Number(divineLvl) <= 0) return prevSlots.filter(s => (Number(s.daily) || 0) > 0);
      const lvl = Math.min(20, Math.max(1, Number(divineLvl) || 1));
      const wisMod = Math.floor(((Number(wisScore) || 10) - 10) / 2);
      const hasDomainSlot = hasClericDomainCapability(character);

      // D&D 3.5e RAW Base Daily Slots (PHB Table 3-6 Cleric / Table 3-8 Druid, BEFORE +1 Domain Slot)
      const baseDivineTable = [
        [],
        [3, 1],
        [4, 2],
        [4, 2, 1],
        [5, 3, 2],
        [5, 3, 2, 1],
        [5, 3, 3, 2],
        [6, 4, 3, 2, 1],
        [6, 4, 3, 3, 2],
        [6, 4, 4, 3, 2, 1],
        [6, 4, 4, 3, 3, 2],
        [6, 5, 4, 4, 3, 2, 1],
        [6, 5, 4, 4, 3, 3, 2],
        [6, 5, 5, 4, 4, 3, 2, 1],
        [6, 5, 5, 4, 4, 3, 3, 2],
        [6, 5, 5, 5, 4, 4, 3, 2, 1],
        [6, 5, 5, 5, 4, 4, 3, 3, 2],
        [6, 5, 5, 5, 5, 4, 4, 3, 2, 1],
        [6, 5, 5, 5, 5, 4, 4, 3, 3, 2],
        [6, 5, 5, 5, 5, 4, 4, 4, 3, 3],
        [6, 5, 5, 5, 5, 5, 4, 4, 4, 4]
      ];
      const baseDaily = baseDivineTable[lvl] || [3, 1];
      const result = baseDaily.map((base, spellLvl) => {
        const bonus = (spellLvl >= 1 && wisMod >= spellLvl) ? Math.floor((wisMod - spellLvl) / 4) + 1 : 0;
        const prev = prevSlots.find(s => Number(s.level) === spellLvl);
        const dmBonus = prev ? (Number(prev.dmBonus) || 0) : 0;
        const tempBonus = prev ? Math.max(0, Number(prev.tempBonus) || 0) : 0;
        const regularDaily = Math.max(0, base + bonus + dmBonus + tempBonus);
        const domainDaily = (hasDomainSlot && spellLvl >= 1 && spellLvl <= 9) ? 1 : 0;
        const daily = regularDaily + domainDaily;
        const domainUsed = prev ? Math.min(domainDaily, Math.max(0, Number(prev.domainUsed) || 0)) : 0;
        const used = prev ? Math.min(daily, Math.max(domainUsed, Number(prev.used) || 0)) : 0;
        return {
          level: spellLvl,
          daily,
          regularDaily,
          domainDaily,
          domainUsed,
          dmBonus,
          ...(tempBonus > 0 ? { tempBonus } : {}),
          used,
          known: daily
        };
      });
      // Retain custom unlocked higher-level slots
      prevSlots.forEach(prev => {
        if (prev && Number(prev.level) >= baseDaily.length) {
          const dVal = Number(prev.daily) || 0;
          result.push({
            level: Number(prev.level),
            daily: dVal,
            regularDaily: Number(prev.regularDaily ?? dVal) || 0,
            domainDaily: Number(prev.domainDaily) || 0,
            domainUsed: Math.min(Number(prev.domainDaily) || 0, Number(prev.domainUsed) || 0),
            dmBonus: Number(prev.dmBonus) || 0,
            used: Math.min(dVal, Number(prev.used) || 0),
            known: dVal
          });
        }
      });
      return result;
    }
    function getPreparedCasterInfo() {
      const classesStatus = checkCharacterMagicClasses();
      const intVal = character?.stats?.INT?.value ?? character?.abilities?.int ?? 10;
      const intMod = character?.stats?.INT?.mod ?? Math.floor((intVal - 10) / 2);
      const clMode = character?.settings?.clMode || 'Class Level';
      const isPrepBoon = isDisciplineHomebrew('prepared', character);
      const prog = character?.levelProgression || [];
      const activeLevels = prog.filter(p => p.active !== false).length || Number(character?.level) || 0;
      const wizLvls = getMagicDisciplineClassLevels(character).prepared;
      
      let cl = 0;
      if (isPrepBoon) {
        cl = Math.max(wizLvls, activeLevels, 1);
      } else if (wizLvls > 0) {
        cl = wizLvls;
      } else if (classesStatus.hasPrepared) {
        cl = 1;
      }
      return { statKey: 'INT', statVal: intVal, statMod: intMod, cl, clMode: isPrepBoon ? 'Character Level (Homebrew)' : clMode, hasClass: classesStatus.hasPrepared, wizLvls, isPrepBoon };
    }

    function getDivineCasterInfo() {
      const svDiv = typeof getSpellsView === 'function' ? getSpellsView()?.casterStatsView?.divine : null;
      const classesStatus = checkCharacterMagicClasses();
      const baseWisVal = character?.stats?.WIS?.value ?? character?.abilities?.wis ?? 10;
      const clMode = character?.settings?.clMode || 'Class Level';
      const isDivBoon = isDisciplineHomebrew('divine', character);
      const prog = character?.levelProgression || [];
      const activeLevels = prog.filter(p => p.active !== false).length || Number(character?.level) || 0;
      const divLvls = getMagicDisciplineClassLevels(character).divine;
      
      let cl = 0;
      if (svDiv && typeof svDiv.cl === 'number') {
        cl = svDiv.cl;
      } else if (isDivBoon) {
        cl = Math.max(divLvls, activeLevels, 1);
      } else if (divLvls > 0) {
        cl = divLvls;
      } else if (classesStatus.hasDivine) {
        cl = 1;
      }

      // Madness Domain (srd_domains.json): For spellcasting (bonus spells and Save DCs), add Insanity score (Cleric Level / 2) to Wisdom
      const chosenDoms = typeof getCharacterClericDomains === 'function' ? getCharacterClericDomains(character) : [];
      const hasMadness = chosenDoms.some(d => String(d || '').toLowerCase() === 'madness');
      const insanityBonus = (hasMadness && (divLvls > 0 || cl > 0)) ? Math.max(1, Math.floor((divLvls || cl || 1) / 2)) : 0;
      const wisVal = baseWisVal + insanityBonus;
      const wisMod = Math.floor((wisVal - 10) / 2);

      return { statKey: 'WIS', statVal: wisVal, baseWisVal, insanityBonus, statMod: wisMod, cl, clMode: isDivBoon ? 'Character Level (Homebrew)' : clMode, hasClass: classesStatus.hasDivine, divLvls, isDivBoon };
    }

    function renderPreparedDisciplineView() {
      _notifyCalmPrepRender();
    }








    let _spellbookPanelOpen = true;
    let _spellbookTargetClassId = 'cls-wizard';
    let _spellPickerPoolOverride = null;

    function getActiveSpellbookClassId() {
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getPreparedCasterClasses === 'function') {
        const sbCls = RuleEngine.getPreparedCasterClasses(character).find(c => c && c.knownSource === 'spellbook');
        if (sbCls && sbCls.classId) return sbCls.classId;
      }
      return 'cls-wizard';
    }

    function buildPreparedSpellbookPanelHtml(hasPrepared) {
      if (!character) return '';
      const prepClasses = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getPreparedCasterClasses === 'function')
        ? RuleEngine.getPreparedCasterClasses(character)
        : [];
      const sbClass = prepClasses.find(c => c && c.knownSource === 'spellbook') || null;
      const allSb = Array.isArray(character?.spellcasting?.spellbook) ? character.spellcasting.spellbook : [];
      if (!sbClass && allSb.length === 0 && !hasPrepared) return '';
      const classId = sbClass ? sbClass.classId : getActiveSpellbookClassId();
      const className = sbClass ? sbClass.className : 'Wizard';
      const sbEntries = allSb.filter(e => e && (!e.classId || e.classId === classId))
        .slice()
        .sort((a, b) => (Number(a.level) || 0) - (Number(b.level) || 0) || String(a.name || '').localeCompare(String(b.name || '')));
      const isOpen = _spellbookPanelOpen !== false;
      const srcLabelMap = { levelUp: 'Level Up', scribed: 'Scribed', scroll: 'Scroll', mastery: '⭐ Mastery' };
      const ownedMetaCount = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getOwnedMetamagicFeats === 'function')
        ? RuleEngine.getOwnedMetamagicFeats(character).length
        : 0;

      const bodyHtml = !isOpen ? '' : (sbEntries.length === 0
        ? `<div class="px-4 py-3 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
            <span>No spells recorded in ${UI.escapeHtml(className)}'s Spellbook yet. Scribe spells or add Level 0 Cantrips to prepare them directly with Metamagic.</span>
          </div>`
        : `<div class="divide-y divide-slate-800/80 max-h-64 overflow-y-auto">
            ${sbEntries.map(e => {
              const lvl = Math.max(0, Number(e.level) || 0);
              const eId = UI.escapeAttr(String(e.entryId || ''));
              const srcTxt = srcLabelMap[e.source] || 'Scribed';
              const metaBtn = ownedMetaCount > 0
                ? `<button type="button" data-action="spells:prepare-from-spellbook-meta" data-entry-id="${eId}" class="px-2 py-0.5 rounded bg-purple-950/80 hover:bg-purple-800 text-purple-200 border border-purple-700/70 text-[10px] font-bold cursor-pointer transition" title="Prepare with Metamagic (1-step)">✨ +Meta</button>`
                : '';
              return `
                <div class="px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-slate-900/60 text-xs">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-950/90 text-sky-300 border border-sky-800/70 shrink-0">L${lvl}</span>
                    <span class="font-bold text-slate-200 truncate">${UI.escapeHtml(e.name)}</span>
                    <span class="text-[10px] text-slate-400 hidden sm:inline truncate">${UI.escapeHtml(e.school || '')}</span>
                    <span class="text-[10px] font-mono px-1.5 py-0.5 rounded ${e.spellMastery ? 'bg-amber-950/80 text-amber-300 border border-amber-700/60' : 'bg-slate-900 text-slate-400 border border-slate-800'} shrink-0">${UI.escapeHtml(srcTxt)}</span>
                  </div>
                  <div class="flex items-center gap-1 shrink-0">
                    <button type="button" data-action="spells:prepare-from-spellbook" data-entry-id="${eId}" class="px-2 py-0.5 rounded bg-sky-950/80 hover:bg-sky-800 text-sky-200 border border-sky-700/70 text-[10px] font-bold cursor-pointer transition" title="Prepare this spell in a Level ${lvl} slot">+ Prep</button>
                    ${metaBtn}
                    <button type="button" data-action="spells:toggle-spell-mastery" data-entry-id="${eId}" class="w-6 h-5 inline-flex items-center justify-center rounded border ${e.spellMastery ? 'bg-amber-950/80 border-amber-600/70 text-amber-300' : 'bg-slate-900 border-slate-800 text-slate-500 hover:text-amber-300'} text-[10px] cursor-pointer transition" title="Toggle Spell Mastery (PHB p.100)">⭐</button>
                    <button type="button" data-action="spells:remove-from-spellbook" data-entry-id="${eId}" class="w-6 h-5 inline-flex items-center justify-center rounded border bg-slate-900 border-slate-800 text-slate-500 hover:text-rose-400 text-[10px] cursor-pointer transition" title="Remove from Spellbook">✕</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>`);

      return `
        <div class="border border-sky-900/60 rounded-xl overflow-hidden bg-slate-950/60 shadow">
          <div class="bg-slate-900/90 px-3 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800">
            <button type="button" data-action="spells:toggle-spellbook-panel" class="flex items-center gap-2 text-xs font-bold text-sky-300 hover:text-white cursor-pointer">
              <span>${isOpen ? '▾' : '▸'}</span>
              <span>📖 ${UI.escapeHtml(className)} Spellbook</span>
              <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-950 text-sky-300 border border-sky-800/70">${sbEntries.length}</span>
            </button>
            <div class="flex items-center gap-1.5">
              <button type="button" data-action="spells:add-cantrips-spellbook" data-class-id="${UI.escapeAttr(classId)}" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[10px] font-bold cursor-pointer transition" title="Add all non-prohibited Level 0 Cantrips to Spellbook (PHB p.57)">⚡ All L0 Cantrips</button>
              <button type="button" data-action="spells:open-spellbook-picker" data-class-id="${UI.escapeAttr(classId)}" class="px-2.5 py-1 rounded bg-sky-800 hover:bg-sky-700 text-white border border-sky-600/70 text-[10px] font-bold cursor-pointer transition">+ Scribe Spell</button>
            </div>
          </div>
          ${bodyHtml}
        </div>
      `;
    }

    function openSpellbookPicker(classId) {
      _spellbookTargetClassId = classId || getActiveSpellbookClassId();
      if (typeof openSpellManeuverPickerModal === 'function') {
        openSpellManeuverPickerModal('Spell', null, 'spellbook');
      }
    }

    async function addCoreCantripsToSpellbook(classId) {
      if (!character || typeof CharStore === 'undefined' || typeof CharStore.dispatch !== 'function') return;
      const cid = classId || getActiveSpellbookClassId();
      if (window.SrdCompendium && typeof window.SrdCompendium.ensureTypesLoaded === 'function') {
        try { await window.SrdCompendium.ensureTypesLoaded(['Spell']); } catch (_) {}
      }
      const allSpells = (window.SrdCompendium && typeof window.SrdCompendium.getByType === 'function')
        ? window.SrdCompendium.getByType('Spell')
        : [];
      const cantrips = allSpells.filter(it => {
        if (!it || !it.name) return false;
        const resolvedLvl = typeof resolveSpellLevelForPool === 'function' ? resolveSpellLevelForPool(it, 'prepared', 'auto') : null;
        return resolvedLvl !== null && Number(resolvedLvl) === 0;
      }).map(sp => ({
        id: sp.id,
        name: sp.name,
        level: 0,
        school: sp.school || 'Universal',
        action: sp.castingTime || sp.action || 'Standard Action',
        range: sp.range || '',
        duration: sp.duration || '',
        save: sp.save || sp.savingThrow || '',
        sr: sp.sr || sp.spellResistance || '',
        benefit: sp.shortDescription || sp.desc || sp.description || ''
      }));
      if (cantrips.length === 0) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({ icon: '⚠️', title: 'Spell Compendium Unavailable', breakdown: 'Could not load Level 0 Wizard Cantrips.', total: '0' });
        }
        return;
      }
      CharStore.dispatch({
        type: 'spells/addToSpellbookBatch',
        payload: { classId: cid, source: 'levelUp', spellEntries: cantrips },
        meta: { label: 'Add All Level 0 Cantrips to Spellbook' }
      });
      const out = CharStore.getLastOutcome();
      const added = Number(out?.addedCount) || 0;
      renderAll({ skipRecompute: true });
      if (typeof showDiceTopToast === 'function') {
        showDiceTopToast({
          icon: '📖',
          title: added > 0 ? `Added ${added} Cantrips to Spellbook` : 'Cantrips Up to Date',
          breakdown: added > 0 ? 'All non-prohibited Level 0 Cantrips recorded (PHB p. 57).' : 'All eligible Level 0 Cantrips are already in your Spellbook.',
          total: `+${added}`
        });
      }
    }

    function prepareSpellFromSpellbook(entryId, metamagic = []) {
      if (!character || typeof CharStore === 'undefined' || typeof CharStore.dispatch !== 'function') return;
      const sb = (character?.spellcasting?.spellbook || []).find(e => e && e.entryId === entryId);
      if (!sb) return;
      CharStore.dispatch({
        type: 'spells/prepareSpell',
        payload: {
          discipline: 'prepared',
          classId: sb.classId || getActiveSpellbookClassId(),
          spellbookEntryId: sb.entryId,
          spellEntry: sb,
          metamagic: Array.isArray(metamagic) ? metamagic : []
        },
        meta: { label: `Prepare ${sb.name}` }
      });
      const out = CharStore.getLastOutcome();
      if (!out || out.status !== 'spell_prepared') {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({ icon: '⚠️', title: 'Cannot Prepare Spell', breakdown: out?.reason || out?.status || 'Preparation blocked.', total: 'Blocked' });
        }
        return;
      }
      renderAll({ skipRecompute: true });
      if (typeof showDiceTopToast === 'function') {
        showDiceTopToast({
          icon: '✨',
          title: `Prepared ${sb.name}`,
          breakdown: `Prepared in Level ${out.effectiveSlotLevel} slot${(out.metamagic || []).length ? ' with Metamagic' : ''}.`,
          total: `L${out.effectiveSlotLevel}`
        });
      }
    }

    function openPrepareFromSpellbookMetamagicModal(entryId) {
      const sb = (character?.spellcasting?.spellbook || []).find(e => e && e.entryId === entryId);
      if (!sb) return;
      openPreparedMetamagicModal('prepared', -1, '', { mode: 'prepare', spellbookEntry: sb });
    }

    function setPreparedFilterLevel(lvl) {
      window._prepSpellCurrentFilterLevel = (lvl !== 'all' && String(window._prepSpellCurrentFilterLevel) === String(lvl)) ? 'all' : lvl;
      const classesStatus = checkCharacterMagicClasses();
      renderPreparedDisciplineView(classesStatus.hasPrepared);
    }

    function openPreparedSpellPickerForLevel(lvl) {
      window._spellPickerTargetPool = 'prepared';
      openSpellManeuverPickerModal('Spell', lvl);
    }

    function deletePreparedSpell(idx) {
      if (!character?.spellcasting?.preparedSpells?.[idx]) return;
      const s = character.spellcasting.preparedSpells[idx];
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/removeSpell',
          payload: { discipline: 'prepared', index: idx },
          meta: { label: `Unprepare Spell (${s.name})` }
        });
        renderAll({ skipRecompute: true });
      } else {
        character.spellcasting.preparedSpells.splice(idx, 1);
        saveStateToStorage(true);
        renderAll();
      }
      showDiceTopToast({
        icon: '🗑️',
        title: 'Spell Unprepared',
        breakdown: `"${s.name}" removed. Prepared slot is now empty.`,
        total: 'Slot Empty'
      });
    }

    function getSpellCasterLevelBonusInfo(s) {
      if (!s || typeof RuleEngine === 'undefined' || typeof RuleEngine.getSpellCasterLevelBonus !== 'function') {
        return { bonus: 0, sources: [] };
      }
      return RuleEngine.getSpellCasterLevelBonus(s, character);
    }

    function getSpellEffectiveCl(s, baseCl = 6) {
      const rawCl = Math.max(1, Number(baseCl || s?.casterLevel || character?.level) || 6);
      if (!s || typeof RuleEngine === 'undefined' || typeof RuleEngine.getSpellEffectiveCasterLevel !== 'function') {
        return rawCl;
      }
      return RuleEngine.getSpellEffectiveCasterLevel(s, character, rawCl);
    }
    window.getSpellEffectiveCl = getSpellEffectiveCl;

    function resolveSpellEffectiveFormula(s, cl = 6) {
      if (!s) return null;
      const effCl = Math.max(1, Number(cl || s.casterLevel || character?.level) || 6);
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveSpellDynamicScaling === 'function') {
        const scaling = RuleEngine.resolveSpellDynamicScaling(s, effCl);
        if (scaling && scaling.diceFormula) {
          return String(scaling.diceFormula).trim();
        }
      }
      const rollBlk = (s.effects || []).find(e => e && e.type === 'roll' && (!e.kind || /^(damage|healing)$/i.test(String(e.kind))));
      const v3Dice = rollBlk?.dice || (rollBlk?.count && rollBlk?.die ? `${rollBlk.count}${rollBlk.die}` : null);
      const direct = v3Dice || s.damageDice || s.dice || findDiceExpression(s.benefit || s.notes || s.description);
      if (direct) {
        const rawStr = String(direct).trim();
        if ((rawStr.includes('@') || /\b(min|max|floor|ceil)\s*\(/i.test(rawStr)) && typeof RuleEngine !== 'undefined' && typeof RuleEngine.evaluateFormula === 'function') {
          const evaluated = RuleEngine.evaluateFormula(rawStr, { cl: effCl, level: Number(character?.level) || effCl, critMult: 1 });
          if (evaluated && String(evaluated) !== '0') return String(evaluated).trim();
        }
        return rawStr;
      }
      const n = (s.name || '').toLowerCase().trim();
      if (n === 'heal' || n === 'mass heal') {
        const cap = n === 'mass heal' ? 250 : 150;
        return String(Math.min(cap, 10 * effCl));
      }
      if (n === 'cure minor wounds' || n === 'inflict minor wounds' || n === 'virtue') {
        return '1';
      }
      return null;
    }

    // Apply a Canonical V2 Spell Buff to `character.buffs` (Self, Chosen Energy, or Target Weapon) and recalculate character stats
    function applySpellBuffToCharacter(spellItem, cl = 1, options = {}) {
      if (!character || !spellItem) return null;
      const effCl = Math.max(1, Number(cl || spellItem.casterLevel || character.level) || 1);
      const chosenEnergy = options.chosenEnergy
        ? String(options.chosenEnergy).trim()
        : (spellItem.chosenOption || spellItem.choice || spellItem.chosenEnergy || null);
      const activeModeId = options.activeModeId ? String(options.activeModeId).trim() : (spellItem.activeModeId || null);
      const activeModeLabel = options.activeModeLabel ? String(options.activeModeLabel).trim() : (spellItem.activeModeLabel || null);
      const dialValues = (options.dialValues && typeof options.dialValues === 'object')
        ? options.dialValues
        : (spellItem.dialValues && typeof spellItem.dialValues === 'object' ? spellItem.dialValues : null);
      const spellWithChoice = {
        ...spellItem,
        ...(chosenEnergy ? { chosenEnergy, choice: chosenEnergy, chosenOption: chosenEnergy } : {}),
        ...(activeModeId ? { activeModeId, activeModeLabel } : {}),
        ...(dialValues ? { dialValues } : {})
      };
      const buffSpec = (typeof RuleEngine !== 'undefined' && RuleEngine.resolveSpellBuffSpec)
        ? RuleEngine.resolveSpellBuffSpec(spellWithChoice, character, effCl)
        : null;
      if (!buffSpec || !buffSpec.isBuffSpell) return null;

      if (!Array.isArray(character.buffs)) character.buffs = [];

      const targetWeaponName = options.targetWeapon ? String(options.targetWeapon).trim() : null;
      const allBuffable = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getBuffableWeapons === 'function')
        ? RuleEngine.getBuffableWeapons(character)
        : (character.weapons || []);
      const wepObj = targetWeaponName ? allBuffable.find(w => w && w.name === targetWeaponName) : null;
      const buffObj = RuleEngine.buildBuffObject(buffSpec, {
        cl: effCl,
        spellItem: spellWithChoice,
        chosenEnergy,
        activeModeId,
        activeModeLabel,
        dialValues,
        targetWeapon: targetWeaponName,
        weaponObj: wepObj
      });
      if (!buffObj) return null;

      const existingIdx = character.buffs.findIndex(b => {
        if (!b || !b.name) return false;
        const sameName = b.name.toLowerCase().trim() === buffObj.name.toLowerCase().trim();
        const sameWep = (b.targetWeapon || '') === (buffObj.targetWeapon || '');
        const sameEnergy = (b.chosenEnergy || '') === (buffObj.chosenEnergy || '');
        const sameMode = (b.activeModeId || '') === (buffObj.activeModeId || '');
        return sameName && sameWep && sameEnergy && sameMode;
      });

      const prevBuff = existingIdx !== -1 ? character.buffs[existingIdx] : null;
      const prevDelta = (prevBuff && prevBuff.active)
        ? (Number.isFinite(Number(prevBuff._tempHpDelta)) ? Math.max(0, Number(prevBuff._tempHpDelta)) : (Number(prevBuff.grantedTempHp) || 0))
        : 0;

      // Apply flat or dice-rolled Temp HP (D&D 3.5e RAW: Temp HP does not stack, take max)
      let grantedTempHp = 0;
      if (!options.skipTempHp && character.hp) {
        if (buffSpec.evaluatedTempHp > 0) {
          grantedTempHp = buffSpec.evaluatedTempHp;
        } else if (buffSpec.tempHpFormula && typeof RuleEngine !== 'undefined' && RuleEngine.rollOrEvaluateTempHp) {
          const chaMod = RuleEngine.getAbilityMod(character.abilities?.cha || 10);
          const rolled = RuleEngine.rollOrEvaluateTempHp(buffSpec.tempHpFormula, { cl: effCl, level: Number(character.level) || 1, bab: Number(character.bab) || 0, chaMod });
          grantedTempHp = rolled.total || 0;
          if (grantedTempHp > 0) {
            buffObj.summary = String(buffObj.summary || '').replace(/\+\d*d\d+(?:\+\d+)?\s*Temp HP/i, `+${grantedTempHp} Temp HP (${rolled.rollDesc.split(' ➔ ')[0]})`);
            if (!buffObj.summary.includes('Temp HP')) {
              buffObj.summary = buffObj.summary ? `${buffObj.summary}, +${grantedTempHp} Temp HP` : `+${grantedTempHp} Temp HP`;
            }
          }
        }
        if (grantedTempHp > 0) {
          const curTempWithoutPrev = Math.max(0, (Number(character.hp.temp) || 0) - prevDelta);
          const nextTemp = Math.max(curTempWithoutPrev, grantedTempHp);
          buffObj.grantedTempHp = grantedTempHp;
          buffObj._tempHpDelta = Math.max(0, nextTemp - curTempWithoutPrev);
          buffObj._tempHpSynced = true;
          buffObj.ruleFlags = { ...(buffObj.ruleFlags || {}), tempHp: grantedTempHp };
          character.hp.temp = nextTemp;
          character.hp._lastPlayerChangeTs = Math.max(Date.now(), (Number(character.hp?._lastDmUpdateTs) || 0) + 100);
        }
      }

      if (prevBuff && prevBuff.pinnedToCombat) {
        buffObj.pinnedToCombat = true;
      }

      if (existingIdx !== -1) {
        character.buffs[existingIdx] = buffObj;
      } else {
        character.buffs.push(buffObj);
      }

      syncSpellsStore();
      renderAll();

      if (!options.silentToast) {
        const clBonusInfo = getSpellCasterLevelBonusInfo(spellWithChoice);
        const clLabel = (clBonusInfo.bonus !== 0 && clBonusInfo.sources.length > 0)
          ? `CL ${effCl} (${clBonusInfo.sources.join(', ')})`
          : `CL ${effCl}`;
        showDiceTopToast({
          icon: '🛡️',
          title: `${buffObj.name} ➔ ${targetWeaponName || 'Self'}`,
          breakdown: `${buffObj.summary} • ${clLabel} • Duration: ${buffSpec.durationText}`,
          total: grantedTempHp > 0 ? `+${grantedTempHp} Temp HP` : 'Buff Active'
        });
      }
      return buffObj;
    }
    window.applySpellBuffToCharacter = applySpellBuffToCharacter;

    function getEligibleBuffWeapons(buffSpec, weaponsList) {
      const filter = buffSpec?.sizeModifier?.targetFilter || null;
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getBuffableWeapons === 'function' && character && (!weaponsList || weaponsList === character.weapons)) {
        return RuleEngine.getBuffableWeapons(character, filter);
      }
      const list = Array.isArray(weaponsList) ? weaponsList : [];
      return list.filter(w => {
        if (!w || !w.name || w.name === '-') return false;
        if (filter?.meleeOnly) {
          const isRanged = w.isRanged || w.grip === 'Ranged' || (Array.isArray(w.tags) && w.tags.some(t => String(t).toLowerCase() === 'ranged'));
          if (isRanged) return false;
        }
        if (Array.isArray(filter?.allowedDmgTypes) && filter.allowedDmgTypes.length > 0) {
          const pType = w.weapon?.damageType || w.weapon?.dmgType || w.dmgType || '';
          const dt = String(pType).toLowerCase();
          const tags = (w.tags || []).map(t => String(t).toLowerCase());
          const matchesType = filter.allowedDmgTypes.some(type => {
            const tLower = type.toLowerCase();
            return dt.includes(tLower) || tags.includes(tLower);
          });
          if (!matchesType) return false;
        }
        return true;
      });
    }

    function resolveSpecialSpellMeta(sp) {
      if (!sp) return null;
      const resolvedDb = (!sp.id && typeof RuleEngine !== 'undefined' && typeof RuleEngine.getMasterDbEntry === 'function')
        ? (RuleEngine.getMasterDbEntry({ name: sp.name }, 'Spell') || RuleEngine.getMasterDbEntry({ name: sp.name }, 'Power'))
        : null;
      const spId = String(sp.id || (resolvedDb && resolvedDb.id) || '').toLowerCase().trim();
      const matrixTierById = {
        'spl-lesser-spell-matrix': 'lesser',
        'spl-spell-matrix': 'standard',
        'spl-greater-spell-matrix': 'greater'
      };
      if (matrixTierById[spId]) return { kind: 'matrix', tier: matrixTierById[spId], spellId: spId };
      if (spId === 'spl-contingency' || spId === 'pwr-contingency-psionic') {
        return { kind: 'contingency', ctgKind: spId === 'pwr-contingency-psionic' ? 'psionic' : 'contingency', spellId: spId };
      }
      return null;
    }

    function buildSpellPresetChipHtml(sp) {
      const meta = resolveSpecialSpellMeta(sp);
      if (!meta) return '';
      const preset = character?.spellcasting?.spellPresets?.[meta.spellId];
      if (!preset || typeof preset !== 'object') return '';
      let summary = '';
      if (meta.kind === 'contingency' && (preset.triggerText || preset.spellName)) {
        const trig = String(preset.triggerText || '').trim();
        const comp = String(preset.spellName || '').trim();
        summary = `🔮 ${trig ? trig + ' → ' : ''}${comp || 'Contingency'}`;
      } else if (meta.kind === 'matrix' && Array.isArray(preset.storedSpells) && preset.storedSpells.length > 0) {
        summary = `🔷 ${preset.storedSpells.join(' + ')}`;
      }
      if (!summary) return '';
      return `<button type="button" data-action="spells:configure-preset" data-spell-id="${UI.escapeAttr(meta.spellId)}" data-kind="${UI.escapeAttr(meta.kind)}" data-tier="${UI.escapeAttr(meta.tier || '')}" data-ctg-kind="${UI.escapeAttr(meta.ctgKind || '')}" class="text-[10px] px-1.5 py-0.5 rounded bg-indigo-950/80 hover:bg-indigo-800/80 text-indigo-200 border border-indigo-700/70 font-semibold truncate transition cursor-pointer" style="max-width:220px" title="Click to edit saved preset">${UI.escapeHtml(summary)}</button>`;
    }

    function notifyIfActionOverused(castOut, sourceLabel = '') {
      const ao = castOut && castOut.actionOutcome;
      if (ao && ao.alreadySpent && typeof showDiceTopToast === 'function') {
        const roundNum = ao.round || Number(character?.encounterRound || character?.tactical?.round) || 1;
        showDiceTopToast({
          icon: '⚠️',
          title: 'Extra Action Used',
          breakdown: `${ao.spentLabel || 'Action'} was already spent in Round ${roundNum}${sourceLabel ? ' • ' + sourceLabel : ''}.`,
          total: 'Extra Action'
        }, { stack: true, toastId: 'action-economy-overuse-toast' });
      }
    }

    function buildBuffCancelAction(safeName, onCancel) {
      return {
        label: '✕ Cancel',
        className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-950/90 hover:bg-rose-900 text-rose-200 border border-rose-700/70 transition cursor-pointer',
        onClick: () => {
          let refunded = false;
          if (typeof onCancel === 'function') {
            refunded = onCancel() !== false;
          }
          if (refunded) {
            showDiceTopToast({
              icon: '↩️',
              title: `${safeName} — Cancelled`,
              breakdown: 'Spell cast cancelled and slot refunded.',
              total: 'Refunded'
            });
          }
        }
      };
    }

    function openBuffTargetToaster(spellItem, buffSpec, effCl, opts = {}) {
      const slotLabel = opts.slotLabel || 'Spell Slot Expended';
      const icon = opts.icon || '✨';
      const chosenEnergy = opts.chosenEnergy || null;
      const partyTargets = (typeof getCampaignPartyTargets === 'function') ? getCampaignPartyTargets() : [];
      const capHint = buffSpec.maxTargetsPerCl ? ` • Max ${buffSpec.maxTargetsPerCl} targets` : '';
      const displayName = chosenEnergy ? `${buffSpec.name} (${chosenEnergy})` : buffSpec.name;
      const safeName = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(displayName) : displayName;
      const safeSummary = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(buffSpec.summaryText) : buffSpec.summaryText;
      const safeDur = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(buffSpec.durationText) : buffSpec.durationText;
      const safeSlot = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(slotLabel) : slotLabel;

      const sendToTargets = (ids, includeSelf, labelDesc) => {
        let offerId = null;
        if (ids.length > 0 && typeof sendCampaignBuffOffer === 'function') {
          const sent = sendCampaignBuffOffer(spellItem, ids, { cl: effCl, chosenEnergy });
          if (sent && sent.offer) offerId = sent.offer.offerId;
        }
        if (includeSelf) {
          const applied = applySpellBuffToCharacter(spellItem, effCl, { chosenEnergy, slotLabel, icon, silentToast: ids.length > 0 });
          if (applied && offerId) applied._outgoingOfferId = offerId;
        }
        if (ids.length > 0) {
          showDiceTopToast({
            icon: '📡',
            title: `${safeName} ➔ ${labelDesc}`,
            breakdown: `Sent live V3 buff (${safeSummary} • CL ${effCl} • ${safeDur}) • ${safeSlot}`,
            total: `📡 ${ids.length + (includeSelf ? 1 : 0)}`
          });
        }
      };

      const actions = [];
      if (buffSpec.targetMode === 'party') {
        if (partyTargets.length > 0) {
          const pcTargets = partyTargets.filter(p => !p.isNpc);
          const groupPool = pcTargets.length > 0 ? pcTargets : partyTargets;
          const cap = Number(buffSpec.maxTargetsPerCl) || 0;
          const allIdsSelf = cap > 0 ? groupPool.slice(0, Math.max(0, cap - 1)).map(p => p.charId) : groupPool.map(p => p.charId);
          const allIdsOnly = cap > 0 ? groupPool.slice(0, cap).map(p => p.charId) : groupPool.map(p => p.charId);
          actions.push({
            label: `🛡️ Self & All Allies (${allIdsSelf.length + 1})`,
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-700 hover:bg-emerald-600 text-white border border-emerald-400 transition shadow cursor-pointer',
            onClick: () => sendToTargets(allIdsSelf, true, `Self & ${allIdsSelf.length} Allies`)
          });
          actions.push({
            label: `📡 All Allies Only (${allIdsOnly.length})`,
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-700 hover:bg-indigo-600 text-white border border-indigo-400 transition shadow cursor-pointer',
            onClick: () => sendToTargets(allIdsOnly, false, `${allIdsOnly.length} Allies`)
          });
          partyTargets.slice(0, 6).forEach(p => {
            const pSafe = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(p.name) : p.name;
            actions.push({
              label: `${p.online ? '🟢' : '📡'} ${pSafe}`,
              className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-indigo-700 text-indigo-200 border border-indigo-500/60 transition cursor-pointer',
              onClick: () => sendToTargets([p.charId], false, pSafe)
            });
          });
        }
        actions.push({
          label: `🛡️ Self Only`,
          className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-900 hover:bg-emerald-800 text-emerald-100 border border-emerald-500/70 transition cursor-pointer',
          onClick: () => applySpellBuffToCharacter(spellItem, effCl, { chosenEnergy, slotLabel, icon })
        });
      } else {
        actions.push({
          label: `🛡️ Self (${safeSummary})`,
          className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-700 hover:bg-emerald-600 text-white border border-emerald-400 transition shadow cursor-pointer',
          onClick: () => applySpellBuffToCharacter(spellItem, effCl, { chosenEnergy, slotLabel, icon })
        });
        partyTargets.slice(0, 6).forEach(p => {
          const pSafe = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(p.name) : p.name;
          actions.push({
            label: `${p.online ? '🟢' : '📡'} ${pSafe}`,
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-700 hover:bg-indigo-600 text-white border border-indigo-400 transition shadow cursor-pointer',
            onClick: () => sendToTargets([p.charId], false, pSafe)
          });
        });
      }

      actions.push({
        label: buffSpec.targetMode === 'party' ? '🤝 Other Allies (Slot Only)' : '🤝 Other Ally (Slot Only)',
        className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 transition cursor-pointer',
        onClick: () => {
          showDiceTopToast({
            icon: '🤝',
            title: `${safeName} ➔ Ally`,
            breakdown: `Cast on Ally (${safeSummary} • ${safeDur}) • ${safeSlot}`,
            total: '-1 Slot'
          });
        }
      });

      actions.push(buildBuffCancelAction(safeName, opts.onCancel));

      showDiceTopToast({
        icon,
        title: `${safeName} — Select Target`,
        breakdown: `${safeSummary} • CL ${effCl} (${safeDur})${capHint} • ${safeSlot}`,
        total: 'Target?',
        actions
      });
    }

    // Handle casting of any Buff Spell (Personal auto-apply, Energy Type Picker, Single/Party Self vs Ally prompt, or Weapon Target prompt)
    function handleBuffSpellCast(spellItem, cl = 1, slotLabel = 'Spell Slot Expended', icon = '✨', opts = {}) {
      if (!character || !spellItem || typeof RuleEngine === 'undefined' || !RuleEngine.resolveSpellBuffSpec) {
        return false;
      }
      const effCl = Math.max(1, Number(cl || spellItem.casterLevel || character.level) || 1);
      const dialValues = (opts && opts.dialValues && typeof opts.dialValues === 'object')
        ? opts.dialValues
        : (spellItem.dialValues && typeof spellItem.dialValues === 'object' ? spellItem.dialValues : null);
      const effSpellItem = dialValues ? { ...spellItem, dialValues } : spellItem;
      const cancelFn = (opts && typeof opts.onCancel === 'function')
        ? opts.onCancel
        : ((opts && typeof opts.undoToCount === 'number' && typeof CharStore !== 'undefined' && typeof CharStore.getHistoryCounts === 'function' && typeof CharStore.undo === 'function')
          ? () => {
              const cur = CharStore.getHistoryCounts().undo;
              const steps = cur - opts.undoToCount;
              if (steps <= 0 || steps > 4) return false;
              for (let i = 0; i < steps; i++) {
                const isLast = i === steps - 1;
                CharStore.undo({ silent: true, skipRecompute: !isLast });
              }
              if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
              if (typeof saveStateToStorage === 'function') saveStateToStorage(true);
              requestAnimationFrame(() => {
                if (typeof renderAll === 'function') renderAll({ skipRecompute: true });
              });
              return true;
            }
          : null);

      // Special Mechanic Spells: Spell Matrix (Lesser / Standard / Greater) & Contingency (immutable ID lookup)
      const specialMeta = resolveSpecialSpellMeta(effSpellItem);
      if (specialMeta && specialMeta.kind === 'matrix') {
        document.dispatchEvent(new CustomEvent('e6:open-modal', {
          detail: { kind: 'matrix', preset: { spellId: specialMeta.spellId, tier: specialMeta.tier, casterLevel: effCl, slotAlreadySpent: true, onCancel: cancelFn } }
        }));
        return true;
      }
      if (specialMeta && specialMeta.kind === 'contingency') {
        document.dispatchEvent(new CustomEvent('e6:open-modal', {
          detail: { kind: 'contingency', preset: { spellId: specialMeta.spellId, kind: specialMeta.ctgKind, casterLevel: effCl, onCancel: cancelFn } }
        }));
        return true;
      }

      const buffSpec = RuleEngine.resolveSpellBuffSpec(effSpellItem, character, effCl);
      if (!buffSpec || !buffSpec.isBuffSpell) return false;

      const safeSpecName = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(buffSpec.name) : buffSpec.name;
      const partyTargets = (typeof getCampaignPartyTargets === 'function') ? getCampaignPartyTargets() : [];

      // -1. Multi-mode Selectable Buff Spells (e.g. Ruin Delver's Fortune)
      if (Array.isArray(buffSpec.castModes) && buffSpec.castModes.length > 0 && !opts.activeModeId) {
        const actions = buffSpec.castModes.map(m => {
          const lblSafe = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(m.label) : m.label;
          return {
            label: `✨ ${lblSafe}`,
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-800 hover:bg-emerald-700 text-white border border-emerald-500 transition shadow cursor-pointer',
            onClick: () => {
              if (buffSpec.targetMode !== 'self' && partyTargets.length > 0) {
                openBuffTargetToaster({ ...effSpellItem, activeModeId: m.id, activeModeLabel: m.label }, buffSpec, effCl, { slotLabel, icon });
              } else {
                applySpellBuffToCharacter(effSpellItem, effCl, { activeModeId: m.id, activeModeLabel: m.label, dialValues, slotLabel, icon });
              }
            }
          };
        });
        actions.push(buildBuffCancelAction(safeSpecName, cancelFn));
        showDiceTopToast({
          icon: '✨',
          title: `${safeSpecName} — Select Effect`,
          breakdown: `Choose one benefit to activate • CL ${effCl} (${buffSpec.durationText}) • ${slotLabel}`,
          total: 'Choice',
          actions
        });
        return true;
      }

      // If the spell rolls dice strictly for Temp HP (e.g. Aid 1d8+CL, False Life 1d10+CL), let the dice roller run first;
      // applySpellTempHpToSelf will automatically apply the V3 buff modifiers when the player clicks Self!
      const isTempHpDice = (Boolean(buffSpec.tempHpFormula) && /\d*d\d+/i.test(String(buffSpec.tempHpFormula)))
        || (typeof classifySpellOrManeuverEffect === 'function' && classifySpellOrManeuverEffect(effSpellItem) === 'temp_hp');
      const dmgExpr = isTempHpDice ? resolveSpellEffectiveFormula(effSpellItem, effCl) : null;
      if (isTempHpDice && dmgExpr && /\d+d\d+/i.test(dmgExpr)) {
        return false;
      }

      // 0. Energy Choice Spells (Resist Energy, Protection from Energy, Energy Immunity, Mass versions)
      if (buffSpec.ruleFlags && buffSpec.ruleFlags.energyChoice) {
        const ENERGY_TYPES = [
          { type: 'Fire', icon: '🔥', cls: 'bg-orange-700 hover:bg-orange-600 text-white border-orange-400' },
          { type: 'Cold', icon: '❄️', cls: 'bg-sky-700 hover:bg-sky-600 text-white border-sky-400' },
          { type: 'Acid', icon: '🧪', cls: 'bg-emerald-700 hover:bg-emerald-600 text-white border-emerald-400' },
          { type: 'Electricity', icon: '⚡', cls: 'bg-amber-600 hover:bg-amber-500 text-white border-amber-300' },
          { type: 'Sonic', icon: '🔊', cls: 'bg-purple-700 hover:bg-purple-600 text-white border-purple-400' }
        ];
        let valSuffix = '';
        if (buffSpec.evaluatedEnergyRes > 0) valSuffix = ` ${buffSpec.evaluatedEnergyRes}`;
        else if (buffSpec.evaluatedProtectionPool > 0) valSuffix = ` (${buffSpec.evaluatedProtectionPool} HP)`;
        else if (buffSpec.ruleFlags.energyImmunity) valSuffix = ' (Immune)';

        const actions = ENERGY_TYPES.map(e => ({
          label: `${e.icon} ${e.type}${valSuffix}`,
          className: `px-2.5 py-1 rounded-lg text-[11px] font-bold border transition shadow cursor-pointer ${e.cls}`,
          onClick: () => {
            if (buffSpec.targetMode !== 'self' && partyTargets.length > 0) {
              openBuffTargetToaster(effSpellItem, buffSpec, effCl, { chosenEnergy: e.type, slotLabel, icon: e.icon, onCancel: cancelFn });
            } else {
              applySpellBuffToCharacter(effSpellItem, effCl, { chosenEnergy: e.type, dialValues, slotLabel, icon: e.icon });
            }
          }
        }));

        if (buffSpec.targetMode !== 'self' && partyTargets.length === 0) {
          actions.push({
            label: '🤝 Ally Only (Slot Only)',
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 transition cursor-pointer',
            onClick: () => {
              showDiceTopToast({
                icon: '🤝',
                title: `${safeSpecName} ➔ Ally`,
                breakdown: `Cast on Ally (${buffSpec.summaryText} • ${buffSpec.durationText}) • ${slotLabel}`,
                total: '-1 Slot'
              });
            }
          });
        }

        actions.push(buildBuffCancelAction(safeSpecName, cancelFn));

        showDiceTopToast({
          icon: '🛡️',
          title: `${safeSpecName} — Select Energy Type`,
          breakdown: `Choose energy type for Self${buffSpec.targetMode === 'party' ? ' & Party' : ''} • CL ${effCl} (${buffSpec.durationText}) • ${slotLabel}`,
          total: 'Energy?',
          actions
        });
        return true;
      }

      // 1. Weapon-Targeted Buff Spells (Greater Mighty Wallop, Mighty Wallop, Magic Weapon, Greater Magic Weapon, Keen Edge)
      if (buffSpec.targetMode === 'weapon') {
        const eligibleWeapons = getEligibleBuffWeapons(buffSpec, character.weapons || []);

        const actions = eligibleWeapons.map(wep => {
          let btnLabel = `⚔️ ${wep.name}`;
          if (buffSpec.sizeModifier?.targetType === 'weapon' && RuleEngine.stepDamageDice) {
            const oldDice = wep.weapon?.damageDice || wep.dice || '1d8';
            const steps = buffSpec.sizeModifier.scaling?.type === 'per_caster_level'
              ? Math.min(buffSpec.sizeModifier.scaling.maxSteps || 5, Math.floor(effCl / (buffSpec.sizeModifier.scaling.clDivisor || 4)))
              : (buffSpec.sizeModifier.scaling?.steps || 1);
            const newDice = RuleEngine.stepDamageDice(oldDice, steps);
            btnLabel = `⚔️ ${wep.name} (${oldDice} ➔ ${newDice})`;
          }
          return {
            label: btnLabel,
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-700 hover:bg-amber-600 text-white border border-amber-400 transition shadow cursor-pointer',
            onClick: () => applySpellBuffToCharacter(effSpellItem, effCl, { targetWeapon: wep.name, dialValues })
          };
        });

        partyTargets.slice(0, 6).forEach(p => {
          const pSafe = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(p.name) : p.name;
          const bNameSafe = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(buffSpec.name) : buffSpec.name;
          const bSumSafe = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(buffSpec.summaryText) : buffSpec.summaryText;
          const slotSafe = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(slotLabel) : slotLabel;
          actions.push({
            label: `📡 ${pSafe}'s Weapon`,
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-700 hover:bg-indigo-600 text-white border border-indigo-400 transition shadow cursor-pointer',
            onClick: () => {
              if (typeof sendCampaignBuffOffer === 'function') {
                sendCampaignBuffOffer(effSpellItem, [p.charId], { cl: effCl });
              }
              showDiceTopToast({
                icon: '📡',
                title: `${bNameSafe} ➔ ${pSafe}'s Weapon`,
                breakdown: `Sent live weapon buff (${bSumSafe} • CL ${effCl}) — ${pSafe} picks their weapon on Accept • ${slotSafe}`,
                total: '📡 Sent'
              });
            }
          });
        });

        actions.push({
          label: '🤝 Ally Weapon (Slot Only)',
          className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 transition cursor-pointer',
          onClick: () => {
            showDiceTopToast({
              icon: '🤝',
              title: `${safeSpecName} (Ally's Weapon)`,
              breakdown: `Cast on ally's weapon (${buffSpec.summaryText}) • ${slotLabel}`,
              total: '-1 Slot'
            });
          }
        });

        actions.push(buildBuffCancelAction(safeSpecName, cancelFn));

        showDiceTopToast({
          icon: '⚔️',
          title: `${safeSpecName} — Select Weapon`,
          breakdown: eligibleWeapons.length > 0
            ? `${buffSpec.summaryText} • CL ${effCl} (${buffSpec.durationText}) • ${slotLabel}`
            : `No eligible personal weapon (${buffSpec.summaryText}) • Select Ally Weapon if casting on party member`,
          total: 'Target?',
          actions
        });
        return true;
      }

      // 2. Personal Range Buffs (Primal Senses, Primal Instinct, Divine Favor, Divine Power, Righteous Might, Shield, Justice of the Wyrm King, etc.)
      if (buffSpec.targetMode === 'self') {
        applySpellBuffToCharacter(effSpellItem, effCl, { dialValues, slotLabel, icon });
        return true;
      }

      // 3. Touch / Single-Target or Party Buffs (Bull's Strength, Shield of Faith, Barkskin, Bless, Prayer, Haste, Mass Buffs, etc.)
      openBuffTargetToaster(effSpellItem, buffSpec, effCl, { slotLabel, icon, onCancel: cancelFn });
      return true;
    }
    window.handleBuffSpellCast = handleBuffSpellCast;

    // General V3 Cast-Time Tactical Dial (dialCost: 'spellSlot') prompt shared by Play and Spells tabs
    function openSpellSlotDialPrompt(spellItem, opts = {}) {
      if (!character || !spellItem || typeof RuleEngine === 'undefined' || typeof RuleEngine.getSpellCastSlotDials !== 'function') {
        return false;
      }
      const dials = RuleEngine.getSpellCastSlotDials(spellItem, character);
      if (!dials || dials.length === 0) return false;
      const dial = dials[0];
      const baseDialValues = {};
      dials.forEach(d => { baseDialValues[d.varKey] = 0; });

      const primDiscRaw = String(opts.primaryDiscipline || 'spontaneous').toLowerCase();
      const primDisc = (primDiscRaw === 'clericconversion' || primDiscRaw === 'divine') ? 'divine' : (primDiscRaw === 'prepared' ? 'prepared' : 'spontaneous');
      const primLvl = Math.max(0, Number(opts.primaryLevel) || 0);
      const isPrimAtWill = Boolean(opts.isPrimaryAtWill);
      const primIdx = opts.primaryStoreIdx !== undefined ? Number(opts.primaryStoreIdx) : -1;
      const primInstId = opts.primaryInstanceId ? String(opts.primaryInstanceId) : '';
      const primIsDom = Boolean(opts.isPrimaryDomain);
      const sc = character.spellcasting || {};
      const sv = typeof getSpellsView === 'function' ? getSpellsView() : null;
      const sacOptions = [];

      const resolveSlotArr = (arrVal, mapVal, fallbackArr) => {
        if (Array.isArray(arrVal) && arrVal.length) return arrVal;
        if (Array.isArray(mapVal) && mapVal.length) return mapVal;
        if (mapVal && typeof mapVal === 'object') {
          const vals = Object.values(mapVal).filter(x => x && typeof x === 'object');
          if (vals.length) return vals;
        }
        return Array.isArray(fallbackArr) ? fallbackArr : [];
      };
      const spSlots = resolveSlotArr(sv?.slotsByLevelView?.spontaneousArray, sv?.slotsByLevelView?.spontaneous, sc.slots);
      const prepSlots = resolveSlotArr(sv?.slotsByLevelView?.preparedArray, sv?.slotsByLevelView?.prepared, sc.preparedSlots);
      const divSlots = resolveSlotArr(sv?.slotsByLevelView?.divineArray, sv?.slotsByLevelView?.divine, sc.divineSlots);

      for (let L = dial.minLevel; L <= dial.maxLevel; L++) {
        const spSl = spSlots.find(sl => sl && Number(sl.level) === L);
        if (spSl) {
          const rem = Math.max(0, (Number(spSl.daily) || 0) - (Number(spSl.used) || 0)) - (primDisc === 'spontaneous' && !isPrimAtWill && L === primLvl ? 1 : 0);
          if (rem > 0) {
            sacOptions.push({
              lvl: L,
              label: `🔥 Burn Lv ${L} Spont (${rem} left)`,
              sac: { discipline: 'spontaneous', level: L }
            });
          }
        }
        const prSl = prepSlots.find(sl => sl && Number(sl.level) === L);
        if (prSl) {
          const daily = Number(prSl.daily) || 0;
          const used = (Number(prSl.used) || 0) + (primDisc === 'prepared' && L === primLvl ? 1 : 0);
          if (used < daily) {
            const uncastRows = (sc.preparedSpells || []).map((row, idx) => ({ row, idx })).filter(x => {
              if (!x.row || x.row.isCast || x.row.cast) return false;
              if (primDisc === 'prepared' && ((primInstId && x.row.instanceId === primInstId) || (primIdx >= 0 && x.idx === primIdx))) return false;
              const mm = typeof getPreparedSpellMetamagicInfo === 'function' ? getPreparedSpellMetamagicInfo(x.row) : { effectiveSlotLevel: Number(x.row.level) || 0 };
              return mm.effectiveSlotLevel === L;
            });
            const openCap = Math.max(0, daily - used) - uncastRows.length;
            if (openCap > 0) {
              sacOptions.push({
                lvl: L,
                label: `📖 Burn Open Lv ${L} Prep`,
                sac: { discipline: 'prepared', level: L }
              });
            } else if (uncastRows.length > 0) {
              uncastRows.slice(0, 2).forEach(x => {
                sacOptions.push({
                  lvl: L,
                  label: `📖 Burn Lv ${L}: ${x.row.name}`,
                  sac: { discipline: 'prepared', level: L, index: x.idx, ...(x.row.instanceId ? { instanceId: x.row.instanceId } : {}) }
                });
              });
            }
          }
        }
        const dvSl = divSlots.find(sl => sl && Number(sl.level) === L);
        if (dvSl) {
          const daily = Number(dvSl.daily) || 0;
          const used = (Number(dvSl.used) || 0) + (primDisc === 'divine' && L === primLvl ? 1 : 0);
          const domDaily = Number(dvSl.domainDaily) || 0;
          const domUsed = (Number(dvSl.domainUsed) || 0) + (primDisc === 'divine' && primIsDom && L === primLvl ? 1 : 0);
          const regDaily = dvSl.regularDaily !== undefined ? Number(dvSl.regularDaily) : Math.max(0, daily - domDaily);
          const regUsed = Math.max(0, used - domUsed);
          if (used < daily && regUsed < regDaily) {
            const uncastReg = (sc.divineSpells || []).map((row, idx) => ({ row, idx })).filter(x => {
              if (!x.row || x.row.isCast || x.row.cast || x.row.isDomainSpell) return false;
              if (primDisc === 'divine' && ((primInstId && x.row.instanceId === primInstId) || (primIdx >= 0 && x.idx === primIdx))) return false;
              const mm = typeof getPreparedSpellMetamagicInfo === 'function' ? getPreparedSpellMetamagicInfo(x.row) : { effectiveSlotLevel: Number(x.row.level) || 0 };
              return mm.effectiveSlotLevel === L;
            });
            const openReg = Math.max(0, regDaily - regUsed) - uncastReg.length;
            if (openReg > 0) {
              sacOptions.push({
                lvl: L,
                label: `✨ Burn Open Lv ${L} Divine`,
                sac: { discipline: 'divine', level: L, isDomain: false }
              });
            } else if (uncastReg.length > 0) {
              uncastReg.slice(0, 2).forEach(x => {
                sacOptions.push({
                  lvl: L,
                  label: `✨ Burn Lv ${L}: ${x.row.name}`,
                  sac: { discipline: 'divine', level: L, isDomain: false, index: x.idx, ...(x.row.instanceId ? { instanceId: x.row.instanceId } : {}) }
                });
              });
            }
          }
        }
      }

      if (sacOptions.length === 0) {
        return false;
      }

      const safeSpell = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(spellItem.name || 'Spell') : (spellItem.name || 'Spell');
      const safeDial = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(dial.name || 'Augment') : (dial.name || 'Augment');
      const actions = [
        {
          label: '✨ Cast Base (No Sacrifice)',
          className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-700 hover:bg-emerald-600 text-white border border-emerald-400 transition shadow cursor-pointer',
          onClick: () => {
            if (typeof opts.onProceed === 'function') {
              opts.onProceed({ dialValues: { ...baseDialValues, [dial.varKey]: 0 }, sacrificedSlot: null });
            }
          }
        }
      ];
      sacOptions.forEach(opt => {
        const safeLbl = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(opt.label) : opt.label;
        actions.push({
          label: safeLbl,
          className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-700 hover:bg-amber-600 text-white border border-amber-400 transition shadow cursor-pointer',
          onClick: () => {
            if (typeof opts.onProceed === 'function') {
              opts.onProceed({ dialValues: { ...baseDialValues, [dial.varKey]: opt.lvl }, sacrificedSlot: opt.sac });
            }
          }
        });
      });
      actions.push({
        label: 'Cancel',
        className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 transition cursor-pointer',
        onClick: () => {}
      });

      showDiceTopToast({
        icon: '🔮',
        title: `${safeSpell} — ${safeDial}`,
        breakdown: `Optional cast-time slot sacrifice (@${dial.varKey}) on top of Level ${primLvl} spell slot.`,
        total: 'Augment?',
        actions
      });
      return true;
    }
    handleBuffSpellCast.openSlotDialPrompt = openSpellSlotDialPrompt;

    function getDivineSpontaneousProfile(char = character) {
      const base = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveDivineSpontaneousProfile === 'function')
        ? RuleEngine.resolveDivineSpontaneousProfile(char)
        : null;
      const energyPolicy = (typeof resolveClericEnergyPolicy === 'function') ? resolveClericEnergyPolicy(char) : null;
      if (base) {
        const forcedMode = energyPolicy && energyPolicy.forcedMode ? energyPolicy.forcedMode : null;
        if (forcedMode) {
          const energyChannel = forcedMode === 'inflict' ? 'negative' : 'positive';
          const clericConvType = base.hasDomainAcf ? 'domain' : forcedMode;
          const druidConvType = base.hasRejuvAcf ? 'rejuvenation' : 'sna';
          const allowedTypes = [];
          if (base.hasCleric) allowedTypes.push(clericConvType);
          if (base.hasDruid) allowedTypes.push(druidConvType);
          const conversionType = (base.conversionType === 'sna' || base.conversionType === 'rejuvenation')
            ? druidConvType
            : (base.hasCleric ? clericConvType : base.conversionType);
          return {
            ...base,
            energyChannel,
            isRebuke: energyChannel === 'negative',
            clericMode: forcedMode,
            clericConvType,
            druidConvType,
            allowedTypes,
            conversionType
          };
        }
        return base;
      }
      const mode = (energyPolicy && energyPolicy.forcedMode) || (char?.spellcasting?.clericSpontaneousMode === 'inflict' ? 'inflict' : 'cure');
      return {
        hasKnownClasses: false,
        hasCleric: false,
        hasDruid: false,
        energyChannel: mode === 'inflict' ? 'negative' : 'positive',
        isRebuke: mode === 'inflict',
        clericMode: mode,
        acf: 'default',
        hasDomainAcf: false,
        hasRejuvAcf: false,
        spontaneousDomain: null,
        canConvert: false,
        conversionType: null,
        allowedTypes: [],
        minLevel: 0,
        maxLevel: 9,
        allowDomainSlot: false
      };
    }

    function getDivineSpontaneousTargetInfo(lvl, cl = 6, conversionType = 'cure', opts = {}) {
      const type = String(conversionType || '').toLowerCase().trim();
      if (!type) return null;
      const baseCl = Math.max(1, Number(cl) || 6);
      const effCl = type === 'cure'
        ? getSpellEffectiveCl({ name: 'Cure Light Wounds', school: 'Conjuration', subschool: 'healing' }, baseCl)
        : baseCl;
      const resolvedOpts = { ...(opts || {}) };
      if (type === 'domain' && (!resolvedOpts.domainName || !Array.isArray(resolvedOpts.domainSpells))) {
        const profile = getDivineSpontaneousProfile(character);
        const chosenDoms = (typeof getCharacterClericDomains === 'function') ? getCharacterClericDomains(character) : [];
        const domName = resolvedOpts.domainName || profile.spontaneousDomain || chosenDoms[0] || '';
        const catalog = (typeof getClericDomainsCatalog === 'function') ? getClericDomainsCatalog() : {};
        const domObj = domName ? catalog[domName] : null;
        if (domName) resolvedOpts.domainName = domName;
        if (domObj && Array.isArray(domObj.spells)) resolvedOpts.domainSpells = domObj.spells;
      }
      const rs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
        ? RuleEngine.getActiveRuleset(typeof character !== 'undefined' ? character : null, { allowNull: true })
        : null;
      if (rs && typeof rs.resolveDivineSpontaneousTarget === 'function') {
        return rs.resolveDivineSpontaneousTarget(type, lvl, effCl, resolvedOpts);
      }
      return null;
    }

    function getClericSpontaneousSpellInfo(lvl, cl = 6, mode = 'cure', opts = {}) {
      const low = String(mode || 'cure').toLowerCase().trim();
      const normalized = ['inflict', 'sna', 'domain', 'rejuvenation'].includes(low) ? low : 'cure';
      return getDivineSpontaneousTargetInfo(lvl, cl, normalized, opts);
    }

    function openDivineSpontaneousConfigModal() {
      if (window.CalmModals && typeof window.CalmModals.openDivineSpontaneousConfigModal === 'function' && window.CalmModals.openDivineSpontaneousConfigModal()) {
        return;
      }
      const existing = document.getElementById('divineSpontaneousConfigModal');
      if (existing) existing.remove();
      const profile = getDivineSpontaneousProfile(character);
      const energyPolicy = resolveClericEnergyPolicy(character);
      const chosenDomains = (typeof getCharacterClericDomains === 'function') ? getCharacterClericDomains(character) : [];
      const curClericAcf = profile.clericAcf || (profile.hasDomainAcf ? 'domain' : 'default');
      const curDruidAcf = profile.druidAcf || (profile.hasRejuvAcf ? 'rejuvenation' : 'default');
      const curDom = profile.spontaneousDomain || chosenDomains[0] || '';
      const curChannelPref = String(character?.spellcasting?.divineSpontaneousChannel || (profile.conversionType === 'sna' || profile.conversionType === 'rejuvenation' ? 'druid' : 'cleric')).toLowerCase();

      const modal = document.createElement('div');
      modal.id = 'divineSpontaneousConfigModal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('data-calm-modal', '1');
      modal.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4';
      modal.innerHTML = `
        <div class="calm-modal-card bg-slate-900 border border-amber-500/60 rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
          <div class="calm-modal-head px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
            <h3 class="calm-modal-title text-sm font-extrabold text-amber-300 flex items-center gap-2">
              <span>✨</span>
              <span>Divine Spontaneous Casting (3.5e RAW)</span>
            </h3>
            <button type="button" data-action="spells:close-spontaneous-config" class="calm-modal-close text-slate-400 hover:text-white text-sm font-bold px-2 py-0.5 rounded cursor-pointer">✕</button>
          </div>
          <div class="calm-modal-body p-4 space-y-3 text-xs text-slate-200">
            ${profile.hasCleric ? `
              <div class="space-y-2 p-3 rounded-lg bg-slate-950/80 border border-slate-800">
                <div class="font-bold text-amber-300">Cleric Spontaneous Casting</div>
                <label class="flex items-start gap-2 cursor-pointer">
                  <input type="radio" name="divine-spont-acf" value="default" ${curClericAcf !== 'domain' ? 'checked' : ''} class="mt-0.5">
                  <span><strong>Standard (PHB p. 32):</strong> Convert non-domain spells into <strong>${profile.clericMode === 'inflict' ? 'Inflict Wounds' : 'Cure Wounds'}</strong> (Level 0–9).</span>
                </label>
                ${!energyPolicy.locked ? (
                  character?.spellcasting?.energyChannelLocked
                    ? `<div class="pl-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                        <span>🔒 <strong>Permanent Choice (PHB p. 32):</strong> ${profile.clericMode === 'inflict' ? 'Negative Energy (Inflict / Rebuke)' : 'Positive Energy (Cure / Turn)'}</span>
                        <button type="button" data-action="spells:dm-reset-neutral-energy" class="px-2 py-0.5 rounded bg-slate-800 hover:bg-rose-950 border border-slate-600 hover:border-rose-500 text-[10px] font-bold text-slate-300 hover:text-rose-200 cursor-pointer">DM Reset</button>
                      </div>`
                    : `<div class="pl-4 space-y-1.5">
                        <div class="text-[11px] text-amber-200/90">Neutral Cleric (PHB p. 32): Choose your permanent energy channel (cannot be reversed without DM Reset):</div>
                        <div class="flex flex-wrap gap-2">
                          <button type="button" data-action="spells:lock-neutral-energy" data-mode="cure" class="px-2.5 py-1 rounded ${profile.clericMode === 'cure' ? 'bg-emerald-950 border-emerald-500 text-emerald-200' : 'bg-slate-800 border-slate-600 text-slate-200'} hover:bg-emerald-900 border text-[11px] font-bold cursor-pointer">💚 Lock Positive (Cure / Turn)</button>
                          <button type="button" data-action="spells:lock-neutral-energy" data-mode="inflict" class="px-2.5 py-1 rounded ${profile.clericMode === 'inflict' ? 'bg-rose-950 border-rose-500 text-rose-200' : 'bg-slate-800 border-slate-600 text-slate-200'} hover:bg-rose-900 border text-[11px] font-bold cursor-pointer">💀 Lock Negative (Inflict / Rebuke)</button>
                        </div>
                      </div>`
                ) : `<div class="pl-4 text-[11px] text-slate-400">🔒 ${UI.escapeHtml(energyPolicy.reason)}</div>`}
                <label class="flex items-start gap-2 cursor-pointer pt-1">
                  <input type="radio" name="divine-spont-acf" value="domain" ${curClericAcf === 'domain' ? 'checked' : ''} class="mt-0.5">
                  <span><strong>Spontaneous Domain Casting (PHB II p. 37 ACF):</strong> Replaces Cure/Inflict conversion with your chosen Domain's spells (Level 1–9). Turn/Rebuke Undead is unchanged.</span>
                </label>
                <div class="pl-4">
                  <label class="block text-[11px] text-slate-400 mb-1">Spontaneous Domain:</label>
                  <select id="divine-spont-domain-select" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white">
                    ${chosenDomains.length > 0
                      ? chosenDomains.map(d => `<option value="${UI.escapeAttr(d)}" ${d === curDom ? 'selected' : ''}>${UI.escapeHtml(d)} Domain</option>`).join('')
                      : '<option value="">Select Cleric Domains first</option>'
                    }
                  </select>
                </div>
              </div>
            ` : ''}
            ${profile.hasDruid ? `
              <div class="space-y-2 p-3 rounded-lg bg-slate-950/80 border border-slate-800">
                <div class="font-bold text-emerald-300">Druid Spontaneous Casting</div>
                <label class="flex items-start gap-2 cursor-pointer">
                  <input type="radio" name="divine-spont-druid-acf" value="default" ${curDruidAcf !== 'rejuvenation' ? 'checked' : ''} class="mt-0.5">
                  <span><strong>Summon Nature's Ally (PHB p. 35):</strong> Convert prepared spells (Level 1–9) into <strong>Summon Nature's Ally I–IX</strong> (1 Round casting time).</span>
                </label>
                <label class="flex items-start gap-2 cursor-pointer pt-1">
                  <input type="radio" name="divine-spont-druid-acf" value="rejuvenation" ${curDruidAcf === 'rejuvenation' ? 'checked' : ''} class="mt-0.5">
                  <span><strong>Spontaneous Rejuvenation (PHB II p. 39 ACF):</strong> Replaces SNA; expend a Level 1–9 spell (Standard Action) to grant allies within 30 ft. <strong>Fast Healing = Spell Level</strong> for 3 rounds.</span>
                </label>
              </div>
            ` : ''}
            ${(profile.hasCleric && profile.hasDruid) ? `
              <div class="space-y-1 p-3 rounded-lg bg-slate-950/80 border border-slate-800">
                <div class="font-bold text-sky-300">Active Multiclass Conversion Channel</div>
                <select id="divine-spont-channel-select" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white">
                  <option value="cleric" ${curChannelPref === 'cleric' ? 'selected' : ''}>Cleric (${profile.hasDomainAcf ? 'Spontaneous Domain' : (profile.clericMode === 'inflict' ? 'Inflict Wounds' : 'Cure Wounds')})</option>
                  <option value="druid" ${curChannelPref === 'druid' ? 'selected' : ''}>Druid (${profile.hasRejuvAcf ? 'Spontaneous Rejuvenation' : "Summon Nature's Ally"})</option>
                </select>
              </div>
            ` : ''}
          </div>
          <div class="calm-modal-foot px-4 py-3 bg-slate-950 border-t border-slate-800 flex justify-end gap-2">
            <button type="button" data-action="spells:close-spontaneous-config" class="calm-modal-btn-secondary px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer">Cancel</button>
            <button type="button" data-action="spells:apply-spontaneous-config" class="calm-modal-btn-primary px-3.5 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer">Save</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
    }

    function applyDivineSpontaneousConfigModal() {
      const calmModalId = window.CalmModals?.IDS?.DIVINE_SPONT || 'calm-modal-divine-spont';
      const calmOpen = Boolean(window.CalmModals && typeof window.CalmModals.isOpen === 'function' && window.CalmModals.isOpen(calmModalId));
      const modal = document.getElementById(calmOpen ? calmModalId : 'divineSpontaneousConfigModal');
      if (!modal) return;
      const profile = getDivineSpontaneousProfile(character);
      const clericRadio = modal.querySelector('input[name="divine-spont-acf"]:checked');
      const druidRadio = modal.querySelector('input[name="divine-spont-druid-acf"]:checked');
      const domSel = modal.querySelector('#divine-spont-domain-select');
      const chanSel = modal.querySelector('#divine-spont-channel-select');

      const clericAcf = (profile.hasCleric && clericRadio && clericRadio.value === 'domain') ? 'domain' : 'default';
      const druidAcf = (profile.hasDruid && druidRadio && druidRadio.value === 'rejuvenation') ? 'rejuvenation' : 'default';

      const payload = {
        clericAcf,
        druidAcf,
        spontaneousDomain: domSel ? domSel.value : undefined,
        divineSpontaneousChannel: chanSel ? chanSel.value : undefined
      };
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/setDivineSpontaneousConfig',
          payload,
          meta: { label: `Update Divine Spontaneous Casting (${clericAcf}/${druidAcf})` }
        });
      } else {
        if (!character.spellcasting) character.spellcasting = {};
        character.spellcasting.clericSpontaneousAcf = clericAcf;
        character.spellcasting.druidSpontaneousAcf = druidAcf;
        if (payload.spontaneousDomain !== undefined) character.spellcasting.spontaneousDomain = payload.spontaneousDomain;
        if (payload.divineSpontaneousChannel !== undefined) character.spellcasting.divineSpontaneousChannel = payload.divineSpontaneousChannel;
        saveStateToStorage(true);
      }
      if (calmOpen && window.CalmModals && typeof window.CalmModals.close === 'function') {
        window.CalmModals.close(calmModalId);
      } else {
        modal.remove();
      }
      renderAll();
    }

    function toggleClericSpontaneousMode() {
      const policy = resolveClericEnergyPolicy(character);
      if (policy.locked && policy.forcedMode) {
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/toggleClericSpontaneousMode',
            payload: { mode: policy.forcedMode },
            meta: { label: 'Cleric Energy Channel Locked' }
          });
        } else {
          if (!character.spellcasting) character.spellcasting = {};
          character.spellcasting.clericSpontaneousMode = policy.forcedMode;
          saveStateToStorage(true);
        }
        const classesStatus = checkCharacterMagicClasses();
        renderDivineDisciplineView(classesStatus.hasDivine);
        showDiceTopToast({
          icon: policy.forcedMode === 'cure' ? '💚' : '💀',
          title: 'Energy Channel Locked by Alignment / Deity',
          breakdown: policy.reason,
          total: policy.forcedMode === 'cure' ? 'Cure Only' : 'Inflict Only'
        });
        return;
      }
      const cur = character?.spellcasting?.clericSpontaneousMode || 'cure';
      const next = cur === 'cure' ? 'inflict' : 'cure';
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/toggleClericSpontaneousMode',
          payload: { mode: next },
          meta: { label: `Set Cleric Spontaneous Mode (${next})` }
        });
      } else {
        if (!character.spellcasting) character.spellcasting = {};
        character.spellcasting.clericSpontaneousMode = next;
        saveStateToStorage(true);
      }
      const classesStatus = checkCharacterMagicClasses();
      renderDivineDisciplineView(classesStatus.hasDivine);
      showDiceTopToast({
        icon: next === 'cure' ? '💚' : '💀',
        title: next === 'cure' ? 'Positive Energy (Cure Wounds)' : 'Negative Energy (Inflict Wounds)',
        breakdown: next === 'cure'
          ? 'Cleric spontaneous casting channel set to Cure Wounds (Positive Energy).'
          : 'Cleric spontaneous casting channel set to Inflict Wounds (Negative Energy).',
        total: next === 'cure' ? 'Cure' : 'Inflict'
      });
    }

    function castClericSpontaneousConversion(spellIdxOrName, fallbackLvl, instanceId = '') {
      const divList = character?.spellcasting?.divineSpells || [];
      let s = null;
      if (typeof spellIdxOrName === 'number') {
        s = divList[spellIdxOrName];
      } else if (typeof spellIdxOrName === 'string') {
        const cleanName = spellIdxOrName.toLowerCase().trim();
        const effLvlOf = (item) => (typeof getPreparedSpellMetamagicInfo === 'function')
          ? getPreparedSpellMetamagicInfo(item).effectiveSlotLevel
          : (Number(item?.level || 0) || 0);
        if (instanceId) {
          s = divList.find(item => item && item.instanceId && String(item.instanceId) === String(instanceId)) || null;
        }
        if (!s) {
          s = divList.find(item => item && !item.isDomainSpell && !item.isCast && !item.cast
            && (item.name || '').toLowerCase().trim() === cleanName
            && (fallbackLvl === undefined || effLvlOf(item) === Number(fallbackLvl) || Number(item.level || 0) === Number(fallbackLvl)))
            || divList.find(item => item && !item.isDomainSpell
              && (item.name || '').toLowerCase().trim() === cleanName
              && (fallbackLvl === undefined || effLvlOf(item) === Number(fallbackLvl) || Number(item.level || 0) === Number(fallbackLvl)))
            || { name: spellIdxOrName, level: Number(fallbackLvl) || 0, isDomainSpell: false };
        }
      }
      if (!s) return;
      if (s.isDomainSpell) {
        const _rsLblSp = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRulesetDisplayName === 'function') ? RuleEngine.getRulesetDisplayName(character) : 'D&D 3.5e';
        showDiceTopToast({
          icon: '⚜️',
          title: 'Domain Spell Restriction',
          breakdown: `${_rsLblSp} RAW: Cleric Domain spells cannot be spontaneously converted into Cure or Inflict spells.`,
          total: 'Not Allowed'
        });
        return;
      }
      const lvl = (typeof getPreparedSpellMetamagicInfo === 'function' && Array.isArray(s.metamagic) && s.metamagic.length > 0)
        ? getPreparedSpellMetamagicInfo(s).effectiveSlotLevel
        : (Number(s.level ?? fallbackLvl) || 0);
      const { cl } = getDivineCasterInfo();
      const spontProfile = getDivineSpontaneousProfile(character);
      if (!spontProfile || !spontProfile.canConvert || !spontProfile.conversionType) {
        const _rsLblSp2 = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRulesetDisplayName === 'function') ? RuleEngine.getRulesetDisplayName(character) : 'D&D 3.5e';
        showDiceTopToast({
          icon: '⚠️',
          title: 'Spontaneous Conversion Unavailable',
          breakdown: `${_rsLblSp2} RAW: Only Clerics (Cure/Inflict) and Druids (Summon Nature's Ally) can spontaneously convert prepared divine spells.`,
          total: 'Not Allowed'
        });
        return;
      }
      const convType = spontProfile.conversionType;
      if ((convType === 'sna' || convType === 'domain' || convType === 'rejuvenation') && lvl < 1) {
        const _rsLblSp3 = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRulesetDisplayName === 'function') ? RuleEngine.getRulesetDisplayName(character) : 'D&D 3.5e';
        const msg = convType === 'domain'
          ? `${_rsLblSp3} RAW: 0-level orisons cannot be converted into Domain spells (minimum Level 1).`
          : (convType === 'rejuvenation'
            ? `${_rsLblSp3} RAW: 0-level orisons cannot be expended for Spontaneous Rejuvenation (minimum Level 1).`
            : `${_rsLblSp3} RAW: Druids cannot convert 0-level orisons into Summon Nature's Ally (minimum Level 1 spell slot).`);
        showDiceTopToast({
          icon: convType === 'domain' ? '⚜️' : (convType === 'rejuvenation' ? '🌿' : '🐺'),
          title: 'Orison Restriction',
          breakdown: msg,
          total: 'Not Allowed'
        });
        return;
      }
      const spont = getDivineSpontaneousTargetInfo(lvl, cl, convType);
      if (!spont) {
        if (convType === 'domain') {
          showDiceTopToast({
            icon: '⚜️',
            title: 'Select a Spontaneous Domain',
            breakdown: 'Choose your Cleric Domains and select a Spontaneous Domain in the Spontaneous Casting settings.',
            total: 'No Domain'
          });
        }
        return;
      }

      const spellsView = getSpellsView();
      const slot = spellsView?.slotsByLevelView?.divine?.[lvl] || character.spellcasting?.divineSlots?.find(sl => Number(sl.level) === lvl);
      const regDaily = slot ? (slot.regularDaily ?? Math.max(0, (slot.daily || 0) - (slot.domainDaily || 0))) : 0;
      const regUsed = slot ? Math.max(0, (slot.used || 0) - (slot.domainUsed || 0)) : 0;
      if (slot && regUsed < regDaily && slot.used < slot.daily) {
        const resolvedIdx = typeof spellIdxOrName === 'number' ? spellIdxOrName : divList.indexOf(s);
        const actionType = spont.actionType || 'standard';
        const rejuvBuffEntry = convType === 'rejuvenation'
          ? {
            id: 'buff-spontaneous-rejuvenation',
            name: 'Spontaneous Rejuvenation',
            source: 'Druid ACF (PHB II p.39)',
            durationText: '3 rounds (30 ft. aura)',
            durationRounds: 3,
            rounds: 3,
            active: true,
            effects: [{ type: 'defense', fastHealing: spont.fastHealing || lvl }]
          }
          : null;
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/castSpell',
            payload: {
              discipline: 'divineConversion',
              index: resolvedIdx,
              spellIndex: resolvedIdx,
              spellId: s.id,
              spellName: s.name,
              spellLevel: lvl,
              level: lvl,
              isDomain: Boolean(s.isDomainSpell),
              isDomainSpell: Boolean(s.isDomainSpell),
              isSpontaneousConversion: true,
              conversionType: convType,
              convSpellId: spont.id,
              convName: spont.name,
              actionType,
              actionLabel: spont.name,
              ...(rejuvBuffEntry ? { buffEntry: rejuvBuffEntry } : {})
            },
            meta: { label: `Spontaneous Conversion (${s.name} ➔ ${spont.name})` }
          });
          const out = CharStore.getLastOutcome();
          if (!out || (out.status !== 'spell_cast' && out.status !== 'cast_at_will')) {
            showDiceTopToast({
              icon: '⚠️',
              title: 'Spontaneous Conversion Rejected',
              breakdown: `Unable to convert '${s.name}' (${out?.reason || out?.status || 'invalid_state'}).`,
              total: 'Blocked'
            });
            return;
          }
          if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
        } else {
          const mutSlot = character.spellcasting?.divineSlots?.find(sl => Number(sl.level) === lvl);
          if (mutSlot) mutSlot.used++;
          saveStateToStorage(true);
          if (typeof consumeActionEconomy === 'function') consumeActionEconomy(actionType, spont.name);
        }
        renderAll();
        if (spont.effectType === 'summon' || spont.effectType === 'buff' || spont.effectType === 'domain_spell' || !spont.formula) {
          const detailSuffix = spont.effectType === 'buff'
            ? `30 ft. Aura • Fast Healing ${spont.fastHealing || lvl} for 3 rounds`
            : (spont.effectType === 'domain_spell'
              ? `${spont.domainName || 'Domain'} Domain • ${spont.castingTime || 'Standard Action'}`
              : `${spont.castingTime || '1 Round'} • Duration: ${spont.durationText || `${cl} rounds`}`);
          showDiceTopToast({
            icon: spont.icon || '✨',
            title: spont.name,
            breakdown: `${s.name} ➔ ${spont.name} (Level ${lvl} • -1 Slot • ${detailSuffix})`,
            total: spont.effectType === 'buff' ? `FH +${spont.fastHealing || lvl}` : `CL ${cl}`
          });
        } else {
          rollSpellOrManeuverFormula(
            spont.formula,
            `${s.name} ➔ ${spont.name} (Level ${lvl} • -1 Slot)`,
            { name: spont.name, effectType: spont.effectType }
          );
        }
      } else {
        showDiceTopToast({
          icon: '⚠️',
          title: 'No Regular Slots Remaining',
          breakdown: `No Level ${lvl} regular divine spell slots remaining!`,
          total: '0 Slots'
        });
      }
    }
    window.getClericSpontaneousSpellInfo = getClericSpontaneousSpellInfo;
    window.castClericSpontaneousConversion = castClericSpontaneousConversion;

    function castPreparedSpellDirectly(spellIdx, castOpts = {}) {
      const rawS = character?.spellcasting?.preparedSpells?.[spellIdx];
      if (!rawS) return;
      const s = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveEffectiveSpellRecord === 'function')
        ? RuleEngine.resolveEffectiveSpellRecord(rawS, character)
        : rawS;
      const name = s.name;
      const mm = getPreparedSpellMetamagicInfo(s);
      const lvl = mm.effectiveSlotLevel;
      const { cl: baseCl } = getPreparedCasterInfo();
      const cl = getSpellEffectiveCl(s, baseCl);
      const dmgExpr = resolveSpellEffectiveFormula(s, cl);
      const mmTag = mm.badges.length > 0 ? ` [${mm.badges.map(b => b.shortLabel).join(', ')}]` : '';
      const spellsView = getSpellsView();
      const slot = spellsView?.slotsByLevelView?.prepared?.[lvl] || character.spellcasting?.preparedSlots?.find(sl => Number(sl.level) === lvl);
      if (!slot || slot.used >= slot.daily) {
        showDiceTopToast({
          icon: '\u26A0\uFE0F',
          title: 'No Slots Remaining',
          breakdown: `No Level ${lvl} prepared spell slots remaining!`,
          total: '0 Slots'
        });
        return 'no_slots';
      }

      const mutSlot = character.spellcasting?.preparedSlots?.find(sl => Number(sl.level) === lvl) || slot;
      const preCast = getSpellPreCastOptions(s, cl, mutSlot, lvl, {
        discipline: 'prepared',
        spellIdx,
        level: lvl,
        isDomain: false
      });
      if (preCast && Array.isArray(preCast.options) && preCast.options.length > 0) {
        showSpellPreCastChoiceToast(preCast);
        return 'precast_choice';
      }

      if (!castOpts.dialDecisionMade && openSpellSlotDialPrompt(s, {
        cl,
        primaryDiscipline: 'prepared',
        primaryLevel: lvl,
        primaryStoreIdx: spellIdx,
        primaryInstanceId: s.instanceId || '',
        onProceed: (res) => castPreparedSpellDirectly(spellIdx, { ...res, dialDecisionMade: true })
      })) {
        return 'dial_choice';
      }

      const _isPf1Cantrip = (lvl === 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function' && RuleEngine.getActiveRuleset(character, { allowNull: true })?.spellcastingRules?.unlimitedCantrips === true);
      if (_isPf1Cantrip || (slot && slot.used < slot.daily)) {
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          const undoBase = (typeof CharStore.getHistoryCounts === 'function') ? CharStore.getHistoryCounts().undo : null;
          CharStore.dispatch({
            type: 'spells/castSpell',
            payload: {
              discipline: 'prepared',
              index: spellIdx,
              spellIndex: spellIdx,
              instanceId: s.instanceId || undefined,
              spellId: s.id,
              spellName: name,
              spellLevel: lvl,
              level: lvl,
              markPreparedCast: true,
              actionType: { ...s, action: mm.castAction || s.action },
              actionLabel: `${name}${mmTag}`,
              ...(castOpts.sacrificedSlot ? { sacrificedSlot: castOpts.sacrificedSlot } : {}),
              ...(castOpts.dialValues ? { dialValues: castOpts.dialValues } : {})
            },
            meta: { label: `Cast Prepared Spell (${name}${mmTag})` }
          });
          const out = CharStore.getLastOutcome();
          if (!out || (out.status !== 'spell_cast' && out.status !== 'cast_at_will')) return;
          const _atWill = out.status === 'cast_at_will';
          if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
          notifyIfActionOverused(out, `${name}${mmTag}`);
          const _slotLbl = _atWill ? `Level 0 Cantrip (At-Will)${mmTag}` : `Level ${lvl} Prepared Slot Expended${mmTag}`;
          if (handleBuffSpellCast(s, cl, _slotLbl, '📖', { undoToCount: undoBase, dialValues: castOpts.dialValues })) {
            requestAnimationFrame(() => renderAll({ skipRecompute: true }));
            return;
          }
          renderAll({ skipRecompute: true });
          if (dmgExpr) {
            rollSpellOrManeuverFormula(dmgExpr, `${name}${mmTag} (${_atWill ? 'At-Will' : `Level ${lvl} • -1 Slot`})`, s);
          } else {
            showDiceTopToast({
              icon: '📖',
              title: `${name}${mmTag}`,
              breakdown: _slotLbl,
              total: _atWill ? 'At-Will' : '-1 Slot',
            });
          }
          return;
        } else {
          if (!_isPf1Cantrip && mutSlot) mutSlot.used++;
          saveStateToStorage(true);
          if (typeof consumeActionEconomy === 'function') consumeActionEconomy({ ...s, action: mm.castAction || s.action }, name);
          renderAll();
          const _slotLbl = _isPf1Cantrip ? `Level 0 Cantrip (At-Will)${mmTag}` : `Level ${lvl} Prepared Slot Expended${mmTag}`;
          if (handleBuffSpellCast(s, cl, _slotLbl, '📖', { dialValues: castOpts.dialValues })) {
            return;
          }
        }
        if (dmgExpr) {
          rollSpellOrManeuverFormula(dmgExpr, `${name}${mmTag} (${_isPf1Cantrip ? 'At-Will' : `Level ${lvl} • -1 Slot`})`, s);
        } else {
          showDiceTopToast({
            icon: '📖',
            title: `${name}${mmTag}`,
            breakdown: _isPf1Cantrip ? `Level 0 Cantrip (At-Will)${mmTag}` : `Level ${lvl} Prepared Spell Slot Expended`,
            total: _isPf1Cantrip ? 'At-Will' : '-1 Slot',
          });
        }
      } else {
        showDiceTopToast({
          icon: '⚠️',
          title: 'No Slots Remaining',
          breakdown: `No Level ${lvl} prepared spell slots remaining!`,
          total: '0 Slots'
        });
      }
    }

    function restoreAllPreparedSlots() {
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/restoreAllSlots',
          payload: { discipline: 'prepared' },
          meta: { label: 'Restore Prepared Slots' }
        });
        renderAll({ skipRecompute: true });
      } else {
        (character?.spellcasting?.preparedSlots || []).forEach(s => s.used = 0);
        saveStateToStorage();
        renderAll();
      }
      showDiceTopToast({
        icon: '✨',
        title: 'Prepared Spell Slots',
        breakdown: 'All daily prepared spell slots refreshed',
        total: 'Restored'
      });
    }

    function renderDivineDisciplineView() {
      _notifyCalmPrepRender();
    }

    function setDivineFilterLevel(lvl) {
      window._divineSpellCurrentFilterLevel = (lvl !== 'all' && String(window._divineSpellCurrentFilterLevel) === String(lvl)) ? 'all' : lvl;
      const classesStatus = checkCharacterMagicClasses();
      renderDivineDisciplineView(classesStatus.hasDivine);
    }

    function openDivineSpellPickerForLevel(lvl, isDomainSlot = false) {
      window._spellPickerTargetPool = 'divine';
      window._spellPickerIsDomainSlot = Boolean(isDomainSlot);
      openSpellManeuverPickerModal('Spell', lvl);
    }

    function deleteDivineSpell(idx) {
      if (!character?.spellcasting?.divineSpells?.[idx]) return;
      const s = character.spellcasting.divineSpells[idx];
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/removeSpell',
          payload: { discipline: 'divine', index: idx },
          meta: { label: `Unprepare Divine Spell (${s.name})`, lightSpellRecompute: true }
        });
        renderAll({ skipRecompute: true });
      } else {
        character.spellcasting.divineSpells.splice(idx, 1);
        saveStateToStorage(true);
        renderAll();
      }
      showDiceTopToast({
        icon: '🗑️',
        title: 'Divine Spell Unprepared',
        breakdown: `"${s.name}" removed. ${s.isDomainSpell ? 'Domain' : 'Divine'} slot is now empty.`,
        total: 'Slot Empty'
      });
    }

    function castDivineSpellDirectly(spellIdx, castOpts = {}) {
      const rawS = character?.spellcasting?.divineSpells?.[spellIdx];
      if (!rawS) return;
      const s = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveEffectiveSpellRecord === 'function')
        ? RuleEngine.resolveEffectiveSpellRecord(rawS, character)
        : rawS;
      const name = s.name;
      const mm = getPreparedSpellMetamagicInfo(s);
      const lvl = mm.effectiveSlotLevel;
      const mmTag = mm.badges.length > 0 ? ` [${mm.badges.map(b => b.shortLabel).join(', ')}]` : '';
      const isDom = Boolean(s.isDomainSpell);
      const { cl: baseCl } = getDivineCasterInfo();
      const cl = getSpellEffectiveCl(s, baseCl);
      const dmgExpr = resolveSpellEffectiveFormula(s, cl);
      const spellsView = getSpellsView();
      const slot = spellsView?.slotsByLevelView?.divine?.[lvl] || character.spellcasting?.divineSlots?.find(sl => Number(sl.level) === lvl);
      const domDaily = slot ? (Number(slot.domainDaily) || 0) : 0;
      const domUsed = slot ? (Number(slot.domainUsed) || 0) : 0;
      const regDaily = slot ? (slot.regularDaily !== undefined ? Number(slot.regularDaily) : Math.max(0, (slot.daily || 0) - domDaily)) : 0;
      const regUsed = slot ? Math.max(0, (slot.used || 0) - domUsed) : 0;

      const _isPf1Orison = (!isDom && lvl === 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function' && RuleEngine.getActiveRuleset(character, { allowNull: true })?.spellcastingRules?.unlimitedCantrips === true);
      const canCast = _isPf1Orison || (slot && slot.used < slot.daily && (isDom ? domUsed < domDaily : regUsed < regDaily));
      if (!canCast) {
        showDiceTopToast({
          icon: '\u26A0\uFE0F',
          title: 'No Slots Remaining',
          breakdown: `No Level ${lvl} ${isDom ? 'Domain' : 'regular Divine'} spell slots remaining!`,
          total: '0 Slots'
        });
        return 'no_slots';
      }

      const mutSlot = character.spellcasting?.divineSlots?.find(sl => Number(sl.level) === lvl) || slot;
      const preCast = getSpellPreCastOptions(s, cl, mutSlot, lvl, {
        discipline: 'divine',
        spellIdx,
        level: lvl,
        isDomain: isDom
      });
      if (preCast && Array.isArray(preCast.options) && preCast.options.length > 0) {
        showSpellPreCastChoiceToast(preCast);
        return 'precast_choice';
      }

      if (!castOpts.dialDecisionMade && openSpellSlotDialPrompt(s, {
        cl,
        primaryDiscipline: 'divine',
        primaryLevel: lvl,
        primaryStoreIdx: spellIdx,
        primaryInstanceId: s.instanceId || '',
        isPrimaryDomain: isDom,
        onProceed: (res) => castDivineSpellDirectly(spellIdx, { ...res, dialDecisionMade: true })
      })) {
        return 'dial_choice';
      }

      const undoBase = (typeof CharStore !== 'undefined' && typeof CharStore.getHistoryCounts === 'function') ? CharStore.getHistoryCounts().undo : null;
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/castSpell',
          payload: {
            discipline: 'divine',
            index: spellIdx,
            spellIndex: spellIdx,
            instanceId: s.instanceId || undefined,
            spellId: s.id,
            spellName: name,
            spellLevel: lvl,
            level: lvl,
            isDomain: isDom,
            isDomainSpell: isDom,
            markPreparedCast: true,
            actionType: { ...s, action: mm.castAction || s.action },
            actionLabel: `${name}${mmTag}`,
            ...(castOpts.sacrificedSlot ? { sacrificedSlot: castOpts.sacrificedSlot } : {}),
            ...(castOpts.dialValues ? { dialValues: castOpts.dialValues } : {})
          },
          meta: { label: `Cast Divine Spell (${name}${mmTag})` }
        });
        const out = CharStore.getLastOutcome();
        if (!out || (out.status !== 'spell_cast' && out.status !== 'cast_at_will')) return;
        const _atWillDiv = out.status === 'cast_at_will';
        if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
        notifyIfActionOverused(out, `${name}${mmTag}`);
        const _divSlotLbl = _atWillDiv ? 'Level 0 Orison (At-Will)' : `Level ${lvl} ${isDom ? 'Domain' : 'Divine'} Slot Expended`;
        if (handleBuffSpellCast(s, cl, _divSlotLbl, isDom ? '⚜️' : '✨', { undoToCount: undoBase, dialValues: castOpts.dialValues })) {
          requestAnimationFrame(() => renderAll({ skipRecompute: true }));
          return;
        }
        renderAll({ skipRecompute: true });
        if (dmgExpr) {
          rollSpellOrManeuverFormula(dmgExpr, `${name} (${_atWillDiv ? 'At-Will' : `Level ${lvl}${isDom ? ' Domain' : ''} • -1 Slot`})`, s);
        } else {
          showDiceTopToast({
            icon: isDom ? '⚜️' : '✨',
            title: name,
            breakdown: _divSlotLbl,
            total: _atWillDiv ? 'At-Will' : '-1 Slot',
          });
        }
        return;
      } else {
        if (!_isPf1Orison && mutSlot) {
          mutSlot.used++;
          if (isDom) mutSlot.domainUsed = Math.min(domDaily, domUsed + 1);
        }
        saveStateToStorage(true);
        if (typeof consumeActionEconomy === 'function') consumeActionEconomy(s, name);
      }
      if (handleBuffSpellCast(s, cl, `Level ${lvl} ${isDom ? 'Domain' : 'Divine'} Slot Expended`, isDom ? '⚜️' : '✨', { undoToCount: undoBase, dialValues: castOpts.dialValues })) {
        requestAnimationFrame(() => renderAll({ skipRecompute: true }));
        return;
      }
      renderAll({ skipRecompute: true });
      if (dmgExpr) {
        rollSpellOrManeuverFormula(dmgExpr, `${name} (Level ${lvl}${isDom ? ' Domain' : ''} • -1 Slot)`, s);
      } else {
        showDiceTopToast({
          icon: isDom ? '⚜️' : '✨',
          title: name,
          breakdown: `Level ${lvl} ${isDom ? 'Domain' : 'Divine'} Spell Slot Expended`,
          total: '-1 Slot',
        });
      }
    }

    function restoreAllDivineSlots() {
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/restoreAllSlots',
          payload: { discipline: 'divine' },
          meta: { label: 'Restore Divine Slots & Powers' }
        });
        renderAll({ skipRecompute: true });
      } else {
        (character?.spellcasting?.divineSlots || []).forEach(s => {
          s.used = 0;
          s.domainUsed = 0;
        });
        if (character?.spellcasting) {
          character.spellcasting.turnUndeadUsed = 0;
          character.spellcasting.domainPowerUses = {};
        }
        saveStateToStorage();
        renderAll();
      }
      showDiceTopToast({
        icon: '✨',
        title: 'Divine Slots & Domain Powers Restored',
        breakdown: 'All daily divine slots, domain slots, Turn Undead uses, and 1/day Domain powers refreshed.',
        total: 'Restored'
      });
    }

    // D&D 3.5e RAW Turn/Rebuke Undead & Elemental Turning Roller (PHB p. 159 + Glory/Sun/Extra Turning)
    function rollTurnUndeadCheck(poolId = 'undead', isGreaterTurning = false, skipSpend = false) {
      if (!character || typeof RuleEngine === 'undefined' || typeof RuleEngine.getTurnUndeadAndDomainPowers !== 'function') return;

      const info = RuleEngine.getTurnUndeadAndDomainPowers(character);
      const isRebuke = (typeof getDivineSpontaneousProfile === 'function')
        ? getDivineSpontaneousProfile(character).isRebuke
        : ((character.spellcasting?.energyChannel === 'negative') || (character.spellcasting?.clericSpontaneousMode === 'inflict'));
      let label = isRebuke ? 'Rebuke Undead' : 'Turn Undead';
      let maxUses = info.maxDailyTurns || 1;
      let used = Math.max(0, Number(character.spellcasting?.turnUndeadUsed) || 0);

      if (poolId !== 'undead') {
        const ep = (info.elementalTurningPools || []).find(p => p.id === poolId);
        if (!ep) return;
        label = `${ep.label} (${ep.domain} Domain)`;
        maxUses = ep.maxUses;
        used = Math.max(0, Number(character.spellcasting?.domainPowerUses?.[poolId]) || 0);
      }

      if (!skipSpend && used >= maxUses) {
        showDiceTopToast({
          icon: '⚠️',
          title: `No ${label} Uses Remaining`,
          breakdown: `All ${maxUses} daily uses of ${label} have been expended.`,
          total: '0 Left'
        });
        return;
      }

      if (!skipSpend) {
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/useTurnOrDomainPower',
            payload: {
              kind: poolId === 'undead' ? 'turn' : 'domain',
              id: poolId,
              poolId,
              isTurnUndead: poolId === 'undead',
              maxUses
            },
            meta: { label: `Use ${label}` }
          });
          const out = CharStore.getLastOutcome();
          if (!out || out.status !== 'power_used') return;
        } else {
          if (!character.spellcasting) character.spellcasting = {};
          if (!character.spellcasting.domainPowerUses) character.spellcasting.domainPowerUses = {};
          if (poolId === 'undead') {
            character.spellcasting.turnUndeadUsed = used + 1;
          } else {
            character.spellcasting.domainPowerUses[poolId] = used + 1;
          }
          saveStateToStorage(true);
        }
      }
      if (typeof consumeActionEconomy === 'function') consumeActionEconomy('standard', label);
      renderAll();

      // Roll Turning Check (1d20 + CHA + Glory + Knowledge Religion Synergy) & Turning Damage (2d6/3d6 + Cleric Lvl + CHA)
      const d20 = Math.floor(Math.random() * 20) + 1;
      const checkMod = info.chaMod + info.turningCheckBonus;
      const checkTotal = d20 + checkMod;

      // PHB Table 8-9: Turning Undead Max Hit Dice Affected
      let maxHdOffset = -4;
      if (checkTotal <= 0) maxHdOffset = -4;
      else if (checkTotal <= 3) maxHdOffset = -3;
      else if (checkTotal <= 6) maxHdOffset = -2;
      else if (checkTotal <= 9) maxHdOffset = -1;
      else if (checkTotal <= 12) maxHdOffset = 0;
      else if (checkTotal <= 15) maxHdOffset = 1;
      else if (checkTotal <= 18) maxHdOffset = 2;
      else if (checkTotal <= 21) maxHdOffset = 3;
      else maxHdOffset = 4;
      const maxHdAffected = Math.max(1, info.effectiveTurningLevel + maxHdOffset);

      const diceCount = 2 + (info.turningDamageDiceBonus || 0);
      let dmgRolls = [];
      let dmgDiceSum = 0;
      for (let i = 0; i < diceCount; i++) {
        const r = Math.floor(Math.random() * 6) + 1;
        dmgRolls.push(r);
        dmgDiceSum += r;
      }
      const totalHdTurned = Math.max(1, dmgDiceSum + info.effectiveTurningLevel + info.chaMod);
      const destroyThreshold = Math.floor(info.effectiveTurningLevel / 2);
      const greaterNote = isGreaterTurning
        ? ' • ☀️ GREATER TURNING: All turned undead are DESTROYED instead!'
        : (destroyThreshold >= 1 ? ` • Destroy/Command if ≤ ${destroyThreshold} HD` : '');
      const remainingAfter = skipSpend ? Math.max(0, maxUses - used) : Math.max(0, maxUses - used - 1);

      showDiceTopToast({
        icon: isGreaterTurning ? '☀️' : (isRebuke ? '💀' : '✨'),
        title: `${isGreaterTurning ? 'Greater Turning (Sun Domain)' : label} (${remainingAfter}/${maxUses} Left)`,
        breakdown: `Turning Check: 1d20(${d20}) ${checkMod >= 0 ? '+' : ''}${checkMod} = ${checkTotal} ➔ Max Creature HD: ${maxHdAffected} HD • Turning Damage: ${diceCount}d6([${dmgRolls.join('+')}])+${info.effectiveTurningLevel + info.chaMod} = ${totalHdTurned} Total HD${greaterNote}`,
        total: `${totalHdTurned} HD (Max ${maxHdAffected} HD)`
      });
    }
    window.rollTurnUndeadCheck = rollTurnUndeadCheck;

    function rollChannelEnergy(maxUsesOverride) {
      if (!character || typeof RuleEngine === 'undefined' || typeof RuleEngine.getActiveRuleset !== 'function') return;
      const rs = RuleEngine.getActiveRuleset(character, { allowNull: true });
      const chInfo = (rs && typeof rs.resolveChannelEnergy === 'function') ? rs.resolveChannelEnergy(character) : null;
      if (!chInfo || !chInfo.active) return;
      const isNeg = chInfo.energyType === 'negative';
      const label = isNeg ? 'Channel Negative Energy' : 'Channel Positive Energy';
      const maxUses = maxUsesOverride !== undefined && Number.isFinite(Number(maxUsesOverride))
        ? Math.max(0, Number(maxUsesOverride))
        : Math.max(0, Number(chInfo.maxUses) || 0);
      const used = Math.max(0, Number(character.spellcasting?.channelEnergyUsed) || 0);
      if (used >= maxUses) {
        showDiceTopToast({
          icon: '⚠️',
          title: `No ${label} Uses Remaining`,
          breakdown: `All ${maxUses} daily uses of ${label} have been expended.`,
          total: '0 Left'
        });
        return;
      }
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/useTurnOrDomainPower',
          payload: {
            kind: 'channel',
            id: 'channel_energy',
            maxUses
          },
          meta: { label: `Use ${label}` }
        });
        const out = CharStore.getLastOutcome();
        if (!out || out.status !== 'power_used') return;
      } else {
        if (!character.spellcasting) character.spellcasting = {};
        character.spellcasting.channelEnergyUsed = used + 1;
        saveStateToStorage(true);
      }
      if (typeof consumeActionEconomy === 'function') consumeActionEconomy('standard', label);
      renderAll();

      const diceCount = Math.max(1, Number(chInfo.diceCount) || 1);
      const rolls = [];
      let sum = 0;
      for (let i = 0; i < diceCount; i++) {
        const r = Math.floor(Math.random() * 6) + 1;
        rolls.push(r);
        sum += r;
      }
      const remAfter = Math.max(0, maxUses - used - 1);
      const lohNote = chInfo.usesLayOnHands ? ` • Paladin: ${chInfo.layOnHandsCost || 2} Lay on Hands / use (${maxUses} channels)` : '';
      const breakdown = `${chInfo.diceFormula || (diceCount + 'd6')}([${rolls.join('+')}]) = ${sum} • Will DC ${chInfo.dc || 10} half • ${chInfo.radiusFt || 30} ft. burst (${chInfo.source || 'Cleric'} ${chInfo.effectiveLevel || 1})${lohNote}`;
      showDiceTopToast({
        icon: isNeg ? '💀' : '✨',
        title: `${label} (${remAfter}/${maxUses} Left)`,
        breakdown,
        total: `${sum} ${isNeg ? 'Negative' : 'Positive'}`
      });
      if (typeof addDiceHistoryEntry === 'function') {
        addDiceHistoryEntry({
          icon: isNeg ? '💀' : '✨',
          title: label,
          formula: chInfo.diceFormula || `${diceCount}d6`,
          breakdown,
          total: `${sum}`
        });
      }
    }

    // Activate 1/day Cleric Domain Granted Power (Strength, Protection, Destruction, Charm, Travel, Luck, Death/Repose, Sun, Nobility, Animal, Community)
    function activateClericDomainPower(powerId) {
      if (!character || typeof RuleEngine === 'undefined' || typeof RuleEngine.getTurnUndeadAndDomainPowers !== 'function') return;

      const info = RuleEngine.getTurnUndeadAndDomainPowers(character);
      const pw = (info.activeDomainPowers || []).find(p => p.id === powerId);
      if (!pw) return;

      const used = Math.max(0, Number(character.spellcasting?.domainPowerUses?.[pw.id]) || 0);
      if (used >= pw.maxUses) {
        showDiceTopToast({
          icon: '⚠️',
          title: `${pw.name} Expended`,
          breakdown: `No daily uses remaining for ${pw.name} (${pw.domain} Domain).`,
          total: '0 Left'
        });
        return;
      }

      if (pw.kind === 'greater_turning') {
        const turnUsedNow = Math.max(0, Number(character.spellcasting?.turnUndeadUsed) || 0);
        const maxTurnUses = info.maxDailyTurns || 1;
        if (turnUsedNow >= maxTurnUses) {
          showDiceTopToast({
            icon: '⚠️',
            title: 'No Turn Undead Uses Remaining',
            breakdown: 'Greater Turning requires an available daily Turn Undead attempt.',
            total: '0 Left'
          });
          return;
        }
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/useTurnOrDomainPower',
            payload: {
              kind: 'domain',
              id: pw.id,
              powerId: pw.id,
              maxUses: pw.maxUses,
              consumeTurnUndead: true,
              maxTurnUses: maxTurnUses
            },
            meta: { label: `Use ${pw.name}` }
          });
          const out = CharStore.getLastOutcome();
          if (!out || out.status !== 'power_used') return;
        } else {
          if (!character.spellcasting) character.spellcasting = {};
          if (!character.spellcasting.domainPowerUses) character.spellcasting.domainPowerUses = {};
          character.spellcasting.domainPowerUses[pw.id] = used + 1;
          character.spellcasting.turnUndeadUsed = turnUsedNow + 1;
          saveStateToStorage(true);
        }
        rollTurnUndeadCheck('undead', true, true);
        return;
      }

      if (typeof consumeActionEconomy === 'function') consumeActionEconomy(pw.actionType, pw.name);

      if (pw.kind === 'buff') {
        const buffObj = {
          id: pw.id,
          schemaVersion: 3,
          name: `${pw.name} (${pw.domain} Domain)`,
          active: true,
          source: 'Domain',
          casterLevel: info.domainCasterLvl,
          cl: info.domainCasterLvl,
          duration: pw.durationText,
          durationText: pw.durationText,
          initialDuration: pw.durationText,
          effects: Array.isArray(pw.effects) ? JSON.parse(JSON.stringify(pw.effects)) : [],
          ruleFlags: pw.ruleFlags ? JSON.parse(JSON.stringify(pw.ruleFlags)) : {},
          summary: pw.summary,
          description: `${pw.summary} (${pw.durationText})`
        };
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/useTurnOrDomainPower',
            payload: { kind: 'domain', id: pw.id, powerId: pw.id, maxUses: pw.maxUses, buffEntry: buffObj, buffPayload: buffObj },
            meta: { label: `Activate Domain Power (${pw.name})` }
          });
          const out = CharStore.getLastOutcome();
          if (!out || out.status !== 'power_used') return;
        } else {
          if (!character.spellcasting) character.spellcasting = {};
          if (!character.spellcasting.domainPowerUses) character.spellcasting.domainPowerUses = {};
          character.spellcasting.domainPowerUses[pw.id] = used + 1;
          if (!Array.isArray(character.buffs)) character.buffs = [];
          const existingIdx = character.buffs.findIndex(b => b && (b.id === pw.id || b.name === buffObj.name));
          if (existingIdx !== -1) character.buffs[existingIdx] = buffObj;
          else character.buffs.push(buffObj);
          saveStateToStorage(true);
        }
        renderAll({ skipRecompute: Boolean(typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') });
        showDiceTopToast({
          icon: pw.icon || '⚜️',
          title: `${pw.name} (${pw.domain} Domain) Activated`,
          breakdown: `${pw.summary} • Duration: ${pw.durationText} • ${pw.maxUses - used - 1}/${pw.maxUses} Left`,
          total: 'Buff Active'
        });
        return;
      }

      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/useTurnOrDomainPower',
          payload: { kind: 'domain', id: pw.id, powerId: pw.id, maxUses: pw.maxUses },
          meta: { label: `Activate Domain Power (${pw.name})` }
        });
        const out = CharStore.getLastOutcome();
        if (!out || out.status !== 'power_used') return;
        renderAll({ skipRecompute: true });
      } else {
        if (!character.spellcasting) character.spellcasting = {};
        if (!character.spellcasting.domainPowerUses) character.spellcasting.domainPowerUses = {};
        character.spellcasting.domainPowerUses[pw.id] = used + 1;
        saveStateToStorage(true);
        renderAll();
      }

      if (pw.kind === 'roll' && pw.formula) {
        rollSpellOrManeuverFormula(
          pw.formula,
          `${pw.name} (${pw.domain} Domain • If Total ≥ Target Current HP, Target Dies)`,
          { name: pw.name, effectType: 'damage' }
        );
        return;
      }

      showDiceTopToast({
        icon: pw.icon || '⚜️',
        title: `${pw.name} (${pw.domain} Domain)`,
        breakdown: `${pw.summary} • ${pw.maxUses - used - 1}/${pw.maxUses} Left`,
        total: 'Activated'
      });
    }
    window.activateClericDomainPower = activateClericDomainPower;

    function getCasterInfo() {
      const svSpont = typeof getSpellsView === 'function' ? getSpellsView()?.casterStatsView?.spontaneous : null;
      if (svSpont && typeof svSpont === 'object' && svSpont.statKey && Number.isFinite(Number(svSpont.abilityMod))) {
        return {
          primaryClass: svSpont.classLabel || 'Sorcerer',
          statKey: svSpont.statKey,
          statVal: Number(svSpont.abilityScore) || 10,
          statMod: Number(svSpont.abilityMod) || 0,
          cl: Number(svSpont.rawCl ?? svSpont.cl) || 0,
          clMode: svSpont.clMode || (character?.settings?.clMode || 'Class Level'),
          hasClass: Boolean(svSpont.hasClass || svSpont.active),
          sorcLvls: Number(svSpont.sorcLvls) || 0,
          isSpontBoon: Boolean(svSpont.isSpontBoon)
        };
      }
      const classesStatus = checkCharacterMagicClasses();
      const isWarlockBoon = isDisciplineHomebrew('warlock', character);
      const isSpontBoon = isDisciplineHomebrew('spontaneous', character);
      const sorcLvls = getMagicDisciplineClassLevels(character).spontaneous;
      const defaultSpontClass = isWarlockBoon && sorcLvls === 0
        ? 'Warlock (Homebrew)'
        : (isSpontBoon && sorcLvls === 0 ? 'Sorcerer (Homebrew)' : 'Sorcerer');
      const primaryClass = character?.spellcasting?.primaryClass || (classesStatus.hasSpontaneous ? defaultSpontClass : (character?.isNpc ? 'Sorcerer' : ''));
      let statKey = 'CHA';
      if (['Wizard', 'Artificer'].includes(primaryClass)) statKey = 'INT';
      else if (['Cleric', 'Druid', 'Favored Soul'].includes(primaryClass)) statKey = 'WIS';
      else if (character?.spellcasting?.statName) statKey = character.spellcasting.statName;
      else if (character?.spellcasting?.ability) statKey = character.spellcasting.ability.toUpperCase();

      const statVal = character?.stats?.[statKey]?.value ?? character?.abilities?.[statKey.toLowerCase()] ?? 10;
      const statMod = character?.stats?.[statKey]?.mod ?? Math.floor((statVal - 10) / 2);
      const rawClMode = character?.settings?.clMode || 'Class Level';
      const clMode = isSpontBoon
        ? (isWarlockBoon ? 'Warlock Boon (CL = Char Lvl)' : 'Character Level (Homebrew)')
        : rawClMode;
      const prog = character?.levelProgression || [];
      const activeLevels = prog.filter(p => p.active !== false).length || Number(character?.level) || 0;
      
      let cl = 0;
      if (character?.isNpc && (character?.spellcasting?.cl !== undefined || character?.spellcasting?.caster_level !== undefined)) {
        cl = Number(character.spellcasting.cl ?? character.spellcasting.caster_level) || 0;
      } else if (isSpontBoon) {
        const rawCl = character?.spellcasting?.caster_level ?? character?.spellcasting?.cl ?? sorcLvls;
        cl = Math.max(Number(rawCl) || 1, sorcLvls, activeLevels, 1);
      } else if (sorcLvls > 0) {
        cl = sorcLvls;
      } else if (classesStatus.hasSpontaneous) {
        cl = 1;
      }

      const hasClass = classesStatus.hasSpontaneous || (character?.isNpc && Boolean(character?.spellcasting?.cl || character?.spellcasting?.slots?.length || character?.spellcasting?.knownSpells?.length || character?.spells?.length));

      return { primaryClass, statKey, statVal, statMod, cl, clMode, hasClass, sorcLvls, isSpontBoon };
    }

    function getSpellDc(spellLevel, discipline = 'spontaneous') {
      const lvl = Number(spellLevel) || 0;
      const disc = (discipline === 'prepared' || discipline === 'divine') ? discipline : 'spontaneous';
      const view = typeof getSpellsView === 'function' ? getSpellsView() : null;
      const base = Number(view?.casterStatsView?.[disc]?.baseSaveDc);
      if (Number.isFinite(base)) return base + lvl;
      const info = disc === 'prepared'
        ? (typeof getPreparedCasterInfo === 'function' ? getPreparedCasterInfo() : { statMod: 0 })
        : (disc === 'divine'
          ? (typeof getDivineCasterInfo === 'function' ? getDivineCasterInfo() : { statMod: 0 })
          : getCasterInfo());
      return 10 + lvl + (Number(info?.statMod) || 0);
    }

    function getPreparedSpellMetamagicInfo(spell) {
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function') {
        return RuleEngine.resolveMetamagic(spell, character);
      }
      const baseLevel = Math.max(0, Number(spell?.level ?? 0) || 0);
      return {
        baseLevel,
        effectiveSlotLevel: baseLevel,
        effectiveSpellLevel: baseLevel,
        totalSlotAdj: 0,
        saveDcDelta: 0,
        castAction: spell?.action || 'Standard Action',
        damageMode: 'normal',
        badges: [],
        transforms: [],
        exceedsMaxLevel: false,
        hasDuplicateFeat: false,
        invalidReasons: [],
        isValid: true
      };
    }

    function buildMetamagicBadgesHtml(mm) {
      if (!mm || !Array.isArray(mm.badges) || mm.badges.length === 0) return '';
      const baseChip = mm.effectiveSlotLevel !== mm.baseLevel
        ? `<span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900/90 text-slate-400 border border-slate-700/80 shrink-0" title="Original Base Spell Level ${mm.baseLevel}">Base L${mm.baseLevel}</span>`
        : '';
      const chips = mm.badges.map(b => {
        const cls = b.invalid
          ? 'bg-rose-950/90 text-rose-300 border-rose-700/80'
          : 'bg-purple-950/80 text-purple-200 border-purple-600/70';
        const tip = b.invalid
          ? `Invalid Metamagic: Character no longer owns ${b.shortLabel}`
          : `${b.badgeText}${b.transform === 'heighten' ? ' (Raises Save DC)' : ''}`;
        return `<span class="text-[10px] font-bold font-mono px-1.5 py-0.5 rounded border ${cls} shrink-0" title="${UI.escapeAttr(tip)}">✨ ${UI.escapeHtml(b.badgeText)}</span>`;
      }).join('');
      return `${baseChip}${chips}`;
    }

    function buildMetamagicEditBtnHtml(discipline, spell, idx) {
      const owned = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getOwnedMetamagicFeats === 'function')
        ? RuleEngine.getOwnedMetamagicFeats(character)
        : [];
      const hasAny = owned.length > 0 || (Array.isArray(spell?.metamagic) && spell.metamagic.length > 0);
      if (!hasAny) return '';
      const active = Array.isArray(spell?.metamagic) && spell.metamagic.length > 0;
      const cls = active
        ? 'text-purple-300 hover:text-purple-100 bg-purple-950/70 border-purple-600/70'
        : 'text-slate-400 hover:text-purple-300 bg-slate-900/70 border-slate-700/70';
      return `<button type="button" data-action="spells:edit-metamagic" data-discipline="${UI.escapeAttr(discipline)}" data-idx="${idx}" data-instance-id="${UI.escapeAttr(spell?.instanceId || '')}" class="w-6 h-6 inline-flex items-center justify-center rounded border text-xs transition cursor-pointer shrink-0 ${cls}" title="Configure Metamagic Feats">✨</button>`;
    }

    function openPreparedMetamagicModal(discipline, idx, instanceId = '', modalOpts = {}) {
      if (window.CalmModals && typeof window.CalmModals.openPreparedMetamagicModal === 'function' && window.CalmModals.openPreparedMetamagicModal(discipline, idx, instanceId, modalOpts)) {
        return;
      }
      const disc = discipline === 'divine' ? 'divine' : 'prepared';
      const isPrepareMode = modalOpts && modalOpts.mode === 'prepare' && modalOpts.spellbookEntry;
      const list = disc === 'divine' ? (character?.spellcasting?.divineSpells || []) : (character?.spellcasting?.preparedSpells || []);
      let resolvedIdx = Number(idx);
      if (!isPrepareMode && instanceId) {
        const byId = list.findIndex(s => s && s.instanceId === instanceId);
        if (byId >= 0) resolvedIdx = byId;
      }
      const spell = isPrepareMode ? modalOpts.spellbookEntry : list[resolvedIdx];
      if (!spell) return;

      const ownedFeats = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getOwnedMetamagicFeats === 'function')
        ? RuleEngine.getOwnedMetamagicFeats(character)
        : [];
      const existingMap = new Map((!isPrepareMode && Array.isArray(spell.metamagic) ? spell.metamagic : []).map(m => [String(m.featId || m.id || ''), m]));
      const baseLevel = Math.max(0, Number(spell.level) || 0);

      const existing = document.getElementById('preparedMetamagicModal');
      if (existing) existing.remove();

      const overlay = document.createElement('div');
      overlay.id = 'preparedMetamagicModal';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('data-calm-modal', '1');
      overlay.className = 'fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4';
      overlay.dataset.mode = isPrepareMode ? 'prepare' : 'edit';
      overlay.dataset.discipline = disc;
      overlay.dataset.idx = String(resolvedIdx);
      overlay.dataset.instanceId = String(spell.instanceId || '');
      overlay.dataset.entryId = isPrepareMode ? String(spell.entryId || '') : '';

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
            heightenSelectHtml = `<select data-mm-heighten="${UI.escapeAttr(f.featId)}" data-action="spells:metamagic-modal-refresh" class="ml-2 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-purple-200">${opts.join('')}</select>`;
          }
          const adjLabel = f.variableSlot ? 'Variable Slot' : `+${f.slotAdj} Slot`;
          return `
            <label class="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-900/80 border border-slate-800 hover:border-purple-500 cursor-pointer">
              <div class="flex items-center gap-2 min-w-0">
                <input type="checkbox" data-mm-feat="${UI.escapeAttr(f.featId)}" data-action="spells:metamagic-modal-refresh" ${checked ? 'checked' : ''} class="rounded border-slate-600 text-purple-300" />
                <span class="text-xs font-bold text-white truncate">${UI.escapeHtml(f.name)}</span>
                <span class="text-[10px] font-mono text-purple-300 shrink-0">(${UI.escapeHtml(adjLabel)})</span>
              </div>
              ${heightenSelectHtml}
            </label>
          `;
        }).join('')
        : `<p class="text-xs text-slate-400 py-3">No metamagic feats owned. Add metamagic feats (e.g. Empower Spell, Quicken Spell, Heighten Spell) in the Feats tab.</p>`;

      overlay.innerHTML = `
        <div class="calm-modal-card bg-dndCard border border-purple-700/60 rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
          <div class="calm-modal-head px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <div>
              <h3 class="calm-modal-title text-sm font-bold text-white">✨ Metamagic — ${UI.escapeHtml(spell.name)}</h3>
              <p class="calm-modal-sub text-[11px] text-slate-400">Base Level ${baseLevel} • ${UI.escapeHtml(disc === 'divine' ? 'Divine' : 'Prepared')}</p>
            </div>
            <button type="button" data-action="spells:metamagic-modal-close" class="calm-modal-close text-slate-400 hover:text-white text-sm px-2 py-1 cursor-pointer">✕</button>
          </div>
          <div class="calm-modal-body p-4 space-y-2 max-h-72 overflow-y-auto">
            ${featRowsHtml}
          </div>
          <div id="preparedMetamagicPreview" class="px-4 py-2.5 bg-slate-950/80 border-t border-slate-800 text-xs font-mono text-slate-300"></div>
          <div class="calm-modal-foot px-4 py-3 border-t border-slate-800 flex items-center justify-end gap-2">
            <button type="button" data-action="spells:metamagic-modal-close" class="calm-modal-btn-secondary px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer">${ownedFeats.length > 0 ? 'Cancel' : 'Close'}</button>
            ${ownedFeats.length > 0 ? '<button type="button" data-action="spells:metamagic-modal-apply" class="calm-modal-btn-primary px-3 py-1.5 rounded-lg text-xs font-bold bg-purple-700 hover:bg-purple-600 text-white cursor-pointer">Apply Metamagic</button>' : ''}
          </div>
        </div>
      `;
      document.body.appendChild(overlay);
      refreshPreparedMetamagicModalPreview();
    }

    function collectPreparedMetamagicModalSelection() {
      const modal = document.getElementById('preparedMetamagicModal');
      if (!modal) return [];
      const selected = [];
      modal.querySelectorAll('input[data-mm-feat]:checked').forEach(inp => {
        const featId = inp.dataset.mmFeat;
        if (!featId) return;
        const item = { featId };
        const htSel = modal.querySelector(`select[data-mm-heighten="${CSS.escape(featId)}"]`);
        if (htSel) item.heightenTo = Number(htSel.value);
        selected.push(item);
      });
      return selected;
    }

    function refreshPreparedMetamagicModalPreview() {
      const prepMmId = window.CalmModals?.IDS?.PREP_MM || 'calm-modal-prepared-metamagic';
      if (window.CalmModals && typeof window.CalmModals.isOpen === 'function' && window.CalmModals.isOpen(prepMmId) && typeof window.CalmModals.refreshPreparedMetamagicModalPreview === 'function') {
        window.CalmModals.refreshPreparedMetamagicModalPreview();
        return;
      }
      const modal = document.getElementById('preparedMetamagicModal');
      const prevEl = document.getElementById('preparedMetamagicPreview');
      if (!modal || !prevEl) return;
      const disc = modal.dataset.discipline === 'divine' ? 'divine' : 'prepared';
      const isPrepareMode = modal.dataset.mode === 'prepare';
      const spell = isPrepareMode
        ? (character?.spellcasting?.spellbook || []).find(e => e && e.entryId === modal.dataset.entryId)
        : (disc === 'divine' ? (character?.spellcasting?.divineSpells || []) : (character?.spellcasting?.preparedSpells || []))[Number(modal.dataset.idx)];
      if (!spell) return;
      const sel = collectPreparedMetamagicModalSelection();
      const mm = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function')
        ? RuleEngine.resolveMetamagic(spell, character, { metamagicOverride: sel })
        : null;
      if (!mm) return;
      const baseDc = getSpellDc(mm.baseLevel, disc);
      const effDc = getSpellDc(mm.effectiveSpellLevel, disc);
      const maxLvlCfg = Number(RuleEngine?.getActiveRuleset?.(character, { allowNull: true })?.metamagicRules?.maxSpellLevel) || 9;
      const warn = mm.exceedsMaxLevel
        ? `<div class="text-rose-400 font-bold mt-1">⚠️ Slot Level ${mm.effectiveSlotLevel} exceeds Level ${maxLvlCfg} maximum!</div>`
        : '';
      prevEl.innerHTML = `Slot: <strong class="text-purple-300">L${mm.baseLevel} → L${mm.effectiveSlotLevel}</strong> • Save DC: <strong class="text-emerald-300">${baseDc}${effDc !== baseDc ? ` → ${effDc}` : ''}</strong> • Action: <strong class="text-amber-300">${UI.escapeHtml(mm.castAction)}</strong>${warn}`;
    }

    function applyPreparedMetamagicModal() {
      const prepMmId = window.CalmModals?.IDS?.PREP_MM || 'calm-modal-prepared-metamagic';
      if (window.CalmModals && typeof window.CalmModals.isOpen === 'function' && window.CalmModals.isOpen(prepMmId) && typeof window.CalmModals.applyPreparedMetamagicModal === 'function') {
        window.CalmModals.applyPreparedMetamagicModal();
        return;
      }
      const modal = document.getElementById('preparedMetamagicModal');
      if (!modal) return;
      const disc = modal.dataset.discipline === 'divine' ? 'divine' : 'prepared';
      const isPrepareMode = modal.dataset.mode === 'prepare';
      const metamagic = collectPreparedMetamagicModalSelection();
      if (isPrepareMode) {
        const entryId = modal.dataset.entryId || '';
        modal.remove();
        prepareSpellFromSpellbook(entryId, metamagic);
        return;
      }
      const idx = Number(modal.dataset.idx);
      const instanceId = modal.dataset.instanceId || undefined;
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/setPreparedMetamagic',
          payload: { discipline: disc, index: idx, instanceId, metamagic },
          meta: { label: 'Update Prepared Spell Metamagic' }
        });
        const out = CharStore.getLastOutcome();
        if (!out || out.status !== 'metamagic_updated') {
          const msg = out?.reason || 'Cannot apply selected metamagic feats.';
          if (typeof showDiceTopToast === 'function') {
            showDiceTopToast({ icon: '⚠️', title: 'Metamagic Rejected', breakdown: msg, total: 'Blocked' });
          }
          return;
        }
        modal.remove();
        renderAll({ skipRecompute: true });
      }
    }

    function getSpellRowSaveDc(spell, spellLevel, discipline = 'spontaneous', spellIdx = -1) {
      const mm = getPreparedSpellMetamagicInfo(spell);
      const effSpellLvl = Number(mm?.effectiveSpellLevel ?? spell?.level ?? spellLevel) || 0;
      const disc = (discipline === 'prepared' || discipline === 'divine') ? discipline : 'spontaneous';
      const view = typeof getSpellsView === 'function' ? getSpellsView() : null;
      const listKey = disc === 'prepared' ? 'preparedSpells' : (disc === 'divine' ? 'divineSpells' : 'knownSpells');
      const viewList = view?.spellsByLevelView?.[listKey] || [];
      let enriched = null;
      if (spell?.instanceId) {
        enriched = viewList.find(s => s && s.instanceId === spell.instanceId);
      }
      if (!enriched && spellIdx >= 0 && viewList[spellIdx]) {
        enriched = viewList[spellIdx];
      }
      if (!enriched) {
        const nameKey = String(spell?.name || '').toLowerCase().trim();
        enriched = viewList.find(s => s
          && Number(s.level) === (Number(spell?.level) || 0)
          && String(s.name || '').toLowerCase().trim() === nameKey);
      }
      if (enriched && Number.isFinite(Number(enriched.saveDc))) return Number(enriched.saveDc);
      return getSpellDc(effSpellLvl, disc);
    }

    function getSpellLevelTheme(spellLevel) {
      const lvl = Number(spellLevel) || 0;
      switch (lvl) {
        case 0:
          return {
            text: 'text-teal-300',
            badge: 'bg-teal-950/90 text-teal-300 border-teal-700/80',
            borderLeft: 'border-l-teal-500',
            headerGradient: 'from-teal-950/80 via-slate-900/90 to-transparent',
            border: 'border-teal-500/40',
            dot: 'bg-teal-400 shadow-[0_0_8px_rgba(45,212,191,0.6)]',
            slotBadgeActive: 'bg-teal-950 text-teal-300 border border-teal-700/60',
            rowBg: 'bg-teal-950/10'
          };
        case 1:
          return {
            text: 'text-sky-300',
            badge: 'bg-sky-950/90 text-sky-300 border-sky-700/80',
            borderLeft: 'border-l-sky-500',
            headerGradient: 'from-sky-950/80 via-slate-900/90 to-transparent',
            border: 'border-sky-500/40',
            dot: 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.6)]',
            slotBadgeActive: 'bg-sky-950 text-sky-300 border border-sky-700/60',
            rowBg: 'bg-sky-950/10'
          };
        case 2:
          return {
            text: 'text-indigo-300',
            badge: 'bg-indigo-950/90 text-indigo-300 border-indigo-700/80',
            borderLeft: 'border-l-indigo-500',
            headerGradient: 'from-indigo-950/80 via-slate-900/90 to-transparent',
            border: 'border-indigo-500/40',
            dot: 'bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.6)]',
            slotBadgeActive: 'bg-indigo-950 text-indigo-300 border border-indigo-700/60',
            rowBg: 'bg-indigo-950/10'
          };
        case 3:
          return {
            text: 'text-purple-300',
            badge: 'bg-purple-950/90 text-purple-300 border-purple-700/80',
            borderLeft: 'border-l-purple-500',
            headerGradient: 'from-purple-950/80 via-slate-900/90 to-transparent',
            border: 'border-purple-500/40',
            dot: 'bg-purple-400 shadow-[0_0_8px_rgba(192,132,252,0.6)]',
            slotBadgeActive: 'bg-purple-950 text-purple-300 border border-purple-700/60',
            rowBg: 'bg-purple-950/10'
          };
        case 4:
          return {
            text: 'text-fuchsia-300',
            badge: 'bg-fuchsia-950/90 text-fuchsia-300 border-fuchsia-700/80',
            borderLeft: 'border-l-fuchsia-500',
            headerGradient: 'from-fuchsia-950/80 via-slate-900/90 to-transparent',
            border: 'border-fuchsia-500/40',
            dot: 'bg-fuchsia-400 shadow-[0_0_8px_rgba(232,121,249,0.6)]',
            slotBadgeActive: 'bg-fuchsia-950 text-fuchsia-300 border border-fuchsia-700/60',
            rowBg: 'bg-fuchsia-950/10'
          };
        case 5:
          return {
            text: 'text-rose-300',
            badge: 'bg-rose-950/90 text-rose-300 border-rose-700/80',
            borderLeft: 'border-l-rose-500',
            headerGradient: 'from-rose-950/80 via-slate-900/90 to-transparent',
            border: 'border-rose-500/40',
            dot: 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.6)]',
            slotBadgeActive: 'bg-rose-950 text-rose-300 border border-rose-700/60',
            rowBg: 'bg-rose-950/10'
          };
        case 6:
          return {
            text: 'text-amber-300',
            badge: 'bg-amber-950/90 text-amber-300 border-amber-700/80',
            borderLeft: 'border-l-amber-500',
            headerGradient: 'from-amber-950/80 via-slate-900/90 to-transparent',
            border: 'border-amber-500/40',
            dot: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.6)]',
            slotBadgeActive: 'bg-amber-950 text-amber-300 border border-amber-700/60',
            rowBg: 'bg-amber-950/10'
          };
        case 7:
          return {
            text: 'text-emerald-300',
            badge: 'bg-emerald-950/90 text-emerald-300 border-emerald-700/80',
            borderLeft: 'border-l-emerald-500',
            headerGradient: 'from-emerald-950/80 via-slate-900/90 to-transparent',
            border: 'border-emerald-500/40',
            dot: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]',
            slotBadgeActive: 'bg-emerald-950 text-emerald-300 border border-emerald-700/60',
            rowBg: 'bg-emerald-950/10'
          };
        case 8:
          return {
            text: 'text-cyan-300',
            badge: 'bg-cyan-950/90 text-cyan-300 border-cyan-700/80',
            borderLeft: 'border-l-cyan-500',
            headerGradient: 'from-cyan-950/80 via-slate-900/90 to-transparent',
            border: 'border-cyan-500/40',
            dot: 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.6)]',
            slotBadgeActive: 'bg-cyan-950 text-cyan-300 border border-cyan-700/60',
            rowBg: 'bg-cyan-950/10'
          };
        default:
          return {
            text: 'text-yellow-300',
            badge: 'bg-yellow-950/95 text-yellow-300 border-yellow-500/80 font-black',
            borderLeft: 'border-l-yellow-400',
            headerGradient: 'from-yellow-950/90 via-purple-950/60 to-transparent',
            border: 'border-yellow-500/40',
            dot: 'bg-yellow-400 shadow-[0_0_10px_rgba(250,204,21,0.8)]',
            slotBadgeActive: 'bg-yellow-950 text-yellow-300 border border-yellow-600/70',
            rowBg: 'bg-yellow-950/15'
          };
      }
    }

    function getInitiatorInfo() {
      const classesStatus = checkCharacterMagicClasses();
      const prog = character?.levelProgression || [];
      const activeRows = prog.filter(p => p.active !== false);
      let martialLvls = 0;
      let otherLvls = 0;
      let adeptClass = null;

      const MANEUVER_ADEPT_CLASSES = ['warblade', 'swordsage', 'crusader', 'bloodclaw master', 'deepstone sentinel', 'eternal blade', 'jade phoenix mage', 'master of nine', 'ruby knight vindicator', 'shadow sun ninja'];
      const _assignAdeptClass = (rawCls, lvlCount = 1) => {
        const c = String(rawCls || '').toLowerCase();
        if (!c || !MANEUVER_ADEPT_CLASSES.some(k => c.includes(k))) return false;
        martialLvls += lvlCount;
        if (c.includes('swordsage')) adeptClass = 'Swordsage';
        else if (c.includes('crusader') || c.includes('ruby knight')) adeptClass = 'Crusader';
        else if (c.includes('warblade')) adeptClass = 'Warblade';
        else if (!adeptClass) adeptClass = String(rawCls) || 'Martial Adept';
        return true;
      };
      if (activeRows.length > 0) {
        activeRows.forEach(p => {
          if (!_assignAdeptClass(p.className || p.class || '', 1)) otherLvls++;
        });
      } else if (character?.classLevels && typeof character.classLevels === 'object') {
        Object.entries(character.classLevels).forEach(([clsName, rawLvl]) => {
          const n = Math.max(0, Number(rawLvl) || 0);
          if (n > 0 && !_assignAdeptClass(clsName, n)) otherLvls += n;
        });
      }

      if (!adeptClass && typeof character?.classes === 'string') {
        const cStr = character.classes.toLowerCase();
        if (cStr.includes('swordsage')) adeptClass = 'Swordsage';
        else if (cStr.includes('crusader')) adeptClass = 'Crusader';
        else if (cStr.includes('warblade')) adeptClass = 'Warblade';
      }

      const { martialStudyCount, martialStanceCount } = countCharacterMartialFeats(character);
      const dmReadiedBonus = Number(character?.tomeOfBattle?.dmReadiedBonus) || 0;
      const dmKnownBonus = Number(character?.tomeOfBattle?.dmKnownBonus) || 0;
      const dmStanceBonus = Number(character?.tomeOfBattle?.dmStanceBonus) || 0;
      const hasMartialFeatOrBoon = martialStudyCount > 0 || martialStanceCount > 0 || dmReadiedBonus > 0 || dmKnownBonus > 0 || dmStanceBonus > 0;

      if (!adeptClass && !classesStatus.hasMartial && !hasMartialFeatOrBoon) {
        return {
          adeptClass: 'No Martial Adept Class',
          martialLvls: 0,
          otherLvls: activeRows.length,
          il: 0,
          maxManeuverLvl: 0,
          maxReadied: 0,
          maxKnownManeuvers: 0,
          maxKnownStances: 0,
          hasClass: false
        };
      }

      if (!adeptClass) {
        adeptClass = (martialStudyCount > 0 || martialStanceCount > 0) ? 'Martial Study / Stance' : 'Martial Adept (Homebrew)';
      }

      const isMartialBoon = isDisciplineHomebrew('martial', character);
      const activeCharLvl = activeRows.length || Number(character?.level) || 1;
      const computedIl = isMartialBoon
        ? Math.max(1, activeCharLvl)
        : (martialLvls > 0
          ? (martialLvls + Math.floor(otherLvls / 2))
          : Math.max(1, Math.floor(activeCharLvl / 2)));
      const storedIl = Number(character?.tomeOfBattle?.initiatorLevel) || 0;
      const il = character?.isNpc ? Math.max(storedIl, computedIl, 1) : Math.max(computedIl, 1);

      const rawMaxManeuverLvl = Math.min(9, Math.max(1, Math.ceil(il / 2)));
      const readiedList = character?.tomeOfBattle?.readiedManeuvers || [];

      let baseReadied = 0;
      let baseKnownManeuvers = 0;
      let baseKnownStances = 0;

      const effMartialLvls = (martialLvls > 0) ? martialLvls : (isMartialBoon ? il : 0);
      if (effMartialLvls > 0) {
        if (adeptClass === 'Swordsage') {
          baseKnownManeuvers = 5 + effMartialLvls;
          baseReadied = effMartialLvls >= 20 ? 10 : (effMartialLvls >= 18 ? 9 : (effMartialLvls >= 15 ? 8 : (effMartialLvls >= 12 ? 7 : (effMartialLvls >= 8 ? 6 : (effMartialLvls >= 4 ? 5 : 4)))));
          baseKnownStances = effMartialLvls >= 20 ? 6 : (effMartialLvls >= 14 ? 5 : (effMartialLvls >= 9 ? 4 : (effMartialLvls >= 5 ? 3 : (effMartialLvls >= 2 ? 2 : 1))));
        } else if (adeptClass === 'Crusader') {
          baseKnownManeuvers = 5 + Math.floor((effMartialLvls - 1) / 2);
          baseReadied = effMartialLvls >= 20 ? 7 : (effMartialLvls >= 10 ? 6 : 5);
          baseKnownStances = effMartialLvls >= 14 ? 4 : (effMartialLvls >= 8 ? 3 : (effMartialLvls >= 2 ? 2 : 1));
        } else {
          // Warblade & Default Martial Adept (ToB p. 21, Table 1-3: Lvl 1=3, Lvl 2=4, Lvl 3=5, Lvl 4=5, Lvl 5=6...)
          baseKnownManeuvers = effMartialLvls === 1 ? 3 : (3 + Math.ceil(effMartialLvls / 2));
          baseReadied = effMartialLvls >= 20 ? 7 : (effMartialLvls >= 15 ? 6 : (effMartialLvls >= 9 ? 5 : (effMartialLvls >= 4 ? 4 : 3)));
          baseKnownStances = effMartialLvls >= 16 ? 4 : (effMartialLvls >= 10 ? 3 : (effMartialLvls >= 4 ? 2 : 1));
        }
      }

      // D&D 3.5e Tome of Battle RAW (pp. 10, 16, 21, 39, 105-126): Progressive Level-by-Level Slot Ceilings
      const maneuverSlotCeilings = [];
      const stanceSlotCeilings = [];
      const swapLowestManeuverSlot = (newMaxLvl) => {
        if (maneuverSlotCeilings.length === 0) return;
        let minIdx = -1;
        let minVal = 99;
        for (let i = 0; i < maneuverSlotCeilings.length; i++) {
          if (maneuverSlotCeilings[i] < newMaxLvl && maneuverSlotCeilings[i] < minVal) {
            minVal = maneuverSlotCeilings[i];
            minIdx = i;
          }
        }
        if (minIdx >= 0) maneuverSlotCeilings[minIdx] = newMaxLvl;
      };

      let adeptIl = il;
      if (activeRows.length > 0 && martialLvls > 0) {
        let simMartial = 0;
        let simOther = 0;
        let simWb = 0;
        let simSs = 0;
        let simCr = 0;
        let simBcm = 0;
        let simDs = 0;
        let simEb = 0;
        let simJpm = 0;
        let simMon = 0;
        let simRkv = 0;
        let simSsn = 0;
        let simReadied = 0;
        let simClassManeuvers = 0;
        let simClassStances = 0;
        let lastManeuverGrantIl = 1;

        activeRows.forEach(p => {
          const c = (p.className || p.class || '').toLowerCase();
          const isM = MANEUVER_ADEPT_CLASSES.some(k => c.includes(k));
          if (isM) simMartial++;
          else simOther++;
          const stepIl = isMartialBoon ? (simMartial + simOther) : (simMartial > 0 ? (simMartial + Math.floor(simOther / 2)) : Math.max(1, Math.floor((simMartial + simOther) / 2)));
          const stepMaxLvl = Math.min(9, Math.max(1, Math.ceil(Math.max(1, stepIl) / 2)));

          if (isM) {
            lastManeuverGrantIl = stepIl;
            if (c.includes('swordsage')) {
              simSs++;
              if (simSs === 1) {
                for (let k = 0; k < 6; k++) maneuverSlotCeilings.push(stepMaxLvl);
                simClassManeuvers += 6;
                simReadied += 4;
              } else {
                maneuverSlotCeilings.push(stepMaxLvl);
                simClassManeuvers += 1;
                if ([4, 8, 12, 15, 18, 20].includes(simSs)) simReadied += 1;
              }
              if (simSs >= 4 && simSs % 2 === 0) swapLowestManeuverSlot(stepMaxLvl);
              if ([1, 2, 5, 9, 14, 20].includes(simSs)) {
                stanceSlotCeilings.push(stepMaxLvl);
                simClassStances += 1;
              }
            } else if (c.includes('crusader')) {
              simCr++;
              if (simCr === 1) {
                for (let k = 0; k < 5; k++) maneuverSlotCeilings.push(stepMaxLvl);
                simClassManeuvers += 5;
                simReadied += 5;
              } else {
                if (simCr >= 3 && simCr % 2 === 1) {
                  maneuverSlotCeilings.push(stepMaxLvl);
                  simClassManeuvers += 1;
                }
                if ([10, 20].includes(simCr)) simReadied += 1;
              }
              if (simCr >= 4 && simCr % 2 === 0) swapLowestManeuverSlot(stepMaxLvl);
              if ([1, 2, 8, 14].includes(simCr)) {
                stanceSlotCeilings.push(stepMaxLvl);
                simClassStances += 1;
              }
            } else if (c.includes('bloodclaw master')) {
              simBcm++;
              if (simBcm % 2 === 1) {
                maneuverSlotCeilings.push(stepMaxLvl);
                simClassManeuvers += 1;
              }
              if (simBcm === 3) simReadied += 1;
            } else if (c.includes('deepstone sentinel')) {
              simDs++;
              if (simDs % 2 === 1) {
                maneuverSlotCeilings.push(stepMaxLvl);
                simClassManeuvers += 1;
              }
              if (simDs === 3) simReadied += 1;
            } else if (c.includes('eternal blade')) {
              simEb++;
              if (simEb % 2 === 1) {
                maneuverSlotCeilings.push(stepMaxLvl);
                simClassManeuvers += 1;
              }
              if (simEb === 5) {
                stanceSlotCeilings.push(stepMaxLvl);
                simClassStances += 1;
              }
              if ([3, 6, 9].includes(simEb)) simReadied += 1;
            } else if (c.includes('jade phoenix mage')) {
              simJpm++;
              if (simJpm % 2 === 1) {
                maneuverSlotCeilings.push(stepMaxLvl);
                simClassManeuvers += 1;
              }
              if (simJpm === 5) {
                stanceSlotCeilings.push(stepMaxLvl);
                simClassStances += 1;
              }
              if ([3, 6, 9].includes(simJpm)) simReadied += 1;
            } else if (c.includes('master of nine')) {
              simMon++;
              const addM = (simMon % 2 === 1) ? 2 : 1;
              for (let k = 0; k < addM; k++) maneuverSlotCeilings.push(stepMaxLvl);
              simClassManeuvers += addM;
              if ([2, 4].includes(simMon)) {
                stanceSlotCeilings.push(stepMaxLvl);
                simClassStances += 1;
              }
              simReadied += 1;
            } else if (c.includes('ruby knight')) {
              simRkv++;
              if (simRkv % 2 === 0) {
                maneuverSlotCeilings.push(stepMaxLvl);
                simClassManeuvers += 1;
              }
              if ([5, 10].includes(simRkv)) {
                stanceSlotCeilings.push(stepMaxLvl);
                simClassStances += 1;
              }
              if ([3, 6, 9].includes(simRkv)) simReadied += 1;
            } else if (c.includes('shadow sun ninja')) {
              simSsn++;
              if (simSsn % 2 === 1) {
                maneuverSlotCeilings.push(stepMaxLvl);
                simClassManeuvers += 1;
              }
              if (simSsn === 5) {
                stanceSlotCeilings.push(stepMaxLvl);
                simClassStances += 1;
              }
              if ([3, 6, 9].includes(simSsn)) simReadied += 1;
            } else {
              simWb++;
              if (simWb === 1) {
                for (let k = 0; k < 3; k++) maneuverSlotCeilings.push(stepMaxLvl);
                simClassManeuvers += 3;
                simReadied += 3;
              } else {
                if (simWb === 2 || (simWb >= 3 && simWb % 2 === 1)) {
                  maneuverSlotCeilings.push(stepMaxLvl);
                  simClassManeuvers += 1;
                }
                if ([4, 9, 15, 20].includes(simWb)) simReadied += 1;
              }
              if (simWb >= 4 && simWb % 2 === 0) swapLowestManeuverSlot(stepMaxLvl);
              if ([1, 4, 10, 16].includes(simWb)) {
                stanceSlotCeilings.push(stepMaxLvl);
                simClassStances += 1;
              }
            }
          }

          if (Array.isArray(p.feats)) {
            p.feats.forEach(f => {
              const fLow = String(f || '').toLowerCase();
              if (fLow.includes('martial study')) {
                maneuverSlotCeilings.push(stepMaxLvl);
                lastManeuverGrantIl = Math.max(lastManeuverGrantIl, stepIl);
              }
              if (fLow.includes('martial stance')) {
                stanceSlotCeilings.push(stepMaxLvl);
                lastManeuverGrantIl = Math.max(lastManeuverGrantIl, stepIl);
              }
            });
          }
        });

        baseKnownManeuvers = simClassManeuvers;
        baseKnownStances = simClassStances;
        baseReadied = simReadied;
        adeptIl = lastManeuverGrantIl;
      } else if (effMartialLvls > 0) {
        for (let step = 1; step <= effMartialLvls; step++) {
          const stepMaxLvl = Math.min(9, Math.max(1, Math.ceil(step / 2)));
          if (adeptClass === 'Swordsage') {
            if (step === 1) { for (let k = 0; k < 6; k++) maneuverSlotCeilings.push(stepMaxLvl); }
            else maneuverSlotCeilings.push(stepMaxLvl);
            if (step >= 4 && step % 2 === 0) swapLowestManeuverSlot(stepMaxLvl);
            if ([1, 2, 5, 9, 14, 20].includes(step)) stanceSlotCeilings.push(stepMaxLvl);
          } else if (adeptClass === 'Crusader') {
            if (step === 1) { for (let k = 0; k < 5; k++) maneuverSlotCeilings.push(stepMaxLvl); }
            else if (step >= 3 && step % 2 === 1) maneuverSlotCeilings.push(stepMaxLvl);
            if (step >= 4 && step % 2 === 0) swapLowestManeuverSlot(stepMaxLvl);
            if ([1, 2, 8, 14].includes(step)) stanceSlotCeilings.push(stepMaxLvl);
          } else {
            if (step === 1) { for (let k = 0; k < 3; k++) maneuverSlotCeilings.push(stepMaxLvl); }
            else if (step === 2 || (step >= 3 && step % 2 === 1)) maneuverSlotCeilings.push(stepMaxLvl);
            if (step >= 4 && step % 2 === 0) swapLowestManeuverSlot(stepMaxLvl);
            if ([1, 4, 10, 16].includes(step)) stanceSlotCeilings.push(stepMaxLvl);
          }
        }
      }

      const maxKnownManeuvers = Math.max(0, baseKnownManeuvers + martialStudyCount + dmKnownBonus);
      const maxReadied = Math.max(0, baseReadied + (martialLvls === 0 && martialStudyCount > 0 ? 1 : 0) + dmReadiedBonus);
      const maxKnownStances = Math.max(0, baseKnownStances + martialStanceCount + dmStanceBonus);
      const discSet = new Set();
      const addDiscs = (arr) => arr.forEach(d => discSet.add(d));
      activeRows.forEach(p => {
        const c = (p.className || p.class || '').toLowerCase();
        if (c.includes('crusader')) addDiscs(['Devoted Spirit', 'Stone Dragon', 'White Raven']);
        if (c.includes('swordsage')) addDiscs(['Desert Wind', 'Diamond Mind', 'Setting Sun', 'Shadow Hand', 'Stone Dragon', 'Tiger Claw']);
        if (c.includes('warblade')) addDiscs(['Diamond Mind', 'Iron Heart', 'Stone Dragon', 'Tiger Claw', 'White Raven']);
        if (c.includes('bloodclaw master')) addDiscs(['Tiger Claw']);
        if (c.includes('deepstone sentinel')) addDiscs(['Stone Dragon']);
        if (c.includes('eternal blade')) addDiscs(['Devoted Spirit', 'Diamond Mind', 'Iron Heart', 'White Raven']);
        if (c.includes('jade phoenix mage')) addDiscs(['Desert Wind', 'Devoted Spirit']);
        if (c.includes('master of nine')) addDiscs(['Desert Wind', 'Devoted Spirit', 'Diamond Mind', 'Iron Heart', 'Setting Sun', 'Shadow Hand', 'Stone Dragon', 'Tiger Claw', 'White Raven']);
        if (c.includes('ruby knight')) addDiscs(['Devoted Spirit', 'Shadow Hand', 'Stone Dragon', 'White Raven']);
        if (c.includes('shadow sun ninja')) addDiscs(['Setting Sun', 'Shadow Hand']);
      });
      const classDisciplines = discSet.size > 0
        ? Array.from(discSet)
        : (adeptClass === 'Crusader'
          ? ['Devoted Spirit', 'Stone Dragon', 'White Raven']
          : (adeptClass === 'Swordsage'
            ? ['Desert Wind', 'Diamond Mind', 'Setting Sun', 'Shadow Hand', 'Stone Dragon', 'Tiger Claw']
            : (adeptClass === 'Warblade'
              ? ['Diamond Mind', 'Iron Heart', 'Stone Dragon', 'Tiger Claw', 'White Raven']
              : ['Desert Wind', 'Devoted Spirit', 'Diamond Mind', 'Iron Heart', 'Setting Sun', 'Shadow Hand', 'Stone Dragon', 'Tiger Claw', 'White Raven'])));

      while (maneuverSlotCeilings.length < maxKnownManeuvers) {
        maneuverSlotCeilings.push(rawMaxManeuverLvl);
      }
      if (maneuverSlotCeilings.length > maxKnownManeuvers) {
        maneuverSlotCeilings.sort((a, b) => a - b);
        maneuverSlotCeilings.splice(0, maneuverSlotCeilings.length - maxKnownManeuvers);
      }
      maneuverSlotCeilings.sort((a, b) => a - b);

      while (stanceSlotCeilings.length < maxKnownStances) {
        stanceSlotCeilings.push(rawMaxManeuverLvl);
      }
      if (stanceSlotCeilings.length > maxKnownStances) {
        stanceSlotCeilings.sort((a, b) => a - b);
        stanceSlotCeilings.splice(0, stanceSlotCeilings.length - maxKnownStances);
      }
      stanceSlotCeilings.sort((a, b) => a - b);

      const maxManeuverLvl = maneuverSlotCeilings.length > 0
        ? Math.max(...maneuverSlotCeilings)
        : rawMaxManeuverLvl;
      const maxStanceLvl = stanceSlotCeilings.length > 0
        ? Math.max(...stanceSlotCeilings)
        : maxManeuverLvl;

      return {
        il,
        adeptIl,
        maxManeuverLvl,
        maxStanceLvl,
        maneuverSlotCeilings,
        stanceSlotCeilings,
        readiedCount: readiedList.length,
        maxReadied,
        baseReadied,
        dmReadiedBonus,
        maxKnownManeuvers,
        baseKnownManeuvers,
        dmKnownBonus,
        maxKnownStances,
        baseKnownStances,
        dmStanceBonus,
        adeptClass,
        classDisciplines,
        martialLvls,
        otherLvls,
        martialStudyCount,
        martialStanceCount,
        isMartialBoon,
        hasClass: true
      };
    }

    function computeRemainingMartialSlotCeilings(knownItems, slotCeilings) {
      const avail = Array.isArray(slotCeilings) ? [...slotCeilings].sort((a, b) => a - b) : [];
      const knownLvls = Array.isArray(knownItems)
        ? knownItems.map(x => Number(x?.level) || 1).sort((a, b) => a - b)
        : [];
      knownLvls.forEach(lvl => {
        const idx = avail.findIndex(c => c >= lvl);
        if (idx >= 0) {
          avail.splice(idx, 1);
        } else if (avail.length > 0) {
          avail.pop();
        }
      });
      return avail;
    }

    function checkMartialDisciplinePrereq(item, charObj = character) {
      const rawPrereq = String(item?.prereq || '').trim();
      if (!rawPrereq || rawPrereq.toLowerCase() === 'none' || rawPrereq === '0') {
        return { met: true, reqCount: 0, discipline: '', currentCount: 0 };
      }
      const m = rawPrereq.match(/^(\d+)\s+(.+)$/);
      if (!m) {
        return { met: true, reqCount: 0, discipline: rawPrereq, currentCount: 0 };
      }
      const reqCount = Number(m[1]) || 0;
      const disc = m[2].replace(/\s*maneuvers?$/i, '').trim();
      const discLow = disc.toLowerCase();
      const itemNameLow = String(item?.name || '').toLowerCase().trim();
      const knownM = (charObj?.tomeOfBattle?.maneuversKnown || []).filter(
        x => String(x?.discipline || '').toLowerCase().trim() === discLow && String(x?.name || '').toLowerCase().trim() !== itemNameLow
      ).length;
      const knownS = (charObj?.tomeOfBattle?.stancesKnown || []).filter(
        x => String(x?.discipline || '').toLowerCase().trim() === discLow && String(x?.name || '').toLowerCase().trim() !== itemNameLow
      ).length;
      const currentCount = knownM + knownS;
      return {
        met: currentCount >= reqCount,
        reqCount,
        discipline: disc,
        currentCount
      };
    }

    function renderSpellsCockpit() {
      _notifyCalmPrepRender();
    }

    function switchCompactSlotsSource(sourceKey) {
      window.currentCompactSlotsSource = sourceKey;
      _notifyCalmPrepRender();
    }

    function renderSpellSlots() {
      _notifyCalmPrepRender();
    }

    function restoreAllSpellSlots() {
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/restoreAllSlots',
          payload: { discipline: 'all' },
          meta: { label: 'Restore All Spell Slots' }
        });
      } else {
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
        if (character) character.lastModified = new Date().toISOString();
        saveStateToStorage(true);
      }
      renderSpellSlots();
      showDiceTopToast({
        icon: '✨',
        title: 'Spell Slots',
        breakdown: 'All daily spell slots, domain slots, and domain powers refreshed and restored',
        total: 'Restored'
      });
    }

    // Helper: Find damage dice in string
    function findDiceExpression(text) {
      if (!text) return null;
      const m = text.match(/\b(\d+d\d+(?:\s*[+-]\s*\d+)?)\b/i);
      return m ? m[1].replace(/\s+/g, '') : null;
    }

    // Helper: Sanitize Turkish mojibake strings and corrupt characters
    function sanitizeMojibakeString(str) {
      if (typeof str !== 'string') return str;
      return str
        .replace(/\u00E2\u2020\u00B3/g, '\u21B3')
        .replace(/\u00E2\u2020\u2019/g, '\u2794')
        .replace(/\u00C4\u00B0/g, '\u0130')
        .replace(/\u00C4\u00B1/g, '\u0131')
        .replace(/\u00C5\u0178/g, '\u015F')
        .replace(/\u00C5\u017D/g, '\u015E')
        .replace(/\u00C3\u00A7/g, '\u00E7')
        .replace(/\u00C3\u2021/g, '\u00C7')
        .replace(/\u00C3\u00B6/g, '\u00F6')
        .replace(/\u00C3\u2013/g, '\u00D6')
        .replace(/\u00C3\u00BC/g, '\u00FC')
        .replace(/\u00C3\u0153/g, '\u00DC')
        .replace(/\u00C4\u017F/g, '\u011F')
        .replace(/\u00C4\u017D/g, '\u011E');
    }

    // Helper: Check if a Master DB entry is a Child row (parent !== '-' or starts with '\u21B3')
    function isMasterDbChildEntry(item) {
      if (!item) return false;
      if (item.isChild) return true;
      const p = sanitizeMojibakeString(String(item.parent || '')).trim();
      if (p && p !== '-') return true;
      const n = sanitizeMojibakeString(String(item.name || '')).trim();
      return n.startsWith('\u21B3') || n.startsWith('\u2794') || n.startsWith('\u2192') || n.startsWith('>');
    }

    // Helper: Extract clean parent spell/maneuver name from item object or roll title
    function extractCleanParentSpellName(itemOrTitle) {
      if (!itemOrTitle) return '';
      if (typeof itemOrTitle === 'object') {
        if (isMasterDbChildEntry(itemOrTitle) && itemOrTitle.parent && itemOrTitle.parent !== '-') {
          return sanitizeMojibakeString(String(itemOrTitle.parent)).replace(/^[\u21B3\u2794\u2192>\s]+/, '').trim();
        }
        const raw = sanitizeMojibakeString(String(itemOrTitle.name || itemOrTitle.title || '')).trim();
        if (raw) {
          const arrowParts = raw.replace(/^[\u21B3\u2794\u2192>\s]+/, '').split(/[\u2794\u2192â”]/);
          const candidate = arrowParts[0]
            .trim();
          return candidate;
        }
      }
      const str = sanitizeMojibakeString(String(itemOrTitle)).replace(/^[\u21B3\u2794\u2192>\s]+/, '');
      const parts = str.split(/[\u2794\u2192â”]/);
      return parts[0]
        .trim();
    }

    // Helper: Retrieve linked Child entries from Master DB for a Parent spell/maneuver
    function getSpellOrManeuverChildren(itemOrTitle) {
      const parentName = extractCleanParentSpellName(itemOrTitle);
      if (!parentName) return [];
      const allDb = Array.isArray(masterDb) ? masterDb : [];
      let list = [];
      if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.getChildrenForEntry === 'function') {
        list = RuleMaster.getChildrenForEntry({ name: parentName }, allDb);
      } else {
        const pLower = parentName.toLowerCase();
        list = allDb.filter(other => {
          if (!other || !other.name) return false;
          const otherParent = sanitizeMojibakeString(String(other.parent || '')).toLowerCase().trim();
          if (otherParent && otherParent !== '-' && otherParent === pLower) return true;
          const otherName = sanitizeMojibakeString(String(other.name || '')).toLowerCase().trim();
          if (otherName.startsWith('\u21B3') || otherName.startsWith('>')) {
            const afterArrow = otherName.replace(/^[\u21B3\u2794\u2192>\s]+/, '').trim();
            if (afterArrow.startsWith(pLower)) return true;
          }
          return false;
        });
      }
      // Deduplicate children by sanitized name
      const seen = new Set();
      return (list || []).filter(c => {
        if (!c || !c.name) return false;
        const cleanName = sanitizeMojibakeString(String(c.name)).replace(/^[\u21B3\u2794\u2192>\s]+/, '').toLowerCase().trim();
        if (seen.has(cleanName)) return false;
        seen.add(cleanName);
        return true;
      });
    }
    // Helper: Extract short variant label for a Child entry
    function getShortChildVariantTitle(child, parentName) {
      if (!child) return 'Sub-Effect';
      let raw = String(child.name || '').replace(/^↳\s*/, '').trim();
      const pClean = String(parentName || child.parent || '').replace(/^↳\s*/, '').trim();
      if (pClean && raw.toLowerCase().startsWith(pClean.toLowerCase())) {
        raw = raw.slice(pClean.length).trim();
      }
      raw = raw.replace(/^[:\-–—]\s*/, '').replace(/^\((.*)\)$/, '$1').trim();
      return raw || String(child.name || 'Sub-Effect').replace(/^↳\s*/, '').trim();
    }

    // Classify spell or maneuver effect for Option A interactive HP / Temp HP actions
    function classifySpellOrManeuverEffect(itemOrTitle) {
      if (!itemOrTitle) return 'damage';
      if (typeof itemOrTitle === 'object' && itemOrTitle.effectType) {
        return itemOrTitle.effectType;
      }
      const rawName = (typeof itemOrTitle === 'string' ? itemOrTitle : (itemOrTitle.name || itemOrTitle.title || '')).toLowerCase().trim();
      const rawDesc = (typeof itemOrTitle === 'object' ? (itemOrTitle.benefit || itemOrTitle.notes || itemOrTitle.description || '') : '').toLowerCase().trim();

      // Explicit Undead override: Inflict spells heal undead
      if (rawName.includes('inflict') && rawName.includes('undead')) {
        return 'heal';
      }

      // 1. Vampiric / Life Drain (Deals damage AND grants Temp HP / Heal)
      if (
        rawName.includes('vampiric') ||
        rawName.includes('consumptive field') ||
        rawDesc.includes('damage as temp hp') ||
        rawDesc.includes('equal to the damage')
      ) {
        return 'vampiric';
      }

      // 2. Blood Sacrifice (Blade of Blood: Sacrifice 5 HP for +2d6)
      if (rawName.includes('blade of blood')) {
        return 'blood_sacrifice';
      }

      // 3. Direct Healing (Cure Wounds, Heal, Close Wounds, Devoted Spirit strikes)
      if (
        rawName.includes('cure ') ||
        rawName === 'heal' ||
        rawName.startsWith('heal ') ||
        rawName.includes('mass heal') ||
        rawName.includes('close wounds') ||
        rawName.includes('faith healing') ||
        rawName.includes('panacea') ||
        rawName.includes("crusader's strike") ||
        rawName.includes('crusader strike') ||
        rawName.includes('revitalizing strike') ||
        rawName.includes('rallying strike') ||
        rawName.includes('strike of righteous vitality') ||
        rawName.includes('martial spirit') ||
        rawDesc.includes('cures ') ||
        rawDesc.includes('heals ')
      ) {
        return 'heal';
      }

      // 4. Temporary HP (False Life, Aid, Virtue, Heroes' Feast)
      if (
        rawName.includes('false life') ||
        rawName === 'aid' ||
        rawName.startsWith('aid ') ||
        rawName.includes('virtue') ||
        rawDesc.includes('temporary hp') ||
        rawDesc.includes('temporary hit points') ||
        rawDesc.includes('temp hp')
      ) {
        return 'temp_hp';
      }

      return 'damage';
    }

    // ====================================================
    // PRE-CAST 5-SECOND CHOICE TOAST & VARIANT SELECTOR
    // ====================================================
    let _spellPreCastCountdownInterval = null;
    let _spellPreCastTimeout = null;

    function clearSpellPreCastChoice() {
      if (_spellPreCastCountdownInterval) {
        clearInterval(_spellPreCastCountdownInterval);
        _spellPreCastCountdownInterval = null;
      }
      if (_spellPreCastTimeout) {
        clearTimeout(_spellPreCastTimeout);
        _spellPreCastTimeout = null;
      }
      const existing = document.getElementById('spell-precast-choice-toast');
      if (existing) {
        existing.classList.remove('translate-y-0', 'opacity-100');
        existing.classList.add('-translate-y-8', 'opacity-0');
        setTimeout(() => existing.remove(), 250);
      }
    }

    function showSpellPreCastChoiceToast(data) {
      if (!data || !Array.isArray(data.options) || data.options.length === 0) return;
      clearSpellPreCastChoice();

      const { spell, slot, lvl, cl, options } = data;
      const spellName = spell.name || 'Spell';
      const slotLabel = lvl === 0 ? 'Level 0 (Cantrip)' : `Level ${lvl} Slot`;

      let container = document.getElementById('dice-top-toast-container');
      if (!container) {
        container = document.createElement('div');
        container.id = 'dice-top-toast-container';
        container.className = 'fixed top-4 left-1/2 -translate-x-1/2 z-[10000] flex flex-col items-center gap-2 pointer-events-none transition-all duration-300 max-w-[94vw] sm:max-w-md w-max';
        document.body.appendChild(container);
      } else {
        container.classList.add('gap-2');
      }

      // Remove unpinned toasts
      const items = container.querySelectorAll('.dice-toast-item');
      items.forEach(it => {
        if (it._dismissTimer) clearTimeout(it._dismissTimer);
        it.remove();
      });

      const toast = document.createElement('div');
      toast.id = 'spell-precast-choice-toast';
      toast.className = 'dice-toast-item pointer-events-auto transform -translate-y-8 opacity-0 transition-all duration-300 ease-out border-2 border-amber-500/80 rounded-2xl p-3.5 sm:p-4 backdrop-blur-md flex flex-col gap-2.5 text-white max-w-[94vw] sm:max-w-md w-full select-none shadow-[0_0_30px_rgba(245,158,11,0.25)]';

      let btnsHtml = '';
      options.forEach((opt, idx) => {
        btnsHtml += `
          <button type="button" data-opt-idx="${idx}" class="${opt.className || 'px-2.5 py-1.5 rounded-lg text-xs font-bold bg-amber-950 hover:bg-amber-800 text-amber-200 border border-amber-500/80 transition cursor-pointer shadow inline-flex items-center gap-1'}">
            ${UI.escapeHtml(opt.label)}
          </button>
        `;
      });
      btnsHtml += `
        <button type="button" id="spell-precast-cancel-btn" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 transition cursor-pointer">
          \u274C Cancel
        </button>
      `;

      toast.innerHTML = `
        <div class="flex items-center justify-between gap-2 border-b border-slate-700/80 pb-2">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-xl shrink-0">\uD83D\uDD2E</span>
            <div class="min-w-0">
              <div class="text-sm font-black text-amber-300 truncate">${spellName}</div>
              <div class="text-[11px] text-slate-400 font-medium">${slotLabel} \u2022 Select Option</div>
            </div>
          </div>
          <span id="spell-precast-countdown-badge" class="px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-500/20 text-amber-300 border border-amber-400/60 shrink-0 font-mono animate-pulse">
            ⏳ 30s
          </span>
        </div>
        <div class="text-[11px] text-slate-300">
          Please select the spell variant or sacrifice option (waiting 30s).
        </div>
        <div id="spell-precast-btns-bar" class="flex flex-wrap items-center gap-1.5 pt-1">
          ${btnsHtml}
        </div>
        <div class="w-full bg-slate-800 rounded-full h-1 overflow-hidden mt-0.5">
          <div id="spell-precast-progress" class="bg-amber-400 h-full transition-all duration-1000 ease-linear rounded-full" style="width: 100%;"></div>
        </div>
      `;

      container.appendChild(toast);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          toast.classList.remove('-translate-y-8', 'opacity-0');
          toast.classList.add('translate-y-0', 'opacity-100');
        });
      });

      // Bind button events
      const btnsBar = toast.querySelector('#spell-precast-btns-bar');
      if (btnsBar) {
        options.forEach((opt, idx) => {
          const btn = btnsBar.querySelector(`[data-opt-idx="${idx}"]`);
          if (btn) {
            btn.addEventListener('click', (e) => {
              e.stopPropagation();
              clearSpellPreCastChoice();
              if (typeof consumeActionEconomy === 'function') {
                consumeActionEconomy(data?.spellItem || 'standard', spellName);
              }
              if (typeof opt.execute === 'function') {
                opt.execute();
              }
            });
          }
        });
        const cancelBtn = btnsBar.querySelector('#spell-precast-cancel-btn');
        if (cancelBtn) {
          cancelBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            clearSpellPreCastChoice();
          });
        }
      }

      // 30-second countdown timer
      let secondsLeft = 30;
      const totalSeconds = 30;
      const badge = toast.querySelector('#spell-precast-countdown-badge');
      const progress = toast.querySelector('#spell-precast-progress');

      _spellPreCastCountdownInterval = setInterval(() => {
        secondsLeft--;
        if (badge) badge.textContent = `⏳ ${secondsLeft}s`;
        if (progress) progress.style.width = `${(secondsLeft / totalSeconds) * 100}%`;

        if (secondsLeft <= 0) {
          clearSpellPreCastChoice();
          // Notify user: spell aborted, slot NOT spent
          showDiceTopToast({
            icon: '⏳',
            title: `${spellName} Cancelled`,
            breakdown: 'No selection made within 30 seconds • Spell slot was not expended.',
            total: 'Cancelled'
          });
        }
      }, 1000);

      // Sayfada boşa / toast dışına tıklandığında büyüyü iptal et ve slotu harcama
      setTimeout(() => {
        const onOutsidePrecastClick = (e) => {
          const el = document.getElementById('spell-precast-choice-toast');
          if (!el) {
            document.removeEventListener('click', onOutsidePrecastClick);
            return;
          }
          if (e.target.closest('#spell-precast-choice-toast')) return;
          document.removeEventListener('click', onOutsidePrecastClick);
          clearSpellPreCastChoice();
          showDiceTopToast({
            icon: 'ℹ️',
            title: `${spellName} Cancelled`,
            breakdown: 'Dismissed • Spell slot was not expended.',
            total: 'Cancelled'
          }, { autoDismiss: true, dismissMs: 3000 });
        };
        document.addEventListener('click', onOutsidePrecastClick);
      }, 60);
    }

    function getSpellPreCastOptions(spellItem, cl, slotRef, lvl, castCtx = null) {
      if (!spellItem) return null;
      if (isMasterDbChildEntry(spellItem)) return null;

      const rawName = String(spellItem.name || '').trim();
      const pName = extractCleanParentSpellName(spellItem);
      const children = getSpellOrManeuverChildren(pName);
      const effType = classifySpellOrManeuverEffect(spellItem);

      const isBloodSacrifice = effType === 'blood_sacrifice' || /feda|blade of blood/i.test(rawName) || Number(spellItem.selfHpCost) > 0;
      const hasChildren = Array.isArray(children) && children.length > 0;

      if (!isBloodSacrifice && !hasChildren) {
        return null;
      }

      const dispatchPreCastChoice = (hpCost = 0, variantLabel = '') => {
        const disc = (castCtx && castCtx.discipline) || 'spontaneous';
        const sIdx = castCtx && castCtx.spellIdx !== undefined ? castCtx.spellIdx : undefined;
        const isDom = Boolean(castCtx && castCtx.isDomain);
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/castSpell',
            payload: {
              discipline: disc,
              index: sIdx,
              spellIndex: sIdx,
              spellId: spellItem.id,
              spellName: pName,
              spellLevel: lvl,
              level: lvl,
              isDomain: isDom,
              isDomainSpell: isDom,
              markPreparedCast: true,
              selfHpCost: hpCost > 0 ? hpCost : 0,
              actionType: spellItem,
              actionLabel: pName
            },
            meta: { label: variantLabel ? `Cast ${pName} (${variantLabel})` : `Cast ${pName}` }
          });
          const out = CharStore.getLastOutcome();
          if (!out || (out.status !== 'spell_cast' && out.status !== 'cast_at_will')) return false;
          if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
        } else if (slotRef && slotRef.used < slotRef.daily) {
          slotRef.used++;
          if (hpCost > 0 && character?.hp) {
            character.hp.current = Math.max(-10, (Number(character.hp.current) || 0) - hpCost);
          }
          saveStateToStorage(true);
          if (typeof consumeActionEconomy === 'function') consumeActionEconomy(spellItem, pName);
        } else {
          return false;
        }
        renderAll();
        return true;
      };

      const options = [];

      if (hasChildren) {
        children.forEach(child => {
          const childDice = resolveSpellEffectiveFormula(child, cl);
          const shortTitle = getShortChildVariantTitle(child, pName);
          const childEff = classifySpellOrManeuverEffect(child);
          const hpCost = Number(child.selfHpCost) || (/feda/i.test(child.name || '') ? 5 : 0);

          let btnClass = 'px-2.5 py-1.5 rounded-lg text-xs font-bold transition shadow cursor-pointer inline-flex items-center gap-1 ';
          if (hpCost > 0 || childEff === 'blood_sacrifice_roll') {
            btnClass += 'bg-rose-900/90 hover:bg-rose-700 text-rose-100 border border-rose-400';
          } else if (childEff === 'heal') {
            btnClass += 'bg-emerald-900/90 hover:bg-emerald-700 text-emerald-100 border border-emerald-400';
          } else {
            btnClass += 'bg-amber-950/90 hover:bg-amber-800 text-amber-200 border border-amber-500/80';
          }

          let label = child.childButtonLabel || (childDice ? `${shortTitle} (${childDice})` : shortTitle);
          if (hpCost > 0 && !label.includes('HP')) {
            label = `\uD83E\uDE78 -${hpCost} HP Sacrifice: ${label}`;
          }

          options.push({
            label,
            className: btnClass,
            execute: () => {
              if (!dispatchPreCastChoice(hpCost, shortTitle)) return;
              if (childDice) {
                rollSpellOrManeuverFormula(
                  childDice,
                  `${pName} \u2794 ${shortTitle}${hpCost > 0 ? ` (\u2022 -${hpCost} HP Sacrifice)` : ''}`,
                  child,
                  { name: pName }
                );
              } else {
                showDiceTopToast({
                  icon: '\u26A1',
                  title: `${pName} \u2794 ${shortTitle}`,
                  breakdown: child.benefit || child.description || 'Sub-effect applied',
                  total: child.shortResult || 'Special Effect'
                });
              }
            }
          });
        });

        // Add standard/normal variant if parent formula is distinct and not represented
        const parentDice = resolveSpellEffectiveFormula(spellItem, cl);
        const hasMatchingChildDice = options.some(o => parentDice && o.label.includes(parentDice));
        if (parentDice && !hasMatchingChildDice && !/blade of blood/i.test(pName)) {
          options.unshift({
            label: `\u2600\uFE0F Standard (${parentDice})`,
            className: 'px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 transition cursor-pointer',
            execute: () => {
              if (!dispatchPreCastChoice(0, 'Standard')) return;
              rollSpellOrManeuverFormula(
                parentDice,
                `${pName} (Level ${lvl} \u2022 -1 Slot)`,
                spellItem
              );
            }
          });
        }
      } else if (isBloodSacrifice) {
        options.push(
          {
            label: '\uD83E\uDE78 Sacrifice 5 HP (3d6)',
            className: 'px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-800 hover:bg-rose-700 text-rose-100 border border-rose-400 transition shadow cursor-pointer',
            execute: () => {
              if (!dispatchPreCastChoice(5, '5 HP Sacrifice')) return;
              rollSpellOrManeuverFormula(
                '3d6',
                `${pName} \u2794 5 HP Sacrifice (3d6 Damage)`,
                { name: `${pName} (5 HP Sacrifice)`, dice: '3d6', effectType: 'damage' },
                { name: pName }
              );
            }
          },
          {
            label: '\u2694\uFE0F No Sacrifice (1d6)',
            className: 'px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 transition cursor-pointer',
            execute: () => {
              if (!dispatchPreCastChoice(0, 'No Sacrifice')) return;
              rollSpellOrManeuverFormula(
                '1d6',
                `${pName} \u2794 No Sacrifice (1d6 Damage)`,
                { name: `${pName} (No Sacrifice)`, dice: '1d6', effectType: 'damage' },
                { name: pName }
              );
            }
          }
        );
      }

      return {
        spell: spellItem,
        slot: slotRef,
        lvl,
        cl,
        options
      };
    }
    function buildOptionAToastActions(effectType, amount, cleanSourceName, spellObj = null) {
      const val = Math.max(0, Number(amount) || 0);
      if (val <= 0) return [];
      const labelName = (cleanSourceName || 'Spell').replace(/\s*\(.*?\)\s*/g, '').trim();

      if (effectType === 'heal') {
        const healActions = [
          {
            label: `💚 Self (+${val} HP)`,
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-700 hover:bg-emerald-600 text-white border border-emerald-400 transition shadow cursor-pointer',
            onClick: () => applySpellHealToSelf(val, labelName)
          }
        ];
        const partyTargets = (typeof getCampaignPartyTargets === 'function') ? getCampaignPartyTargets() : [];
        if (partyTargets.length > 0 && typeof sendCampaignBuffOffer === 'function') {
          const { cl } = typeof getCasterInfo === 'function' ? getCasterInfo() : { cl: Number(character?.level) || 1 };
          const lblSafe = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(labelName) : labelName;
          const payloadSpell = spellObj && typeof spellObj === 'object' ? spellObj : { name: labelName, type: 'Spell' };
          partyTargets.slice(0, 5).forEach(p => {
            const pSafe = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(p.name) : p.name;
            healActions.push({
              label: `📡 ${pSafe} (+${val} HP)`,
              className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-700 hover:bg-indigo-600 text-white border border-indigo-400 transition shadow cursor-pointer',
              onClick: () => {
                sendCampaignBuffOffer(payloadSpell, [p.charId], { cl, grantedHeal: val });
                showDiceTopToast({
                  icon: '📡',
                  title: `${lblSafe} ➔ ${pSafe}`,
                  breakdown: `Sent +${val} HP Heal to ${pSafe}`,
                  total: `+${val}`
                });
              }
            });
          });
        }
        healActions.push({
          label: '🤝 Ally / Target',
          className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 transition cursor-pointer',
          onClick: () => {
            const t = document.getElementById('dice-top-toast');
            if (t) t.remove();
          }
        });
        return healActions;
      }

      if (effectType === 'vampiric') {
        return [
          {
            label: `🛡️ +${val} Temp HP (RAW)`,
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-cyan-800 hover:bg-cyan-700 text-cyan-100 border border-cyan-400 transition shadow cursor-pointer',
            onClick: () => applySpellTempHpToSelf(val, labelName)
          },
          {
            label: `💚 +${val} Real HP`,
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-800 hover:bg-emerald-700 text-emerald-100 border border-emerald-500 transition shadow cursor-pointer',
            onClick: () => applySpellHealToSelf(val, labelName)
          }
        ];
      }

      if (effectType === 'temp_hp') {
        const tempActions = [
          {
            label: `🛡️ Self (+${val} Temp HP)`,
            className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-cyan-800 hover:bg-cyan-700 text-cyan-100 border border-cyan-400 transition shadow cursor-pointer',
            onClick: () => applySpellTempHpToSelf(val, labelName)
          }
        ];
        const partyTargets = (typeof getCampaignPartyTargets === 'function') ? getCampaignPartyTargets() : [];
        if (partyTargets.length > 0 && spellObj && typeof sendCampaignBuffOffer === 'function') {
          const { cl } = typeof getCasterInfo === 'function' ? getCasterInfo() : { cl: Number(character?.level) || 1 };
          partyTargets.slice(0, 5).forEach(p => {
            const pSafe = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(p.name) : p.name;
            const lblSafe = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml(labelName) : labelName;
            tempActions.push({
              label: `📡 ${pSafe} (+${val} Temp HP)`,
              className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-700 hover:bg-indigo-600 text-white border border-indigo-400 transition shadow cursor-pointer',
              onClick: () => {
                sendCampaignBuffOffer(spellObj, [p.charId], { cl, grantedTempHp: val });
                showDiceTopToast({
                  icon: '📡',
                  title: `${lblSafe} ➔ ${pSafe}`,
                  breakdown: `Sent +${val} Temp HP & buff to ${pSafe}`,
                  total: `+${val}`
                });
              }
            });
          });
        }
        tempActions.push({
          label: '🤝 Ally / Skip',
          className: 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 transition cursor-pointer',
          onClick: () => {
            const t = document.getElementById('dice-top-toast');
            if (t) t.remove();
          }
        });
        return tempActions;
      }

      return [];
    }

    // Build Toast action buttons for all Child entries linked to the Parent in Master DB
    function buildChildVariantToastActions(currentItem, rootParentItem = null) {
      const parentRef = rootParentItem || currentItem;
      const parentName = extractCleanParentSpellName(parentRef);
      if (!parentName) return [];
      const children = getSpellOrManeuverChildren(parentName);
      if (!children || children.length === 0) return [];

      const { cl } = typeof getCasterInfo === 'function' ? getCasterInfo() : { cl: 6 };
      const currentNameLower = (typeof currentItem === 'object' && currentItem?.name ? currentItem.name : '').toLowerCase().trim();

      return children.map(child => {
        const childDice = resolveSpellEffectiveFormula(child, cl);
        const shortTitle = getShortChildVariantTitle(child, parentName);
        const isCurrent = currentNameLower && currentNameLower === (child.name || '').toLowerCase().trim();
        const effType = classifySpellOrManeuverEffect(child);

        let btnClass = 'px-2.5 py-1 rounded-lg text-[11px] font-bold transition shadow cursor-pointer inline-flex items-center gap-1 ';
        if (isCurrent) {
          btnClass += 'bg-amber-600 text-slate-950 border border-amber-300 ring-1 ring-amber-300';
        } else if (effType === 'blood_sacrifice_roll' || child.selfHpCost) {
          btnClass += 'bg-rose-900/90 hover:bg-rose-700 text-rose-100 border border-rose-400/80';
        } else if (effType === 'heal') {
          btnClass += 'bg-emerald-900/90 hover:bg-emerald-700 text-emerald-100 border border-emerald-500/80';
        } else if (effType === 'duration' || effType === 'status') {
          btnClass += 'bg-purple-900/90 hover:bg-purple-700 text-purple-100 border border-purple-400/80';
        } else {
          btnClass += 'bg-amber-950/90 hover:bg-amber-800 text-amber-200 hover:text-white border border-amber-500/80';
        }

        const displayText = child.childButtonLabel || (childDice ? `${shortTitle} (${childDice})` : shortTitle);
        const labelHtml = childDice
          ? `${getFormulaDiceIconSvg(childDice, 'w-3.5 h-3.5 text-amber-300 shrink-0')}<span>${displayText}</span>`
          : `<span>${displayText}</span>`;

        return {
          label: labelHtml,
          className: btnClass,
          onClick: () => executeChildSpellOrManeuverVariant(child, parentName)
        };
      });
    }

    // Execute a Child entry from the Toast without spending an additional spell slot
    function executeChildSpellOrManeuverVariant(child, parentName) {
      if (!child) return;
      const pName = parentName || extractCleanParentSpellName(child) || 'Spell';
      const shortTitle = getShortChildVariantTitle(child, pName);
      const { cl } = typeof getCasterInfo === 'function' ? getCasterInfo() : { cl: 6 };
      const childDice = resolveSpellEffectiveFormula(child, cl);

      // Handle self HP sacrifice if required by Child (e.g. Blade of Blood -5 HP -> 3d6)
      let sacrificeNote = '';
      const hpCost = Number(child.selfHpCost) || 0;
      if (hpCost > 0 && character?.hp) {
        applySpellSelfDamage(hpCost, child.name || pName, false);
        sacrificeNote = ` • -${hpCost} HP Sacrifice (${character.hp.current}/${character.hp.max} HP)`;
      }

      if (childDice) {
        rollSpellOrManeuverFormula(
          childDice,
          `${pName} ➔ ${shortTitle}${sacrificeNote}`,
          child,
          { name: pName }
        );
      } else {
        const childActions = buildChildVariantToastActions(child, { name: pName });
        showDiceTopToast({
          icon: '⚡',
          title: `${pName} ➔ ${shortTitle}`,
          breakdown: child.benefit || child.description || 'Sub-effect applied',
          total: child.shortResult || 'Special Effect',
          actions: childActions
        });
      }
    }

    // Direct dice roller for spells and maneuvers (supports both XdY+Z and flat numbers like '1' or '60')
    function rollSpellOrManeuverFormula(expr, title, sourceItem = null, rootParentItem = null) {
      if (!expr) return;
      const clean = String(expr).trim();
      const effectType = classifySpellOrManeuverEffect(sourceItem || title);
      const unitLabel = (sourceItem && typeof sourceItem === 'object' && sourceItem.unitLabel) ? sourceItem.unitLabel : '';

      // Flat number case (e.g. Cure Minor Wounds = '1', Heal = '60')
      if (/^\d+$/.test(clean)) {
        const flatVal = parseInt(clean, 10) || 0;
        const actions = buildOptionAToastActions(effectType, flatVal, (sourceItem && sourceItem.name) || title, sourceItem);
        const toastIcon = getFormulaDiceIconSvg(clean, effectType === 'heal' ? 'w-6 h-6 text-emerald-400' : (effectType === 'vampiric' ? 'w-6 h-6 text-rose-400' : (effectType === 'temp_hp' ? 'w-6 h-6 text-cyan-400' : 'w-6 h-6 text-amber-400')));
        addDiceHistoryEntry({
          icon: toastIcon,
          title: `${title}`,
          formula: `${flatVal}`,
          breakdown: `Fixed Effect: ${flatVal}`,
          total: flatVal,
          isCrit: false,
          critInfo: ''
        });
        showDiceTopToast({
          icon: toastIcon,
          title: title || 'Spell Effect',
          breakdown: effectType === 'heal' ? `Healing Amount: +${flatVal} HP` : (sourceItem?.benefit || `Effect Value: ${flatVal}`),
          total: effectType === 'heal' ? `+${flatVal}` : (unitLabel ? `${flatVal} ${unitLabel}` : flatVal),
          actions
        }, { replaceId: 'dice-roll-active-toast' });
        if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
          window.Sheet.results.publish({
            kind: effectType === 'heal' ? 'heal' : 'spell',
            title: title || 'Spell Effect',
            summary: effectType === 'heal' ? `+${flatVal} HP` : `${flatVal}${unitLabel ? ' ' + unitLabel : ''}`,
            total: String(flatVal),
            formula: `${flatVal}`,
            breakdown: `Fixed Effect: ${flatVal}`
          });
        }
        return flatVal;
      }

      const match = clean.match(/^(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?$/i);
      if (!match) {
        showToast(`Dice formula: ${expr}`, 'info', { wrap: true });
        return;
      }
      const count = parseInt(match[1], 10);
      const sides = parseInt(match[2], 10);
      const sign = match[3] || '+';
      const mod = match[4] ? parseInt(match[4], 10) * (sign === '-' ? -1 : 1) : 0;

      const mmInfo = (sourceItem && Array.isArray(sourceItem.metamagic) && sourceItem.metamagic.length > 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function')
        ? RuleEngine.resolveMetamagic(sourceItem, character)
        : null;
      const mmDmgMode = mmInfo ? mmInfo.damageMode : 'normal';
      const isMaximizeSpell = mmDmgMode === 'maximize' || mmDmgMode === 'maximize_and_empower';
      const isEmpowerSpell = mmDmgMode === 'empower' || mmDmgMode === 'maximize_and_empower';
      const forceMaxDice = Boolean(isMaximizeSpell && !isEmpowerSpell);

      const dice3dList = [];
      const rolls = [];
      let sumOfDice = 0;
      for (let i = 0; i < count; i++) {
        const r = forceMaxDice ? sides : (Math.floor(Math.random() * sides) + 1);
        rolls.push(r);
        sumOfDice += r;
        if (dice3dList.length < 6) {
          dice3dList.push({ type: 'd' + sides, value: r });
        }
      }

      let grandTotal = sumOfDice + mod;
      let breakdownStr = `${count}d${sides} [${rolls.join(', ')}]`;
      if (mod !== 0) breakdownStr += ` ${mod >= 0 ? '+' : '-'} ${Math.abs(mod)}`;
      if (isMaximizeSpell && isEmpowerSpell) {
        const maxVal = count * sides + mod;
        const empBonus = Math.floor((sumOfDice + mod) * 0.5);
        grandTotal = maxVal + empBonus;
        breakdownStr = `Max (${maxVal}) + Empower (+${empBonus} from [${rolls.join(', ')}])`;
      } else if (isMaximizeSpell) {
        grandTotal = count * sides + mod;
        breakdownStr = `Maximized ${count}d${sides} [${rolls.join(', ')}]${mod !== 0 ? ` ${mod >= 0 ? '+' : '-'} ${Math.abs(mod)}` : ''}`;
      } else if (isEmpowerSpell) {
        const baseTot = sumOfDice + mod;
        grandTotal = Math.floor(baseTot * 1.5);
        breakdownStr += ` = ${baseTot} × 1.5`;
      }
      if (unitLabel) breakdownStr += ` • ${unitLabel}`;

      const onDone = () => {
        const actions = buildOptionAToastActions(effectType, grandTotal, (sourceItem && sourceItem.name) || title, sourceItem);
        const toastIcon = getFormulaDiceIconSvg(
          clean,
          effectType === 'heal'
            ? 'w-6 h-6 text-emerald-400'
            : (effectType === 'vampiric'
              ? 'w-6 h-6 text-rose-400'
              : (effectType === 'temp_hp'
                ? 'w-6 h-6 text-cyan-400'
                : 'w-6 h-6 text-amber-400'))
        );

        addDiceHistoryEntry({
          icon: getFormulaDiceIconSvg(clean, 'w-5 h-5 text-amber-400'),
          title: `${title} (${clean})`,
          formula: clean,
          breakdown: breakdownStr,
          total: grandTotal,
          isCrit: false,
          critInfo: ''
        });
        showDiceTopToast({
          icon: toastIcon,
          title: title || 'Dice Roll',
          breakdown: breakdownStr,
          total: effectType === 'heal' ? `+${grandTotal}` : (unitLabel ? `${grandTotal} ${unitLabel}` : grandTotal),
          actions
        }, { replaceId: 'dice-roll-active-toast' });
        if (window.Sheet && window.Sheet.results && typeof window.Sheet.results.publish === 'function') {
          window.Sheet.results.publish({
            kind: effectType === 'heal' ? 'heal' : 'spell',
            title: title || 'Dice Roll',
            summary: effectType === 'heal' ? `+${grandTotal} HP` : `${grandTotal}${unitLabel ? ' ' + unitLabel : ''}`,
            total: String(grandTotal),
            formula: clean,
            breakdown: breakdownStr
          });
        }
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function' && dice3dList.length > 0) {
        showDiceTopToast({
          icon: getFormulaDiceIconSvg(clean, 'w-6 h-6 text-amber-400') || '⚡',
          title: title || 'Dice Roll',
          breakdown: `Rolling dice... [${clean}]`,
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

    // Tome of Battle Maneuvers & Stances
    function renderManeuvers() {
      _notifyCalmPrepRender();
    }

    function setManeuverTypeFilter(typeKey) {
      window._maneuverCurrentTypeFilter = typeKey;
      renderManeuvers();
    }

    function openManeuverPickerModal(type = 'Maneuver', preselectLevel = 'all') {
      window._spellPickerTargetPool = 'martial';
      openSpellManeuverPickerModal(type, preselectLevel !== undefined && preselectLevel !== null ? preselectLevel : 'all');
    }

    function openReadyManeuverFromPoolModal(slotIdx = 0) {
      if (window.CalmModals && window.CalmModals.isCalmActive()) {
        window.CalmModals.openReadyManeuverModal(slotIdx);
        return;
      }
      let modal = document.getElementById('maneuver-ready-pool-modal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'maneuver-ready-pool-modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('data-calm-modal', '1');
        modal.className = 'fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 overflow-y-auto hidden';
        modal.addEventListener('click', (e) => {
          if (e.target === modal) closeReadyManeuverFromPoolModal();
        });
        document.body.appendChild(modal);
      } else {
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('data-calm-modal', '1');
      }

      const initInfo = getInitiatorInfo();
      const maxReadied = initInfo.maxReadied || 3;
      const readied = character?.tomeOfBattle?.readiedManeuvers || [];
      const readiedNames = readied.map(m => (m.name || '').toLowerCase().trim());
      const known = (character?.tomeOfBattle?.maneuversKnown || []).slice().sort((a, b) => {
        const lA = Number(a.level) || 1;
        const lB = Number(b.level) || 1;
        if (lA !== lB) return lA - lB;
        return String(a.name || '').localeCompare(String(b.name || ''));
      });
      const unreadied = known.filter(m => !readiedNames.includes((m.name || '').toLowerCase().trim()));

      let bodyHtml = '';
      if (unreadied.length === 0) {
        bodyHtml = `
          <div class="py-6 text-center space-y-3">
            <div class="text-3xl">📚</div>
            <p class="text-xs text-slate-300 font-bold">
              ${known.length === 0
                ? 'No maneuvers found in your Maneuvers &amp; Stances Known Pool yet.'
                : 'All maneuvers in your Known Pool are already readied in your combat deck.'}
            </p>
            <p class="text-[11px] text-slate-400">
              First learn maneuvers into your <strong>Pool: Maneuvers &amp; Stances Known</strong>, then ready them into your active combat slots.
            </p>
            <div class="pt-2 flex flex-wrap items-center justify-center gap-2">
              <button type="button" data-action="spells:learn-maneuver-from-ready-modal" class="calm-modal-btn-primary px-3.5 py-2 bg-rose-700 hover:bg-rose-600 text-white rounded-lg text-xs font-bold transition shadow border border-rose-500 cursor-pointer inline-flex items-center gap-1.5">
                <span>⚔️</span>
                <span>+ Learn New Maneuver to Known Pool (${known.length}/${initInfo.maxKnownManeuvers || 0})</span>
              </button>
            </div>
          </div>
        `;
      } else {
        bodyHtml = unreadied.map(m => {
          const dmgExpr = (() => {
            const blk = (m.effects || []).find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'));
            return blk?.dice || (blk?.count && blk?.die ? `${blk.count}${blk.die}` : null) || m.damageDice || findDiceExpression(m.notes || m.benefit);
          })();
          const mLvl = Number(m.level) || 1;
          return `
            <div class="p-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 hover:border-rose-500/60 transition flex items-center justify-between gap-3">
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="badge bg-rose-950 text-rose-300 border border-rose-700 text-[10px] font-bold font-mono">Lvl ${mLvl}</span>
                  <span class="text-xs font-extrabold text-white">${UI.escapeHtml(m.name)}</span>
                  <span class="badge bg-slate-950 text-rose-300 border text-[10px] font-semibold">${m.discipline || 'Iron Heart'}</span>
                  <span class="text-[10px] text-amber-300 font-semibold">${m.action || 'Standard Action'}</span>
                  ${dmgExpr ? `<span class="badge bg-amber-950/90 text-amber-300 border border-amber-700/70 text-[10px] font-mono font-bold">${dmgExpr}</span>` : ''}
                </div>
                <div class="text-[11px] text-slate-300 line-clamp-2">${UI.escapeHtml(m.notes || m.benefit || '-')}</div>
              </div>
              <div class="shrink-0">
                <button type="button" data-action="spells:ready-maneuver-from-modal" data-name="${escape(m.name)}" class="px-3 py-1.5 bg-rose-700 hover:bg-rose-600 text-white rounded-lg text-xs font-bold border border-rose-500 transition shadow flex items-center gap-1 cursor-pointer whitespace-nowrap">
                  <span>⚡</span>
                  <span>Ready</span>
                </button>
              </div>
            </div>
          `;
        }).join('');
      }

      modal.innerHTML = `
        <div class="calm-modal-card bg-slate-950 border border-rose-500/70 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden flex flex-col">
          <div class="calm-modal-head bg-slate-950 px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <div class="w-8 h-8 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center text-base">⚡</div>
              <div>
                <h3 class="calm-modal-title text-xs md:text-sm font-extrabold text-white">Ready Maneuver: Slot #${slotIdx + 1}</h3>
                <p class="calm-modal-sub text-[11px] text-slate-400">Select from your Known Maneuver Pool (${readied.length} / ${maxReadied} Readied)</p>
              </div>
            </div>
            <button type="button" data-action="spells:close-ready-maneuver-modal" class="calm-modal-close w-7 h-7 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-700 flex items-center justify-center text-xs cursor-pointer">✕</button>
          </div>
          <div class="calm-modal-body p-4 space-y-2.5 overflow-y-auto flex-1">
            ${bodyHtml}
          </div>
          <div class="calm-modal-foot bg-slate-900/90 px-4 py-2.5 border-t border-slate-800 flex items-center ${unreadied.length > 0 ? 'justify-between' : 'justify-end'} gap-2">
            ${unreadied.length > 0 ? `<button type="button" data-action="spells:learn-maneuver-from-ready-modal" class="calm-modal-btn-secondary px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-950 text-rose-300 hover:text-white border border-rose-800/60 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"><span>📚</span><span>+ Learn New Maneuver to Pool (${known.length}/${initInfo.maxKnownManeuvers || 0})</span></button>` : ''}
            <button type="button" data-action="spells:close-ready-maneuver-modal" class="calm-modal-btn-secondary px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs font-bold transition cursor-pointer">Close</button>
          </div>
        </div>
      `;

      modal.classList.remove('hidden');
    }

    function closeReadyManeuverFromPoolModal() {
      const modal = document.getElementById('maneuver-ready-pool-modal');
      if (modal) modal.classList.add('hidden');
    }

    function readyKnownManeuverFromModal(escapedName) {
      toggleManeuverReadied(escapedName);
      closeReadyManeuverFromPoolModal();
    }

    function useOrRecoverManeuver(idx) {
      const m = character?.tomeOfBattle?.readiedManeuvers?.[idx];
      if (!m) return;
      const wasExpended = Boolean(m.expended);
      const mName = m.name;
      const mDiscipline = m.discipline;
      const dmgExpr = (() => {
        const blk = (m.effects || []).find(e => e && e.type === 'roll' && (!e.kind || e.kind === 'Damage'));
        return blk?.dice || (blk?.count && blk?.die ? `${blk.count}${blk.die}` : null) || m.damageDice || findDiceExpression(m.notes || m.benefit);
      })();
      const isCalmSpellsOwned = _isCalmSpellsOwned();

      // Strike maneuvers execute through the active weapon attack chain (rolling weapon attack + weapon damage + strike bonus & expending atomically).
      const hydratedManeuver = (typeof window !== 'undefined' && window.SrdCompendium && !m.subType)
        ? ((m.id && window.SrdCompendium.getById && window.SrdCompendium.getById(m.id))
          || (m.name && window.SrdCompendium.getByName && window.SrdCompendium.getByName(m.name)))
        : null;
      const typeBlob = `${m.subType || ''} ${m.type || ''} ${m.category || ''} ${hydratedManeuver?.subType || ''} ${hydratedManeuver?.spell?.subType || ''}`;
      const isStrike = !wasExpended && /strike/i.test(typeBlob);
      if (isStrike && typeof rollAttackChainItemByIndex === 'function' && typeof computeCombatAttackChain === 'function') {
        if (character.tactical?.totalDefense) {
          rollAttackChainItemByIndex(0);
          return;
        }
        const chain = computeCombatAttackChain(character);
        if (Array.isArray(chain) && chain.length > 0) {
          if (!Array.isArray(character.tacticalRiders)) character.tacticalRiders = [];
          const mLow = String(mName || '').toLowerCase();
          let rider = character.tacticalRiders.find(r => r && r.source === 'Maneuver' && String(r.name || '').toLowerCase() === mLow);
          let pushedTemp = false;
          if (!rider) {
            rider = {
              id: `maneuver-strike-${idx}`,
              name: mName,
              source: 'Maneuver',
              active: true,
              _tempStrike: true,
              dice: dmgExpr || '',
              dmgType: 'Strike',
              effects: dmgExpr ? [{ type: 'roll', kind: 'Damage', dice: dmgExpr }] : []
            };
            character.tacticalRiders.push(rider);
            pushedTemp = true;
          } else {
            rider.active = true;
          }
          try {
            rollAttackChainItemByIndex(0);
          } finally {
            if (pushedTemp) {
              character.tacticalRiders = character.tacticalRiders.filter(r => r && !r._tempStrike);
            }
          }
          return;
        }
      }

      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/expendOrRecoverManeuver',
          payload: { slotIdx: idx, index: idx, name: mName, mode: wasExpended ? 'recover' : 'expend' },
          meta: {
            label: wasExpended ? `Recover Maneuver (${mName})` : `Execute Maneuver (${mName})`,
            lightSpellRecompute: true,
            cloudSync: false
          }
        });
        const out = CharStore.getLastOutcome();
        if (!out || out.status === 'not_found') return;
      } else {
        m.expended = !wasExpended;
        saveStateToStorage(false);
      }
      if (wasExpended) {
        if (!isCalmSpellsOwned) renderManeuvers();
        showDiceTopToast({
          icon: '🔄',
          title: mName,
          breakdown: 'Maneuver recovered and ready for use',
          total: 'Ready'
        });
      } else {
        if (typeof consumeActionEconomy === 'function') consumeActionEconomy(m, mName);
        if (!isCalmSpellsOwned) renderManeuvers();
        if (dmgExpr) {
          rollSpellOrManeuverFormula(dmgExpr, `${mName} (Maneuver Executed)`, m);
        } else {
          showDiceTopToast({
            icon: '⚡',
            title: mName,
            breakdown: `${mDiscipline || 'Martial'} maneuver executed`,
            total: 'Expended',
          });
        }
      }
    }

    function toggleManeuverReadied(escapedName) {
      const name = unescape(escapedName);
      const cleanName = (name || '').toLowerCase().trim();
      const readied = character?.tomeOfBattle?.readiedManeuvers || [];
      const existingIdx = readied.findIndex(m => (m.name || '').toLowerCase().trim() === cleanName);
      const { maxReadied } = getInitiatorInfo();

      if (existingIdx >= 0) {
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/toggleManeuverReadied',
            payload: { name, maxReadied },
            meta: { label: `Unready Maneuver (${name})` }
          });
        } else {
          readied.splice(existingIdx, 1);
          saveStateToStorage(true);
        }
        showDiceTopToast({
          icon: '⚔️',
          title: 'Maneuver Unreadied',
          breakdown: `"${name}" unreadied from active deck (Slot left empty)`,
          total: '-1 Readied'
        });
      } else {
        if (readied.length >= maxReadied) {
          showToast(`Your maximum readied maneuver quota is full (${maxReadied}/${maxReadied}). Unready a maneuver first.`, 'error', { wrap: true });
          return;
        }
        const knownItem = (character?.tomeOfBattle?.maneuversKnown || []).find(m => (m.name || '').toLowerCase().trim() === cleanName);
        if (knownItem) {
          if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
            CharStore.dispatch({
              type: 'spells/toggleManeuverReadied',
              payload: { name, maxReadied },
              meta: { label: `Ready Maneuver (${name})` }
            });
          } else {
            readied.push({ ...knownItem, expended: false });
            saveStateToStorage(true);
          }
          showDiceTopToast({
            icon: '⚡',
            title: 'Maneuver Readied',
            breakdown: `"${name}" readied into your active combat deck`,
            total: '+1 Readied'
          });
        }
      }

      if (typeof syncAutomatedCombatPins === 'function') syncAutomatedCombatPins(character);
      renderManeuvers();
    }

    function recoverAllManeuvers() {
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/expendOrRecoverManeuver',
          payload: { recoverAll: true, mode: 'recoverAll' },
          meta: { label: 'Recover All Maneuvers', lightSpellRecompute: true, cloudSync: false }
        });
      } else {
        (character?.tomeOfBattle?.readiedManeuvers || []).forEach(m => m.expended = false);
        if (character) character.lastModified = new Date().toISOString();
        saveStateToStorage(false);
      }
      if (typeof consumeActionEconomy === 'function') consumeActionEconomy('swift', 'Recover Maneuvers');
      if (!_isCalmSpellsOwned()) {
        renderManeuvers();
      }
      showDiceTopToast({
        icon: '⚔️',
        title: 'Maneuvers Recovered',
        breakdown: 'All Tome of Battle maneuvers recovered (Swift Action Recover)',
        total: 'Recovered'
      });
    }

    function onStanceChange() {
      const selectEl = document.getElementById('active-stance-select');
      const nextStance = selectEl ? selectEl.value : (character?.activeStance || 'None');
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/selectStance',
          payload: { name: nextStance },
          meta: { label: `Change Stance (${nextStance})` }
        });
      } else {
        character.activeStance = nextStance;
        saveStateToStorage();
      }
      if (nextStance && nextStance !== 'None' && typeof consumeActionEconomy === 'function') {
        consumeActionEconomy('swift', `Stance: ${nextStance}`);
      }
      if (typeof syncAutomatedCombatPins === 'function') syncAutomatedCombatPins(character);
      recalculateOffense();
      renderSpellsCockpit();
      renderManeuvers();
    }

    function selectStanceDirectly(escapedName) {
      const name = unescape(escapedName);
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/selectStance',
          payload: { name },
          meta: { label: (!name || name === 'None') ? 'Exit Stance' : `Enter Stance (${name})` }
        });
      } else {
        character.activeStance = name;
        saveStateToStorage();
      }
      if (name && name !== 'None' && typeof consumeActionEconomy === 'function') {
        consumeActionEconomy('swift', `Stance: ${name}`);
      }
      if (!(typeof window !== 'undefined' && window.Sheet && window.Sheet.regions && window.Sheet.regions.owns('combat'))) {
        if (typeof syncAutomatedCombatPins === 'function') syncAutomatedCombatPins(character);
        recalculateOffense();
      }
      renderSpellsCockpit();
      renderManeuvers();
      showDiceTopToast({
        icon: '🥋',
        title: (!name || name === 'None') ? 'Stance Exited' : 'Stance Changed',
        breakdown: (!name || name === 'None') ? 'Exited active martial stance (No stance active)' : `"${name}" is now your active martial stance`,
        total: (!name || name === 'None') ? 'None' : 'Active'
      });
    }

    function deleteManeuverFromLibrary(escapedName, isStance) {
      const name = unescape(escapedName);
      const cleanName = (name || '').toLowerCase().trim();

      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/removeManeuverOrStance',
          payload: { name, isStance: Boolean(isStance) },
          meta: { label: `Remove ${isStance ? 'Stance' : 'Maneuver'} (${name})` }
        });
      } else {
        if (isStance) {
          const idx = (character.tomeOfBattle?.stancesKnown || []).findIndex(st => (st.name || '').toLowerCase().trim() === cleanName);
          if (idx >= 0) {
            character.tomeOfBattle.stancesKnown.splice(idx, 1);
            if (character.activeStance === name) character.activeStance = 'None';
          }
        } else {
          const idx = (character.tomeOfBattle?.maneuversKnown || []).findIndex(m => (m.name || '').toLowerCase().trim() === cleanName);
          if (idx >= 0) {
            character.tomeOfBattle.maneuversKnown.splice(idx, 1);
          }
          const rIdx = (character.tomeOfBattle?.readiedManeuvers || []).findIndex(m => (m.name || '').toLowerCase().trim() === cleanName);
          if (rIdx >= 0) {
            character.tomeOfBattle.readiedManeuvers.splice(rIdx, 1);
          }
        }
        saveStateToStorage(true);
      }

      if (typeof syncAutomatedCombatPins === 'function') syncAutomatedCombatPins(character);
      renderManeuvers();
      showDiceTopToast({
        icon: '🗑️',
        title: 'Ability Removed',
        breakdown: `"${name}" removed. Slot left empty.`,
        total: 'Slot Empty'
      });
    }

    function getSpellsKnownQuota(lvl) {
      const numLvl = Number(lvl) || 0;
      const knownCount = (character?.spellcasting?.knownSpells || []).filter(s => Number(s.level || 0) === numLvl).length;
      const { cl, hasClass, primaryClass } = getCasterInfo();
      const spellsView = getSpellsView();
      const slot = spellsView?.slotsByLevelView?.spontaneous?.[numLvl] || character?.spellcasting?.slots?.find(s => Number(s.level) === numLvl);

      if (!hasClass || Number(cl) <= 0) {
        if (slot && (Number(slot.dmBonus) || 0) > 0) {
          return Math.max(Number(slot.dmBonus) || 0, knownCount);
        }
        return Math.max(0, knownCount);
      }

      if (slot && typeof slot.known === 'number' && Number.isFinite(slot.known) && (slot.known > 0 || (slot.known === 0 && (Number(slot.daily) > 0 || Number(slot.knownBonus) !== 0 || Number(slot.dmBonus) > 0)))) {
        return slot.known;
      }
      if (slot && Number(slot.daily) > 0) {
        return Math.max(1, Number(slot.daily) || 1);
      }

      const casterLvl = Math.min(20, Math.max(1, Number(cl) || 1));

      const sorcKnownTable = [
        [],
        [4, 2],
        [5, 2],
        [5, 3],
        [6, 3, 1],
        [6, 4, 2],
        [7, 4, 2, 1],
        [7, 5, 3, 2],
        [8, 5, 3, 2, 1],
        [8, 5, 4, 3, 2],
        [9, 5, 4, 3, 2, 1],
        [9, 5, 5, 4, 3, 2],
        [9, 5, 5, 4, 3, 2, 1],
        [9, 5, 5, 4, 4, 3, 2],
        [9, 5, 5, 4, 4, 3, 2, 1],
        [9, 5, 5, 4, 4, 4, 3, 2],
        [9, 5, 5, 4, 4, 4, 3, 2, 1],
        [9, 5, 5, 4, 4, 4, 3, 3, 2],
        [9, 5, 5, 4, 4, 4, 3, 3, 2, 1],
        [9, 5, 5, 4, 4, 4, 3, 3, 3, 2],
        [9, 5, 5, 4, 4, 4, 3, 3, 3, 3]
      ];

      const bardKnownTable = [
        [],
        [4],
        [5, 2],
        [6, 3],
        [6, 3, 2],
        [6, 4, 3],
        [6, 4, 3],
        [6, 4, 4, 2],
        [6, 4, 4, 3],
        [6, 4, 4, 3],
        [6, 4, 4, 4, 2],
        [6, 4, 4, 4, 3],
        [6, 4, 4, 4, 3],
        [6, 4, 4, 4, 4, 2],
        [6, 4, 4, 4, 4, 3],
        [6, 4, 4, 4, 4, 3],
        [6, 4, 4, 4, 4, 4, 2],
        [6, 4, 4, 4, 4, 4, 3],
        [6, 4, 4, 4, 4, 4, 3],
        [6, 4, 4, 4, 4, 4, 4],
        [6, 4, 4, 4, 4, 4, 4]
      ];

      const cls = (primaryClass || '').toLowerCase();
      const table = cls.includes('bard') ? bardKnownTable : sorcKnownTable;
      const row = table[casterLvl];
      if (row && typeof row[numLvl] === 'number') {
        return row[numLvl];
      }

      return Math.max(0, knownCount);
    }

    // Spells granted at will by an entry's `grants` (grantType "spell_at_will", e.g. homebrew). They carry no
    // math, so they are listed as records with their description: a named spell (targetId) resolves to the DB /
    // SRD entry when one exists, else it keeps the granting entry's text; a filter grant ("a 1st-level Abjuration
    // spell you know") is listed as that choice with the granting entry's benefit line.
    function getGrantedAtWillSpellRecords(charObj) {
      const grants = (charObj && charObj.grantedCapabilities && Array.isArray(charObj.grantedCapabilities.spellsAtWill))
        ? charObj.grantedCapabilities.spellsAtWill : [];
      if (!grants.length) return [];
      // The granting entry may live only on the character (a boon in specialAbilities carries its full record),
      // so the character's own lists are searched as well as the DBs.
      const asList = (v) => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
      const pools = [
        asList(charObj.customDb),
        (typeof masterDb !== 'undefined') ? asList(masterDb) : [],
        asList(charObj.specialAbilities), asList(charObj.feats), asList(charObj.legoEntries), asList(charObj.classFeatures)
      ];
      const findById = (id) => {
        const full = String(id || '').toLowerCase();
        const short = full.split(':').pop();
        let first = null;
        for (const pool of pools) {
          const hit = pool.find(e => e && e.id && (String(e.id).toLowerCase() === full || String(e.id).toLowerCase().split(':').pop() === short));
          if (!hit) continue;
          // A bare reference ({ id, name }) only names the entry; keep looking for the full record.
          if (hit.description || hit.benefit || hit.summary) return hit;
          if (!first) first = hit;
        }
        return first;
      };
      const ordinal = (n) => (n === 0 ? '0-level' : n === 1 ? '1st-level' : n === 2 ? '2nd-level' : n === 3 ? '3rd-level' : `${n}th-level`);
      const benefitLine = (desc, label) => {
        const text = String(desc || '');
        if (!label) return text;
        const line = text.split(/\r?\n/).find(l => l.toLowerCase().includes(String(label).toLowerCase()));
        return line ? line.replace(/^[^A-Za-z]*/, '') : text;
      };
      const seen = new Set();
      const out = [];
      grants.forEach(g => {
        if (!g) return;
        const src = findById(g.source);
        const srcName = (src && src.name) || String(g.source || '').split(':').pop();
        const srcDesc = src ? (src.description || src.benefit || '') : '';
        let rec;
        if (g.targetId) {
          const humanName = String(g.targetId).split(':').pop().replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
          const spell = findById(g.targetId)
            || (typeof findMasterItem === 'function' ? findMasterItem(humanName) : null);
          rec = {
            key: `${g.source}|${g.targetId}`,
            name: (spell && spell.name) || humanName,
            school: (spell && spell.school) || '',
            level: spell && spell.level !== undefined && spell.level !== null && spell.level !== '' ? String(spell.level) : '',
            desc: (spell && (spell.description || spell.benefit || spell.summary)) || srcDesc,
            inDb: Boolean(spell)
          };
        } else if (g.filter && (g.filter.school || g.filter.level !== undefined)) {
          const lvl = Number(g.filter.level);
          const school = g.filter.school || '';
          rec = {
            key: `${g.source}|${school}|${g.filter.level}`,
            name: `${Number.isFinite(lvl) ? ordinal(lvl) + ' ' : ''}${school ? school + ' ' : ''}spell of your choice`.replace(/^./, c => c.toUpperCase()),
            school,
            level: Number.isFinite(lvl) ? String(lvl) : '',
            desc: benefitLine(srcDesc, g.sourceLabel),
            inDb: false,
            isChoice: true
          };
        } else {
          return;
        }
        if (seen.has(rec.key)) return;
        seen.add(rec.key);
        rec.source = srcName;
        out.push(rec);
      });
      return out;
    }


    // Known Spells
    function renderKnownSpells() {
      _notifyCalmPrepRender();
    }

    function setSpellFilterLevel(lvl) {
      window._spellCurrentFilterLevel = (lvl !== 'all' && String(window._spellCurrentFilterLevel) === String(lvl)) ? 'all' : lvl;
      renderKnownSpells();
    }

    function deleteKnownSpell(idx) {
      if (!character?.spellcasting?.knownSpells?.[idx]) return;
      const s = character.spellcasting.knownSpells[idx];
      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/removeSpell',
          payload: { discipline: 'spontaneous', index: idx },
          meta: { label: `Remove Known Spell (${s.name})` }
        });
        renderAll({ skipRecompute: true });
      } else {
        character.spellcasting.knownSpells.splice(idx, 1);
        saveStateToStorage(true);
        renderAll();
      }
      showDiceTopToast({
        icon: '🗑️',
        title: 'Spell Removed',
        breakdown: `"${s.name}" removed. Slot left empty.`,
        total: 'Slot Empty'
      });
    }

    function peekSpellCast(discipline, spellIdx) {
      const sc = character && character.spellcasting;
      if (!sc) return null;
      const disc = String(discipline || 'spontaneous').toLowerCase();
      const list = disc === 'prepared' ? sc.preparedSpells : (disc === 'divine' ? sc.divineSpells : sc.knownSpells);
      const s = Array.isArray(list) ? list[spellIdx] : null;
      if (!s) return null;
      const lvl = Number(s.level) || 0;
      const isDom = disc === 'divine' && Boolean(s.isDomainSpell);
      const info = disc === 'prepared' ? getPreparedCasterInfo() : (disc === 'divine' ? getDivineCasterInfo() : getCasterInfo());
      const cl = getSpellEffectiveCl(s, info && info.cl);
      const spellsView = getSpellsView();
      const slot = spellsView?.slotsByLevelView?.[disc]?.[lvl]
        || (disc === 'prepared' ? sc.preparedSlots : (disc === 'divine' ? sc.divineSlots : sc.slots))?.find(sl => Number(sl.level) === lvl);
      let slotsLeft = 0;
      let daily = 0;
      if (slot) {
        daily = Number(slot.daily) || 0;
        if (disc === 'divine') {
          const domDaily = Number(slot.domainDaily) || 0;
          const domUsed = Number(slot.domainUsed) || 0;
          const regDaily = slot.regularDaily !== undefined ? Number(slot.regularDaily) : Math.max(0, daily - domDaily);
          const regUsed = Math.max(0, (Number(slot.used) || 0) - domUsed);
          slotsLeft = isDom ? Math.max(0, domDaily - domUsed) : Math.max(0, regDaily - regUsed);
        } else {
          slotsLeft = Math.max(0, daily - (Number(slot.used) || 0));
        }
      }
      const dcRow = spellsView?.saveDcByDiscipline?.[disc]?.[lvl] ?? spellsView?.dcByLevel?.[lvl] ?? null;
      const dc = typeof dcRow === 'number' ? dcRow : (info && info.baseDc ? info.baseDc + lvl : null);
      const preCast = slot && slotsLeft > 0
        ? getSpellPreCastOptions(s, cl, slot, lvl, { discipline: disc, spellIdx, level: lvl, isDomain: isDom })
        : null;
      const options = preCast && Array.isArray(preCast.options) ? preCast.options : [];
      return {
        ok: true,
        discipline: disc,
        spellIdx,
        name: s.name,
        level: lvl,
        cl,
        dc,
        slotsLeft,
        daily,
        needsChoice: options.length > 0,
        options
      };
    }
    if (typeof CharStore !== 'undefined' && CharStore) {
      CharStore.peekSpellCast = peekSpellCast;
    }

    function castSpellDirectly(spellIdx, castOpts = {}) {
      const rawS = character?.spellcasting?.knownSpells?.[spellIdx];
      if (!rawS) return 'not_found';
      const s = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveEffectiveSpellRecord === 'function')
        ? RuleEngine.resolveEffectiveSpellRecord(rawS, character)
        : rawS;
      const name = s.name;
      const lvl = Number(s.level) || 0;
      const { cl: baseCl } = getCasterInfo();
      const cl = getSpellEffectiveCl(s, baseCl);
      const dmgExpr = resolveSpellEffectiveFormula(s, cl);

      const spellsView = getSpellsView();
      const slot = spellsView?.slotsByLevelView?.spontaneous?.[lvl] || character.spellcasting?.slots?.find(sl => Number(sl.level) === lvl);
      if (!slot || slot.used >= slot.daily) {
        showDiceTopToast({
          icon: '\u26A0\uFE0F',
          title: 'No Slots Remaining',
          breakdown: `No Level ${lvl} spell slots remaining!`,
          total: '0 Slots'
        });
        return 'no_slots';
      }

      const mutSlot = character.spellcasting?.slots?.find(sl => Number(sl.level) === lvl) || slot;
      const preCast = getSpellPreCastOptions(s, cl, mutSlot, lvl, {
        discipline: 'spontaneous',
        spellIdx,
        level: lvl,
        isDomain: false
      });
      if (preCast && Array.isArray(preCast.options) && preCast.options.length > 0) {
        showSpellPreCastChoiceToast(preCast);
        return 'precast_choice';
      }

      if (!castOpts.dialDecisionMade && openSpellSlotDialPrompt(s, {
        cl,
        primaryDiscipline: 'spontaneous',
        primaryLevel: lvl,
        primaryStoreIdx: spellIdx,
        onProceed: (res) => castSpellDirectly(spellIdx, { ...res, dialDecisionMade: true })
      })) {
        return 'dial_choice';
      }

      const _isPf1SpontCantrip = (lvl === 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function' && RuleEngine.getActiveRuleset(character, { allowNull: true })?.spellcastingRules?.unlimitedCantrips === true);
      if (_isPf1SpontCantrip || (slot && slot.used < slot.daily)) {
        const undoBase = (typeof CharStore !== 'undefined' && typeof CharStore.getHistoryCounts === 'function') ? CharStore.getHistoryCounts().undo : null;
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/castSpell',
            payload: {
              discipline: 'spontaneous',
              index: spellIdx,
              spellIndex: spellIdx,
              spellId: s.id,
              spellName: name,
              spellLevel: lvl,
              level: lvl,
              actionType: s,
              actionLabel: name,
              ...(castOpts.sacrificedSlot ? { sacrificedSlot: castOpts.sacrificedSlot } : {}),
              ...(castOpts.dialValues ? { dialValues: castOpts.dialValues } : {})
            },
            meta: { label: `Cast Spontaneous Spell (${name})` }
          });
          const out = CharStore.getLastOutcome();
          if (!out || (out.status !== 'spell_cast' && out.status !== 'cast_at_will')) return;
          if (typeof updateActionEconomyUI === 'function') updateActionEconomyUI();
          notifyIfActionOverused(out, name);
          if (handleBuffSpellCast(s, cl, out.status === 'cast_at_will' ? 'Level 0 Cantrip (At-Will)' : `Level ${lvl} Spontaneous Slot Expended`, '🔮', { undoToCount: undoBase, dialValues: castOpts.dialValues })) {
            requestAnimationFrame(() => renderAll({ skipRecompute: true }));
            return;
          }
          renderAll({ skipRecompute: true });
        } else {
          if (!_isPf1SpontCantrip && mutSlot) mutSlot.used++;
          saveStateToStorage(true);
          if (typeof consumeActionEconomy === 'function') consumeActionEconomy(s, name);
          if (handleBuffSpellCast(s, cl, _isPf1SpontCantrip ? 'Level 0 Cantrip (At-Will)' : `Level ${lvl} Spontaneous Slot Expended`, '🔮', { dialValues: castOpts.dialValues })) {
            requestAnimationFrame(() => renderAll());
            return;
          }
          renderAll();
        }

        const delivAtk = String(s.delivery?.attack || '').toLowerCase().trim();
        const attackType = delivAtk === 'none'
          ? ''
          : (delivAtk ? delivAtk.replace(/-/g, '_') : (s.attackType || ''));
        const isTouchAttack = (attackType === 'ranged_touch' || attackType === 'melee_touch');

        if (isTouchAttack) {
          rollSpellTouchAttack(s);
        } else if (dmgExpr) {
          rollSpellOrManeuverFormula(dmgExpr, `${name} (Level ${lvl} • -1 Slot)`, s);
        } else {
          showDiceTopToast({
            icon: '🔮',
            title: name,
            breakdown: _isPf1SpontCantrip ? 'Level 0 Cantrip (At-Will)' : `Level ${lvl} Spell Slot Expended`,
            total: _isPf1SpontCantrip ? 'At-Will' : '-1 Slot',
          });
        }
      } else {
        showDiceTopToast({
          icon: '⚠️',
          title: 'No Slots Remaining',
          breakdown: `No Level ${lvl} spell slots remaining!`,
          total: '0 Slots'
        });
      }
    }

    // ====================================================
    // MODAL: ADD SPELL / MANEUVER / STANCE PICKER LOGIC
    // ====================================================
    let _spellPickerMetamagic = [];

    let _spellChunksPrefetched = false;
    function prefetchSpellPickerChunks() {
      if (_spellChunksPrefetched) return;
      if (!window.SrdCompendium || typeof window.SrdCompendium.ensureTypesLoaded !== 'function') return;
      _spellChunksPrefetched = true;
      const run = () => {
        window.SrdCompendium.ensureTypesLoaded(['Spell']).then((arrived) => {
          if (arrived && arrived.length) _spellCatalogCacheKey = '';
        }).catch(() => {});
      };
      if (typeof requestIdleCallback === 'function') {
        requestIdleCallback(run, { timeout: 600 });
      } else {
        setTimeout(run, 120);
      }
    }

    function openSpellManeuverPickerModal(initialType = 'Spell', preselectLevel = null, poolOverride = null) {
      if (window.CalmModals && typeof window.CalmModals.openSpellManeuverPicker === 'function') {
        window.CalmModals.openSpellManeuverPicker(initialType, preselectLevel, poolOverride);
      }
    }

    function openSpellPickerForSpecificLevel(lvl) {
      window._spellPickerTargetPool = 'spontaneous';
      window._spellPickerIsDomainSlot = false;
      openSpellManeuverPickerModal('Spell', lvl);
    }

    function closeSpellManeuverPickerModal() {
      if (window.CalmModals && typeof window.CalmModals.close === 'function') {
        window.CalmModals.close('calm-modal-learn');
      }
      window._spellPickerIsDomainSlot = false;
      _spellPickerPoolOverride = null;
      _spellPickerMetamagic = [];
    }

    function renderSpellPickerResults() {
      if (window.CalmModals && typeof window.CalmModals.isOpen === 'function' && window.CalmModals.isOpen('calm-modal-learn') && typeof window.CalmModals.refreshLearnModal === 'function') {
        window.CalmModals.refreshLearnModal();
      }
      return [];
    }

    function stripSpellHtml(str) {
      if (!str) return '';
      return String(str)
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }

    function formatSrdSpellAction(item) {
      if (!item) return '1 Standard Action';
      const raw = String(item.action || item.castingTime || item.delivery?.castingTime || item.delivery?.action || '').trim();
      if (!raw) return '1 Standard Action';
      const ct = raw.toLowerCase().replace(/\s+/g, ' ').trim();
      if ((item.epic || item.isEpic) && ct === 'round' && item.delivery?.action) {
        const dAct = String(item.delivery.action).toLowerCase().trim();
        if (dAct === 'standard') return '1 Standard Action';
      }
      if (ct === 'standard' || ct === 'standard action' || ct === '1 standard action') return '1 Standard Action';
      if (ct === 'swift' || ct === 'swift action' || ct === '1 swift action') return '1 Swift Action';
      if (ct === 'immediate' || ct === 'immediate action' || ct === '1 immediate action') return '1 Immediate Action';
      if (ct === 'move' || ct === 'move action' || ct === '1 move action') return '1 Move Action';
      if (ct === 'free' || ct === 'free action' || ct === '1 free action') return 'Free Action';
      if (ct === 'round' || ct === '1 round') return '1 Round';
      if (ct === 'full round' || ct === '1 full round' || ct === 'full-round' || ct === '1 full-round action' || ct === 'full-round action') return '1 Full-Round Action';
      if (ct === 'minute' || ct === '1 minute') return '1 Minute';
      if (ct === 'hour' || ct === '1 hour') return '1 Hour';
      if (ct === 'day' || ct === '1 day') return '1 Day';
      return raw.replace(/(^|[\s\-])([a-z])/g, (_, pre, ch) => pre + ch.toUpperCase());
    }

    function formatSrdSpellRange(item) {
      if (!item) return 'Close';
      const r = String(item.range || item.delivery?.range || '').trim();
      if (!r) return 'Close';
      const low = r.toLowerCase();
      if (low === 'touch') return 'Touch';
      if (low === 'personal') return 'Personal';
      if (low === 'close') return 'Close';
      if (low === 'medium') return 'Medium';
      if (low === 'long') return 'Long';
      if (low === 'unlimited') return 'Unlimited';
      if (low === 'ft' && item.area) return String(item.area).trim();
      return r;
    }

    // Record types the spell / maneuver picker lists; the chunks holding them are found through the index.
    const SPELL_PICKER_TYPES = ['Spell', 'Maneuver', 'Stance'];

    let _spellCatalogCacheKey = '';
    let _spellCatalogCacheList = [];
    const _spellTraditionCache = new WeakMap();

    function getCombinedSpellManeuverCatalog() {
      const mLen = Array.isArray(masterDb) ? masterDb.length : 0;
      const srdLoaded = (window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function')
        ? window.SrdCompendium.getAllLoaded(['Spell', 'Maneuver', 'Stance'])
        : [];
      const ceObj = (typeof character !== 'undefined' && character && character.customEntries && typeof character.customEntries === 'object' && !Array.isArray(character.customEntries))
        ? character.customEntries
        : null;
      const ceList = [];
      let ceSig = '';
      if (ceObj) {
        Object.values(ceObj).forEach((ce) => {
          if (!ce || !ce.name) return;
          const ceType = String(ce.type || '').toLowerCase();
          const ceBp = String(ce.blueprint || '').toLowerCase();
          const spSys = String(ce.spell?.system || '').toLowerCase();
          if (ceBp === 'spell' || ceType === 'spell' || ceType === 'maneuver' || ceType === 'stance' || spSys === 'maneuver') {
            ceList.push(ce);
            const firstLv = Array.isArray(ce.spell?.classLevels) && ce.spell.classLevels[0] ? ce.spell.classLevels[0].level : (ce.level ?? '');
            ceSig += `${ce.id || ''}:${ce.name}:${firstLv};`;
          }
        });
      }
      const cacheKey = `${mLen}:${srdLoaded.length}:${window._customSpellCatalogVer || 0}:${ceList.length}:${ceSig}`;
      if (_spellCatalogCacheKey === cacheKey && _spellCatalogCacheList.length > 0) {
        return _spellCatalogCacheList;
      }
      const seen = new Set();
      const combined = [];
      const addList = (arr) => {
        if (!Array.isArray(arr)) return;
        for (let i = 0; i < arr.length; i++) {
          const item = arr[i];
          if (!item || !item.name) continue;
          const rawType = String(item.type || '').toLowerCase().trim();
          const normKind = (rawType === 'maneuver' || String(item.spell?.system || '').toLowerCase() === 'maneuver') ? 'maneuver'
            : (rawType === 'stance' ? 'stance'
            : ((rawType.includes('spell') || item.blueprint === 'spell') ? 'spell' : (String(item.category || 'spell').toLowerCase())));
          const key = `${normKind}:${String(item.name).toLowerCase().trim()}`;
          if (seen.has(key)) continue;
          seen.add(key);
          combined.push(item);
        }
      };
      addList(ceList);
      addList(Array.isArray(masterDb) ? masterDb : []);
      if (typeof RuleEngine !== 'undefined' && Array.isArray(RuleEngine.SPLATBOOK_BUFF_SPELLS)) {
        addList(RuleEngine.SPLATBOOK_BUFF_SPELLS);
      }
      addList(srdLoaded);
      _spellCatalogCacheKey = cacheKey;
      _spellCatalogCacheList = combined;
      return combined;
    }

    function getSpellTraditionAndLevels(item) {
      if (item && typeof item === 'object' && _spellTraditionCache.has(item)) {
        return _spellTraditionCache.get(item);
      }
      const divineLvls = [];
      const domainLvls = [];
      const arcanePrepLvls = [];
      const arcaneSpontLvls = [];
      const psionicLvls = [];

      const clsMap = {};
      const domMap = {};
      const addClassEntry = (rawCls, rawLv) => {
        if (rawLv === undefined || rawLv === null || rawLv === '') return;
        const lv = Number(rawLv);
        if (!Number.isFinite(lv)) return;
        const cName = String(rawCls || '').trim();
        if (!cName) return;
        const cLow = cName.toLowerCase().replace(/\s*\/\s*/g, '/');
        if (cLow === 'sor/wiz' || cLow === 'wiz/sor' || cLow === 'sorcerer/wizard' || cLow === 'wizard/sorcerer') {
          clsMap.Sorcerer = lv;
          clsMap.Wizard = lv;
        } else if (cLow === 'sor') {
          clsMap.Sorcerer = lv;
        } else if (cLow === 'wiz') {
          clsMap.Wizard = lv;
        } else if (cLow === 'clr') {
          clsMap.Cleric = lv;
        } else if (cLow === 'drd') {
          clsMap.Druid = lv;
        } else if (cLow === 'brd') {
          clsMap.Bard = lv;
        } else if (cLow === 'pal') {
          clsMap.Paladin = lv;
        } else if (cLow === 'rgr') {
          clsMap.Ranger = lv;
        } else if (cLow.includes('domain')) {
          domMap[cName.replace(/\s*domain$/i, '').trim()] = lv;
        } else {
          clsMap[cName] = lv;
        }
      };

      const v3ClsList = Array.isArray(item?.spell?.classLevels) && item.spell.classLevels.length > 0
        ? item.spell.classLevels
        : null;
      if (v3ClsList) {
        v3ClsList.forEach((row) => {
          if (!row) return;
          if (typeof row === 'string') {
            const m = row.trim().match(/^(.+?)\s+(\d+)$/);
            if (m) addClassEntry(m[1], m[2]);
            return;
          }
          if (row.level === undefined && row.lvl === undefined && typeof row.class === 'string') {
            const m = row.class.trim().match(/^(.+?)\s+(\d+)$/);
            if (m) {
              addClassEntry(m[1], m[2]);
              return;
            }
          }
          addClassEntry(row.class || row.cls, row.level !== undefined ? row.level : row.lvl);
        });
      } else {
        const rawClsMap = (item && item.learnedAt && item.learnedAt.class && typeof item.learnedAt.class === 'object')
          ? item.learnedAt.class
          : {};
        Object.keys(rawClsMap).forEach((k) => addClassEntry(k, rawClsMap[k]));
      }
      if (Object.keys(domMap).length === 0 && item && item.learnedAt && item.learnedAt.domain && typeof item.learnedAt.domain === 'object') {
        Object.keys(item.learnedAt.domain).forEach((dk) => {
          const lv = Number(item.learnedAt.domain[dk]);
          if (Number.isFinite(lv)) domMap[dk] = lv;
        });
      }

      let clericLvl = (clsMap.Cleric !== undefined && !isNaN(Number(clsMap.Cleric))) ? Number(clsMap.Cleric) : null;
      let druidLvl = (clsMap.Druid !== undefined && !isNaN(Number(clsMap.Druid))) ? Number(clsMap.Druid) : null;
      let paladinLvl = (clsMap.Paladin !== undefined && !isNaN(Number(clsMap.Paladin))) ? Number(clsMap.Paladin) : null;
      let rangerLvl = (clsMap.Ranger !== undefined && !isNaN(Number(clsMap.Ranger))) ? Number(clsMap.Ranger) : null;
      let wizardLvl = (clsMap.Wizard !== undefined && !isNaN(Number(clsMap.Wizard))) ? Number(clsMap.Wizard) : null;
      let sorcererLvl = (clsMap.Sorcerer !== undefined && !isNaN(Number(clsMap.Sorcerer))) ? Number(clsMap.Sorcerer) : null;
      let bardLvl = (clsMap.Bard !== undefined && !isNaN(Number(clsMap.Bard))) ? Number(clsMap.Bard) : null;

      const divinePriority = ['Cleric', 'Druid', 'Paladin', 'Ranger', 'Blackguard', 'Healer', 'Adept', 'Shugenja', 'Spirit Shaman', 'Favored Soul', 'Archivist'];
      divinePriority.forEach(k => {
        if (clsMap[k] !== undefined && clsMap[k] !== null && !isNaN(Number(clsMap[k]))) {
          divineLvls.push(Number(clsMap[k]));
        }
      });
      Object.keys(clsMap).forEach(k => {
        const low = k.toLowerCase().trim();
        const val = Number(clsMap[k]);
        if (isNaN(val)) return;
        if (['cleric', 'druid', 'paladin', 'ranger', 'blackguard', 'healer', 'adept', 'shugenja', 'spirit shaman', 'favored soul', 'archivist'].some(d => low.includes(d))) {
          if (!divineLvls.includes(val)) divineLvls.push(val);
          if (low.includes('cleric') && clericLvl === null) clericLvl = val;
          if (low.includes('druid') && druidLvl === null) druidLvl = val;
          if (low.includes('paladin') && paladinLvl === null) paladinLvl = val;
          if (low.includes('ranger') && rangerLvl === null) rangerLvl = val;
        } else if (['wizard', 'wu jen', 'wu-jen', 'artificer', 'assassin'].some(a => low.includes(a))) {
          arcanePrepLvls.push(val);
          if (low.includes('wizard') && wizardLvl === null) wizardLvl = val;
        } else if (['sorcerer', 'bard', 'warmage', 'beguiler', 'duskblade', 'dread necromancer', 'warlock', 'hexblade', 'spellthief'].some(a => low.includes(a))) {
          arcaneSpontLvls.push(val);
          if (low.includes('sorcerer') && sorcererLvl === null) sorcererLvl = val;
          if (low.includes('bard') && bardLvl === null) bardLvl = val;
        } else if (['psion', 'wilder', 'psychic warrior', 'nomad', 'shaper', 'seer', 'telepath', 'egoist', 'kineticist'].some(p => low.includes(p))) {
          psionicLvls.push(val);
        }
      });

      Object.values(domMap).forEach(v => {
        const num = Number(v);
        if (!isNaN(num)) domainLvls.push(num);
      });

      const tags = Array.isArray(item?.tags) ? item.tags.map(t => String(t).toLowerCase().trim()) : [];
      const extraClassText = `${item?.classes || ''} ${item?.class || ''} ${item?.sourceClass || ''} ${item?.spellClass || ''}`.toLowerCase();
      let epicLvl = (clsMap.Epic !== undefined && !isNaN(Number(clsMap.Epic)))
        ? Number(clsMap.Epic)
        : ((clsMap.epic !== undefined && !isNaN(Number(clsMap.epic))) ? Number(clsMap.epic) : null);
      const isEpic = Boolean(item?.epic || item?.isEpic || Number(item?.level) === 10 || epicLvl !== null || tags.includes('epic'));
      if (isEpic && epicLvl === null) epicLvl = 10;

      const hasExplicitLearnedAt = Object.keys(clsMap).length > 0 || Object.keys(domMap).length > 0;

      const hasArcaneTag = !hasExplicitLearnedAt && !isEpic && (
        tags.some(t => ['arcane', 'sorcerer', 'wizard', 'bard', 'wu-jen', 'beguiler', 'duskblade', 'warmage', 'warlock'].includes(t))
        || ['arcane', 'sorcerer', 'wizard', 'bard', 'warlock', 'warmage', 'beguiler', 'duskblade'].some(k => extraClassText.includes(k))
      );
      const hasDivineTag = !hasExplicitLearnedAt && !isEpic && (
        tags.some(t => ['divine', 'cleric', 'druid', 'paladin', 'ranger', 'healer', 'archivist', 'favored soul'].includes(t))
        || ['divine', 'cleric', 'druid', 'paladin', 'ranger', 'healer', 'archivist', 'favored soul'].some(k => extraClassText.includes(k))
      );

      if (!hasExplicitLearnedAt && !isEpic) {
        const rawFb = item?.spell?.level ?? item?.lifecycle?.usage?.slotLevel ?? item?.level;
        const fallbackLvl = (rawFb !== undefined && rawFb !== null && rawFb !== '' && Number.isFinite(Number(rawFb))) ? Number(rawFb) : 1;
        if (extraClassText.includes('cleric') || tags.includes('cleric')) clericLvl = fallbackLvl;
        if (extraClassText.includes('druid') || tags.includes('druid')) druidLvl = fallbackLvl;
        if (extraClassText.includes('paladin') || tags.includes('paladin')) paladinLvl = fallbackLvl;
        if (extraClassText.includes('ranger') || tags.includes('ranger')) rangerLvl = fallbackLvl;
        if (extraClassText.includes('wizard') || tags.includes('wizard')) wizardLvl = fallbackLvl;
        if (extraClassText.includes('sorcerer') || tags.includes('sorcerer')) sorcererLvl = fallbackLvl;
        if (extraClassText.includes('bard') || tags.includes('bard')) bardLvl = fallbackLvl;
      }

      const isArcane = arcanePrepLvls.length > 0 || arcaneSpontLvls.length > 0 || hasArcaneTag;
      const isDivine = divineLvls.length > 0 || hasDivineTag;
      const isDomain = domainLvls.length > 0;
      const isPsionicOnly = psionicLvls.length > 0 && !isArcane && !isDivine && !isDomain && !isEpic;
      const hasAnyTradition = isArcane || isDivine || isDomain || isPsionicOnly || isEpic;

      const result = {
        isArcane,
        isDivine,
        isDomain,
        isEpic,
        isPsionicOnly,
        hasAnyTradition,
        clericLvl,
        druidLvl,
        paladinLvl,
        rangerLvl,
        wizardLvl,
        sorcererLvl,
        bardLvl,
        epicLvl,
        divineLvls,
        domainLvls,
        arcanePrepLvls,
        arcaneSpontLvls,
        clsMap,
        domMap
      };
      if (item && typeof item === 'object') _spellTraditionCache.set(item, result);
      return result;
    }

    function resolveAutoSpellFilterSource(targetPool = 'spontaneous') {
      const rawNames = [];
      if (Array.isArray(character?.levelProgression)) {
        character.levelProgression.filter(p => p && p.active !== false).forEach(p => {
          if (p.className || p.class) rawNames.push(String(p.className || p.class).toLowerCase().trim());
        });
      }
      if (rawNames.length === 0 && Array.isArray(character?.classProgression)) {
        character.classProgression.forEach(cp => {
          if (cp?.className || cp?.name) rawNames.push(String(cp.className || cp.name).toLowerCase().trim());
        });
      }
      if (rawNames.length === 0 && typeof character?.classes === 'string' && character.classes) {
        character.classes.split(/[\/,]/).forEach(s => rawNames.push(s.toLowerCase().trim()));
      }
      if (rawNames.length === 0 && typeof character?.class === 'string' && character.class) {
        rawNames.push(character.class.toLowerCase().trim());
      }

      if (targetPool === 'divine') {
        const hasCleric = rawNames.some(c => ['cleric', 'creric', 'priest', 'favored soul', 'radiant servant', 'hierophant', 'contemplative', 'church inquisitor', 'warpriest', 'divine oracle'].some(k => c.includes(k)));
        const hasDruid = rawNames.some(c => ['druid', 'spirit shaman'].some(k => c.includes(k)));
        const hasPaladin = rawNames.some(c => ['paladin', 'hospitaler', 'blackguard'].some(k => c.includes(k)));
        const hasRanger = rawNames.some(c => ['ranger'].some(k => c.includes(k)));
        const matched = [
          hasCleric ? 'cleric' : null,
          hasDruid ? 'druid' : null,
          hasPaladin ? 'paladin' : null,
          hasRanger ? 'ranger' : null
        ].filter(Boolean);
        if (matched.length === 1) return matched[0];
        return 'divine';
      }

      if (targetPool === 'prepared') {
        return 'sor_wiz';
      }

      if (targetPool === 'spontaneous') {
        const hasBard = rawNames.some(c => ['bard'].some(k => c.includes(k)));
        const hasSorc = rawNames.some(c => ['sorcerer', 'warmage', 'duskblade', 'beguiler', 'dread necromancer', 'spellthief'].some(k => c.includes(k)));
        if (hasBard && !hasSorc) return 'bard';
        return 'sor_wiz';
      }

      return 'all';
    }

    function resolveSpellLevelForPool(item, targetPool = 'spontaneous', effectiveSource = 'auto') {
      if (!item) return null;
      const info = getSpellTraditionAndLevels(item);
      const src = effectiveSource === 'auto' ? resolveAutoSpellFilterSource(targetPool) : effectiveSource;

      if (src === 'cleric') {
        if (info.clericLvl !== null) return info.clericLvl;
      } else if (src === 'char_domains') {
        const chosen = typeof getCharacterClericDomains === 'function' ? getCharacterClericDomains(character) : [];
        for (const d of chosen) {
          if (info.domMap && info.domMap[d] !== undefined && !isNaN(Number(info.domMap[d]))) {
            return Number(info.domMap[d]);
          }
        }
        if (info.domainLvls.length > 0) return info.domainLvls[0];
      } else if (src === 'druid') {
        if (info.druidLvl !== null) return info.druidLvl;
      } else if (src === 'paladin') {
        if (info.paladinLvl !== null) return info.paladinLvl;
      } else if (src === 'ranger') {
        if (info.rangerLvl !== null) return info.rangerLvl;
      } else if (src === 'domain') {
        const chosen = typeof getCharacterClericDomains === 'function' ? getCharacterClericDomains(character) : [];
        for (const d of chosen) {
          if (info.domMap && info.domMap[d] !== undefined && !isNaN(Number(info.domMap[d]))) {
            return Number(info.domMap[d]);
          }
        }
        if (info.domainLvls.length > 0) return info.domainLvls[0];
      } else if (src === 'bard') {
        if (info.bardLvl !== null) return info.bardLvl;
      } else if (src === 'sor_wiz') {
        if (targetPool === 'prepared' && info.wizardLvl !== null) return info.wizardLvl;
        if (info.sorcererLvl !== null) return info.sorcererLvl;
        if (info.wizardLvl !== null) return info.wizardLvl;
      } else if (src === 'epic') {
        if (info.epicLvl !== null) return info.epicLvl;
      } else if (src === 'divine' || targetPool === 'divine') {
        if (info.clericLvl !== null) return info.clericLvl;
        if (info.druidLvl !== null) return info.druidLvl;
        if (info.paladinLvl !== null) return info.paladinLvl;
        if (info.rangerLvl !== null) return info.rangerLvl;
        if (info.divineLvls.length > 0) return info.divineLvls[0];
      } else if (src === 'arcane' || targetPool === 'prepared' || targetPool === 'spontaneous') {
        if (targetPool === 'prepared' && info.wizardLvl !== null) return info.wizardLvl;
        if (info.sorcererLvl !== null) return info.sorcererLvl;
        if (info.wizardLvl !== null) return info.wizardLvl;
        if (info.bardLvl !== null) return info.bardLvl;
        if (info.arcanePrepLvls.length > 0) return info.arcanePrepLvls[0];
        if (info.arcaneSpontLvls.length > 0) return info.arcaneSpontLvls[0];
      }

      if (info.isEpic) return info.epicLvl !== null ? info.epicLvl : 10;
      const explicitFallback = item?.spell?.classLevels?.[0]?.level ?? item?.spell?.level ?? item?.lifecycle?.usage?.slotLevel ?? item?.level;
      if (!info.hasAnyTradition && explicitFallback !== undefined && explicitFallback !== null && explicitFallback !== '' && Number.isFinite(Number(explicitFallback))) return Number(explicitFallback);
      if (src === 'all' && explicitFallback !== undefined && explicitFallback !== null && explicitFallback !== '' && Number.isFinite(Number(explicitFallback))) return Number(explicitFallback);
      if (Array.isArray(item.tags) && item.tags.some(t => String(t).toLowerCase() === 'cantrip' || String(t).toLowerCase() === 'orison')) return 0;
      return null;
    }

    function formatSpellClassLevelsSummary(item) {
      const info = getSpellTraditionAndLevels(item);
      const parts = [];
      if (info.isEpic) {
        parts.push(item?.isRitual ? 'Epic 10 (Ritual)' : 'Epic 10');
      }
      if (info.wizardLvl !== null && info.sorcererLvl !== null && info.wizardLvl === info.sorcererLvl) {
        parts.push(`Sor/Wiz ${info.wizardLvl}`);
      } else {
        if (info.wizardLvl !== null) parts.push(`Wiz ${info.wizardLvl}`);
        if (info.sorcererLvl !== null) parts.push(`Sor ${info.sorcererLvl}`);
      }
      if (info.clericLvl !== null) parts.push(`Clr ${info.clericLvl}`);
      if (info.druidLvl !== null) parts.push(`Drd ${info.druidLvl}`);
      if (info.bardLvl !== null) parts.push(`Brd ${info.bardLvl}`);
      if (info.paladinLvl !== null) parts.push(`Pal ${info.paladinLvl}`);
      if (info.rangerLvl !== null) parts.push(`Rgr ${info.rangerLvl}`);
      const domEntries = Object.entries(info.domMap || {});
      if (domEntries.length > 0) {
        const domStr = domEntries.slice(0, 2).map(([d, l]) => `${d} ${l}`).join(', ');
        parts.push(`Domain: ${domStr}${domEntries.length > 2 ? '…' : ''}`);
      }
      return parts.join(' • ');
    }

    // Helper: Determine if spell matches the target pool / class filter
    function isSpellMatchingTargetSource(item, effectiveSource) {
      if (!item) return false;
      const info = getSpellTraditionAndLevels(item);
      if (info.isPsionicOnly) return false;
      if (effectiveSource === 'all') return true;
      if (effectiveSource === 'epic') return Boolean(info.isEpic);

      // Custom spells in Master DB with no explicit class/tradition metadata match by default
      if (!info.hasAnyTradition) return true;
      if (info.isEpic) return false;

      switch (effectiveSource) {
        case 'cleric':
          return info.clericLvl !== null;
        case 'char_domains': {
          const chosen = typeof getCharacterClericDomains === 'function' ? getCharacterClericDomains(character) : [];
          if (chosen.length > 0) {
            return chosen.some(d => info.domMap && info.domMap[d] !== undefined);
          }
          return info.isDomain;
        }
        case 'druid':
          return info.druidLvl !== null;
        case 'paladin':
          return info.paladinLvl !== null;
        case 'ranger':
          return info.rangerLvl !== null;
        case 'domain':
          return info.isDomain;
        case 'divine':
          return info.isDivine;
        case 'sor_wiz':
          return info.wizardLvl !== null || info.sorcererLvl !== null || (!Object.keys(info.clsMap).length && info.isArcane);
        case 'bard':
          return info.bardLvl !== null;
        case 'arcane':
          return info.isArcane;
        default:
          return true;
      }
    }

    function addMasterDbItemToCharacter(escapedName, metamagicOverride = null) {
      const name = unescape(escapedName);
      const allDb = getCombinedSpellManeuverCatalog();
      const nameLow = name.toLowerCase().trim();
      const type = window._currentSpellPickerType || 'Spell';
      const isSpellRec = (m) => {
        if (!m) return false;
        const mSys = String(m.spell?.system || '').toLowerCase();
        if (mSys && mSys !== 'spell') return false;
        const mType = String(m.type || m.category || '').toLowerCase();
        return m.blueprint === 'spell' || mType.includes('spell');
      };
      let item = (type === 'Spell' ? allDb.find(m => m && (m.name || '').toLowerCase().trim() === nameLow && isSpellRec(m)) : null)
        || allDb.find(m => m && (m.name || '').toLowerCase().trim() === nameLow);
      if (!item && window.SrdCompendium && typeof window.SrdCompendium.getByName === 'function') {
        item = window.SrdCompendium.getByName(name);
      }
      if (!item) return;

      const targetPool = _spellPickerPoolOverride || window._spellPickerTargetPool || 'spontaneous';

      if (type === 'Spell') {
        if (item.epic || item.isEpic) {
          const escEpName = typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function' ? UI.escapeHtml(item.name || 'Epic Spell') : (item.name || 'Epic Spell');
          showDiceTopToast({
            icon: '🌟',
            title: 'Epic Spell (ELH)',
            breakdown: `${escEpName} uses the daily Epic Spell Slots resource (via Epic Spellcasting feat) rather than Lv 0-9 spell slots.`,
            total: 'ELH Slot'
          });
          return;
        }
        if (!character.spellcasting) character.spellcasting = {};
        if (targetPool === 'spellbook') {
          const activeFilterSource = document.getElementById('calm-learn-source-filter')?.value || document.getElementById('spell-picker-source-filter')?.value || 'auto';
          const resolvedLvlVal = resolveSpellLevelForPool(item, 'prepared', activeFilterSource);
          if (resolvedLvlVal === null || resolvedLvlVal === undefined || !Number.isFinite(Number(resolvedLvlVal))) {
            showDiceTopToast({ icon: '⚠️', title: 'Not on Spellbook Class List', breakdown: `${item.name} is not an eligible arcane spell for this spellbook.`, total: 'Blocked' });
            return;
          }
          const resolvedLvl = Math.max(0, Number(resolvedLvlVal));
          const cid = _spellbookTargetClassId || getActiveSpellbookClassId();
          if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
            CharStore.dispatch({
              type: 'spells/addToSpellbook',
              payload: {
                classId: cid,
                source: 'scribed',
                spellEntry: {
                  id: item.id,
                  name: item.name,
                  level: resolvedLvl,
                  school: item.school || 'Universal',
                  action: item.castingTime || item.action || 'Standard Action',
                  range: item.range || '',
                  duration: item.duration || '',
                  save: item.save || item.savingThrow || '',
                  sr: item.sr || item.spellResistance || '',
                  dice: item.dice || '',
                  benefit: item.shortDescription || item.desc || item.description || ''
                }
              },
              meta: { label: `Scribe ${item.name}` }
            });
            const out = CharStore.getLastOutcome();
            if (out?.status === 'prohibited_school') {
              showDiceTopToast({ icon: '🚫', title: 'Prohibited School', breakdown: `${item.name} (${item.school}) belongs to a prohibited school!`, total: 'Blocked' });
              return;
            }
            if (out?.status === 'already_exists') {
              showDiceTopToast({ icon: '📖', title: 'Already in Spellbook', breakdown: `${item.name} is already recorded in your Spellbook.`, total: 'Exists' });
              return;
            }
            if (out?.status === 'spellbook_added') {
              showDiceTopToast({ icon: '📖', title: `Scribed ${item.name}`, breakdown: `Added to Spellbook (Level ${resolvedLvl}).`, total: `L${resolvedLvl}` });
              renderAll({ skipRecompute: true });
            }
          }
          return;
        }
        const poolKey = targetPool === 'prepared' ? 'preparedSpells' : (targetPool === 'divine' ? 'divineSpells' : 'knownSpells');
        if (!Array.isArray(character.spellcasting[poolKey])) character.spellcasting[poolKey] = [];

        const activeFilterSource = document.getElementById('calm-learn-source-filter')?.value || document.getElementById('spell-picker-source-filter')?.value || 'auto';
        const resolvedLvlVal = resolveSpellLevelForPool(item, targetPool, activeFilterSource);
        const baseResolvedLvl = resolvedLvlVal !== null && resolvedLvlVal !== undefined ? Number(resolvedLvlVal) : 1;
        const srcMm = Array.isArray(metamagicOverride) ? metamagicOverride : _spellPickerMetamagic;
        const appliedMm = ((targetPool === 'prepared' || targetPool === 'divine') && Array.isArray(srcMm) && srcMm.length > 0)
          ? JSON.parse(JSON.stringify(srcMm))
          : [];
        let resolvedLvl = baseResolvedLvl;
        if (appliedMm.length > 0 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.resolveMetamagic === 'function') {
          const mmInfo = RuleEngine.resolveMetamagic({ level: baseResolvedLvl, baseLevel: baseResolvedLvl }, character, { metamagicOverride: appliedMm });
          resolvedLvl = Number(mmInfo.effectiveSlotLevel);
          const maxSpellLvl = Number(RuleEngine?.getActiveRuleset?.(character, { allowNull: true })?.metamagicRules?.maxSpellLevel) || 9;
          if (resolvedLvl > maxSpellLvl) {
            showDiceTopToast({
              icon: '⚠️',
              title: 'Metamagic Level Exceeded',
              breakdown: `${item.name} with selected metamagic requires a Level ${resolvedLvl} slot (max ${maxSpellLvl}).`,
              total: `L${resolvedLvl}`
            });
            return;
          }
        }

        // Strict: Check if effective level has reached maximum slot/known quota (Phase P1 canonical RuleEngine.getSlotCapacity)
        if (targetPool === 'spontaneous') {
          const quota = getSpellsKnownQuota(resolvedLvl);
          const currentSpells = character.spellcasting.knownSpells.filter(s => Number(s.level) === resolvedLvl);
          if (currentSpells.length >= quota) {
            showDiceTopToast({
              icon: '⚠️',
              title: 'Slot Full',
              breakdown: `Spells Known quota (${quota}) for Level ${resolvedLvl} is full! Cannot add more spells.`,
              total: `${currentSpells.length}/${quota}`
            });
            return;
          }
        } else if (targetPool === 'prepared') {
          const sv = typeof getSpellsView === 'function' ? getSpellsView() : null;
          const cap = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getSlotCapacity === 'function')
            ? RuleEngine.getSlotCapacity(sv, 'prepared', resolvedLvl, { character })
            : { daily: 0 };
          const maxPrep = cap.daily;
          const currentPrep = character.spellcasting.preparedSpells.filter(s => getPreparedSpellMetamagicInfo(s).effectiveSlotLevel === resolvedLvl);
          if (currentPrep.length >= maxPrep) {
            showDiceTopToast({
              icon: '⚠️',
              title: 'Slot Full',
              breakdown: `Prepared slot capacity (${maxPrep}) for Level ${resolvedLvl} is full!`,
              total: `${currentPrep.length}/${maxPrep}`
            });
            return;
          }
        } else if (targetPool === 'divine') {
          const sv = typeof getSpellsView === 'function' ? getSpellsView() : null;
          const cap = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getSlotCapacity === 'function')
            ? RuleEngine.getSlotCapacity(sv, 'divine', resolvedLvl, { character, hasDomainCap: hasClericDomainCapability(character) })
            : { regularDaily: 0, domainDaily: 0 };
          const isDomainTarget = Boolean(window._spellPickerIsDomainSlot || activeFilterSource === 'char_domains' || activeFilterSource === 'domain');
          if (isDomainTarget) {
            const maxDom = cap.domainDaily;
            const currentDom = character.spellcasting.divineSpells.filter(s => getPreparedSpellMetamagicInfo(s).effectiveSlotLevel === resolvedLvl && s.isDomainSpell);
            if (currentDom.length >= maxDom) {
              showDiceTopToast({
                icon: '⚜️',
                title: 'Domain Slot Full',
                breakdown: `Domain slot capacity (${maxDom}) for Level ${resolvedLvl} is already filled!`,
                total: `${currentDom.length}/${maxDom}`
              });
              return;
            }
          } else {
            const maxReg = cap.regularDaily;
            const currentReg = character.spellcasting.divineSpells.filter(s => getPreparedSpellMetamagicInfo(s).effectiveSlotLevel === resolvedLvl && !s.isDomainSpell);
            if (currentReg.length >= maxReg) {
              showDiceTopToast({
                icon: '⚠️',
                title: 'Slot Full',
                breakdown: `Regular Divine slot capacity (${maxReg}) for Level ${resolvedLvl} is full!`,
                total: `${currentReg.length}/${maxReg}`
              });
              return;
            }
          }
        }

        const v3SourceItem = (item.schemaVersion !== 3 && window.SchemaMigrator && typeof window.SchemaMigrator.migrateEntryToV3 === 'function')
          ? window.SchemaMigrator.migrateEntryToV3(item)
          : item;
        const spellEffects = Array.isArray(v3SourceItem.effects) ? JSON.parse(JSON.stringify(v3SourceItem.effects)) : [];
        const spellRollEf = spellEffects.find(e => e && e.type === 'roll' && (!e.kind || String(e.kind).toLowerCase() === 'damage'));
        const v3SpellDice = spellRollEf ? (spellRollEf.dice || ((spellRollEf.count || 1) + (spellRollEf.die || 'd6'))) : '';
        const cleanBenefit = item.benefit || item.shortDescription || stripSpellHtml(item.description || item.desc) || '';
        const schoolName = item.spell?.school || item.school || (item.category && item.category.toLowerCase() !== 'spell' ? item.category : 'Universal');
        const rangeText = formatSrdSpellRange(item);
        const actionText = formatSrdSpellAction(item);
        const autoDice = v3SpellDice || item.damageDice || item.dice || findDiceExpression(cleanBenefit) || '';

        const isDomainAdded = targetPool === 'divine' && Boolean(window._spellPickerIsDomainSlot || activeFilterSource === 'char_domains' || activeFilterSource === 'domain');
        let matchedDomainName = '';
        if (isDomainAdded) {
          const info = getSpellTraditionAndLevels(item);
          const chosenDoms = typeof getCharacterClericDomains === 'function' ? getCharacterClericDomains(character) : [];
          matchedDomainName = chosenDoms.find(d => info.domMap && info.domMap[d] !== undefined) || Object.keys(info.domMap || {})[0] || chosenDoms[0] || 'Domain';
        }

        const newSpellEntry = {
          id: item.id || ('spl_' + String(item.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '_')),
          schemaVersion: 3,
          blueprint: 'spell',
          name: item.name,
          level: resolvedLvl,
          baseLevel: baseResolvedLvl,
          metamagic: appliedMm,
          school: schoolName,
          subschool: item.spell?.subschool || item.subschool || '',
          descriptors: Array.isArray(item.spell?.descriptors) ? item.spell.descriptors.join(', ') : (item.descriptors || ''),
          tags: Array.isArray(item.tags) ? [...item.tags] : [],
          benefit: cleanBenefit,
          range: rangeText,
          target: item.target || item.area || item.delivery?.target || item.delivery?.area || '',
          duration: item.duration || item.lifecycle?.durationText || '',
          action: actionText,
          damageDice: autoDice,
          effects: spellEffects,
          ruleFlags: item.ruleFlags ? JSON.parse(JSON.stringify(item.ruleFlags)) : {}
        };
        if (item.sizeModifier) {
          newSpellEntry.sizeModifier = JSON.parse(JSON.stringify(item.sizeModifier));
        }
        if (item.tempHpFormula) {
          newSpellEntry.tempHpFormula = item.tempHpFormula;
        }
        if (item.buffTargetMode) {
          newSpellEntry.buffTargetMode = item.buffTargetMode;
        }
        if (isDomainAdded) {
          newSpellEntry.isDomainSpell = true;
          newSpellEntry.domainSource = matchedDomainName;
        }

        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/addSpell',
            payload: { pool: targetPool, spellEntry: newSpellEntry, isDomainSpell: isDomainAdded },
            meta: { label: isDomainAdded ? `Prepare Domain Spell: ${item.name}` : `Add Spell: ${item.name}`, lightSpellRecompute: true }
          });
          // Fast targeted refresh of only the active spell pool while picker modal is open (avoids 7-tab full DOM redraw lag)
          const clsStatus = typeof checkCharacterMagicClasses === 'function' ? checkCharacterMagicClasses() : {};
          if (targetPool === 'divine' && typeof renderDivineDisciplineView === 'function') {
            renderDivineDisciplineView(clsStatus.hasDivine);
          } else if (targetPool === 'prepared' && typeof renderPreparedDisciplineView === 'function') {
            renderPreparedDisciplineView(clsStatus.hasPrepared);
          } else if (typeof renderKnownSpells === 'function') {
            renderKnownSpells();
          }
          if (typeof renderCombatCategorySpells === 'function') {
            requestAnimationFrame(() => { try { renderCombatCategorySpells(); } catch (_) {} });
          }
        } else {
          character.spellcasting[poolKey].push(newSpellEntry);
          saveStateToStorage(true);
          renderAll();
        }
        renderSpellPickerResults();
        showDiceTopToast({
          icon: isDomainAdded ? '⚜️' : (targetPool === 'prepared' ? '📖' : (targetPool === 'divine' ? '✨' : '🔮')),
          title: isDomainAdded ? 'Domain Spell Prepared' : 'Spell Added',
          breakdown: isDomainAdded ? `"${item.name}" prepared in your Level ${resolvedLvl} ${matchedDomainName} Domain slot` : `"${item.name}" added to your spell pool`,
          total: isDomainAdded ? `${matchedDomainName} ${resolvedLvl}` : '+1 Spell'
        });
      } else if (type === 'Maneuver') {
        const initInfo = getInitiatorInfo();
        const mLvl = item.level !== undefined ? Number(item.level) : 1;
        if (!initInfo || !initInfo.hasClass || (initInfo.maxKnownManeuvers || 0) <= 0) {
          showDiceTopToast({
            icon: '🔒',
            title: 'Martial Adept Required',
            breakdown: 'D&D 3.5e RAW (ToB p. 29): Requires a Martial Adept class (Crusader, Swordsage, Warblade) or the Martial Study feat to learn maneuvers.',
            total: 'Locked'
          });
          return;
        }
        const itemDisc = String(item.discipline || item.school || 'Iron Heart').trim();
        const hasClassDisc = !initInfo.classDisciplines || initInfo.classDisciplines.length === 0 || initInfo.classDisciplines.some(d => d.toLowerCase() === itemDisc.toLowerCase());
        const canCrossDisc = (initInfo.martialStudyCount || 0) > 0 || Boolean(initInfo.isMartialBoon) || (initInfo.dmKnownBonus || 0) > 0;
        if (!hasClassDisc && !canCrossDisc) {
          showDiceTopToast({
            icon: '🔒',
            title: 'Prerequisites Not Met',
            breakdown: `D&D 3.5e RAW (ToB): ${itemDisc} is not a class discipline for ${initInfo.adeptClass} (${initInfo.classDisciplines.join(', ')}). Requires the Martial Study feat.`,
            total: 'Non-Class'
          });
          return;
        }
        if (mLvl > (initInfo.maxManeuverLvl || 0)) {
          showDiceTopToast({
            icon: '🔒',
            title: 'Initiator Level Too Low',
            breakdown: `Level ${mLvl} maneuvers require Initiator Level ${mLvl * 2 - 1}+ (current IL: ${initInfo.il}).`,
            total: `Max Lvl ${initInfo.maxManeuverLvl}`
          });
          return;
        }
        const prereqCheck = checkMartialDisciplinePrereq(item, character);
        if (!prereqCheck.met) {
          showDiceTopToast({
            icon: '🔒',
            title: 'Prerequisites Not Met',
            breakdown: `D&D 3.5e RAW (ToB p. 44): "${item.name}" requires ${prereqCheck.reqCount} ${prereqCheck.discipline} maneuver(s) or stance(s) known (currently ${prereqCheck.currentCount}/${prereqCheck.reqCount}).`,
            total: `${prereqCheck.currentCount}/${prereqCheck.reqCount} ${prereqCheck.discipline}`
          });
          return;
        }
        if (!character.tomeOfBattle) character.tomeOfBattle = {};
        if (!Array.isArray(character.tomeOfBattle.maneuversKnown)) character.tomeOfBattle.maneuversKnown = [];
        if (!Array.isArray(character.tomeOfBattle.readiedManeuvers)) character.tomeOfBattle.readiedManeuvers = [];

        if (character.tomeOfBattle.maneuversKnown.length >= initInfo.maxKnownManeuvers) {
          showDiceTopToast({
            icon: '⚠️',
            title: 'Maneuver Quota Full',
            breakdown: `Maneuvers Known quota (${initInfo.maxKnownManeuvers}) is full!`,
            total: `${character.tomeOfBattle.maneuversKnown.length}/${initInfo.maxKnownManeuvers}`
          });
          return;
        }
        const remMCeilings = computeRemainingMartialSlotCeilings(character.tomeOfBattle.maneuversKnown, initInfo.maneuverSlotCeilings);
        const maxOpenMCeiling = remMCeilings.length > 0 ? Math.max(...remMCeilings) : (initInfo.maxManeuverLvl || 0);
        if (mLvl > maxOpenMCeiling) {
          showDiceTopToast({
            icon: '🚫',
            title: `Level ${mLvl} Maneuver Slot Full`,
            breakdown: `D&D 3.5e RAW (ToB): Your higher-level maneuver progression slots are already filled. Remaining open slots only accept up to Level ${maxOpenMCeiling}.`,
            total: `Max Open ≤${maxOpenMCeiling}`
          });
          return;
        }

        const exists = character.tomeOfBattle.maneuversKnown.some(m => (m.name || '').toLowerCase().trim() === name.toLowerCase().trim());
        if (exists) {
          showToast('This maneuver is already in your known maneuvers pool.', 'error', { wrap: true });
          return;
        }

        const v3ManeuverSrc = (item.schemaVersion !== 3 && window.SchemaMigrator && typeof window.SchemaMigrator.migrateEntryToV3 === 'function')
          ? window.SchemaMigrator.migrateEntryToV3(item)
          : item;
        const maneuverEffects = Array.isArray(v3ManeuverSrc.effects) ? JSON.parse(JSON.stringify(v3ManeuverSrc.effects)) : [];
        const maneuverRollEf = maneuverEffects.find(e => e && e.type === 'roll' && (!e.kind || String(e.kind).toLowerCase() === 'damage'));
        const v3ManeuverDice = (maneuverRollEf && (maneuverRollEf.dice || ((maneuverRollEf.count || 1) + (maneuverRollEf.die || 'd6')))) || item.damageDice || undefined;
        const newManeuver = {
          id: item.id || ('tob_maneuver_' + String(item.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '_')),
          schemaVersion: 3,
          blueprint: 'spell',
          name: item.name,
          level: mLvl,
          discipline: item.discipline || item.school || 'Iron Heart',
          subType: item.subType || 'Strike',
          action: item.action || 'Standard',
          prereq: item.prereq || 'None',
          source: item.source || 'ToB',
          range: item.range || 'Melee Attack',
          save: item.save || 'None',
          damageDice: v3ManeuverDice,
          effects: maneuverEffects,
          ruleFlags: Array.isArray(item.ruleFlags) ? [...item.ruleFlags] : [],
          tacticalBadges: Array.isArray(item.tacticalBadges) ? [...item.tacticalBadges] : [],
          notes: item.benefit || item.shortDescription || stripSpellHtml(item.description || item.desc) || '',
          expended: false
        };

        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/addManeuverOrStance',
            payload: { itemType: 'Maneuver', entry: newManeuver },
            meta: { label: `Learn Maneuver: ${item.name}` }
          });
          renderAll({ skipRecompute: true });
        } else {
          character.tomeOfBattle.maneuversKnown.push(newManeuver);
          saveStateToStorage(true);
          renderAll();
        }
        renderSpellPickerResults();
        showDiceTopToast({
          icon: '⚔️',
          title: 'Maneuver Added to Known Pool',
          breakdown: `"${item.name}" (${newManeuver.discipline} ${newManeuver.level}) added to Pool: Maneuvers & Stances Known — click + Ready to add it to your combat deck`,
          total: '+1 Known'
        });
      } else if (type === 'Stance') {
        const initInfo = getInitiatorInfo();
        const sLvl = item.level !== undefined ? Number(item.level) : 1;
        if (!initInfo || !initInfo.hasClass || (initInfo.maxKnownStances || 0) <= 0) {
          showDiceTopToast({
            icon: '🔒',
            title: 'Martial Adept Required',
            breakdown: 'D&D 3.5e RAW (ToB p. 30): Requires a Martial Adept class (Crusader, Swordsage, Warblade) or the Martial Stance feat to learn stances.',
            total: 'Locked'
          });
          return;
        }
        const itemDisc = String(item.discipline || item.school || 'Iron Heart').trim();
        const hasClassDisc = !initInfo.classDisciplines || initInfo.classDisciplines.length === 0 || initInfo.classDisciplines.some(d => d.toLowerCase() === itemDisc.toLowerCase());
        const canCrossDisc = (initInfo.martialStanceCount || 0) > 0 || Boolean(initInfo.isMartialBoon) || (initInfo.dmStanceBonus || 0) > 0;
        if (!hasClassDisc && !canCrossDisc) {
          showDiceTopToast({
            icon: '🔒',
            title: 'Prerequisites Not Met',
            breakdown: `D&D 3.5e RAW (ToB): ${itemDisc} is not a class discipline for ${initInfo.adeptClass} (${initInfo.classDisciplines.join(', ')}). Requires the Martial Stance feat.`,
            total: 'Non-Class'
          });
          return;
        }
        if (sLvl > (initInfo.maxManeuverLvl || 0)) {
          showDiceTopToast({
            icon: '🔒',
            title: 'Initiator Level Too Low',
            breakdown: `Level ${sLvl} stances require Initiator Level ${sLvl * 2 - 1}+ (current IL: ${initInfo.il}).`,
            total: `Max Lvl ${initInfo.maxManeuverLvl}`
          });
          return;
        }
        const prereqCheck = checkMartialDisciplinePrereq(item, character);
        if (!prereqCheck.met) {
          showDiceTopToast({
            icon: '🔒',
            title: 'Prerequisites Not Met',
            breakdown: `D&D 3.5e RAW (ToB p. 44): "${item.name}" requires ${prereqCheck.reqCount} ${prereqCheck.discipline} maneuver(s) or stance(s) known (currently ${prereqCheck.currentCount}/${prereqCheck.reqCount}).`,
            total: `${prereqCheck.currentCount}/${prereqCheck.reqCount} ${prereqCheck.discipline}`
          });
          return;
        }
        if (!character.tomeOfBattle) character.tomeOfBattle = {};
        if (!Array.isArray(character.tomeOfBattle.stancesKnown)) character.tomeOfBattle.stancesKnown = [];

        if (character.tomeOfBattle.stancesKnown.length >= initInfo.maxKnownStances) {
          showDiceTopToast({
            icon: '⚠️',
            title: 'Stance Quota Full',
            breakdown: `Stances Known quota (${initInfo.maxKnownStances}) is full!`,
            total: `${character.tomeOfBattle.stancesKnown.length}/${initInfo.maxKnownStances}`
          });
          return;
        }
        const remSCeilings = computeRemainingMartialSlotCeilings(character.tomeOfBattle.stancesKnown, initInfo.stanceSlotCeilings);
        const maxOpenSCeiling = remSCeilings.length > 0 ? Math.max(...remSCeilings) : (initInfo.maxManeuverLvl || 0);
        if (sLvl > maxOpenSCeiling) {
          showDiceTopToast({
            icon: '🚫',
            title: `Stance Slot Capped at Level ${maxOpenSCeiling}`,
            breakdown: `D&D 3.5e RAW (ToB): Stances are learned only at specific class levels and cannot be swapped at even levels. Your open stance slot accepts up to Level ${maxOpenSCeiling}.`,
            total: `Max Open ≤${maxOpenSCeiling}`
          });
          return;
        }

        const exists = character.tomeOfBattle.stancesKnown.some(st => (st.name || '').toLowerCase().trim() === name.toLowerCase().trim());
        if (exists) {
          showToast('This stance is already in your known stances list.', 'error', { wrap: true });
          return;
        }

        const v3StanceSrc = (item.schemaVersion !== 3 && window.SchemaMigrator && typeof window.SchemaMigrator.migrateEntryToV3 === 'function')
          ? window.SchemaMigrator.migrateEntryToV3(item)
          : item;
        const stanceEffects = Array.isArray(v3StanceSrc.effects) ? JSON.parse(JSON.stringify(v3StanceSrc.effects)) : [];
        const stanceRollEf = stanceEffects.find(e => e && e.type === 'roll' && (!e.kind || String(e.kind).toLowerCase() === 'damage'));
        const v3StanceDice = (stanceRollEf && (stanceRollEf.dice || ((stanceRollEf.count || 1) + (stanceRollEf.die || 'd6')))) || item.damageDice || undefined;
        const newStance = {
          id: item.id || ('tob_stance_' + String(item.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '_')),
          schemaVersion: 3,
          blueprint: 'spell',
          name: item.name,
          level: item.level !== undefined ? Number(item.level) : 1,
          discipline: item.discipline || item.school || 'Iron Heart',
          prereq: item.prereq || 'None',
          source: item.source || 'ToB',
          damageDice: v3StanceDice,
          effects: stanceEffects,
          ruleFlags: Array.isArray(item.ruleFlags) ? [...item.ruleFlags] : [],
          tacticalBadges: Array.isArray(item.tacticalBadges) ? [...item.tacticalBadges] : [],
          benefit: item.benefit || item.shortDescription || stripSpellHtml(item.description || item.desc) || ''
        };
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/addManeuverOrStance',
            payload: { itemType: 'Stance', entry: newStance },
            meta: { label: `Learn Stance: ${item.name}` }
          });
          renderAll({ skipRecompute: true });
        } else {
          character.tomeOfBattle.stancesKnown.push(newStance);
          saveStateToStorage(true);
          renderAll();
        }
        renderSpellPickerResults();
        showDiceTopToast({
          icon: '🥋',
          title: 'Stance Learned',
          breakdown: `"${item.name}" (${item.discipline || 'Iron Heart'} ${item.level || 1}) added to your known stances`,
          total: '+1 Stance'
        });
      }
    }

    // A record just fetched by Rule Master must be visible. The picker is often filtered (the slot's level when
    // opened from an empty slot, the class source, the record type), and the fetched record can fall outside it,
    // e.g. a 3rd-level spell fetched from a level 0 slot. Widen only the filters that hide it, redraw, and return a
    // note saying what changed ('' when it was visible).
    function revealFetchedPickerEntries(entries, pickerType) {
      if (window.CalmModals && typeof window.CalmModals.refreshLearnModal === 'function') {
        window.CalmModals.refreshLearnModal(entries);
      }
      return '';
    }

    function _resolveActiveSpellFallbackClass(sourceFilter = '') {
      const srcRaw = String(sourceFilter || '').trim();
      const srcLow = srcRaw.toLowerCase();
      if (srcLow && !['auto', 'all', 'class', 'domain'].includes(srcLow)) {
        if (srcLow === 'arcane') return 'Sor/Wiz';
        if (srcLow === 'divine') return 'Cleric';
        if (srcLow === 'sor/wiz' || srcLow === 'wiz/sor') return 'Sor/Wiz';
        return srcRaw.charAt(0).toUpperCase() + srcRaw.slice(1);
      }
      const cleanCls = (val) => String(val || '').replace(/\s*\(Homebrew\)\s*/gi, '').trim();
      const spontInfo = typeof getCasterInfo === 'function' ? getCasterInfo() : null;
      if (spontInfo && spontInfo.hasClass && spontInfo.primaryClass) {
        return cleanCls(spontInfo.primaryClass) || 'Sorcerer';
      }
      const prepInfo = typeof getPreparedCasterInfo === 'function' ? getPreparedCasterInfo() : null;
      if (prepInfo && prepInfo.hasClass) {
        const sbCls = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getPreparedCasterClasses === 'function')
          ? RuleEngine.getPreparedCasterClasses(character).find(c => c && c.knownSource === 'spellbook')
          : null;
        return cleanCls(sbCls?.name || 'Wizard') || 'Wizard';
      }
      const divInfo = typeof getDivineCasterInfo === 'function' ? getDivineCasterInfo() : null;
      if (divInfo && divInfo.hasClass) {
        const divCls = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getPreparedCasterClasses === 'function')
          ? RuleEngine.getPreparedCasterClasses(character).find(c => c && c.knownSource === 'fullList')
          : null;
        return cleanCls(divCls?.name || 'Cleric') || 'Cleric';
      }
      return 'Sor/Wiz';
    }

    function applyLastResortSpellFilterFallback(entries, pickerType = 'Spell', filterState = null) {
      if (String(pickerType || 'Spell') !== 'Spell' || !Array.isArray(entries) || entries.length === 0) return null;
      const lf = filterState || ((window.CalmModals && typeof window.CalmModals.getLearnFilterState === 'function') ? window.CalmModals.getLearnFilterState() : {});
      const lvlSel = String(lf?.levelFilter ?? 'all').trim();
      if (!/^\d+$/.test(lvlSel)) return null;
      const fallbackLvl = Math.max(0, Math.min(9, Number(lvlSel)));
      const fallbackCls = _resolveActiveSpellFallbackClass(lf?.sourceFilter || '');
      let applied = false;
      entries.forEach((entry) => {
        if (!entry || typeof entry !== 'object') return;
        const eType = String(entry.type || entry.category || '').toLowerCase();
        if (entry.spell?.system === 'maneuver' || eType.includes('maneuver') || eType.includes('stance')) return;
        const hasV3ClassLevels = Array.isArray(entry.spell?.classLevels) && entry.spell.classLevels.length > 0;
        const hasLearnedCls = entry.learnedAt?.class && Object.keys(entry.learnedAt.class).length > 0;
        const hasLearnedDom = entry.learnedAt?.domain && Object.keys(entry.learnedAt.domain).length > 0;
        const hasScalarLevel = entry.level !== undefined && entry.level !== null && entry.level !== '';
        if (hasV3ClassLevels || hasLearnedCls || hasLearnedDom || hasScalarLevel) return;
        entry.spell = Object.assign(
          { system: 'spell', school: 'Universal', descriptors: [], components: ['V', 'S'] },
          entry.spell || {},
          { classLevels: [{ class: fallbackCls, level: fallbackLvl }] }
        );
        entry._levelFromFilterFallback = true;
        applied = true;
      });
      return applied ? { level: fallbackLvl, cls: fallbackCls } : null;
    }

    async function triggerSpellPickerAiSearch(overrideQuery = null) {
      const q = String((overrideQuery !== null && overrideQuery !== undefined ? overrideQuery : document.getElementById('calm-learn-search')?.value) || '').trim();
      const type = window._currentSpellPickerType || 'Spell';
      if (!q) {
        showToast('Please enter a spell or maneuver name to search.', 'error', { wrap: true });
        return;
      }

      const resultsBox = document.querySelector('#calm-modal-learn [data-calm-modal-slot="body"]');
      if (!resultsBox) return;

      // Layer 1 Deterministic Fast-Path (0 Tokens, <0.3 ms) before requiring Gemini API Key
      if (q.length >= 8 && typeof RuleEngine !== 'undefined' && typeof RuleEngine.scribeRuleText === 'function') {
        const bpHint = type === 'Spell' ? 'spell' : 'feat';
        const customPrefix = type === 'Spell' ? 'spl-custom' : (type === 'Stance' ? 'stnc-custom' : 'mnv-custom');
        const tempSlug = q.split(/[,:]/)[0].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'scribed';
        const sRes = RuleEngine.scribeRuleText(q, {
          blueprint: bpHint,
          type,
          id: `${customPrefix}-${tempSlug}-${Date.now().toString(36)}`
        });
        if (sRes && sRes.hasRealMech && sRes.coverage === 'full' && sRes.entry) {
          const entry = sRes.entry;
          entry.type = type;
          entry.category = type;
          const catalog = getCombinedSpellManeuverCatalog();
          const existingMatch = catalog.find(m =>
            (m.name || '').toLowerCase().trim() === (entry.name || '').toLowerCase().trim()
            && String(m.type || '').toLowerCase().includes(type.toLowerCase())
          );
          if (existingMatch) {
            const relaxNote = revealFetchedPickerEntries([existingMatch], type);
            const escName = typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function' ? UI.escapeHtml(existingMatch.name) : existingMatch.name;
            const escNote = relaxNote ? ' ' + (typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function' ? UI.escapeHtml(relaxNote) : relaxNote) : '';
            showDiceTopToast({
              icon: '📖',
              title: 'Found in Catalog',
              breakdown: `"${escName}" already exists in the catalog!${escNote}`,
              total: 'Revealed'
            });
            return;
          }
          const lf = (window.CalmModals && typeof window.CalmModals.getLearnFilterState === 'function') ? window.CalmModals.getLearnFilterState() : {};
          const lvlSel = String(lf.levelFilter ?? 'all');
          if (type === 'Spell') {
            const pickedLvl = /^\d+$/.test(lvlSel) ? Math.max(0, Math.min(9, Number(lvlSel))) : 1;
            entry.level = pickedLvl;
            if (!entry.learnedAt || typeof entry.learnedAt !== 'object') entry.learnedAt = { class: {}, domain: {} };
            else {
              entry.learnedAt.class = entry.learnedAt.class || {};
              entry.learnedAt.domain = entry.learnedAt.domain || {};
            }
          } else {
            entry.level = /^\d+$/.test(lvlSel) ? Math.max(1, Math.min(9, Number(lvlSel))) : 1;
            const srcSel = String(lf.sourceFilter ?? (document.getElementById('calm-learn-source-filter')?.value || ''));
            if (srcSel && !['all', 'auto', 'class'].includes(srcSel)) entry.discipline = srcSel;
          }
          masterDb.push(entry);
          _spellCatalogCacheKey = '';
          saveStateToStorage();
          const relaxNote = revealFetchedPickerEntries([entry], type);
          const escName = typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function' ? UI.escapeHtml(entry.name) : entry.name;
          const escNote = relaxNote ? ' ' + (typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function' ? UI.escapeHtml(relaxNote) : relaxNote) : '';
          showDiceTopToast({
            icon: '⚡',
            title: 'Scribed (0 Tokens)',
            breakdown: `"${escName}" parsed deterministically into V3 blocks!${escNote}`,
            total: 'V3 Scribed'
          });
          return;
        }
      }

      const apiKey = typeof RuleMaster !== 'undefined'
        ? (typeof RuleMaster.getProviderApiKey === 'function' ? RuleMaster.getProviderApiKey() : RuleMaster.getApiKey())
        : (localStorage.getItem('gemini_api_key') || '');
      const tavilyKey = typeof RuleMaster !== 'undefined' && typeof RuleMaster.getTavilyApiKey === 'function' ? RuleMaster.getTavilyApiKey() : '';
      const isUnmodifiedLocalSrd = (entry) => Boolean(
        entry && entry._fromLocalSiteDb && !entry._crafterOverride && !entry._levelFromFilterFallback
        && typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getById === 'function'
        && entry.id && window.SrdCompendium.getById(entry.id)
      );

      if (!apiKey && !tavilyKey) {
        if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.resolveLocalZeroTokenQueryAsync === 'function') {
          const lazyHits = await RuleMaster.resolveLocalZeroTokenQueryAsync(q, type);
          if (Array.isArray(lazyHits) && lazyHits.length > 0) {
            const entries = RuleMaster.convertRowsToEntries(lazyHits);
            let addedOrUpdated = false;
            entries.forEach(entry => {
              if (isUnmodifiedLocalSrd(entry)) return;
              const eNameLow = (entry.name || '').toLowerCase().trim();
              const existIdx = masterDb.findIndex(m => m && (m.name || '').toLowerCase().trim() === eNameLow);
              if (existIdx >= 0) masterDb[existIdx] = entry;
              else masterDb.push(entry);
              addedOrUpdated = true;
            });
            if (addedOrUpdated) {
              _spellCatalogCacheKey = '';
              saveStateToStorage();
            }
            revealFetchedPickerEntries(entries, type);
            showDiceTopToast({ icon: '⚡', title: 'Compendium Lookup', breakdown: `Loaded "${typeof UI !== 'undefined' && UI.escapeHtml ? UI.escapeHtml(entries[0].name || q) : (entries[0].name || q)}" from local 3.5e pack (0 Tokens).`, total: 'Local DB' });
            return;
          }
        }
        showToast('Please configure a Google Gemini or Tavily API key in Settings ⚙️ (top right) to search with Rule Master.', 'error', { wrap: true });
        if (typeof openSettingsModal === 'function') openSettingsModal();
        return;
      }

      const safeQ = (typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function') ? UI.escapeHtml(q) : q;
      const safeType = (typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function') ? UI.escapeHtml(type) : type;
      resultsBox.innerHTML = `
        <div class="calm-modal-scroll">
          <div class="calm-m-empty">
            <div class="calm-m-empty-ico">✨</div>
            <p class="calm-m-empty-title">Rule Master crafting D&amp;D 3.5e RAW data…</p>
            <p id="spell-picker-ai-status" class="calm-m-empty-sub">"${safeQ}" (${safeType}) — scanning official sourcebooks…</p>
          </div>
        </div>
      `;

      const statusEl = document.getElementById('spell-picker-ai-status');

      try {
        let rows = null;
        if (typeof RuleMaster !== 'undefined' && typeof RuleMaster.fetchSingleAiRuleRows === 'function') {
          rows = await RuleMaster.fetchSingleAiRuleRows(q, type, apiKey, statusEl);
        } else {
          throw new Error('RuleMaster engine is not ready.');
        }

        if (!rows || !rows.length) {
          throw new Error(`No official rule entry found for "${q}".`);
        }

        const entries = RuleMaster.convertRowsToEntries(rows);
        const fallbackUsed = applyLastResortSpellFilterFallback(entries, type);
        const allLocalSrd = entries.length > 0 && entries.every(isUnmodifiedLocalSrd);
        let addedOrUpdated = false;
        entries.forEach(entry => {
          if (isUnmodifiedLocalSrd(entry)) return;
          const eNameLow = (entry.name || '').toLowerCase().trim();
          const existIdx = masterDb.findIndex(m => m && (m.name || '').toLowerCase().trim() === eNameLow);
          if (existIdx >= 0) {
            masterDb[existIdx] = entry;
          } else {
            masterDb.push(entry);
          }
          addedOrUpdated = true;
        });

        if (addedOrUpdated) {
          _spellCatalogCacheKey = '';
          saveStateToStorage();
        }
        const relaxNote = revealFetchedPickerEntries(entries, type);
        const escQ = (typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function') ? UI.escapeHtml(q) : q;
        const escRelax = relaxNote ? ' ' + ((typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function') ? UI.escapeHtml(relaxNote) : relaxNote) : '';
        if (fallbackUsed) {
          const escCls = (typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function') ? UI.escapeHtml(fallbackUsed.cls) : fallbackUsed.cls;
          showDiceTopToast({
            icon: '⚠️',
            title: 'Rule Master (Level Fallback)',
            breakdown: `"${escQ}" level could not be verified — defaulted to Lv ${fallbackUsed.level} (${escCls}) from your current filter. Click ⚒️ to adjust.${escRelax}`,
            total: `Lv ${fallbackUsed.level} (?)`
          });
        } else if (allLocalSrd) {
          showDiceTopToast({
            icon: '📖',
            title: 'Official SRD Compendium',
            breakdown: `"${escQ}" is already in the Official SRD Compendium!${escRelax}`,
            total: 'SRD 3.5e'
          });
        } else {
          showDiceTopToast({
            icon: '✨',
            title: 'Rule Master',
            breakdown: `"${escQ}" found and saved to Master DB!${escRelax}`,
            total: '+1 Entry'
          });
        }
      } catch (err) {
        const safeErrMsg = (typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function')
          ? UI.escapeHtml(err.message || 'Could not fetch entry.')
          : String(err.message || 'Could not fetch entry.');
        resultsBox.innerHTML = `
          <div class="calm-modal-scroll">
            <div class="calm-m-empty">
              <div class="calm-m-empty-ico">⚠️</div>
              <p class="calm-m-empty-title">Rule Master Lookup Error</p>
              <p class="calm-m-empty-sub">${safeErrMsg}</p>
              <button type="button" data-action="spells:picker-results-refresh" class="calm-m-btn">← Back to List</button>
            </div>
          </div>
        `;
      }
    }

    // 14 Official Body Slot Definitions matching GSheet (Madde 6 & 8)
    const BODY_SLOT_DEFS = [
      { key: 'head', name: 'Head', trName: 'Head / Headband / Helm', icon: '👑', allowed: ['Head', 'Wondrous Item'] },
      { key: 'eyes', name: 'Eyes', trName: 'Eyes / Goggles / Lenses', icon: '👁️', allowed: ['Eyes', 'Wondrous Item'] },
      { key: 'neck', name: 'Neck', trName: 'Neck / Amulet / Periapt', icon: '📿', allowed: ['Neck', 'Wondrous Item'] },
      { key: 'shoulders', name: 'Shoulders', trName: 'Shoulders / Cloak / Cape', icon: '🧥', allowed: ['Shoulders', 'Wondrous Item'] },
      { key: 'armor', name: 'Armor', trName: 'Body Armor / Robe', icon: '🛡️', allowed: ['Armor'] },
      { key: 'torso', name: 'Torso', trName: 'Torso / Shirt / Vest', icon: '🦺', allowed: ['Torso'] },
      { key: 'belt', name: 'Belt', trName: 'Belt / Girdle / Waist', icon: '🪢', allowed: ['Belt', 'Wondrous Item'] },
      { key: 'bracers', name: 'Bracers', trName: 'Arms / Bracers / Wrists', icon: '🦾', allowed: ['Bracers', 'Wondrous Item'] },
      { key: 'gloves', name: 'Gloves', trName: 'Hands / Gloves / Gauntlets', icon: '🧤', allowed: ['Gloves', 'Wondrous Item'] },
      { key: 'ring1', name: 'Ring 1', trName: 'Left Ring', icon: '💍', allowed: ['Ring'] },
      { key: 'ring2', name: 'Ring 2', trName: 'Right Ring', icon: '💍', allowed: ['Ring'] },
      { key: 'boots', name: 'Boots', trName: 'Feet / Boots / Shoes', icon: '👢', allowed: ['Boots', 'Wondrous Item'] },
      { key: 'mainHand', name: 'Main Hand', trName: 'Main Hand / Primary Weapon', icon: '⚔️', allowed: ['Weapon'] },
      { key: 'offHand', name: 'Off-Hand/Shield', trName: 'Off-Hand / Shield', icon: '🛡️', allowed: ['Weapon', 'Shield'] }
    ];

    // Helper: Match and resolve base items against official Core D&D 3.5e Catalog (O(1) Memoized)
    let _baseItemLookupCache = new Map();
    let _baseItemLookupCatalogVer = -1;
    let _sortedEquipmentCandidatesCache = null;

    function findBaseItemInSrdCore(rawName) {
      if (!rawName || typeof rawName !== 'string') return null;
      const catalog = (window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function')
        ? window.SrdCompendium.getAllLoaded()
        : [];
      if (!Array.isArray(catalog) || catalog.length === 0) return null;

      const curVer = window._srdCatalogVersion || catalog.length;
      if (_baseItemLookupCatalogVer !== curVer) {
        _baseItemLookupCache.clear();
        _sortedEquipmentCandidatesCache = null;
        _baseItemLookupCatalogVer = curVer;
      }

      const rawKey = rawName.trim().toLowerCase();
      if (_baseItemLookupCache.has(rawKey)) {
        return _baseItemLookupCache.get(rawKey);
      }

      // 1. Clean Enhancement & Material prefixes/suffixes
      let cleaned = rawKey
        .replace(/\+\d+/g, '')
        .replace(/\b(?:masterwork|mwk|flaming|frost|shock|shocking|keen|holy|unholy|vicious|defending|anarchic|axiomatic|speed|vorpal|ghost touch|wounding|bane|throwing|returning|spell resistance \d+|fortification|slick|shadow|silent moves|glamered)\b/gi, '')
        .replace(/\b(?:adamantine|mithral|mithril|alchemical silver|silver|cold iron|darkwood|dragonhide)\b/gi, '')
        .replace(/[\(\)\[\],]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (!cleaned) {
        _baseItemLookupCache.set(rawKey, null);
        return null;
      }

      // 2. O(1) Exact Match via SrdCompendium or fallback
      if (window.SrdCompendium && typeof window.SrdCompendium.getByName === 'function') {
        const directHit = window.SrdCompendium.getByName(cleaned, 'Weapon')
          || window.SrdCompendium.getByName(cleaned, 'Armor')
          || window.SrdCompendium.getByName(cleaned, 'Shield')
          || window.SrdCompendium.getByName(cleaned);
        if (directHit && (directHit.name || '').toLowerCase() === cleaned) {
          _baseItemLookupCache.set(rawKey, directHit);
          return directHit;
        }
      } else {
        const exact = catalog.find(c => (c.name || '').toLowerCase() === cleaned);
        if (exact) {
          _baseItemLookupCache.set(rawKey, exact);
          return exact;
        }
      }

      // 3. Pre-sorted equipment-only longest substring match (excludes 1,113 spells & 452 feats)
      if (!_sortedEquipmentCandidatesCache) {
        const equipTypes = new Set(['weapon', 'armor', 'shield', 'equipment', 'wondrous', 'ring', 'rod', 'staff', 'wand', 'potion', 'scroll']);
        _sortedEquipmentCandidatesCache = catalog
          .filter(c => c && c.name && equipTypes.has(String(c.type || c.category || '').toLowerCase()))
          .map(c => ({ item: c, lowerName: c.name.toLowerCase(), len: c.name.length }))
          .sort((a, b) => b.len - a.len);
      }

      for (let i = 0; i < _sortedEquipmentCandidatesCache.length; i++) {
        const entry = _sortedEquipmentCandidatesCache[i];
        const cName = entry.lowerName;
        if (cleaned === cName || cleaned.endsWith(' ' + cName) || cleaned.startsWith(cName + ' ') || cleaned.includes(' ' + cName + ' ') || cleaned.includes(cName)) {
          _baseItemLookupCache.set(rawKey, entry.item);
          return entry.item;
        }
      }

      _baseItemLookupCache.set(rawKey, null);
      return null;
    }

    // D&D 3.5e RAW Inventory & Slot Validators (Master DB as Single Source of Truth)
    function isConsumableOrSlotless(item) {
      if (!item) return false;
      const baseMatch = typeof findBaseItemInSrdCore === 'function' ? findBaseItemInSrdCore(item.name) : null;
      if (baseMatch && ['weapon', 'armor', 'shield'].includes((baseMatch.type || '').toLowerCase())) {
        return false;
      }
      if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.isConsumableOrSlotlessItem === 'function') {
        return RuleEngine.isConsumableOrSlotlessItem(item, typeof masterDb !== 'undefined' ? masterDb : null);
      }
      const cat = (item.category || '').toLowerCase().trim();
      const slot = (item.slot || '').toLowerCase().trim();
      const name = (item.name || '').toLowerCase().trim();
      if (cat === 'weapon' || cat === 'armor' || cat === 'shield') return false;
      if (['main hand', 'off hand', 'off-hand', 'two-handed', 'both hands', 'armor', 'shield', 'off-hand/shield'].includes(slot)) return false;
      if (['consumable', 'scroll', 'potion', 'wand'].includes(cat) || slot === 'consumable') return true;
      return /^(?:scroll|potion|wand|elixir|oil) of\b/.test(name);
    }

    function getValidSlotForItem(item) {
      if (!item || isConsumableOrSlotless(item)) return null;

      // 0. Resolve base item slot via SrdCompendium
      const baseMatch = typeof findBaseItemInSrdCore === 'function' ? findBaseItemInSrdCore(item.name) : null;
      if (baseMatch) {
        const bType = (baseMatch.type || '').toLowerCase();
        const bSlot = (baseMatch.slot || '').toLowerCase();
        if (bType === 'weapon' || bSlot.includes('main hand') || bSlot.includes('two-hand')) return 'mainHand';
        if (bType === 'shield' || bSlot.includes('shield') || bSlot.includes('off-hand')) return 'offHand';
        if (bType === 'armor' || bSlot === 'armor') return 'armor';
      }

      let rawSlot = (item.slot || '').toLowerCase().trim();
      let rawType = (item.category || '').toLowerCase().trim();

      // 1. Consult Master DB first
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        const cleanName = (item.masterDbName || item.name || '').toLowerCase().trim();
        const m = masterDb.find(e => (e.name || '').toLowerCase().trim() === cleanName);
        if (m) {
          if (m.slot && m.slot !== 'None' && m.slot !== 'Slotless' && m.slot !== '-') {
            rawSlot = m.slot.toLowerCase().trim();
          }
          if (m.type) {
            rawType = m.type.toLowerCase().trim();
          }
        }
      }

      // 1.5 Consult customEntries / SrdCompendium when pool item lacks a worn slot
      if (!rawSlot || rawSlot === 'none' || rawSlot === 'slotless' || rawSlot === '-') {
        const cleanLookupName = String(item.masterDbName || item.name || '').toLowerCase().trim();
        let explicitSlotOverride = null;
        if (typeof character !== 'undefined' && character && character.customEntries && typeof character.customEntries === 'object') {
          const ceList = Object.values(character.customEntries);
          const ceHit = ceList.find(e => e && ((item.baseItemId && e.id === item.baseItemId) || String(e.name || '').toLowerCase().trim() === cleanLookupName));
          if (ceHit) {
            const ceSlot = String(ceHit.slot || ceHit.item?.slot || '').trim();
            if (ceSlot) explicitSlotOverride = ceSlot.toLowerCase();
          }
        }
        if (explicitSlotOverride) {
          if (explicitSlotOverride !== 'none' && explicitSlotOverride !== 'slotless' && explicitSlotOverride !== '-') {
            rawSlot = explicitSlotOverride;
          }
        } else if (typeof window !== 'undefined' && window.SrdCompendium) {
          const sc = window.SrdCompendium;
          const compHit = (item.baseItemId && typeof sc.getById === 'function' ? sc.getById(item.baseItemId) : null)
            || (cleanLookupName && typeof sc.getByName === 'function' ? sc.getByName(item.masterDbName || item.name) : null);
          const compSlot = String(compHit?.slot || compHit?.item?.slot || '').trim();
          if (compSlot && !['none', 'slotless', '-', 'other', 'gear', 'tool'].includes(compSlot.toLowerCase())) {
            rawSlot = compSlot.toLowerCase();
          }
        }
      }

      // 2. Weapons & Shields
      if (rawType.includes('weapon') || rawSlot.includes('main hand') || rawSlot.includes('two-hand') || rawSlot.includes('both hands')) {
        return 'mainHand';
      }
      if (rawType.includes('shield') || rawSlot.includes('shield') || rawSlot.includes('off-hand')) {
        return 'offHand';
      }

      // 3. Official 12 Worn Slots
      if (rawSlot.includes('head') || rawSlot.includes('helm') || rawType === 'head') return 'head';
      if (rawSlot.includes('eyes') || rawSlot.includes('face') || rawSlot.includes('goggles') || rawType === 'eyes') return 'eyes';
      if (rawSlot.includes('neck') || rawSlot.includes('throat') || rawSlot.includes('amulet') || rawSlot.includes('periapt') || rawType === 'neck') return 'neck';
      if (rawSlot.includes('shoulder') || rawSlot.includes('cloak') || rawSlot.includes('cape') || rawType === 'shoulders') return 'shoulders';
      if (rawSlot === 'armor' || rawSlot.includes('body armor') || rawType === 'armor') return 'armor';
      if (rawSlot === 'torso' || rawSlot.includes('vest') || rawSlot.includes('shirt') || rawType === 'torso') return 'torso';
      if (rawSlot.includes('belt') || rawSlot.includes('waist') || rawType === 'belt') return 'belt';
      if (rawSlot.includes('bracer') || rawSlot.includes('arm') || rawType === 'bracers') return 'bracers';
      if (rawSlot.includes('glove') || rawSlot.includes('gauntlet') || rawSlot.includes('hand') || rawType === 'gloves') return 'gloves';
      if (rawSlot.includes('ring') || rawType.includes('ring')) return 'ring1';
      if (rawSlot.includes('boot') || rawSlot.includes('feet') || rawType === 'boots') return 'boots';

      // 4. Fallback based on specific item names (e.g. if categorized generically as 'Wondrous Item')
      const nameLower = (item.name || '').toLowerCase();
      if (nameLower.includes('cloak') || nameLower.includes('cape') || nameLower.includes('mantle')) return 'shoulders';
      if (nameLower.includes('boot') || nameLower.includes('shoes') || nameLower.includes('slippers')) return 'boots';
      if (nameLower.includes('helm') || nameLower.includes('circlet') || nameLower.includes('hat') || nameLower.includes('crown') || nameLower.includes('headband') || nameLower.includes('psicrown')) return 'head';
      if (nameLower.includes('goggles') || nameLower.includes('lenses') || nameLower.includes('glasses') || nameLower.includes('mask') || nameLower.includes('third eye')) return 'eyes';
      if (nameLower.includes('amulet') || nameLower.includes('necklace') || nameLower.includes('periapt') || nameLower.includes('medallion') || nameLower.includes('collar') || nameLower.includes('brooch')) return 'neck';
      if (nameLower.includes('belt') || nameLower.includes('girdle') || nameLower.includes('sash')) return 'belt';
      if (nameLower.includes('bracers') || nameLower.includes('armbands')) return 'bracers';
      if (nameLower.includes('gauntlets') || nameLower.includes('gloves')) return 'gloves';
      if (nameLower.includes('vest') || nameLower.includes('shirt') || nameLower.includes('vestment') || nameLower.includes('tunic')) return 'torso';
      if (nameLower.includes('ring')) return 'ring1';

      return null;
    }

    function sanitizeBodySlots(charObj) {
      if (!charObj || !charObj.bodySlots) return false;
      let fixed = false;
      Object.keys(charObj.bodySlots).forEach(slotKey => {
        const slot = charObj.bodySlots[slotKey];
        if (slot && slot.name && slot.name !== '-') {
          if (isConsumableOrSlotless(slot)) {
            console.warn(`[3.5e Rule Audit] Invalid equipped item '${slot.name}' (${slotKey}) unequipped and moved to backpack.`);
            if (!Array.isArray(charObj.gearPool)) charObj.gearPool = [];
            const existsInPool = charObj.gearPool.some(p => (p.name || '').toLowerCase().trim() === (slot.name || '').toLowerCase().trim());
            if (!existsInPool) {
              charObj.gearPool.push({
                id: 'pool_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
                name: slot.name,
                masterDbName: slot.masterDbName || slot.name,
                category: 'Consumable',
                slot: 'Consumable',
                qty: 1,
                weight: Number(slot.weight) || 0,
                cost: Number(slot.cost) || 0,
                desc: slot.desc || '',
                isBelt: true,
                isEquipped: false
              });
            } else {
              const pItem = charObj.gearPool.find(p => (p.name || '').toLowerCase().trim() === (slot.name || '').toLowerCase().trim());
              if (pItem) pItem.isEquipped = false;
            }
            charObj.bodySlots[slotKey] = { name: '-', active: false, weight: 0, cost: 0, desc: '' };
            fixed = true;
          }
        }
      });
      return fixed;
    }

    // Abilities Grid & Bio Summary

    let currentViewedFeatName = null;
    let isFeatPickerForLevelUp = false;

    function getAllWarlockInvocations() {
      const map = new Map();
      const isInvRec = (i) => i && (
        i.category === 'Warlock Invocation'
        || String(i.type || '').toLowerCase() === 'invocation'
        || (String(i.blueprint || '').toLowerCase() === 'spell' && String(i.spell?.system || '').toLowerCase() === 'invocation')
      );
      const addInv = (inv) => {
        if (!isInvRec(inv) || !inv.name) return;
        const k = String(inv.name).toLowerCase().trim();
        if (!k || map.has(k)) return;
        map.set(k, {
          ...inv,
          prereq: inv.prerequisites || inv.prereq || (`Warlock Level ${inv.minLevel || 1}`),
          benefit: inv.shortDescription || inv.benefit || inv.text || inv.description || ''
        });
      };
      if (typeof character !== 'undefined' && character?.customEntries && typeof character.customEntries === 'object' && !Array.isArray(character.customEntries)) {
        Object.values(character.customEntries).forEach(addInv);
      }
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        masterDb.forEach(addInv);
      }
      if (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getAllLoaded === 'function') {
        window.SrdCompendium.getAllLoaded().forEach(addInv);
      }
      return Array.from(map.values());
    }

    function isWarlockInvocationLevel(level) {
      const l = Number(level);
      return [1, 2, 4, 6, 8, 10, 11, 13, 16, 18, 20].includes(l);
    }

    function getWarlockMaxTierForLevel(level) {
      const l = Number(level);
      if (l >= 16) return 'Dark';
      if (l >= 11) return 'Greater';
      if (l >= 6) return 'Lesser';
      return 'Least';
    }

    function isWarlockEnabledForLevel(levelIdx = null) {
      if (!character) return false;
      // 1. Check if Warlock Boon is active via settings, casterType or character boons
      const clMode = character.settings?.clMode || '';
      const cType = character.settings?.casterType || '';
      const hasWarlockBoon = character.settings?.warlockBoon === true || 
        cType === 'warlock' ||
        clMode.includes('Warlock Boon') ||
        (character.boons && character.boons.some(b => String(b.name || b).toLowerCase().includes('warlock')));
      if (hasWarlockBoon) return true;

      // 2. Check if Warlock class level was taken
      const prog = character.levelProgression || [];
      if (levelIdx !== null && levelIdx !== undefined && levelIdx >= 0 && levelIdx < prog.length) {
        // If checking a specific level row in progression, check if Warlock was taken at or before this level
        for (let i = 0; i <= levelIdx; i++) {
          if ((prog[i]?.className || '').toLowerCase() === 'warlock') return true;
        }
        return false;
      }

      // Check if character has taken any Warlock level in progression or classes
      const hasWarlockProg = prog.some(p => (p.className || '').toLowerCase() === 'warlock');
      const hasWarlockClass = typeof character.classes === 'string' 
        ? character.classes.toLowerCase().includes('warlock') 
        : (Array.isArray(character.classes) && character.classes.some(c => (typeof c === 'string' ? c : (c?.name || '')).toLowerCase() === 'warlock'));
      return Boolean(hasWarlockProg || hasWarlockClass);
    }

    function updateQuickFeatCategoryWarlockState(levelIdx = null) {
      const opt = document.getElementById('quick-feat-opt-warlock') || document.querySelector('#quick-feat-category option[value="Warlock Invocation"]');
      if (!opt) return;

      const isAllowed = isWarlockEnabledForLevel(levelIdx);
      if (isAllowed) {
        opt.disabled = false;
        opt.textContent = "🔮 Warlock Invocation";
        opt.title = "Warlock Invocations";
      } else {
        opt.disabled = true;
        opt.textContent = "🔮 Warlock Invocation (Locked: Requires Warlock Level or Boon)";
        opt.title = "Requires at least 1 Warlock class level or the 'Warlock Boon' CL rule.";
      }
    }

    function isLevelQualifiesForFeat(level, mode, docOverride = null) {
      const m = String(mode || '');
      const lvlNum = Number(level) || 1;
      if (m.startsWith('Every 2 Levels')) {
        return (lvlNum % 2 === 1);
      } else if (m.startsWith('Every 4 Levels')) {
        return lvlNum === 1 || (lvlNum % 4 === 0);
      } else if (m.startsWith('All Free')) {
        return true;
      } else {
        // Delegate unset / 'Standard...' mode to active ruleset so PF1e self-heals to odd levels
        const targetDoc = docOverride || (typeof character !== 'undefined' ? character : null);
        const rs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
          ? RuleEngine.getActiveRuleset(targetDoc, { allowNull: true })
          : null;
        if (rs && typeof rs.isGeneralFeatLevel === 'function') {
          return Boolean(rs.isGeneralFeatLevel(lvlNum));
        }
        return lvlNum === 1 || (lvlNum % 3 === 0);
      }
    }

    function calculateSorcererSlots(sorcererLvl, chaScore, existingSlots = null) {
      const prevSlots = Array.isArray(existingSlots) ? existingSlots : (Array.isArray(character?.spellcasting?.slots) ? character.spellcasting.slots : []);
      if (character?.isNpc && prevSlots.length > 0) {
        return prevSlots;
      }
      if (Number(sorcererLvl) <= 0) {
        if (character?.isNpc && Array.isArray(character?.spellcasting?.slots) && character.spellcasting.slots.length > 0) {
          return character.spellcasting.slots;
        }
        return prevSlots.filter(s => (Number(s.daily) || 0) > 0);
      }
      const clampedLvl = Math.min(20, Math.max(1, Number(sorcererLvl) || 1));
      const chaMod = Math.floor(((Number(chaScore) || 10) - 10) / 2);
      const basePerLvl = {
        1:  [5, 3],
        2:  [6, 4],
        3:  [6, 5],
        4:  [6, 6, 3],
        5:  [6, 6, 4],
        6:  [6, 6, 5, 3],
        7:  [6, 6, 6, 4],
        8:  [6, 6, 6, 5, 3],
        9:  [6, 6, 6, 6, 4],
        10: [6, 6, 6, 6, 5, 3],
        11: [6, 6, 6, 6, 6, 4],
        12: [6, 6, 6, 6, 6, 5, 3],
        13: [6, 6, 6, 6, 6, 6, 4],
        14: [6, 6, 6, 6, 6, 6, 5, 3],
        15: [6, 6, 6, 6, 6, 6, 6, 4],
        16: [6, 6, 6, 6, 6, 6, 6, 5, 3],
        17: [6, 6, 6, 6, 6, 6, 6, 6, 4],
        18: [6, 6, 6, 6, 6, 6, 6, 6, 5, 3],
        19: [6, 6, 6, 6, 6, 6, 6, 6, 6, 4],
        20: [6, 6, 6, 6, 6, 6, 6, 6, 6, 6]
      };
      const knownPerLvl = {
        1:  [4, 2],
        2:  [5, 2],
        3:  [5, 3],
        4:  [6, 3, 1],
        5:  [6, 4, 2],
        6:  [7, 4, 2, 1],
        7:  [7, 5, 3, 2],
        8:  [8, 5, 3, 2, 1],
        9:  [8, 5, 4, 3, 2],
        10: [9, 5, 4, 3, 2, 1],
        11: [9, 5, 5, 4, 3, 2],
        12: [9, 5, 5, 4, 3, 2, 1],
        13: [9, 5, 5, 4, 4, 3, 2],
        14: [9, 5, 5, 4, 4, 3, 2, 1],
        15: [9, 5, 5, 4, 4, 4, 3, 2],
        16: [9, 5, 5, 4, 4, 4, 3, 2, 1],
        17: [9, 5, 5, 4, 4, 4, 3, 3, 2],
        18: [9, 5, 5, 4, 4, 4, 3, 3, 2, 1],
        19: [9, 5, 5, 4, 4, 4, 3, 3, 3, 2],
        20: [9, 5, 5, 4, 4, 4, 3, 3, 3, 3]
      };
      const base = basePerLvl[clampedLvl] || [6, 6, 4];
      const knownArr = knownPerLvl[clampedLvl] || [6, 4, 2];
      const names = ['Cantrip', '1st Level', '2nd Level', '3rd Level', '4th Level', '5th Level', '6th Level', '7th Level', '8th Level', '9th Level'];
      const result = base.map((dailyBase, spellLvl) => {
        let bonus = 0;
        if (spellLvl > 0 && chaMod >= spellLvl) {
          bonus = 1 + Math.floor((chaMod - spellLvl) / 4);
        }
        const prev = prevSlots.find(s => Number(s.level) === spellLvl);
        const dmBonus = prev ? (Number(prev.dmBonus) || 0) : 0;
        const tempBonus = prev ? Math.max(0, Number(prev.tempBonus) || 0) : 0;
        const knownBonus = prev ? (Number(prev.knownBonus) || 0) : 0;
        const dailyTotal = Math.max(0, dailyBase + bonus + dmBonus + tempBonus);
        const usedVal = prev ? Math.min(dailyTotal, Math.max(0, Number(prev.used) || 0)) : 0;
        const baseKnown = knownArr[spellLvl] ?? (spellLvl === 0 ? 4 : 1);
        const knownTotal = Math.max(0, baseKnown + knownBonus);
        return {
          level: spellLvl,
          name: names[spellLvl] || `Level ${spellLvl}`,
          known: knownTotal,
          knownBonus: knownBonus,
          daily: dailyTotal,
          dmBonus: dmBonus,
          ...(tempBonus > 0 ? { tempBonus } : {}),
          used: usedVal
        };
      });
      // Retain custom unlocked higher-level slots
      if (Array.isArray(prevSlots)) {
        prevSlots.forEach(prev => {
          if (prev && Number(prev.level) >= base.length) {
            result.push({
              level: Number(prev.level),
              name: names[prev.level] || `Level ${prev.level}`,
              known: Number(prev.known) || Number(prev.daily) || 0,
              knownBonus: Number(prev.knownBonus) || 0,
              daily: Number(prev.daily) || 0,
              dmBonus: Number(prev.dmBonus) || 0,
              used: Math.min(Number(prev.daily) || 0, Number(prev.used) || 0)
            });
          }
        });
      }
      return result;
    }
    function applyFeatModeSetting(val) {
      if (!character) return;
      if (!character.settings) character.settings = {};
      const norm = String(val || '').startsWith('Every 2 Levels')
        ? 'Every 2 Levels (1, 3, 5, 7, 9, 11, 13, 15, 17, 19)'
        : (val || 'Standard 3.5e (1, 3, 6, 9, 12, 15, 18)');
      character.settings.featMode = norm;
      const sel = document.getElementById('setting-feat-mode');
      if (sel) sel.value = norm;
      saveStateToStorage(true);
      renderLevelProgression();
    }

    function onSettingFeatModeChange() {
      const sel = document.getElementById('setting-feat-mode');
      if (sel) applyFeatModeSetting(sel.value);
    }

    function applyCasterLevelRule() {
      if (!character) return;
      if (character.isNpc) {
        // Monster/NPC CL and slots are protected from progression table resets
        if (character.spellcasting && (character.spellcasting.cl !== undefined || character.spellcasting.caster_level !== undefined)) {
          const rawCl = Number(character.spellcasting.cl ?? character.spellcasting.caster_level) || 0;
          character.spellcasting.cl = rawCl;
          if (!Array.isArray(character.spellcasting.slots) || character.spellcasting.slots.length === 0) {
            const statKey = character.spellcasting.statName || character.spellcasting.ability?.toUpperCase() || 'CHA';
            const chaVal = character.stats?.[statKey]?.value ?? character.abilities?.[statKey.toLowerCase()] ?? 10;
            character.spellcasting.slots = calculateSorcererSlots(rawCl, chaVal, character.spellcasting.slots);
          }
        }
        return;
      }
      if (!character.settings) character.settings = {};
      const prog = character.levelProgression || [];
      const activeLevels = prog.filter(p => p.active !== false).length || Number(character.level) || 6;
      const discLvls = getMagicDisciplineClassLevels(character);
      const sorcLvls = discLvls.spontaneous || 0;
      const martialLvls = discLvls.martial || 0;
      const otherLvls = Math.max(0, activeLevels - martialLvls);

      const isSpontBoon = isDisciplineHomebrew('spontaneous', character);
      const isMartialBoon = isDisciplineHomebrew('martial', character);

      if (character.spellcasting) {
        if (isSpontBoon) {
          character.spellcasting.cl = Math.max(sorcLvls, activeLevels, 1);
        } else {
          character.spellcasting.cl = sorcLvls;
        }
        const chaVal = character.stats?.CHA?.value ?? character.abilities?.cha ?? 22;
        if ((sorcLvls > 0 || isSpontBoon) && character.spellcasting.cl > 0) {
          character.spellcasting.slots = calculateSorcererSlots(character.spellcasting.cl, chaVal, character.spellcasting.slots);
        } else {
          character.spellcasting.slots = (character.spellcasting.slots || []).filter(s => (Number(s.dmBonus) || 0) > 0);
        }
      }

      if (character.tomeOfBattle) {
        if (isMartialBoon) {
          character.tomeOfBattle.initiatorLevel = Math.max(1, activeLevels);
        } else {
          character.tomeOfBattle.initiatorLevel = Math.max(1, martialLvls + Math.floor(otherLvls / 2));
        }
      }
    }

    function renderCasterBoonUI() {
      if (!character) return;
      const settingsBoons = getSettingsBoonDisciplines(character);
      const entrySources = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getEntryCasterBoonSources === 'function')
        ? RuleEngine.getEntryCasterBoonSources(character)
        : [];
      const discLvls = getMagicDisciplineClassLevels(character);
      const prog = character.levelProgression || [];
      const activeLevels = prog.filter(p => p.active !== false).length || Number(character.level) || 1;
      const hasWarlockClass = prog.some(p => p && p.active !== false && String(p.className || '').toLowerCase().includes('warlock'))
        || String(character.classes || '').toLowerCase().includes('warlock');

      const DISCIPLINES = [
        { key: 'spontaneous', icon: '🔮', label: 'Spontaneous', short: 'Spontaneous', color: 'purple', classLvl: discLvls.spontaneous || 0 },
        { key: 'prepared', icon: '📖', label: 'Prepared (Vancian)', short: 'Prepared', color: 'sky', classLvl: discLvls.prepared || 0 },
        { key: 'divine', icon: '✨', label: 'Divine Prayer', short: 'Divine', color: 'amber', classLvl: discLvls.divine || 0 },
        { key: 'martial', icon: '⚔️', label: 'Martial Maneuvers', short: 'Martial', color: 'rose', classLvl: discLvls.martial || 0 },
        { key: 'warlock', icon: '👁️', label: 'Warlock Invocations', short: 'Warlock', color: 'indigo', classLvl: hasWarlockClass ? activeLevels : 0 }
      ];

      // 1. Settings Modal Multi-Discipline Toggle Bar (#setting-boon-disciplines-bar)
      const settingsBar = document.getElementById('setting-boon-disciplines-bar');
      if (settingsBar) {
        settingsBar.innerHTML = DISCIPLINES.map(d => {
          const isBoon = settingsBoons.includes(d.key);
          const entrySrc = entrySources.find(s => s.disc === d.key) || null;
          const isEntryOnly = Boolean(entrySrc && !isBoon);
          const hasClass = d.classLvl > 0;
          const activeClass = isEntryOnly
            ? 'bg-cyan-950/60 border-cyan-500/70 text-cyan-100 cursor-default'
            : (isBoon
              ? 'bg-purple-950/90 border-purple-400 text-white shadow-md ring-1 ring-purple-400/50 cursor-pointer active:scale-95'
              : (hasClass
                ? 'bg-emerald-950/50 border-emerald-600/60 text-emerald-200 hover:border-purple-400 cursor-pointer active:scale-95'
                : 'bg-slate-950/90 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-600 cursor-pointer active:scale-95'));
          const statusBadge = isEntryOnly
            ? `<span class="text-[10px] font-mono font-bold px-1.5 rounded bg-cyan-900/90 text-cyan-200 border border-cyan-500/70">🧬 ${UI.escapeHtml(entrySrc.sourceKind)}: ${UI.escapeHtml(entrySrc.sourceName)} (CL ${activeLevels})</span>`
            : (isBoon && hasClass
              ? `<span class="text-[10px] font-mono font-bold px-1.5 rounded bg-purple-600 text-white">🌟 Boon + Class (CL ${activeLevels})</span>`
              : (isBoon
                ? `<span class="text-[10px] font-mono font-bold px-1.5 rounded bg-purple-600 text-white">🌟 DM Boon (CL ${activeLevels})</span>`
                : (hasClass
                  ? `<span class="text-[10px] font-mono font-bold px-1.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-600/50">Class Lvl ${d.classLvl}</span>`
                  : `<span class="text-[10px] font-mono px-1.5 rounded bg-slate-900 text-slate-500 border border-slate-800">+ Add Boon</span>`)));
          const titleText = isEntryOnly
            ? `Granted by ${entrySrc.sourceKind}: ${entrySrc.sourceName} (V3 Caster Chassis). Edit the ${entrySrc.sourceKind.toLowerCase()} in Rule Crafter to modify.`
            : `Click to toggle ${d.label} as a DM Boon (CL = Character Level ${activeLevels}) without overwriting your class disciplines`;

          return `
            <button type="button" data-action="spells:toggle-homebrew" data-discipline="${d.key}" class="p-2 rounded-xl border text-left transition flex items-center justify-between gap-2 ${activeClass}" title="${UI.escapeAttr(titleText)}">
              <span class="flex items-center gap-1.5 text-[11px] font-bold truncate">
                <span>${d.icon}</span>
                <span class="truncate">${UI.escapeHtml(d.label)}</span>
              </span>
              ${statusBadge}
            </button>
          `;
        }).join('');
      }

      // 2. Level Up / Plan & Edit Level / Plan Modal Multi-Caster & Homebrew Bars
      ['lvlup-boon-disciplines-bar', 'change-class-boon-disciplines-bar'].forEach(barId => {
        const modalBar = document.getElementById(barId);
        if (!modalBar) return;
        modalBar.innerHTML = DISCIPLINES.map(d => {
          const isBoon = settingsBoons.includes(d.key);
          const entrySrc = entrySources.find(s => s.disc === d.key) || null;
          const isEntryOnly = Boolean(entrySrc && !isBoon);
          const hasClass = d.classLvl > 0;
          const chipCls = isEntryOnly
            ? 'bg-cyan-950/60 border-cyan-500/70 text-cyan-100 cursor-default'
            : (isBoon
              ? 'bg-gradient-to-r from-purple-700 to-indigo-700 border-purple-400 text-white shadow-sm ring-1 ring-purple-400/50 cursor-pointer active:scale-95'
              : (hasClass
                ? 'bg-emerald-950/70 border-emerald-600/60 text-emerald-200 hover:border-purple-400 cursor-pointer active:scale-95'
                : 'bg-slate-950/90 border-slate-800 text-slate-400 hover:text-white hover:border-slate-600 cursor-pointer active:scale-95'));
          const stateText = isEntryOnly
            ? `🧬 ${entrySrc.sourceKind} (CL ${activeLevels})`
            : (isBoon
              ? `🌟 Boon (CL ${activeLevels})`
              : (hasClass ? `Class Lvl ${d.classLvl}` : `+ Boon`));
          const titleText = isEntryOnly
            ? `Granted by ${entrySrc.sourceKind}: ${entrySrc.sourceName} (V3 Caster Chassis).`
            : `Click to toggle ${d.label} DM Boon (CL = Character Level ${activeLevels}) without overwriting your class disciplines`;
          return `
            <button type="button" data-action="spells:toggle-homebrew" data-discipline="${d.key}" class="px-2.5 py-1.5 rounded-lg border text-[10px] font-bold transition inline-flex items-center justify-between gap-1.5 ${chipCls}" title="${UI.escapeAttr(titleText)}">
              <span class="flex items-center gap-1 truncate">
                <span>${d.icon}</span>
                <span>${d.short}</span>
              </span>
              <span class="font-mono text-[10px] px-1.5 rounded shrink-0">${UI.escapeHtml(stateText)}</span>
            </button>
          `;
        }).join('');
      });
    }
    window.renderCasterBoonUI = renderCasterBoonUI;

    function toggleDisciplineHomebrew(disc) {
      if (!character) return;
      const target = String(disc || '').toLowerCase().trim();
      const valid = ['spontaneous', 'prepared', 'divine', 'martial', 'warlock'];
      if (!valid.includes(target)) return;

      const currentBoons = getSettingsBoonDisciplines(character);
      const wasActive = currentBoons.includes(target);
      const entrySources = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getEntryCasterBoonSources === 'function')
        ? RuleEngine.getEntryCasterBoonSources(character)
        : [];
      const entrySrc = entrySources.find(s => s.disc === target);
      if (entrySrc && !wasActive) {
        if (typeof showToast === 'function') {
          showToast(`${entrySrc.sourceKind} "${entrySrc.sourceName}" already grants this casting discipline via V3 Caster Chassis. Edit it in Rule Crafter to change.`, 'info', { wrap: true });
        }
        return;
      }
      const autoDisc = resolvePreferredMagicDiscipline(character) || 'spontaneous';

      if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
        CharStore.dispatch({
          type: 'spells/toggleHomebrew',
          payload: { discipline: target, fallbackDiscipline: autoDisc },
          meta: { label: `${!wasActive ? 'Enable' : 'Disable'} Homebrew (${target})` }
        });
      } else {
        if (!character.settings) character.settings = {};
        const nextBoons = wasActive ? currentBoons.filter(d => d !== target) : [...currentBoons, target];
        character.settings.boonDisciplines = nextBoons;
        character.settings.warlockBoon = nextBoons.includes('warlock');
        if (nextBoons.length > 0) {
          character.settings.casterTypeExplicit = true;
          if (!wasActive) {
            character.settings.casterType = target;
          } else if (!nextBoons.includes(character.settings.casterType)) {
            character.settings.casterType = nextBoons[0];
          }
          if (nextBoons.length === 1 && nextBoons[0] === 'warlock') {
            character.settings.clMode = 'Warlock Boon (Invocations & Eldritch Blast)';
          } else {
            character.settings.clMode = 'Character Level (Homebrew)';
          }
        } else {
          character.settings.casterTypeExplicit = false;
          character.settings.clMode = 'Class Level';
          character.settings.casterType = autoDisc;
        }
        saveStateToStorage(true);
      }

      const clSel = document.getElementById('setting-cl-mode');
      if (clSel) clSel.value = character.settings?.clMode || 'Class Level';
      const typeSel = document.getElementById('setting-caster-type');
      if (typeSel && typeSel.querySelector(`option[value="${character.settings?.casterType}"]`)) {
        typeSel.value = character.settings.casterType;
      }

      updateCasterTypeUIState();
      applyCasterLevelRule();


      if (typeof updateQuickFeatCategoryWarlockState === 'function') {
        updateQuickFeatCategoryWarlockState();
      }
      renderSpellsCockpit();
      renderSpellSlots();
      renderKnownSpells();
      renderManeuvers();
      renderLevelProgression();

      if (typeof showDiceTopToast === 'function') {
        const labels = {
          spontaneous: 'Spontaneous Arcane',
          prepared: 'Prepared Arcane',
          divine: 'Divine Prayer',
          martial: 'Martial Maneuvers (IL)',
          warlock: 'Warlock Invocations'
        };
        const prog = character.levelProgression || [];
        const activeLevels = prog.filter(p => p.active !== false).length || Number(character.level) || 1;
        showDiceTopToast({
          icon: !wasActive ? '🌟' : 'ℹ️',
          title: `${labels[target] || target}: ${!wasActive ? 'Homebrew Enabled' : 'Homebrew Removed'}`,
          breakdown: !wasActive
            ? `Active at CL = Character Level (${activeLevels}) alongside your class disciplines.`
            : `Reverted ${labels[target] || target} to strict RAW class level progression.`,
          total: !wasActive ? `CL ${activeLevels}` : 'RAW Class Lvl'
        });
      }
    }
    window.toggleDisciplineHomebrew = toggleDisciplineHomebrew;

    function updateCasterTypeUIState() {
      const clModeSel = document.getElementById('setting-cl-mode');
      const casterTypeSel = document.getElementById('setting-caster-type');
      const casterTypeWrapper = document.getElementById('setting-caster-type-wrapper');
      renderCasterBoonUI();
      // Single Source of Truth: hide redundant single-discipline override dropdown;
      // multi-discipline DM Boons are managed in #setting-boon-disciplines-bar below.
      if (casterTypeWrapper) {
        casterTypeWrapper.classList.add('hidden');
      }
      if (clModeSel && clModeSel.parentElement) {
        clModeSel.parentElement.classList.add('sm:col-span-2');
      }
      if (!clModeSel || !casterTypeSel) return;
      const boons = getSettingsBoonDisciplines(character);
      const boonSelectVal = (character?.settings?.casterTypeExplicit === true && character?.settings?.casterType)
        ? character.settings.casterType
        : (boons[0] || resolvePreferredMagicDiscipline(character) || character?.settings?.casterType || 'spontaneous');
      if (boonSelectVal && casterTypeSel.querySelector(`option[value="${boonSelectVal}"]`)) {
        casterTypeSel.value = boonSelectVal;
      }
    }
    function applyClModeSetting(val) {
      if (!character || !val) return;
      if (!character.settings) character.settings = {};
      const normVal = (val === 'Character Level (DM Boon)') ? 'Character Level (Homebrew)' : String(val);
      character.settings.clMode = normVal;
      const sel = document.getElementById('setting-cl-mode');
      if (sel) sel.value = normVal;
      const isWarlock = normVal.includes('Warlock Boon');
      character.settings.warlockBoon = isWarlock;
      const typeSel = document.getElementById('setting-caster-type');

      if (isWarlock) {
        character.settings.casterType = 'warlock';
        character.settings.casterTypeExplicit = true;
        const boons = getSettingsBoonDisciplines(character);
        if (!boons.includes('warlock')) boons.push('warlock');
        character.settings.boonDisciplines = boons;
        if (typeSel) typeSel.value = 'warlock';
      } else if (normVal === 'Character Level (Homebrew)') {
        const chosenType = (typeSel && typeSel.value) ? typeSel.value : (character.settings.casterType || 'spontaneous');
        const normType = chosenType === 'warlock' ? 'spontaneous' : chosenType;
        character.settings.casterType = normType;
        character.settings.casterTypeExplicit = true;
        const boons = getSettingsBoonDisciplines(character).filter(d => d !== 'warlock');
        if (!boons.includes(normType)) boons.push(normType);
        character.settings.boonDisciplines = boons;
        if (typeSel) typeSel.value = normType;
      } else {
        // Class Level (Strict RAW) or Custom
        character.settings.boonDisciplines = [];
        character.settings.casterTypeExplicit = false;
        const autoDisc = resolvePreferredMagicDiscipline(character) || 'spontaneous';
        character.settings.casterType = autoDisc;
        if (typeSel) typeSel.value = autoDisc;
      }

      window._userManualMagicDiscipline = null;
      delete character._preferredMagicDiscipline;
      updateCasterTypeUIState();
      applyCasterLevelRule();
      saveStateToStorage(true);
      if (typeof updateQuickFeatCategoryWarlockState === 'function') {
        updateQuickFeatCategoryWarlockState();
      }
      renderSpellsCockpit();
      renderSpellSlots();
      renderKnownSpells();
      renderManeuvers();
      renderLevelProgression();
    }

    function onSettingClModeChange() {
      const sel = document.getElementById('setting-cl-mode');
      if (sel) applyClModeSetting(sel.value);
    }

    function applyCasterTypeSetting(val) {
      if (!character || !val) return;
      if (!character.settings) character.settings = {};
      const cType = String(val);
      character.settings.casterType = cType;
      character.settings.casterTypeExplicit = true;
      const sel = document.getElementById('setting-caster-type');
      if (sel) sel.value = cType;

      const boons = getSettingsBoonDisciplines(character);
      if (!boons.includes(cType)) {
        boons.push(cType);
      }
      character.settings.boonDisciplines = boons;

      const clSel = document.getElementById('setting-cl-mode');
      const curClMode = String(character.settings.clMode || (clSel ? clSel.value : '') || 'Class Level');
      if (cType === 'warlock') {
        character.settings.warlockBoon = true;
        if (!curClMode.includes('Warlock Boon') && boons.length === 1) {
          character.settings.clMode = 'Warlock Boon (Invocations & Eldritch Blast)';
          if (clSel) clSel.value = character.settings.clMode;
        }
      } else {
        if (curClMode.includes('Warlock Boon') || curClMode === 'Class Level') {
          character.settings.clMode = 'Character Level (Homebrew)';
          if (clSel) clSel.value = character.settings.clMode;
        }
        character.settings.warlockBoon = boons.includes('warlock');
      }

      window._userManualMagicDiscipline = null;
      delete character._preferredMagicDiscipline;
      updateCasterTypeUIState();
      applyCasterLevelRule();
      saveStateToStorage(true);
      if (typeof updateQuickFeatCategoryWarlockState === 'function') {
        updateQuickFeatCategoryWarlockState();
      }
      renderSpellsCockpit();
      renderSpellSlots();
      renderKnownSpells();
      renderManeuvers();
      renderLevelProgression();
    }

    function onSettingCasterTypeChange() {
      const sel = document.getElementById('setting-caster-type');
      if (sel) applyCasterTypeSetting(sel.value);
    }

    function applyIgnoreAsfSetting(val) {
      if (!character) return;
      if (!character.settings) character.settings = {};
      character.settings.ignoreAsf = Boolean(val);
      const chk = document.getElementById('setting-ignore-asf');
      if (chk) chk.checked = character.settings.ignoreAsf;
      saveStateToStorage(true);
      renderSpellSlots();
    }

    function onSettingIgnoreAsfChange() {
      const chk = document.getElementById('setting-ignore-asf');
      if (chk) applyIgnoreAsfSetting(chk.checked);
    }

    function applyBabSaveSystemSetting(val) {
      if (!character || !val) return;
      if (!character.settings) character.settings = {};
      character.settings.babSaveSystem = val;
      const sel = document.getElementById('setting-bab-save-system');
      if (sel) sel.value = val;
      recalculateCharacterClassSummary();
      saveStateToStorage(true);
      renderLevelProgression();
      renderAll();
    }

    function onSettingBabSaveSystemChange() {
      const sel = document.getElementById('setting-bab-save-system');
      if (sel) applyBabSaveSystemSetting(sel.value);
    }

    function sanitizeLevelProgressionActiveGaps() {
      if (!character || !Array.isArray(character.levelProgression)) return;
      const prog = character.levelProgression;
      let foundInactive = false;
      prog.forEach((p, idx) => {
        if (idx === 0) {
          p.active = true;
          return;
        }
        if (p.active === false) {
          foundInactive = true;
        } else if (foundInactive) {
          p.active = false;
        }
      });
    }

    function pruneOrphanedLevelAbilitiesAndFeats(char, removedRowItems = null) {
      if (!char || !Array.isArray(char.levelProgression) || char.levelProgression.length === 0) return false;
      const stripTag = (str) => String(str || '').replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/, '').trim();
      const activeRows = char.levelProgression.filter(p => p && p.active !== false);

      let changed = false;
      const allDefs = (typeof getAvailableClassDefs === 'function')
        ? getAvailableClassDefs()
        : ((typeof RuleEngine !== 'undefined' && typeof RuleEngine._getClassDefsCache === 'function') ? RuleEngine._getClassDefsCache(character) : {});
      const classReplacesSneak = (clsName) => {
        const raw = String(clsName || '').trim();
        if (!raw) return false;
        if (raw.toLowerCase().includes('adventurer')) return true;
        const def = allDefs && (allDefs[raw] || Object.values(allDefs).find(d => d && String(d.name || '').toLowerCase() === raw.toLowerCase()));
        return Boolean(def && Array.isArray(def.replaces) && def.replaces.includes('cab-sneak-attack'));
      };

      // 1. Build active class counts (lowercased class name -> active level count)
      const activeClassCounts = {};
      activeRows.forEach(r => {
        const cn = String(r.className || '').trim().toLowerCase();
        if (cn) activeClassCounts[cn] = (activeClassCounts[cn] || 0) + 1;
        // Strip any mistakenly stamped Sneak Attack from variant rows that replace it (e.g. Rogue (Adventurer Variant))
        if (classReplacesSneak(r.className)) {
          ['specialAbilities', 'classFeatures'].forEach(arrKey => {
            if (Array.isArray(r[arrKey])) {
              const before = r[arrKey].length;
              r[arrKey] = r[arrKey].filter(item => {
                const n = stripTag(typeof item === 'string' ? item : (item?.name || '')).toLowerCase();
                return !/^sneak\s*attack\b/i.test(n);
              });
              if (r[arrKey].length !== before) changed = true;
            }
          });
        }
      });

      // 2. Collect all feat/ability names present on active levelProgression rows
      const activeRowEntryNames = new Set();
      activeRows.forEach(r => {
        [...(r.feats || []), ...(r.specialAbilities || []), ...(r.classFeatures || [])].forEach(item => {
          const n = stripTag(typeof item === 'string' ? item : (item?.name || '')).toLowerCase();
          if (n) {
            activeRowEntryNames.add(n);
            activeRowEntryNames.add(n.replace(/\s*\+\d+d\d+.*$/, '').trim());
          }
        });
      });

      // Also collect auto class features granted by active classes at or below their active level count
      if (allDefs && typeof allDefs === 'object') {
        Object.entries(allDefs).forEach(([cName, cDef]) => {
          const activeCnt = activeClassCounts[String(cName).toLowerCase()] || 0;
          if (activeCnt > 0 && cDef && cDef.features) {
            for (let lvl = 1; lvl <= activeCnt; lvl++) {
              const fList = cDef.features[lvl] || cDef.features[String(lvl)] || [];
              if (Array.isArray(fList)) {
                fList.forEach(f => {
                  const fn = stripTag(typeof f === 'string' ? f : (f?.name || '')).toLowerCase();
                  if (fn) {
                    activeRowEntryNames.add(fn);
                    activeRowEntryNames.add(fn.replace(/\s*\+\d+d\d+.*$/, '').trim());
                  }
                });
              }
            }
          }
        });
      }

      // 3. Collect explicit removed items from a deleted/deactivated/changed level row
      const explicitRemovedSet = new Set();
      if (removedRowItems) {
        [...(removedRowItems.feats || []), ...(removedRowItems.specialAbilities || []), ...(removedRowItems.classFeatures || [])].forEach(item => {
          const n = stripTag(typeof item === 'string' ? item : (item?.name || '')).toLowerCase();
          if (n && !activeRowEntryNames.has(n)) {
            explicitRemovedSet.add(n);
            explicitRemovedSet.add(n.replace(/\s*\+\d+d\d+.*$/, '').trim());
          }
        });
      }

      const sneakClasses = ['rogue', 'ninja', 'assassin', 'scout', 'arcane trickster', 'blackguard', 'nightsong enfiltrator', 'unseen seer', 'spellwarp sniper', 'daggerspell mage', 'daggerspell shaper', 'shadowbane stalker'];
      const hasActiveSneakClass = Object.keys(activeClassCounts).some(cn => {
        if (classReplacesSneak(cn)) return false;
        return sneakClasses.some(sc => cn.includes(sc));
      });

      const isOrphanedClassSource = (srcStr, benefitStr) => {
        const s = String(srcStr || '').trim();
        const b = String(benefitStr || '').trim();
        const srcMatch = s.match(/^([A-Za-z][A-Za-z\s'()-]+?)\s+Level\s+(\d+)$/i);
        if (srcMatch) {
          const cls = srcMatch[1].trim().toLowerCase();
          const reqLvl = parseInt(srcMatch[2], 10) || 1;
          if (cls !== 'character' && cls !== 'level' && !cls.includes('campaign') && !cls.includes('boon')) {
            if ((activeClassCounts[cls] || 0) < reqLvl) return true;
          }
        }
        const benMatch = b.match(/Class feature automatically gained at\s+(.+?)\s+Level\s+(\d+)/i);
        if (benMatch) {
          const cls = benMatch[1].trim().toLowerCase();
          const reqLvl = parseInt(benMatch[2], 10) || 1;
          if ((activeClassCounts[cls] || 0) < reqLvl) return true;
        }
        return false;
      };

      if (Array.isArray(char.specialAbilities)) {
        const beforeLen = char.specialAbilities.length;
        char.specialAbilities = char.specialAbilities.filter(a => {
          if (!a) return false;
          const rawName = typeof a === 'string' ? a : (a.name || '');
          const clean = stripTag(rawName).toLowerCase();
          const baseClean = clean.replace(/\s*\+\d+d\d+.*$/, '').trim();
          const src = typeof a === 'object' ? (a.source || '') : '';
          const cat = typeof a === 'object' ? (a.category || a.type || '') : '';
          const ben = typeof a === 'object' ? (a.benefit || a.desc || '') : '';

          if (explicitRemovedSet.has(clean) || (baseClean && explicitRemovedSet.has(baseClean))) return false;
          if (isOrphanedClassSource(src, ben) && !activeRowEntryNames.has(clean)) return false;
          if ((cat === 'Class Feature' || /^Class feature (?:automatically )?gained/i.test(ben)) && !activeRowEntryNames.has(clean) && !activeRowEntryNames.has(baseClean)) {
            return false;
          }
          if ((clean === 'sneak attack' || baseClean === 'sneak attack' || clean === 'trapfinding') && !hasActiveSneakClass && !activeRowEntryNames.has(clean) && !activeRowEntryNames.has(baseClean)) {
            const isBoonOrRacial = /boon|grant|racial|race/i.test(cat) || /boon|grant|racial|race/i.test(src);
            if (!isBoonOrRacial) return false;
          }
          return true;
        });
        if (char.specialAbilities.length !== beforeLen) changed = true;
      }

      if (Array.isArray(char.feats)) {
        const beforeLen = char.feats.length;
        char.feats = char.feats.filter(f => {
          if (!f) return false;
          const rawName = typeof f === 'string' ? f : (f.name || '');
          const clean = stripTag(rawName).toLowerCase();
          const baseClean = clean.replace(/\s*\+\d+d\d+.*$/, '').trim();
          const src = typeof f === 'object' ? (f.source || '') : '';
          const cat = typeof f === 'object' ? (f.category || f.type || '') : '';
          const ben = typeof f === 'object' ? (f.benefit || f.desc || '') : '';

          if (explicitRemovedSet.has(clean) || (baseClean && explicitRemovedSet.has(baseClean))) return false;
          if (isOrphanedClassSource(src, ben) && !activeRowEntryNames.has(clean)) return false;
          if ((clean === 'sneak attack' || baseClean === 'sneak attack') && !hasActiveSneakClass && !activeRowEntryNames.has(clean) && !activeRowEntryNames.has(baseClean)) {
            const isBoonOrRacial = /boon|grant|racial|race/i.test(cat) || /boon|grant|racial|race/i.test(src);
            if (!isBoonOrRacial) return false;
          }
          return true;
        });
        if (char.feats.length !== beforeLen) changed = true;
      }

      // Also clean up orphaned Sneak Attack from tacticalRiders & combatPins if character no longer has Sneak Attack
      if (!hasActiveSneakClass && !activeRowEntryNames.has('sneak attack')) {
        const stillHasSa = [...(char.specialAbilities || []), ...(char.feats || [])].some(x => {
          const n = stripTag(typeof x === 'string' ? x : (x?.name || '')).toLowerCase();
          return n.includes('sneak attack');
        });
        if (!stillHasSa) {
          if (Array.isArray(char.tacticalRiders)) {
            const prevModLen = char.tacticalRiders.length;
            char.tacticalRiders = char.tacticalRiders.filter(m => !m || !String(m.name || '').toLowerCase().includes('sneak attack'));
            if (char.tacticalRiders.length !== prevModLen) changed = true;
          }
          if (char.combatPins && typeof char.combatPins === 'object') {
            Object.keys(char.combatPins).forEach(drawerKey => {
              if (Array.isArray(char.combatPins[drawerKey])) {
                const prevPinLen = char.combatPins[drawerKey].length;
                char.combatPins[drawerKey] = char.combatPins[drawerKey].filter(p => !p || !String(p.name || '').toLowerCase().includes('sneak attack'));
                if (char.combatPins[drawerKey].length !== prevPinLen) changed = true;
              }
            });
          }
        }
      }

      if (changed && typeof saveStateToStorage === 'function') {
        saveStateToStorage(false);
      }
      return changed;
    }
    window.pruneOrphanedLevelAbilitiesAndFeats = pruneOrphanedLevelAbilitiesAndFeats;

    function recalculateCharacterClassSummary() {
      if (!character) return;
      sanitizeLevelProgressionActiveGaps();
      pruneOrphanedLevelAbilitiesAndFeats(character);
      const prog = character.levelProgression || [];

      // D&D 3.5e RAW: 1. Seviye her zaman sınıfının tam (maksimum) can zarını alır (PHB s. 22)
      if (prog.length > 0 && prog[0]) {
        const firstClass = prog[0].className;
        const allDefs = (typeof getAvailableClassDefs === 'function') ? getAvailableClassDefs() : {};
        const firstDef = allDefs[firstClass] || (typeof RuleEngine !== 'undefined' && typeof RuleEngine._getClassDefsCache === 'function' ? RuleEngine._getClassDefsCache(character)[firstClass] : null);
        if (firstDef && firstDef.hd && Number(prog[0].hpGain) !== Number(firstDef.hd)) {
          const diff = Number(firstDef.hd) - (Number(prog[0].hpGain) || 0);
          prog[0].hpGain = firstDef.hd;
          prog[0].hd = `d${firstDef.hd}`;
          if (character.hp) {
            const sumHp = prog.filter(p => p.active !== false).reduce((acc, p) => acc + (Number(p.hpGain) || 0), 0);
            if (sumHp > 0) {
              character.hp.baseMax = sumHp;
              character.hp.max = sumHp + (Number(character.hp.conBonusHp) || 0);
              if (prog[0].active !== false && diff > 0) {
                character.hp.current = (Number(character.hp.current) || 0) + diff;
              }
            }
          }
          saveStateToStorage(false);
        }
      }

      const sys = character.settings?.babSaveSystem || 'standard';
      const isHuman = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getRaceTraits === 'function')
        ? RuleEngine.getRaceTraits(character).humanBonusSkillPoints
        : (character.race || '').toLowerCase().includes('human');
      const intMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod)
        ? RuleEngine.getAbilityMod(character.abilities?.int || 10)
        : Math.floor(((character.abilities?.int || 10) - 10) / 2);

      const summary = (typeof RuleEngine !== 'undefined' && RuleEngine.calculateProgression)
        ? RuleEngine.calculateProgression(prog, { system: sys, isHuman, intMod })
        : null;

      if (summary) {
        character.level = summary.activeLevels || 1;
        const classParts = Object.entries(summary.classCounts || {}).map(([c, count]) => `${c} ${count}`);
        if (classParts.length > 0) {
          character.classes = classParts.join(' / ');
        }

        character.bab = summary.baseBab || 0;

        if (!character.baseSaves) character.baseSaves = {};
        character.baseSaves.fort = summary.baseSaves.fort || 0;
        character.baseSaves.ref = summary.baseSaves.ref || 0;
        character.baseSaves.will = summary.baseSaves.will || 0;

        // Ensure each row in levelProgression has accurate cumulative BAB & Saves per D&D 3.5e RAW
        prog.forEach((lvl, idx) => {
          const rowSlice = prog.slice(0, idx + 1).map(p => ({ ...p, active: true }));
          const rowSummary = RuleEngine.calculateProgression(rowSlice, { system: sys, isHuman, intMod });
          if (rowSummary) {
            lvl.bab = rowSummary.baseBab;
            lvl.fort = rowSummary.baseSaves.fort;
            lvl.ref = rowSummary.baseSaves.ref;
            lvl.will = rowSummary.baseSaves.will;
          }
        });

        let toughnessCount = 0;
        (character.feats || []).forEach(f => {
          const fn = String(typeof f === 'string' ? f : (f?.name || '')).replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/, '').toLowerCase().trim();
          if (fn === 'toughness') toughnessCount++;
        });

        const conMod = (typeof RuleEngine !== 'undefined' && RuleEngine.getAbilityMod)
          ? RuleEngine.getAbilityMod(character.abilities?.con || 14)
          : Math.floor(((character.abilities?.con || 14) - 10) / 2);

        if (character.hp) {
          const oldMax = Number(character.hp.max) || 44;
          const oldCurrent = (character.hp.current !== undefined && character.hp.current !== null)
            ? Number(character.hp.current)
            : null;

          // 1. Permanently sanitize legacy base HP for initial 6 levels (must sum to at least 32)
          const prog = character.levelProgression || [];
          if (prog.length >= 6) {
            const sumFirst6 = prog.slice(0, 6).reduce((acc, p) => acc + (Number(p.hpGain) || 0), 0);
            if (sumFirst6 === 23) {
              if (prog[0]) prog[0].hpGain = 4;
              if (prog[1]) prog[1].hpGain = 4;
              if (prog[2]) prog[2].hpGain = 4;
              if (prog[3]) prog[3].hpGain = 4;
              if (prog[4]) prog[4].hpGain = 4;
              if (prog[5]) prog[5].hpGain = 12;
              if (summary) {
                summary.baseHp = prog.filter(p => p.active !== false).reduce((acc, p) => acc + (Number(p.hpGain) || 0), 0);
              }
            }
          }

          const baseProgHp = (summary && summary.baseHp) ? summary.baseHp : 32;
          character.hp.baseMax = baseProgHp + (toughnessCount * 3);
          character.hp.conBonusHp = character.level * conMod;
          const bonusFeatHp = Number(character.hp.bonusFeatHp) || 0;
          const flawHpPenalty = Number(character.hp.flawHpPenalty) || 0;
          const debuffHpPenalty = Number(character.hp.debuffHpPenalty) || 0;

          let calculatedMax = Math.max(1, character.hp.baseMax + character.hp.conBonusHp + bonusFeatHp - flawHpPenalty - debuffHpPenalty);
          character.hp.max = calculatedMax;

          // Strict User Rule: "o anki hp sabit kalsın" (Current HP must remain constant unless at full health!)
          if (oldCurrent === null || isNaN(oldCurrent) || oldCurrent === oldMax) {
            character.hp.current = character.hp.max;
          } else {
            // Keep current HP exactly what it was, clamped only to new max HP if exceeded
            character.hp.current = Math.min(oldCurrent, character.hp.max);
          }
        }

        const sorcLvls = summary.classCounts ? (summary.classCounts['Sorcerer'] || 0) : 0;
        if (sorcLvls > 0 && typeof calculateSorcererSlots === 'function') {
          if (!character.spellcasting) character.spellcasting = {};
          if (character.settings?.clMode === 'Character Level (Homebrew)') {
            character.spellcasting.cl = character.level;
          } else {
            character.spellcasting.cl = sorcLvls;
          }
          const chaVal = character.stats?.CHA?.value ?? character.abilities?.cha ?? 22;
          character.spellcasting.slots = calculateSorcererSlots(sorcLvls, chaVal, character.spellcasting.slots);
        }
      }
      if (typeof RuleEngine !== 'undefined' && RuleEngine.recalculateCharacter) {
        try {
          RuleEngine.recalculateCharacter(character, (typeof masterDb !== 'undefined' ? masterDb : []));
        } catch (e) { reportError('char_spells:recalculateCharacterClassSummary', e); }
      }
      if (typeof autoSyncCharacterClassSkills === 'function') {
        autoSyncCharacterClassSkills(character);
      }
    }

    // D&D 3.5e Localized Class Name Aliases
    const DND35_CLASS_ALIASES = {
      "fighter": "Fighter",
      "barbarian": "Barbarian",
      "rogue": "Rogue",
      "wizard": "Wizard",
      "sorcerer": "Sorcerer",
      "cleric": "Cleric",
      "paladin": "Paladin",
      "ranger": "Ranger",
      "monk": "Monk",
      "bard": "Bard",
      "druid": "Druid",
      "warblade": "Warblade",
      "crusader": "Crusader",
      "swordsage": "Swordsage",
      "duskblade": "Duskblade",
      "warlock": "Warlock",
      "abjurant champion": "Abjurant Champion",
      "eldritch knight": "Eldritch Knight",
      "bloodstorm blade": "Bloodstorm Blade",
      "arcane archer": "Arcane Archer",
      "assassin": "Assassin",
      "shadowdancer": "Shadowdancer",
      "dragon disciple": "Dragon Disciple",
      "mystic theurge": "Mystic Theurge",
      "dervish": "Dervish",
      "spellsword": "Spellsword",
      "jade phoenix mage": "Jade Phoenix Mage"
    };

    // Helper: Determine official class skills set for a character's combined classes (RAW Multiclass Rule)
    function getCharacterClassSkillsSet(char) {
      const classSkills = new Set();
      if (!char) return classSkills;

      const rawNames = new Set();
      if (Array.isArray(char.levelProgression)) {
        char.levelProgression.forEach(lp => {
          if (lp && lp.className) rawNames.add(String(lp.className).trim());
          else if (lp && lp.class) rawNames.add(String(lp.class).trim());
        });
      }

      const classStr = String(char.classes || char.class || '');
      classStr.split(/[\/\,\+\&\|]/).forEach(part => {
        const cleaned = part.replace(/\d+/g, '').trim();
        if (cleaned) rawNames.add(cleaned);
      });

      const classDefs = (typeof getAvailableClassDefs === 'function')
        ? getAvailableClassDefs()
        : ((typeof RuleEngine !== 'undefined' && typeof RuleEngine._getClassDefsCache === 'function') ? RuleEngine._getClassDefsCache(char) : DND35_BASE_CLASS_DEFS);

      rawNames.forEach(raw => {
        const lower = raw.toLowerCase();
        const canonical = DND35_CLASS_ALIASES[lower] || Object.keys(classDefs).find(k => k.toLowerCase() === lower) || raw;
        const def = classDefs[canonical] || (typeof RuleEngine !== 'undefined' && RuleEngine.getClassDef ? RuleEngine.getClassDef(canonical) : null);
        if (def && Array.isArray(def.classSkills)) {
          const kbAliases = {
            knowledge_architecture: 'k_arch',
            knowledge_dungeoneering: 'k_dungeon',
            knowledge_geography: 'k_geo',
            knowledge_nobility: 'k_nobility'
          };
          def.classSkills.forEach(sk => {
            classSkills.add(sk);
            if (kbAliases[sk]) classSkills.add(kbAliases[sk]);
            else if (typeof sk === 'string' && sk.startsWith('knowledge_')) classSkills.add('k_' + sk.slice(10));
          });
        }
      });

      // Add Cleric Domain granted class skills (Trickery, Travel, Knowledge, Animal, Plant, Weather)
      if (typeof getCharacterClericDomains === 'function') {
        const chosenDomains = getCharacterClericDomains(char);
        chosenDomains.forEach(domName => {
          const domDef = (window.SrdCompendium && typeof window.SrdCompendium.getDomain === 'function')
            ? window.SrdCompendium.getDomain(domName)
            : (typeof DND35_CLERIC_DOMAINS === 'object' ? DND35_CLERIC_DOMAINS[domName] : null);
          const skills = domDef?.grants?.grantedPower?.classSkills || domDef?.grantedPower?.classSkills || domDef?.classSkills || [];
          if (Array.isArray(skills)) {
            skills.forEach(sk => classSkills.add(sk));
          }
        });
      }

      return classSkills;
    }

    // Helper: Auto-sync official class skills
    function autoSyncCharacterClassSkills(char, forceAll = false) {
      if (!char) return;
      const classSkillsSet = getCharacterClassSkillsSet(char);
      if (classSkillsSet.size === 0) return;

      if (!Array.isArray(char.skills)) ensureAllSkills(char);

      char.skills.forEach(sk => {
        if (classSkillsSet.has(sk.key)) {
          sk.isClass = true;
        } else if (forceAll) {
          sk.isClass = false;
        }
      });
      char._classSkillsInitialized = true;
    }

    // D&D 3.5e Class Progression Reference Table & Dynamic Class System (Hydrated from database/srd_classes_races.json via SrdCompendium)
    const DND35_BASE_CLASS_DEFS = {};

    let DND35_CLASS_DEFS = { ...DND35_BASE_CLASS_DEFS };
    const _initEngineClassCache = (typeof RuleEngine !== 'undefined' && typeof RuleEngine._getClassDefsCache === 'function')
      ? RuleEngine._getClassDefsCache(typeof character !== 'undefined' ? character : null)
      : null;
    if (_initEngineClassCache) {
      Object.assign(DND35_CLASS_DEFS, _initEngineClassCache);
    }

    let _cachedAvailableClassDefs = null;
    let _cachedAvailableClassDefsKey = '';
    let _cachedAvailableClassDefsRs = '';

    function getAvailableClassDefs(forceRefresh = false) {
      const charRsRaw = (typeof character !== 'undefined' && character && character.ruleset) ? String(character.ruleset).trim() : '';
      const activeRsId = charRsRaw
        ? ((typeof RulesetRegistry !== 'undefined' && typeof RulesetRegistry.normalizeRuleset === 'function')
            ? (RulesetRegistry.normalizeRuleset(charRsRaw, { allowLegacyDefault: false }) || charRsRaw.toLowerCase())
            : charRsRaw.toLowerCase())
        : ((typeof SrdCompendium !== 'undefined' && typeof SrdCompendium.getActiveRuleset === 'function')
            ? String(SrdCompendium.getActiveRuleset() || '')
            : '');
      if (activeRsId !== _cachedAvailableClassDefsRs) {
        DND35_CLASS_DEFS = { ...DND35_BASE_CLASS_DEFS };
        _cachedAvailableClassDefs = null;
        _cachedAvailableClassDefsKey = '';
        _cachedAvailableClassDefsRs = activeRsId;
      }
      const srdLoaded = (typeof SrdCompendium !== 'undefined' && typeof SrdCompendium.getAllClasses === 'function')
        ? (SrdCompendium.getAllClasses()?.length || 0)
        : 0;
      const customLen = Array.isArray(character?.customClasses) ? character.customClasses.length : 0;
      const customEntriesLen = (character?.customEntries && typeof character.customEntries === 'object') ? Object.keys(character.customEntries).length : 0;
      const dbLen = Array.isArray(masterDb) ? masterDb.length : 0;
      const cacheKey = `${activeRsId}_${srdLoaded}_${window._srdCatalogVersion || 0}_${customLen}_${customEntriesLen}_${dbLen}_${window._customClassCacheVer || 0}`;
      if (!forceRefresh && _cachedAvailableClassDefs && _cachedAvailableClassDefsKey === cacheKey) {
        return _cachedAvailableClassDefs;
      }

      const normClass = (c, prev, fallbackName) => {
        if (typeof RuleEngine !== 'undefined' && typeof RuleEngine.normalizeV3ClassDef === 'function') {
          return RuleEngine.normalizeV3ClassDef(c, prev, fallbackName);
        }
        return Object.assign({}, prev || {}, c);
      };

      const all = {};
      Object.assign(all, DND35_BASE_CLASS_DEFS);
      const _engineClassCache = (typeof RuleEngine !== 'undefined' && typeof RuleEngine._getClassDefsCache === 'function')
        ? RuleEngine._getClassDefsCache(character)
        : null;
      if (_engineClassCache) {
        // RuleEngine.getClassDef also caches each class under its lower-case name; those lookup aliases are not classes.
        const engineKeys = Object.keys(_engineClassCache);
        const displayKeysLower = new Set(engineKeys.filter(k => k !== k.toLowerCase()).map(k => k.toLowerCase()));
        engineKeys.forEach(k => {
          if (k === k.toLowerCase() && displayKeysLower.has(k)) return;
          all[k] = Object.assign({}, _engineClassCache[k], all[k]);
        });
      }

      // Hydrate Canonical V3 Base & Prestige Classes from SrdCompendium (database/srd_classes_races.json)
      if (typeof SrdCompendium !== 'undefined' && typeof SrdCompendium.getAllClasses === 'function') {
        const srdClasses = SrdCompendium.getAllClasses() || [];
        srdClasses.forEach(c => {
          if (!c || !c.name) return;
          // Skip NPC classes in main PC Level-Up Wizard unless already present
          if (/\(npc\)/i.test(c.name) && !all[c.name]) return;
          all[c.name] = normClass(c, all[c.name] || {}, c.name);
        });
      }

      // Offline-only fallback for UA Variant Base Classes when SrdCompendium is not loaded (srdLoaded === 0)
      if (srdLoaded === 0 && all['Rogue'] && !all['Rogue (Adventurer Variant)']) {
        const baseRogue = all['Rogue'];
        const advFeatures = {};
        const bFeatLvls = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
        for (let lvl = 1; lvl <= 20; lvl++) {
          const rawList = Array.isArray(baseRogue.features?.[lvl]) ? baseRogue.features[lvl] : [];
          const filtered = rawList
            .filter(f => !/sneak\s*attack/i.test(typeof f === 'string' ? f : (f?.name || '')))
            .map(f => typeof f === 'string' ? { name: f, category: 'Special Ability', type: 'Ex', summary: f } : Object.assign({}, f));
          if (bFeatLvls.includes(lvl)) {
            filtered.unshift({
              name: 'Fighter Bonus Feat',
              category: 'Bonus Feat',
              type: 'Ex',
              summary: 'Select a Fighter Bonus Feat (in place of Sneak Attack, Unearthed Arcana p.58)'
            });
          }
          if (filtered.length > 0) advFeatures[lvl] = filtered;
        }
        all['Rogue (Adventurer Variant)'] = Object.assign({}, baseRogue, {
          id: 'cls-rogue-adventurer-variant',
          name: 'Rogue (Adventurer Variant)',
          features: advFeatures,
          bonusFeatLevels: bFeatLvls,
          replaces: ['cab-sneak-attack'],
          variantOf: 'Rogue',
          role: 'Variant Base Class • Martial Feat Rogue (Trades Sneak Attack for Fighter Bonus Feats)',
          source: 'Unearthed Arcana p.58',
          description: 'Martial / Adventurer Rogue variant (Unearthed Arcana p. 58). Gives up Sneak Attack progression (+1d6 at 1st, 3rd, 5th..19th level) to gain a Fighter Bonus Feat at each of those levels (1st, 3rd, 5th, 7th, 9th, 11th, 13th, 15th, 17th, and 19th), while retaining d6 HD, 8+INT skill points, Trapfinding, Evasion, Uncanny Dodge, and Rogue Special Abilities.',
          type: 'Base Class',
          isPrestige: false
        });
      }

      if (srdLoaded === 0 && all['Fighter'] && !all['Fighter (Thug Variant)']) {
        const baseFighter = all['Fighter'];
        const thugFeatures = {};
        for (let lvl = 2; lvl <= 20; lvl += 2) {
          thugFeatures[lvl] = [{ name: 'Fighter Bonus Feat', category: 'Bonus Feat', type: 'Ex', summary: 'Bonus combat feat from Fighter bonus feat list' }];
        }
        all['Fighter (Thug Variant)'] = Object.assign({}, baseFighter, {
          id: 'cls_fighter_thug_ua',
          name: 'Fighter (Thug Variant)',
          skills: 4,
          classSkills: Array.from(new Set([...(baseFighter.classSkills || []), 'bluff', 'gather_information', 'knowledge_local', 'sleight_of_hand'])),
          features: thugFeatures,
          bonusFeatLevels: [2, 4, 6, 8, 10, 12, 14, 16, 18, 20],
          role: 'Variant Base Class • Urban Brawler (4+INT Skills, Urban Class Skills)',
          source: 'Unearthed Arcana p.51',
          description: 'Thug Fighter variant (Unearthed Arcana p. 51). Gains 4+INT skill points per level and adds Bluff, Gather Information, Knowledge (local), and Sleight of Hand as class skills, trading away heavy armor/shield proficiency and the 1st-level Fighter bonus feat.',
          type: 'Base Class',
          isPrestige: false
        });
      }

      if (srdLoaded === 0 && all['Cleric'] && !all['Cleric (Cloistered Cleric)']) {
        const baseCleric = all['Cleric'];
        const cloisteredFeatures = JSON.parse(JSON.stringify(baseCleric.features || {}));
        if (!Array.isArray(cloisteredFeatures[1])) cloisteredFeatures[1] = [];
        cloisteredFeatures[1].push(
          { name: 'Lore (Ex)', category: 'Special Ability', type: 'Ex', summary: 'Functions like Bardic Knowledge (Cleric level + INT modifier)' },
          { name: 'Bonus Domain: Knowledge', category: 'Special Ability', type: 'Ex', summary: 'Gains the Knowledge domain as a bonus third Cleric domain' }
        );
        all['Cleric (Cloistered Cleric)'] = Object.assign({}, baseCleric, {
          id: 'cls_cleric_cloistered_ua',
          name: 'Cleric (Cloistered Cleric)',
          hd: 6,
          bab: 0.5,
          skills: 6,
          features: cloisteredFeatures,
          role: 'Variant Base Class • Divine Scholar (d6 HD, 6+INT Skills, Lore & Bonus Knowledge Domain)',
          source: 'Unearthed Arcana p.50',
          description: 'Cloistered Cleric variant (Unearthed Arcana p. 50). Uses d6 Hit Die and Poor BAB (1/2), but gains 6+INT skill points per level, all Knowledge skills as class skills, the Lore ability (as Bardic Knowledge), and the Knowledge domain as a bonus third domain.',
          type: 'Base Class',
          isPrestige: false
        });
      }

      // Auto-purge any bogus placeholder classes ("Non-Existent Class", "Unknown", "Null") from character.customClasses & masterDb
      const isBogusClassName = (n) => !n || /^(null|none|unknown|non-existent|nonexistent|invalid|n\/a)/i.test(String(n).trim());
      if (Array.isArray(character?.customClasses)) {
        character.customClasses = character.customClasses.filter(c => c && !isBogusClassName(c.name));
        character.customClasses.forEach(c => {
          if (c && c.name) {
            const baseExisting = all[c.name] || {};
            const mergedFeatures = Object.assign({}, baseExisting.features || {});
            if (c.features && typeof c.features === 'object') {
              Object.entries(c.features).forEach(([k, v]) => {
                if (Array.isArray(v) && v.length > 0) mergedFeatures[k] = v;
              });
            }
            all[c.name] = {
              hd: Number(c.hd) || baseExisting.hd || 8,
              bab: Number(c.bab) || baseExisting.bab || 0.75,
              fort: c.fort || baseExisting.fort || 'poor',
              ref: c.ref || baseExisting.ref || 'poor',
              will: c.will || baseExisting.will || 'poor',
              skills: Number(c.skills) || baseExisting.skills || 2,
              maxLevel: Number(c.maxLevel) || baseExisting.maxLevel || (c.type === 'Prestige Class' ? 10 : 20),
              classSkills: Array.isArray(c.classSkills) && c.classSkills.length > 0 ? c.classSkills : (baseExisting.classSkills || []),
              features: mergedFeatures,
              bonusFeatLevels: (Array.isArray(c.bonusFeatLevels) && c.bonusFeatLevels.length > 0) ? c.bonusFeatLevels : (baseExisting.bonusFeatLevels || []),
              bonusFeatContract: c.bonusFeatContract || baseExisting.bonusFeatContract || null,
              prerequisites: (Array.isArray(c.prerequisites) && c.prerequisites.length > 0) ? c.prerequisites : (baseExisting.prerequisites || []),
              description: c.description || c.desc || baseExisting.description || '',
              role: c.role || baseExisting.role || '',
              source: c.source || baseExisting.source || 'Custom / Variant',
              type: c.type || baseExisting.type || 'Custom Class',
              isCustom: !baseExisting.id
            };
          }
        });
      }

      if (Array.isArray(masterDb)) {
        for (let i = masterDb.length - 1; i >= 0; i--) {
          const m = masterDb[i];
          if (m && (m.blueprint === 'class' || m.type === 'Class' || m.category === 'Class' || m.type === 'Prestige Class') && isBogusClassName(m.name)) {
            masterDb.splice(i, 1);
          }
        }
        masterDb.filter(m => m && (m.blueprint === 'class' || m.type === 'Class' || m.category === 'Class' || m.type === 'Prestige Class') && !isBogusClassName(m.name)).forEach(c => {
          if (c && c.name) {
            const isSnap = Boolean(c._snapshot) && c.type === 'Class';
            if (isSnap && all[c.name]) return;
            const existing = all[c.name] || null;
            if (!existing || c._crafterOverride || c.blueprint === 'class') {
              all[c.name] = Object.assign(normClass(c, existing || {}, c.name), {
                isCustom: !isSnap,
              });
            }
          }
        });
      }

      // Overlay character-scoped Rule Crafter V3 Class overrides (`character.customEntries`)
      if (character && character.customEntries && typeof character.customEntries === 'object' && !Array.isArray(character.customEntries)) {
        Object.values(character.customEntries).forEach(ce => {
          if (!ce || isBogusClassName(ce.name)) return;
          if (ce.blueprint === 'class' || ce.type === 'Class' || ce.type === 'Prestige Class' || String(ce.id || '').startsWith('cls-')) {
            const matchKey = all[ce.name]
              ? ce.name
              : (Object.keys(all).find(k => all[k] && ce.id && all[k].id === ce.id) || ce.name);
            const normalized = normClass(ce, all[matchKey] || {}, ce.name);
            normalized.isCustom = true;
            all[ce.name] = normalized;
          }
        });
      }

      Object.keys(all).forEach(k => {
        if (all[k] && typeof all[k] === 'object') {
          all[k]._v2Hydrated = true;
        }
      });

      Object.assign(DND35_CLASS_DEFS, all);
      const _assignClassCache = (typeof RuleEngine !== 'undefined' && typeof RuleEngine._getClassDefsCache === 'function')
        ? RuleEngine._getClassDefsCache(character)
        : null;
      if (_assignClassCache) {
        Object.assign(_assignClassCache, all);
      }

      _cachedAvailableClassDefs = all;
      _cachedAvailableClassDefsKey = cacheKey;

      return all;
    }

    function syncCustomClassesToRuleEngine() {
      window._customClassCacheVer = (window._customClassCacheVer || 0) + 1;
      const all = getAvailableClassDefs(true);
      Object.assign(DND35_CLASS_DEFS, all);
      const _assignClassCache = (typeof RuleEngine !== 'undefined' && typeof RuleEngine._getClassDefsCache === 'function')
        ? RuleEngine._getClassDefsCache(character)
        : null;
      if (_assignClassCache) {
        Object.assign(_assignClassCache, all);
      }
    }

    function populateLevelUpClassSelect(selectedClass = null) {
      const select = document.getElementById('lvlup-class-select');
      if (!select) return;

      if (typeof ensureClassSplatChunks === 'function') ensureClassSplatChunks();
      const allDefs = getAvailableClassDefs();
      const defaultClass = (character.classes?.split(' ')[0]) || (character.levelProgression?.[0]?.className) || 'Fighter';
      let currentVal = selectedClass || select.value || defaultClass;

      const isClassAtCap = (name) => {
        if (!name || typeof getPickerClassLevelCap !== 'function') return false;
        const matchKey = allDefs[name]
          ? name
          : Object.keys(allDefs).find(k => k.toLowerCase() === String(name).toLowerCase());
        return Boolean(matchKey && getPickerClassLevelCap(matchKey, allDefs[matchKey]).atCap);
      };

      if (isClassAtCap(currentVal)) {
        const progRows = Array.isArray(character?.levelProgression) ? character.levelProgression : [];
        let fallbackClass = '';
        for (let i = progRows.length - 1; i >= 0; i--) {
          const rowCls = progRows[i]?.className;
          if (rowCls && !isClassAtCap(rowCls)) {
            fallbackClass = rowCls;
            break;
          }
        }
        if (!fallbackClass) {
          fallbackClass = (!isClassAtCap('Fighter') && allDefs['Fighter'])
            ? 'Fighter'
            : (Object.keys(allDefs).sort((a, b) => a.localeCompare(b)).find(k => allDefs[k]?.type !== 'Prestige Class' && !isClassAtCap(k))
              || Object.keys(allDefs).sort((a, b) => a.localeCompare(b)).find(k => !isClassAtCap(k))
              || '');
        }
        currentVal = fallbackClass;
      }

      select.innerHTML = '';

      const baseGroup = document.createElement('optgroup');
      baseGroup.label = "Base Classes";

      const prestigeGroup = document.createElement('optgroup');
      prestigeGroup.label = "Prestige Classes";

      const customGroup = document.createElement('optgroup');
      customGroup.label = "Custom & Splatbook Classes (Master DB)";

      Object.keys(allDefs).sort((a, b) => a.localeCompare(b)).forEach(cName => {
        const def = allDefs[cName];
        if (typeof isClassHiddenByEdition === 'function' && isClassHiddenByEdition(cName, def) && cName.toLowerCase() !== String(currentVal).toLowerCase()) return;
        const opt = document.createElement('option');
        opt.value = cName;

        const hdText = `d${def.hd} HD`;
        const babText = def.bab === 1.0 ? 'Full BAB (+1)' : (def.bab === 0.75 ? '3/4 BAB' : '1/2 BAB');
        const goodSaves = [];
        if (def.fort === 'good') goodSaves.push('Fort');
        if (def.ref === 'good') goodSaves.push('Ref');
        if (def.will === 'good') goodSaves.push('Will');
        const saveText = goodSaves.length === 3 ? 'All Good Saves' : (goodSaves.length > 0 ? `Good: ${goodSaves.join('/')}` : 'Poor Saves');
        const skillText = `${def.skills || 2}+INT Skills`;

        opt.textContent = `${cName} (${hdText} • ${babText} • ${saveText} • ${skillText})`;

        const atCap = typeof getPickerClassLevelCap === 'function' && getPickerClassLevelCap(cName, def).atCap;
        if (atCap) {
          opt.disabled = true;
        } else if (currentVal && cName.toLowerCase() === currentVal.toLowerCase()) {
          opt.selected = true;
        }

        if (def.isCustom) {
          customGroup.appendChild(opt);
        } else if (def.type === 'Prestige Class') {
          prestigeGroup.appendChild(opt);
        } else {
          baseGroup.appendChild(opt);
        }
      });

      select.appendChild(baseGroup);
      if (prestigeGroup.children.length > 0) {
        select.appendChild(prestigeGroup);
      }
      if (customGroup.children.length > 0) {
        select.appendChild(customGroup);
      }
    }

    let _customClassClonedSkills = [];
    let _editingClassMasterDbIndex = -1;
    function deleteCustomClass(className) {
      const clean = String(className || '').trim().toLowerCase();
      if (!clean) return;
      if (Array.isArray(character?.customClasses)) {
        character.customClasses = character.customClasses.filter(c => (c?.name || '').toLowerCase() !== clean);
      }
      if (Array.isArray(masterDb)) {
        for (let i = masterDb.length - 1; i >= 0; i--) {
          const m = masterDb[i];
          if (m && (m.name || '').toLowerCase() === clean && (m.type === 'Class' || m.category === 'Class' || m.type === 'Prestige Class' || m.type === 'Base Class')) {
            masterDb.splice(i, 1);
          }
        }
      }
      if (typeof DND35_CLASS_DEFS !== 'undefined') delete DND35_CLASS_DEFS[className];
      const _delClassCache = (typeof RuleEngine !== 'undefined' && typeof RuleEngine._getClassDefsCache === 'function')
        ? RuleEngine._getClassDefsCache(character)
        : null;
      if (_delClassCache) delete _delClassCache[className];
      syncCustomClassesToRuleEngine();
      saveStateToStorage(true);
      populateLevelUpClassSelect();
      if (window.RuleMaster && typeof window.RuleMaster.renderTable === 'function') {
        window.RuleMaster.renderTable();
      }
      if (typeof showToast === 'function') {
        showToast(`🗑️ Deleted custom class "${className}".`, 'info');
      }
    }
    window.deleteCustomClass = deleteCustomClass;

    // Feat Detail Popover Modal & Pin Synchronization
    let currentFeatSourceLevelIndex = null;
    let currentFeatSourceType = 'feat'; // 'feat' or 'ability'
    let activeQuickLevelIndex = null;
    let isFeatPickerForQuickLevel = false;
    window.currentViewedFeatItem = null;

    // ====================================================
    // D&D 3.5e RAW Mundane Base Weapon Filter & Resolver (PHB p.102 & p.113)
    // Feats like Weapon Focus, Improved Critical, and Weapon Proficiency apply ONLY
    // to base weapon types, never specific magic weapons, relics, or (+1..+4) bow variants.
    // ====================================================
    function isBaseMundaneWeaponEntry(w) {
      if (!w) return false;
      if (typeof w === 'string') {
        const s = w.trim();
        if (!s) return false;
        if (/\[relic\]/i.test(s)) return false;
        if (/\(\+\d+\)/.test(s)) return false;
        if (/^\+\d+/.test(s)) return false;
        if (/^(bow of |chain of |chromatic rod|crystal echoblade|cudgel that never|axe of |mace of |sword of |staff of |rod of |dagger of )/i.test(s)) {
          return false;
        }
        return true;
      }
      const name = String(w.name || '').trim();
      if (!name) return false;
      if (/\[relic\]/i.test(name)) return false;
      if (w.isRelic || w.relic) return false;
      if (/\(\+\d+\)/.test(name)) return false;
      if (/^\+\d+/.test(name)) return false;
      if (w.enhancementBonus && Number(w.enhancementBonus) > 0) return false;
      if (w.isMagic === true || w.magic === true) return false;
      if (w.baseItemId && String(w.baseItemId).trim() !== '' && w.baseItemId !== w.id) return false;
      const cat = String(w.category || '').toLowerCase().trim();
      const subcat = String(w.subcategory || '').toLowerCase().trim();
      if (cat === 'specific weapon' || cat === 'specific magic weapon' || cat === 'wondrous' || cat === 'relic' || cat === 'artifact') return false;
      if (subcat === 'specific weapon' || subcat === 'relic' || subcat === 'artifact') return false;
      if (typeof w.cost === 'number' && w.cost >= 1000) return false;
      return true;
    }
    window.isBaseMundaneWeaponEntry = isBaseMundaneWeaponEntry;

    function resolveBaseWeaponName(w) {
      if (!w) return '';
      if (typeof w === 'string') w = { name: w };
      if (w.baseItemId && window.SrdCompendium && typeof window.SrdCompendium.getById === 'function') {
        const b = window.SrdCompendium.getById(w.baseItemId);
        if (b && b.name) return b.name;
      }
      if (w.baseItemId && typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        const b = masterDb.find(i => i.id === w.baseItemId);
        if (b && b.name) return b.name;
      }
      if (w.baseType) return w.baseType;
      if (w.baseWeapon) return w.baseWeapon;

      let s = String(w.name || '').trim();
      if (!s) return '';
      s = s.replace(/\[.*?\]/g, '').trim();
      s = s.replace(/\(.*?\)/g, '').trim();
      s = s.replace(/^[↳\s*•\-]+/, '').trim();
      s = s.replace(/^\+\d+\s+/, '').trim();
      s = s.replace(/\s+\+\d+$/, '').trim();

      const knownBases = (typeof getSrdWeaponNames === 'function') ? getSrdWeaponNames() : [];
      if (knownBases.length > 0) {
        const lowerS = s.toLowerCase();
        const exact = knownBases.find(b => b.toLowerCase() === lowerS);
        if (exact) return exact;
        const sortedBases = [...knownBases].sort((a, b) => b.length - a.length);
        for (const base of sortedBases) {
          const lowerBase = base.toLowerCase();
          if (lowerS.endsWith(lowerBase) || lowerS === lowerBase) return base;
        }
      }
      s = s.replace(/^(masterwork|mwk|adamantine|mithral|cold iron|alchemical silver|silver|darkwood|keen|flaming|frost|shock|ghost touch|holy|unholy|vicious|speed|defending|anarchic|axiomatic|disrupting|wounding|bane|throwing|returning|merciful|spell storing)\s+/i, '').trim();
      return s;
    }
    window.resolveBaseWeaponName = resolveBaseWeaponName;

    const DND35_RAW_SPECIAL_WEAPON_TARGETS = [
      'Unarmed Strike', 'Grapple', 'Ray',
      'Bite', 'Claw', 'Slam', 'Gore', 'Tail Slap', 'Wing', 'Tentacle', 'Talon', 'Sting'
    ];

    // D&D 3.5e Standard SRD Weapons Dynamic Helper (Sourced from window.SrdCompendium, customDb & masterDb)
    function getSrdWeaponNames(filterMode = 'all') {
      const set = new Set();
      const mode = String(filterMode || 'all').toLowerCase();
      if (mode === 'natural') {
        ['Unarmed Strike', 'Bite', 'Claw', 'Slam', 'Gore', 'Tail Slap', 'Wing', 'Tentacle', 'Talon', 'Sting'].forEach(n => set.add(n));
        return Array.from(set).sort((a, b) => a.localeCompare(b));
      }
      if (mode === 'crossbow') {
        ['Hand Crossbow', 'Light Crossbow', 'Heavy Crossbow', 'Repeating Light Crossbow', 'Repeating Heavy Crossbow'].forEach(n => set.add(n));
      }
      if (mode === 'all') {
        DND35_RAW_SPECIAL_WEAPON_TARGETS.forEach(n => set.add(n));
      }
      const addWeaponEntry = (w) => {
        if (!w || !isBaseMundaneWeaponEntry(w)) return;
        const cat = String(w.weapon?.category || w.category || '').toLowerCase();
        const sub = String(w.subcategory || w.proficiency || w.weaponType || '').toLowerCase();
        const nm = String(w.name || '').replace(/^[↳\s*•\-]+/, '').replace(/\[.*?\]/g, '').replace(/\(.*?\)/g, '').trim();
        if (!nm) return;
        if (mode === 'exotic' && !(cat === 'exotic' || sub.includes('exotic'))) return;
        if (mode === 'martial' && !(cat === 'martial' || sub.includes('martial'))) return;
        if (mode === 'crossbow' && !/crossbow/i.test(nm)) return;
        set.add(nm);
      };
      const weapons = (window.SrdCompendium && typeof window.SrdCompendium.getByType === 'function')
        ? window.SrdCompendium.getByType('Weapon')
        : [];
      weapons.forEach(addWeaponEntry);
      if (typeof character !== 'undefined' && Array.isArray(character?.customDb)) {
        character.customDb.filter(i => i && (i.type === 'Weapon' || i.category === 'Weapon')).forEach(addWeaponEntry);
      }
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        masterDb.filter(i => i && (i.type === 'Weapon' || i.category === 'Weapon')).forEach(addWeaponEntry);
      }
      if (mode === 'exotic' && set.size === 0) {
        ['Bastard Sword', 'Dwarven Waraxe', 'Spiked Chain', 'Whip', 'Dire Flail', 'Two-Bladed Sword', 'Orc Double Axe', 'Gnome Hooked Hammer', 'Dwarven Urgrosh', 'Hand Crossbow', 'Repeating Light Crossbow', 'Repeating Heavy Crossbow', 'Bolas', 'Net', 'Shuriken', 'Kama', 'Kukri', 'Nunchaku', 'Sai', 'Siangham'].forEach(n => set.add(n));
      }
      if (mode === 'martial' && set.size === 0) {
        ['Battleaxe', 'Falchion', 'Flail', 'Glaive', 'Greataxe', 'Greatclub', 'Greatsword', 'Guisarme', 'Halberd', 'Handaxe', 'Heavy Flail', 'Heavy Pick', 'Lance', 'Light Hammer', 'Light Pick', 'Longbow', 'Longspear', 'Longsword', 'Ranseur', 'Rapier', 'Scimitar', 'Scythe', 'Short Sword', 'Shortbow', 'Trident', 'Warhammer'].forEach(n => set.add(n));
      }
      return Array.from(set).sort((a, b) => a.localeCompare(b));
    }
    window.getSrdWeaponNames = getSrdWeaponNames;

    function ensureSrdChoiceChunksLoaded(types, onArrived) {
      if (typeof window === 'undefined' || !window.SrdCompendium || typeof window.SrdCompendium.ensureTypesLoaded !== 'function') return;
      window.SrdCompendium.ensureTypesLoaded(types).then((arrived) => {
        if (arrived && arrived.length > 0 && typeof onArrived === 'function') {
          onArrived(arrived);
        }
      }).catch(() => {});
    }
    if (typeof UI === 'object' && UI) UI.ensureSrdChoiceChunksLoaded = ensureSrdChoiceChunksLoaded;

    const DND35_SPELL_SCHOOLS = [
      "Abjuration", "Conjuration", "Divination", "Enchantment", 
      "Evocation", "Illusion", "Necromancy", "Transmutation"
    ];
    const DND35_ENERGY_TYPES = ["Acid", "Cold", "Electricity", "Fire", "Sonic"];
    const DND35_ABILITY_KEYS = ["STR", "DEX", "CON", "INT", "WIS", "CHA"];
    const DND35_SHIELD_TYPES = ["Buckler", "Light Wooden Shield", "Light Steel Shield", "Heavy Wooden Shield", "Heavy Steel Shield", "Tower Shield"];
    const DND35_ARMOR_TYPES = ["Breastplate", "Chainmail", "Hide", "Scale Mail", "Splint Mail", "Banded Mail", "Half-Plate", "Full Plate"];

    function lookupChoiceSourceEntry(rawNameOrEntry) {
      if (rawNameOrEntry && typeof rawNameOrEntry === 'object') return rawNameOrEntry;
      const raw = String(rawNameOrEntry || '').replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/, '').trim();
      if (!raw) return null;
      const base = raw.replace(/\(.*?\)/g, '').trim();
      const rawLow = raw.toLowerCase();
      const baseLow = base.toLowerCase();
      if (window.SrdCompendium && typeof window.SrdCompendium.getByName === 'function') {
        const hit = window.SrdCompendium.getByName(base, 'Feat')
          || window.SrdCompendium.getByName(base, 'Trait')
          || window.SrdCompendium.getByName(base, 'Flaw')
          || window.SrdCompendium.getByName(base)
          || window.SrdCompendium.getByName(raw);
        if (hit) return hit;
      }
      if (typeof getCombinedFeatCatalog === 'function') {
        const cat = getCombinedFeatCatalog(true);
        const fHit = cat.find(f => f && ((f.name || '').toLowerCase().trim() === baseLow || (f.name || '').toLowerCase().trim() === rawLow));
        if (fHit) return fHit;
      }
      if (typeof findTraitOptionByName === 'function') {
        const tHit = findTraitOptionByName(base) || findTraitOptionByName(raw);
        if (tHit) return tHit;
      }
      const pools = [
        ...(typeof character !== 'undefined' && Array.isArray(character?.customDb) ? character.customDb : []),
        ...(typeof masterDb !== 'undefined' && Array.isArray(masterDb) ? masterDb : [])
      ];
      return pools.find(m => m && ((m.name || '').toLowerCase().trim() === baseLow || (m.name || '').toLowerCase().trim() === rawLow)) || null;
    }

    function resolveV3ChoiceConfig(featTitleOrEntry, fallbackCurrentTarget = '') {
      const entryObj = (featTitleOrEntry && typeof featTitleOrEntry === 'object') ? featTitleOrEntry : null;
      const rawTitle = String(entryObj ? (entryObj.name || '') : (featTitleOrEntry || ''))
        .replace(/^[🌟🎖️⚔️⚠️🔮💪🧬✨⚜️\s]+(\[.*?\])?\s*/, '')
        .trim();
      if (!rawTitle) return null;

      const parenMatch = rawTitle.match(/\(([^)]+)\)\s*$/);
      const extractedParen = (parenMatch && parenMatch[1] && !/^(?:ex|su|sp|na|3\.0e|no weapon.*|no spell.*|not set|none)$/i.test(parenMatch[1].trim()))
        ? parenMatch[1].trim()
        : '';
      const baseName = rawTitle
        .replace(/\s*\((?:no weapon selected|no weapon set|no spell school selected|not set|none)\)\s*$/i, '')
        .replace(/\(([^)]+)\)\s*$/, (m, g1) => /^(?:ex|su|sp|na|3\.0e)$/i.test(g1.trim()) ? m : '')
        .trim();
      const lower = baseName.toLowerCase();
      const srcEntry = entryObj || lookupChoiceSourceEntry(baseName);
      const chDef = (srcEntry && Array.isArray(srcEntry.choices) && srcEntry.choices.length > 0) ? srcEntry.choices[0] : null;
      const chId = String(chDef?.id || '').toLowerCase();
      const chKey = String(chDef?.key || '').toLowerCase();
      const currentTarget = extractedParen
        || (entryObj && (entryObj.chosenOption || entryObj.choice || entryObj.targetWeapon || ''))
        || fallbackCurrentTarget
        || '';

      const collectSkillOptions = (specCraftKnowProfOnly = false) => {
        const skSet = new Set();
        if (typeof character !== 'undefined' && Array.isArray(character?.skills)) {
          character.skills.forEach(sk => {
            const nm = String(sk?.name || '').trim();
            if (!nm) return;
            if (specCraftKnowProfOnly && !/^(craft|knowledge|profession)\b/i.test(nm)) return;
            skSet.add(nm);
          });
        }
        (Array.isArray(chDef?.options) ? chDef.options : []).forEach(o => {
          const nm = String(o || '').trim();
          if (!nm) return;
          if (specCraftKnowProfOnly && !/^(craft|knowledge|profession)\b/i.test(nm)) return;
          skSet.add(nm);
        });
        if (skSet.size === 0) {
          const _spSkRs = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getActiveRuleset === 'function')
            ? RuleEngine.getActiveRuleset(character, { allowNull: true })
            : null;
          const fallbackSkills = (_spSkRs && Array.isArray(_spSkRs.skills)) ? _spSkRs.skills.map(s => s[0]) : [];
          fallbackSkills
            .filter(nm => !specCraftKnowProfOnly || /^(craft|knowledge|profession)\b/i.test(nm))
            .forEach(nm => skSet.add(nm));
        }
        return Array.from(skSet).sort((a, b) => a.localeCompare(b));
      };

      // 1. Weapon-targeted feats (Exotic / Martial / Crossbow / Natural / All Base Weapons)
      if (/^exotic weapon proficiency$/i.test(lower) || chId === 'ch-exotic-weapon') {
        return {
          baseName, currentTarget, kind: 'weapon', weaponMode: 'exotic', isSpotlightWeapon: true,
          icon: '🗡️', label: 'Exotic Weapon', title: 'Spotlight: Select Exotic Weapon',
          placeholder: '-- Select an Exotic Weapon --',
          helpText: 'Eliminates the -4 nonproficiency penalty when wielding this exotic weapon.',
          options: getSrdWeaponNames('exotic')
        };
      }
      if (/^martial weapon proficiency$/i.test(lower) || chId === 'ch-martial-weapon') {
        return {
          baseName, currentTarget, kind: 'weapon', weaponMode: 'martial', isSpotlightWeapon: true,
          icon: '⚔️', label: 'Martial Weapon', title: 'Spotlight: Select Martial Weapon',
          placeholder: '-- Select a Martial Weapon --',
          helpText: 'Eliminates the -4 nonproficiency penalty when wielding this martial weapon.',
          options: getSrdWeaponNames('martial')
        };
      }
      if (/^rapid reload$/i.test(lower) || chId === 'ch-crossbow') {
        return {
          baseName, currentTarget, kind: 'weapon', weaponMode: 'crossbow', isSpotlightWeapon: true,
          icon: '🏹', label: 'Crossbow Type', title: 'Spotlight: Select Crossbow Type',
          placeholder: '-- Select a Crossbow --',
          helpText: 'Reduces reload time for the selected type of crossbow.',
          options: getSrdWeaponNames('crossbow')
        };
      }
      if (/^improved natural attack$/i.test(lower) || chId === 'ch-natural-weapon') {
        return {
          baseName, currentTarget, kind: 'weapon', weaponMode: 'natural', isSpotlightWeapon: true,
          icon: '🐾', label: 'Natural Weapon', title: 'Spotlight: Select Natural Weapon',
          placeholder: '-- Select a Natural Weapon --',
          helpText: 'Increases the damage dice of the selected natural weapon by one size step.',
          options: getSrdWeaponNames('natural')
        };
      }
      if (/^(weapon focus|greater weapon focus|epic weapon focus|weapon specialization|greater weapon specialization|epic weapon specialization|chosen weapon specialization|improved critical|power critical|weapon supremacy)$/i.test(lower) || chId === 'ch-weapon' || chKey === 'weapon') {
        return {
          baseName, currentTarget, kind: 'weapon', weaponMode: 'all', isSpotlightWeapon: true,
          icon: '⚔️', label: 'Target Weapon', title: 'Spotlight: Select Target Weapon',
          placeholder: '-- Select a Weapon --',
          helpText: 'Rule Engine automatically applies the feat bonus when wielding this weapon.',
          options: getSrdWeaponNames('all')
        };
      }

      // 2. Spell School feats & traits (`Spell Focus`, `Greater Spell Focus`, `Epic Spell Focus`, `Spellgifted`)
      if (/^(spell focus|greater spell focus|epic spell focus|spellgifted)$/i.test(lower) || chId === 'ch-school' || chKey === 'school') {
        return {
          baseName, currentTarget, kind: 'spell_school', isSpotlightWeapon: false,
          icon: '🔮', label: 'Spell School', title: 'Select Target Spell School',
          placeholder: '-- Select a Spell School --',
          helpText: 'Applies the school-specific DC or Caster Level modifier when casting spells of this school.',
          options: (Array.isArray(chDef?.options) && chDef.options.length > 0) ? chDef.options.slice() : DND35_SPELL_SCHOOLS.slice()
        };
      }

      // 3. Craft/Knowledge/Profession Specialized trait (`ch-spec-skill`) & General Skill feats/traits (`Skill Focus`, `Illiterate`, `Inattentive`)
      if (/^specialized$/i.test(lower) || chId === 'ch-spec-skill') {
        return {
          baseName, currentTarget, kind: 'skill', isSpotlightWeapon: false,
          icon: '🎯', label: 'Specialized Skill', title: 'Select Craft, Knowledge, or Profession Skill',
          placeholder: '-- Select a Specialized Skill --',
          helpText: 'Applies the trait bonus to the chosen Craft, Knowledge, or Profession skill.',
          options: collectSkillOptions(true)
        };
      }
      if (/^(skill focus|epic skill focus|illiterate|inattentive)$/i.test(lower) || chId === 'ch-skill' || chKey === 'skill') {
        return {
          baseName, currentTarget, kind: 'skill', isSpotlightWeapon: false,
          icon: '🎯', label: 'Target Skill', title: 'Select Target Skill',
          placeholder: '-- Select a Skill --',
          helpText: 'Rule Engine automatically applies the skill bonus to checks with the selected skill.',
          options: collectSkillOptions(false)
        };
      }

      // 4. Energy Type feats (`Energy Resistance`, `Energy Substitution`, `Privileged Energy`)
      if (/^(energy resistance|energy substitution|privileged energy)$/i.test(lower) || chId === 'ch-energy' || chKey === 'energy') {
        return {
          baseName, currentTarget, kind: 'energy', isSpotlightWeapon: false,
          icon: '⚡', label: 'Energy Type', title: 'Select Energy Type',
          placeholder: '-- Select an Energy Type --',
          helpText: 'Applies resistance or metamagic energy substitution for the chosen energy type.',
          options: (Array.isArray(chDef?.options) && chDef.options.length > 0) ? chDef.options.slice() : DND35_ENERGY_TYPES.slice()
        };
      }

      // 5. Ability Score flaws & feats (`Pathetic`, etc.)
      if (/^pathetic$/i.test(lower) || chId === 'ch-ability' || chKey === 'ability') {
        return {
          baseName, currentTarget, kind: 'ability', isSpotlightWeapon: false,
          icon: '🧬', label: 'Ability Score', title: 'Select Target Ability Score',
          placeholder: '-- Select an Ability Score --',
          helpText: 'Applies the modifier directly to the chosen ability score.',
          options: (Array.isArray(chDef?.options) && chDef.options.length > 0) ? chDef.options.slice() : DND35_ABILITY_KEYS.slice()
        };
      }

      // 6. Shield Type (`Shield Specialization`)
      if (/^shield specialization$/i.test(lower) || chId === 'ch-shield-type' || chKey === 'shieldtype') {
        const shSet = new Set(Array.isArray(chDef?.options) && chDef.options.length > 0 ? chDef.options : DND35_SHIELD_TYPES);
        if (window.SrdCompendium && typeof window.SrdCompendium.getByType === 'function') {
          window.SrdCompendium.getByType('Shield').forEach(sh => {
            if (sh && sh.name && !sh.enhancementBonus && !sh.isMagic && !/^mi-|-mic-/i.test(sh.id || '')) shSet.add(sh.name);
          });
        }
        return {
          baseName, currentTarget, kind: 'shield', isSpotlightWeapon: false,
          icon: '🛡️', label: 'Shield Type', title: 'Select Target Shield Type',
          placeholder: '-- Select a Shield Type --',
          helpText: 'Grants +1 Shield AC bonus when wielding the chosen type of shield.',
          options: Array.from(shSet)
        };
      }

      // 7. Armor Type (`Armor Specialization`)
      if (/^armor specialization$/i.test(lower) || chId === 'ch-armor' || chKey === 'armortype') {
        const armSet = new Set(Array.isArray(chDef?.options) && chDef.options.length > 0 ? chDef.options : DND35_ARMOR_TYPES);
        if (window.SrdCompendium && typeof window.SrdCompendium.getByType === 'function') {
          window.SrdCompendium.getByType('Armor').forEach(ar => {
            const aCat = String(ar?.armor?.armorType || ar?.category || '').toLowerCase();
            if (ar && ar.name && (aCat.includes('medium') || aCat.includes('heavy')) && !ar.enhancementBonus && !ar.isMagic && !/^mi-|-mic-/i.test(ar.id || '')) {
              armSet.add(ar.name);
            }
          });
        }
        return {
          baseName, currentTarget, kind: 'armor', isSpotlightWeapon: false,
          icon: '🛡️', label: 'Armor Type', title: 'Select Medium or Heavy Armor Type',
          placeholder: '-- Select an Armor Type --',
          helpText: 'Grants DR 2/- while wearing the chosen type of medium or heavy armor.',
          options: Array.from(armSet)
        };
      }

      // 8. Generic V3 `choices[]` contract (any custom Rule Crafter / Compendium entry with `choices[0].options`)
      if (chDef && Array.isArray(chDef.options) && chDef.options.length > 0) {
        const lbl = chDef.label || 'Chosen Option';
        return {
          baseName, currentTarget, kind: 'generic', isSpotlightWeapon: false,
          icon: '✨', label: lbl, title: `Select ${lbl}`,
          placeholder: `-- Select ${lbl} --`,
          helpText: 'Rule Engine applies this selection to @Choice blocks on this entry.',
          options: chDef.options.slice()
        };
      }

      return null;
    }
    if (typeof UI === 'object' && UI) UI.resolveV3ChoiceConfig = resolveV3ChoiceConfig;

    function rollAbilityTacticalDice(formula, label, mode = 'damage', actionType = '') {
      const cleanFormula = String(formula || '').trim();
      if (!cleanFormula) return;
      if (mode === 'damage' && typeof consumeActionEconomy === 'function') {
        consumeActionEconomy(actionType || 'standard', label || 'Ability Roll');
      }
      if (typeof parseAndRollDiceFormula !== 'function') {
        if (typeof executeStandardCustomFormula === 'function') executeStandardCustomFormula(cleanFormula);
        return;
      }
      const parsed = parseAndRollDiceFormula(cleanFormula);
      if (!parsed) return;

      const breakdownParts = parsed.diceGroups.map(g => `${g.notation}: [${g.rolls.join(', ')}]`);
      if (parsed.modifiers.length > 0) {
        const modSum = parsed.modifiers.reduce((a, b) => a + b, 0);
        if (modSum !== 0) breakdownParts.push(`${modSum >= 0 ? '+' : ''}${modSum}`);
      }
      const breakdownStr = breakdownParts.join(' • ');
      const rollTitle = label || `Ability Roll (${cleanFormula})`;
      const isRecharge = mode === 'recharge';
      const totalLabel = isRecharge ? `${parsed.grandTotal} ${parsed.grandTotal === 1 ? 'round' : 'rounds'}` : parsed.grandTotal;

      const dice3dList = [];
      parsed.diceGroups.forEach(g => {
        if ([4, 6, 8, 10, 12, 20, 100].includes(g.sides)) {
          g.rolls.forEach(r => {
            if (dice3dList.length < 6) dice3dList.push({ type: 'd' + g.sides, value: r });
          });
        }
      });

      const onDone = () => {
        if (typeof addDiceHistoryEntry === 'function') {
          addDiceHistoryEntry({
            title: rollTitle,
            formula: cleanFormula,
            breakdown: isRecharge ? `${breakdownStr} • Ready in ${totalLabel}` : breakdownStr,
            total: parsed.grandTotal,
            isCrit: false,
            critDamage: null,
            critInfo: isRecharge ? `• ⏳ Cooldown: ${totalLabel}` : ''
          });
        } else if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: isRecharge ? '⏳' : (typeof getFormulaDiceIconSvg === 'function' ? (getFormulaDiceIconSvg(cleanFormula, 'w-6 h-6 text-amber-400') || '⚔️') : '⚔️'),
            title: rollTitle,
            breakdown: isRecharge ? `${breakdownStr} • Ready in ${totalLabel}` : breakdownStr,
            total: totalLabel
          });
        }
      };

      if (window.Dice3D && typeof Dice3D.roll === 'function' && dice3dList.length > 0) {
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: isRecharge ? '⏳' : (typeof getFormulaDiceIconSvg === 'function' ? (getFormulaDiceIconSvg(cleanFormula, 'w-6 h-6 text-amber-400') || '⚔️') : '⚔️'),
            title: rollTitle,
            breakdown: `Rolling ${cleanFormula}...`,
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
    window.rollAbilityTacticalDice = rollAbilityTacticalDice;

    // =========================================================================
    // 5 SUBSYSTEM COCKPITS (Psionics, Incarnum, Pact Magic, Shadow, Truenaming)
    // =========================================================================
    const SUBSYSTEM_PICKER_META = {
      psionics: { srdType: 'Power', title: 'Psionic Powers Compendium', btnLabel: '+ Add Power', icon: '🧠', badgeClass: 'bg-cyan-950 text-cyan-300 border-cyan-700', borderClass: 'border-cyan-500/60' },
      incarnum: { srdType: 'Soulmeld', title: 'Incarnum Soulmelds Compendium', btnLabel: '+ Shape Soulmeld', icon: '💠', badgeClass: 'bg-emerald-950 text-emerald-300 border-emerald-700', borderClass: 'border-emerald-500/60' },
      pact: { srdType: 'Vestige', title: 'Tome of Magic Vestiges Compendium', btnLabel: '+ Bind Vestige', icon: '🕯️', badgeClass: 'bg-purple-950 text-purple-300 border-purple-700', borderClass: 'border-purple-500/60' },
      shadow: { srdType: 'Mystery', title: 'Shadow Magic Mysteries Compendium', btnLabel: '+ Learn Mystery', icon: '🌑', badgeClass: 'bg-indigo-950 text-indigo-300 border-indigo-700', borderClass: 'border-indigo-500/60' },
      truenaming: { srdType: 'Utterance', title: 'Truenaming Utterances Compendium', btnLabel: '+ Learn Utterance', icon: '📜', badgeClass: 'bg-teal-950 text-teal-300 border-teal-700', borderClass: 'border-teal-500/60' }
    };

    const CHAKRA_BIND_SLOTS = ['None', 'Crown', 'Feet', 'Hands', 'Arms', 'Brow', 'Shoulders', 'Throat', 'Waist', 'Heart', 'Soul', 'Totem'];

    function countClassLevelsMatching(char, keywords) {
      if (!char || !Array.isArray(keywords) || keywords.length === 0) return 0;
      let count = 0;
      if (Array.isArray(char.levelProgression) && char.levelProgression.length > 0) {
        char.levelProgression.filter(p => p && p.active !== false).forEach(p => {
          const cn = String(p.className || p.class || p.name || '').toLowerCase();
          if (keywords.some(k => cn.includes(k))) count += 1;
        });
      }
      if (count === 0 && Array.isArray(char.classes)) {
        char.classes.forEach(c => {
          const cn = String(typeof c === 'string' ? c : (c?.name || c?.className || '')).toLowerCase();
          if (keywords.some(k => cn.includes(k))) count += (typeof c === 'object' ? (Number(c.level) || 1) : 1);
        });
      }
      return count;
    }

    function getSkillTotalByName(char, targetName) {
      const target = String(targetName || '').toLowerCase();
      const skills = Array.isArray(char?.skills) ? char.skills : [];
      const row = skills.find(s => String(s?.name || '').toLowerCase() === target);
      if (!row) return 0;
      if (typeof row.total === 'number') return row.total;
      const ranks = Number(row.ranks) || 0;
      const misc = Number(row.misc) || 0;
      const statKey = String(row.stat || 'int').toLowerCase();
      const score = Number(char?.abilities?.[statKey]) || 10;
      const mod = Math.floor((score - 10) / 2);
      return ranks + mod + misc;
    }

    function getSubsystemSnapshot(discipline, char = character, sheet = null) {
      const s = sheet || getCharacterSheetSnapshot();
      const fromEngine = s?.subsystems?.[discipline];
      const totalLevel = (s?.subsystems && typeof s.subsystems.totalLevel === 'number')
        ? s.subsystems.totalLevel
        : computeLocalTotalLevel(char);
      const { featNames } = collectCharacterClassAndFeatNames(char);

      if (discipline === 'psionics') {
        const rawPsi = char?.psionics || {};
        const powers = Array.isArray(rawPsi.powers) ? rawPsi.powers : (Array.isArray(char?.powers) ? char.powers : []);
        const mlClassLvls = countClassLevelsMatching(char, SUBSYSTEM_CLASS_MAP.psionics);
        const hasTalentFeat = featNames.some(f => f.includes('wild talent') || f.includes('hidden talent') || f.includes('psionic talent'));
        const ml = fromEngine?.manifesterLevel ?? (mlClassLvls > 0 ? mlClassLvls : (hasTalentFeat ? 1 : 0));
        const ppTable = [0, 2, 6, 11, 17, 25, 35, 46, 58, 72, 88, 106, 126, 147, 170, 195, 221, 250, 280, 311, 343];
        const basePP = fromEngine?.basePP ?? (mlClassLvls > 0 ? (ppTable[Math.min(20, mlClassLvls)] || 0) : (hasTalentFeat ? 2 : 0));
        const intMod = Math.floor(((Number(char?.abilities?.int) || 10) - 10) / 2);
        const bonusPP = fromEngine?.bonusPP ?? (ml >= 1 && intMod > 0 ? Math.floor((intMod * ml) / 2) : 0);
        const maxPP = fromEngine?.maxPP ?? Math.max(Number(rawPsi.maxPP) || 0, basePP + bonusPP);
        const currentPP = rawPsi.currentPP !== undefined ? Math.max(0, Math.min(maxPP, Number(rawPsi.currentPP) || 0)) : (fromEngine?.currentPP ?? maxPP);
        return { manifesterLevel: ml, basePP, bonusPP, maxPP, currentPP, powers };
      }

      if (discipline === 'incarnum') {
        const rawInc = char?.incarnum || {};
        const soulmelds = Array.isArray(rawInc.soulmelds) ? rawInc.soulmelds : (Array.isArray(char?.soulmelds) ? char.soulmelds : []);
        const meldLvls = countClassLevelsMatching(char, SUBSYSTEM_CLASS_MAP.incarnum);
        const meldshaperLevel = fromEngine?.meldshaperLevel ?? meldLvls;
        const essentiaCapacity = fromEngine?.essentiaCapacity ?? (totalLevel >= 18 ? 4 : totalLevel >= 12 ? 3 : totalLevel >= 6 ? 2 : 1);
        const bonusEssentiaCount = featNames.filter(f => f.includes('bonus essentia')).length;
        const isAzurin = String(char?.race || '').toLowerCase().includes('azurin');
        const fallbackPool = meldLvls + (isAzurin ? 1 : 0) + (bonusEssentiaCount * (meldLvls > 0 ? 2 : 1));
        const essentiaPool = fromEngine?.essentiaPool ?? Math.max(Number(rawInc.essentiaPool) || 0, fallbackPool);
        const investedEssentia = fromEngine?.investedEssentia ?? soulmelds.reduce((sum, sm) => sum + (Number(sm?.investedEssentia) || 0), 0);
        const availableEssentia = fromEngine?.availableEssentia ?? Math.max(0, essentiaPool - investedEssentia);
        const maxSoulmelds = fromEngine?.maxSoulmelds ?? (meldLvls > 0 ? Math.min(9, 2 + Math.floor(meldLvls / 3)) : (featNames.filter(f => f.includes('shape soulmeld')).length));
        const openChakraCount = featNames.filter(f => f.includes('open least chakra') || f.includes('open lesser chakra') || f.includes('open greater chakra')).length;
        const maxChakraBinds = fromEngine?.maxChakraBinds ?? ((meldLvls >= 2 ? 1 + Math.floor((meldLvls - 2) / 4) : 0) + openChakraCount);
        return { meldshaperLevel, essentiaPool, essentiaCapacity, investedEssentia, availableEssentia, maxSoulmelds, maxChakraBinds, soulmelds };
      }

      if (discipline === 'pact') {
        const rawPact = char?.pactMagic || {};
        const vestiges = Array.isArray(rawPact.vestiges) ? rawPact.vestiges : (Array.isArray(char?.vestiges) ? char.vestiges : []);
        const binderLvls = countClassLevelsMatching(char, SUBSYSTEM_CLASS_MAP.pact);
        const hasBindFeat = featNames.some(f => f.includes('bind vestige'));
        const ebl = fromEngine?.effectiveBinderLevel ?? (binderLvls > 0 ? binderLvls : (hasBindFeat ? Math.max(1, Math.floor(totalLevel / 2)) : 0));
        const maxVestiges = fromEngine?.maxVestiges ?? (ebl >= 20 ? 4 : ebl >= 14 ? 3 : ebl >= 8 ? 2 : ((ebl >= 1 || hasBindFeat) ? 1 : 0));
        const maxVestigeLevel = fromEngine?.maxVestigeLevel ?? (ebl >= 17 ? 8 : ebl >= 15 ? 7 : ebl >= 12 ? 6 : ebl >= 10 ? 5 : ebl >= 7 ? 4 : ebl >= 5 ? 3 : ebl >= 3 ? 2 : (ebl >= 1 ? 1 : 0));
        return { binderLevel: binderLvls, effectiveBinderLevel: ebl, maxVestiges, maxVestigeLevel, vestiges };
      }

      if (discipline === 'shadow') {
        const rawShadow = char?.shadowMagic || {};
        const rawMysteries = Array.isArray(rawShadow.mysteries) ? rawShadow.mysteries : (Array.isArray(char?.mysteries) ? char.mysteries : []);
        const engineMysteries = Array.isArray(fromEngine?.mysteries) ? fromEngine.mysteries : [];
        const mysteries = rawMysteries.map((m, idx) => {
          const engM = engineMysteries[idx];
          if (!m || typeof m !== 'object' || !engM) return m;
          return Object.assign({}, m, {
            tier: engM.tier || m.tier,
            castType: engM.castType || m.castType || 'Spell',
            isAtWill: Boolean(engM.isAtWill),
            dailyMax: Number(engM.dailyMax ?? engM.usesPerDay ?? m.dailyMax) || 1
          });
        });
        const casterLevel = fromEngine?.casterLevel ?? countClassLevelsMatching(char, SUBSYSTEM_CLASS_MAP.shadow);
        return { casterLevel, mysteries };
      }

      if (discipline === 'truenaming') {
        const rawTn = char?.truenaming || {};
        const utterances = Array.isArray(rawTn.utterances) ? rawTn.utterances : (Array.isArray(char?.utterances) ? char.utterances : []);
        const truenamerLevel = fromEngine?.truenamerLevel ?? countClassLevelsMatching(char, SUBSYSTEM_CLASS_MAP.truenaming);
        const truespeakBonus = fromEngine?.truespeakBonus ?? getSkillTotalByName(char, 'Truespeak');
        return { truenamerLevel, truespeakBonus, utterances };
      }

      return {};
    }

    function getSubsystemEntriesFromCompendium(srdType) {
      const byKey = new Map();
      const targetLow = String(srdType || '').toLowerCase().trim();
      const sysTypeBySubsys = {
        psionic: 'power',
        power: 'power',
        invocation: 'invocation',
        soulmeld: 'soulmeld',
        vestige: 'vestige',
        mystery: 'mystery',
        utterance: 'utterance'
      };
      const pushRec = (rec) => {
        if (!rec || !rec.name) return;
        const typeStr = String(rec.type || '').toLowerCase().trim();
        const bpStr = String(rec.blueprint || '').toLowerCase().trim();
        const spSys = String(rec.spell?.system || '').toLowerCase().trim();
        const inferredSubsysType = (bpStr === 'spell' && spSys) ? (sysTypeBySubsys[spSys] || '') : '';
        if (typeStr !== targetLow && (!inferredSubsysType || inferredSubsysType !== targetLow)) return;
        const key = String(rec.id || rec.name).toLowerCase();
        if (!byKey.has(key)) byKey.set(key, rec);
      };
      if (typeof character !== 'undefined' && character && character.customEntries && typeof character.customEntries === 'object' && !Array.isArray(character.customEntries)) {
        Object.values(character.customEntries).forEach(pushRec);
      }
      if (typeof masterDb !== 'undefined' && Array.isArray(masterDb)) {
        masterDb.forEach(pushRec);
      }
      if (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getByType === 'function') {
        window.SrdCompendium.getByType(srdType).forEach(pushRec);
      }
      return Array.from(byKey.values());
    }

    function renderSubsysPickerDrawerHtml(discipline) {
      if (!_subsysPickerState || _subsysPickerState.discipline !== discipline) return '';
      const meta = SUBSYSTEM_PICKER_META[discipline];
      if (!meta) return '';

      if (typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.ensureTypesLoaded === 'function') {
        window.SrdCompendium.ensureTypesLoaded([meta.srdType]).then((arrived) => {
          if (arrived && arrived.length > 0 && window._currentMagicDiscipline === discipline && _subsysPickerState?.discipline === discipline) {
            renderSubsystemPanel(discipline);
          }
        }).catch(() => {});
      }

      const query = String(_subsysPickerState.query || '').toLowerCase().trim();
      const levelFilter = String(_subsysPickerState.levelFilter || 'all');
      const allEntries = getSubsystemEntriesFromCompendium(meta.srdType);
      const filtered = allEntries.filter(item => {
        const lvlVal = item.level ?? item.spell?.level ?? item.spell?.vestigeLvl ?? item.spell?.maneuverLvl ?? '';
        if (levelFilter !== 'all' && String(lvlVal) !== levelFilter) return false;
        if (!query) return true;
        const hay = `${item.name || ''} ${item.shortDescription || ''} ${item.description || ''} ${item.spell?.discipline || ''} ${item.spell?.mysteryTier || ''} ${item.spell?.lexicon || ''} ${item.spell?.chakraSlots || ''}`.toLowerCase();
        return hay.includes(query);
      }).sort((a, b) => {
        const la = Number(a.level ?? a.spell?.level ?? a.spell?.vestigeLvl ?? a.spell?.maneuverLvl ?? 0);
        const lb = Number(b.level ?? b.spell?.level ?? b.spell?.vestigeLvl ?? b.spell?.maneuverLvl ?? 0);
        if (la !== lb) return la - lb;
        return String(a.name || '').localeCompare(String(b.name || ''));
      });
      const shown = filtered.slice(0, 40);

      const rowsHtml = shown.length > 0 ? shown.map(item => {
        const lvl = item.level ?? item.spell?.level ?? item.spell?.vestigeLvl ?? item.spell?.maneuverLvl;
        const subTag = item.spell?.discipline || item.spell?.chakraSlots || item.spell?.mysteryTier || item.spell?.lexicon || '';
        const summary = item.shortDescription || item.benefit || '';
        return `
          <div class="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-2">
            <div class="min-w-0 flex-1 space-y-0.5">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="font-bold text-xs text-white truncate">${UI.escapeHtml(item.name)}</span>
                ${lvl !== undefined && lvl !== null && lvl !== '' ? `<span class="badge ${meta.badgeClass} text-[10px] font-mono">Lvl ${Number(lvl)}</span>` : ''}
                ${subTag ? `<span class="badge bg-slate-800 text-slate-300 border border-slate-700 text-[10px]">${UI.escapeHtml(subTag)}</span>` : ''}
              </div>
              <p class="text-[11px] text-slate-400 truncate">${UI.escapeHtml(summary || 'SRD 3.5e entry')}</p>
            </div>
            <button type="button" data-action="spells:subsys-picker-add" data-discipline="${discipline}" data-entry-id="${UI.escapeAttr(item.id || '')}" data-entry-name="${UI.escapeAttr(item.name || '')}" class="ui-btn-xs h-7 px-2.5 rounded-lg bg-emerald-950 hover:bg-emerald-800 text-emerald-200 border border-emerald-600/70 shrink-0">+ Add</button>
          </div>
        `;
      }).join('') : `
        <div class="p-4 text-center text-xs text-slate-400">
          ${allEntries.length === 0 ? `Loading ${UI.escapeHtml(meta.srdType)} compendium...` : `No matching ${UI.escapeHtml(meta.srdType)} found.`}
        </div>
      `;

      return `
        <div class="bg-slate-950 border ${meta.borderClass} rounded-xl p-3 space-y-2.5 shadow-lg">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
            <div class="flex items-center gap-2 min-w-0">
              <span>${meta.icon}</span>
              <span class="text-xs font-extrabold text-white truncate">${UI.escapeHtml(meta.title)}</span>
              <span class="badge bg-slate-900 text-slate-400 border border-slate-700 text-[10px] font-mono">${filtered.length}</span>
            </div>
            <button type="button" data-action="spells:subsys-close-picker" data-discipline="${discipline}" class="ui-btn-xs h-6 px-2 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700">✕ Close</button>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <input type="text" id="subsys-picker-search-${discipline}" value="${UI.escapeAttr(_subsysPickerState.query || '')}" data-input-action="spells:subsys-picker-search" data-discipline="${discipline}" placeholder="Search ${UI.escapeAttr(meta.srdType.toLowerCase())} name or effect..." class="ui-input-sm h-8 flex-1 min-w-[180px] bg-slate-900 text-white placeholder-slate-500 text-xs rounded-lg border border-slate-700 px-3 focus:outline-none">
            <select id="subsys-picker-level-${discipline}" data-change-action="spells:subsys-picker-level" data-discipline="${discipline}" class="ui-input-sm h-8 bg-slate-900 text-slate-200 text-xs rounded-lg border border-slate-700 px-2.5 cursor-pointer">
              <option value="all" ${levelFilter === 'all' ? 'selected' : ''}>All Levels</option>
              ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(l => `<option value="${l}" ${levelFilter === String(l) ? 'selected' : ''}>Level ${l}</option>`).join('')}
            </select>
          </div>
          <div class="space-y-1.5 max-h-72 overflow-y-auto pr-1">
            ${rowsHtml}
          </div>
        </div>
      `;
    }

    function ensureSubsystemBucket(discipline) {
      if (!character || typeof character !== 'object') return null;
      if (discipline === 'psionics') {
        if (!character.psionics || typeof character.psionics !== 'object') character.psionics = {};
        if (!Array.isArray(character.psionics.powers)) {
          character.psionics.powers = Array.isArray(character.powers) ? [...character.powers] : [];
        }
        return character.psionics;
      }
      if (discipline === 'incarnum') {
        if (!character.incarnum || typeof character.incarnum !== 'object') character.incarnum = {};
        if (!Array.isArray(character.incarnum.soulmelds)) {
          character.incarnum.soulmelds = Array.isArray(character.soulmelds) ? [...character.soulmelds] : [];
        }
        return character.incarnum;
      }
      if (discipline === 'pact') {
        if (!character.pactMagic || typeof character.pactMagic !== 'object') character.pactMagic = {};
        if (!Array.isArray(character.pactMagic.vestiges)) {
          character.pactMagic.vestiges = Array.isArray(character.vestiges) ? [...character.vestiges] : [];
        }
        return character.pactMagic;
      }
      if (discipline === 'shadow') {
        if (!character.shadowMagic || typeof character.shadowMagic !== 'object') character.shadowMagic = {};
        if (!Array.isArray(character.shadowMagic.mysteries)) {
          character.shadowMagic.mysteries = Array.isArray(character.mysteries) ? [...character.mysteries] : [];
        }
        return character.shadowMagic;
      }
      if (discipline === 'truenaming') {
        if (!character.truenaming || typeof character.truenaming !== 'object') character.truenaming = {};
        if (!Array.isArray(character.truenaming.utterances)) {
          character.truenaming.utterances = Array.isArray(character.utterances) ? [...character.utterances] : [];
        }
        return character.truenaming;
      }
      return null;
    }

    function _hasSubsysPassiveBuffEffects(entry) {
      if (!entry || typeof entry !== 'object') return false;
      let effs = Array.isArray(entry.effects) ? entry.effects : [];
      if (effs.length === 0 && entry.id && typeof window !== 'undefined' && window.SrdCompendium && typeof window.SrdCompendium.getById === 'function') {
        const srd = window.SrdCompendium.getById(entry.id);
        if (srd && Array.isArray(srd.effects)) effs = srd.effects;
      }
      return effs.some(e => {
        const k = e && (e.type || e.kind);
        return k === 'stat' || k === 'defense' || k === 'effect';
      });
    }

    function _dispatchSubsysAction(payload) {
      if (typeof window !== 'undefined' && window.CharStore && typeof window.CharStore.dispatch === 'function') {
        const res = window.CharStore.dispatch({ type: 'spells/subsysAction', payload });
        if (typeof window.CharStore.getDoc === 'function') {
          const nextDoc = window.CharStore.getDoc();
          if (nextDoc) character = nextDoc;
        }
        return res;
      }
      return null;
    }

    function renderSubsystemPanel() {
      _notifyCalmPrepRender();
    }

    function _refreshSubsystemViews() {
      if (typeof renderAll === 'function') {
        renderAll({ skipRecompute: true });
      } else {
        _notifyCalmPrepRender();
      }
    }

    // =========================================================================
    // PHASE R5: Delegated Event Handlers (`spells:*`)
    // Parameter order strictly `(el, data, event)` per `UI.Actions` contract
    // =========================================================================
    (function registerSpellsDelegatedActions() {
      const Actions = window.Actions || (window.UI && window.UI.Actions);
      if (!Actions || typeof Actions.register !== 'function') return;

      Actions.register('spells:subsys-open-picker', (el, data) => {
        const disc = data.discipline || window._currentMagicDiscipline;
        if (!SUBSYSTEM_PICKER_META[disc]) return;
        if (window.CalmModals && window.CalmModals.isCalmActive()) {
          window.CalmModals.openSubsysPickerModal(disc);
          return;
        }
        _subsysPickerState = (_subsysPickerState && _subsysPickerState.discipline === disc)
          ? null
          : { discipline: disc, query: '', levelFilter: 'all' };
        renderSubsystemPanel(disc);
      });
      Actions.register('spells:subsys-close-picker', (el, data) => {
        const disc = data.discipline || window._currentMagicDiscipline;
        _subsysPickerState = null;
        renderSubsystemPanel(disc);
      });
      Actions.register('spells:subsys-picker-search', (el, data) => {
        const disc = data.discipline || _subsysPickerState?.discipline;
        if (!disc) return;
        if (!_subsysPickerState) _subsysPickerState = { discipline: disc, query: '', levelFilter: 'all' };
        _subsysPickerState.query = el ? el.value : '';
        renderSubsystemPanel(disc);
        const inp = document.getElementById(`subsys-picker-search-${disc}`);
        if (inp) {
          inp.focus();
          const len = inp.value.length;
          if (typeof inp.setSelectionRange === 'function') inp.setSelectionRange(len, len);
        }
      });
      Actions.register('spells:subsys-picker-level', (el, data) => {
        const disc = data.discipline || _subsysPickerState?.discipline;
        if (!disc) return;
        if (!_subsysPickerState) _subsysPickerState = { discipline: disc, query: '', levelFilter: 'all' };
        _subsysPickerState.levelFilter = el ? el.value : 'all';
        renderSubsystemPanel(disc);
      });
      Actions.register('spells:subsys-toggle-active', (el, data) => {
        const disc = String(data.discipline || '').toLowerCase();
        const idx = Number(data.idx);
        if (!disc || !Number.isInteger(idx)) return;
        _dispatchSubsysAction({ discipline: disc, op: 'toggleActive', idx });
        _refreshSubsystemViews();
      });
      Actions.register('spells:subsys-remove', (el, data) => {
        const disc = String(data.discipline || '').toLowerCase();
        const idx = Number(data.idx);
        if (!disc || !Number.isInteger(idx)) return;
        _dispatchSubsysAction({ discipline: disc, op: 'remove', idx });
        _refreshSubsystemViews();
      });
      Actions.register('spells:subsys-picker-add', (el, data) => {
        const disc = data.discipline;
        const meta = SUBSYSTEM_PICKER_META[disc];
        if (!meta) return;
        const all = getSubsystemEntriesFromCompendium(meta.srdType);
        const found = all.find(it => (data.entryId && it.id === data.entryId) || (data.entryName && String(it.name || '').toLowerCase() === String(data.entryName).toLowerCase()));
        if (!found) return;
        const v3Snap = {
          ...(Array.isArray(found.effects) && found.effects.length > 0 ? { effects: JSON.parse(JSON.stringify(found.effects)) } : {}),
          ...(Array.isArray(found.modes) && found.modes.length > 0 ? { modes: JSON.parse(JSON.stringify(found.modes)) } : {}),
          ...(Array.isArray(found.powers) && found.powers.length > 0 ? { powers: JSON.parse(JSON.stringify(found.powers)) } : {})
        };
        const defCh = (Array.isArray(found.choices) && found.choices[0] && Array.isArray(found.choices[0].options))
          ? (found.choices[0].options[0] || '')
          : '';
        const choiceSnap = (Array.isArray(found.choices) && found.choices.length > 0)
          ? { choices: JSON.parse(JSON.stringify(found.choices)), choice: defCh, chosenOption: defCh }
          : {};
        let entry = null;
        if (disc === 'psionics') {
          entry = {
            id: found.id || '',
            name: found.name,
            level: Number(found.level ?? found.spell?.level ?? 1) || 1,
            discipline: found.spell?.discipline || 'Psionics',
            ppCost: Number(found.spell?.ppCost ?? ((Number(found.level || 1) * 2) - 1)) || 1,
            augmentable: found.spell?.augmentable !== false,
            augmentPP: 0,
            active: false,
            ...choiceSnap,
            ...v3Snap,
            shortDescription: found.shortDescription || '',
            benefit: found.shortDescription || found.description || ''
          };
        } else if (disc === 'incarnum') {
          entry = {
            id: found.id || '',
            name: found.name,
            investedEssentia: 0,
            essentia: 0,
            boundChakra: 'None',
            chakraSlots: found.spell?.chakraSlots || 'All',
            ...choiceSnap,
            ...v3Snap,
            shortDescription: found.shortDescription || '',
            benefit: found.shortDescription || found.description || ''
          };
        } else if (disc === 'pact') {
          entry = {
            id: found.id || '',
            name: found.name,
            vestigeLevel: Number(found.spell?.vestigeLvl ?? found.level ?? 1) || 1,
            bindingDc: Number(found.spell?.bindingDc ?? 15) || 15,
            pactQuality: 'good',
            showSign: false,
            cooldownRounds: 0,
            vestigeSign: found.spell?.vestigeSign || '',
            vestigeInfluence: found.spell?.vestigeInfluence || '',
            ...choiceSnap,
            ...v3Snap,
            shortDescription: found.shortDescription || '',
            benefit: found.shortDescription || found.description || ''
          };
        } else if (disc === 'shadow') {
          const tier = found.spell?.mysteryTier || 'Apprentice';
          const dailyMax = tier === 'Fundamental' ? 3 : 1;
          entry = {
            id: found.id || '',
            name: found.name,
            tier,
            level: Number(found.spell?.maneuverLvl ?? found.level ?? 1) || 1,
            dailyMax,
            usesLeft: dailyMax,
            active: false,
            ...choiceSnap,
            ...v3Snap,
            shortDescription: found.shortDescription || '',
            benefit: found.shortDescription || found.description || ''
          };
        } else if (disc === 'truenaming') {
          entry = {
            id: found.id || '',
            name: found.name,
            lexicon: found.spell?.lexicon || 'Evolving Mind',
            level: Number(found.spell?.maneuverLvl ?? found.level ?? 1) || 1,
            targetCR: 1,
            castsToday: 0,
            active: false,
            ...choiceSnap,
            ...v3Snap,
            shortDescription: found.shortDescription || '',
            benefit: found.shortDescription || found.description || ''
          };
        }
        if (!entry) return;
        const snap = getSubsystemSnapshot(disc, character);
        const addPayload = { discipline: disc, op: 'add', entry };
        if (disc === 'incarnum' && snap.maxSoulmelds !== undefined) addPayload.maxSoulmelds = snap.maxSoulmelds;
        if (disc === 'pact') {
          if (snap.maxVestiges !== undefined) addPayload.maxVestiges = snap.maxVestiges;
          if (snap.maxVestigeLevel !== undefined) addPayload.maxVestigeLevel = snap.maxVestigeLevel;
        }
        _dispatchSubsysAction(addPayload);
        const outcome = (window.CharStore && typeof window.CharStore.getLastOutcome === 'function') ? window.CharStore.getLastOutcome() : null;
        if (outcome && (outcome.status === 'cap_exceeded' || outcome.status === 'duplicate_entry')) {
          if (typeof showDiceTopToast === 'function') {
            const msg = outcome.status === 'duplicate_entry'
              ? `${found.name} is already added.`
              : (outcome.reason === 'maxVestigeLevel'
                ? `Vestige level ${outcome.vestigeLevel} exceeds your max (${outcome.maxVestigeLevel}).`
                : `Limit reached (${outcome.reason}: ${outcome.cap}).`);
            showDiceTopToast({ icon: '⚠️', title: found.name, breakdown: msg, total: 'Blocked' });
          }
          return;
        }
        _refreshSubsystemViews();
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({ icon: meta.icon, title: found.name, breakdown: `Added to ${meta.title}`, total: 'Added' });
        }
      });
      Actions.register('spells:subsys-pp-delta', (el, data) => {
        const snap = getSubsystemSnapshot('psionics', character);
        _dispatchSubsysAction({
          discipline: 'psionics',
          op: 'ppDelta',
          delta: data.delta === 'restore' ? 'restore' : (Number(data.delta) || 0),
          maxPP: snap.maxPP || 0,
          currentPP: snap.currentPP || 0
        });
        _refreshSubsystemViews();
      });
      Actions.register('spells:subsys-power-augment', (el, data) => {
        const idx = Number(data.idx);
        const snap = getSubsystemSnapshot('psionics', character);
        const p = snap.powers[idx];
        if (!p) return;
        const baseCost = Math.max(1, Number(p.ppCost ?? ((Number(p.level) || 1) * 2 - 1)) || 1);
        const maxAug = Math.max(0, (snap.manifesterLevel || 0) - baseCost);
        _dispatchSubsysAction({ discipline: 'psionics', op: 'powerAugment', idx, delta: Number(data.delta) || 0, maxAug });
        _refreshSubsystemViews();
      });
      Actions.register('spells:subsys-power-choice', (el, data) => {
        const idx = Number(data.idx);
        if (!el || !Number.isInteger(idx)) return;
        _dispatchSubsysAction({ discipline: 'psionics', op: 'powerChoice', idx, value: String(el.value || '').trim() });
        _refreshSubsystemViews();
      });
      Actions.register('spells:subsys-manifest-power', (el, data) => {
        const idx = Number(data.idx);
        const snap = getSubsystemSnapshot('psionics', character);
        const p = snap.powers[idx];
        if (!p) return;
        const baseCost = Math.max(1, Number(p.ppCost ?? ((Number(p.level) || 1) * 2 - 1)) || 1);
        const augPP = Math.max(0, Math.min(Math.max(0, (snap.manifesterLevel || 0) - baseCost), Number(p.augmentPP) || 0));
        const totalCost = baseCost + augPP;
        if (snap.currentPP < totalCost) {
          if (typeof showDiceTopToast === 'function') {
            showDiceTopToast({ icon: '⚠️', title: p.name, breakdown: `Insufficient Power Points (Need ${totalCost} PP, Have ${snap.currentPP} PP)`, total: '0 PP' });
          }
          return;
        }
        const shouldActivate = _hasSubsysPassiveBuffEffects(p);
        _dispatchSubsysAction({
          discipline: 'psionics',
          op: 'manifestPower',
          idx,
          totalCost,
          maxPP: snap.maxPP || 0,
          currentPP: snap.currentPP || 0,
          activate: shouldActivate
        });
        _refreshSubsystemViews();
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({ icon: '🧠', title: p.name, breakdown: `Manifested (${baseCost} Base + ${augPP} Augment)${shouldActivate ? ' • Active' : ''}`, total: `-${totalCost} PP` });
        }
      });
      Actions.register('spells:subsys-essentia-delta', (el, data) => {
        const idx = Number(data.idx);
        const snap = getSubsystemSnapshot('incarnum', character);
        const sm = snap.soulmelds[idx];
        if (!sm) return;
        const cur = Number(sm.investedEssentia ?? sm.essentia ?? sm.invested) || 0;
        const cap = Math.min(snap.essentiaCapacity || 1, cur + (snap.availableEssentia || 0));
        _dispatchSubsysAction({ discipline: 'incarnum', op: 'essentiaDelta', idx, delta: Number(data.delta) || 0, cap });
        _refreshSubsystemViews();
      });
      Actions.register('spells:subsys-chakra-bind', (el, data) => {
        const idx = Number(data.idx);
        if (!el || !Number.isInteger(idx)) return;
        const snap = getSubsystemSnapshot('incarnum', character);
        _dispatchSubsysAction({ discipline: 'incarnum', op: 'chakraBind', idx, slot: el.value || 'None', maxChakraBinds: snap.maxChakraBinds });
        const outcome = (window.CharStore && typeof window.CharStore.getLastOutcome === 'function') ? window.CharStore.getLastOutcome() : null;
        if (outcome && (outcome.status === 'illegal_chakra_slot' || outcome.status === 'chakra_slot_occupied' || outcome.status === 'cap_exceeded')) {
          if (typeof showDiceTopToast === 'function') {
            const reasonTxt = outcome.status === 'illegal_chakra_slot'
              ? `Slot "${outcome.slot}" is not legal for this soulmeld.`
              : (outcome.status === 'chakra_slot_occupied'
                ? `Chakra "${outcome.slot}" already has a bound soulmeld.`
                : `Max Chakra Binds (${outcome.cap}) reached.`);
            showDiceTopToast({ icon: '⚠️', title: 'Chakra Bind Blocked', breakdown: reasonTxt, total: 'Blocked' });
          }
        }
        _refreshSubsystemViews();
      });
      Actions.register('spells:subsys-binding-check', (el, data) => {
        const idx = Number(data.idx);
        const snap = getSubsystemSnapshot('pact', character);
        const v = snap.vestiges[idx];
        if (!v) return;
        const chaMod = Math.floor(((Number(character?.abilities?.cha) || 10) - 10) / 2);
        const d20 = Math.floor(Math.random() * 20) + 1;
        const mod = (snap.effectiveBinderLevel || 0) + chaMod;
        const total = d20 + mod;
        const dc = Number(v.bindingDc) || 15;
        const success = total >= dc;
        _dispatchSubsysAction({ discipline: 'pact', op: 'bindingCheck', idx, pactQuality: success ? 'good' : 'poor', showSign: !success });
        _refreshSubsystemViews();
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: '🕯️',
            title: `${v.name} Binding Check`,
            breakdown: `1d20 (${d20}) + EBL/CHA (${mod >= 0 ? '+' + mod : mod}) vs DC ${dc} • ${success ? 'Good Pact' : 'Poor Pact (Show Sign)'}`,
            total: String(total)
          });
        }
      });
      Actions.register('spells:subsys-toggle-pact', (el, data) => {
        const idx = Number(data.idx);
        if (!Number.isInteger(idx)) return;
        _dispatchSubsysAction({ discipline: 'pact', op: 'togglePact', idx });
        _refreshSubsystemViews();
      });
      Actions.register('spells:subsys-vestige-cooldown', (el, data) => {
        const idx = Number(data.idx);
        if (!Number.isInteger(idx)) return;
        _dispatchSubsysAction({ discipline: 'pact', op: 'vestigeCooldown', idx, mode: data.op || 'tick' });
        _refreshSubsystemViews();
      });
      Actions.register('spells:subsys-mystery-uses-delta', (el, data) => {
        const idx = Number(data.idx);
        if (!Number.isInteger(idx)) return;
        _dispatchSubsysAction({ discipline: 'shadow', op: 'mysteryUsesDelta', idx, delta: Number(data.delta) || 0 });
        _refreshSubsystemViews();
      });
      Actions.register('spells:subsys-cast-mystery', (el, data) => {
        const idx = Number(data.idx);
        const snap = getSubsystemSnapshot('shadow', character);
        const m = snap.mysteries[idx];
        if (!m) return;
        const maxU = Math.max(1, Number(m.dailyMax) || 1);
        const curU = m.usesLeft !== undefined ? Number(m.usesLeft) : maxU;
        if (curU <= 0) return;
        const shouldActivate = _hasSubsysPassiveBuffEffects(m);
        _dispatchSubsysAction({ discipline: 'shadow', op: 'castMystery', idx, activate: shouldActivate });
        _refreshSubsystemViews();
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({ icon: '🌑', title: m.name, breakdown: `Mystery cast (${curU - 1}/${maxU} remaining)${shouldActivate ? ' • Active' : ''}`, total: '-1 Use' });
        }
      });
      Actions.register('spells:subsys-restore-mysteries', (el, data, event) => {
        _dispatchSubsysAction({ discipline: 'shadow', op: 'restoreMysteries' });
        _refreshSubsystemViews();
      });
      Actions.register('spells:subsys-truespeak-cr', (el, data) => {
        const idx = Number(data.idx);
        if (!el || !Number.isInteger(idx)) return;
        const parsedCr = Number(el.value);
        _dispatchSubsysAction({ discipline: 'truenaming', op: 'truespeakCr', idx, targetCR: Number.isFinite(parsedCr) ? parsedCr : 1 });
        _refreshSubsystemViews();
      });
      Actions.register('spells:subsys-speak-utterance', (el, data) => {
        const idx = Number(data.idx);
        const snap = getSubsystemSnapshot('truenaming', character);
        const u = snap.utterances[idx];
        if (!u) return;
        const dbU = (typeof RuleEngine !== 'undefined' && typeof RuleEngine.getMasterDbEntry === 'function')
          ? RuleEngine.getMasterDbEntry(u.id || u.baseEntryId || u.name, 'Utterance')
          : null;
        const lexicon = String(u.lexicon || u.spell?.lexicon || dbU?.lexicon || dbU?.spell?.lexicon || 'Evolving Mind');
        const uLvl = Math.max(1, Number(u.level ?? u.spell?.maneuverLvl ?? dbU?.spell?.maneuverLvl ?? 1) || 1);
        const isCraftedTool = /crafted\s*tool/i.test(lexicon);
        const isPerfectedMap = /perfected\s*map/i.test(lexicon);
        const defaultBucketCR = Math.max(1, Number(character?.truenaming?.targetCR) || 1);
        const targetCR = isCraftedTool
          ? Math.max(0, Number(u.targetCR ?? 0) || 0)
          : Math.max(1, Number(u.targetCR ?? defaultBucketCR) || 1);
        const castsToday = Math.max(0, Number(u.castsToday) || 0);
        const dc = Number.isFinite(Number(u.lawOfResistanceDC))
          ? Number(u.lawOfResistanceDC)
          : (isPerfectedMap
            ? (25 + (2 * uLvl) + (2 * castsToday))
            : (isCraftedTool
              ? ((targetCR > 0 ? (15 + (2 * targetCR)) : 25) + (2 * castsToday))
              : (15 + (2 * targetCR) + (2 * castsToday))));
        const d20 = Math.floor(Math.random() * 20) + 1;
        const bonus = snap.truespeakBonus || 0;
        const total = d20 + bonus;
        const success = total >= dc;
        const shouldActivate = success && _hasSubsysPassiveBuffEffects(u);
        _dispatchSubsysAction({ discipline: 'truenaming', op: 'speakUtterance', idx, success, activate: shouldActivate });
        _refreshSubsystemViews();
        if (typeof showDiceTopToast === 'function') {
          showDiceTopToast({
            icon: '📜',
            title: `${u.name} (Truespeak)`,
            breakdown: `1d20 (${d20}) ${bonus >= 0 ? '+' : ''}${bonus} vs Law DC ${dc} • ${success ? `SUCCESS (Next DC ${dc + 2})${shouldActivate ? ' • Active' : ''}` : 'FAILED (DC unchanged)'}`,
            total: String(total)
          });
        }
      });
      Actions.register('spells:subsys-reset-truenaming', (el, data, event) => {
        _dispatchSubsysAction({ discipline: 'truenaming', op: 'resetTruenaming' });
        _refreshSubsystemViews();
      });

      Actions.register('spells:prepared-filter-level', (el, data, event) => {
        const lvl = data.level === 'all' ? 'all' : Number(data.level);
        setPreparedFilterLevel(lvl);
      });
      Actions.register('spells:cast-prepared', (el, data, event) => {
        castPreparedSpellDirectly(Number(data.idx));
      });
      Actions.register('spells:delete-prepared', (el, data, event) => {
        deletePreparedSpell(Number(data.idx));
      });
      Actions.register('spells:edit-metamagic', (el, data, event) => {
        openPreparedMetamagicModal(data.discipline || 'prepared', Number(data.idx), data.instanceId || '');
      });
      Actions.register('spells:metamagic-modal-refresh', (el, data, event) => {
        refreshPreparedMetamagicModalPreview();
      });
      Actions.register('spells:metamagic-modal-apply', (el, data, event) => {
        applyPreparedMetamagicModal();
      });
      Actions.register('spells:metamagic-modal-close', (el, data, event) => {
        const prepMmId = window.CalmModals?.IDS?.PREP_MM || 'calm-modal-prepared-metamagic';
        if (window.CalmModals && typeof window.CalmModals.close === 'function') window.CalmModals.close(prepMmId);
        const m = document.getElementById('preparedMetamagicModal');
        if (m) m.remove();
      });
      Actions.register('spells:open-prepared-picker', (el, data, event) => {
        openPreparedSpellPickerForLevel(Number(data.level));
      });
      Actions.register('spells:open-spellbook-picker', (el, data, event) => {
        openSpellbookPicker(data.classId || '');
      });
      Actions.register('spells:toggle-spellbook-panel', (el, data, event) => {
        _spellbookPanelOpen = _spellbookPanelOpen === false;
        const classesStatus = checkCharacterMagicClasses();
        renderPreparedDisciplineView(classesStatus.hasPrepared);
      });
      Actions.register('spells:add-cantrips-spellbook', (el, data, event) => {
        addCoreCantripsToSpellbook(data.classId || '');
      });
      Actions.register('spells:prepare-from-spellbook', (el, data, event) => {
        if (data.entryId) prepareSpellFromSpellbook(data.entryId, []);
      });
      Actions.register('spells:prepare-from-spellbook-meta', (el, data, event) => {
        if (data.entryId) openPrepareFromSpellbookMetamagicModal(data.entryId);
      });
      Actions.register('spells:toggle-spell-mastery', (el, data, event) => {
        if (data.entryId && typeof CharStore !== 'undefined') {
          CharStore.dispatch({ type: 'spells/toggleSpellMastery', payload: { entryId: data.entryId }, meta: { label: 'Toggle Spell Mastery' } });
          renderAll({ skipRecompute: true });
        }
      });
      Actions.register('spells:remove-from-spellbook', (el, data, event) => {
        if (data.entryId && typeof CharStore !== 'undefined') {
          CharStore.dispatch({ type: 'spells/removeFromSpellbook', payload: { entryId: data.entryId }, meta: { label: 'Remove Spellbook Entry' } });
          renderAll({ skipRecompute: true });
        }
      });
      Actions.register('spells:open-spontaneous-config', (el, data, event) => {
        openDivineSpontaneousConfigModal();
      });
      Actions.register('spells:apply-spontaneous-config', (el, data, event) => {
        applyDivineSpontaneousConfigModal();
      });
      Actions.register('spells:close-spontaneous-config', (el, data, event) => {
        const spontId = window.CalmModals?.IDS?.DIVINE_SPONT || 'calm-modal-divine-spont';
        if (window.CalmModals && typeof window.CalmModals.close === 'function') window.CalmModals.close(spontId);
        const m = document.getElementById('divineSpontaneousConfigModal');
        if (m) m.remove();
      });
      Actions.register('spells:lock-neutral-energy', (el, data, event) => {
        const chosen = data.mode === 'inflict' ? 'inflict' : 'cure';
        let didLock = true;
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/toggleClericSpontaneousMode',
            payload: { mode: chosen, lockPermanent: true },
            meta: { label: `Lock Cleric Energy Channel (${chosen})` }
          });
          const out = CharStore.getLastOutcome();
          didLock = Boolean(out && out.status === 'cleric_spont_mode_updated');
        } else {
          if (!character.spellcasting) character.spellcasting = {};
          character.spellcasting.clericSpontaneousMode = chosen;
          character.spellcasting.energyChannel = chosen === 'inflict' ? 'negative' : 'positive';
          character.spellcasting.energyChannelLocked = true;
          saveStateToStorage(true);
        }
        renderAll();
        openDivineSpontaneousConfigModal();
        if (didLock) {
          showDiceTopToast({
            icon: chosen === 'inflict' ? '💀' : '💚',
            title: 'Energy Channel Permanently Locked (PHB p. 32)',
            breakdown: chosen === 'inflict'
              ? 'Neutral Cleric permanently chose Negative Energy (Inflict Wounds / Rebuke Undead).'
              : 'Neutral Cleric permanently chose Positive Energy (Cure Wounds / Turn Undead).',
            total: chosen === 'inflict' ? 'Inflict 🔒' : 'Cure 🔒'
          });
        }
      });
      Actions.register('spells:dm-reset-neutral-energy', async (el, data, event) => {
        const confirmed = (typeof DnDUI !== 'undefined' && typeof DnDUI.confirm === 'function')
          ? await DnDUI.confirm({
            title: 'DM Override — Unlock Energy Channel',
            message: 'D&D 3.5e RAW (PHB p. 32) states a Neutral Cleric\'s Positive/Negative Energy choice is permanent. Unlock it with DM Override?',
            confirmText: 'Unlock (DM Override)',
            cancelText: 'Cancel'
          })
          : false;
        if (!confirmed) return;
        if (typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
          CharStore.dispatch({
            type: 'spells/toggleClericSpontaneousMode',
            payload: { unlock: true, dmOverride: true },
            meta: { label: 'DM Override: Unlock Cleric Energy Channel' }
          });
        } else if (character.spellcasting) {
          character.spellcasting.energyChannelLocked = false;
          saveStateToStorage(true);
        }
        renderAll();
        openDivineSpontaneousConfigModal();
      });
      Actions.register('spells:restore-all-prepared', (el, data, event) => {
        restoreAllPreparedSlots();
      });
      Actions.register('spells:open-slots-modal', (el, data, event) => {
        const srcArg = (data && (data.discipline || data.source)) || undefined;
        openSpellSlotsModal(undefined, srcArg);
      });
      Actions.register('spells:prepared-filter-refresh', (el, data, event) => {
        renderPreparedDisciplineView(data.hasPrepared === 'true');
      });
      Actions.register('spells:divine-filter-level', (el, data, event) => {
        const lvl = data.level === 'all' ? 'all' : Number(data.level);
        setDivineFilterLevel(lvl);
      });
      Actions.register('spells:cast-cleric-spontaneous', (el, data, event) => {
        castClericSpontaneousConversion(Number(data.idx));
      });
      Actions.register('spells:cast-divine', (el, data, event) => {
        castDivineSpellDirectly(Number(data.idx));
      });
      Actions.register('spells:delete-divine', (el, data, event) => {
        deleteDivineSpell(Number(data.idx));
      });
      Actions.register('spells:open-divine-picker', (el, data, event) => {
        openDivineSpellPickerForLevel(Number(data.level), data.domain === 'true');
      });
      Actions.register('spells:open-divine-domain-row', (el, data, event) => {
        const lvl = Number(data.level);
        if (data.hasDomains === 'true') {
          openDivineSpellPickerForLevel(lvl, true);
        } else if (typeof openClericDomainPickerModal === 'function') {
          openClericDomainPickerModal(0, 0);
        } else {
          openDivineSpellPickerForLevel(lvl, true);
        }
      });
      Actions.register('spells:roll-turn-undead', (el, data, event) => {
        rollTurnUndeadCheck(data.poolId || 'undead', false);
      });
      Actions.register('spells:roll-channel-energy', (el, data, event) => {
        rollChannelEnergy(data && data.maxUses !== undefined ? Number(data.maxUses) : undefined);
      });
      Actions.register('spells:activate-domain-power', (el, data, event) => {
        activateClericDomainPower(data.powerId || '');
      });
      Actions.register('spells:open-domain-picker-modal', (el, data, event) => {
        if (typeof openClericDomainPickerModal === 'function') {
          openClericDomainPickerModal(0, 0);
        }
      });
      Actions.register('spells:toggle-cleric-spontaneous', (el, data, event) => {
        toggleClericSpontaneousMode();
      });
      Actions.register('spells:restore-all-divine', (el, data, event) => {
        restoreAllDivineSlots();
      });
      Actions.register('spells:divine-filter-refresh', (el, data, event) => {
        renderDivineDisciplineView(data.hasDivine === 'true');
      });
      Actions.register('spells:switch-compact-source', (el, data, event) => {
        switchCompactSlotsSource(data.source || 'spontaneous');
      });
      Actions.register('spells:use-or-recover-maneuver', (el, data, event) => {
        useOrRecoverManeuver(Number(data.idx));
      });
      Actions.register('spells:toggle-maneuver-readied', (el, data, event) => {
        toggleManeuverReadied(data.name || '');
      });
      Actions.register('spells:open-ready-maneuver-modal', (el, data, event) => {
        openReadyManeuverFromPoolModal(Number(data.slotIdx) || 0);
      });
      Actions.register('spells:maneuver-type-filter', (el, data, event) => {
        setManeuverTypeFilter(data.typeKey || 'all');
      });
      Actions.register('spells:roll-formula', (el, data, event) => {
        rollSpellOrManeuverFormula(data.expr || '', unescape(data.title || ''));
      });
      Actions.register('spells:delete-maneuver', (el, data, event) => {
        deleteManeuverFromLibrary(data.name || '', data.stance === 'true');
      });
      Actions.register('spells:open-maneuver-picker', (el, data, event) => {
        openManeuverPickerModal(data.pickerType || 'Maneuver', data.level !== undefined ? data.level : 'all');
      });
      Actions.register('spells:select-stance', (el, data, event) => {
        selectStanceDirectly(data.name || '');
      });
      Actions.register('spells:learn-maneuver-from-ready-modal', (el, data, event) => {
        closeReadyManeuverFromPoolModal();
        openManeuverPickerModal('Maneuver');
      });
      Actions.register('spells:ready-maneuver-from-modal', (el, data, event) => {
        readyKnownManeuverFromModal(data.name || '');
      });
      Actions.register('spells:close-ready-maneuver-modal', (el, data, event) => {
        closeReadyManeuverFromPoolModal();
      });
      Actions.register('spells:spont-filter-level', (el, data, event) => {
        const lvl = data.level === 'all' ? 'all' : Number(data.level);
        setSpellFilterLevel(lvl);
      });
      Actions.register('spells:roll-touch-attack', (el, data, event) => {
        rollSpellTouchAttack(Number(data.idx));
      });
      Actions.register('spells:cast-spontaneous', (el, data, event) => {
        castSpellDirectly(Number(data.idx));
      });
      Actions.register('spells:delete-known', (el, data, event) => {
        deleteKnownSpell(Number(data.idx));
      });
      Actions.register('spells:open-row-menu', (el, data, event) => {
        if (event) event.stopPropagation();
        const existing = document.getElementById('spell-row-options-menu');
        const sameAnchor = existing && existing._anchorEl === el;
        if (existing) existing.remove();
        if (sameAnchor || !el || !character) return;

        const discipline = String(data.discipline || 'spontaneous');
        const idx = Number(data.idx);
        const list = discipline === 'prepared'
          ? (character.spellcasting?.preparedSpells || [])
          : (discipline === 'divine' ? (character.spellcasting?.divineSpells || []) : (character.spellcasting?.knownSpells || character.spellcasting?.spellsKnown || []));
        const sp = list[idx];
        if (!sp) return;

        const spName = String(sp.name || '').trim();
        const spLvl = Number(sp.effectiveSlotLevel ?? sp.slotLevel ?? sp.level) || 0;
        const routines = Array.isArray(character.spellcasting?.routines) ? character.spellcasting.routines : [];
        const existingRoutine = routines.find(r => r && String(r.spellName || r.name || '').toLowerCase() === spName.toLowerCase());
        const specialMeta = resolveSpecialSpellMeta(sp);
        const delAction = discipline === 'prepared' ? 'spells:delete-prepared' : (discipline === 'divine' ? 'spells:delete-divine' : 'spells:delete-known');

        const menu = document.createElement('div');
        menu.id = 'spell-row-options-menu';
        menu._anchorEl = el;
        menu.className = 'fixed z-50 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl p-1 text-xs text-slate-200';
        menu.style.minWidth = '185px';
        menu.style.zIndex = '9999';
        menu.innerHTML = `
          ${specialMeta ? `
          <button type="button" data-menu-preset="1" class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-indigo-900 text-indigo-200 font-bold flex items-center gap-2 transition cursor-pointer">
            <span>⚙️</span>
            <span>Configure Preset</span>
          </button>` : ''}
          <button type="button" data-menu-routine="1" class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-amber-950/70 text-amber-200 font-bold flex items-center gap-2 transition cursor-pointer">
            <span>☀️</span>
            <span>${existingRoutine ? 'Remove from Routine' : 'Add to Morning Routine'}</span>
          </button>
          <button type="button" data-action="${delAction}" data-idx="${idx}" data-menu-close="1" class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-rose-900 text-rose-300 font-bold flex items-center gap-2 transition cursor-pointer">
            <span>🗑️</span>
            <span>Remove Spell</span>
          </button>
        `;
        document.body.appendChild(menu);

        const rect = el.getBoundingClientRect();
        const menuW = menu.offsetWidth || 190;
        const menuH = menu.offsetHeight || 74;
        const left = Math.max(8, Math.min(window.innerWidth - menuW - 8, rect.right - menuW));
        const top = (rect.bottom + menuH + 8 <= window.innerHeight) ? (rect.bottom + 4) : Math.max(8, rect.top - menuH - 4);
        menu.style.left = `${left}px`;
        menu.style.top = `${top}px`;

        const cleanup = () => {
          if (menu.parentNode) menu.remove();
          document.removeEventListener('click', onDocClick);
          document.removeEventListener('keydown', onKey);
        };
        const onDocClick = (ev) => {
          if (!menu.contains(ev.target) && ev.target !== el) cleanup();
        };
        const onKey = (ev) => {
          if (ev.key === 'Escape') cleanup();
        };
        menu.querySelector('[data-menu-preset]')?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          cleanup();
          if (specialMeta) {
            document.dispatchEvent(new CustomEvent('e6:open-modal', {
              detail: {
                kind: specialMeta.kind,
                preset: { spellId: specialMeta.spellId, tier: specialMeta.tier, kind: specialMeta.ctgKind, configureOnly: true }
              }
            }));
          }
        });
        menu.querySelector('[data-menu-routine]')?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          cleanup();
          if (existingRoutine && typeof CharStore !== 'undefined' && typeof CharStore.dispatch === 'function') {
            CharStore.dispatch({
              type: 'spells/removeRoutine',
              payload: { id: existingRoutine.id },
              meta: { label: `Remove Morning Routine: ${spName}` }
            });
            if (typeof renderAll === 'function') renderAll({ skipRecompute: true });
          } else {
            document.dispatchEvent(new CustomEvent('e6:open-modal', {
              detail: { kind: 'routine', preset: { spellName: spName, discipline, slotLevel: spLvl } }
            }));
          }
        });
        menu.querySelector('[data-menu-close]')?.addEventListener('click', () => cleanup());
        setTimeout(() => {
          document.addEventListener('click', onDocClick);
          document.addEventListener('keydown', onKey);
        }, 0);
      });
      Actions.register('spells:configure-preset', (el, data, event) => {
        if (event) event.stopPropagation();
        const kind = String(data.kind || '');
        if (!kind) return;
        document.dispatchEvent(new CustomEvent('e6:open-modal', {
          detail: {
            kind,
            preset: { spellId: data.spellId || '', tier: data.tier || '', kind: data.ctgKind || '', configureOnly: true }
          }
        }));
      });
      Actions.register('spells:open-spont-picker', (el, data, event) => {
        const hasLvl = data && data.level !== undefined && data.level !== '' && Number.isFinite(Number(data.level));
        openSpellPickerForSpecificLevel(hasLvl ? Number(data.level) : null);
      });
      Actions.register('spells:picker-results-refresh', (el, data, event) => {
        if (window.CalmModals && typeof window.CalmModals.refreshLearnModal === 'function') {
          window.CalmModals.refreshLearnModal();
        }
      });
      Actions.register('spells:toggle-homebrew', (el, data, event) => {
        toggleDisciplineHomebrew(data.discipline || '');
      });
      Actions.register('spells:roll-ability-tactical-dice', (el, data, event) => {
        rollAbilityTacticalDice(
          unescape(data.formula || ''),
          unescape(data.label || ''),
          data.mode || 'damage',
          data.actionType ? unescape(data.actionType) : undefined
        );
      });
      Actions.register('spells:restore-all', (el, data, event) => {
        if (typeof restoreAllSpellSlots === 'function') restoreAllSpellSlots();
      });
      Actions.register('spells:render-known-spells', (el, data, event) => {
        if (typeof renderKnownSpells === 'function') renderKnownSpells();
      });
      Actions.register('maneuver:recover-all', (el, data, event) => {
        if (typeof recoverAllManeuvers === 'function') recoverAllManeuvers();
      });
      Actions.register('spells:trigger-picker-rm', (el, data, event) => {
        if (typeof triggerSpellPickerAiSearch === 'function') {
          triggerSpellPickerAiSearch();
        }
      });

      if (window.CalmModals && typeof window.CalmModals.registerBridge === 'function') {
        window.CalmModals.registerBridge('spells', {
          getRawPoolOverride: () => _spellPickerPoolOverride,
          setPoolOverride: (v) => { _spellPickerPoolOverride = v || null; },
          getMetamagic: () => Array.isArray(_spellPickerMetamagic) ? _spellPickerMetamagic : [],
          setMetamagic: (arr) => { _spellPickerMetamagic = Array.isArray(arr) ? arr : []; },
          resetCatalogCache: () => { _spellCatalogCacheKey = ''; },
          getCombinedCatalog: () => getCombinedSpellManeuverCatalog(),
          isChildEntry: (it) => isMasterDbChildEntry(it),
          isMatchingSource: (it, src) => isSpellMatchingTargetSource(it, src),
          resolveAutoSource: (pool) => resolveAutoSpellFilterSource(pool),
          resolveLevel: (it, pool, src) => resolveSpellLevelForPool(it, pool, src),
          formatClassLevels: (it) => formatSpellClassLevelsSummary(it),
          formatAction: (it) => formatSrdSpellAction(it),
          stripHtml: (s) => stripSpellHtml(s),
          getChildren: (it) => getSpellOrManeuverChildren(it),
          getInitiatorInfo: () => getInitiatorInfo(),
          checkDisciplinePrereq: (it, ch) => checkMartialDisciplinePrereq(it, ch),
          computeRemainingCeilings: (known, ceilings) => computeRemainingMartialSlotCeilings(known, ceilings),
          getKnownQuota: (lvl) => getSpellsKnownQuota(lvl),
          getPrepMmInfo: (sp) => getPreparedSpellMetamagicInfo(sp),
          getDomains: (ch) => (typeof getCharacterClericDomains === 'function' ? getCharacterClericDomains(ch) : []),
          hasDomainCap: (ch) => (typeof hasClericDomainCapability === 'function' ? hasClericDomainCapability(ch) : false),
          getSpellsView: () => (typeof getSpellsView === 'function' ? getSpellsView() : null),
          addPickerItem: (escapedName, mmOverride) => addMasterDbItemToCharacter(escapedName, mmOverride),
          readyManeuver: (escapedName) => readyKnownManeuverFromModal(escapedName),
          triggerAiSearch: (q) => triggerSpellPickerAiSearch(q),
          applyLastResortFilterFallback: (entries, type, lf) => applyLastResortSpellFilterFallback(entries, type, lf),
          getSubsystemMeta: (disc) => SUBSYSTEM_PICKER_META[disc] || null,
          getSubsystemEntries: (srdType) => getSubsystemEntriesFromCompendium(srdType),
          getSpellbookClassId: () => (typeof getActiveSpellbookClassId === 'function' ? getActiveSpellbookClassId() : ''),
          getDivineSpontaneousProfile: (ch) => getDivineSpontaneousProfile(ch || character),
          resolveClericEnergyPolicy: (ch) => resolveClericEnergyPolicy(ch || character),
          getSpellDc: (lvl, disc) => getSpellDc(lvl, disc),
          prepareFromSpellbook: (entryId, mm) => prepareSpellFromSpellbook(entryId, mm),
          renderAll: (opts) => renderAll(opts)
        });
      }
    })();


