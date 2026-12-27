/**
 * Joyful-Fermi — Single-Source 0-Token App Atlas & Natural-Language Matcher (English-Only)
 *
 * Powers three consumers from one verified manifest:
 *   1. ai_assistant.js 0-token natural-language UI locator & instant runner
 *   2. Interactive User Guide modal ("Show me" + "Run Now")
 *   3. Auto-generated LLM APP_GUIDE_KNOWLEDGE prompt summary
 *
 * Every #id and [data-action="..."] selector in ENTRIES is statically verified
 * by Gate 6f in tools/verify_and_sync.js (no wildcard *= or ^= selectors).
 */
(function (root) {
  'use strict';

  const ENTRIES = [
    // =========================================================================
    // 1. CHARACTER SHEET — TOP HUD & VITALS
    // =========================================================================
    {
      key: 'hud.long_rest',
      rulesets: ['all'],
      page: 'sheet',
      tab: 'tab-combat',
      category: 'HUD & Vitals',
      label: 'Long Rest (8-Hour Rest)',
      summary: 'Restores Hit Points, daily spell slots, daily class uses, and clears short-duration buffs.',
      steps: [
        'Open Play and click Round Controls (or open Prep and click Rest & Recovery).',
        'Click Long Rest to complete an 8-hour rest and reset daily resources (or type "/long rest" in Rule Master).'
      ],
      byRuleset: {
        dnd35: {
          summary: 'Restores Hit Points, daily spell slots, Turn Undead / Domain uses, and clears short-duration buffs.'
        },
        pf1: {
          summary: 'Restores Hit Points, daily spell slots, Channel Energy / Domain uses, and clears short-duration buffs.'
        },
        pf2: {
          summary: 'Restores Hit Points, daily spell slots, and Focus Points, and resets daily preparations.'
        }
      },
      keywords: ['long rest', 'rest', 'sleep', 'camp', 'overnight', 'full rest', 'reset daily', 'restore slots', 'recover spells', '8 hours'],
      aliases: ['how to long rest', 'take a long rest', 'refresh daily uses', 'reset spell slots'],
      selectors: ['[data-action="hud:long-rest"]', '[data-action="play:round-menu"]', '[data-action="prep:rest-menu"]'],
      runCommand: { command: 'long_rest', label: 'Run Long Rest' }
    },
    {
      key: 'hud.short_rest',
      rulesets: ['all'],
      page: 'sheet',
      tab: 'tab-combat',
      category: 'HUD & Vitals',
      label: 'Short Rest / Encounter Recovery',
      summary: 'Recovers encounter-based abilities (such as Tome of Battle maneuvers and short-cooldown powers) without resetting daily slots.',
      steps: [
        'Open Play and click Round Controls (or open Prep and click Rest & Recovery).',
        'Click Short Rest between encounters to refresh encounter powers.'
      ],
      byRuleset: {
        dnd35: {
          keywords: ['short rest', 'recover', 'encounter', 'breather', 'refresh maneuvers']
        },
        pf1: {
          summary: '5-minute breather that recovers encounter-based pools and temporary combat states without resetting daily spell slots.',
          steps: [
            'Open Play and click Round Controls (or open Prep and click Rest & Recovery).',
            'Click Short Rest (5 min) between encounters.'
          ],
          keywords: ['short rest', 'recover', 'encounter', 'breather', '5 min', '5-minute']
        },
        pf2: {
          summary: '10-minute exploration rest activity (Refocus, Treat Wounds, Repair Shield) between encounters.',
          steps: [
            'Open Play and click Round Controls to perform a 10-minute exploration rest.'
          ],
          keywords: ['short rest', 'recover', 'encounter', 'breather', 'refocus', 'treat wounds']
        }
      },
      keywords: ['short rest', 'recover', 'encounter', 'breather'],
      aliases: ['how to short rest', 'take a short rest', 'between encounters'],
      selectors: ['[data-action="hud:short-rest"]', '[data-action="play:round-menu"]', '[data-action="prep:rest-menu"]'],
      runCommand: { command: 'short_rest', label: 'Run Short Rest' }
    },
    {
      key: 'hud.hp',
      page: 'sheet',
      tab: null,
      category: 'HUD & Vitals',
      label: 'Hit Points, Damage, Healing & Temp HP',
      summary: 'Apply damage, heal Hit Points, or manage Temporary HP from the Character Spine (or Quick Vitals on mobile).',
      steps: [
        'Click - Damage or + Heal in the Character Spine (or Quick Vitals on mobile) to enter an amount.',
        'Or type "hp -15", "hp +10", or "hp +12 temp" directly in Rule Master.'
      ],
      keywords: ['hp', 'hit points', 'health', 'damage', 'heal', 'healing', 'temp hp', 'temporary hp', 'wounded', 'dying'],
      aliases: ['take damage', 'heal hp', 'add temp hp', 'change hp'],
      selectors: ['#calm-spine-hp-slot', '#calm-mobile-vitals', '[data-action="calm:hp-open"]']
    },
    {
      key: 'hud.periodic_hp',
      page: 'sheet',
      tab: null,
      category: 'HUD & Vitals',
      label: 'Periodic HP Effects (Bleed, Regeneration, Fast Healing)',
      summary: 'Track recurring per-round HP changes like Fast Healing, Regeneration, Bleed, or Poison that tick on Next Round.',
      steps: [
        'Click the Periodic HP icon next to - Damage / + Heal in the Character Spine (or Quick Vitals).',
        'Pick a preset (Fast Healing, Bleed, Regeneration) or enter a custom per-round delta.'
      ],
      keywords: ['periodic', 'bleed', 'bleeding', 'regeneration', 'fast healing', 'poison', 'damage over time', 'dot'],
      aliases: ['add bleed', 'fast healing tracker', 'regen per round'],
      beforeHighlight: 'openMobileVitals',
      selectors: ['[data-action="hud:open-periodic-hp"]', '#calm-mobile-vitals']
    },
    {
      key: 'hud.initiative',
      page: 'sheet',
      tab: 'tab-combat',
      category: 'HUD & Vitals',
      label: 'Roll Initiative',
      summary: 'Rolls 1d20 + your derived Initiative modifier (Dexterity, Improved Initiative, and active buffs) with 3D dice.',
      steps: [
        'Click the Initiative chip in the Play Turn Bar (or Quick Vitals on mobile) to roll immediately.'
      ],
      keywords: ['initiative', 'init', 'turn order', 'start combat'],
      aliases: ['roll initiative', 'check initiative'],
      selectors: ['[data-action="hud:roll-initiative"]'],
      runCommand: { command: 'roll_init', label: 'Roll Initiative' }
    },
    {
      key: 'hud.saves',
      page: 'sheet',
      tab: null,
      category: 'HUD & Vitals',
      label: 'Saving Throws (Fortitude, Reflex, Will)',
      summary: 'Click Fortitude, Reflex, or Will in the Character Spine (or Quick Vitals) to roll a saving throw with full V3 stacking bonuses.',
      steps: [
        'Click Fortitude, Reflex, or Will in the Character Spine (or Quick Vitals on mobile) to roll the save.'
      ],
      keywords: ['save', 'saves', 'saving throw', 'fortitude', 'reflex', 'will', 'fort', 'ref'],
      aliases: ['roll fortitude', 'roll reflex', 'roll will', 'make a saving throw'],
      selectors: ['[data-action="calm:roll-save"]']
    },
    {
      key: 'hud.armor_class',
      page: 'sheet',
      tab: null,
      category: 'HUD & Vitals',
      label: 'Armor Class (AC, Touch, Flat-Footed) Breakdown',
      summary: 'Inspect your Total AC, Touch AC, and Flat-Footed AC in the Character Spine, and click AC for the itemized AC bonus breakdown.',
      steps: [
        'Check Total, Touch, and Flat-Footed AC in the left Character Spine (or Quick Vitals drawer on mobile).',
        'Click the AC tile to inspect the full itemized AC Breakdown popover.'
      ],
      keywords: ['ac', 'armor class', 'ac breakdown', 'touch ac', 'flat-footed', 'flat footed', 'flat footed ac', 'defense breakdown'],
      aliases: ['check armor class', 'show ac breakdown', 'where is ac', 'touch and flat footed ac'],
      selectors: ['#calm-spine-defense-slot', '[data-action="calm:info"]']
    },
    {
      key: 'hud.conditions',
      page: 'sheet',
      tab: null,
      category: 'HUD & Vitals',
      label: 'Active Conditions & Effects Flyout',
      summary: 'Inspect all active conditions (Shaken, Sickened, Fatigued, Prone) and buff summaries from the Character Spine Effects bar.',
      steps: [
        'Click the Active Effects bar at the bottom of the Character Spine (or Quick Vitals on mobile).',
        'Toggle conditions or inspect active buff sources in the Effects Flyout.'
      ],
      keywords: ['conditions', 'condition', 'effects flyout', 'active conditions', 'status effects', 'debuff', 'shaken', 'sickened', 'fatigued', 'exhausted', 'prone'],
      aliases: ['view active conditions', 'open effects flyout', 'check status effects'],
      beforeHighlight: 'openMobileVitals',
      selectors: ['#calm-effects-btn', '[data-action="calm:effects-flyout"]', '#calm-mobile-vitals']
    },
    {
      key: 'hud.level_up',
      rulesets: ['all'],
      page: 'sheet',
      tab: 'tab-core',
      category: 'Build',
      label: 'Level Up / Add Class Level',
      summary: 'Add a new class level, roll HP, pick ability increases, and assign feats.',
      steps: [
        'Open the Build tab.',
        'Click + Add Level in the Level Progression card to choose your class, HP, and feats.'
      ],
      byRuleset: {
        dnd35: {
          label: 'Level Up / Add Class Level (1-20 & Epic 21+)',
          summary: 'Add a new class level (Base, Prestige, UA Variant, Epic 21+ ELH, or Custom Class), roll HP, pick ability increases, and assign feats.',
          keywords: ['level up', 'level', 'class', 'prestige class', 'multiclass', 'progression', 'gain level', 'epic', 'epic level'],
          aliases: ['add a level', 'how to level up', 'change class', 'epic progression']
        },
        pf1: {
          label: 'Level Up / Add Class Level (1-20)',
          summary: 'Add a new class level (Base, Prestige, Archetype, Favored Class Bonus, or Custom Class), roll HP, pick ability increases, and assign feats.',
          keywords: ['level up', 'level', 'class', 'prestige class', 'archetype', 'multiclass', 'progression', 'gain level', 'favored class'],
          aliases: ['add a level', 'how to level up', 'change class']
        },
        pf2: {
          label: 'Level Up (1-20)',
          summary: 'Advance your level, update proficiencies and HP, and choose Ancestry, Class, Skill, and General Feats.',
          keywords: ['level up', 'level', 'class', 'archetype', 'multiclass', 'progression', 'gain level'],
          aliases: ['add a level', 'how to level up', 'change class']
        }
      },
      keywords: ['level up', 'level', 'class', 'multiclass', 'progression', 'gain level'],
      aliases: ['add a level', 'how to level up', 'change class'],
      selectors: ['[data-action="hud:open-level-up-modal"]', '#calm-build-root'],
      runCommand: { command: 'open_level_up', label: 'Open Level Up' }
    },
    {
      key: 'hud.profile_identity',
      rulesets: ['all'],
      page: 'sheet',
      tab: null,
      category: 'HUD & Vitals',
      label: 'Profile, Race, Size, Alignment, Deity & Templates',
      summary: 'Edit character name, Portrait, Race, Templates, Size, Alignment, Gender, and Deity / Faith.',
      steps: [
        'Click your Portrait in the Character Spine (or open Build -> Identity & Ability Scores).',
        'Use the pickers to change Race, add Templates, roll/buy Ability Scores, or set Deity and Alignment.'
      ],
      byRuleset: {
        dnd35: {
          summary: 'Edit character name, Portrait, Race, Templates (LA/ECL), Size, Alignment, Gender, and Deity / Faith.',
          keywords: ['race', 'template', 'alignment', 'deity', 'faith', 'god', 'size', 'gender', 'profile', 'identity', 'name', 'la', 'ecl']
        },
        pf1: {
          summary: 'Edit character name, Portrait, Race, Templates (CR), Size, Alignment, Gender, and Deity / Faith.',
          keywords: ['race', 'template', 'alignment', 'deity', 'faith', 'god', 'size', 'gender', 'profile', 'identity', 'name', 'cr']
        },
        pf2: {
          label: 'Profile, Ancestry, Heritage, Background & Deity',
          summary: 'Edit character name, Portrait, Ancestry, Heritage, Background, Size, Alignment, and Deity.',
          keywords: ['ancestry', 'heritage', 'background', 'alignment', 'deity', 'faith', 'god', 'size', 'gender', 'profile', 'identity', 'name']
        }
      },
      keywords: ['race', 'template', 'alignment', 'deity', 'faith', 'god', 'size', 'gender', 'profile', 'identity', 'name'],
      aliases: ['change race', 'add template', 'pick deity', 'edit profile'],
      selectors: ['[data-action="hud:open-profile-edit"]', '#calm-topbar-left']
    },
    {
      key: 'hud.quest_notebook',
      page: 'sheet',
      tab: null,
      category: 'HUD & Vitals',
      label: 'Quest Logs & Character Notebook',
      summary: 'Open the full Quest Logs modal with Tag Mindmap and AI Chronicler, synced bidirectionally with your Campaign Hub.',
      steps: [
        'Click the Notes button in the Top Bar.',
        'Create logs, add #quest/#npc/#location tags, or use AI Chronicler.'
      ],
      keywords: ['notes', 'quest logs', 'notebook', 'journal', 'chronicler', 'session notes', 'log'],
      aliases: ['open notes', 'take a note', 'where are my notes'],
      selectors: ['[data-action="hud:open-quest-notebook"]']
    },
    {
      key: 'hud.settings',
      page: 'sheet',
      tab: null,
      category: 'HUD & Vitals',
      label: 'Settings, Theme, Gemini API Key & Backup/Data',
      summary: 'Switch Calm themes (Muted Slate, Obsidian & Bronze, Midnight Minimal) and dice speed, configure your Gemini BYOK API key, export/import Custom DB JSON, or inspect sourcebooks.',
      steps: [
        'Click the Settings gear button in the Top Bar.',
        'Switch between Appearance, AI Key, Backup & Data (Custom DB), and Sources tabs.'
      ],
      keywords: ['settings', 'api key', 'gemini', 'config', 'options', 'preferences', 'master db', 'theme', 'backup', 'obsidian', 'midnight', 'muted slate', 'dark mode'],
      aliases: ['set api key', 'open settings', 'where is api key', 'change theme', 'switch theme'],
      selectors: ['[data-action="hud:open-settings-modal"]']
    },
    {
      key: 'sheet.customize_layout',
      page: 'sheet',
      tab: null,
      category: 'HUD & Vitals',
      label: 'Customize Tab Layout & Card Order',
      summary: 'Reorder cards, toggle card visibility, and tune layout density in Play, Prep, Gear, or Build.',
      steps: [
        'Click the Layout button in the toolbar of Play, Prep, Gear, or Build.',
        'Move cards up or down, hide unused sections, or reset to the default layout.'
      ],
      keywords: ['customize layout', 'layout menu', 'reorder cards', 'hide card', 'card layout', 'compact layout'],
      aliases: ['reorder sheet cards', 'customize tab layout', 'hide a card'],
      selectors: ['[data-action="play:layout-menu"]', '[data-action="prep:layout-menu"]', '[data-action="gear:layout-menu"]', '[data-action="build:layout-menu"]']
    },

    // =========================================================================
    // 2. CHARACTER SHEET — PLAY TAB (tab-combat)
    // =========================================================================
    {
      key: 'combat.next_round',
      page: 'sheet',
      tab: 'tab-combat',
      category: 'Play',
      label: 'Next Round (Advance Turn & Buff Clocks)',
      summary: 'Advances combat by 1 round: decrements active buff durations, ticks periodic HP effects, resets action economy, and recharges cooldowns.',
      steps: [
        'Open the Play tab.',
        'Click Next Round in the Turn Bar (or type "nr" in Rule Master).'
      ],
      keywords: ['next round', 'end turn', 'new round', 'turn clock', 'advance round', 'tick buffs', 'nr'],
      aliases: ['pass turn', 'advance turn', 'decrease buff duration'],
      selectors: ['[data-action="play:next-round"]'],
      runCommand: { command: 'next_round', label: 'Advance Next Round' }
    },
    {
      key: 'combat.action_economy',
      rulesets: ['all'],
      page: 'sheet',
      tab: 'tab-combat',
      category: 'Play',
      label: 'Action Economy Tracker (Standard / Move / Swift / Immediate)',
      summary: 'Track spent Standard, Move, Swift, and Immediate actions during your turn; resets automatically on Next Round.',
      steps: [
        'In the Play Turn Bar, toggle Standard, Move, Swift, or Immediate pills as you spend actions.'
      ],
      byRuleset: {
        pf2: {
          label: '3-Action Economy & Reaction Tracker (1/2/3 Actions + Reaction)',
          summary: 'Track your 3 Actions and 1 Reaction per round during PF2e combat; resets automatically on Next Round.',
          steps: [
            'In the Play Turn Bar, toggle Action 1/2/3 and Reaction pills as you spend them.'
          ]
        }
      },
      keywords: ['action economy', 'standard action', 'move action', 'swift action', 'immediate action', 'full round'],
      aliases: ['track actions', 'spend swift action'],
      selectors: ['[data-action="combat:toggle-action"]']
    },
    {
      key: 'combat.offense_mode',
      page: 'sheet',
      tab: 'tab-combat',
      category: 'Play',
      label: 'Melee vs Ranged Offense Switch',
      summary: 'Toggle your Play Offense card between Melee weapons and Ranged weapons (with ammunition and range increments).',
      steps: [
        'In Play, click Melee or Ranged at the top of the Offense card.'
      ],
      keywords: ['melee', 'ranged', 'bow', 'archery', 'switch weapon mode', 'offense mode'],
      aliases: ['switch to ranged', 'switch to melee'],
      selectors: ['[data-action="combat:switch-offense-mode"]']
    },
    {
      key: 'combat.offhand',
      page: 'sheet',
      tab: 'tab-combat',
      category: 'Play',
      label: 'Off-Hand Weapon, Grip & Two-Weapon Fighting (TWF)',
      summary: 'Assign an Off-Hand weapon or Shield, switch One-Handed vs Two-Handed grip, and activate Two-Weapon Fighting penalties/bonuses.',
      steps: [
        'In Play, click Edit Sets on the Weapon Sets bar.',
        'Select your Off-Hand weapon and Grip (One-Handed, Two-Handed, or TWF).'
      ],
      keywords: ['offhand', 'off-hand', 'two-weapon fighting', 'twf', 'dual wield', 'grip', 'two handed', 'shield bash'],
      aliases: ['how to dual wield', 'equip offhand', 'change weapon grip', 'two weapon fighting'],
      beforeHighlight: 'openWeaponSetsEditor',
      selectors: ['#weapon-sets-editor', '[data-action="combat:weapon-set-activate"]', '#calm-btn-edit-sets']
    },
    {
      key: 'combat.weapons',
      page: 'sheet',
      tab: 'tab-combat',
      category: 'Play',
      label: 'Weapon Sets & Quick Loadout',
      summary: 'Switch between saved Weapon Sets (e.g., Sword & Board, Greatsword, Longbow) in a single click.',
      steps: [
        'In Play, click a saved Weapon Set chip or click Edit Sets to customize loadouts.'
      ],
      keywords: ['weapons', 'weapon sets', 'loadout', 'switch weapon', 'equip weapon', 'main hand'],
      aliases: ['change weapon', 'edit weapon sets'],
      selectors: ['[data-action="combat:weapon-set-activate"]', '#calm-btn-edit-sets']
    },
    {
      key: 'combat.add_weapon',
      page: 'sheet',
      tab: 'tab-inventory',
      category: 'Gear',
      label: 'Quick Add SRD Weapon or Shield',
      summary: 'Search the SRD compendium from the Gear tab to add a weapon or shield to your sheet immediately.',
      steps: [
        'Open the Gear tab and click + Add Item.',
        'Search for the weapon or shield and add it (or switch to Item Forge for magic enhancements).'
      ],
      keywords: ['add weapon', 'srd weapon', 'new weapon', 'add shield', 'weapon search'],
      aliases: ['buy a weapon', 'how to add a sword'],
      selectors: ['[data-action="inventory:open-compendium-drawer"]', '#calm-gear-root']
    },
    {
      key: 'combat.attacks',
      page: 'sheet',
      tab: 'tab-combat',
      category: 'Play',
      label: 'Attack, Full Attack & AoO Rolls',
      summary: 'Roll single attacks, iterative Full Attacks (BAB +6/+1, Haste, TWF), or Attacks of Opportunity with 3D dice and crit confirmation.',
      steps: [
        'In Play, click Attack, Full Attack, or AoO to roll with all active modifiers.'
      ],
      keywords: ['attack', 'full attack', 'aoo', 'attack of opportunity', 'roll attack', 'hit', 'damage roll', 'crit'],
      aliases: ['roll full attack', 'how to attack'],
      selectors: ['[data-action="combat:attack-chain-roll"]', '[data-action="combat:full-attack-roll"]', '[data-action="combat:roll-aoo"]']
    },
    {
      key: 'combat.power_attack',
      rulesets: ['dnd35'],
      page: 'sheet',
      tab: 'tab-combat',
      category: 'Play',
      label: 'Power Attack & Combat Expertise Controls',
      summary: 'Dial Power Attack (trade attack bonus for 1:1 or 1:2 two-handed damage) or Combat Expertise (trade attack for Dodge AC).',
      steps: [
        'In Play (Offense card), adjust Power Attack or Combat Expertise steppers before rolling.'
      ],
      keywords: ['power attack', 'combat expertise', 'trade bab', 'two handed damage'],
      aliases: ['use power attack', 'set combat expertise'],
      selectors: ['[data-action="combat:power-attack"]', '[data-action="combat:combat-expertise"]']
    },
    {
      key: 'combat.tactical_mods',
      page: 'sheet',
      tab: 'tab-combat',
      category: 'Play',
      label: 'Tactical Modifiers & Activation Modes (Rage, Flank, Smite)',
      summary: 'Toggle situational combat modifiers (Flanking, Charge, High Ground) and class activation modes (Rage, Bardic Music, Smite, Stances).',
      steps: [
        'In Play, click any modifier or activation chip (expand More Modifiers if needed).'
      ],
      keywords: ['tactical', 'modifiers', 'flanking', 'charge', 'rage', 'smite', 'bardic music', 'inspire courage', 'mode', 'activation'],
      aliases: ['turn on rage', 'toggle flanking', 'enable charge', 'class modes'],
      selectors: ['[data-action="combat:melee-fixed-toggle"]', '[data-action="combat:ranged-mod-toggle"]', '[data-action="combat:defense-mod-toggle"]']
    },
    {
      key: 'combat.saved_profiles',
      page: 'sheet',
      tab: 'tab-combat',
      category: 'Play',
      label: 'Saved Combat Profiles (Preset Buff/Mod Loadouts)',
      summary: 'Save your current combination of active buffs and tactical modifiers into a 1-click preset profile (e.g., "Boss Fight", "Stealth").',
      steps: [
        'Toggle your desired buffs and modifiers, then click Save Profile in Play.'
      ],
      keywords: ['profile', 'combat profile', 'save profile', 'preset', 'saved loadout', 'buff preset'],
      aliases: ['save buff preset', 'combat presets'],
      selectors: ['[data-action="combat:open-save-profile-modal"]']
    },
    {
      key: 'combat.buffs',
      page: 'sheet',
      tab: null,
      category: 'Right Dock & Buffs',
      label: 'Active Buffs & Right Dock Live Panel',
      summary: 'Add, toggle, pin, or edit spell/item buffs (Haste, Mage Armor, Divine Favor, Resist Energy) with automatic bonus stacking.',
      steps: [
        'Open the Right Dock (Live tab) and click + Buff (or + Add Buff).',
        'Pick a spell buff from Spotlight or type "buff: Haste" in Rule Master.'
      ],
      keywords: ['buff', 'buffs', 'add buff', 'haste', 'mage armor', 'shield of faith', 'resist energy', 'defense', 'dr', 'sr'],
      aliases: ['how to add a buff', 'where are buffs', 'toggle buff'],
      beforeHighlight: 'openLiveDock',
      selectors: ['[data-action="combat:open-add-buff"]', '#calm-right-rail', '#calm-effects-btn', '#calm-mobile-vitals']
    },
    {
      key: 'combat.routines_timers',
      page: 'sheet',
      tab: 'tab-combat',
      category: 'Right Dock & Buffs',
      label: 'Buff Routines, Spell Timers, Spell Matrix & Contingency',
      summary: 'Manage Morning Buff Routines in Prep (auto-run on Long Rest), and track Active Timers, Spell Matrix, and Contingency in Play.',
      steps: [
        'In Play, Active Timers (+ Timer / Round Controls), Spell Matrix, and Contingencies stay visible without cluttering the tab with Morning Routines.',
        'In Prep, use the Morning Routines pill (or Rest menu) to run or configure buffs that auto-cast after Long Rest; open a spell row menu to add a Routine, Matrix, or Contingency.'
      ],
      keywords: ['routine', 'buff routine', 'morning routine', 'spell timer', 'timer', 'timers', 'spell matrix', 'contingency', 'delayed spell', 'sustained spell', 'periodic timer'],
      aliases: ['add spell timer', 'run morning routine', 'configure contingency', 'load spell matrix', 'buff routines'],
      selectors: ['[data-action="e6:open-timer-modal"]', '[data-action="prep:open-routines-popover"]', '[data-action="play:round-menu"]']
    },
    {
      key: 'combat.turn_undead',
      rulesets: ['dnd35'],
      page: 'sheet',
      tab: 'tab-combat',
      category: 'Play',
      label: 'Turn / Rebuke Undead',
      summary: 'Roll Turn/Rebuke Undead checks and turning damage and track daily uses directly from Play or Prep.',
      steps: [
        'In Play (or Prep -> Turn Undead), click Turn Undead or Rebuke Undead.',
        'Daily uses automatically decrement and reset on Long Rest.'
      ],
      keywords: ['turn undead', 'rebuke undead', 'channeling', 'turning check', 'turning damage', 'bolster undead', 'turn elemental'],
      aliases: ['how to turn undead', 'roll turn undead', 'use turn undead'],
      selectors: ['[data-action="spells:roll-turn-undead"]', '#calm-play-root']
    },
    {
      key: 'combat.metamagic',
      page: 'sheet',
      tab: 'tab-combat',
      category: 'Play',
      label: 'Metamagic & Caster Tactical Modifiers',
      summary: 'Toggle Metamagic feats (Empower, Maximize, Quicken, Extend, Still, Silent) and caster modifiers before casting spells in Play.',
      steps: [
        'In Play (Spells card), toggle Metamagic chips under Caster Tactical Modifiers before clicking CAST.'
      ],
      keywords: ['metamagic', 'empower spell', 'maximize spell', 'quicken spell', 'extend spell', 'still spell', 'silent spell', 'metamagic rod', 'caster modifiers'],
      aliases: ['use metamagic', 'apply metamagic', 'apply empower spell', 'metamagic feats'],
      selectors: ['[data-action="combat:toggle-spell-cockpit-mod"]', '[data-action="combat:toggle-defensive-casting"]', '[data-action="combat:roll-sr-check"]', '#calm-play-root']
    },
    {
      key: 'combat.shield_block',
      page: 'sheet',
      tab: 'tab-combat',
      category: 'Play',
      label: 'Shield Block Reaction',
      summary: 'Trigger a Shield Block defensive modifier from the Play Offense/Defense chips.',
      steps: [
        'In Play, click the Shield Block chip when defending.'
      ],
      keywords: ['shield block', 'reaction', 'block'],
      aliases: ['use shield block'],
      selectors: ['[data-action="combat:defense-mod-toggle"]']
    },
    {
      key: 'combat.spells',
      page: 'sheet',
      tab: 'tab-combat',
      category: 'Play',
      label: 'Combat Spell Strip & Quick Cast',
      summary: 'Filter prepared/known spells by Offense, Control, or Support and cast them directly from Play with Save DC and attack rolls.',
      steps: [
        'In Play, switch Offense / Control / Support and click CAST (or type "cast: Fireball").'
      ],
      keywords: ['cast', 'cast spell', 'spell strip', 'offense spell', 'control spell', 'support spell', 'save dc'],
      aliases: ['how to cast a spell', 'quick cast'],
      selectors: ['#calm-play-spell-list', '[data-action="play:cast-spell"]', '#calm-play-spell-search']
    },
    {
      key: 'combat.companions',
      rulesets: ['all'],
      page: 'sheet',
      tab: 'tab-combat',
      category: 'Play',
      label: 'Companion Mini Sheet, Familiar, Special Mount & Wild Shape',
      summary: 'Inspect Animal Companions, Familiars, Special Mounts, and Fiendish Servants in the Play Companion drawer (AC, Speed, BAB, Init/Fort/Ref/Will, Abilities, Skills, Special Abilities, Feats & Tricks), roll checks and attacks, or manage Druid Wild Shape.',
      steps: [
        'In Play, expand the Companion drawer (or switch entity in the Character Spine) to roll Attacks, Full Attack, Initiative, Saves, and Skills.',
        'Use the Companion modal or Wild Shape card to configure progression, gear, or alternate forms.'
      ],
      byRuleset: {
        dnd35: {
          label: 'Companion Mini Sheet, Familiar, Special Mount & Wild Shape',
          summary: 'Inspect Animal Companions, Familiars, Special Mounts, and Fiendish Servants in the Play Companion drawer (AC, Speed, BAB, Init/Fort/Ref/Will, Abilities, Skills, Special Abilities, Feats & Tricks), roll checks and attacks, or manage Druid Wild Shape.',
          keywords: ['companion', 'mini sheet', 'animal companion', 'familiar', 'mount', 'fiendish servant', 'pet', 'companion skills', 'companion feats', 'wild shape', 'wildshape', 'alternate form', 'druid form', 'entity switch', 'switch entity']
        },
        pf1: {
          label: 'Companion, Familiar, Mount, Eidolon, Phantom & Wild Shape',
          summary: 'Inspect Animal Companions, Familiars, Mounts, Summoner Eidolons (Evolution Builder), Spiritualist Phantoms (Ectoplasmic/Incorporeal), and Druid Wild Shape in the Play Companion drawer.',
          keywords: ['companion', 'mini sheet', 'animal companion', 'familiar', 'mount', 'eidolon', 'phantom', 'evolution', 'spiritualist phantom', 'summoner eidolon', 'pet', 'companion skills', 'companion feats', 'wild shape', 'wildshape', 'alternate form', 'druid form', 'entity switch', 'switch entity']
        },
        pf2: {
          label: 'Animal Companion, Familiar & Eidolon',
          summary: 'Manage your PF2e Animal Companion, Familiar, or Eidolon from the Play Companion drawer.',
          keywords: ['companion', 'mini sheet', 'animal companion', 'familiar', 'eidolon', 'pet', 'entity switch', 'switch entity']
        }
      },
      keywords: ['companion', 'mini sheet', 'animal companion', 'familiar', 'mount', 'pet', 'companion skills', 'companion feats', 'wild shape', 'wildshape', 'alternate form', 'druid form', 'entity switch', 'switch entity'],
      aliases: ['add animal companion', 'companion stats', 'roll companion skill', 'how to wild shape', 'open familiar', 'switch to companion'],
      selectors: ['[data-action="play:toggle-drawer"]', '[data-action="calm:entity-switch"]', '#calm-play-drawers-slot', '[data-action="combat:open-wild-shape-modal"]', '[data-action="progression:open-companion-modal"]', '#calm-play-root']
    },
    {
      key: 'combat.pinned_skills',
      rulesets: ['all'],
      page: 'sheet',
      tab: 'tab-combat',
      category: 'Play',
      label: 'Pinned Combat Skills',
      summary: 'Quickly roll your most-used combat skills without leaving Play.',
      steps: [
        'In Play, scroll to the Skills card and click any pinned or quick skill chip to roll.'
      ],
      byRuleset: {
        dnd35: {
          summary: 'Quickly roll your most-used combat skills (Concentration, Tumble, Spot, Listen, Intimidate) without leaving Play.',
          keywords: ['pinned skills', 'combat skills', 'tumble', 'concentration', 'spot', 'listen']
        },
        pf1: {
          summary: 'Quickly roll your most-used combat skills (Perception, Stealth, Acrobatics, Spellcraft, Intimidate) without leaving Play.',
          keywords: ['pinned skills', 'combat skills', 'perception', 'stealth', 'acrobatics', 'spellcraft']
        },
        pf2: {
          summary: 'Quickly roll your most-used combat skills (Perception, Athletics, Acrobatics, Stealth, Intimidate) without leaving Play.',
          keywords: ['pinned skills', 'combat skills', 'perception', 'athletics', 'acrobatics', 'stealth']
        }
      },
      keywords: ['pinned skills', 'combat skills'],
      aliases: ['roll skill in combat'],
      selectors: ['[data-action="combat:skill-roll"]', '[data-action="combat:skill-unpin"]']
    },

    // =========================================================================
    // 3. DICE & LOGS DOCK (tab-dice)
    // =========================================================================
    {
      key: 'dice.tray',
      page: 'sheet',
      tab: null,
      category: 'Dice Tray',
      label: 'Dice & Logs Dock + 3D Dice Tray & Custom Roll Formulas',
      summary: 'Open or pin the Dice & Logs right dock (Live & Dice tabs), roll polyhedral dice pools (d4-d20) and custom formulas (e.g. 8d6+4), save roll templates, and customize dice speed or colors.',
      steps: [
        'Click Dice & Logs in the Top Bar (or switch to the Dice tab inside the Right Dock).',
        'Click dice buttons to build a pool or enter a custom formula and click ROLL DICE.'
      ],
      keywords: ['dice', 'dice tray', 'dice & logs', 'logs', '3d dice', 'roll dice', 'custom roll', 'formula', 'd20', 'd6', 'dice color', 'dice speed'],
      aliases: ['how to roll dice', 'open logs', 'change dice color', 'custom dice formula'],
      beforeHighlight: 'openDiceDock',
      selectors: ['#tab-dice', '#dice-roll-pool-btn', '#calm-dice-material-btn', '#calm-dice-fab']
    },

    // =========================================================================
    // 4. PREP TAB — SPELLS, MANEUVERS & SUBSYSTEMS (tab-spells)
    // =========================================================================
    {
      key: 'spells.manage',
      rulesets: ['all'],
      page: 'sheet',
      tab: 'tab-spells',
      category: 'Prep',
      label: 'Spells, Epic/Ritual Spells, Cleric Domains & 9-Discipline Command Center',
      summary: 'Manage Arcane, Divine (domain capabilities declared via V3 class schemas), Spontaneous, and Epic Lv 10 / Ritual spells, Cleric Domains (shown only for domain-granting classes), Tome of Battle maneuvers, and 5 official 3.5e subsystems.',
      steps: [
        'Open the Prep tab.',
        'Click + Learn or + Prep to open the Spell Picker (filter by class, My Selected Domains, or Epic Spells Lv 10), or type shorthand like "dragon breath, dmg 4d8" into Craft with Rule Master.'
      ],
      byRuleset: {
        pf1: {
          label: 'Spells, Extracts, Psychic Casting & Domains',
          summary: 'Manage PF1e Arcane, Divine, Alchemy, and Psychic spells, spellbooks, spontaneous known lists, and Cleric/Druid domains.',
          steps: [
            'Open the Prep tab.',
            'Click + Learn or + Prep to browse PF1e spells (filtered by class, domains, or opposition schools).'
          ],
          keywords: ['extracts', 'alchemy', 'psychic', 'spells', 'spellbook', 'prepared spells', 'known spells', 'divine spells', 'arcane', 'cleric domain', 'domains', 'spell picker'],
          aliases: ['add a spell', 'prepare spells', 'manage spells', 'choose domain', 'prepare extracts']
        },
        pf2: {
          label: 'Spells, Focus Spells & Cantrips',
          summary: 'Manage prepared or spontaneous spells, heightened slots, Focus Spells, and cantrips.',
          steps: [
            'Open the Prep tab to prepare or manage your active spells and cantrips.'
          ],
          keywords: ['spells', 'focus spells', 'cantrips', 'prepared spells', 'heightened', 'spell picker'],
          aliases: ['add a spell', 'prepare spells', 'manage spells', 'focus spell']
        }
      },
      keywords: ['spells', 'spellbook', 'prepared spells', 'known spells', 'divine spells', 'arcane', 'epic spells', 'ritual spells', 'level 10', 'cleric domain', 'domains', 'spell picker'],
      aliases: ['add a spell', 'prepare spells', 'epic spell', 'ritual spell', 'manage spells', 'choose domain'],
      selectors: ['#tab-spells', '#calm-prep-root']
    },
    {
      key: 'spells.slots',
      page: 'sheet',
      tab: 'tab-spells',
      category: 'Prep',
      label: 'Manage Spell Slots & Restore All Spells',
      summary: 'Adjust daily spell slots per level or restore all expended spell slots in one click.',
      steps: [
        'In Prep, click Slots to customize daily quotas, or open Rest & Recovery to restore expended slots.'
      ],
      keywords: ['spell slots', 'restore spells', 'refill slots', 'daily slots', 'slots per day'],
      aliases: ['edit spell slots', 'restore all spell slots'],
      selectors: ['[data-action="spells:open-slots-modal"]', '[data-action="spells:restore-all"]', '[data-action="prep:rest-menu"]']
    },
    {
      key: 'spells.maneuvers',
      rulesets: ['dnd35'],
      page: 'sheet',
      tab: 'tab-spells',
      category: 'Prep',
      label: 'Tome of Battle Maneuvers & Stances',
      summary: 'Learn martial maneuvers and stances grouped by Level 1-9 and Stances with RAW quotas (IL, Known/Stances/Readied caps), ready your encounter deck, and recover expended maneuvers.',
      steps: [
        'Open the Prep tab and expand Known Maneuvers & Stances to browse by level.',
        'Click per-level + Learn, toggle Readied in the deck, or click Recover All Maneuvers.'
      ],
      keywords: ['maneuver', 'maneuvers', 'stance', 'stances', 'tome of battle', 'warblade', 'crusader', 'swordsage', 'martial', 'known maneuvers', 'readied deck'],
      aliases: ['ready maneuvers', 'recover maneuvers', 'change stance', 'learn maneuver by level'],
      selectors: ['[data-action="spells:open-maneuver-picker"]', '[data-action="maneuver:recover-all"]', '#calm-prep-root']
    },
    {
      key: 'spells.subsystems',
      rulesets: ['dnd35'],
      page: 'sheet',
      tab: 'tab-spells',
      category: 'Prep',
      label: 'Other 5 Subsystems (Psionics, Binding, Incarnum, Shadow, Truenaming)',
      summary: 'Access Psionic Powers (PP), Pact Magic Vestiges, Incarnum Soulmelds & Essentia, Shadow Mysteries, and Truenaming Utterances.',
      steps: [
        'Open the Prep tab and use the subsystem cards (+ Learn, + Shape, or + Bind) for your active class.'
      ],
      keywords: ['psionics', 'power points', 'binding', 'vestige', 'incarnum', 'soulmeld', 'essentia', 'shadow magic', 'mystery', 'truenaming', 'utterance', 'subsystems'],
      aliases: ['open psionics', 'bind vestige', 'shape soulmeld'],
      selectors: ['[data-action="spells:subsys-open-picker"]', '[data-action="prep:subsys-info"]', '#calm-prep-root']
    },

    // =========================================================================
    // 5. GEAR & INVENTORY (tab-inventory)
    // =========================================================================
    {
      key: 'inventory.gear',
      rulesets: ['all'],
      page: 'sheet',
      tab: 'tab-inventory',
      category: 'Gear',
      label: 'Inventory, Body Slots & Companion Gear',
      summary: 'Equip magic items on Hero or Companion body slots, inspect V3 Rule Blocks (including enhancements like Fortification) by clicking a row, and manage Qty/Rename/Delete via the row menu.',
      steps: [
        'Open the Gear tab and switch Body Slots between Hero and Companion, or browse your Gear Pool below.',
        'Click any item row to inspect V3 Rule Blocks and open it in Rule Crafter; use the row Equip/Use button directly or the ⋯ menu for Qty +/-, Rename, and Delete.'
      ],
      byRuleset: {
        dnd35: {
          summary: 'Equip magic items on Hero or Companion body slots, manage your Gear Pool and Consumables, and toggle Wilding Clasps.',
          keywords: ['inventory', 'gear', 'equipment', 'body slots', 'silhouette', 'armor', 'ring', 'amulet', 'belt', 'cloak', 'companion gear', 'wilding clasp']
        },
        pf1: {
          summary: 'Equip magic items on the PF1e 14-slot body silhouette (Hero or Companion), and manage your Gear Pool and Consumables.',
          keywords: ['inventory', 'gear', 'equipment', 'body slots', 'silhouette', 'armor', 'ring', 'amulet', 'belt', 'cloak', 'companion gear', '14 slots']
        },
        pf2: {
          summary: 'Manage worn and held gear, invested magic items, Bulk encumbrance, and consumables.',
          keywords: ['inventory', 'gear', 'equipment', 'worn', 'held', 'bulk', 'invested', 'armor']
        }
      },
      keywords: ['inventory', 'gear', 'equipment', 'body slots', 'silhouette', 'armor', 'ring', 'amulet', 'belt', 'cloak', 'companion gear'],
      aliases: ['equip armor', 'equip magic item', 'where is inventory'],
      selectors: ['#calm-gear-root', '[data-action="gear:entity-view"]', '[data-action="gear:currency-popover"]']
    },
    {
      key: 'inventory.add_item',
      rulesets: ['all'],
      page: 'sheet',
      tab: 'tab-inventory',
      category: 'Gear',
      label: 'Add Item / Magic Item / Consumable & Item Forge',
      summary: 'Search SRD + mounted MIC packs, assemble composite weapons/armor in 0 tokens with natural language (e.g. "Mithral Chain Mail +5, Light Fortification"), or use catalog-grounded hybrid crafting for custom/MIC items.',
      steps: [
        'In Gear, click + Add Item to browse or type composite gear shorthand (base item, material, +bonus, enhancements) for instant 0-token RAW assembly.',
        'Use Item Forge to tune enhancement bonuses, materials (Mithral, Adamantine), and MIC Augmentation Crystals; Rule Master keeps base stats/prices RAW-exact even for custom extras.'
      ],
      byRuleset: {
        dnd35: {
          summary: 'Search the SRD + Magic Item Compendium to add gear, potions, wands, scrolls, or forge custom +1 to +10 magic weapons and armor.',
          steps: [
            'In Gear, click + Add Item to open the Compendium & Item Forge modal.',
            'Pick a base item or switch to Item Forge to add enhancement bonuses, materials (Mithral, Adamantine), and MIC Augmentation Crystals.'
          ],
          keywords: ['add item', 'buy item', 'magic item', 'item forge', 'potion', 'scroll', 'wand', 'mithral', 'adamantine', 'crystal', 'enhancement', 'consumable'],
          aliases: ['how to add an item', 'forge magic weapon', 'add potion', 'add crystal']
        },
        pf1: {
          summary: 'Search the PF1e OGL Compendium to add gear, potions, wands, scrolls, firearms, or forge custom +1 to +10 magic weapons and armor.',
          steps: [
            'In Gear, click + Add Item to open the Compendium & Item Forge modal.',
            'Pick a base item or switch to Item Forge to add enhancement bonuses, special properties (Agile, Keen, etc.), and materials (Mithral, Adamantine).'
          ]
        },
        pf2: {
          summary: 'Search the PF2e Equipment Compendium to add weapons, armor, consumables, and fundamental or property runes.'
        }
      },
      keywords: ['add item', 'buy item', 'magic item', 'item forge', 'potion', 'scroll', 'wand', 'mithral', 'adamantine', 'enhancement', 'consumable'],
      aliases: ['how to add an item', 'forge magic weapon', 'add potion'],
      selectors: ['[data-action="inventory:open-compendium-drawer"]', '#calm-gear-root']
    },
    {
      key: 'inventory.encumbrance',
      page: 'sheet',
      tab: 'tab-inventory',
      category: 'Gear',
      label: 'Encumbrance & Carrying Capacity',
      summary: 'Track total carried weight, Light / Medium / Heavy load thresholds, Max Dexterity bonus, Check Penalty, and movement speed adjustments.',
      steps: [
        'Open the Gear tab and click the Weight / Encumbrance pill in the toolbar to inspect carrying thresholds.'
      ],
      keywords: ['encumbrance', 'carrying capacity', 'carry weight', 'total weight', 'weight', 'light load', 'medium load', 'heavy load', 'overloaded'],
      aliases: ['check encumbrance', 'carrying limit', 'how much can i carry', 'weight limit'],
      selectors: ['[data-action="gear:encumbrance-info"]', '#calm-gear-root']
    },
    {
      key: 'gear.currency',
      page: 'sheet',
      tab: 'tab-inventory',
      category: 'Gear',
      label: 'Currency & Wealth (PP / GP / SP / CP)',
      summary: 'Add, subtract, or edit Platinum, Gold, Silver, and Copper coins from the Gear toolbar.',
      steps: [
        'Open the Gear tab and click the Currency pill in the toolbar to adjust PP, GP, SP, and CP.'
      ],
      keywords: ['currency', 'gold', 'gp', 'pp', 'sp', 'cp', 'coins', 'wealth', 'money', 'treasure'],
      aliases: ['edit gold', 'add gold', 'manage currency', 'change coins'],
      selectors: ['[data-action="gear:currency-popover"]', '#calm-gear-root']
    },

    // =========================================================================
    // 6. BUILD — CORE, FEATS, SKILLS & CUSTOM RULES (tab-core)
    // =========================================================================
    {
      key: 'core.feats_skills',
      rulesets: ['all'],
      page: 'sheet',
      tab: 'tab-core',
      category: 'Build',
      label: 'Ability Scores, Feats & Level Progression Table',
      summary: 'View and edit Ability Scores, review all character Feats, and inspect or edit your Level progression rows.',
      steps: [
        'Open the Build tab.',
        'Use Level Progression to click + Add Level or any pending feat pill (or type "feat: Power Attack" in Rule Master).'
      ],
      byRuleset: {
        dnd35: {
          summary: 'View and edit Ability Scores, review all character Feats and Flaws, and inspect or edit your Level 1-20+ (and Epic 21+ ELH) progression rows.',
          keywords: ['feats', 'feat', 'add feat', 'flaw', 'flaws', 'ability scores', 'str', 'dex', 'con', 'int', 'wis', 'cha', 'progression table'],
          aliases: ['how to add a feat', 'where are feats', 'edit ability scores', 'add flaw']
        },
        pf1: {
          summary: 'View and edit Ability Scores, review all character Feats and Character Traits, and inspect or edit your Level 1-20 progression rows.',
          keywords: ['feats', 'feat', 'add feat', 'trait', 'traits', 'character trait', 'ability scores', 'str', 'dex', 'con', 'int', 'wis', 'cha', 'progression table']
        },
        pf2: {
          summary: 'View and edit Ability Scores and manage Ancestry, Class, General, and Skill Feats across levels 1-20.'
        }
      },
      keywords: ['feats', 'feat', 'add feat', 'ability scores', 'str', 'dex', 'con', 'int', 'wis', 'cha', 'progression table'],
      aliases: ['how to add a feat', 'where are feats', 'edit ability scores'],
      selectors: ['#calm-build-root', '[data-action="hud:open-level-up-modal"]']
    },
    {
      key: 'core.skills',
      page: 'sheet',
      tab: 'tab-core',
      category: 'Build',
      label: 'Skills, Ranks, Filters & Custom Skills',
      summary: 'Allocate skill ranks, filter by Class Skills or Trained skills, roll skill checks, or add a Custom Skill.',
      steps: [
        'In Build, scroll to the Skills card.',
        'Filter by All / Class / Trained, adjust ranks, or click + Custom.'
      ],
      keywords: ['skills', 'skill ranks', 'class skills', 'trained', 'custom skill', 'roll skill', 'skill points'],
      aliases: ['spend skill points', 'add custom skill', 'where are skills'],
      selectors: ['[data-action="build:skill-filter"]', '[data-action="prog:open-custom-skill-modal"]', '#calm-build-skills-card']
    },
    {
      key: 'build.table_rules',
      rulesets: ['all'],
      page: 'sheet',
      tab: 'tab-core',
      category: 'Build',
      label: 'Table & House Rules (HP, Feats, BAB, Skills, Casting)',
      summary: 'Configure table and house rules such as Fractional BAB/Saves, Retroactive Int skill points, and HP roll rules.',
      steps: [
        'Open the Build tab and click Rules in the toolbar to configure Table & House Rules.'
      ],
      byRuleset: {
        dnd35: {
          summary: 'Configure table and house rules such as Fractional BAB/Saves, Retroactive Int skill points, Flaw slots, Skill Consolidation, and HP roll rules.',
          keywords: ['house rules', 'table rules', 'fractional bab', 'retroactive int', 'hp rule', 'flaws rule', 'skill consolidation']
        },
        pf1: {
          summary: 'Configure table and house rules such as Fractional BAB/Saves, Background Skills, Elephant in the Room / Feat Tax, and HP roll rules.',
          keywords: ['house rules', 'table rules', 'fractional bab', 'background skills', 'feat tax', 'hp rule']
        },
        pf2: {
          label: 'Table & Variant Rules',
          summary: 'Configure Free Archetype, Gradual Ability Boosts, and campaign table rules.',
          keywords: ['house rules', 'table rules', 'free archetype', 'gradual ability boosts']
        }
      },
      keywords: ['house rules', 'table rules', 'fractional bab', 'retroactive int', 'hp rule'],
      aliases: ['open table rules', 'change house rules', 'enable fractional bab'],
      selectors: ['[data-action="build:rules-menu"]', '#calm-build-root']
    },
    {
      key: 'settings.rule_crafter',
      page: 'sheet',
      tab: null,
      category: 'Custom Rules & Homebrew',
      label: 'Rule Crafter & Deterministic V3 Text Scriber',
      summary: 'Create, edit, or deterministically parse custom feats, spells, shorthand damage expressions (e.g. "dragon breath, dmg 4d8"), magic items, classes, buffs, and monsters into Pure V3 Rule Blocks or Craft with Rule Master.',
      steps: [
        'Open any entity popover and click Open in Rule Crafter, type shorthand in Rule Master, or open Settings -> Backup & Data to export your Custom DB (.json).',
        'Use Rule Crafter for visual V3 blocks, or Craft with Rule Master to scribe deterministically (0 tokens) or query Gemini.'
      ],
      keywords: ['rule crafter', 'homebrew', 'custom rule', 'custom feat', 'custom spell', 'custom item', 'create rule', 'v3 blocks', 'master db', 'parse text', 'scribe', 'dmg'],
      aliases: ['how to make homebrew', 'open rule crafter', 'edit a feat', 'craft custom item', 'parse rule text'],
      selectors: ['[data-action="hud:open-settings-modal"]', '[data-action="crafter:open"]', '[data-action="calm-set:export-db"]']
    },

    // =========================================================================
    // 7. CAMPAIGN HUB & QUEST LOGS (hub.html)
    // =========================================================================
    {
      key: 'hub.new_character',
      page: 'hub',
      tab: null,
      category: 'Campaign Hub',
      label: 'Create Character or Import Bestiary Monster',
      summary: 'Create a new PC sheet from a blank template or import official Bestiary monsters/NPCs for the active ruleset.',
      steps: [
        'Click New Character / Monster in the Hub header.',
        'Choose Blank Template (Manual) for a PC or Rule Master Bestiary to import an NPC/monster.'
      ],
      keywords: ['new character', 'create character', 'monster', 'bestiary', 'npc', 'import monster'],
      aliases: ['how to create a character', 'add a monster'],
      selectors: ['[data-action="hub:open-new-char"]']
    },
    {
      key: 'hub.view_mode',
      page: 'hub',
      tab: null,
      category: 'Campaign Hub',
      label: 'Card View vs DM Table View',
      summary: 'Switch between visual Party Cards and a compact DM Encounter Table for fast HP/Initiative tracking.',
      steps: [
        'Click Card View or DM Table in the Hub toolbar.'
      ],
      keywords: ['card view', 'dm table', 'party table', 'encounter view', 'view mode'],
      aliases: ['switch to dm table', 'party overview'],
      selectors: ['#view-mode-card-btn', '#view-mode-dm-btn']
    },
    {
      key: 'hub.campaigns',
      page: 'hub',
      tab: null,
      category: 'Campaign Hub',
      label: 'Campaigns & Multiplayer Invites',
      summary: 'Create or edit campaigns, organize sub-campaigns, and generate invite links/codes for your players.',
      steps: [
        'Use the Campaign buttons in the Hub header to create, edit, or invite players to your table.'
      ],
      keywords: ['campaign', 'invite', 'multiplayer', 'invite link', 'join campaign', 'players', 'party'],
      aliases: ['invite players', 'create campaign', 'share campaign'],
      selectors: ['[data-action="hub:open-invite"]', '[data-action="hub:open-new-campaign"]', '[data-action="hub:open-edit-campaign"]']
    },
    {
      key: 'hub.companions',
      rulesets: ['all'],
      page: 'hub',
      tab: null,
      category: 'Campaign Hub',
      label: 'Party Companion, Familiar & Mount Cards',
      summary: 'View owner-badged Companion cards in Hub Card View, roll 3D attacks/saves, and adjust HP (DM or owner).',
      steps: [
        'Switch to Card View in the Hub toolbar to see bound Companion cards alongside their owner.',
        'Click any attack, save, or HP button on a Companion card; open the owner\'s sheet to edit gear or progression.'
      ],
      byRuleset: {
        dnd35: {
          summary: 'View owner-badged Animal Companion, Familiar, Special Mount, and Fiendish Servant cards in Hub Card View, roll 3D attacks/saves, and adjust HP (DM or owner).',
          keywords: ['companion', 'animal companion', 'familiar', 'mount', 'special mount', 'fiendish servant', 'pet', 'companion card']
        },
        pf1: {
          label: 'Party Companion, Familiar, Mount, Eidolon & Phantom Cards',
          summary: 'View owner-badged Animal Companion, Familiar, Mount, Eidolon, and Phantom cards in Hub Card View, roll 3D attacks/saves, and adjust HP (GM or owner).',
          keywords: ['companion', 'animal companion', 'familiar', 'mount', 'eidolon', 'phantom', 'pet', 'companion card']
        },
        pf2: {
          label: 'Party Animal Companion, Familiar & Eidolon Cards',
          summary: 'View owner-badged Animal Companion, Familiar, and Eidolon cards in Hub Card View, roll checks, and adjust HP (GM or owner).',
          keywords: ['companion', 'animal companion', 'familiar', 'eidolon', 'pet', 'companion card']
        }
      },
      keywords: ['companion', 'animal companion', 'familiar', 'mount', 'pet', 'companion card'],
      aliases: ['party companions', 'companion hp in hub', 'roll companion in hub', 'where is my familiar'],
      selectors: ['[data-action="hub:roll-companion-attack"]', '[data-action="hub:roll-companion-check"]', '#view-mode-card-btn']
    },
    {
      key: 'hub.dm_buff_push',
      page: 'hub',
      tab: null,
      category: 'Campaign Hub',
      label: 'DM Buff & Condition Push + Live Ack Log',
      summary: 'Push SRD spells, conditions, or custom Rule Crafter buffs from the Campaign Hub to one or more party sheets in real time and monitor delivery in the Ack Log.',
      steps: [
        'Click Push Buff / Condition in the Hub toolbar (or type "/buff <name>" in Rule Master).',
        'Select target party members, pick a buff or quick condition, and click Send; open the Ack Log to inspect or revoke active pushes.'
      ],
      keywords: ['push buff', 'dm buff', 'send buff', 'push condition', 'apply condition', 'ack log', 'buff log', 'revoke buff', 'condition push', 'dm push'],
      aliases: ['push buff to players', 'apply condition from hub', 'open dm buff log', 'revoke pushed buff'],
      selectors: ['[data-action="hub:open-dm-buff-modal"]', '[data-action="hub:open-dm-buff-log"]']
    },
    {
      key: 'hub.notes',
      page: 'hub',
      tab: null,
      category: 'Campaign Hub',
      label: 'Campaign Quest Logs, Tag Mindmap & Chronicler',
      summary: 'Write quick session notes, browse pinned logs, explore the relational Tag Mindmap, or run AI Chronicler synthesis.',
      steps: [
        'Use the inline Quest Logs panel on the right, or click Expand to open the full Quest Logs & Tag Mindmap modal.'
      ],
      keywords: ['notes', 'quest logs', 'mindmap', 'chronicler', 'session log', 'campaign notes', 'lore'],
      aliases: ['open campaign notes', 'where are quest logs', 'tag mindmap'],
      selectors: ['#hub-inline-notes-panel', '#hub-notes-tab-write', '[data-action="notes:open-modal"]']
    },
    {
      key: 'hub.dice_tray',
      page: 'hub',
      tab: null,
      category: 'Campaign Hub',
      label: 'Hub 3D Dice Tray & Custom Formulas',
      summary: 'Roll 3D dice pools or custom DM formulas directly from the Campaign Hub.',
      steps: [
        'Use the Custom Dice Tray card on the Hub or expand Custom Formula & Targeted Roll.'
      ],
      keywords: ['dice', 'dice tray', 'roll dice', 'formula', '3d dice'],
      aliases: ['roll dice in hub'],
      selectors: ['#hub-inline-dice-panel', '#hub-formula-drawer-toggle']
    },
    {
      key: 'hub.settings',
      rulesets: ['all'],
      page: 'hub',
      tab: null,
      category: 'Campaign Hub',
      label: 'Hub Settings, Rules Options, API Key & Campaign Rule Crafter',
      summary: 'Configure ruleset house rules (such as Skill Consolidation on 3.5e), set your Gemini/Tavily API keys, export campaign bundles, or open DM Rule Crafter inside Hub Settings.',
      steps: [
        'Click Settings in the Hub header for skill rules, API key, bundle export, and the DM Rule Pack Manager / Rule Crafter.'
      ],
      byRuleset: {
        dnd35: {
          keywords: ['settings', 'api key', 'skill consolidation', 'export', 'import', 'campaign pack', 'rule crafter'],
          aliases: ['hub settings', 'export campaign', 'consolidated skills']
        },
        pf1: {
          summary: 'Configure PF1e feat cadence, Fractional BAB, 8-book OGL sourcebooks (CRB/APG/B1/UM/UC/ACG/PU/OA), API keys, bundle exports, and the DM Rule Crafter.',
          keywords: ['settings', 'api key', 'export', 'import', 'campaign pack', 'rule crafter', 'background skills', 'feat tax'],
          aliases: ['hub settings', 'export campaign']
        },
        pf2: {
          summary: 'Configure PF2e house rules (such as Free Archetype and Automatic Bonus Progression), API keys, bundle exports, and campaign packs.',
          keywords: ['settings', 'api key', 'export', 'import', 'campaign pack', 'free archetype'],
          aliases: ['hub settings', 'export campaign']
        }
      },
      keywords: ['settings', 'api key', 'export', 'import', 'campaign pack', 'rule crafter'],
      aliases: ['hub settings', 'export campaign'],
      selectors: ['[data-action="hub:open-settings"]', '[data-action="hub:open-rule-crafter"]']
    },

    // =========================================================================
    // 8. RULE CRAFTER STUDIO (forge_sandbox.html) — Navigation Only
    // =========================================================================
    {
      key: 'crafter.blocks',
      page: 'crafter',
      tab: null,
      category: 'Rule Crafter',
      label: 'Add, Wrap & Reorder V3 Rule Blocks',
      summary: 'Open the left Rule Bricks toolbox to snap, wrap, and reorder entry blocks on the canvas. Use the Rule Master panel for guided crafting.',
      steps: [
        'Choose an Entry Hat Block or a brick from the left toolbox to add it to the canvas.',
        'Use block controls to expand, reorder, wrap, duplicate, or remove blocks.'
      ],
      keywords: ['blocks', 'rule blocks', 'add block', 'when', 'condition', 'modes', 'powers', 'v3', 'formula', 'formulas', 'expression'],
      aliases: ['how to add a block', 'conditional bonus', 'formula expression'],
      selectors: ['[data-action="toolbox-add-brick"]', '[data-action="toolbox-hat"]', '[data-action="wrap-block-when"]']
    },
    {
      key: 'crafter.chassis',
      rulesets: ['all'],
      page: 'crafter',
      tab: null,
      category: 'Rule Crafter',
      label: 'Weapon & Armor Chassis Panel',
      summary: 'Edit base weapon/armor selection, special material, enhancement bonus, and catalog enchantments in the chassis section.',
      steps: [
        'Adjust base item, material, enhancement bonus, and enchantments inside the Chassis card.'
      ],
      keywords: ['chassis', 'material', 'enhancement', 'enchantment', 'base weapon', 'base armor', 'damage die'],
      aliases: ['weapon chassis', 'armor chassis', 'change material'],
      selectors: ['#fs-facets']
    },
    {
      key: 'crafter.undo_redo',
      page: 'crafter',
      tab: null,
      category: 'Rule Crafter',
      label: 'Undo / Redo & Live Character Diff Preview',
      summary: 'Step backward/forward through edits and open Live Preview to inspect computed character changes before saving.',
      steps: [
        'Use Undo / Redo in the toolbar or toggle Live Preview to inspect real stat changes.'
      ],
      keywords: ['undo', 'redo', 'preview', 'live preview', 'diff', 'test rule'],
      aliases: ['preview rule changes', 'undo edit'],
      selectors: ['[data-action="undo"]', '[data-action="redo"]', '[data-action="toggle-live"]']
    },
    {
      key: 'crafter.examples_json',
      page: 'crafter',
      tab: null,
      category: 'Rule Crafter',
      label: 'Examples Library & JSON Import / Copy',
      summary: 'Browse ready-made rule templates, or import and copy entry JSON directly from the toolbar.',
      steps: [
        'Click Examples to load a template, or use Import JSON / Copy JSON in the toolbar.'
      ],
      keywords: ['examples', 'templates', 'json', 'import json', 'copy json', 'guide'],
      aliases: ['show rule examples', 'export json'],
      selectors: ['[data-action="toggle-guide"]', '[data-action="toggle-import-json"]', '[data-action="copy-json"]']
    },
    {
      key: 'pf1.combat_maneuvers',
      page: 'sheet',
      tab: 'tab-combat',
      category: 'PF1e',
      label: 'CMB & CMD (Combat Maneuver Bonus & Defense)',
      summary: 'View your PF1e CMB in Play Combat Checks and your CMD (plus Flat-Footed CMD) in the Character Spine Special Defenses and Play Combat Checks.',
      steps: [
        'Check Special Defenses in the left Character Spine for CMD (FF).',
        'Open the Play tab to view and roll CMB and Concentration checks alongside CMD.'
      ],
      keywords: ['cmb', 'cmd', 'combat maneuver', 'combat maneuver bonus', 'combat maneuver defense', 'cmb nerede', 'cmd nerede'],
      aliases: ['where is cmb', 'where is cmd', 'cmb nerede', 'cmd nerede'],
      selectors: ['#calm-spine-defense-slot', '#calm-play-root']
    },
    {
      key: 'pf1.tactical_toggles',
      page: 'sheet',
      tab: 'tab-combat',
      category: 'PF1e',
      label: 'Power Attack, Deadly Aim & Combat Expertise Toggles (PF1e)',
      summary: 'In PF1e, Power Attack, Deadly Aim, and Combat Expertise work as auto-scaled toggle chips that scale automatically with BAB.',
      steps: [
        'Open Play and click the Power Attack, Deadly Aim (ranged), or Combat Expertise toggle chip under Modifiers.'
      ],
      keywords: ['power attack', 'combat expertise', 'deadly aim', 'power attack toggle', 'combat expertise toggle', 'pf1 power attack', 'bab scaling'],
      aliases: ['use power attack', 'toggle deadly aim', 'use deadly aim', 'pf1 power attack'],
      selectors: ['[data-action="combat:power-attack"]', '[data-action="combat:deadly-aim"]', '[data-action="combat:combat-expertise"]']
    },
    {
      key: 'pf1.concentration',
      page: 'sheet',
      tab: 'tab-combat',
      category: 'PF1e',
      label: 'Concentration Checks (CL + Casting Modifier)',
      summary: 'In PF1e, Concentration is not a skill — it uses Caster Level + key casting ability modifier in Play Combat Checks.',
      steps: [
        'Open the Play tab and check Conc in the Combat Checks strip.'
      ],
      keywords: ['concentration', 'pf1 concentration', 'concentration check', 'casting defensively'],
      aliases: ['where is concentration', 'how to roll concentration', 'concentration check pf1'],
      selectors: ['#calm-play-root']
    },
    {
      key: 'pf1.channel_energy',
      page: 'sheet',
      tab: 'tab-combat',
      category: 'PF1e',
      label: 'Channel Energy (Positive / Negative)',
      summary: 'Roll PF1e Channel Positive or Negative Energy (dice, Will DC, 30-ft. burst) and track daily uses in Play.',
      steps: [
        'Open Play and click Channel next to Channel Positive/Negative Energy.'
      ],
      keywords: ['channel energy', 'positive energy', 'negative energy', 'cleric channel', 'channel uses'],
      aliases: ['how to channel energy', 'roll channel energy', 'channel energy uses'],
      selectors: ['[data-action="spells:roll-channel-energy"]', '#calm-play-root']
    },
    {
      key: 'pf1.favored_class_bonus',
      page: 'sheet',
      tab: 'tab-core',
      category: 'PF1e',
      label: 'Favored Class Bonus (FCB)',
      summary: 'Choose +1 HP or +1 Skill point per active class level in Build -> Level Progression.',
      steps: [
        'Open the Build tab and expand Level Progression.',
        'Use the FCB selector (+1 HP or +1 Skill) on each active level row.'
      ],
      keywords: ['favored class', 'favored class bonus', 'fcb', 'bonus hp', 'bonus skill'],
      aliases: ['set favored class bonus', 'favored class bonus', 'where is fcb'],
      selectors: ['#calm-build-root']
    },
    {
      key: 'pf1.traits',
      page: 'sheet',
      tab: 'tab-core',
      category: 'PF1e',
      label: 'Character Traits (2-Trait Cap & Unique Categories)',
      summary: 'Add or remove PF1e character traits (default cap 2, one per category, non-stacking Trait bonus type) in Build -> Level Progression.',
      steps: [
        'Open the Build tab and click + Trait (X/2) below Level Progression.',
        'Search and select up to 2 traits from distinct categories.'
      ],
      keywords: ['trait', 'traits', 'character trait', 'character traits', 'trait bonus'],
      aliases: ['add trait', 'pick traits', 'traits', 'where are traits'],
      selectors: ['[data-action="build:open-trait-picker"]', '#calm-build-root']
    },
    {
      key: 'pf1.archetypes',
      page: 'sheet',
      tab: 'tab-core',
      category: 'PF1e',
      label: 'Class Archetypes',
      summary: 'Apply or remove stackable class archetypes that replace or alter base class features; conflicting archetypes are blocked automatically.',
      steps: [
        'Open the Build tab and click Archetypes below Level Progression.',
        'Toggle archetypes for your active classes; conflicts are flagged automatically.'
      ],
      keywords: ['archetype', 'archetypes', 'class archetype', 'archetype ekle', 'archetype nasil eklenir', 'replace class feature'],
      aliases: ['how to add archetype', 'archetype nasıl eklenir', 'manage archetypes', 'add archetype'],
      selectors: ['[data-action="build:open-archetype-picker"]', '#calm-build-root']
    },
    {
      key: 'pf1.feature_pools',
      page: 'sheet',
      tab: 'tab-core',
      category: 'PF1e',
      label: 'Feature Pools (Rage Powers, Rogue Talents, Hexes, Discoveries)',
      summary: 'Pick class feature pool options (Rage Powers, Rogue Talents, Hexes, Discoveries, Revelations, Mercies) right below Level Progression.',
      steps: [
        'Open the Build tab and click the pool button (e.g. + Rage Power or + Rogue Talent) under Level Progression.',
        'Search and toggle pool abilities; picks persist across reloads.'
      ],
      keywords: ['feature pool', 'rage power', 'rogue talent', 'hex', 'discovery', 'revelation', 'mercy', 'pool pick'],
      aliases: ['pick rage power', 'add rogue talent', 'pick witch hex', 'alchemist discovery'],
      selectors: ['[data-action="build:open-pool-picker"]', '#calm-build-root']
    },
    {
      key: 'pf1.body_slots',
      rulesets: ['pf1'],
      page: 'sheet',
      tab: 'tab-inventory',
      category: 'PF1e',
      label: '14 Body Slots (PF1e Gear Grid)',
      summary: 'In PF1e, the Gear tab automatically switches to the 14-slot PF1e body grid (7 left + 7 right + 2 hands, including Headband, Body, and Chest).',
      steps: [
        'Open the Gear tab to equip items across all 14 PF1e body slots plus Weapon and Shield.'
      ],
      keywords: ['14 body slots', 'headband slot', 'chest slot', 'pf1 gear', 'pf1 slots', 'body slots'],
      aliases: ['where is headband slot', 'pf1 equipment slots', '14 slots'],
      selectors: ['#calm-gear-root']
    },
    {
      key: 'pf1.firearms_grit',
      rulesets: ['pf1'],
      page: 'sheet',
      tab: 'tab-combat',
      category: 'PF1e',
      label: 'Firearms, Misfire/Broken & Grit / Panache',
      summary: 'Track PF1e Firearm Touch AC range, Misfire/Broken condition (-2 atk, 20/x2 crit, +4 misfire), and Gunslinger Grit / Swashbuckler Panache pools in the PF1e Class Mechanics strip.',
      steps: [
        'Open Play and locate the PF1e Class Mechanics strip.',
        'Click Misfire! / Clear Broken on the Firearm panel, or use - / + on Grit / Panache.'
      ],
      keywords: ['firearm', 'firearms', 'misfire', 'broken firearm', 'grit', 'panache', 'gunslinger', 'swashbuckler'],
      aliases: ['firearm misfire', 'toggle broken firearm', 'grit pool', 'panache pool'],
      selectors: ['#pf1-class-mechanics-strip', '[data-action="pf1ui:firearm-broken"]']
    },
    {
      key: 'pf1.class_mechanics',
      rulesets: ['pf1'],
      page: 'sheet',
      tab: 'tab-combat',
      category: 'PF1e',
      label: 'PF1e Class Mechanics Strip (Burn, Mental Focus, Flexibility, Spirit, Bombs)',
      summary: 'Manage Kineticist Burn, Occultist Mental Focus allocations, Brawler Martial Flexibility temporary feats, Medium Spirit & Influence, and Alchemist Bombs from Play.',
      steps: [
        'Open Play and scroll to the PF1e Class Mechanics strip to adjust pools, allocate focus, toggle temp feats, or channel spirits.'
      ],
      keywords: ['kineticist burn', 'mental focus', 'martial flexibility', 'medium spirit', 'alchemist bombs', 'pf1 class mechanics'],
      aliases: ['track burn', 'allocate mental focus', 'toggle martial flexibility', 'channel spirit'],
      selectors: ['#pf1-class-mechanics-strip', '[data-action="pf1ui:pool-adjust"]']
    },
    {
      key: 'pf1.phantom',
      rulesets: ['pf1'],
      page: 'sheet',
      tab: 'tab-core',
      category: 'PF1e',
      label: 'Spiritualist Phantom (Ectoplasmic / Incorporeal & Emotional Focus)',
      summary: 'Configure a Spiritualist Phantom companion in the Companion modal: toggle Ectoplasmic vs. Incorporeal manifestation phases and choose one of the 7 OA Emotional Focuses.',
      steps: [
        'Open the Companion modal, select Phantom, and switch to the Phantom tab.',
        'Toggle Ectoplasmic or Incorporeal phase, pick an Emotional Focus, and click Save / Bind.'
      ],
      keywords: ['phantom', 'spiritualist phantom', 'ectoplasmic', 'incorporeal', 'emotional focus'],
      aliases: ['configure phantom', 'bind phantom', 'phantom phase'],
      selectors: ['#calm-phantom-builder', '[data-action="calm-comp:phantom-phase"]']
    },
    {
      key: 'crafter.synergy',
      page: 'crafter',
      tab: null,
      category: 'Rule Crafter',
      label: 'Cross-Ability Links & Conditional Blocks',
      summary: 'Link one ability or feature to another using the block editor controls in Rule Crafter.',
      steps: [
        'Open the source block and choose the cross-ability modifier or conditional branch control in the canvas.'
      ],
      keywords: ['synergy', 'double damage', 'damage multiplier', 'modify another ability', 'hasBuff', 'link ability', 'cross ability'],
      aliases: ['how to double ability damage', 'one power doubles another', 'cross power synergy'],
      selectors: ['[data-action="add-block"]', '[data-action="wrap-block-when"]']
    },
    {
      key: 'crafter.formulas',
      page: 'crafter',
      tab: null,
      category: 'Rule Crafter',
      label: 'Formula Editor Controls',
      summary: 'Switch a numeric block field into Formula mode and open the inline variable reference button to insert supported scaling tokens.',
      steps: [
        'Click the formula toggle next to a numeric field and pick variables from the inline reference popover.'
      ],
      keywords: ['max spell level', 'maxSpellLevel', '@hd', '@cl', 'formula variables', 'clamp', 'floor'],
      aliases: ['what formula variables exist', 'how to use max spell level', 'formula syntax'],
      selectors: ['[data-action="add-block"]', '[data-action="toggle-guide"]']
    },
    {
      key: 'crafter.passive_powers',
      page: 'crafter',
      tab: null,
      category: 'Rule Crafter',
      label: 'Sub-Powers & Usage Controls',
      summary: 'Manage sub-power entries, action types, and usage modes inside the Sub-Powers section of the canvas.',
      steps: [
        'Expand the Sub-Powers section to switch a sub-power between Passive and active usage modes.'
      ],
      keywords: ['passive power', 'blindsense', 'energy resistance', 'defense and saves', 'sense / movement', 'conditional save'],
      aliases: ['where do passive powers show', 'where does blindsense show', 'passive sub-power'],
      selectors: ['[data-action="add-block"]']
    },
    // =========================================================================
    // 9. CHRONICLER 2.0 NAVIGATION (Hub & Sheet Notes)
    // =========================================================================
    {
      key: 'hub.chronicle.graph',
      rulesets: ['all'],
      page: 'hub',
      tab: null,
      category: 'Chronicler',
      label: 'Story Graph & Caseboard',
      summary: 'Explore typed entities (PC, NPC, Place, Faction, Quest, Item, Creature) and directed campaign relationships.',
      steps: [
        'Open Campaign Notes and switch to the Story Graph / Caseboard view.'
      ],
      keywords: ['story graph', 'caseboard', 'relationships', 'mindmap', 'entities', 'npc graph'],
      aliases: ['show story graph', 'character relationships', 'open caseboard'],
      selectors: ['#hub-graph-mode-story', '#hub-mindmap-svg']
    },
    {
      key: 'hub.chronicle.timeline',
      rulesets: ['all'],
      page: 'hub',
      tab: null,
      category: 'Chronicler',
      label: 'Campaign Timeline & Story Arcs',
      summary: 'Browse session-anchored events filtered by Session, Story Arc, or Entity Trace.',
      steps: [
        'Open Campaign Notes and switch to the Timeline view.'
      ],
      keywords: ['timeline', 'story arcs', 'session history', 'chronology', 'entity trace'],
      aliases: ['show timeline', 'campaign timeline', 'trace npc'],
      selectors: ['#hub-modal-tab-timeline', '#hub-timeline-list']
    },
    {
      key: 'hub.chronicle.voice',
      rulesets: ['all'],
      page: 'hub',
      tab: null,
      category: 'Chronicler',
      label: 'Quick-Jot & Voice Notes',
      summary: 'Capture quick micro-notes or record local voice notes during play for batched session transcription.',
      steps: [
        'Use the Quick-Jot bar or tap the Chronicler microphone button to record a clip.'
      ],
      keywords: ['voice note', 'record note', 'microphone', 'quick jot', 'transcribe'],
      aliases: ['take a voice note', 'record session note'],
      selectors: ['#hub-voice-record-btn', '#hub-session-pill']
    }
  ];

  // ---------------------------------------------------------------------------
  // 0-Token English Natural-Language Matcher (Zero LLM calls, <1ms)
  // ---------------------------------------------------------------------------
  const STOPWORDS = new Set([
    'a', 'an', 'the', 'how', 'do', 'does', 'did', 'i', 'we', 'you', 'my', 'our',
    'where', 'is', 'are', 'was', 'can', 'could', 'should', 'would', 'to', 'in',
    'on', 'at', 'of', 'for', 'with', 'from', 'by', 'it', 'this', 'that', 'me',
    'show', 'find', 'open', 'go', 'get', 'make', 'button', 'menu', 'panel',
    'tab', 'screen', 'section', 'please', 'help', 'what', 'which'
  ]);

  const SYNONYM_MAP = {
    'sleep': 'long rest',
    'camp': 'long rest',
    'overnight': 'long rest',
    'breather': 'short rest',
    'dual': 'offhand',
    'twf': 'offhand',
    'wield': 'offhand',
    'health': 'hp',
    'wounded': 'hp',
    'hurt': 'hp',
    'dying': 'hp',
    'init': 'initiative',
    'fort': 'fortitude',
    'ref': 'reflex',
    'wildshape': 'wild shape',
    'shapeshift': 'wild shape',
    'pet': 'companion',
    'animal': 'companion',
    'gear': 'inventory',
    'bag': 'inventory',
    'backpack': 'inventory',
    'homebrew': 'rule crafter',
    'journal': 'notes',
    'diary': 'notes',
    'lore': 'notes',
    'god': 'deity',
    'faith': 'deity',
    'multiclass': 'level up',
    'prestige': 'level up'
  };

  function _stem(word) {
    let w = word;
    if (w.length > 4 && w.endsWith('ing')) w = w.slice(0, -3);
    else if (w.length > 4 && w.endsWith('ies')) w = w.slice(0, -3) + 'y';
    else if (w.length > 3 && w.endsWith('es')) w = w.slice(0, -2);
    else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
    return w;
  }

  function _cleanWords(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9+#\s]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
  }

  function _tokenize(text) {
    const cleanRaw = String(text || '').toLowerCase().replace(/[^a-z0-9+#\-\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const allTokens = _cleanWords(text);
    if (allTokens.length === 0) {
      return { raw: '', allTokens: [], allStems: [], tokens: [], stems: [], isRuleQuestion: false };
    }
    const tokens = [];
    const stems = [];
    for (const t of allTokens) {
      if (STOPWORDS.has(t)) continue;
      tokens.push(t);
      stems.push(_stem(t));
    }
    const isRuleQuestion = /^(how does|how do .+\bwork\b|does\b|do .+\bstack\b|will .+\bstack\b|can i\b|can you\b|what is the rule|what happens (when|if)|when does|is .+ allowed|are .+ allowed)/i.test(cleanRaw)
      && !/\b(where|button|tab|menu|panel|sheet|open|click|find|show me|how do i (add|open|roll|use|toggle|edit|change|save|equip|cast|prepare|rest|level|create|delete|check|apply|take|spend))\b/i.test(cleanRaw);
    return {
      raw: allTokens.join(' '),
      allTokens,
      allStems: allTokens.map(_stem),
      tokens,
      stems,
      isRuleQuestion
    };
  }

  function _editDist1(a, b) {
    if (a === b) return true;
    const la = a.length;
    const lb = b.length;
    if (Math.abs(la - lb) > 1 || Math.min(la, lb) < 5) return false;
    let i = 0, j = 0, diff = 0;
    while (i < la && j < lb) {
      if (a[i] === b[j]) { i++; j++; }
      else {
        diff++;
        if (diff > 1) return false;
        if (la > lb) i++;
        else if (lb > la) j++;
        else { i++; j++; }
      }
    }
    return true;
  }

  function _findContiguousPhraseIndices(hayTokens, hayStems, phraseTokens, phraseStems) {
    const plen = phraseTokens.length;
    if (plen === 0 || plen > hayTokens.length) return null;
    for (let i = 0; i <= hayTokens.length - plen; i++) {
      let ok = true;
      for (let j = 0; j < plen; j++) {
        if (hayTokens[i + j] !== phraseTokens[j] && hayStems[i + j] !== phraseStems[j]) {
          ok = false;
          break;
        }
      }
      if (ok) {
        const idxs = [];
        for (let j = 0; j < plen; j++) idxs.push(i + j);
        return idxs;
      }
    }
    return null;
  }

  // Tag all pf1.* entries as PF1e-only and default untagged entries to ['all']
  for (const e of ENTRIES) {
    if (!Array.isArray(e.rulesets) || e.rulesets.length === 0) {
      e.rulesets = (e.key && e.key.startsWith('pf1.')) ? ['pf1'] : ['all'];
    }
  }

  function _normalizeRulesetId(rulesetId) {
    if (rulesetId === undefined || rulesetId === null) return null;
    const s = String(rulesetId).trim().toLowerCase();
    if (!s || s === 'all') return null;
    return s;
  }

  function _matchesRuleset(entry, rsId) {
    if (!rsId) return true;
    const list = Array.isArray(entry.rulesets) ? entry.rulesets : ['all'];
    return list.includes('all') || list.includes(rsId);
  }

  function _materializeEntry(entry, rsId) {
    if (!entry) return null;
    const ov = (rsId && entry.byRuleset && entry.byRuleset[rsId]) ? entry.byRuleset[rsId] : null;
    const out = ov ? Object.assign({}, entry, ov) : Object.assign({}, entry);
    delete out.byRuleset;
    if (Array.isArray(out.keywords)) out.keywords = out.keywords.slice();
    if (Array.isArray(out.aliases)) out.aliases = out.aliases.slice();
    if (Array.isArray(out.steps)) out.steps = out.steps.slice();
    if (Array.isArray(out.selectors)) out.selectors = out.selectors.slice();
    if (Array.isArray(out.rulesets)) out.rulesets = out.rulesets.slice();
    if (out.runCommand && typeof out.runCommand === 'object') {
      out.runCommand = Object.assign({}, out.runCommand);
    }
    return out;
  }

  function _indexEntry(entry) {
    const labelWords = _cleanWords(entry.label);
    const labelSet = new Set();
    for (const w of labelWords) { labelSet.add(w); labelSet.add(_stem(w)); }

    const summaryWords = _cleanWords(entry.summary).filter(w => !STOPWORDS.has(w) && w.length >= 3);
    const summarySet = new Set();
    for (const w of summaryWords) { summarySet.add(w); summarySet.add(_stem(w)); }

    const keyWords = _cleanWords(String(entry.key || '').replace(/[._]/g, ' '));
    const keySet = new Set();
    for (const w of keyWords) { keySet.add(w); keySet.add(_stem(w)); }

    const kwSingleSet = new Set();
    const kwSingleList = [];
    const kwPhrases = [];
    const kwPhraseParts = new Set();
    for (const rawKw of (entry.keywords || [])) {
      const ws = _cleanWords(rawKw);
      if (ws.length === 1) {
        kwSingleSet.add(ws[0]);
        kwSingleSet.add(_stem(ws[0]));
        kwSingleList.push(ws[0]);
      } else if (ws.length >= 2) {
        const st = ws.map(_stem);
        kwPhrases.push({ raw: ws.join(' '), tokens: ws, stems: st });
        for (let i = 0; i < ws.length; i++) {
          kwPhraseParts.add(ws[i]);
          kwPhraseParts.add(st[i]);
        }
      }
    }

    const aliasPhrases = [];
    for (const rawAl of (entry.aliases || [])) {
      const ws = _cleanWords(rawAl);
      if (ws.length > 0) {
        aliasPhrases.push({ raw: ws.join(' '), tokens: ws, stems: ws.map(_stem) });
      }
    }

    return {
      entry,
      labelWords,
      labelSet,
      summarySet,
      keySet,
      kwSingleSet,
      kwSingleList,
      kwPhrases,
      kwPhraseParts,
      aliasPhrases
    };
  }

  function _buildIndexedBundle(entry) {
    const base = _indexEntry(entry);
    if (entry && entry.byRuleset && typeof entry.byRuleset === 'object') {
      const variants = Object.create(null);
      for (const rsKey of Object.keys(entry.byRuleset)) {
        variants[rsKey] = _indexEntry(_materializeEntry(entry, rsKey));
      }
      base.byRuleset = variants;
    }
    return base;
  }

  // Pre-index all entries once at load time for O(1) word/stem lookups and zero substring false positives
  const INDEXED_ENTRIES = ENTRIES.map(_buildIndexedBundle);

  function getByKey(key, rulesetId = null) {
    const rsId = _normalizeRulesetId(rulesetId);
    const hit = ENTRIES.find(e => e.key === key && _matchesRuleset(e, rsId)) || null;
    return hit ? _materializeEntry(hit, rsId) : null;
  }

  function getForPage(pageType, rulesetId = null) {
    const rsId = _normalizeRulesetId(rulesetId);
    const list = (!pageType || pageType === 'all') ? ENTRIES : ENTRIES.filter(e => e.page === pageType);
    return list.filter(e => _matchesRuleset(e, rsId)).map(e => _materializeEntry(e, rsId));
  }

  function registerRulesetEntries(rulesetId, entries) {
    const rsId = _normalizeRulesetId(rulesetId);
    if (!rsId || !Array.isArray(entries)) return 0;
    let added = 0;
    for (const raw of entries) {
      if (!raw || !raw.key || !raw.page) continue;
      if (ENTRIES.some(e => e.key === raw.key)) continue;
      const entry = Object.assign({}, raw, { rulesets: [rsId] });
      ENTRIES.push(entry);
      INDEXED_ENTRIES.push(_buildIndexedBundle(entry));
      added++;
    }
    return added;
  }

  function matchQuery(rawQuery, pageType, limit = 5, rulesetId = null) {
    const rsId = _normalizeRulesetId(rulesetId);
    const { raw, allTokens, allStems, tokens, stems, isRuleQuestion } = _tokenize(rawQuery);
    if (!raw || tokens.length === 0) return [];

    // Map each allTokens index to its content token index (-1 if stopword)
    const allToContentIdx = [];
    let cIdx = 0;
    for (const t of allTokens) {
      if (STOPWORDS.has(t)) allToContentIdx.push(-1);
      else allToContentIdx.push(cIdx++);
    }

    const scored = [];
    for (const idx of INDEXED_ENTRIES) {
      if (!_matchesRuleset(idx.entry, rsId)) continue;
      const activeIdx = (rsId && idx.byRuleset && idx.byRuleset[rsId]) ? idx.byRuleset[rsId] : idx;
      const { labelWords, labelSet, summarySet, keySet, kwSingleSet, kwSingleList, kwPhrases, kwPhraseParts, aliasPhrases } = activeIdx;
      const entry = idx.entry;
      const samePage = !pageType || pageType === 'all' || entry.page === pageType;

      let score = 0;
      let hasStrongSignal = false;
      const explainedContent = new Set();

      // 1. Forward alias phrase matching (exact full query or contiguous phrase inside query — NEVER reverse a.includes(raw))
      let aliasBoost = 0;
      for (const a of aliasPhrases) {
        if (a.raw === raw) {
          aliasBoost = Math.max(aliasBoost, 48);
          hasStrongSignal = true;
          for (let i = 0; i < tokens.length; i++) explainedContent.add(i);
          break;
        }
        const matchedAll = _findContiguousPhraseIndices(allTokens, allStems, a.tokens, a.stems);
        if (matchedAll) {
          aliasBoost = Math.max(aliasBoost, 42);
          hasStrongSignal = true;
          for (const ai of matchedAll) {
            if (allToContentIdx[ai] >= 0) explainedContent.add(allToContentIdx[ai]);
          }
        }
      }
      score += aliasBoost;

      // 2. Contiguous multi-word keyword phrase matching
      let phraseBoost = 0;
      for (const p of kwPhrases) {
        const matchedAll = _findContiguousPhraseIndices(allTokens, allStems, p.tokens, p.stems);
        if (matchedAll) {
          phraseBoost += 36;
          hasStrongSignal = true;
          for (const ai of matchedAll) {
            if (allToContentIdx[ai] >= 0) explainedContent.add(allToContentIdx[ai]);
          }
        } else {
          const matchedContent = _findContiguousPhraseIndices(tokens, stems, p.tokens, p.stems);
          if (matchedContent) {
            phraseBoost += 34;
            hasStrongSignal = true;
            for (const ci of matchedContent) explainedContent.add(ci);
          }
        }
      }
      score += Math.min(phraseBoost, 72);

      // 3. Per-token exact / stem / synonym matching (zero substring false positives on confident path)
      for (let i = 0; i < tokens.length; i++) {
        const tok = tokens[i];
        const st = stems[i];
        if (tok.length < 2) continue;

        let tokBest = 0;
        if (kwSingleSet.has(tok) || kwSingleSet.has(st)) {
          tokBest = 22;
          hasStrongSignal = true;
          explainedContent.add(i);
        } else if (labelSet.has(tok) || labelSet.has(st)) {
          tokBest = 14;
          explainedContent.add(i);
        } else if (keySet.has(tok) || keySet.has(st)) {
          tokBest = 12;
          explainedContent.add(i);
        } else if (kwPhraseParts.has(tok) || kwPhraseParts.has(st)) {
          // Partial match of a multi-word keyword: small ranking hint, NEVER explains the token for confident routing
          tokBest = 5;
        } else if (tok.length >= 3 && (summarySet.has(tok) || summarySet.has(st))) {
          tokBest = 4;
        }

        // Half-weight synonym expansion (never outscores direct matches, still explains natural synonyms like sleep -> long rest)
        const synTarget = SYNONYM_MAP[tok] || SYNONYM_MAP[st];
        if (synTarget) {
          const synWords = _cleanWords(synTarget);
          const synStems = synWords.map(_stem);
          if (synWords.length >= 2 && kwPhrases.some(p => p.raw === synWords.join(' '))) {
            if (18 > tokBest) tokBest = 18;
            hasStrongSignal = true;
            explainedContent.add(i);
          } else if (synWords.some((sw, si) => kwSingleSet.has(sw) || kwSingleSet.has(synStems[si]) || labelSet.has(sw) || labelSet.has(synStems[si]))) {
            if (11 > tokBest) tokBest = 11;
            hasStrongSignal = true;
            explainedContent.add(i);
          }
        }

        // Autocomplete prefix / fuzzy fallback (ranking only — NEVER counts toward explainedContent or confident)
        if (tokBest === 0) {
          if (tok.length >= 3 && (kwSingleList.some(k => k.startsWith(tok)) || labelWords.some(w => w.startsWith(tok)))) {
            tokBest = 8;
          } else if (tok.length >= 5 && kwSingleList.some(k => _editDist1(k, tok))) {
            tokBest = 8;
          }
        }

        score += tokBest;
      }

      if (score <= 0) continue;
      if (samePage) score += 6;
      else score = Math.max(1, score - 12);

      const explainedCount = explainedContent.size;
      const hasFullCoverage = tokens.length <= 3
        ? explainedCount === tokens.length
        : (explainedCount / tokens.length) >= 0.75;

      const confident = samePage && !isRuleQuestion && hasStrongSignal && hasFullCoverage && score >= 22;
      scored.push({ entry, score, confident, samePage });
    }

    scored.sort((a, b) => {
      if (pageType && pageType !== 'all' && a.samePage !== b.samePage) {
        return a.samePage ? -1 : 1;
      }
      return b.score - a.score;
    });

    // Margin rule: if top 2 same-page candidates are nearly tied, do not auto-resolve by array order
    if (scored.length >= 2 && scored[0].samePage && scored[1].samePage && scored[0].confident) {
      if (scored[0].score - scored[1].score < 6) {
        scored[0].confident = false;
      }
    }

    return scored.slice(0, limit).map(s => Object.assign({}, s, { entry: _materializeEntry(s.entry, rsId) }));
  }

  function buildPromptSummary(pageType, rulesetId = null) {
    const rsId = _normalizeRulesetId(rulesetId);
    const list = getForPage(pageType, rsId);
    let summary = list.map(e => `${e.key} (${e.tab || e.page}): ${e.label} — ${e.summary}`).join('\n');
    if (pageType !== 'crafter') {
      const crafterList = getForPage('crafter', rsId).filter(e => e.key !== 'crafter.undo_redo');
      if (crafterList.length > 0) {
        summary += '\n\nRULE CRAFTER AUTHORING GUIDE:\n' + crafterList.map(e => `${e.key}: ${e.label} — ${e.summary}`).join('\n');
      }
    }
    return summary;
  }

  const api = {
    ENTRIES,
    getByKey,
    getForPage,
    matchQuery,
    buildPromptSummary,
    registerRulesetEntries
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.AppAtlas = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
